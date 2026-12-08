import fs from 'node:fs';
import path from 'node:path';
import {parseMarkdown, sectionByTitle} from './markdown.mjs';

const termKey = (term) => term.replace(/`/g, '').trim().toLowerCase();

function keyTermsOf(lesson) {
  const section = lesson.md ? sectionByTitle(parseMarkdown(lesson.md), 'Key Terms') : null;
  const table = section && section.tables[0];
  if (!table) return [];
  const col = (name, fallback) => {
    const i = table.header.findIndex((h) => h.toLowerCase().includes(name));
    return i === -1 ? fallback : i;
  };
  const termCol = col('term', 0);
  const misCol = col('misconception', 1);
  const defCol = col('definition', 2);
  return table.rows
    .filter((r) => r[termCol])
    .map((r) => ({term: r[termCol].replace(/`/g, '').trim(), misconception: r[misCol] || '', definition: r[defCol] || ''}));
}

export function buildGlossary(lessons) {
  const byKey = new Map();
  for (const {lesson, pub} of lessons) {
    for (const t of keyTermsOf(lesson)) {
      const key = termKey(t.term);
      if (!byKey.has(key)) byKey.set(key, {term: t.term, key, entries: []});
      byKey.get(key).entries.push({lessonId: pub.id, lessonTitle: pub.title, route: pub.route, misconception: t.misconception, definition: t.definition});
    }
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key, 'en'));
}

export function lessonDocId(lesson) {
  return `${lesson.relDir}/docs/en`;
}

export function phaseDocId(phase) {
  return `phases/${phase.dir}/README`;
}

function publicLesson(lesson, phase, base, index) {
  const j = lesson.json;
  return {
    id: j.id,
    slug: lesson.slug,
    number: lesson.number,
    index,
    title: j.title,
    short: j.short || null,
    motto: j.motto,
    type: j.type,
    status: j.status,
    minutes: j.minutes,
    langs: j.langs,
    prereqs: j.prereqs || [],
    tools: j.tools || [],
    reference: j.reference || [],
    outputs: j.outputs || [],
    tests: j.tests || {},
    lastVerified: j.last_verified || null,
    phase: phase.slug,
    phaseTitle: phase.title,
    phaseNumber: phase.number,
    dir: lesson.relDir,
    docId: lessonDocId(lesson),
    route: `${base}/${phase.slug}/${lesson.slug}`,
    testCount: lesson.testCount,
    ...(j.type === 'Capstone' ? {milestones: j.milestones || [], passScore: j.pass_score ?? null} : {}),
  };
}

export function collectGlossarySource(phases, manifest) {
  const base = manifest.site.routeBasePath.replace(/\/$/, '');
  return phases.flatMap((phase) => phase.lessons
    .filter((lesson) => lesson.json && lesson.json.status !== 'draft')
    .map((lesson, i) => ({lesson, pub: publicLesson(lesson, phase, base, i + 1)})));
}

export function buildModel(phases, manifest) {
  const base = manifest.site.routeBasePath.replace(/\/$/, '');
  const lessonsById = {};
  const backlinks = {};
  const stats = {lessons: 0, buildLessons: 0, learnLessons: 0, capstones: 0, minutes: 0, tests: 0, quizzes: 0, phasesLive: 0, phasesTotal: manifest.phases.length};
  const glossarySource = [];

  const outPhases = phases.map((phase) => {
    const visible = phase.lessons.filter((l) => l.json && l.json.status !== 'draft');
    const lessons = visible.map((lesson, i) => {
      const pub = publicLesson(lesson, phase, base, i + 1);
      lessonsById[pub.id] = pub;
      glossarySource.push({lesson, pub});
      stats.lessons += 1;
      stats.minutes += pub.minutes;
      stats.tests += lesson.testCount;
      if (lesson.quiz) stats.quizzes += 1;
      if (pub.type === 'Build') stats.buildLessons += 1;
      else if (pub.type === 'Capstone') stats.capstones += 1;
      else stats.learnLessons += 1;
      for (const ref of pub.reference) (backlinks[ref] ||= []).push(pub.id);
      return pub;
    });
    if (lessons.length) stats.phasesLive += 1;
    return {
      number: phase.number,
      dir: phase.dir,
      slug: phase.slug,
      title: phase.title,
      icon: phase.icon || '',
      tagline: phase.tagline,
      docId: phaseDocId(phase),
      route: `${base}/${phase.slug}`,
      live: lessons.length > 0,
      minutes: lessons.reduce((a, l) => a + l.minutes, 0),
      lessons,
    };
  });

  stats.hours = Math.round((stats.minutes / 60) * 10) / 10;

  const paths = (manifest.paths || []).map((p) => {
    const lessons = (p.lessons || []).map((id) => lessonsById[id]).filter(Boolean);
    return {
      id: p.id,
      title: p.title,
      description: p.description || '',
      careerPath: p.careerPath || null,
      route: `${base}/paths/${p.id}`,
      docId: `paths/${p.id}`,
      minutes: lessons.reduce((a, l) => a + l.minutes, 0),
      lessons,
    };
  });

  stats.terms = buildGlossary(glossarySource).length;

  const sidebar = [
    {type: 'doc', id: 'README', label: 'Start here'},
    {type: 'doc', id: 'glossary', label: 'Glossary'},
    ...outPhases
      .filter((p) => p.live)
      .map((p) => ({
        type: 'category',
        label: `${p.number} · ${p.title}`,
        collapsed: true,
        link: {type: 'doc', id: p.docId},
        items: p.lessons.map((l) => ({type: 'doc', id: l.docId, label: l.short || l.title})),
      })),
  ];
  if (paths.length) {
    sidebar.push({
      type: 'category',
      label: 'Learning Paths',
      collapsed: true,
      items: paths.map((p) => ({type: 'doc', id: p.docId, label: p.title})),
    });
  }

  return {
    generatedAt: new Date().toISOString(),
    site: {...manifest.site, routeBasePath: base},
    stats,
    phases: outPhases,
    paths,
    certifications: manifest.certifications || [],
    backlinks,
    lessonsById,
    sidebar,
  };
}

