import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import url from 'node:url';
import {spawnSync} from 'node:child_process';
import {run, scaffold} from '../build-curriculum.mjs';
import {parseMarkdown} from '../lib/markdown.mjs';
import {discover, loadManifest, countTests} from '../lib/discover.mjs';
import {validateLesson, validateGlobal, quizGuessWarnings} from '../lib/validate.mjs';
import {buildModel, buildGlossary, collectGlossarySource, tutorIndex} from '../lib/emit.mjs';

const here = path.dirname(url.fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');
const realCurriculum = path.join(repoRoot, 'curriculum');
const websiteDocsRoot = path.join(repoRoot, 'website', 'docs');
const SAMPLE_PHASE = '05-containers';

function tmpCurriculum() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-curriculum-'));
  fs.cpSync(path.join(realCurriculum, 'manifest.json'), path.join(dir, 'manifest.json'));
  fs.cpSync(path.join(realCurriculum, 'README.md'), path.join(dir, 'README.md'));
  fs.cpSync(path.join(realCurriculum, 'paths'), path.join(dir, 'paths'), {recursive: true});
  fs.cpSync(path.join(realCurriculum, 'phases'), path.join(dir, 'phases'), {recursive: true});
  return dir;
}

function validateAll(curriculum) {
  const manifest = loadManifest(curriculum);
  const phases = discover(curriculum, manifest);
  const ctx = {curriculumRoot: curriculum, websiteDocsRoot};
  for (const p of phases) for (const l of p.lessons) validateLesson(l, ctx);
  const global = validateGlobal(phases, manifest, ctx);
  const lessonErrors = phases.flatMap((p) => p.lessons.flatMap((l) => l.errors));
  return {phases, manifest, global, errors: [...lessonErrors, ...global.errors]};
}

function firstLessonDir(curriculum) {
  const phaseDir = path.join(curriculum, 'phases', SAMPLE_PHASE);
  const name = fs.readdirSync(phaseDir).find((n) => /^\d{2}-/.test(n));
  return path.join(phaseDir, name);
}

test('the real curriculum validates without errors', () => {
  const result = run({check: true, quiet: true});
  assert.equal(result.ok, true, JSON.stringify(result.report, null, 2));
  assert.ok(result.model.stats.lessons >= 1);
  assert.ok(result.model.sidebar.length >= 2);
});

test('markdown parser finds title, motto, sections, fences and quiz tags', () => {
  const md = `# Title\n\n*The motto.*\n\n## Metadata\n\n| Field | Value |\n|---|---|\n| Type | Build |\n\n<Quiz stage="pre" />\n\n## The Concept\n\n\`\`\`mermaid\nflowchart LR\n A-->B\n\`\`\`\n\n## Build It\n\n\`\`\`python\nprint("## not a heading")\n\`\`\`\n`;
  const p = parseMarkdown(md);
  assert.equal(p.h1.text, 'Title');
  assert.equal(p.motto, 'The motto.');
  assert.deepEqual(p.sections.map((s) => s.title), ['Metadata', 'The Concept', 'Build It']);
  assert.equal(p.sections[1].fences[0].lang, 'mermaid');
  assert.deepEqual(p.quizTags, ['pre']);
  assert.equal(p.sections[0].tables[0].rows[0][1], 'Build');
});

test('a missing section is reported as an ordering error', () => {
  const dir = tmpCurriculum();
  const lesson = firstLessonDir(dir);
  const md = path.join(lesson, 'docs', 'en.md');
  fs.writeFileSync(md, fs.readFileSync(md, 'utf8').replace('\n## Ship It\n', '\n## Shipping\n'));
  const {errors} = validateAll(dir);
  assert.ok(errors.some((e) => e.includes('H2 sections must be exactly')), errors.join('\n'));
});

test('wrong quiz stage counts are rejected', () => {
  const dir = tmpCurriculum();
  const lesson = firstLessonDir(dir);
  const quizFile = path.join(lesson, 'quiz.json');
  const quiz = JSON.parse(fs.readFileSync(quizFile, 'utf8'));
  quiz.questions[0].stage = 'post';
  fs.writeFileSync(quizFile, JSON.stringify(quiz));
  const {errors} = validateAll(dir);
  assert.ok(errors.some((e) => e.includes('expected 1 "pre"')), errors.join('\n'));
});

