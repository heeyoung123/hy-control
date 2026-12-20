// 상태 → 색 토큰. 모든 상태 표시(Led, Badge, Meter)가 이것 하나를 쓴다.
export type Tone = 'ok' | 'warn' | 'bad' | 'off';

export const toneBg: Record<Tone, string> = { ok: 'bg-ok', warn: 'bg-warn', bad: 'bg-bad', off: 'bg-ink-faint' };
export const toneText: Record<Tone, string> = { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', off: 'text-ink-faint' };

/** 사용률(0~1) → 상태 */
export const usageTone = (ratio: number): Tone => (ratio > 0.9 ? 'bad' : ratio > 0.75 ? 'warn' : 'ok');
