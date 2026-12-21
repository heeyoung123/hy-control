// API 응답 타입. web 이 그대로 import 한다 (데코레이터 없는 순수 타입만 둘 것).

export interface SystemInfo {
  hostname: string;
  /** 서버가 아닌 곳(맥에서 개발 실행)에서 도는 중: CPU·메모리·디스크·온도·전원은 그 컴퓨터 값이라 믿으면 안 됨 */
  local: boolean;
  uptime: number;
  load: number[];
  cpus: number;
  cpu: number;
  mem: { total: number; free: number };
  disk: { total: number; free: number };
}

export interface Container {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  ports: string[];
  /** 127.0.0.1:3100->3000 이면 3100. nginx upstream 과 연결할 때 씀 */
  publicPorts: number[];
  networks: string[];
}

export interface Site {
  file: string;
  names: string[];
  ssl: boolean;
  upstream: string | null;
  redirect: string | null;
  httpStatus?: number | null;
  certExpires?: string | null;
}

export interface IpRecord {
  name: string;
  ip: string | null;
}

export interface IpStatus {
  publicIp: string | null;
  records: IpRecord[];
  stale: string[];
  checkedAt: string | null;
  error: string | null;
  history: { at: string; from: string | null; to: string }[];
}

export type { ContainerStats } from './docker/stats';
export type { Check, CheckTone } from './metrics/checks';
export type { SecuritySummary, ScannerIp } from './security/summary';
export type { BackupRun, BackupSummary } from './backup/policy';
export type { ContainerActivity, DockerEvent } from './docker/cleanup';
export type { Runner, RunnerJob } from './runners/parse';

/** 작업 기록 한 줄 (activity/audit.ts) */
export interface AuditRow {
  at: number;
  who: string;
  method: string;
  path: string;
  status: number;
  ms: number;
}

/** 사이트별 가동률 (metrics.service uptime) */
export interface SiteUptime {
  name: string;
  /** 처음 잰 시각 */
  since: number;
  /** '24h' | '7d' | '30d' */
  windows: Record<string, { pct: number; downMinutes: number }>;
}