// Rewrites the first sample lesson's quiz: equal-length choices, the given answer
// sequence, and the correct choice made strictly longest in the first `longest` questions.
function guessableQuiz(dir, answers, longest = 0) {
  const lesson = firstLessonDir(dir);
  const quizFile = path.join(lesson, 'quiz.json');
  const quiz = JSON.parse(fs.readFileSync(quizFile, 'utf8'));
  assert.equal(quiz.questions.length, answers.length);
  quiz.questions.forEach((q, i) => {
    q.choices = ['first choice', 'other choice', 'third choice', 'final choice'];
    q.answer = answers[i];
    if (i < longest) q.choices[q.answer] += ' with more words';
  });
  fs.writeFileSync(quizFile, JSON.stringify(quiz));
  const {phases, errors} = validateAll(dir);
  const warnings = phases.flatMap((p) => p.lessons).find((l) => l.dir === lesson).warnings.filter((w) => w.startsWith('quiz.json'));
  return {errors, warnings};
}

test('a quiz whose answers are spread and similar in length gets no guess warning', () => {
  const {warnings} = guessableQuiz(tmpCurriculum(), [2, 0, 3, 1, 1, 0], 3);
  assert.deepEqual(warnings, []);
});

test('a quiz where the correct choice is the longest in more than 60% of questions is warned about', () => {
  const {errors, warnings} = guessableQuiz(tmpCurriculum(), [2, 0, 3, 1, 1, 0], 4);
  assert.equal(warnings.length, 1, warnings.join('\n'));
  assert.match(warnings[0], /strictly longest in 4 of 6 questions, .*\(warns above 60% of questions\)/);
  assert.ok(!errors.some((e) => e.includes('strictly longest')), 'it is a warning, not an error');
});

test('the longest-answer rule scales with the question count', () => {
  const q = (answer, longest) => ({choices: ['aaaa', 'bbbb', 'cccc'].map((c, i) => (longest && i === answer ? `${c}-longer` : c)), answer});
  assert.match(quizGuessWarnings([q(0, true), q(1, true), q(2, false)]).join('\n'), /strictly longest in 2 of 3 questions/);
  assert.deepEqual(quizGuessWarnings([q(0, true), q(1, false), q(2, false)]), []);
});

test('a quiz whose answers all use the same index is warned about once', () => {
  const {warnings} = guessableQuiz(tmpCurriculum(), [2, 2, 2, 2, 2, 2]);
  assert.deepEqual(warnings, ['quiz.json: every answer is index 2; spread the correct choices across positions']);
});

test('a quiz where one index answers more than half the questions is warned about', () => {
  const {warnings} = guessableQuiz(tmpCurriculum(), [0, 1, 0, 3, 0, 0]);
  assert.equal(warnings.length, 1, warnings.join('\n'));
  assert.match(warnings[0], /index 0 is the answer in 4 of 6 questions \(warns when one index is used for more than half\)/);
  assert.deepEqual(guessableQuiz(tmpCurriculum(), [0, 1, 0, 3, 0, 2]).warnings, [], 'half is not more than half');
});

test('quiz guess warnings are reported but do not fail --check', () => {
  const dir = tmpCurriculum();
  guessableQuiz(dir, [1, 1, 1, 1, 1, 1], 6);
  const result = run({curriculum: dir, check: true, quiet: true});
  assert.equal(result.ok, true, JSON.stringify(result.report, null, 2));
  assert.match(result.report.text, /⚠ quiz\.json: every answer is index 1/);
  assert.match(result.report.text, /⚠ quiz\.json: the correct choice is the strictly longest in 6 of 6 questions/);
});

test('too few tests and a dangling prerequisite are rejected', () => {
  const dir = tmpCurriculum();
  const lesson = firstLessonDir(dir);
  fs.rmSync(path.join(lesson, 'code', 'tests'), {recursive: true});
  const jsonFile = path.join(lesson, 'lesson.json');
  const json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  json.prereqs = ['linux/does-not-exist'];
  fs.writeFileSync(jsonFile, JSON.stringify(json));
  const {errors} = validateAll(dir);
  assert.ok(errors.some((e) => e.includes('code/tests/ is missing')));
  assert.ok(errors.some((e) => e.includes('prerequisite linux/does-not-exist does not exist')));
});

