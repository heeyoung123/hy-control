import { Injectable } from '@nestjs/common';
import { readdir, readFile } from 'node:fs/promises';
import https from 'node:https';
import type { TLSSocket } from 'node:tls';
import { join } from 'node:path';
import type { Site } from '../types';
import { parseSites } from './parse';

const SITES_DIR = process.env.SITES_DIR || '/etc/nginx/sites-enabled';
const NGINX_PORT = Number(process.env.NGINX_PORT || 443); // 로컬 개발 때 SSH 터널 포트로
// 도메인별 상태 확인 경로. API 서버는 / 가 404 라서 헬스 체크 경로를 따로 쓴다. 형식: 도메인=경로,도메인=경로
const HEALTH_PATHS = new Map(
  (process.env.HEALTH_PATHS ?? '').split(',').filter(Boolean).map((kv) => kv.split('=') as [string, string]),
);

// 공인 IP 를 거치지 않고 로컬 nginx(127.0.0.1:443)에 도메인 이름으로 직접 물어본다.
// → 공유기 헤어핀 NAT 와 무관하게 "nginx + 앱이 살아있나"와 "인증서 만료일"을 한 번에 확인.
function probe(name: string): Promise<{ httpStatus: number | null; certExpires: string | null }> {
  return new Promise((resolve) => {
    const req = https.request(
      { host: '127.0.0.1', port: NGINX_PORT, servername: name, headers: { host: name }, path: HEALTH_PATHS.get(name) ?? '/', method: 'HEAD', rejectUnauthorized: false, timeout: 5000,
        // agent:false = 매번 새 TLS 연결. 세션 재사용(TLS1.3)되면 서버가 인증서를 안 보내 만료일을 못 읽는다.
        agent: false },
      (res) => {
        const cert = (res.socket as TLSSocket).getPeerCertificate();
        res.resume();
        resolve({ httpStatus: res.statusCode ?? null, certExpires: cert.valid_to ? new Date(cert.valid_to).toISOString() : null });
      },
    );
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve({ httpStatus: null, certExpires: null }));
    req.end();
  });
}

@Injectable()
export class NginxService {
  async sites(): Promise<Site[]> {
    const files = await readdir(SITES_DIR).catch(() => []);
    const sites: Site[] = [];
    for (const file of files) {
      const conf = await readFile(join(SITES_DIR, file), 'utf8');
      for (const s of parseSites(conf)) sites.push({ file, ...s });
    }
    await Promise.all(sites.filter((s) => s.ssl).map(async (s) => Object.assign(s, await probe(s.names[0]))));
    return sites;
  }
}
