import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import url from 'node:url';
import {spawnSync} from 'node:child_process';
import {changedPhases, isFullRunPath} from '../lib/changed-phases.mjs';
import {loadManifest} from '../lib/discover.mjs';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const manifest = loadManifest(path.join(repoRoot, 'curriculum'));
const ALL = manifest.phases.map((p) => p.slug);

const PHASES = [
  {slug: 'linux', dir: '01-linux'},
  {slug: 'containers', dir: '05-containers'},
  {slug: 'aiops', dir: '14-aiops'},
  {slug: 'capstones', dir: '16-capstones'},
];

test('files under curriculum/phases/NN-x/ select phase x, in phase order', () => {
  const files = [
    'curriculum/phases/14-aiops/02-incident-triage-agent/code/main.py',
    'curriculum/phases/05-containers/03-registry-pull/quiz.json',
    'curriculum/phases/05-containers/README.md',
  ];
  assert.deepEqual(changedPhases(files, PHASES), ['containers', 'aiops']);
});

test('no phase files selects nothing', () => {
  assert.deepEqual(changedPhases([], PHASES), []);
  const files = ['website/src/pages/index.tsx', 'curriculum/README.md', 'curriculum/paths/devops.json', 'curriculum/versions.json', 'curriculum/phases/README.md', ''];
  assert.deepEqual(changedPhases(files, PHASES), []);
});

test('a phase that is not a candidate (no smoke lessons) is not selected', () => {
  assert.deepEqual(changedPhases(['curriculum/phases/03-git/01-git-internals/lesson.json'], PHASES), []);
});

test('a dir prefix must match a whole path segment', () => {
  assert.deepEqual(changedPhases(['curriculum/phases/05-containers-old/x.md', 'curriculum/phases/05-containers'], PHASES), []);
});

test('runner, workflow, manifest and schema changes select every phase', () => {
  for (const file of [
    'scripts/run-lesson-tests.mjs',
    'scripts/lib/discover.mjs',
    '.github/workflows/lesson-smoke.yml',
    'curriculum/manifest.json',
    'curriculum/schema/lesson.schema.json',
    './scripts/build-curriculum.mjs',
  ]) {
    assert.ok(isFullRunPath(file), file);
    assert.deepEqual(changedPhases(['curriculum/phases/01-linux/01-x/lesson.json', file], PHASES), PHASES.map((p) => p.slug), file);
  }
  for (const file of ['.github/workflows/pr-check.yml', 'website/scripts/x.mjs', 'curriculum/manifest.json.bak', 'curriculum/schemas.md']) {
    assert.ok(!isFullRunPath(file), file);
  }
});

test('dependents of a changed phase are added, transitively', () => {
  const deps = {linux: ['containers'], containers: ['capstones']};
  assert.deepEqual(changedPhases(['curriculum/phases/01-linux/01-x/code/main.py'], PHASES, deps), ['linux', 'containers', 'capstones']);
  assert.deepEqual(changedPhases(['curriculum/phases/14-aiops/01-x/code/main.py'], PHASES, deps), ['aiops']);
});

test('the real manifest maps every phase dir to its slug', () => {
  const files = manifest.phases.map((p) => `curriculum/phases/${p.dir}/README.md`);
  assert.deepEqual(changedPhases(files.slice(0, 2), manifest.phases), ALL.slice(0, 2));
  assert.deepEqual(changedPhases(files, manifest.phases), ALL);
});

const cli = (...args) => spawnSync(process.execPath, [path.join(repoRoot, 'scripts', 'run-lesson-tests.mjs'), ...args], {encoding: 'utf8', cwd: repoRoot});

test('--changed-since prints a JSON array like --list-phases', () => {
  const none = cli('--list-phases', '--smoke', '--changed-since=HEAD');
  assert.equal(none.status, 0, none.stderr);
  assert.equal(none.stdout.trim(), '[]');
  const bad = cli('--list-phases', '--smoke', '--changed-since=no-such-ref-214');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /git diff no-such-ref-214\.\.\.HEAD failed/);
  const misuse = cli('--all', '--changed-since=HEAD');
  assert.equal(misuse.status, 2);
  assert.match(misuse.stderr, /only works with --list-phases/);
});
