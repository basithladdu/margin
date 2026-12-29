# Changes

## 0.5.1, 30 December 2026

- With no chats on the computer, the app now says so and tells you what to do.
- The pen row is one Tab stop. The arrow keys move inside it.
- Coming back from **Just the page** is announced to screen readers.
- On a phone, the website says that Margin runs on a computer and points to how to install it.
- The website sends less than half the code and style data, draws before it runs any measuring code, and scrolls and draws with less work.
- Every change is now tested on the website in Firefox and in the engine inside Safari, and the app's types are checked.
- With `startHidden` on, every session starts folded. Before, pressing **Show Margin** once turned the setting off for later sessions.

## 0.5.0, 24 December 2026

**New**
- A Windows app that keeps highlights, notes and drawings from Claude Code, Codex, T3 Code and Antigravity in one notebook.
- Copy a sentence in any of them and press Ctrl+Alt+H to keep it.
- Moved an app's folder? Margin follows the app's own setting, or press **Chats missing?** and show it the new place.
- Everything works from the keyboard. Press ? in the app for the list.

**Better**
- The mod has fewer buttons and no emojis.
- **Hide** folds the row for the current session only. Before, it stayed hidden in every later session, which looked like Margin had stopped working. `/margin hide` still keeps it hidden.

**Fixed**
- Two open Claude Code sessions no longer erase each other's highlights.
- **Continue in Claude Code** always runs the Claude Code you installed, never a file of that name inside a project.

## 0.4.0

- Highlights, underline, strike, notes, sketches and a stopping point inside Claude Code.
