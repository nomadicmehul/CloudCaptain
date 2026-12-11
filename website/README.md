# CloudCaptain website

Docusaurus 3 site for [cloudcaptain.io](https://cloudcaptain.io). The repo uses **npm** (see `package-lock.json`) and Node.js 22 or newer (see [`.nvmrc`](../.nvmrc)).

```bash
npm ci            # install dependencies
npm start         # dev server at http://localhost:3000
npm run build     # production build into build/
npm run serve     # serve the production build locally
npm run typecheck # tsc
```

Deployment is automatic: `.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to `main`. Pull requests, including those from forks, are built once by `pr-check.yml`; `pr-preview.yml` deploys that build to `cloudcaptain-pr-<number>.surge.sh`, and `pr-preview-teardown.yml` removes it within a day of the pull request closing.

Project conventions live in [`CLAUDE.md`](./CLAUDE.md) and the root [`CONTRIBUTING.md`](../CONTRIBUTING.md).
