import { Paragraph } from './primitives/Text';

/** 조회 중·조회 실패 상태를 공통 표시. */
export const QueryState = ({ error, loading }: { error: unknown; loading: boolean }) => {
  if (error)
    return (
      <Paragraph size="xs" tone="bad">
        불러오기 실패: {(error as Error).message}
      </Paragraph>
    );
  if (loading)
    return (
      <Paragraph size="xs" tone="faint">
        불러오는 중…
      </Paragraph>
    );
  return null;
};
