import { Row, Stack } from './primitives/Layout';
import { Text } from './primitives/Text';
import { ProgressBar } from './primitives/Progress';
import { type Tone, usageTone } from './tone';

export const Meter = ({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: number;
  detail?: string;
  tone?: Tone;
}) => {
  const ratio = Math.max(0, Math.min(value, 1));
  const t = tone ?? usageTone(ratio);
  return (
    <Stack gap="sm">
      <Row align="baseline" justify="between">
        <Text tone="muted">{label}</Text>
        <Text mono size="xl" tone={t}>
          {Math.round(ratio * 100)}
          <Text size="xs" tone="faint">
            %
          </Text>
        </Text>
      </Row>
      <ProgressBar value={ratio} tone={t} size="regular" label={label} />
      {detail && (
        <Text mono size="caption" tone="faint">
          {detail}
        </Text>
      )}
    </Stack>
  );
};
