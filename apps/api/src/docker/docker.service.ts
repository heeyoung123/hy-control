import { BadGatewayException, Injectable } from '@nestjs/common';
import http from 'node:http';
import type { Container } from '../types';
import { demux, demuxLogs } from './demux';
import { type ContainerStats, parseStats } from './stats';
import { CACHE_KEEP_BYTES, cacheSizes, type DockerEvent, oldVersions, parseEvents } from './cleanup';

const SOCKET = process.env.DOCKER_SOCK || '/var/run/docker.sock';

// ponytail: dockerode 대신 Docker 소켓에 HTTP 직접. 쓰는 API 가 몇 개뿐이라 이걸로 충분. 실시간 스트리밍이 필요해지면 dockerode.
function dockerApi(method: string, path: string, body?: unknown): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const headers = body === undefined ? {} : { 'content-type': 'application/json' };
    const req = http.request({ socketPath: SOCKET, path, method, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        // 304 = 이미 시작됨/이미 멈춤 → 성공으로 본다
        if ((res.statusCode ?? 500) >= 400) reject(new BadGatewayException(`docker ${res.statusCode}: ${body}`));
        else resolve(body);
      });
    });
    req.on('error', reject);
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

@Injectable()
export class DockerService {
  async list(): Promise<Container[]> {
    const raw = JSON.parse((await dockerApi('GET', '/containers/json?all=1')).toString());
    return raw.map((c: any) => ({
      id: c.Id.slice(0, 12),
      name: c.Names[0].replace(/^\//, ''),
      image: c.Image,
      state: c.State,
      status: c.Status,
      ports: c.Ports.filter((p: any) => p.PublicPort).map((p: any) => `${p.IP}:${p.PublicPort}→${p.PrivatePort}`),
      publicPorts: [...new Set<number>(c.Ports.filter((p: any) => p.PublicPort).map((p: any) => p.PublicPort))],
      networks: Object.keys(c.NetworkSettings?.Networks ?? {}),
    }));
  }

  // 실행 중인 컨테이너만, 병렬로. stream=false 는 CPU 계산용 샘플을 2번 떠서 1~2초 걸린다.
  async stats(): Promise<Record<string, ContainerStats>> {
    const running = (await this.list()).filter((c) => c.state === 'running');
    const entries = await Promise.all(
      running.map(async (c) => [c.name, parseStats(JSON.parse((await dockerApi('GET', `/containers/${c.id}/stats?stream=false`)).toString()))] as const),
    );
    return Object.fromEntries(entries);
  }

  async action(id: string, action: 'start' | 'stop' | 'restart') {
    await dockerApi('POST', `/containers/${id}/${action}`);
  }

  /** 컨테이너 환경 변수 (예: POSTGRES_USER) */
  async env(name: string): Promise<Record<string, string>> {
    const info = JSON.parse((await dockerApi('GET', `/containers/${name}/json`)).toString());
    return Object.fromEntries((info.Config.Env as string[]).map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)]));
  }

  /**
   * 컨테이너 안에서 명령 실행 (docker exec). 출력은 이진 그대로.
   * ponytail: 출력을 메모리에 다 모은다. 수백 MB 덤프가 되면 파일로 바로 흘려 쓰게 바꿀 것
   */
  async exec(name: string, cmd: string[]): Promise<{ stdout: Buffer; stderr: string; exitCode: number }> {
    const { Id } = JSON.parse((await dockerApi('POST', `/containers/${name}/exec`, { Cmd: cmd, AttachStdout: true, AttachStderr: true })).toString());
    const out = demux(await dockerApi('POST', `/exec/${Id}/start`, { Detach: false, Tty: false }));
    const { ExitCode } = JSON.parse((await dockerApi('GET', `/exec/${Id}/json`)).toString());
    return { stdout: out.stdout, stderr: out.stderr.toString(), exitCode: ExitCode };
  }

  /** 디스크: docker system df + 지워도 되는 것 */
  async disk() {
    const df = JSON.parse((await dockerApi('GET', '/system/df')).toString());
    const candidates = oldVersions(df.Images);
    const cache = cacheSizes(df.BuildCache ?? []);
    return {
      images: { count: df.Images.length, size: df.Images.reduce((s: number, i: any) => s + i.Size, 0) },
      oldImages: candidates.map((i) => ({ id: i.Id, tag: i.RepoTags?.[0] ?? '<none>', size: i.Size, created: i.Created * 1000 })),
      buildCache: cache,
      volumes: (df.Volumes ?? []).map((v: any) => ({ name: v.Name, size: v.UsageData?.Size ?? 0, inUse: (v.UsageData?.RefCount ?? 0) > 0 })),
    };
  }

  /** 옛 버전 이미지 지우기 (규칙은 cleanup.ts). 지운 크기 */
  async pruneOldImages() {
    let freed = 0;
    const removed: string[] = [];
    for (const i of oldVersions(JSON.parse((await dockerApi('GET', '/system/df')).toString()).Images)) {
      await dockerApi('DELETE', `/images/${i.Id}`);
      freed += i.Size;
      removed.push(i.RepoTags?.[0] ?? i.Id.slice(7, 19));
    }
    return { freed, removed };
  }

  /** 빌드 캐시를 최근 2GB 만 남기고 오래된 것부터 지움 (Docker 28+ 의 max-used-space) */
  async pruneBuildCache() {
    // 한 번 부르면 일부만 지워서(실서버에서 13GB → 1차 3.9GB, 2차 4.2GB) 더 안 지워질 때까지 몇 번 부른다
    let freed = 0;
    for (let i = 0; i < 5; i++) {
      const r = JSON.parse((await dockerApi('POST', `/build/prune?all=1&max-used-space=${CACHE_KEEP_BYTES}`)).toString());
      if (!r.SpaceReclaimed) break;
      freed += r.SpaceReclaimed;
    }
    return { freed, removed: [] as string[] };
  }

  /** 컨테이너 생애 기록 (Docker 가 들고 있는 이벤트. 데몬을 다시 켜면 그 전 것은 없음) */
  async events(sinceMs: number): Promise<DockerEvent[]> {
    const q = `since=${Math.floor(sinceMs / 1000)}&until=${Math.floor(Date.now() / 1000)}&filters=${encodeURIComponent(JSON.stringify({ type: ['container'] }))}`;
    return parseEvents((await dockerApi('GET', `/events?${q}`)).toString());
  }

  async logs(id: string, tail: number) {
    const raw = demuxLogs(await dockerApi('GET', `/containers/${id}/logs?stdout=1&stderr=1&timestamps=1&tail=${tail}`));
    return raw.replace(/\x1b\[[0-9;]*m/g, ''); // Nest 로그 색상 코드 제거
  }
}
