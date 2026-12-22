---
title: Contribute to CloudCaptain
description: How to contribute to the CloudCaptain open-source learning platform
---

# Contribute to CloudCaptain

CloudCaptain is **100% community-driven**. Every contribution — from fixing a typo to adding a complete learning path — helps thousands of learners worldwide.

:::tip New here? Start small, ship fast
Browse **[good first issues](https://github.com/nomadicmehul/CloudCaptain/labels/good%20first%20issue)**, comment “I’d like to work on this” so nobody doubles up, and open a pull request. Typos, link fixes and small Reference-guide improvements are all real contributions — and every merged PR earns you a [crew card](/crew).
:::

| I want to… | Start here |
|:-----------|:-----------|
| Fix a typo or a broken link | Fork → fix → PR (see [How to Submit](#how-to-submit-a-contribution)) |
| Write a Reference guide | Add a page under `website/docs/` |
| **Teach something hands-on** | **[Contribute a lesson](#contribute-a-lesson)** — scaffolded, tested and quizzed |
| Report a problem | Open an [issue](https://github.com/nomadicmehul/CloudCaptain/issues) with the matching template |

## Ways to Contribute

### Add Resources
Found an amazing article, video, or tool? Add it to the relevant category with a brief description.

### Write Guides
Create tutorials, how-to guides, or concept explanations for any topic.

### Improve Existing Content
Fix errors, update outdated links, improve descriptions, or reorganize content.

### Add Interview Questions
Share interview questions and answers from your experience.

### Create Exercises
Design hands-on exercises, projects, or challenges for learners.

### Update Homepage Content
Homepage sections are powered by JSON files in `website/src/data/`. Edit the JSON to update content — no code changes needed:

| File | What it controls |
|:-----|:-----------------|
| `categories.json` | Technology cards (Docker, K8s, Terraform, etc.); guide counts are counted from `website/docs` at build time |
| `learningPaths.json` | Learning path cards on homepage |
| `careerPaths.json` | Career paths page (one entry per role) |
| `howItWorks.json` | "How It Works" 4-step process |
| `sponsors.json` | Sponsor cards |
| `contributeActions.json` | Contribution type tags |
| `techBadges.json` | Tech badge pills in the hero |

## Contribute a lesson

Lessons are the guided curriculum at [`/learn`](/learn): hands-on units that follow **Build it → Use it → Ship it**, each with runnable code, tests, a quiz and reusable artifacts. If you can teach a concept by having someone build a tiny version of it first, a lesson is the right format.

:::info Before you start
You need **Node.js 22+** (see `.nvmrc`) for the site and validator, plus **Python 3 or Bash** depending on the languages your lesson uses. The full, authoritative contract — folder layout, required sections, quiz rules and code conventions — is [`LESSON_TEMPLATE.md`](https://github.com/nomadicmehul/CloudCaptain/blob/main/LESSON_TEMPLATE.md) at the repository root. Read it first; the validator enforces it with `npm run curriculum:validate`.
:::

### 1. Propose the lesson

Open the **[New Lesson issue form](https://github.com/nomadicmehul/CloudCaptain/issues/new?template=new_lesson.yml)** and describe what the lesson teaches, where it fits in the phases, and who it is for. This avoids duplicating someone else’s work. Looking for a lesson-sized task instead? Pick one from **[good first issues](https://github.com/nomadicmehul/CloudCaptain/labels/good%20first%20issue)**.

### 2. Scaffold it

From the `website/` directory, generate the lesson skeleton — folder, `lesson.json`, docs stub, code/tests stub, quiz and outputs:

```bash
cd website
npm run curriculum:scaffold -- 05-containers registries --type Learn --langs python --title "Registries and Content Addressing"
```

Every part of that command earns its place:

| Part | Meaning |
|:-----|:--------|
| `05-containers` | The phase directory (see the phase list in `curriculum/manifest.json`) |
| `registries` | The lesson slug — becomes part of its id, e.g. `containers/registries`; the scaffold adds the numeric ordering prefix |
| `--type Learn` | Lesson kind: `Learn`, `Build` (from-scratch implementation) or `Capstone` (phase 16 graded project) |
| `--langs python` | Entry-file languages to stub: `python`, `bash`, or both (`python,bash`) |
| `--title "..."` | The exact title used in `lesson.json` and as the H1 of `docs/en.md` |

Swap in your own phase, slug and title — for example a Build-type lesson might be:

```bash
npm run curriculum:scaffold -- 02-networking port-scanner --type Build --langs python --title "Build a TCP Port Scanner"
```

### 3. Fill it in

The scaffold is a starting point, not a lesson. Following `LESSON_TEMPLATE.md`:

- Write **`docs/en.md`** with the sections in their fixed order: The Problem → The Concept → Build It → Use It → Ship It → Exercises → Key Terms → Further Reading.
- Write the **Build It** code (standard library only) with one entry file per language in `code/`, and **at least five tests** under `code/tests/`.
- Write **`quiz.json`** with six questions (1 pre, 3 check, 2 post) whose distractors are real misconceptions — not filler.
- Add every artifact promised in `lesson.json` under **`outputs/`** (a prompt, skill or agent learners can reuse).

### 4. Validate, test, build

```bash
npm run curriculum:validate                              # the lesson contract
npm run curriculum:test -- containers/registries         # the lesson's own tests
npm run build && npm run typecheck                       # the whole site, green
```

The optional real-tool smoke script (`code/smoke.sh`, Linux + Docker) keeps commands honest against current tool versions; if you cannot run it locally, CI runs it on your PR.

### 5. Publish and open the PR

1. Add the lesson id (e.g. `containers/registries`) to a learning path in `curriculum/manifest.json` if it belongs to one — never edit the generated sidebars by hand.
2. Set `"status": "published"` in `lesson.json` when the lesson is ready (`draft` lessons are excluded from production builds).
3. Fork, branch, commit (`Add: Registries and Content Addressing lesson`), push, and open a pull request against `main` — see [How to Submit a Contribution](#how-to-submit-a-contribution) below.

## How to Submit a Contribution

1. **Fork** the [CloudCaptain repository](https://github.com/nomadicmehul/CloudCaptain)
2. **Clone** your fork locally
3. **Create a branch** for your changes: `git checkout -b add/my-resource`
4. **Make your changes** following our content structure
5. **Test locally**: Run `cd website && npm run build && npm run typecheck` to verify
6. **Commit** with a clear message: `git commit -m "Add: Kubernetes autoscaling guide"`
7. **Push** to your fork: `git push origin add/my-resource`
8. **Open a Pull Request** against the `main` branch

## Content Guidelines

- Use **Markdown** for all documentation content
- Keep descriptions concise (under 80 characters where possible)
- Include links to original sources
- Organize alphabetically within categories
- Test all links before submitting
- Use existing format and structure
- Use Mermaid diagrams for architecture visuals

## Commit Message Format

Use imperative mood in commit messages:
- `Add: Docker security best practices guide`
- `Update: Kubernetes resources with latest links`
- `Fix: Broken link in AWS section`

## After Your PR Is Merged: Get Your Crew Card 🎫

Every merged pull request puts you on the CloudCaptain crew manifest. Go to **[Crew Cards](/crew)** and enter your GitHub username to get:

- a **boarding-pass crew card** (1200×630, ready for LinkedIn and X) with your crew number, rank and the "ports" (areas of the repo) you've worked on
- a **ready-to-post Ship's Log** for LinkedIn, X and Bluesky in three styles, tagging Mehul Patel (`@nomadicmehul` on X) and the CloudCaptain page

You also get a welcome comment on your PR with the link. Ranks go up as you contribute: 🪢 Deckhand → ⚓ Able Seaman (2 PRs) → 🧭 Bosun (4) → 🗺️ Navigator (7) → 🌊 First Mate (12).

Sharing your card is the best way to help more people find the project, so please post it!

## Code of Conduct

We are committed to providing a welcoming and inclusive experience for everyone. Please read our [Code of Conduct](https://github.com/nomadicmehul/CloudCaptain/blob/main/CODE_OF_CONDUCT.md).

## Questions?

Open an [issue](https://github.com/nomadicmehul/CloudCaptain/issues) or reach out to [Mehul](https://nomadicmehul.dev/).

---

**Thank you for helping build CloudCaptain!** Every contribution makes the cloud-native community stronger.
