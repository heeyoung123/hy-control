import { Injectable } from '@nestjs/common';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseRunnerLog, repoOf, type Runner } from './parse';

// 서버 경로(쉼표로). 비우면 꺼짐. 서버 / 가 HOSTFS 에 읽기 전용으로 붙어 있다 (compose.yml)
const DIRS = (process.env.RUNNER_DIRS || '').split(',').map((s) => s.trim()).filter(Boolean);
const HOSTFS = process.env.HOSTFS || '/hostfs';
const read = (p: string) => readFile(p, 'utf8').catch(() => null);

@Injectable()
export class RunnersService {
  get configured() {
    return DIRS.length > 0;
  }

  async list(): Promise<Runner[]> {
    const listeners = await this.listeners();
    return Promise.all(
      DIRS.map(async (dir) => {
        const base = join(HOSTFS, dir);
        let meta: { agentName?: string; gitHubUrl?: string } = {};
        try {
          meta = JSON.parse((await read(join(base, '.runner')))?.replace(/^﻿/, '') ?? '{}');
        } catch {}
        // ponytail: 최근 로그 파일 3개만. runner 를 자주 껐다 켜서 배포 기록이 잘려 보이면 늘릴 것
        const logs = (await readdir(join(base, '_diag')).catch(() => [] as string[])).filter((n) => /^Runner_.*\.log$/.test(n)).sort().slice(-3);
        const text = (await Promise.all(logs.map((n) => read(join(base, '_diag', n))))).join('\n');
        return {
          name: meta.agentName ?? dir.split('/').at(-1)!,
          repo: repoOf(meta.gitHubUrl),
          alive: listeners.some((cmd) => cmd.startsWith(join(dir, 'bin/Runner.Listener'))),
          jobs: parseRunnerLog(text).slice(0, 10),
        };
      }),
    );
  }

  /** 서버의 Runner.Listener 프로세스 명령줄 (HOSTFS/proc 은 서버의 프로세스 목록) */
  private async listeners(): Promise<string[]> {
    const pids = (await readdir(join(HOSTFS, 'proc')).catch(() => [] as string[])).filter((p) => /^\d+$/.test(p));
    const cmds = await Promise.all(pids.map((p) => read(join(HOSTFS, 'proc', p, 'cmdline'))));
    return cmds.filter((c): c is string => !!c?.includes('Runner.Listener')).map((c) => c.split('\0')[0]);
  }
}