test('prerequisite cycles are detected', () => {
  const dir = tmpCurriculum();
  const lesson = firstLessonDir(dir);
  const jsonFile = path.join(lesson, 'lesson.json');
  const json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  json.prereqs = [json.id];
  fs.writeFileSync(jsonFile, JSON.stringify(json));
  const {errors} = validateAll(dir);
  assert.ok(errors.some((e) => e.includes('prerequisite cycle')), errors.join('\n'));
});

test('a path must list every prerequisite, before the lesson that needs it', () => {
  const dir = tmpCurriculum();
  const manifestFile = path.join(dir, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const devops = manifest.paths.find((p) => p.id === 'devops');
  const at = devops.lessons.indexOf('containers/image-layers');
  assert.ok(at > 0);
  devops.lessons.splice(at, 1);
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  let {errors} = validateAll(dir);
  assert.ok(errors.some((e) => e.includes('path "devops" lists containers/registry-pull but not its prerequisite containers/image-layers')), errors.join('\n'));

  devops.lessons.push('containers/image-layers');
  fs.writeFileSync(manifestFile, JSON.stringify(manifest));
  ({errors} = validateAll(dir));
  assert.ok(errors.some((e) => e.includes('path "devops" lists containers/registry-pull before its prerequisite containers/image-layers')), errors.join('\n'));
});

test('the tutor index lists every published lesson with its folder and raw file URLs', () => {
  const result = run({check: true, quiet: true});
  const index = tutorIndex(result.model);
  assert.equal(index.lessons.length, result.model.stats.lessons);
  const lesson = index.lessons.find((l) => l.id === 'containers/process-isolation');
  assert.ok(lesson, 'containers/process-isolation is published');
  assert.match(lesson.dir, /^phases\/05-containers\/\d{2}-process-isolation$/);
  assert.equal(lesson.files.quiz, `${index.raw}${lesson.dir}/quiz.json`);
  assert.ok(index.raw.startsWith('https://raw.githubusercontent.com/'));
  const ids = new Set(index.lessons.map((l) => l.id));
  for (const p of index.paths) for (const id of p.lessons) assert.ok(ids.has(id), `${p.id} lists ${id}`);
  for (const l of index.lessons) for (const pre of l.prereqs) assert.ok(ids.has(pre), `${l.id} needs ${pre}`);
});

test('draft lessons are excluded from the model and sidebar', () => {
  const dir = tmpCurriculum();
  const phaseDir = path.join(dir, 'phases', SAMPLE_PHASE);
  const lessonDirs = fs.readdirSync(phaseDir).filter((n) => /^\d{2}-/.test(n));
  for (const name of lessonDirs) {
    const jsonFile = path.join(phaseDir, name, 'lesson.json');
    const json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
    json.status = 'draft';
    fs.writeFileSync(jsonFile, JSON.stringify(json));
  }
  const before = run({check: true, quiet: true}).model.stats.lessons;
  const {phases, manifest} = validateAll(dir);
  const model = buildModel(phases, manifest);
  assert.equal(model.stats.lessons, before - lessonDirs.length);
  assert.ok(!model.sidebar.some((item) => item.type === 'category' && item.label.includes('Containers')));
});

test('scaffold creates a lesson folder that the validator can read', () => {
  const dir = tmpCurriculum();
  const created = scaffold({phaseDir: SAMPLE_PHASE, lessonSlug: 'registries', type: 'Learn', langs: ['python'], title: 'Registries and Content Addressing', curriculum: dir});
  assert.ok(fs.existsSync(path.join(created, 'docs', 'en.md')));
  assert.ok(fs.existsSync(path.join(created, 'code', 'tests', 'test_main.py')));
  const json = JSON.parse(fs.readFileSync(path.join(created, 'lesson.json'), 'utf8'));
  assert.equal(json.id, 'containers/registries');
  assert.equal(json.status, 'draft');
  const {errors} = validateAll(dir);
  assert.ok(!errors.some((e) => e.includes('H2 sections must be exactly')), 'scaffold section order is valid');
});

test('countTests recognises python, bats, js and go test styles', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tests-'));
  fs.writeFileSync(path.join(dir, 'test_a.py'), 'def test_one():\n    pass\n\ndef test_two():\n    pass\n');
  fs.writeFileSync(path.join(dir, 'a.bats'), '@test "x" {\n  true\n}\n');
  fs.writeFileSync(path.join(dir, 'a.test.js'), "test('x', () => {});\nit('y', () => {});\n");
  fs.writeFileSync(path.join(dir, 'a_test.go'), 'func TestX(t *testing.T) {}\n');
  assert.equal(countTests(fs.readdirSync(dir).map((n) => path.join(dir, n))), 6);
});

