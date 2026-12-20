import type { IpRecord } from '../types';

// 조회 실패(ip=null)는 "모름"이지 "틀림"이 아니다 → 오탐 알림 방지.
export function staleRecords(publicIp: string, records: IpRecord[]): string[] {
  return records.filter((r) => r.ip !== null && r.ip !== publicIp).map((r) => r.name);
}
