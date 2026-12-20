import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { countryOf, type GeoTable, parseGeoCsv } from './geo';

const DIR = join(process.env.DATA_DIR || '/data', 'geo');
const FILE = join(DIR, 'dbip-country-lite.csv');
const MAX_AGE = 35 * 86_400_000; // DB-IP 는 매달 새 판

/** 위치 DB 를 직접 받아 둔다 (cron 없이). 없거나 한 달 넘게 묵으면 이번 달 → 지난달 판 순서로 */
@Injectable()
export class GeoService implements OnModuleInit {
  private readonly log = new Logger('geo');
  private table: GeoTable | null = null;

  onModuleInit() {
    // 기동을 막지 않게 뒤에서. 실패해도 지도만 꺼지고 나머지는 그대로
    this.load().catch((e) => this.log.warn(`위치 DB 준비 실패: ${e.message}`));
    setInterval(() => this.load().catch(() => {}), 86_400_000).unref();
  }

  get ready() {
    return this.table != null;
  }

  countryOf = (ip: string) => (this.table ? countryOf(this.table, ip) : null);

  private async load() {
    const st = await stat(FILE).catch(() => null);
    if (!st || Date.now() - st.mtimeMs > MAX_AGE) await this.download();
    if (!this.table || !st || Date.now() - st.mtimeMs > MAX_AGE) {
      this.table = parseGeoCsv(await readFile(FILE, 'utf8'));
      this.log.log(`위치 DB ${this.table.codes.length.toLocaleString()}개 범위`);
    }
  }

  private async download() {
    const now = new Date();
    const months = [now, new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15))].map((d) => d.toISOString().slice(0, 7));
    for (const m of months) {
      const res = await fetch(`https://download.db-ip.com/free/dbip-country-lite-${m}.csv.gz`, { signal: AbortSignal.timeout(120_000) }).catch(() => null);
      if (!res?.ok) continue;
      const text = gunzipSync(Buffer.from(await res.arrayBuffer())).toString('utf8');
      if (text.split('\n', 100_001).length < 100_000) continue; // 깨진 파일
      await mkdir(DIR, { recursive: true });
      await writeFile(`${FILE}.tmp`, text);
      await rename(`${FILE}.tmp`, FILE);
      this.log.log(`위치 DB ${m} 판 받음`);
      return;
    }
    throw new Error('DB-IP 에서 받지 못함 (있던 파일 그대로 씀)');
  }
}
