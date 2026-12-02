# WildCaNineStudios — Working Process

The commands and agents are in `.claude/` (`/research`, `/specify`, `/ux`, `/plan`, `/implement`, `/review`, `/test`, `/commit`, `/pipeline`; agents `implement`, `review`, `test`, and for the UX step `usability` and `visual`).

Phases of a feature: Specify → **UX** (SVG screens, reviewed by the `usability` and `visual` agents, approved by the user) → Plan → Build → Verify → Complete. The build agent `implement` builds UI tasks from the approved screens. For features with a user interface, nothing is implemented before the screens are approved. The check every task must pass is `source/scripts/task-check.sh`.

## The pipeline

`/pipeline F-XX` runs a whole feature (`.claude/commands/pipeline.md`):

- `specify`, `ux` and `plan`, each ending with the user's approval;
- `build`, once per task in `plan.md`: `implement` → `review` → test (`task-check.sh`) → `commit`, with a size guard of 400 changed lines per task;
- `verify` (every `[auto]` criterion has a passing test; the `[device]` criteria go to a manual checklist the user runs);
- `complete`.

Each step can also be run on its own with its command.

## Principles

1. **Humans decide, agents execute.** The user approves stories, screens and plans; the rest runs on its own.
2. **Commit is the last step.** Cycle: implement → review → test → commit, one task at a time.
3. **Every commit is green.** Build and tests pass after each commit.
4. **Tests travel with the code.** A task includes the tests for its own code.
5. **Everything is traceable.** Requirement → feature → stories → criteria → tasks → tests → commits.

## Where things live

| What | Where |
|---|---|
| Project documents | `spec/documents/` |
| Feature list | `spec/documents/features.md` |
| One folder per feature | `spec/specifications/F-XX-<slug>/` |
| UX screens per feature (SVG) | `spec/design/features/F-XX-<slug>/` |
| Spec template | `spec/specifications/F-00-template/` |
| Task check | `source/scripts/task-check.sh` |
| Commands, agents, rules | `.claude/` |
| Project instructions for Claude | `CLAUDE.md` |

## Rules of engagement

- Work directly on `main`.
- Commit messages start with the feature ID: `feat(F-02): T001 …`, `spec(F-02): …`, `design(F-02): …`, `plan(F-02): …`.
- Never push, force, amend or rewrite history without being asked.
- A task is about 50–200 changed lines; over 400 must be split.