export function writeModel(model, outFile) {
  fs.mkdirSync(path.dirname(outFile), {recursive: true});
  fs.writeFileSync(outFile, JSON.stringify(model, null, 2) + '\n');
}

export function tutorIndex(model) {
  const {repo, branch} = model.site;
  const siteUrl = (model.site.url || 'https://cloudcaptain.io').replace(/\/$/, '');
  const raw = `https://raw.githubusercontent.com/${repo}/${branch}/curriculum/`;
  const lessons = Object.values(model.lessonsById)
    .filter((l) => l.status === 'published')
    .map((l) => ({
      id: l.id,
      title: l.title,
      short: l.short,
      motto: l.motto,
      type: l.type,
      minutes: l.minutes,
      langs: l.langs,
      prereqs: l.prereqs,
      tools: l.tools,
      reference: l.reference,
      outputs: l.outputs,
      tests: l.tests,
      lastVerified: l.lastVerified || null,
      phase: l.phase,
      dir: l.dir,
      url: siteUrl + l.route,
      files: {lesson: `${raw}${l.dir}/lesson.json`, quiz: `${raw}${l.dir}/quiz.json`, docs: `${raw}${l.dir}/docs/en.md`},
      ...(l.type === 'Capstone' ? {milestones: l.milestones, passScore: l.passScore, grader: `${raw}${l.dir}/grader/grade.sh`} : {}),
    }));
  const published = new Set(lessons.map((l) => l.id));
  return {
    about: 'Every published CloudCaptain lesson with its folder, prerequisites and file URLs, for the captain-* tutor skills and other tools. Generated by scripts/build-curriculum.mjs; lesson files are fetched from `raw`.',
    generatedAt: model.generatedAt,
    repo,
    raw,
    stats: model.stats,
    phases: model.phases.map((p) => ({number: p.number, dir: p.dir, slug: p.slug, title: p.title, tagline: p.tagline, live: p.live, lessons: p.lessons.map((l) => l.id).filter((id) => published.has(id))})),
    paths: model.paths.map((p) => ({id: p.id, title: p.title, description: p.description, lessons: p.lessons.map((l) => (typeof l === 'string' ? l : l.id)).filter((id) => published.has(id))})),
    lessons,
  };
}

export function roadmapTable(model) {
  const rows = model.phases.map((p) => {
    const status = p.lessons.length === 0 ? 'planned' : p.lessons.length < 10 ? 'in progress' : 'live';
    return `| ${p.number} | ${p.title} | ${p.lessons.length} | ${status} |`;
  });
  return ['| # | Phase | Lessons live | Status |', '|---|---|---|---|', ...rows].join('\n');
}

// ROADMAP.md text with the phase table between the markers regenerated from the model.
export function renderRoadmap(text, model) {
  const start = '<!-- curriculum:start -->';
  const end = '<!-- curriculum:end -->';
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a === -1 || b === -1 || b < a) throw new Error(`ROADMAP.md needs ${start} and ${end} markers`);
  return text.slice(0, a + start.length) + '\n' + roadmapTable(model) + '\n' + text.slice(b);
}

export function updateRoadmap(roadmapFile, model) {
  const text = fs.readFileSync(roadmapFile, 'utf8');
  const next = renderRoadmap(text, model);
  fs.writeFileSync(roadmapFile, next);
  return next !== text;
}
