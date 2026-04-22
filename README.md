# email-converter

Convert `.eml` email files to PDF or PNG. Parses with `mailparser`, renders
with Playwright (headless Chromium).

## Install

```sh
bun install
```

Pulls deps, installs Chromium via Playwright's `postinstall`, and activates
the repo's git hooks (via the `prepare` lifecycle script, which runs
`./setup.sh`).

If you somehow skip `bun install`, run `./setup.sh` manually to activate
hooks.

## Usage

A `sample.eml` is included at the repo root for quick trial:

```sh
bun run cli sample.eml -o sample.pdf    # PDF
bun run cli sample.eml -o sample.png    # PNG
```

Output format is determined by the `-o` extension.

## Git hooks

- `commit-msg` — enforces `type(scope): subject` (conventional commits).
  Override accepted types with `CONVENTIONAL_TYPES` (comma-separated).
- `pre-commit` — bumps `package.json` patch version when staged changes
  touch `src/` or `package.json`. Skips if the staged version already
  differs from `HEAD` (no double-bump on re-commits).
