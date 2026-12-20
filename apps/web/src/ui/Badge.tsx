import type { ReactNode } from 'react';
import { Led } from './primitives/Led';
import { Inline } from './primitives/Layout';
import { Text } from './primitives/Text';
import type { Tone } from './tone';

export const Badge = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <Inline gap="sm">
    <Led tone={tone} />
    <Text size="xs" weight="medium" tone={tone}>
      {children}
    </Text>
  </Inline>
);
