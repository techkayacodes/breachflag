# breachflag

Compliance and security checks for apps built with Lovable, Base44, Bolt, Cursor and Claude Code.

```bash
npx breachflag
```

Run it in your app's folder. It checks your code on your own computer for leaked keys, open database rules, trackers with no cookie consent, a missing privacy policy, no way to delete an account and much more, then tells you how to fix each one. Nothing is uploaded and no account is needed.

```bash
npx breachflag path/to/app   # scan another folder
npx breachflag --json        # results as JSON
npx breachflag --fail-on high  # exit 1 if anything high is found (for CI)
```

The full scan at [breachflag.com](https://breachflag.com) adds your Git history, your live site, an AI review, daily monitoring and one prompt that fixes everything.

Automated checks, not legal advice. MIT licensed. Source: [github.com/thomaslrw/breachflag](https://github.com/thomaslrw/breachflag)
