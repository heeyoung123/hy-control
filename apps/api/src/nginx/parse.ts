// ponytail: 정규식 파서. nginx 문법 전체(include, 중첩 location 안의 server_name 등)는 못 읽음.
// server 블록의 server_name / listen 443 / proxy_pass / return 30x 만 필요해서 이걸로 충분.
export interface ParsedSite {
  names: string[];
  ssl: boolean;
  upstream: string | null;
  redirect: string | null;
}

export function parseSites(conf: string): ParsedSite[] {
  const text = conf.replace(/#.*$/gm, '');
  const sites: ParsedSite[] = [];
  for (const block of text.split(/\bserver\s*\{/).slice(1)) {
    const names = block.match(/server_name\s+([^;]+);/)?.[1];
    if (!names) continue;
    sites.push({
      names: names.trim().split(/\s+/),
      ssl: /listen\s+[^;]*\b443\b/.test(block),
      upstream: block.match(/proxy_pass\s+([^;]+);/)?.[1] ?? null,
      redirect: block.match(/return\s+(30\d\s+[^;]+);/)?.[1] ?? null,
    });
  }
  return sites;
}