// A slug no real capstone uses, because tmpCurriculum() copies the real phase 16.
const TEST_CAPSTONE = 'scaffold-check';

function scaffoldCapstoneIn(dir) {
  return scaffold({phaseDir: '16-capstones', lessonSlug: TEST_CAPSTONE, type: 'Capstone', langs: ['python', 'bash'], title: 'A Scaffolded Capstone', curriculum: dir});
}

function capstoneErrors(dir) {
  const {phases} = validateAll(dir);
  return phases.find((p) => p.dir === '16-capstones').lessons.find((l) => l.slug === TEST_CAPSTONE).errors;
}

test('scaffold --type Capstone creates a capstone the validator accepts', () => {
  const dir = tmpCurriculum();
  const created = scaffoldCapstoneIn(dir);
  for (const rel of ['starter/README.md', 'solution/README.md', 'grader/grade.sh', 'grader/grade.py', 'grader/checks.py', 'grader/smoke.sh', 'grader/workflow.yml', 'grader/tests/test_grade.py']) {
    assert.ok(fs.existsSync(path.join(created, rel)), rel);
  }
  assert.ok(!fs.existsSync(path.join(created, 'code')), 'capstones have no code/ folder');
  const json = JSON.parse(fs.readFileSync(path.join(created, 'lesson.json'), 'utf8'));
  assert.equal(json.type, 'Capstone');
  assert.equal(json.minutes, 600);
  assert.match(fs.readFileSync(path.join(created, 'grader', 'workflow.yml'), 'utf8'), new RegExp(`16-capstones/${path.basename(created)}/grader/grade\\.sh project`));
  assert.deepEqual(capstoneErrors(dir), []);
  const harness = spawnSync('python3', ['-m', 'unittest', 'discover', '-s', 'grader/tests'], {cwd: created, encoding: 'utf8', env: {...process.env, PYTHONDONTWRITEBYTECODE: '1'}});
  assert.equal(harness.status, 0, harness.stderr);
  const graded = spawnSync('bash', ['grader/grade.sh', 'starter', '--json'], {cwd: created, encoding: 'utf8'});
  assert.equal(graded.status, 1, 'the scaffold starter must not pass');
  assert.equal(JSON.parse(graded.stdout).score, 0);
});

