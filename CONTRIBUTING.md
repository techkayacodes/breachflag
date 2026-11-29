# Contributing to BreachFlag

Thanks for helping. BreachFlag checks apps built with AI tools for compliance and security issues, and every new check or fix helps thousands of people ship safer apps.

## Quick start

```bash
git clone https://github.com/thomaslrw/breachflag
cd breachflag
npm install
npm test
```

You don't need Supabase or GitHub keys to work on the scanner or the CLI. Try the CLI on any folder:

```bash
npm run build:cli
node packages/cli/dist/cli.js path/to/some-app
```

## Good ways to help

- **Report a false positive.** If BreachFlag flagged something that isn't a real issue, open a [false positive report](https://github.com/thomaslrw/breachflag/issues/new?template=false-positive.yml). These are the most useful reports we get.
- **Suggest a check.** Something AI builders keep getting wrong? [Suggest it](https://github.com/thomaslrw/breachflag/issues/new?template=new-check.yml).
- **Pick up a [good first issue](https://github.com/thomaslrw/breachflag/labels/good%20first%20issue).**
- **Write up a check.** Each check can have a plain-English page on breachflag.com. Add an entry to `src/lib/check-guides.ts` (what it is, why it matters, how to fix it, and a prompt for an AI assistant). No scanner knowledge needed.

## Where things live

| Folder | What's there |
| --- | --- |
| `src/scanner/checks` | The code checks. Each file exports a `Check` with the IDs it covers and a `run(ctx)` that returns findings |
| `src/lib/baseline-data.ts`, `src/lib/security-data.ts` | The full list of checks (IDs, rule, severity) |
| `src/live` | Checks that visit the live site |
| `packages/cli` | `npx breachflag` |
| `test` and `test/fixtures` | Tests, and small fake apps to test against. The keys in fixtures are fake |

## Adding or changing a check

1. Find the check's ID in `baseline-data.ts` or `security-data.ts`.
2. Add the detection to the matching file in `src/scanner/checks` (or a new file added to `CHECKS` in `src/scanner/index.ts`).
3. Add a fixture under `test/fixtures` that should trigger it, and make sure `clean-app` doesn't.
4. Run `npm test`.

Findings should be plain English: say what was found, why it matters and how to fix it. Never print a full secret in `evidence`.

## Style

- Plain, friendly English. No legal jargon, and never say an app "is compliant".
- No em dashes in user-facing copy.
- Keep pull requests small and focused on one thing.

## Security issues

Please don't open public issues for vulnerabilities in BreachFlag itself. See [SECURITY.md](SECURITY.md).
