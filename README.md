<p align="center"><img src="docs/logo.png" width="96" alt="Margin"></p>

<h1 align="center">Margin</h1>
<p align="center"><b>One notebook for what matters in your AI chats.</b></p>
<p align="center">Highlights, notes and drawings from Claude Code, Codex, T3 Code and Antigravity, on your own computer. Free and open source.</p>

![The Margin notebook, with made-up chats](docs/app.jpg)

Margin has two parts. Use one or both.

1. **The app (Windows).** It lists the chats from all four apps in one place. Select a sentence, pick a colour, and it lands in your notebook with a link back to its chat.
2. **The Claude Code mod.** It puts the colours, notes and sketch pad inside Claude Code itself. What you mark there shows up in the app.

## Install

**The app:** download `Margin.exe` from [Releases](https://github.com/basithladdu/margin/releases) and open it. It adds itself to the Start menu. Next time, open Margin from there.

Windows may say it does not know the publisher, because the file is not signed. Choose **More info**, then **Run anyway**, or [build it yourself](#build-it-yourself).

**The Claude Code mod:** in a terminal, then start a new session:

```bash
claude plugin marketplace add basithladdu/margin
claude plugin install margin@margin
```

Already have the mod? Run `claude plugin update margin@margin`. Your old highlights, notes and sketches stay, and the app brings them in.

## What works where

| | Claude Code | Codex | T3 Code | Antigravity |
|---|---|---|---|---|
| Read its chats in Margin and highlight them | Yes | Yes | Yes | Yes |
| Copy text in the app itself, press the shortcut, keep it | Yes | Yes | Yes | Yes |
| Go from a highlight back to the passage, in Margin | Yes | Yes | Yes | Yes |
| Open that same chat in its own app | Yes, in a terminal | Yes | Opens the app only | Opens the app only |
| Highlight inside the app itself | Yes, with the mod | No | No | No |

Codex, T3 Code and Antigravity do not let anyone add buttons to their windows, and Margin does not patch other apps. That is what the shortcut is for: copy a sentence, press **Ctrl+Alt+H**, and Margin finds the chat it came from. It works while Margin is open, for your 24 most recent chats. If another program owns that shortcut, Margin picks another and shows it on the Chats page.

The app is for Windows. The mod runs wherever Claude Code runs on your own computer: the desktop app's Code tab and the terminal. It does not load in cloud, SSH or WSL sessions.

## The notebook

- Notebooks on the left, sections on top, pages on the right. Each chat gets its own page, filed under its project, so there is nothing to sort.
- Type anywhere on a page. `[ ]` and a space makes a checkbox.
- Pen, highlighter, eraser and sticky notes sit at the bottom. **Undo** takes back the last change.
- **Just the page** hides everything else. Esc brings it back.
- **Find** searches every notebook.
- Double-click a notebook or section to rename it. Right-click for its colour.
- Everything works from the keyboard, highlighting included. Press **?** for the list.

## If you moved something

| You moved | What happens |
|---|---|
| The folder of Claude Code, Codex or T3 Code, with the app's own setting (`CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `T3CODE_HOME`) | Margin follows it. Restart Margin after you change the setting |
| Any of the four folders, some other way | In **Chats**, press **Chats missing?** and paste the new folder. Margin checks it and shows how many chats it found |
| A folder to another drive, with a link left behind | Nothing to do |
| A folder to a drive that is not plugged in | Your highlights stay. The chats come back when the drive does |
| The `claude` program | Margin looks in PATH and the usual install folders |
| A project folder | You can still read its chats. To continue one in Claude Code, put the folder back |
| `Margin.exe` | Open it from the new place. The Start menu keeps its own copy |
| Yourself, to a new computer | Close Margin and copy the `.margin` folder from your user folder to the new one |

## Speed

Measured on one Windows 11 laptop, against the first build of the app.

| | Before | Now |
|---|---|---|
| Open a 528 MB chat | 2.5 s | 0.18 s |
| Search recent chats with the shortcut, when the text is in none of them | 11.3 s for 24 chats | 0.4 to 1.9 s for 60 chats |
| Move the pen on a page with 300 strokes | 25.7 ms | 0.1 ms |
| Memory, with 410 chats | 229 to 307 MB | 101 MB |
| Start, until your chats are listed | 0.21 s | 0.16 s |

The first start is about as fast as before. After it, Margin goes through your chats once in the background to learn where the messages are. That took 17 seconds for 250 chats, and the big gains come after it. Try it yourself: `bun bench.ts` in `app`.

## In Claude Code

| You want to | Do this |
|---|---|
| Highlight | Select text in a reply, press a colour |
| Add a note | After highlighting, type in **Note** and press Enter |
| Draw under a reply | Select a word in it, press **Sketch**, draw, **Save** |
| Mark where you stopped reading | **Stopped here**. **Resume** shows what came after |
| Underline, strike, erase, quote | **More** |
| See everything | **Notebook** opens the app, or the notes beside the chat when the app is not installed |
| Hide the row | **Hide** folds it for this session. `/margin hide` keeps it folded in new ones too. **Show Margin** or `/margin show` brings it back |

## Settings

Change these in Claude Code's config (`/config`, or `pluginConfigs` in `~/.claude/settings.json`):

| Setting | What it does | Default |
|---|---|---|
| `rowStyle` | `full` shows words on the buttons, `compact` shows fewer words | `full` |
| `startHidden` | Every session starts with the row folded into one small button. **Show Margin** opens it for that session only | off |
| `notebookFolder` | Where the notebook files go | `Documents/Margin Notebook` |
| `saveNotebook` | Write the HTML and Markdown notebook at all | on |
| `autoMark` | Sending a message moves your marker to the latest reply | off |

## Where your notes live

Everything stays on your computer. Margin makes no internet connections, has no account and collects nothing.

- **`.margin` in your user folder** holds the app's notebook (`notebook.json`), a copy for each of the last 14 days it changed (`backups`), and a list of your chats' titles so it opens fast.
- **Other apps' chats are only read, never changed.** The page you see is served to your own computer and needs a key made fresh each time Margin starts.
- The mod keeps its marks in Claude Code's own plugin store, and writes a web page and a Markdown copy to `Documents/Margin Notebook`.

To remove the app, run `Margin.exe --uninstall`. Your notebook stays until you delete the `.margin` folder.

## Good to know

- These apps can change how they store chats in an update. If one stops showing up, your saved highlights are safe; [open an issue](https://github.com/basithladdu/margin/issues).
- The first start reads through your old chats, which can take a minute or two if you have hundreds. After that it takes seconds.
- Chats handed to helper agents are left out of the list.
- In Claude Code, a paragraph with a highlight is redrawn by the mod, so links inside it show as plain text. The desktop app does not let a mod scroll, so **Resume** opens the rest beside the chat.

## Build it yourself

The mod has no build step. The app needs [Bun](https://bun.sh) 1.3.14:

```bash
cd app
bun install --frozen-lockfile --ignore-scripts
bun run build
```

That makes `app/dist/Margin.exe`. Tests: `bun test` in `app`, and `claude plugin test .` in the repo.

```
hooks/      the Claude Code mod
app/src/    reading the chats, the notebook file, the local page, Windows parts
app/ui/     the page itself
site/       margin.wedevit.in
mock/       the design sketch the app was built from
```

Want to help? Start with [CONTRIBUTING.md](CONTRIBUTING.md). See also [what changed](CHANGELOG.md) and [what we learned from 100 other projects](docs/what-we-learned.md).

## License

[MIT](LICENSE). perfect-freehand is MIT, © Stephen Ruiz Ltd (see `hooks/vendor/perfect-freehand/LICENSE`). Typing uses [Tiptap](https://github.com/ueberdosis/tiptap), MIT. The font is Atkinson Hyperlegible Next, under the SIL Open Font License (`app/ui/FONT-LICENSE.txt`).

Also by us: [DuoSeat](https://github.com/basithladdu/duoseat), two people, one Windows PC, two cursors.
