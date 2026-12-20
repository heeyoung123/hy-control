# 공통 UI

- `ui/primitives/`: HTML/SVG를 그리는 기본 컴포넌트와 외부 UI 라이브러리 어댑터. 이곳에서만 네이티브 태그·직접 스타일 허용
- `ui/`의 나머지 파일: 기본 UI를 조합하는 패널·앱 셸·미터·차트. 네이티브 태그·직접 스타일 사용하지 않음
- 페이지와 `components/`: 쿼리·상태·업무 데이터 연결과 공통 UI 조합. `AttackMap`, `TopologyGraph`도 같은 규칙 적용
- 기본 UI는 업무 API·페이지·업무 컴포넌트에 의존하지 않음. SVG·좌표·진행률처럼 렌더링에 필요한 입력만 전달
- `index.css`: 색·간격·글자 크기의 실제 값. `tokens.ts`: 선택 가능한 토큰·레이아웃·표면 변형
- `primitives/Layout.tsx`: `Stack`, `Row`, `Grid`, `Card`, `List`. `primitives/Text.tsx`: 글자·문단·강조
- `primitives/Frame.tsx`: 의미 있는 태그·표면·슬롯. `primitives/Progress.tsx`: 진행률·미터 막대
- `primitives/Svg.tsx`, `Plot.tsx`, `WorldMap.tsx`: SVG·도표·지도 렌더링. `Diagram.tsx`, `FlowEdge.tsx`: 구조도 라이브러리 어댑터·연결선
- `pnpm check:ui`: 웹 전체 검사. `ui/` 전체 예외 없이 기본 UI 경계·화살표 함수·색상 하드코딩·의존 방향 검사

```tsx
export const Summary = () => (
  <Panel title="요약">
    <Stack gap="md">
      <Text size="xs" tone="muted">현재 상태</Text>
      <Row justify="between">
        <Text weight="medium">응답 시간</Text>
        <Text mono tone="ok">12ms</Text>
      </Row>
    </Stack>
  </Panel>
);
```
