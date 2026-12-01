# AGENTS.md

## Overview

Airhorn is a cloud-native notifications library providing a unified API for SMS, Email, Mobile Push, and Webhook delivery. This is a pnpm monorepo with five packages under `packages/`.

## Packages

- `packages/airhorn` — Core library (`airhorn` on npm)
- `packages/twilio` — Twilio provider (`@airhornjs/twilio`)
- `packages/aws` — AWS provider (`@airhornjs/aws`)
- `packages/azure` — Azure provider (`@airhornjs/azure`)
- `packages/pingram` — Pingram provider (`@airhornjs/pingram`)

## Commands

All commands use **pnpm** (not npm or yarn).

```bash
pnpm install          # Install dependencies
pnpm build            # Build all packages
pnpm test             # Lint, test, and coverage for all packages, then the consumer check
pnpm test:consumer    # Only the consumer check (run `pnpm build` first)
```

To run for a single package:

```bash
cd packages/airhorn
pnpm test             # Runs: biome lint + vitest with coverage
```

## Workflow

1. Make your changes in `src/` and `test/` within the relevant package
2. Run `pnpm test` from the repo root to lint, test, and check coverage across all packages
3. Target **100% code coverage** — every new or changed line must be tested
4. All tests must pass on Node.js 22, 24, and 26

## Testing

- **Framework:** Vitest
- **Coverage:** @vitest/coverage-v8
- **Linting:** Biome
- Each package's `pnpm test` runs linting first, then vitest with coverage
- Write tests in `packages/<name>/test/` using the `*.test.ts` naming convention

## Consumer check

Vitest and bundlers accept code that the Node.js loader rejects. For example, Vitest gives named
exports from a CommonJS package, and a mock can have a shape that the real module does not have.
The consumer check (`scripts/consumer-check.ts`) finds these defects. It packs each public package,
installs the tarball in an empty project with only the declared dependencies, and uses it with
plain Node.js.

- Each public package must have a `test/consumer.ts` file. The check fails if the file is missing.
- In `test/consumer.ts`, import the package by its name and use it as a consumer does. For a
  provider, construct it with all of its optional clients. Throw an error if a result is wrong.
- Do not use a mock, Vitest, a Node.js API, or the network in `test/consumer.ts`.
- When you write a mock for a module, give it the shape that Node.js gives. For a CommonJS
  package, run `node -e "import('<name>').then((m) => console.log(Object.keys(m)))"` to see the
  shape.
- Do not add a Vitest test that starts Node.js to load a package. Extend `test/consumer.ts`.

## Code Style

- TypeScript only, ESM modules
- Biome handles formatting and linting (no ESLint/Prettier)
- Double quotes, tab indentation
- Run `biome check --write --error-on-warnings` to auto-fix lint issues

## Safe Chain

Aikido Safe Chain shims examine each package that a package manager installs in this environment.
Never bypass the shims.

- Keep `~/.safe-chain/shims` first on `PATH`.
- Run `npm`, `npx`, `pnpm`, and `pnpx` only through the shims. Do not run a different copy by its
  full path.
- Run `pip`, `pip3`, `pipx`, `uv`, `uvx`, `poetry`, and `python -m pip` only through the shims.
- Do not install a package with `curl | sh` or with a package manager that has no shim.
- If Safe Chain blocks a package, stop. Do not use a different command, path, or package to get the
  same code. Tell the user the package name and the Safe Chain message.

## Pull requests

The task does not stop when you open a pull request. Do these steps before you start a different
task:

1. Wait approximately 20 minutes for automated and human code reviews.
2. Read each new comment. Find each comment that has a finding, a question, or a change request.
3. Examine the code for each finding or change request. Decide if it is correct. Do not decide from
   who the reviewer is.
4. If it is correct, change the code. Run the same checks that CI runs. Push the change. On the
   thread, reply with what changed and the commit SHA.
5. If it is not correct, reply on the thread with the reason. Give the file and line. Do not
   resolve the thread. The reviewer closes it.
6. If a comment asks a question, answer it on the thread.
7. If CI fails, find the root cause and fix it. Do not skip or disable a test to make CI pass.
8. If you pushed a change or CI did not finish, do steps 1 to 7 again. Stop when CI passes and each
   finding, question, and change request has a reply.

Do not reply to a comment that needs no answer: your own replies, approvals, thanks, and bot status
notices. A reply to one of these comments starts the loop again.

## Test audit

Apply this gate to each test that a pull request adds, changes, or deletes. Apply it before you open
or update the pull request. This gate is the authoring gate of the `test-audit` skill in
`jaredwray/agentic`. If that skill is installed, use it.

Keep a new or changed test only if you can answer all four questions:

1. Which observable behavior, invariant, or contract does the test protect?
2. Which credible regression makes the test fail?
3. Why does the current coverage not find that regression? If a test or its table owns the
   contract, extend it. Do not add a near-duplicate test.
4. Does the test need an export, flag, or hook that no production caller uses? If yes, test at the
   real boundary.

- A regression test for a bug fix must fail on the code before the fix, for the intended reason.
- Do not keep a test that asserts nothing, restates the implementation, repeats the type checker,
  or only proves a mock.
- A coverage target does not lower this bar. Reach an uncovered line through its public entry
  point. If no caller can reach a branch, remove the branch. Do not add a test for it.
- Delete a test only when a different test proves its contract, or when the contract is gone. Do
  not delete a test because it fails.
- Record the gate in the verification list of the pull request body. List each test that you did
  not keep, rewrote, or deleted, and give the reason. For a deleted test, name the test that proves
  its contract, or show that the contract is gone.
- Do not audit tests that this pull request does not touch. Audit them in a separate pull request.

## Simplified Technical English

Write in ASD-STE100 Simplified Technical English (STE). Get the current issue of the specification
free of charge from <https://www.asd-ste100.org>. STE applies to all text that you write for this
repository, its pull requests, and its issues. This text includes documentation, code comments,
commit messages, review replies, and changelog entries.

- Use approved STE words with their approved meanings. You can also use technical names and
  technical verbs. If you cannot confirm that a word is approved, use a short, common word with one
  meaning.
- Use one word for one meaning.
- Write an instruction in the imperative. Write one instruction in each sentence.
- Do not write more than 20 words in an instruction or 25 words in a descriptive sentence.
- Use the active voice.
- Use only the simple present, simple past, or simple future tense. Do not use the present perfect.
- Do not use the "-ing" form of a verb, except in a technical name.
- Do not write a noun cluster of more than three words.
- Do not omit articles, verbs, or subjects to make a sentence shorter.
- Write one topic in each paragraph. Do not write more than six sentences in a paragraph.
- Use a vertical list for steps, conditions, and other complex text.
- Do not change code, commands, identifiers, file paths, or quoted text to make them STE.
- Use STE for the text that you add or change. Do not rewrite other text only to make it STE.
