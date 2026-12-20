import type { ReactNode } from 'react';
import { Card, Row, Stack } from './primitives/Layout';
import { Text } from './primitives/Text';
import { Led } from './primitives/Led';
import type { Tone } from './tone';

export const Stat = ({
  label,
  value,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  tone?: 'default' | 'bad' | 'ok';
}) => (
  <Card>
    <Stack gap="xs">
      <Text size="xs" tone="muted">
        {label}
      </Text>
      <Text size="stat" mono tone={tone}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </Text>
    </Stack>
  </Card>
);

export const CheckCard = ({
  label,
  value,
  tone,
  status,
  detail,
}: {
  label: string;
  value: ReactNode;
  tone: Tone;
  status: string;
  detail?: string;
}) => (
  <Card tone={tone === 'bad' ? 'bad' : 'default'}>
    <Stack gap="xs">
      <Row>
        <Led tone={tone} label={status} />
        <Text size="xs" tone="muted">
          {label}
        </Text>
        <Text push size="caption" tone={tone}>
          {status}
        </Text>
      </Row>
      <Text mono size="lg">
        {value}
      </Text>
      {detail && (
        <Text size="caption" tone="faint" truncate title={detail}>
          {detail}
        </Text>
      )}
    </Stack>
  </Card>
);
