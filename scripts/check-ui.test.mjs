import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSource } from './check-ui.mjs';

const check = (source) => checkSource('apps/web/src/pages/Example.tsx', source);
const primitive = (source) => checkSource('apps/web/src/ui/primitives/Example.tsx', source);

test('페이지는 공통 컴포넌트와 토큰을 조합한다', () => {
  assert.deepEqual(check('export const Page = () => <Stack><Text size="xs" tone="muted">내용</Text></Stack>;'), []);
});

test('페이지의 HTML/SVG와 직접 스타일을 막는다', () => {
  assert.equal(check('const Page = () => <div className="text-xs" style={{ color: "red" }} />;').length, 3);
  assert.equal(check('const Page = () => <svg><path /></svg>;').length, 2);
  assert.equal(check('const Page = () => <Text className="text-xs" />;').length, 1);
});

test('기본 UI 안에서는 태그를 허용하되 함수와 색상 규칙은 유지한다', () => {
  assert.deepEqual(primitive('const Text = () => <p className="text-ink" />;'), []);
  assert.equal(primitive('function Text() { return <p />; }').length, 1);
  assert.equal(primitive('const color = "#ffffff";').length, 1);
  assert.equal(check('const run = function () {};').length, 1);
});

test('주석·문자열의 태그는 코드로 오인하지 않는다', () => {
  assert.deepEqual(check('// function Page() {}\nconst example = "<div className=...>";'), []);
});

test('UI 폴더의 조합 컴포넌트도 태그·직접 스타일을 검사한다', () => {
  assert.equal(checkSource('apps/web/src/ui/Panel.tsx', 'const Panel = () => <section />;').length, 1);
  assert.equal(
    checkSource('apps/web/src/ui/Chart.tsx', 'const Chart = () => <svg style={{ width: 10 }} />;').length,
    2,
  );
  assert.equal(
    checkSource('apps/web/src/components/TopologyGraph.tsx', 'const Graph = () => <Frame className="x" />;').length,
    1,
  );
});

test('기본 UI가 업무 데이터 계층을 끌어오는 것을 막는다', () => {
  assert.equal(primitive("import type { SystemInfo } from '../../api';").length, 1);
  assert.equal(primitive("import { Page } from '../../pages/Example';").length, 1);
  assert.deepEqual(primitive("import { space } from '../tokens';"), []);
});
