import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import {docStats, yearsSince, siteStats, LAUNCH_DATE} from '../build-curriculum.mjs';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const categories = JSON.parse(fs.readFileSync(path.join(root, 'website/src/data/categories.json'), 'utf8'));

function tmpDocs(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-docs-'));
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), {recursive: true});
    fs.writeFileSync(path.join(dir, f), '# x\n');
  }
  return dir;
}

test('docStats counts .md and .mdx per folder, subfolders included', () => {
  const dir = tmpDocs(['intro.md', 'tools/docker/index.md', 'tools/docker/compose.mdx', 'tools/git/index.md', 'tools/git/img/logo.svg', 'cloud/aws/index.md']);
  assert.deepEqual(docStats(dir), {total: 5, folders: {cloud: 1, 'cloud/aws': 1, tools: 3, 'tools/docker': 2, 'tools/git': 1, 'tools/git/img': 0}});
});

test('docStats skips _-prefixed partials and folders, as Docusaurus does', () => {
  const dir = tmpDocs(['a/index.md', 'a/_partial.md', '_drafts/b.md']);
  assert.deepEqual(docStats(dir), {total: 1, folders: {a: 1}});
});

test('docStats returns zero for a missing docs folder', () => {
  assert.deepEqual(docStats(path.join(os.tmpdir(), 'cc-no-such-docs')), {total: 0, folders: {}});
});

test('yearsSince counts whole years from the launch date', () => {
  assert.equal(yearsSince('2023-04-22', new Date('2026-04-21T12:00:00Z')), 2);
  assert.equal(yearsSince('2023-04-22', new Date('2026-04-22T12:00:00Z')), 3);
  assert.equal(yearsSince('2023-04-22', new Date('2026-12-22T00:00:00Z')), 3);
  assert.equal(yearsSince('2023-04-22', new Date('2022-01-01T00:00:00Z')), 0);
});

test('siteStats reports the real docs and the launch date', () => {
  const stats = siteStats({docsRoot: path.join(root, 'website', 'docs')});
  assert.equal(stats.launchDate, LAUNCH_DATE);
  assert.ok(stats.docs.total > 0);
  assert.ok(stats.docs.folders['tools/docker'] > 0);
});

test('every category card links to a docs folder or carries its own label', () => {
  const {folders} = docStats(path.join(root, 'website', 'docs'));
  for (const cat of categories) {
    assert.equal(cat.count, undefined, `${cat.title}: counts are generated, remove "count"`);
    if (cat.label) continue;
    const folder = cat.link.replace(/^\/docs\//, '');
    assert.ok(folders[folder] > 0, `${cat.title}: ${cat.link} is not a docs folder with pages; link a folder or add a "label"`);
  }
});
