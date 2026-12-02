import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const read = (rel) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const css = stripComments(read('../../website/src/css/custom.css'));
const journey = read('../../website/src/pages/journey.tsx');

test('hidden scroll-reveal state applies only when scripting is enabled', () => {
  assert.match(
    css,
    /@media \(scripting: enabled\)\s*\{\s*\.reveal\s*\{\s*opacity:\s*0;/,
    'the hidden .reveal state is not gated by @media (scripting: enabled)',
  );
});

test('category-card offset applies only when scripting is enabled', () => {
  assert.match(
    css,
    /@media \(scripting: enabled\)\s*\{\s*\.category-card\.reveal\s*\{\s*transform:\s*translateY\(30px\)/,
    'the category-card reveal offset is not gated by @media (scripting: enabled)',
  );
});

test('journey terminal clears its transcript before paint, not after', () => {
  assert.match(
    journey,
    /useLayoutEffect\(\(\) => \{\s*if \(!prefersReducedMotion\(\)\) setVisibleLines\(0\);\s*\}, \[\]\);/,
    'TerminalIntro must clear visibleLines in useLayoutEffect, skipped under reduced motion',
  );
});

test('count-up starts at 0 before paint and does not reset after the observer fires', () => {
  assert.match(
    journey,
    /useLayoutEffect\(\(\) => \{\s*if \(!prefersReducedMotion\(\)\) setCount\(0\);\s*\}, \[\]\);/,
    'useCountUp must set count to 0 in useLayoutEffect, skipped under reduced motion',
  );
  assert.doesNotMatch(
    journey,
    /if \(!started\) return;\s*setCount\(0\);/,
    'useCountUp still resets count to 0 after the observer fires',
  );
});
