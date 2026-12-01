# breachflag

![Asking Claude to run npx breachflag and fix everything high](https://raw.githubusercontent.com/thomaslrw/breachflag/main/docs/ask-claude.gif)

Compliance and security checks for apps built with Lovable, Base44, Bolt, Cursor and Claude Code.

```bash
npx breachflag
```

Run it in your app's folder, or ask Claude, Cursor or any AI coding assistant to "run npx breachflag on my app and fix everything high". It checks your code on your own computer for leaked keys, open database rules, trackers with no cookie consent, a missing privacy policy, no way to delete an account and much more, then tells you how to fix each one. Nothing is uploaded and no account is needed.

**Needs Node.js.** If you get "command not found", install the LTS version free from [nodejs.org](https://nodejs.org) (about 2 minutes), then restart your terminal or AI assistant and try again. Or skip it and run the [full scan on breachflag.com](https://breachflag.com) with GitHub instead, no Node.js needed.

```bash
npx breachflag path/to/app   # scan another folder
npx breachflag --full        # open the full scan for this app
npx breachflag --json        # results as JSON
npx breachflag --fail-on high  # exit 1 if anything high is found (for CI)
npx breachflag --agent       # markdown table for an AI assistant (automatic in Claude Code, Cursor and others)
npx breachflag --no-agent    # always the normal terminal output
npx breachflag --no-telemetry  # don't send anonymous usage counts (or set DO_NOT_TRACK=1)
```

## Free check vs full scan

| | `npx breachflag` (free) | [breachflag.com](https://breachflag.com) full scan |
| --- | --- | --- |
| Where it runs | Your computer. Nothing uploaded | BreachFlag's servers, read-only GitHub access |
| Checks | About 280 code checks | All 442 |
| Keys, database rules, cookies, privacy, payments, accessibility in your code | ✅ | ✅ |
| A fix for every issue | ✅ | ✅ |
| Your live site, visited like a real user | | ✅ |
| Git history: keys you deleted but never revoked | | ✅ |
| AI review of your privacy policy, terms and copy | | ✅ |
| Public record and package vulnerability checks | | ✅ |
| One prompt that fixes everything | | ✅ |
| Daily monitoring and alerts | | ✅ |
| Price | Free forever | First full scan free. Then £4.99 a month (£49 a year) for your first app, £3.99 (£39) for each extra one |


Automated checks, not legal advice. MIT licensed. Source: [github.com/thomaslrw/breachflag](https://github.com/thomaslrw/breachflag)
