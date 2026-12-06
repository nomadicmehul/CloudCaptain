import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const layoutPath =
  process.env.BRIDGE_LAYOUT_PATH ||
  fileURLToPath(new URL('../../website/src/components/CaptainsBridge/BridgeLayout.tsx', import.meta.url));

const stripComments = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const src = stripComments(readFileSync(layoutPath, 'utf8'));

test('Captain\'s Bridge renders no nested main landmark', () => {
  const mains = src.match(/<main\b/g) || [];
  assert.equal(mains.length, 0, `BridgeLayout.tsx renders ${mains.length} nested <main> landmark(s) inside Docusaurus's <main>`);
});

test('Captain\'s Bridge rail is not wrapped in an aside', () => {
  assert.doesNotMatch(
    src,
    /<aside\s+className=\{styles\.canvasRail\}/,
    'BridgeLayout.tsx wraps BridgeRail in an <aside>, nesting it inside BridgeRail\'s own <aside>',
  );
});
