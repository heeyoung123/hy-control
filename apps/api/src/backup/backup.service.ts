import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { execFile } from 'node:child_process';
import { chmod, chown, mkdir, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join } from 'node:path';
import { DATA_DIR, openDb } from '../db';
import { DockerService } from '../docker/docker.service';
import { type BackupRun, type BackupSummary, isDue, toPrune } from './policy';

// 백업할 postgres 컨테이너 이름 (쉼표로). 비우면 백업 기능 꺼짐
const TARGETS = (process.env.BACKUP_PG_CONTAINERS || '').split(',').map((s) => s.trim()).filter(Boolean);
const KEEP_DAYS = Number(process.env.BACKUP_KEEP_DAYS || 30);
const HOUR = Number(process.env.BACKUP_HOUR || 4);
const TZ = process.env.BACKUP_TZ || 'Asia/Seoul';
const DIR = join(DATA_DIR, 'backups');
// 설정 파일 백업: 서버 / 를 읽기 전용으로 붙인 곳(compose.yml) 기준 경로, 쉼표로. 비우면 꺼짐
const CONFIG_PATHS = (process.env.BACKUP_CONFIG_PATHS || '').split(',').map((s) => s.trim().replace(/^\/+/, '')).filter(Boolean);
const HOSTFS = process.env.HOSTFS || '/hostfs';
// ponytail: 'config' 를 postgres 컨테이너 이름처럼 같은 목록에 넣음. 진짜 'config' 컨테이너가 생기면 이름 바꿀 것
const JOBS = [...TARGETS, ...(CONFIG_PATHS.length ? ['config'] : [])];
const sh = promisify(execFile);

