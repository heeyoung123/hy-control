// 도메인 탭: nginx server 블록 목록 → 도메인마다 한 줄. 순수 함수 (domains.test.ts)
// 블록은 도메인보다 많다: 80(http→https 이동) + 443(본체) + www 443(대표 주소로 이동, 인증서 때문에 따로 필요)
import type { Container, Site } from '../../api/src/types';

export interface DomainRow {
  name: string;
  /** site: 앱으로 연결, redirect: 다른 도메인으로 이동, http-only: 443 없이 80 만 */
  kind: 'site' | 'redirect' | 'http-only';
  /** 연결된 컨테이너 이름 (site) */
  container: string | null;
  port: number | null;
  /** 이동할 곳 (redirect) */
  redirectTo: string | null;
  /** http:// 로 오면 https 로 보내는지 */
  httpsRedirect: boolean;
  httpStatus: number | null;
  certExpires: string | null;
  files: string[];
}

const portOf = (upstream: string) => Number(upstream.match(/:(\d+)\/?$/)?.[1]) || null;
// "308 https://example.com$request_uri" → example.com, "$host" 면 null
const redirectHost = (r: string) => r.match(/https?:\/\/([^/$\s]+)/)?.[1] ?? null;
const toHttps = (r: string | null) => !!r && /\bhttps:\/\//.test(r);

export const groupDomains = (sites: Site[], containers: Container[]): DomainRow[] => {
  const names = [...new Set(sites.flatMap((s) => s.names))].filter((n) => n !== '_' && n !== 'localhost');
  const rows = names.map((name): DomainRow => {
    const mine = sites.filter((s) => s.names.includes(name));
    const tls = mine.find((s) => s.ssl);
    const plain = mine.find((s) => !s.ssl);
    const port = tls?.upstream ? portOf(tls.upstream) : null;
    const target = tls?.redirect ? redirectHost(tls.redirect) : null;
    return {
      name,
      kind: !tls ? 'http-only' : tls.upstream ? 'site' : 'redirect',
      container: port != null ? (containers.find((c) => c.publicPorts.includes(port))?.name ?? null) : null,
      port,
      redirectTo: target,
      httpsRedirect: toHttps(plain?.redirect ?? null),
      httpStatus: tls?.httpStatus ?? null,
      certExpires: tls?.certExpires ?? null,
      files: [...new Set(mine.map((s) => s.file))],
    };
  });
  const order = { site: 0, redirect: 1, 'http-only': 2 } as const;
  return rows.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
};
