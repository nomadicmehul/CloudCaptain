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
- **Translate** — Help make content accessible in other languages.

## Quick Start

You need Node.js 22 or newer (the version in [`.nvmrc`](./.nvmrc)) and npm.

```bash
# 1. Fork and clone
git clone https://github.com/<your-username>/CloudCaptain.git
cd CloudCaptain/website

# 2. Install dependencies
npm install

# 3. Start dev server
npm start         # Opens at localhost:3000

# 4. Build for production (always do this before submitting a PR)
npm run build
```

## How to Submit a Contribution

1. **Fork** the [CloudCaptain repository](https://github.com/nomadicmehul/CloudCaptain)
2. **Clone** your fork locally
3. **Create a branch**: `git checkout -b add/my-resource`
4. **Make your changes** following the guidelines below
5. **Test locally**: Run `npm run build` to verify no errors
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

```bash
cd website
npm run curriculum:scaffold -- 05-containers registries --type Learn --langs python --title "Registries and Content Addressing"
# fill docs/en.md, code/, quiz.json, outputs/ … then:
npm run curriculum:validate
npm run curriculum:test -- containers/registries
npm run build
```

Set `"status": "published"` in `lesson.json` when it is ready (`draft` is excluded from the site). Never edit `sidebars.curriculum.ts`; it is generated. See [`AGENTS.md`](./AGENTS.md) for the full repo map.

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
website/
  docs/                     # All documentation content (Markdown)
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
```

## Pull Requests

- Use imperative mood in PR titles (e.g. "Add" not "Added")
- Include what you changed and why in the description
- One logical change per PR
- Make sure `npm run build` passes before submitting

## After Your PR Is Merged: Get Your Crew Card 🎫

Every merged pull request puts you on the CloudCaptain crew manifest. Go to **[cloudcaptain.io/crew](https://cloudcaptain.io/crew)** and enter your GitHub username to get:

- a **boarding-pass crew card** (1200×630, ready for LinkedIn and X) with your crew number, rank and the "ports" (areas of the repo) you've worked on
- a **ready-to-post Ship's Log** for LinkedIn, X and Bluesky in three styles, tagging Mehul Patel (`@nomadicmehul` on X) and the CloudCaptain page

You also get a welcome comment on your PR with the link. Ranks go up as you contribute: 🪢 Deckhand → ⚓ Able Seaman (2 PRs) → 🧭 Bosun (4) → 🗺️ Navigator (7) → 🌊 First Mate (12).

Sharing your card is the best way to help more people find the project, so please post it!

## Issues

- Stuck on a lesson or have a question? Ask in [Discussions → Q&A](https://github.com/nomadicmehul/CloudCaptain/discussions/categories/q-a), and name the lesson (for example `containers/process-isolation`) and what you ran.
- Issues are for bug reports and planned work
- Check spelling and grammar
- If you're sure your contribution meets guidelines, go ahead and create a PR

## Code of Conduct

We are committed to providing a welcoming and inclusive experience for everyone. Please read our [Code of Conduct](https://github.com/nomadicmehul/CloudCaptain/blob/main/CODE_OF_CONDUCT.md).

## Questions?

Open an [issue](https://github.com/nomadicmehul/CloudCaptain/issues) or reach out to [Mehul](https://nomadicmehul.dev/).

---

**Thank you for helping build CloudCaptain!** Every contribution makes the cloud-native community stronger.
