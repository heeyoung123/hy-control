import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Resolver } from 'node:dns/promises';
import { lookup } from 'node:dns/promises';
import type { IpStatus } from '../types';
import { staleRecords } from './alert';

const DOMAINS = (process.env.WATCH_DOMAINS || '').split(',').map((d) => d.trim()).filter(Boolean);
// 캐시 거치지 않고 가비아 네임서버에 직접 → 가비아에서 고치자마자 반영 확인 가능.
const AUTH_NS = process.env.AUTH_NS || 'ns.gabia.co.kr';
const INTERVAL_MS = 60_000;

async function publicIp(): Promise<string> {
  const text = await (await fetch('https://1.1.1.1/cdn-cgi/trace', { signal: AbortSignal.timeout(10_000) })).text();
  const ip = text.match(/^ip=(.+)$/m)?.[1];
  if (!ip) throw new Error('공인 IP 응답 형식이 다름');
  return ip;
}

@Injectable()
export class IpService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('ip');
  private timer?: NodeJS.Timeout;
  private status: IpStatus = { publicIp: null, records: [], stale: [], checkedAt: null, error: null, history: [] };

  onModuleInit() {
    this.check();
    this.timer = setInterval(() => this.check(), INTERVAL_MS);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  get() {
    return this.status;
  }

  async check(): Promise<IpStatus> {
    try {
      const ip = await publicIp();
      const resolver = new Resolver({ timeout: 5000, tries: 2 });
      resolver.setServers([(await lookup(AUTH_NS, { family: 4 })).address]);
      const records = await Promise.all(
        DOMAINS.map(async (name) => ({ name, ip: (await resolver.resolve4(name).catch(() => []))[0] ?? null })),
      );
      const stale = staleRecords(ip, records);

      // ponytail: 변경 기록은 메모리에만 (재시작하면 사라짐). 오래 보관하려면 파일/DB.
      const prev = this.status.publicIp;
      const history = prev && prev !== ip ? [{ at: new Date().toISOString(), from: prev, to: ip }, ...this.status.history].slice(0, 20) : this.status.history;
      this.status = { publicIp: ip, records, stale, checkedAt: new Date().toISOString(), error: null, history };

      // 알림은 점검표 'dns' 항목으로 (alerts/)
    } catch (e) {
      this.status = { ...this.status, checkedAt: new Date().toISOString(), error: (e as Error).message };
    }
    return this.status;
  }
}
