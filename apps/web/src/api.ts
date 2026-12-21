// ponytail: api 의 타입 파일을 상대경로로 직접 import (shared 패키지 없이). 앱이 늘면 packages/types 로.
export type {
  AuditRow,
  BackupSummary,
  ContainerActivity,
  Check,
  Container,
  ContainerStats,
  IpStatus,
  Runner,
  ScannerIp,
  SecuritySummary,
  Site,
  SiteUptime,
  SystemInfo,
} from '../../api/src/types';

export const api = async <T>(path: string, method = 'GET'): Promise<T> => {
  const res = await fetch(`/api${path}`, { method });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.headers.get('content-type')?.includes('json') ? res.json() : (res.text() as Promise<T>);
};

export const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1)}GB`;

export const daysLeft = (iso: string) => {
  return Math.floor((new Date(iso).getTime() - Date.now()) / 86_400_000);
};

export const uptimeText = (sec: number) => {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  return d ? `${d}일 ${h}시간` : `${h}시간 ${Math.floor((sec % 3600) / 60)}분`;
};

export const time = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { hour12: false });
