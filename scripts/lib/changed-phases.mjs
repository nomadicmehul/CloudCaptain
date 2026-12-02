/**
 * Which curriculum phases a set of changed files touches, for the Lesson Smoke
 * CI matrix (`run-lesson-tests.mjs --list-phases --changed-since=<sha>`).
 *
 * A file under curriculum/phases/<phase.dir>/ selects that phase. A change to
 * the test runner, the smoke workflow, the manifest or the JSON Schemas can
 * break any lesson, so it selects every phase. Anything else (curriculum
 * README, paths/, versions.json, ...) selects nothing.
 *
 * Phases are not widened by lesson prereqs: prereqs are reading order, not
 * code. Every smoke.sh and test that reaches another lesson's code (the
 * aiops lessons that drive ../01-mcp-kubectl-server) stays inside its own
 * phase, and the capstones ship their own solution/ and starter/, so a change
 * in one phase cannot break another phase's smoke run. A lesson that starts
 * importing code across phases must add that phase pair to PHASE_DEPENDENTS.
 */

// Paths (exact files, or directories ending in "/") whose change runs every phase.
export const FULL_RUN_PATHS = [
  'scripts/',
  '.github/workflows/lesson-smoke.yml',
  'curriculum/manifest.json',
  'curriculum/schema/',
];

// phase slug -> slugs of phases whose lesson code uses it. Empty today; see above.
export const PHASE_DEPENDENTS = {};

const normalize = (p) => p.trim().replace(/\\/g, '/').replace(/^\.\//, '');

export function isFullRunPath(file) {
  const p = normalize(file);
  return FULL_RUN_PATHS.some((prefix) => (prefix.endsWith('/') ? p.startsWith(prefix) : p === prefix));
}

/**
 * @param {string[]} paths  repo-relative paths, e.g. the lines of `git diff --name-only`
 * @param {{slug: string, dir: string}[]} phases  candidate phases in run order (manifest order)
 * @param {Record<string, string[]>} [dependents]  phase slug -> phases that use its code
 * @returns {string[]} the slugs of `phases` to run, in the order of `phases`
 */
export function changedPhases(paths, phases, dependents = PHASE_DEPENDENTS) {
  const files = paths.map(normalize).filter(Boolean);
  if (files.some(isFullRunPath)) return phases.map((p) => p.slug);
  const hit = new Set();
  for (const phase of phases) {
    const prefix = `curriculum/phases/${phase.dir}/`;
    if (files.some((f) => f.startsWith(prefix))) hit.add(phase.slug);
  }
  // Set iteration visits entries added during the loop, so dependents of dependents are included too.
  for (const slug of hit) for (const dep of dependents[slug] || []) hit.add(dep);
  return phases.map((p) => p.slug).filter((slug) => hit.has(slug));
}
