# WildCaNineStudios

The website of Wild Canine Studios, a pet photography studio serving the Chicago suburbs: a portfolio, booking requests with a signed photo release and a deposit, watermarked previews in a private client gallery, orders paid through Stripe, secure downloads of the paid photos, and client reviews. English and Spanish, hosted on Azure.

Built with a spec-driven development (SDD) process for Claude Code: every feature goes Specify → UX → Plan → Build → Verify, with the user approving stories, screens and plans. See [the working process](spec/documents/process.md).

## Documents

- [Idea](spec/documents/idea.md)
- [Architecture](spec/documents/architecture.md)
- [Features](spec/documents/features.md)
- [Policies (index of the draft texts and notes for the attorney)](spec/documents/policies.md)
- [Working process](spec/documents/process.md)
- [Deployment to Azure (infrastructure runbook)](infra/README.md)

## Getting started

Requires Node.js 22 LTS or later (`source/.nvmrc`). The npm workspace root is `source/`.

```
(cd source && npm ci)                  # install dependencies
source/scripts/task-check.sh           # type check, lint, format check, tests and build
(cd source && npm run dev -w @wcs/web) # run the web app at http://localhost:3000
```

New features follow the process: read `spec/documents/idea.md`, `architecture.md` and `features.md`, then run `/pipeline F-XX`.
