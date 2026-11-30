import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const quizPath =
  process.env.QUIZ_PATH ||
  fileURLToPath(new URL('../../website/src/components/Curriculum/Quiz.tsx', import.meta.url));
const cssPath =
  process.env.QUIZ_CSS_PATH ||
  fileURLToPath(new URL('../../website/src/components/Curriculum/styles.module.css', import.meta.url));

// Remove comments so a marker or focus call sitting in a comment cannot satisfy the test.
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const src = stripComments(readFileSync(quizPath, 'utf8'));
const css = stripComments(readFileSync(cssPath, 'utf8'));

test('quiz marks answers with text and moves focus on check and retry', () => {
  assert.match(src, /✓ correct answer/);
  assert.match(src, /✗ your answer/);
  assert.match(src, /scoreRef\.current\?\.focus\(\)/);
  assert.match(src, /firstInput\.current\?\.focus\(\)/);
  assert.doesNotMatch(src, /aria-live/);
});

test('answer markers have their own style and dark-theme colour rules', () => {
  assert.match(css, /\.choiceMark\s*\{/, 'styles.module.css has no .choiceMark rule');
  // Match any rule that is scoped to the dark theme, the state and the marker, and sets a colour.
  const darkRule = (state) =>
    new RegExp(`\\[data-theme=['"]dark['"]\\][^{}]*data-state=['"]${state}['"][^{}]*\\.choiceMark[^{}]*\\{[^}]*\\bcolor\\s*:`);
  assert.match(css, darkRule('right'), 'styles.module.css has no dark-theme override for the right-answer marker');
  assert.match(css, darkRule('wrong'), 'styles.module.css has no dark-theme override for the wrong-answer marker');
});
