// 점검표 알림 규칙 (kscold uptime 방식). 순수 함수 (logic.test.ts)
// - 같은 상태가 연속 2번(=2분)이어야 확정. 순간 끊김에 알림이 오지 않게
// - 확정 상태가 바뀔 때만 알림. 처음 확정된 '정상'은 조용히 기준으로만
// - 'off'(정보 없음)는 판단하지 않음
import type { Check } from '../metrics/checks';

export const CONFIRM = 2;
type Level = 'ok' | 'warn' | 'bad';

export interface Track {
  last: Level | null;
  streak: number;
  /** 마지막으로 알렸거나 기준으로 삼은 상태 */
  settled: Level | null;
}

export const emptyTrack = (): Track => ({ last: null, streak: 0, settled: null });

/** 한 번 관측 → 새 기록, 그리고 알릴 상태 (없으면 null) */
export function step(t: Track, tone: Check['tone']): { track: Track; notify: Level | null } {
  if (tone === 'off') return { track: t, notify: null };
  const streak = tone === t.last ? t.streak + 1 : 1;
  const track = { last: tone, streak, settled: t.settled };
  if (streak < CONFIRM || tone === t.settled) return { track, notify: null };
  track.settled = tone;
  if (t.settled === null && tone === 'ok') return { track, notify: null }; // 처음부터 정상이면 조용히
  return { track, notify: tone };
}

const ICON = { ok: '🟢', warn: '🟡', bad: '🔴' } as const;
const WORD = { ok: '복구', warn: '주의', bad: '장애' } as const;

/** 디스코드 한 메시지로 묶는다 */
export function message(host: string, changes: { check: Check; level: Level }[]): string {
  const lines = changes.map(({ check: c, level }) => {
    const why = level === 'ok' ? '' : c.detail ? ` — ${c.detail}` : '';
    const fix = c.key === 'dns' && level !== 'ok' ? '\n   → https://dns.gabia.com 에서 A 레코드를 새 IP 로' : '';
    return `${ICON[level]} **${c.label}** ${WORD[level]}: ${c.value}${why}${fix}`;
  });
  return `**${host}**\n${lines.join('\n')}`;
}