test('capstone rules: milestones need checks and headings, a post-only quiz, hours and a reachable pass score', () => {
  const dir = tmpCurriculum();
  const created = scaffoldCapstoneIn(dir);
  const jsonFile = path.join(created, 'lesson.json');
  const json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  json.milestones.push({id: 'fourth-milestone', title: 'Fourth milestone', points: 2});
  json.pass_score = 99;
  json.minutes = 90;
  fs.writeFileSync(jsonFile, JSON.stringify(json));
  const quizFile = path.join(created, 'quiz.json');
  const quiz = JSON.parse(fs.readFileSync(quizFile, 'utf8'));
  quiz.questions[0].stage = 'pre';
  fs.writeFileSync(quizFile, JSON.stringify(quiz));
  const errors = capstoneErrors(dir).join('\n');
  assert.match(errors, /milestone "fourth-milestone" needs def check_fourth_milestone\(project\)/);
  assert.match(errors, /Milestones: needs one ### per lesson\.json milestone/);
  assert.match(errors, /pass_score must be an integer between 1 and the milestone total \(12\)/);
  assert.match(errors, /minutes must be whole hours between 240 and 1200/);
  assert.match(errors, /expected 0 "pre" question/);
});

test('milestones are rejected on a Build lesson', () => {
  const dir = tmpCurriculum();
  const jsonFile = path.join(firstLessonDir(dir), 'lesson.json');
  const json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  json.pass_score = 3;
  fs.writeFileSync(jsonFile, JSON.stringify(json));
  assert.ok(validateAll(dir).errors.some((e) => e.includes('milestones and pass_score are only for type Capstone')));
});

test('the model counts capstones separately and carries their milestones', () => {
  const dir = tmpCurriculum();
  const real = validateAll(dir);
  const before = buildModel(real.phases, real.manifest).stats.capstones;
  const created = scaffoldCapstoneIn(dir);
  const jsonFile = path.join(created, 'lesson.json');
  const json = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
  json.status = 'published';
  fs.writeFileSync(jsonFile, JSON.stringify(json));
  const {phases, manifest} = validateAll(dir);
  const model = buildModel(phases, manifest);
  const lesson = model.lessonsById[`capstones/${TEST_CAPSTONE}`];
  assert.equal(model.stats.capstones, before + 1);
  assert.equal(lesson.passScore, 7);
  assert.equal(lesson.milestones.length, 3);
  const entry = tutorIndex(model).lessons.find((l) => l.id === `capstones/${TEST_CAPSTONE}`);
  assert.match(entry.grader, new RegExp(`16-capstones/${path.basename(created)}/grader/grade\\.sh$`));
});

const cli = (script, ...args) => spawnSync(process.execPath, [path.join(repoRoot, 'scripts', script), ...args], {encoding: 'utf8'});

test('--help prints the usage from the script header and exits 0', () => {
  for (const script of ['build-curriculum.mjs', 'run-lesson-tests.mjs']) {
    const res = cli(script, '--help');
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, new RegExp(`node scripts/${script.replace('.', '\\.')} --help`));
  }
});

test('unknown flags exit 2 with the usage text', () => {
  const build = cli('build-curriculum.mjs', '--chek');
  assert.equal(build.status, 2);
  assert.match(build.stderr, /unknown flag\(s\): --chek\n/);
  assert.match(build.stderr, /node scripts\/build-curriculum\.mjs --check/);
  const tests = cli('run-lesson-tests.mjs', '--list-phases', '--smok');
  assert.equal(tests.status, 2);
  assert.match(tests.stderr, /unknown flag\(s\): --smok\n/);
  assert.match(tests.stderr, /node scripts\/run-lesson-tests\.mjs --list-phases --smoke/);
});

test('the glossary groups Key Terms across lessons and keeps every definition', () => {
  const dir = tmpCurriculum();
  const phaseDir = path.join(dir, 'phases', SAMPLE_PHASE);
  const lessonDirs = fs.readdirSync(phaseDir).filter((n) => /^\d{2}-/.test(n)).slice(0, 2);
  const rows = (def) => `| Term | Common misconception | Precise definition |\n|---|---|---|\n| \`Quorumwidget\` | none | ${def} |\n| Alpha | x | a |\n| Beta | y | b |\n| Gamma | z | c |\n| Delta | w | d |\n`;
  lessonDirs.forEach((name, i) => {
    const md = path.join(phaseDir, name, 'docs', 'en.md');
    const text = fs.readFileSync(md, 'utf8').replace(/## Key Terms[\s\S]*?(?=\n## Further Reading)/, `## Key Terms\n\n${rows(`definition ${i}`)}\n`);
    fs.writeFileSync(md, text);
  });
  const {phases, manifest} = validateAll(dir);
  const model = buildModel(phases, manifest);
  const glossary = buildGlossary(collectGlossarySource(phases, manifest));
  const drift = glossary.find((t) => t.key === "quorumwidget");
  assert.equal(drift.term, "Quorumwidget");
  assert.equal(drift.entries.length, 2);
  assert.deepEqual(drift.entries.map((e) => e.definition), ['definition 0', 'definition 1']);
  const keys = glossary.map((t) => t.key);
  assert.deepEqual(keys, [...keys].sort((a, b) => a.localeCompare(b, 'en')));
  assert.equal(model.stats.terms, glossary.length);
  assert.equal('glossary' in model, false);
  assert.ok(model.sidebar.some((item) => item.id === 'glossary'));
});
