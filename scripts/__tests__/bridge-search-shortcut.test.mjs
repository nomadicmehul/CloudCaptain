import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const layoutPath =
  process.env.BRIDGE_LAYOUT_PATH ||
  fileURLToPath(new URL('../../website/src/components/CaptainsBridge/BridgeLayout.tsx', import.meta.url));

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const src = stripComments(readFileSync(layoutPath, 'utf8'));

test('"/" shortcut targets the search plugin input and only prevents default when it focuses it', () => {
  const block = src.match(/case '\/':[\s\S]*?\n\s*break;/);
  assert.ok(block, 'no case "/" block found in BridgeLayout.tsx');
  assert.match(block[0], /navbar__search-input/, 'the "/" handler does not target the navbar__search-input search box');
  assert.match(block[0], /if \(searchInput\)\s*\{[^}]*focus\(\)[^}]*preventDefault\(\)[^}]*\}/,
    'preventDefault must run only inside the branch where the search input was found and focused');
});
