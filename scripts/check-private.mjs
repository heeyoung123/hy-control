// 커밋에 운영 정보(실제 IP, 도메인, 계정 이름, 홈 경로)가 섞이는 걸 막는다. (kscold-control 의 check-public-source 를 줄인 것)
//   node scripts/check-private.mjs           추적 중인 파일 전체
//   node scripts/check-private.mjs --staged  커밋하려는 줄만 (pre-commit 훅)
// 금지어: $(git rev-parse --git-common-dir)/private-denylist 에 한 줄씩. 이 파일은 커밋되지 않는다.
// 정말 필요한 줄은 끝에 `private-allow` 주석.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (...a) => execFileSync('git', a, { encoding: 'utf8' });
const denyFile = join(git('rev-parse', '--git-common-dir').trim(), 'private-denylist');
const deny = existsSync(denyFile) ? readFileSync(denyFile, 'utf8').split('\n').map((s) => s.trim()).filter((s) => s && !s.startsWith('#')) : [];

// 공인 IP 는 예시 대역(RFC 5737)과 잘 알려진 공용 주소만 허용. 사설 대역 실제 값은 금지어로 막는다.
const OK_IP = /^(?:127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.|1\.1\.1\.1$|8\.8\.8\.8$|100\.64\.0\.0$|255\.)/;
const IP = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;

function lines() {
  if (process.argv.includes('--staged')) {
    let file = '';
    const out = [];
    for (const l of git('diff', '--cached', '-U0', '--no-color').split('\n')) {
      if (l.startsWith('+++ b/')) file = l.slice(6);
      else if (l.startsWith('+') && !l.startsWith('+++')) out.push([file, l.slice(1)]);
    }
    return out;
  }
  return git('ls-files', '-z', '-c', '-o', '--exclude-standard').split('\0').filter(Boolean).filter((f) => !/\.(png|jpg|ico|woff2?)$|pnpm-lock\.yaml$/.test(f) && existsSync(f))
    .flatMap((f) => readFileSync(f, 'utf8').split('\n').map((l) => [f, l]));
}

const bad = [];
for (const [file, line] of lines()) {
  if (line.includes('private-allow') || file === 'scripts/check-private.mjs') continue;
  for (const ip of line.match(IP) ?? []) if (!OK_IP.test(ip)) bad.push(`${file}: 실제 IP 같음 → ${ip}`);
  for (const w of deny) if (line.toLowerCase().includes(w.toLowerCase())) bad.push(`${file}: 금지어 "${w}"`);
}
if (bad.length) {
  console.error(`✖ 운영 정보가 섞였어요 (예시 값이나 .env 로 옮기세요)\n  ${[...new Set(bad)].join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ 운영 정보 없음 (금지어 ${deny.length}개 확인)`);
