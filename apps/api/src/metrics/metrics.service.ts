import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';
import { openDb } from '../db';
import type { SiteUptime } from '../types';
import { BackupService } from '../backup/backup.service';
import { DockerService } from '../docker/docker.service';
import { IpService } from '../ip/ip.service';
import { NginxService } from '../nginx/nginx.service';
import { SecurityService } from '../security/security.service';
import { SystemService } from '../system/system.service';
import { buildChecks } from './checks';
import { cpuTemp, diskHealth, hostUpdates, power } from './hardware';
import { RunnersService } from '../runners/runners.service';

const MIN = 60_000;
const KEEP_MS = 7 * 24 * 60 * MIN;
/** 범위별 한 점의 폭: 1시간은 1분, 7일은 1시간 */
const BUCKET: Record<string, number> = { '1h': MIN, '6h': 5 * MIN, '24h': 15 * MIN, '7d': 60 * MIN };
const RANGE: Record<string, number> = { '1h': 60 * MIN, '6h': 360 * MIN, '24h': 1440 * MIN, '7d': KEEP_MS };

// 1분마다 한 줄, 7일치 = 최대 10,080줄
const SCHEMA = `CREATE TABLE IF NOT EXISTS minutes (
  ts INTEGER PRIMARY KEY, cpu REAL, mem REAL, disk REAL, load REAL, temp REAL,
  ac INTEGER, battery INTEGER, req INTEGER, s5xx INTEGER, scan INTEGER,
  up INTEGER, containers INTEGER, sites_up INTEGER, sites INTEGER);
CREATE TABLE IF NOT EXISTS site_minutes (ts INTEGER, name TEXT, up INTEGER, PRIMARY KEY (ts, name))`;
// 사이트별 가동률은 한 달치 (사이트 3개 × 43,200분 ≈ 13만 줄)
const SITE_KEEP_MS = 30 * 24 * 60 * MIN;
const UPTIME_WINDOWS = { '24h': 1440 * MIN, '7d': 7 * 1440 * MIN, '30d': SITE_KEEP_MS } as const;

@Injectable()
export class MetricsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('metrics');
  private db!: DatabaseSync;
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly system: SystemService,
    private readonly docker: DockerService,
    private readonly nginx: NginxService,
    private readonly ip: IpService,
    private readonly security: SecurityService,
    private readonly backup: BackupService,
    private readonly runners: RunnersService,
  ) {}

  onModuleInit() {
    this.db = openDb();
    this.db.exec(SCHEMA);
    this.system.cpuPercent('metrics'); // 첫 구간 기준점
    // 정각 분에 맞춰서 1분마다
    const first = MIN - (Date.now() % MIN);
    this.timer = setTimeout(() => {
      this.record();
      this.timer = setInterval(() => this.record(), MIN);
    }, first);
  }

  onModuleDestroy() {
    clearTimeout(this.timer);
    clearInterval(this.timer);
  }

  private async record() {
    try {
      const ts = Math.floor(Date.now() / MIN) * MIN - MIN; // 방금 끝난 1분
      const [sys, containers, sites, temp, pw] = await Promise.all([this.system.info('metrics'), this.docker.list(), this.nginx.sites(), cpuTemp(), power()]);
      const https = sites.filter((s) => s.ssl && s.upstream);
      const c = this.security.countSince(ts);
      this.db
        .prepare('INSERT OR REPLACE INTO minutes VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .run(
          ts,
          // 맥에서 개발 실행 중이면 기계 값은 비운다 (맥 값이 서버 기록에 섞이지 않게)
          sys.local ? null : sys.cpu,
          sys.local ? null : (1 - sys.mem.free / sys.mem.total) * 100,
          sys.local ? null : (1 - sys.disk.free / sys.disk.total) * 100,
          sys.local ? null : sys.load[0],
          sys.local ? null : temp,
          pw.ac == null ? null : Number(pw.ac),
          pw.battery,
          c.req,
          c.s5xx,
          c.scan,
          containers.filter((x) => x.state === 'running').length,
          containers.length,
          https.filter((s) => s.httpStatus != null && s.httpStatus < 500).length,
          https.length,
        );
      const site = this.db.prepare('INSERT OR REPLACE INTO site_minutes VALUES (?,?,?)');
      for (const s of https) site.run(ts, s.names[0], Number(s.httpStatus != null && s.httpStatus < 500));
      this.db.prepare('DELETE FROM minutes WHERE ts < ?').run(Date.now() - KEEP_MS);
      this.db.prepare('DELETE FROM site_minutes WHERE ts < ?').run(Date.now() - SITE_KEEP_MS);
    } catch (e) {
      this.log.error(`1분 집계 실패: ${(e as Error).message}`);
    }
  }

  series(range: string) {
    const bucket = BUCKET[range];
    if (!bucket) throw new BadRequestException('range: 1h | 6h | 24h | 7d');
    const rows = this.db
      .prepare(
        `SELECT (ts / ?) * ? AS t, avg(cpu) cpu, avg(mem) mem, avg(disk) disk, max(temp) temp,
                sum(req) req, sum(s5xx) s5xx, sum(scan) scan, min(sites_up) sites_up, max(sites) sites, min(up) up
         FROM minutes WHERE ts >= ? GROUP BY t ORDER BY t`,
      )
      .all(bucket, bucket, Date.now() - RANGE[range]);
    return { range, bucket, points: rows };
  }

  /** 사이트별 가동률: 기간마다 정상인 분 / 잰 분. 잰 지 얼마 안 됐으면 since 로 몇 일치인지 보인다 */
  uptime(): SiteUptime[] {
    const now = Date.now();
    const out = new Map<string, SiteUptime>();
    for (const [key, ms] of Object.entries(UPTIME_WINDOWS)) {
      const rows = this.db.prepare('SELECT name, sum(up) up, count(*) n, min(ts) since FROM site_minutes WHERE ts >= ? GROUP BY name').all(now - ms) as {
        name: string;
        up: number;
        n: number;
        since: number;
      }[];
      for (const r of rows) {
        const site = out.get(r.name) ?? { name: r.name, since: r.since, windows: {} };
        site.windows[key] = { pct: (r.up / r.n) * 100, downMinutes: r.n - r.up };
        site.since = Math.min(site.since, r.since);
        out.set(r.name, site);
      }
    }
    return [...out.values()];
  }

  async checks() {
    const now = Date.now();
    const [sys, containers, sites, temp, pw, smart, updates, runners] = await Promise.all([
      this.system.info('checks'), this.docker.list(), this.nginx.sites(), cpuTemp(), power(), diskHealth(), hostUpdates(),
      this.runners.configured ? this.runners.list() : undefined,
    ]);
    const cpu5 = this.db.prepare('SELECT avg(cpu) v FROM minutes WHERE ts >= ?').get(now - 5 * MIN) as { v: number | null };
    const sec = this.security.summary();
    return buildChecks({
      ip: this.ip.get().publicIp ? this.ip.get() : undefined,
      sites,
      containers,
      sys,
      cpu5: cpu5.v ?? sys.cpu,
      s5xx5: this.security.countSince(now - 5 * MIN).s5xx,
      temp,
      power: pw,
      fail2ban: { installed: sec.fail2ban, active: sec.bans.active.length, last24h: sec.bans.last24h },
      backup: this.backup.health(),
      smart,
      updates,
      runners,
      now,
    });
  }
}
