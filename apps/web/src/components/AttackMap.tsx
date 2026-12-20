import type { SecuritySummary } from '../api';
import { Grid, Link, List, ListItem, Panel, Paragraph, RankingItem, Stack, Text, WorldMap } from '../ui';

type Country = SecuritySummary['countries'][number];

const names = new Intl.DisplayNames(['ko'], { type: 'region' });
export const countryName = (code: string | null) => (code ? (names.of(code) ?? code) : '알 수 없음');
/** ISO 두 글자 → 국기 이모지 (지역 표시 문자 두 개) */
export const flag = (code: string | null) =>
  code ? String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '🏳️';

/** 공통 지도·순위 UI에 보안 데이터만 연결. */
export const AttackMap = ({ countries, ready }: { countries: Country[]; ready: boolean }) => {
  const top = countries.slice(0, 10);

  return (
    <Panel
      title="공격 지도 (24시간 털기 IP)"
      aside={
        // DB-IP Lite 는 CC BY 4.0: 출처 표시 필수
        <Link href="https://db-ip.com" target="_blank" rel="noreferrer">
          IP Geolocation by DB-IP
        </Link>
      }
    >
      {!ready ? (
        <Paragraph tone="faint">
          위치 DB 를 받는 중이에요 (처음 한 번, 1분 정도). 받으면 자동으로 지도가 떠요.
        </Paragraph>
      ) : (
        <Grid columns="map" gap="xl">
          <WorldMap
            label="나라별 털기 요청 지도"
            tone="scanner"
            points={countries.map((country) => ({
              code: country.code,
              weight: country.hits,
              label: `${countryName(country.code)} 요청 ${country.hits.toLocaleString()}`,
              data: country,
            }))}
            renderTooltip={(country) => (
              <Stack gap="none">
                <Text size="caption" weight="medium">
                  {flag(country.code)} {countryName(country.code)}
                </Text>
                <Text size="caption" mono tone="muted">
                  요청 {country.hits.toLocaleString()} · IP {country.ips} · 차단 {country.banned}
                </Text>
              </Stack>
            )}
          />
          <List ordered>
            {top.map((country) => (
              <RankingItem
                key={country.code ?? '?'}
                icon={flag(country.code)}
                label={countryName(country.code)}
                value={country.hits}
                ratio={country.hits / (top[0]?.hits || 1)}
                tone="scanner"
                detail={`IP ${country.ips}${country.banned ? ` · 차단 ${country.banned}` : ''}`}
              />
            ))}
            {top.length === 0 && (
              <ListItem>
                <Text tone="faint">최근 24시간 털기 시도 없음</Text>
              </ListItem>
            )}
          </List>
        </Grid>
      )}
    </Panel>
  );
};
