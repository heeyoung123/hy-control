import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseUpdates, type DiskHealth, type HostUpdates, type Power } from './checks';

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

// 서버 cron 이 30분마다 적는 smartctl -j 결과 (deploy/disk-health). 컨테이너엔 /var/log 가 /host/log 로 붙어 있다
const SMART = join(process.env.LOG_DIR || '/host/log', 'hy-control/smart.json');

/** 디스크 SMART 요약. 설치 안 했으면 null */
export async function diskHealth(): Promise<DiskHealth | null> {
  const raw = await read(SMART);
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    const n = j.nvme_smart_health_information_log ?? {};
    return {
      passed: j.smart_status?.passed ?? null,
      critical: n.critical_warning ?? 0,
      usedPct: n.percentage_used ?? null,
      mediaErrors: n.media_errors ?? 0,
      at: (j.local_time?.time_t ?? 0) * 1000,
    };
  } catch {
    return { passed: null, critical: 0, usedPct: null, mediaErrors: 0, at: 0 };
  }
}

const HOSTFS = process.env.HOSTFS || '/hostfs';

/** 우분투 업데이트 대기·재부팅 필요. 우분투가 아니거나 HOSTFS 가 없으면 null */
export async function hostUpdates(): Promise<HostUpdates | null> {
  const text = await read(join(HOSTFS, 'var/lib/update-notifier/updates-available'));
  if (text == null) return null;
  const [reboot, pkgs] = await Promise.all([read(join(HOSTFS, 'run/reboot-required')), read(join(HOSTFS, 'run/reboot-required.pkgs'))]);
  const autoAt = await stat(join(HOSTFS, 'var/log/unattended-upgrades/unattended-upgrades.log')).then((s) => s.mtimeMs, () => null);
  return { ...parseUpdates(text), reboot: reboot != null, rebootPkgs: [...new Set((pkgs ?? '').split('\n').filter(Boolean))], autoAt };
}
