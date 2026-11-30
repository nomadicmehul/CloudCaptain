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

test('answer markers have dark-theme colour rules', () => {
  assert.match(
    css,
    /\[data-theme='dark'\] \.choice\[data-state='right'\] \.choiceMark\s*\{\s*color:\s*[^;]+;/,
    'styles.module.css has no dark-theme override for the right-answer marker',
  );
  assert.match(
    css,
    /\[data-theme='dark'\] \.choice\[data-state='wrong'\] \.choiceMark\s*\{\s*color:\s*[^;]+;/,
    'styles.module.css has no dark-theme override for the wrong-answer marker',
  );
});