/** 매일 정한 시각에 pg_dump (docker exec). 파일은 data/backups, 기록은 SQLite (kscold backup 방식) */
@Injectable()
export class BackupService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('backup');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly docker: DockerService) {}

  onModuleInit() {
    openDb().exec('CREATE TABLE IF NOT EXISTS backup_runs (at INTEGER, target TEXT, ok INTEGER, bytes INTEGER, ms INTEGER, file TEXT, error TEXT)');
    if (!JOBS.length) return this.log.log('BACKUP_PG_CONTAINERS, BACKUP_CONFIG_PATHS 가 비어 있어 백업 꺼짐');
    this.timer = setInterval(() => this.tick(), 60_000);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private lastOkAt(target?: string): number | null {
    const row = openDb()
      .prepare(`SELECT max(at) v FROM backup_runs WHERE ok = 1 ${target ? 'AND target = ?' : ''}`)
      .get(...(target ? [target] : [])) as { v: number | null };
    return row.v;
  }

  private async tick() {
    // 대상마다 따로: 하나가 실패해도 다른 건 뜬다. 실패한 대상은 다음 분에 다시 시도
    for (const t of JOBS) if (!this.running && isDue(Date.now(), this.lastOkAt(t), HOUR, TZ)) await this.run(t);
  }

  async runAll() {
    if (this.running) return { ok: false, error: '이미 백업 중' };
    const results = [];
    for (const t of JOBS) results.push(await this.run(t));
    return { ok: results.every((r) => r.ok), results };
  }

  private async run(target: string): Promise<BackupRun> {
    this.running = true;
    const started = Date.now();
    let run: BackupRun;
    try {
      const stamp = new Date(started).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
      const { data, file } = target === 'config' ? await this.tarConfig(stamp) : await this.pgDump(target, stamp);
      // 회원 정보·비밀값이 들어 있어서 나만 읽게(600). 컨테이너는 root 라 data 폴더 주인(서버 계정)으로 넘겨야 맥이 rsync 로 받는다
      const owner = await stat(DATA_DIR);
      await mkdir(DIR, { recursive: true });
      await chmod(DIR, 0o700);
      await chown(DIR, owner.uid, owner.gid);
      await writeFile(join(DIR, `${file}.tmp`), data, { mode: 0o600 });
      await chown(join(DIR, `${file}.tmp`), owner.uid, owner.gid);
      await rename(join(DIR, `${file}.tmp`), join(DIR, file));
      run = { at: started, target, ok: true, bytes: data.length, ms: Date.now() - started, file, error: null };
      this.log.log(`${target} 백업 ${file} (${(data.length / 1024).toFixed(0)}KB)`);
      await this.prune();
    } catch (e) {
      run = { at: started, target, ok: false, bytes: 0, ms: Date.now() - started, file: null, error: (e as Error).message.slice(0, 300) };
      this.log.error(`${target} 백업 실패: ${run.error}`);
    } finally {
      this.running = false;
    }
    openDb().prepare('INSERT INTO backup_runs VALUES (?,?,?,?,?,?,?)').run(run.at, run.target, Number(run.ok), run.bytes, run.ms, run.file, run.error);
    return run;
  }

  private async pgDump(target: string, stamp: string) {
    const env = await this.docker.env(target);
    const user = env.POSTGRES_USER || 'postgres';
    const db = env.POSTGRES_DB || user;
    // -Fc: 압축된 사용자 지정 형식. 되살릴 때 pg_restore
    const r = await this.docker.exec(target, ['pg_dump', '-U', user, '-d', db, '-Fc']);
    if (r.exitCode !== 0) throw new Error(r.stderr.trim() || `pg_dump 종료 코드 ${r.exitCode}`);
    if (r.stdout.subarray(0, 5).toString() !== 'PGDMP') throw new Error('덤프 형식이 아님');
    return { data: r.stdout, file: `${target}-${db}-${stamp}.dump` };
  }

  /** nginx·인증서·env 같은 손으로 만든 설정. 디스크가 죽으면 다시 만들기 제일 어려운 것들 */
  private async tarConfig(stamp: string) {
    // 경로 하나라도 없으면 tar 가 실패 → 백업 실패 알림 (경로가 바뀐 걸 조용히 놓치지 않게)
    const { stdout } = await sh('tar', ['-czf', '-', '-C', HOSTFS, ...CONFIG_PATHS], { encoding: 'buffer', maxBuffer: 200 * 1024 * 1024 });
    if (stdout[0] !== 0x1f || stdout[1] !== 0x8b) throw new Error('tar 결과가 gzip 이 아님');
    return { data: stdout, file: `config-${stamp}.tgz` };
  }

  private async files() {
    const names = (await readdir(DIR).catch(() => [] as string[])).filter((n) => n.endsWith('.dump') || n.endsWith('.tgz'));
    const out = await Promise.all(names.map(async (name) => ({ name, ...(await stat(join(DIR, name)).then((s) => ({ size: s.size, at: s.mtimeMs }))) })));
    return out.sort((a, b) => b.at - a.at);
  }

  private async prune() {
    for (const t of JOBS) {
      const mine = (await this.files()).filter((f) => f.name.startsWith(`${t}-`));
      for (const f of toPrune(mine, Date.now(), KEEP_DAYS)) await unlink(join(DIR, f.name));
    }
  }

  /** 목록에 있는 파일 이름만 (경로 조작 막기) */
  async filePath(name: string) {
    return (await this.files()).some((f) => f.name === name) ? join(DIR, name) : null;
  }

  /** 점검표용 */
  health() {
    const last = openDb().prepare('SELECT ok, error FROM backup_runs ORDER BY at DESC LIMIT 1').get() as { ok: number; error: string | null } | undefined;
    const oks = JOBS.map((t) => this.lastOkAt(t));
    return {
      configured: JOBS.length > 0,
      // 대상 중 가장 오래된 성공 (하나라도 밀리면 그게 보이게)
      lastOkAt: oks.some((v) => v == null) ? null : Math.min(...(oks as number[])),
      lastError: last && !last.ok ? last.error : null,
    };
  }

  async summary(): Promise<BackupSummary> {
    return {
      ...this.health(),
      targets: JOBS,
      keepDays: KEEP_DAYS,
      schedule: `매일 ${HOUR}시 (${TZ})`,
      running: this.running,
      files: await this.files(),
      runs: openDb().prepare('SELECT * FROM backup_runs ORDER BY at DESC LIMIT 20').all() as unknown as BackupRun[],
    };
  }
}
