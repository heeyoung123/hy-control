import { useState } from 'react';
import { Button } from './primitives/Button';
import { Frame } from './primitives/Frame';
import { Code } from './primitives/Text';

export const CopyCode = ({ text }: { text: string }) => {
  const [done, setDone] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setDone(true);
    setTimeout(() => setDone(false), 1500);
  };
  return (
    <Frame variant="code">
      <Code grow truncate size="xs" tone="muted">
        {text}
      </Code>
      <Button onClick={copy}>{done ? '복사됨' : '복사'}</Button>
    </Frame>
  );
};
