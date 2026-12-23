# Security

Margin reads private chats, so security problems matter here.

**Please do not open a public issue for one.** Email workwithdevit@gmail.com with the version (`Margin.exe --version`), what you did, and what happened. Leave real chat text out.

Fixes go into the latest version only.

## What Margin does and does not do

- It reads the chat files of Claude Code, Codex, T3 Code and Antigravity. It never changes them.
- It sends nothing anywhere. The page is served on 127.0.0.1 only, and every request needs a key made fresh each time Margin starts.
- Your notebook is in the `.margin` folder in your user folder. It is not encrypted, so anyone who can sign in as you can read it.
- `chats.json` in that folder holds chat titles, project folders and the positions of messages, not the messages.
- `Margin.exe` is not signed yet. You can [build it yourself](README.md#build-it-yourself).
