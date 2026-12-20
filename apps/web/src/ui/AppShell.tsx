import type { ReactNode } from 'react';
import { Tabs } from './primitives/Tabs';
import { Led } from './primitives/Led';
import { Row, Stack } from './primitives/Layout';
import { Text } from './primitives/Text';
import { Frame, Heading, Divider } from './primitives/Frame';
import type { Tone } from './tone';

export const AppShell = <T extends string>({
  hostname,
  connection,
  uptime,
  pages,
  page,
  onPageChange,
  children,
}: {
  hostname?: string;
  connection: Tone;
  uptime?: string;
  pages: readonly T[];
  page: T;
  onPageChange: (page: T) => void;
  children: ReactNode;
}) => (
  <Frame variant="app">
    <Frame as="header" variant="appHeader">
      <Row wrap justify="between" gap="xl">
        <Stack gap="sm">
          <Text size="xs" tone="faint" mono>
            {hostname ?? 'hq'} ~
          </Text>
          <Heading level={1}>HOME::CTL</Heading>
        </Stack>
        <Row>
          <Led tone={connection} label="서버 연결" />
          <Text size="xs" tone={connection === 'ok' ? 'ok' : connection === 'bad' ? 'bad' : 'muted'}>
            {connection === 'ok' ? '연결됨' : connection === 'bad' ? '연결 끊김' : '연결 중…'}
          </Text>
          {uptime && (
            <>
              <Divider />
              <Text size="xs" tone="muted" mono>
                up {uptime}
              </Text>
            </>
          )}
        </Row>
      </Row>
      <Frame variant="navigation">
        <Frame as="nav" aria-label="주 메뉴">
          <Tabs items={pages} value={page} onChange={onPageChange} />
        </Frame>
        {hostname && (
          <Text size="caption" mono tone="faint" truncate>
            {hostname}
          </Text>
        )}
      </Frame>
    </Frame>
    <Frame as="main" variant="main">
      {children}
    </Frame>
  </Frame>
);
