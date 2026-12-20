import type { ReactNode } from 'react';
import { type DataTone } from './tokens';
import { Row, Stack } from './primitives/Layout';
import { Text } from './primitives/Text';
import { ProgressBar } from './primitives/Progress';
import { ListItem } from './primitives/Layout';
import { Frame } from './primitives/Frame';

export const RankingItem = ({
  icon,
  label,
  value,
  ratio,
  detail,
  tone = 'normal',
}: {
  icon: ReactNode;
  label: string;
  value: number;
  ratio: number;
  detail: ReactNode;
  tone?: DataTone;
}) => (
  <ListItem variant="ranking">
    <Text size="base">{icon}</Text>
    <Stack gap="xs">
      <Row align="baseline" justify="between">
        <Text truncate>{label}</Text>
        <Text mono size="xs">
          {value.toLocaleString()}
        </Text>
      </Row>
      <ProgressBar value={ratio} tone={tone} />
    </Stack>
    <Frame as="span" variant="rankingDetail">
      <Text mono size="caption" tone="faint">
        {detail}
      </Text>
    </Frame>
  </ListItem>
);
