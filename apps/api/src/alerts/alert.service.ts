import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MetricsService } from '../metrics/metrics.service';
import { emptyTrack, message, step, type Track } from './policy';

const WEBHOOK = process.env.DISCORD_WEBHOOK_URL || '';
const HOST = process.env.HOST_NAME || 'hq';

/** 1분마다 점검표를 보고, 확정 상태가 바뀐 항목만 디스코드로 */
@Injectable()
export class AlertService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('alert');
  private readonly tracks = new Map<string, Track>();
  private timer?: NodeJS.Timeout;

  constructor(private readonly metrics: MetricsService) {}

  onModuleInit() {
    if (!WEBHOOK) this.log.warn('DISCORD_WEBHOOK_URL 이 비어 있어 알림은 로그에만 남김');
    this.timer = setInterval(() => this.tick().catch((e) => this.log.error(e.message)), 60_000);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async tick() {
    const changes = [];
    for (const check of await this.metrics.checks()) {
      const { track, notify } = step(this.tracks.get(check.key) ?? emptyTrack(), check.tone);
      this.tracks.set(check.key, track);
      if (notify) changes.push({ check, level: notify });
    }
    if (!changes.length) return;
    const content = message(HOST, changes);
    this.log.warn(content.replace(/\*\*/g, ''));
    if (!WEBHOOK) return;
    const res = await fetch(WEBHOOK, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content }),
      signal: AbortSignal.timeout(10_000),
    }).catch((e: Error) => e);
    if (res instanceof Error || !res.ok) this.log.error(`디스코드 전송 실패: ${res instanceof Error ? res.message : res.status}`);
  }
}
