# Contributing to CloudCaptain

Thank you for your interest in contributing to CloudCaptain! Every contribution — from fixing a typo to adding a complete learning path — helps thousands of learners worldwide.

## Ways to Contribute

- **Add Resources** — Found an amazing article, video, or tool? Add it to the relevant category.
- **Write Guides** — Create tutorials, how-to guides, or concept explanations.
- **Improve Existing Content** — Fix errors, update outdated links, improve descriptions.
- **Add Interview Questions** — Share interview questions and answers from your experience.
- **Create Exercises** — Design hands-on labs, projects, or challenges.
- **Update Homepage Content** — Edit JSON data files to update what appears on the site.
- **Improve Design** — Enhance styling, animations, or responsiveness.
- **Translate** — Translate the README into your language (see [Translations](#translations)).

## Prerequisites

| Tool | Version | Needed for |
|:-----|:--------|:-----------|
| Node.js and npm | Node 22+ | Everything: the site, the validator, `npm run build` |
| Python 3 | 3.9+ | Lesson code and tests written in Python |
| Bash | any | Lesson code and tests written in Bash |
| Linux, Docker, [kind](https://kind.sigs.k8s.io/), [OpenTofu](https://opentofu.org/) | current releases | Only `code/smoke.sh`, which runs real tools. Use Linux or WSL2. If you don't have these, CI runs the smoke script on your PR. |

Docs and homepage data need only Node. Lesson work also needs Python or Bash, depending on the lesson.

## Quick Start

You need Node.js 22 or newer (the version in [`.nvmrc`](./.nvmrc)) and npm.

```bash
# 1. Fork and clone
git clone https://github.com/<your-username>/CloudCaptain.git
cd CloudCaptain/website

# 2. Install dependencies
npm install

# 3. Start dev server (runs the curriculum generator first)
npm start         # Opens at localhost:3000

# 4. Build for production (always do this before submitting a PR)
npm run build
```

The repo map and the full command list are in [`AGENTS.md`](./AGENTS.md).

## How to Submit a Contribution

1. **Fork** the [CloudCaptain repository](https://github.com/nomadicmehul/CloudCaptain)
2. **Clone** your fork locally
3. **Create a branch**: `git checkout -b add/my-resource`
4. **Make your changes** following the guidelines below
5. **Test locally**: Run `npm run build` and `npm run typecheck` to verify no errors
6. **Commit** with a clear message: `git commit -m "Add: Kubernetes autoscaling guide"`
7. **Push** to your fork: `git push origin add/my-resource`
8. **Open a Pull Request** against the `main` branch

## Content Guidelines

### Documentation (Markdown)

- All docs go in `website/docs/` under the appropriate subdirectory
- Use front matter: `title`, `description`, `sidebar_position`
- Keep descriptions concise (under 80 characters where possible)
- Include links to original sources
- Organize alphabetically within categories
- Test all links before submitting
- Use Mermaid diagrams for architecture visuals

### Lessons (the `/learn` curriculum)

Lessons live in `curriculum/phases/NN-phase/NN-lesson/` and follow [`LESSON_TEMPLATE.md`](./LESSON_TEMPLATE.md): The Problem → The Concept (Mermaid) → Build It (standard library, with tests) → Use It (the real tool) → Ship It (a prompt, skill or agent in `outputs/`) → Exercises → Key Terms → Further Reading, plus a six-question `quiz.json`.

Looking for a place to start? Pick a [`good first issue`](https://github.com/nomadicmehul/CloudCaptain/labels/good%20first%20issue) and comment "I'd like to work on this" so nobody duplicates the work.

#### Your first lesson

```bash
cd website
# 1. Scaffold. --type is Learn, Build or Capstone; --langs is python, bash or both
npm run curriculum:scaffold -- 05-containers registries --type Learn --langs python --title "Registries and Content Addressing"

# 2. Fill docs/en.md, code/, at least five tests, quiz.json and outputs/

# 3. Validate and run the lesson's tests
npm run curriculum:validate
npm run curriculum:test -- containers/registries

# 4. Run the smoke script (Linux + Docker; real tools)
npm run curriculum:test -- containers/registries --smoke

# 5. Build the site and typecheck
npm run build
npm run typecheck
```

- **Smoke:** put the Linux-only Build It steps and the Use It commands in `code/smoke.sh` and list it as `"smoke": "bash code/smoke.sh"` in `lesson.json`. `lesson-smoke.yml` runs it on Ubuntu with Docker, kind and OpenTofu. On a PR it runs only the phases the PR changes (all of them when `scripts/` changes), and a phase can take up to ~15 minutes. Capstones (`--type Capstone`, phase 16) use `starter/`, `solution/` and `grader/` instead of `code/`; see `LESSON_TEMPLATE.md`.
- **A whole phase:** `npm run curriculum:test -- --all --smoke --phase=<phase-slug>` runs every smoke script in one phase. `npm run curriculum:test -- --all` runs every lesson's tests.
- **Generator tests:** `npm run curriculum:unit` runs the unit tests for the scripts in `scripts/`. Run it if you change them.
- Set `"status": "published"` in `lesson.json` when the lesson is ready (`draft` is excluded from production builds). Add its id to a learning path in `curriculum/manifest.json` if it belongs to one. Never edit `sidebars.curriculum.ts`; it is generated.

#### Code conventions for lessons

These come from [`AGENTS.md`](./AGENTS.md):

- Standard library only in *Build It*.
- No comments in code. Names and structure carry the meaning; tests are the specification.
- Linux-only syscalls (namespaces, cgroups, mounts) go behind a guard, so the pure logic and tests still pass on macOS and in CI.
- Links to the Reference layer are absolute (`https://cloudcaptain.io/docs/...`). The build rewrites them and fails if the target is missing.
- Don't add "coming soon" pages. Planned phases go in `ROADMAP.md`.

#### Keeping lessons fresh

- `last_verified` in `lesson.json` is the date the commands last ran against current tool versions. Set it only after `smoke.sh` has passed.
- Tracked tool versions live in `curriculum/versions.json` (refreshed weekly by `versions-weekly.yml`). Use `<ToolVersion name="kubernetes" />` in a lesson instead of typing a version number.
- Retired, removed or relicensed tech is listed in `curriculum/deprecations.json` with a replacement. The validator warns when a lesson or Reference doc mentions one without a note. Check with `node ../scripts/build-curriculum.mjs --deprecations` from `website/`.

#### Linting lesson code

The PR Check `lint` job runs ShellCheck (`--severity=warning`) on every `.sh` file and `ruff check --select F,E9` on the Python in `curriculum/`, `scripts/` and `skills/`. Run the same thing from the repo root before you push:

```bash
brew install shellcheck              # or apt install shellcheck; CI pins v0.11.0
RUFF="pipx run ruff==0.17.5" scripts/lint-code.sh
```

Fix what it finds instead of silencing it: lesson code has no comments, so do not add inline `# shellcheck disable` or `# noqa` lines. Deliberately broken examples a lesson teaches with (such as `04-scripting/01-robust-bash/code/fixtures/bad/`) are excluded in `scripts/lint-code.sh` and `ruff.toml`; add new ones there.

### Homepage Content (JSON Data)

Homepage sections are driven by JSON files in `website/src/data/`. To update content, edit the relevant JSON file — no React code changes needed.

| File | What it controls |
|:-----|:-----------------|
| `categories.json` | Technology cards (Docker, K8s, Terraform, etc.) |
| `learningPaths.json` | 3 learning path cards on homepage |
| `careerPaths.json` | 8 career paths on the Career Paths page |
| `howItWorks.json` | "How It Works" 4-step section |
| `sponsors.json` | Sponsor cards (Buy Me a Coffee, GitHub Sponsors) |
| `contributeActions.json` | Contribution type tags in "Join the Crew" section |
| `techBadges.json` | Tech badge pills in the hero section |
| `testimonials.json` | Community testimonials (hidden until we have real ones) |

**Example — adding a new technology card:**

Edit `website/src/data/categories.json` and add:
```json
{
  "icon": "🔥",
  "title": "My Tool",
  "desc": "Short description of the tool.",
  "link": "/docs/tools/my-tool/",
  "count": "5+ resources",
  "accent": "#FF6600"
}
```

**Example — adding a testimonial:**

Edit `website/src/data/testimonials.json` and add:
```json
{
  "text": "Your testimonial text here.",
  "name": "Your Name",
  "role": "Your Role",
  "initial": "Y"
}
```

## Commit Message Format

Use imperative mood:
- `Add: Docker security best practices guide`
- `Update: Kubernetes resources with latest links`
- `Fix: Broken link in AWS section`
- `Refactor: Extract data to JSON files`

## Project Structure

```
curriculum/
  manifest.json             # Phases, learning paths, certifications
  versions.json             # Tracked tool versions (<ToolVersion/>)
  deprecations.json         # Retired tech and replacements
  schema/                   # JSON Schemas for manifest, lesson and quiz
  phases/NN-slug/NN-lesson/ # Lessons: docs/, code/, quiz.json, outputs/
scripts/                    # Curriculum validator, test runner, stats check, unit tests
skills/                     # Tutor skills (captain-start, captain-learn, ...)
i18n/                       # Translated READMEs
website/
  docs/                     # Reference layer (Markdown) served at /docs
    learning-paths/         # Structured learning roadmaps
    interview-prep/         # Interview preparation guides
    tools/                  # Tool-specific docs (Docker, K8s, Terraform, etc.)
    cloud/                  # Cloud provider guides (AWS, Azure, GCP)
  src/
    data/                   # JSON data files for homepage sections
    pages/                  # Custom React pages (index.tsx, career-paths.tsx)
    css/custom.css          # All custom styling
    theme/                  # Docusaurus theme overrides
  static/img/               # Images and assets
  docusaurus.config.ts      # Site configuration
  sidebars.ts               # Sidebar navigation structure
LESSON_TEMPLATE.md          # The lesson contract the validator enforces
AGENTS.md                   # Full repo map and commands
```

## Translations

Translations currently cover the README. The translated files are in [`i18n/`](./i18n) (`README.<code>.md`) and are linked from the top of `README.md`.

- To add a language, copy `README.md` to `i18n/README.<code>.md`, translate it, and add a link to it in the language list at the top of `README.md`.
- To fix an existing translation, edit the file in `i18n/` directly.
- Keep commands, code, file names and URLs untranslated. The numbers on the stats line are kept in sync by `node scripts/check-stats.mjs --fix`, so don't change them by hand.
- Lessons and Reference docs are English only for now. If you want to translate those, open a [Discussion](https://github.com/nomadicmehul/CloudCaptain/discussions) first so we can agree on a layout.

## Pull Requests

- Use imperative mood in PR titles (e.g. "Add" not "Added")
- Include what you changed and why in the description
- One logical change per PR
- Make sure `npm run build` and `npm run typecheck` pass before submitting
- If you touched `curriculum/` or `scripts/`, also run `npm run curriculum:validate`, the lesson's tests and its `smoke.sh` (or check the Lesson Smoke run on the PR)
- Fill in the PR template checklist

### AI tools and automated accounts

AI coding assistants are welcome, and you stay the author. Read and run everything before you open the PR, answer review comments yourself, and say in the description which tool you used.

We don't accept pull requests or issue claims from autonomous agents, meaning accounts that open PRs with no person checking the work first. Issues here are written so people can learn by fixing them, and crew numbers and ranks are for people too.

## After Your PR Is Merged: Get Your Crew Card 🎫

Every merged pull request puts you on the CloudCaptain crew manifest. Go to **[cloudcaptain.io/crew](https://cloudcaptain.io/crew)** and enter your GitHub username to get:

- a **boarding-pass crew card** (1200×630, ready for LinkedIn and X) with your crew number, rank and the "ports" (areas of the repo) you've worked on
- a **ready-to-post Ship's Log** for LinkedIn, X and Bluesky in three styles, tagging Mehul Patel (`@nomadicmehul` on X) and the CloudCaptain page

You also get a welcome comment on your PR with the link. Ranks go up as you contribute: 🪢 Deckhand → ⚓ Able Seaman (2 PRs) → 🧭 Bosun (4) → 🗺️ Navigator (7) → 🌊 First Mate (12).

Sharing your card is the best way to help more people find the project, so please post it!

## Issues

Blank issues are turned off. Pick the template that fits: bug report, lesson bug, feature request, new lesson, new resource, outdated content, or translation.

- **Stuck on a lesson?** Ask in [Discussions → Q&A](https://github.com/nomadicmehul/CloudCaptain/discussions/categories/q-a), and name the lesson (for example `containers/process-isolation`) and what you ran.
- **Questions, ideas and general discussion** go to [GitHub Discussions](https://github.com/nomadicmehul/CloudCaptain/discussions), not to issues.
- Check existing issues first, and check spelling and grammar.
- If you're sure your contribution meets the guidelines, go ahead and create a PR.

## Code of Conduct

We are committed to providing a welcoming and inclusive experience for everyone. Please read our [Code of Conduct](https://github.com/nomadicmehul/CloudCaptain/blob/main/CODE_OF_CONDUCT.md).

## Questions?

Ask in [Discussions](https://github.com/nomadicmehul/CloudCaptain/discussions) or reach out to [Mehul](https://nomadicmehul.dev/).

---

**Thank you for helping build CloudCaptain!** Every contribution makes the cloud-native community stronger.
