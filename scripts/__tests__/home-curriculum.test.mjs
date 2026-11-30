import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const home = fs.readFileSync(path.join(root, 'website/src/components/Curriculum/HomeCurriculum.tsx'), 'utf8');
const curriculumHome = fs.readFileSync(path.join(root, 'website/src/components/Curriculum/CurriculumHome.tsx'), 'utf8');

test('roadmap chip renders only when some phases are not live', () => {
  assert.match(home, /stats\.phasesTotal > stats\.phasesLive && \(/);
});

test('hours are rounded to whole hours in both curriculum components', () => {
  assert.doesNotMatch(home, /value=\{stats\.hours\}/);
  assert.doesNotMatch(curriculumHome, /value=\{stats\.hours\}/);
  assert.match(home, /value=\{Math\.round\(stats\.hours\)\}/);
  assert.match(curriculumHome, /value=\{Math\.round\(stats\.hours\)\}/);
});
