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

test('quiz marks answers with text, announces the score and returns focus on retry', () => {
  assert.match(
    src,
    /state === 'right' && <span className=\{styles\.choiceMark\}>✓ correct answer<\/span>/,
    'Quiz.tsx has no visible "✓ correct answer" marker rendered for the right choice',
  );
  assert.match(
    src,
    /state === 'wrong' && <span className=\{styles\.choiceMark\}>✗ your answer<\/span>/,
    'Quiz.tsx has no visible "✗ your answer" marker rendered for the wrong choice',
  );
  assert.match(
    src,
    /<span\s[^>]*aria-live="polite"[^>]*>\s*\{correct\} \/ \{questions\.length\} correct/,
    'Quiz.tsx has no polite live region for the score',
  );
  assert.match(
    src,
    /const retry = \(\) => \{\s*moveFocus\.current = 'first';/,
    'Quiz.tsx does not move focus back to the first question on retry',
  );
  assert.match(
    src,
    /if \(moveFocus\.current === 'first'\) firstInput\.current\?\.focus\(\);/,
    'Quiz.tsx does not move focus back to the first question on retry',
  );
});

test('dark-theme marker colours are overridden for contrast', () => {
  assert.match(
    css,
    /\[data-theme='dark'\] \.choice\[data-state='right'\] \.choiceMark\s*\{\s*color: #34d399;/,
    'styles.module.css has no dark-theme override for the right-answer marker',
  );
  assert.match(
    css,
    /\[data-theme='dark'\] \.choice\[data-state='wrong'\] \.choiceMark\s*\{\s*color: #fda4af;/,
    'styles.module.css has no dark-theme override for the wrong-answer marker',
  );
});
