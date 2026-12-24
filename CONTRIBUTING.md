# Contributing to Margin

You do not need to know the whole project to help. Pick one small thing, change it, open a pull request.

## Your first change

1. Fork the repo, clone your fork, and make a branch.
2. Choose a part:

   | Part | Folder | Try it | Test it |
   |---|---|---|---|
   | The Windows app | `app/` | `bun run dev` | `bun test` |
   | The Claude Code mod | `hooks/` | `claude --plugin-dir /path/to/margin` | `claude plugin test .` |
   | The website | `site/` | `npx wrangler dev`, no build step | |

3. For the app, install [Bun](https://bun.sh) 1.3.14 first, then run this inside `app`:

   ```bash
   bun install --frozen-lockfile --ignore-scripts
   ```

4. Change it, run the tests for that part, and open a pull request. Say what was wrong, what you changed, and what you tried in the real app.

Not sure an idea fits? [Open an issue](https://github.com/basithladdu/margin/issues) before you build it. That saves your time.

## How the app works

```
app/src/readers.ts   lists and reads the chats of the four apps
app/src/lines.ts     remembers where the messages are in big chat files
app/src/model.ts     the notebook: every change goes through apply(), which also returns the undo
app/src/store.ts     saves the notebook, with a copy per day
app/src/server.ts    the local page's own small server, on 127.0.0.1 with a key
app/src/windows.ts   window, shortcut, Start menu
app/ui/              the page
```

## Rules that do not bend

- **Nothing leaves the computer.** No uploads, no analytics, no web fonts.
- **Other apps' files are read only.** Margin never writes to them and never patches another app.
- **Never put a real chat anywhere public.** Not in an issue, a test, a screenshot or a commit. Tests use the made-up chats in `app/tests/fixture.ts`.
- **A saved highlight must never be lost.** Anything that touches `store.ts` or `model.ts` needs a test.
- **Leave Claude's replies alone** in the mod, unless they have a highlight or a marker.

## Speed

Speed is a feature here. If you touch reading, saving or drawing, measure before and after:

```bash
cd app
bun run build
bun bench.ts                     # this version
bun bench.ts path/to/older.exe   # another build, same made-up chats
```

Put both results in the pull request. Do not make a common action slower to add something rare.

## Accessibility

Before you open a pull request that changes the page, check:

- Everything works with the keyboard alone, and you can always see where you are.
- Focus goes back to where it was after a menu closes or the page redraws.
- Nothing needs dragging, hovering or telling colours apart. There is another way to do it.
- Text has at least 4.5:1 contrast and buttons are at least 24 by 24 pixels.
- It still works in a window 320 pixels wide, and with Windows contrast themes.

## What we will not add

- Accounts, sync servers, or AI features that send chats somewhere.
- More buttons on the main screen. If something is used rarely, it goes in a menu.
- A dependency for something short enough to write here. A new one needs a pinned version, a licence that allows it, and a reason in the pull request.

## Good first changes

- Read a chat aloud with the voices already on the computer.
- Say in the toolbar which tools have their own shortcut.
- Check the page with Narrator or NVDA and write down what is confusing.
- Export a notebook as one PDF.
- A reader for another AI app that keeps its chats on the computer.

## Releases

Maintainers only. Update the version in `app/package.json` and `.claude-plugin/plugin.json`, add it to [CHANGELOG.md](CHANGELOG.md), merge, then push a tag such as `v0.5.0`. The release workflow builds `Margin.exe`, records where it was built, and makes a draft release. A person checks the draft and publishes it.

## Where these habits come from

We read what 100 other projects and guides did about speed, accessibility and running a project, and wrote down [what we took from each](docs/what-we-learned.md).

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Found a security problem? Read [SECURITY.md](SECURITY.md) first.
