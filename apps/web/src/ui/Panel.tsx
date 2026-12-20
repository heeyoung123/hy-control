import type { ReactNode } from 'react';
import { columnSpan } from './tokens';
import { Frame, Heading } from './primitives/Frame';
import { Row } from './primitives/Layout';

export const Panel = ({
  title,
  aside,
  alert,
  span = 'auto',
  children,
}: {
  title: string;
  aside?: ReactNode;
  alert?: boolean;
  span?: keyof typeof columnSpan;
  children: ReactNode;
}) => (
  <Frame as="section" variant="panel" tone={alert ? 'bad' : 'default'} span={span}>
    <Frame as="header" variant="panelHeader">
      <Heading tone={alert ? 'bad' : 'default'}>{title}</Heading>
      {aside && (
        <Row push wrap>
          {aside}
        </Row>
      )}
    </Frame>
    <Frame variant="panelBody">{children}</Frame>
  </Frame>
);
