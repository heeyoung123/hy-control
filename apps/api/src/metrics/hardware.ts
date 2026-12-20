import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Power } from './checks';

// 노트북 서버라 온도와 전원(어댑터 빠지면 배터리로 버팀)이 중요하다. /sys 는 컨테이너 안에서도 호스트 값.
const SYS = process.env.SYS_DIR || '/sys';
const read = (p: string) => readFile(p, 'utf8').then((s) => s.trim(), () => null);

/** CPU 패키지 온도 °C. 없으면 열 센서 중 가장 높은 값, 그것도 없으면 null */
export async function cpuTemp(): Promise<number | null> {
  const base = join(SYS, 'class/thermal');
  const zones = await readdir(base).catch(() => [] as string[]);
  let pkg: number | null = null;
  let max: number | null = null;
  for (const z of zones.filter((z) => z.startsWith('thermal_zone'))) {
    const [type, temp] = await Promise.all([read(join(base, z, 'type')), read(join(base, z, 'temp'))]);
    const c = temp ? Number(temp) / 1000 : NaN;
    if (!Number.isFinite(c) || c <= 0) continue;
    if (type === 'x86_pkg_temp') pkg = c;
    max = Math.max(max ?? c, c);
  }
  return pkg ?? max;
}


export async function power(): Promise<Power> {
  const base = join(SYS, 'class/power_supply');
  const out: Power = { ac: null, battery: null, charging: null };
  for (const d of await readdir(base).catch(() => [] as string[])) {
    const type = await read(join(base, d, 'type'));
    if (type === 'Mains') out.ac = (await read(join(base, d, 'online'))) === '1';
    if (type === 'Battery') {
      out.battery = Number(await read(join(base, d, 'capacity'))) || null;
      out.charging = (await read(join(base, d, 'status'))) === 'Charging';
    }
  }
  return out;
}
