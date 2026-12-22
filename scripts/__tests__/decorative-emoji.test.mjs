import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, 'website/src/pages', p), 'utf8');
const index = read('index.tsx');
const journey = read('journey.tsx');
const careerPaths = read('career-paths.tsx');

test('homepage decorative emoji are hidden from screen readers', () => {
  assert.match(index, /<span aria-hidden="true">&#x1F427;<\/span> Open Source/);
  assert.match(index, /<span className="category-card__icon" aria-hidden="true">\{cat\.icon\}<\/span>/);
  assert.match(index, /<div className="how-step__icon" aria-hidden="true">\{step\.icon\}<\/div>/);
  assert.match(index, /<span aria-hidden="true">\{item\.icon\}<\/span> \{item\.text\}/);
  assert.match(index, /<div className="sponsor-card__emoji" aria-hidden="true">\{tier\.emoji\}<\/div>/);
});

test('journey decorative emoji are hidden from screen readers', () => {
  assert.match(journey, /<div className="journey-stat-icon" aria-hidden="true">\{icon\}<\/div>/);
  assert.match(journey, /<div className="journey-timeline-icon" aria-hidden="true">\{icon\}<\/div>/);
  assert.match(journey, /<div className="journey-project-icon" aria-hidden="true">\{icon\}<\/div>/);
  assert.match(journey, /<span className="journey-penguin" aria-hidden="true">&#x1F427;<\/span>/);
  for (const code of ['1F4BB', '1F426', '1F310', '2615']) {
    assert.match(journey, new RegExp(`<span className="journey-connect-icon" aria-hidden="true">&#x${code};</span>`));
  }
});

test('career paths hero badge emoji is hidden from screen readers', () => {
  assert.match(careerPaths, /<span aria-hidden="true">&#x1F427;<\/span> \{allPaths\.length\} Career Paths/);
});
