// IP → 나라 (ISO 3166-1 두 글자). DB-IP Country Lite CSV (CC BY 4.0, 화면에 출처 표시 필요).
// 순수 함수 (logic.test.ts). 받기·갱신은 geo.service.ts
// ponytail: IPv4 만. 지금 nginx 는 IPv4 로만 받는다. IPv6 를 열면 BigInt 로 같은 이진 탐색 추가

export interface GeoTable {
  starts: Uint32Array;
  ends: Uint32Array;
  codes: string[];
}

const ip4 = (ip: string): number | null => {
  const p = ip.split('.');
  if (p.length !== 4) return null;
  let n = 0;
  for (const s of p) {
    const v = Number(s);
    if (!Number.isInteger(v) || v < 0 || v > 255 || s === '') return null;
    n = n * 256 + v;
  }
  return n;
};

/** "192.0.2.0,192.0.2.255,AU" 같은 줄들. IPv6 줄과 ZZ(미배정)는 건너뜀. 파일은 시작 주소 순 */
export function parseGeoCsv(text: string): GeoTable {
  const starts: number[] = [];
  const ends: number[] = [];
  const codes: string[] = [];
  for (const line of text.split('\n')) {
    const [a, b, c] = line.split(',');
    if (!c || a.includes(':')) continue;
    const s = ip4(a);
    const e = ip4(b);
    const code = c.trim();
    if (s == null || e == null || code === 'ZZ') continue;
    starts.push(s);
    ends.push(e);
    codes.push(code);
  }
  return { starts: Uint32Array.from(starts), ends: Uint32Array.from(ends), codes };
}

export function countryOf(t: GeoTable, ip: string): string | null {
  const n = ip4(ip.replace(/^::ffff:/, ''));
  if (n == null) return null;
  let lo = 0;
  let hi = t.starts.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t.starts[mid] > n) hi = mid - 1;
    else if (t.ends[mid] < n) lo = mid + 1;
    else return t.codes[mid];
  }
  return null;
}
