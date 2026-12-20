// 웹의 함수·UI 경계 검사. 문자열 검색 대신 AST로 주석·문자열의 오탐 방지.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'apps/web/package.json'));
const ts = require('typescript');

export const isPrimitiveFile = (file) =>
  relative(join(root, 'apps/web/src/ui/primitives'), resolve(root, file))
    .split('\\')
    .join('/')
    .match(/^(?!\.\.(?:\/|$))[^/].*\.tsx?$/) !== null;

export const checkSource = (file, source) => {
  const primitive = isPrimitiveFile(file);
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const violations = [];
  const report = (node, message) => {
    const { line, character } = tree.getLineAndCharacterOfPosition(node.getStart(tree));
    violations.push(`${file}:${line + 1}:${character + 1} ${message}`);
  };
  const visit = (node) => {
    if (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) {
      report(node, '함수는 화살표 함수로 작성하세요.');
    }
    if (!primitive && (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node))) {
      const tag = node.tagName.getText(tree);
      if (/^[a-z]/.test(tag)) report(node, 'HTML/SVG 태그는 src/ui/primitives 안에서만 사용하세요.');
      for (const attr of node.attributes.properties) {
        if (ts.isJsxAttribute(attr) && ['className', 'style'].includes(attr.name.getText(tree))) {
          report(attr, '직접 스타일 대신 공통 컴포넌트의 토큰 속성을 사용하세요.');
        }
      }
    }
    if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      /^(#[\da-f]{3,8}|rgba?\(|hsla?\()/i.test(node.text)
    ) {
      report(node, '색상 값은 index.css 토큰으로 정의하세요.');
    }
    if (
      primitive &&
      ts.isImportDeclaration(node) &&
      /(?:^|\/)(?:api|components|pages)(?:\/|$)/.test(node.moduleSpecifier.text)
    ) {
      report(node, '기본 UI는 업무 API·페이지·업무 컴포넌트에 의존하지 않도록 작성하세요.');
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return violations;
};

const filesIn = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory()
      ? filesIn(path)
      : /\.tsx?$/.test(entry.name) && !entry.name.endsWith('.generated.ts')
        ? [path]
        : [];
  });

const main = () => {
  const src = join(root, 'apps/web/src');
  const files = filesIn(src);
  const violations = files.flatMap((file) => checkSource(relative(root, file), readFileSync(file, 'utf8')));
  if (violations.length) {
    console.error(violations.join('\n'));
    process.exitCode = 1;
  } else console.log(`✓ 웹 ${files.length}개 파일 검사 통과 — primitives 밖 네이티브 태그·직접 스타일 0건`);
};

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main();
