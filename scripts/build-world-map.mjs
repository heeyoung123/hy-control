// 보안 탭 '공격 지도'의 세계 지도를 Natural Earth 1:110m 국가 경계(공개 도메인)에서 만든다.
// 원본은 저장소에 넣지 않고, 버전 고정 주소에서 받아 SHA-256 으로 같은 파일인지 확인한다. (kscold-control 과 같은 원본)
//   node scripts/build-world-map.mjs   →  apps/web/src/world-map.generated.ts
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const SOURCE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_admin_0_countries.geojson';
const SHA256 = '6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f';
const OUT = new URL('../apps/web/src/world-map.generated.ts', import.meta.url);

// 남극 뺀 등장방형 투영. 화면에서 나라 점을 찍을 때도 같은 좌표계
const NORTH = 84;
const SOUTH = -58;
const WIDTH = 720;
const k = WIDTH / 360;
const x = (lon) => +((lon + 180) * k).toFixed(1);
const y = (lat) => +((NORTH - Math.max(SOUTH, Math.min(NORTH, lat))) * k).toFixed(1);

const raw = Buffer.from(await (await fetch(SOURCE)).arrayBuffer());
const hash = createHash('sha256').update(raw).digest('hex');
if (hash !== SHA256) throw new Error(`원본이 다름: ${hash}`);

let d = '';
const centers = {};
for (const f of JSON.parse(raw).features) {
  const p = f.properties;
  const code = p.ISO_A2 !== '-99' ? p.ISO_A2 : p.ISO_A2_EH; // 프랑스·노르웨이는 ISO_A2 가 -99
  if (/^[A-Z]{2}$/.test(code) && code !== 'AQ') centers[code] = [x(p.LABEL_X), y(p.LABEL_Y)];
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys)
    for (const ring of poly) {
      if (ring.every(([, lat]) => lat < SOUTH)) continue;
      let prev = '';
      ring.forEach(([lon, lat], i) => {
        const pt = `${x(lon)} ${y(lat)}`;
        if (pt !== prev) d += `${i ? 'L' : 'M'}${pt}`;
        prev = pt;
      });
      d += 'Z';
    }
}

writeFileSync(
  OUT,
  `// 생성 파일: scripts/build-world-map.mjs. 손으로 고치지 않는다.
// 자료: Natural Earth 1:110m 국가 경계 (공개 도메인) https://www.naturalearthdata.com
export const WORLD = { width: ${WIDTH}, height: ${y(SOUTH)}, north: ${NORTH}, k: ${k} } as const;
/** 나라 대표 좌표 (Natural Earth LABEL_X/Y), ISO 3166-1 두 글자 → [x, y] */
export const CENTERS: Record<string, readonly [number, number]> = ${JSON.stringify(centers)};
export const WORLD_PATH = ${JSON.stringify(d)};
`,
);
console.log(`나라 ${Object.keys(centers).length}개, 경로 ${(d.length / 1024).toFixed(0)}KB`);
