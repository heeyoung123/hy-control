import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LogTail } from './log-tail';
import { type AccessEntry, type F2bEvent, isScanner, parseAccessLine, parseF2bLine } from './parse';
import { summarize } from './summary';
import { GeoService } from './geo.service';

// 서버의 /var/log 를 읽기 전용으로 붙인 자리 (compose.yml)
const LOG_DIR = process.env.LOG_DIR || '/host/log';
const KEEP_MS = 25 * 3_600_000;
const TICK_MS = 5_000;

@Injectable()
export class SecurityService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('security');
  private readonly access = new LogTail(join(LOG_DIR, 'nginx/access.log'));
  private readonly f2bLog = new LogTail(join(LOG_DIR, 'fail2ban.log'));
  private entries: AccessEntry[] = [];
  private f2b: F2bEvent[] = [];
  private timer?: NodeJS.Timeout;

  constructor(private readonly geo: GeoService) {}

  async onModuleInit() {
    // 어제 파일(.1)부터 읽어야 24시간이 채워진다. 이후엔 오늘 파일만 따라간다.
    for (const name of ['nginx/access.log.1', 'fail2ban.log.1']) {
      const lines = await new LogTail(join(LOG_DIR, name)).read();
      if (name.startsWith('nginx')) this.addAccess(lines);
      else this.addF2b(lines);
    }
    await this.tick();
    this.log.log(`접속 로그 ${this.entries.length}줄, fail2ban 기록 ${this.f2b.length}줄 읽음`);
    this.timer = setInterval(() => this.tick().catch((e) => this.log.error(e.message)), TICK_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async tick() {
    this.addAccess(await this.access.read());
    this.addF2b(await this.f2bLog.read());
    const cut = Date.now() - KEEP_MS;
    if (this.entries.length && this.entries[0].at < cut) this.entries = this.entries.filter((e) => e.at >= cut);
  }

  private addAccess(lines: string[]) {
    for (const l of lines) {
      const e = parseAccessLine(l);
      if (e) this.entries.push(e);
    }
  }

  private addF2b(lines: string[]) {
    for (const l of lines) {
      const e = parseF2bLine(l);
      if (e) this.f2b.push(e);
    }
  }

  get fail2banInstalled() {
    return existsSync(join(LOG_DIR, 'fail2ban.log'));
  }

  summary() {
    return { ...summarize(this.entries, this.f2b, Date.now(), this.geo.countryOf), fail2ban: this.fail2banInstalled, geo: this.geo.ready };
  }

  /** 1분 집계용: since 이후 요청 수, 5xx, 털기 */
  countSince(since: number) {
    let req = 0;
    let s5xx = 0;
    let scan = 0;
    for (let i = this.entries.length - 1; i >= 0 && this.entries[i].at >= since; i--) {
      const e = this.entries[i];
      req++;
      if (e.status >= 500) s5xx++;
      if (isScanner(e)) scan++;
    }
    return { req, s5xx, scan };
  }
}
