import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DATA_DIR = process.env.DATA_DIR || '/data';

let db: DatabaseSync | undefined;

/** SQLite 파일 하나를 여러 서비스가 같이 쓴다 (1분 집계, 백업 기록). Node 내장 sqlite */
export function openDb(): DatabaseSync {
  if (!db) {
    mkdirSync(DATA_DIR, { recursive: true });
    db = new DatabaseSync(join(DATA_DIR, 'metrics.db'));
  }
  return db;
}
