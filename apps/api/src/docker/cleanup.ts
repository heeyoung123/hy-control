// Docker 디스크 정리 규칙 (kscold docker-cleanup 을 우리 서버에 맞춤). 순수 함수 (logic.test.ts)

export interface DfImage {
  Id: string;
  RepoTags: string[] | null;
  Size: number;
  Containers: number;
  Created: number;
}

export interface DfBuildCache {
  Size: number;
  InUse: boolean;
  /** 남아 있는 이미지와 층을 같이 쓰는 캐시: 이미지를 지우기 전엔 못 지움 */
  Shared?: boolean;
  LastUsedAt?: string | null;
  CreatedAt: string;
}

const repoOf = (tag: string) => tag.slice(0, tag.lastIndexOf(':'));

/**
 * 지워도 되는 이미지 = 같은 저장소의 다른 버전이 지금 돌고 있는 '옛 버전' 중 직전 하나를 뺀 나머지 + 이름 없는(<none>) 이미지.
 * 남기는 것:
 * - 컨테이너가 쓰는 이미지
 * - 앱마다 **직전 버전 하나**: 포퐁 배포 스크립트가 손으로 되돌릴 수 있게 일부러 남기는 것 (우리 `:prev` 도 같은 뜻)
 * - node·playwright·nginx 처럼 돌고 있는 버전이 없는 도구 이미지 (빌드·E2E 때마다 다시 받지 않게)
 */
export function oldVersions(images: DfImage[]): DfImage[] {
  const running = new Set(images.filter((i) => i.Containers > 0).flatMap((i) => (i.RepoTags ?? []).map(repoOf)));
  const old = images.filter((i) => {
    if (i.Containers > 0) return false;
    const tags = (i.RepoTags ?? []).filter((t) => t !== '<none>:<none>');
    return tags.length === 0 || tags.every((t) => running.has(repoOf(t)));
  });
  // 저장소마다 가장 최근 옛 버전(직전)은 남긴다. 이름 없는 이미지는 저장소가 없으니 다 지움
  const newestPerRepo = new Map<string, DfImage>();
  for (const i of old) {
    const tag = i.RepoTags?.find((t) => t !== '<none>:<none>');
    if (!tag) continue;
    const cur = newestPerRepo.get(repoOf(tag));
    if (!cur || i.Created > cur.Created) newestPerRepo.set(repoOf(tag), i);
  }
  const keep = new Set(newestPerRepo.values());
  return old.filter((i) => !keep.has(i));
}

/** 빌드 캐시는 최근 것 이만큼만 남기고 오래된 것부터 지운다 (다음 빌드가 다 새로 받지 않게). 지워도 데이터는 안 잃음 */
export const CACHE_KEEP_BYTES = 2 * 1024 ** 3;

export function cacheSizes(items: DfBuildCache[], keep = CACHE_KEEP_BYTES) {
  const sum = (xs: DfBuildCache[]) => xs.reduce((s, b) => s + b.Size, 0);
  const deletable = sum(items.filter((b) => !b.InUse && !b.Shared));
  return { total: sum(items), deletable, keep, reclaimable: Math.max(0, deletable - keep) };
}

export interface DockerEvent {
  at: number;
  container: string;
  action: 'create' | 'start' | 'stop' | 'die' | 'destroy' | 'oom' | 'restart';
  image: string;
  exitCode: number | null;
}

const KEEP = new Set(['create', 'start', 'die', 'destroy', 'oom']);

/** /events 응답(JSON 줄들) → 컨테이너 생애 기록만. exec(백업 등), kill(stop 직전 신호)은 뺀다 */
export function parseEvents(text: string): DockerEvent[] {
  const out: DockerEvent[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const e = JSON.parse(line);
    if (e.Type !== 'container' || !KEEP.has(e.Action)) continue;
    const a = e.Actor?.Attributes ?? {};
    out.push({
      at: (e.timeNano ? Math.floor(e.timeNano / 1e6) : e.time * 1000),
      container: a.name ?? '',
      action: e.Action,
      image: a.image ?? '',
      exitCode: a.exitCode != null ? Number(a.exitCode) : null,
    });
  }
  return out;
}

export type ActivityKind = 'deploy' | 'run' | 'restart' | 'start' | 'stop' | 'killed' | 'crash' | 'oom' | 'remove';

export interface ContainerActivity {
  at: number;
  container: string;
  kind: ActivityKind;
  image: string;
  exitCode: number | null;
}

const GROUP_MS = 120_000;

/**
 * 같은 컨테이너의 2분 안 이벤트를 한 줄로 묶는다. 배포 한 번이 '만듦·멈춤·지움·시작' 네 줄로 보이지 않게.
 * compose 가 바꿔 끼울 때 붙이는 임시 이름(`<12자리>_이름`)도 원래 이름으로.
 */
export function groupEvents(events: DockerEvent[]): ContainerActivity[] {
  const name = (n: string) => n.replace(/^[0-9a-f]{12}_/, '');
  const groups: DockerEvent[][] = [];
  const open = new Map<string, DockerEvent[]>();
  for (const e of [...events].sort((a, b) => a.at - b.at)) {
    const key = name(e.container);
    const g = open.get(key);
    if (g && e.at - g[0].at <= GROUP_MS) g.push(e);
    else {
      const ng = [e];
      groups.push(ng);
      open.set(key, ng);
    }
  }
  return groups
    .map((g): ContainerActivity => {
      const has = (a: DockerEvent['action']) => g.some((e) => e.action === a);
      const die = g.filter((e) => e.action === 'die').at(-1);
      const created = g.find((e) => e.action === 'create');
      const last = g.at(-1)!;
      const startIdx = g.findIndex((e) => e.action === 'start');
      const kind: ActivityKind = has('oom')
        ? 'oom'
        : created && startIdx >= 0 && last.action === 'destroy' && g.slice(startIdx).some((e) => e.action === 'die')
          ? 'run' // docker run --rm: 만들고 돌리고 끝나면 지움 (E2E, 일회용 명령)
          : created && startIdx >= 0
            ? 'deploy'
            : startIdx >= 0
              ? die && g.indexOf(die) < startIdx
                ? 'restart'
                : 'start'
              : die
                ? die.exitCode === 0 || die.exitCode === 143
                  ? 'stop'
                  : die.exitCode === 137
                    ? 'killed'
                    : 'crash'
                : 'remove';
      return { at: g[0].at, container: name(g[0].container), kind, image: (created ?? last).image, exitCode: die?.exitCode ?? null };
    })
    .sort((a, b) => b.at - a.at);
}
