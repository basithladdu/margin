# What we learned from 100 open source habits

Checked on 23 December 2026, updated on 30 December 2026. Each row links to the pull request or page it comes from. Numbers in the rows are what that project reported, not measurements of Margin.

**Done** now: 48. **Already** there: 14. **Later**, and open for anyone to pick up: 27. **No**, it does not fit: 11.

## Speed

| What they did | Who | In Margin |
|---|---|---|
| [Lazy-loaded Firebase and Mermaid; startup download fell 31.3% (2.91 to 2.00 MiB)](https://github.com/excalidraw/excalidraw/pull/12274) | excalidraw | No |
| [CI records bundle size and load/pan timings per master build, with a significance test](https://github.com/excalidraw/excalidraw/pull/12469) | excalidraw | Later |
| [Added a bundle size limit check to CI](https://github.com/excalidraw/excalidraw/pull/6783) | excalidraw | Done |
| [Draws the in-progress element on its own canvas so the static scene is not redrawn](https://github.com/excalidraw/excalidraw/pull/8340) | excalidraw | Done |
| [Throttled the scene render loop to the animation frame rate](https://github.com/excalidraw/excalidraw/pull/5422) | excalidraw | Done |
| [Fixed a drag slowdown by actually filling the per-element canvas cache](https://github.com/excalidraw/excalidraw/pull/880) | excalidraw | Done |
| [Adopted a faster points-to-SVG-path routine, about 2x, for freehand lines](https://github.com/tldraw/tldraw/pull/989) | tldraw | Later |
| [Updates viewport bounds and culling only when the position actually changed](https://github.com/tldraw/tldraw/pull/3272) | tldraw | Later |
| [Stored records as separate atoms so one add no longer invalidates all readers](https://github.com/tldraw/tldraw/pull/5496) | tldraw | Later |
| [Added an opt-in benchmark at 1k, 10k and 25k shapes before optimising](https://github.com/tldraw/tldraw/pull/11490) | tldraw | Done |
| [Bundled the desktop app with esbuild; Linux startup about 46% faster, Windows portable about 44%](https://github.com/laurent22/joplin/pull/12366) | Joplin | Already |
| [Removed accidental heavy imports; editor bundle went from about 11 MB to 600 KB](https://github.com/laurent22/joplin/pull/12819) | Joplin | Later |
| [Split startup into named tasks and logged each duration with performance marks](https://github.com/laurent22/joplin/pull/12776) | Joplin | Later |
| [Streams transcripts through a reused 256 KiB buffer; peak memory on 1 GiB fell 675 to 98 MiB](https://github.com/ccusage/ccusage/pull/2102) | ccusage | Done |
| [Feeds file discovery straight into parallel readers; --since reports up to 1.9x faster](https://github.com/ccusage/ccusage/pull/2340) | ccusage | Done |
| [Recorded the end result of a refactor against a fixed baseline: 2.4-2.5x faster, 2.4-2.7x less memory](https://github.com/ccusage/ccusage/pull/2515) | ccusage | Done |
| [Answers resume --last from the state DB first; 139-162 ms became 0.37-0.44 ms](https://github.com/openai/codex/pull/26462) | OpenAI Codex | Done |
| [Added excludeTurns so resume can page turns instead of loading all of them](https://github.com/openai/codex/pull/19014) | OpenAI Codex | Later |
| [Watch mode appends new messages in place, about 1 s on a multi-hundred session project](https://github.com/daaain/claude-code-log/pull/318) | claude-code-log | Done |
| [Documents FTS5 search over its SQLite cache; LIKE over compressed text finds nothing](https://github.com/daaain/claude-code-log/pull/426) | claude-code-log | No |
| [Fixed a cache deleted under a running watcher so it rebuilds cleanly](https://github.com/daaain/claude-code-log/pull/445) | claude-code-log | Done |
| [Rewrote duplicate-ID detection; setContent on a long doc fell from over 4 s to under 200 ms](https://github.com/ueberdosis/tiptap/pull/7407) | Tiptap | No |
| [Merges only direct child spans, stopping exponential work on nested styles](https://github.com/ueberdosis/tiptap/pull/7008) | Tiptap | Later |
| [Lazy-loads nested blocks because 20k-block pages froze the app](https://github.com/logseq/logseq/pull/3819) | Logseq | Later |
| [Removed parsing on save and batched work for pages over 5k notes](https://github.com/logseq/logseq/pull/3855) | Logseq | Already |
| [Re-index 20-25% faster by removing one repeatedly called function](https://github.com/logseq/logseq/pull/8563) | Logseq | Later |
| [Traded some block-search accuracy to cut cold start from over 60 s to 8.4 s](https://github.com/logseq/logseq/pull/10924) | Logseq | Done |
| [Limits tag suggestions to 20 because hundreds made Chrome slow](https://github.com/hypothesis/client/pull/1611) | Hypothesis | Already |
| [Stopped updating selection once per removed annotation row](https://github.com/zotero/zotero/pull/5259) | Zotero | Later |
| [Docs: bytecode compile moves parsing to build time; tsc starts 2x faster](https://bun.com/docs/compiler/executables) | Bun | Done |
| [Profile-guided bytecode order file; one large CLI cold start fell 1.0 s to 0.53 s (needs a newer Bun)](https://github.com/oven-sh/bun/pull/43811) | Bun | No |
| [Docs: the minifier can shrink bundles 80% or more and may run faster](https://bun.com/docs/bundler/minifier) | Bun | Already |
| [Docs: WAL helps readers, and query() caches prepared statements](https://bun.com/docs/runtime/sqlite) | Bun | No |
| [Docs: query_only blocks writes but is not a true read-only mode](https://www.sqlite.org/pragma.html) | SQLite | Already |
| [Docs: memory-mapped I/O can speed reads of large databases](https://www.sqlite.org/mmap.html) | SQLite | No |
| [content-visibility lets the browser skip rendering off-screen content](https://developer.mozilla.org/en-US/docs/Web/CSS/content-visibility) | MDN | Done |
| [requestIdleCallback queues low-priority work into idle periods](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestIdleCallback) | MDN | Later |
| [Break long tasks and yield to the main thread so input stays responsive](https://web.dev/articles/optimize-long-tasks) | web.dev | Later |
| [Virtualizer measures rows after insert and re-renders only until sizes settle](https://tanstack.com/virtual/latest/docs/api/virtualizer) | TanStack Virtual | No |
| [Renders only the visible viewport plus a margin for large documents](https://codemirror.net/docs/guide/) | CodeMirror | No |

## Accessibility

| What they did | Who | In Margin |
|---|---|---|
| [Arrow keys move and open/close tree nodes, following the WAI tree pattern](https://github.com/laurent22/joplin/pull/11892) | Joplin | Done |
| [Tabs: Left/Right move between tabs and wrap; one tab stop](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/) | W3C APG | Done |
| [Toolbars: one tab stop, arrows move inside, last control remembered](https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/) | W3C APG | Done |
| [Roving tabindex: one item tabindex 0, the rest -1](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/) | W3C APG | Done |
| [Menus: arrows move, Escape closes and returns focus to the opener](https://www.w3.org/WAI/ARIA/apg/patterns/menubar/) | W3C APG | Done |
| [Listbox: arrows, Home/End and type-ahead for long lists](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/) | W3C APG | Done |
| [Toggle buttons use aria-pressed and keep the same label](https://www.w3.org/WAI/ARIA/apg/patterns/button/) | W3C APG | Already |
| [Added keyboard shortcuts for the Annotate and Highlight selection toolbar](https://github.com/hypothesis/client/pull/1901) | Hypothesis | Done |
| [Sidebar toggle uses aria-controls instead of a misleading pressed state](https://github.com/hypothesis/client/pull/6165) | Hypothesis | Later |
| [Tab and Ctrl/Cmd+arrows navigate between shapes, panning to the selection](https://github.com/tldraw/tldraw/pull/5761) | tldraw | Done |
| [Reads live text for each shape visited; media can carry alt text](https://github.com/tldraw/tldraw/pull/5773) | tldraw | Done |
| [Fixed announcements that read a raw translation key and '0 of N'](https://github.com/tldraw/tldraw/pull/10505) | tldraw | Later |
| [Focus ring shown for keyboard navigation, not mouse use](https://github.com/tldraw/tldraw/pull/5401) | tldraw | Already |
| [Announces when the sidebar or note list is hidden or shown](https://github.com/laurent22/joplin/pull/11776) | Joplin | Done |
| [Replaced a vague 'toggle view/edit' label with state-specific names and announcements](https://github.com/laurent22/joplin/pull/15167) | Joplin | Done |
| [Fixed dialogs that could not reopen after Escape, and Enter dismissing early](https://github.com/laurent22/joplin/pull/13536) | Joplin | Done |
| [Raised faded link text contrast from 3.81:1 to 4.53:1](https://github.com/laurent22/joplin/pull/11635) | Joplin | Done |
| [Named the Settings dialog so screen readers no longer see it unnamed](https://github.com/logseq/logseq/pull/14457) | Logseq | Done |
| [Made painted PDF annotation controls reachable by Tab and screen reader](https://github.com/logseq/logseq/pull/14864) | Logseq | Later |
| [Announces an onboarding card without moving focus](https://github.com/microsoft/vscode/pull/329037) | VS Code | Already |
| [Strips Markdown before announcing a message to screen readers](https://github.com/microsoft/vscode/pull/315367) | VS Code | Done |
| [Added tree/treegrid roles and read item type and tags with titles](https://github.com/zotero/zotero/pull/2263) | Zotero | Done |
| [Lets users leave the editor with Esc and Tab into menus](https://github.com/TypeCellOS/BlockNote/pull/718) | BlockNote | Already |
| [Added ARIA roles to a virtualised list and reduced screen reader noise](https://github.com/Automattic/simplenote-electron/pull/2726) | Simplenote | Later |
| [Targets need 24x24 CSS px or enough spacing](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | WCAG 2.5.8 | Done |
| [Anything done by dragging needs a single-pointer non-drag way](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html) | WCAG 2.5.7 | Done |
| [Status messages must be exposed without taking focus](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html) | WCAG 4.1.3 | Already |
| [Controls and state indicators need 3:1 contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) | WCAG 1.4.11 | Done |
| [Colour must not be the only way information is conveyed](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) | WCAG 1.4.1 | Done |
| [Content should reflow at 320 px width (400% zoom)](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) | WCAG 1.4.10 | Done |
| [Forced-colors mode (Windows High Contrast) replaces page colours; adapt with system colours](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors) | MDN | Done |
| [prefers-reduced-motion lets pages drop non-essential motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion) | MDN | Already |
| [Speech synthesis API reads text aloud with installed voices](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis) | MDN | Later |
| [Plugin bolds word beginnings as an optional reading aid (benefit not proven there)](https://github.com/OMEG-Lu/obsidian-bionic-reading) | obsidian-bionic-reading | No |
| [Cognitive guidance: keep it simple, five or fewer main choices, limit interruptions](https://www.w3.org/TR/coga-usable/) | W3C COGA | Already |

## Running the project

| What they did | Who | In Margin |
|---|---|---|
| [A CONTRIBUTING file is linked automatically when people open issues and PRs](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/setting-guidelines-for-repository-contributors) | GitHub Docs | Already |
| [YAML issue forms with required fields](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/syntax-for-issue-forms) | GitHub Docs | Done |
| [Template chooser can disable blank issues and add contact links](https://docs.github.com/en/communities/using-templates-to-encourage-useful-issues-and-pull-requests/configuring-issue-templates-for-your-repository) | GitHub Docs | Done |
| [SECURITY.md states supported versions and how to report](https://docs.github.com/en/code-security/getting-started/adding-a-security-policy-to-your-repository) | GitHub Docs | Done |
| [Private vulnerability reporting gives researchers a non-public channel](https://docs.github.com/en/code-security/security-advisories/working-with-repository-security-advisories/configuring-private-vulnerability-reporting-for-a-repository) | GitHub Docs | Later |
| [Code of conduct can be added from a template](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/adding-a-code-of-conduct-to-your-project) | GitHub Docs | Done |
| [Covenant 2.1 defines behaviour and an enforcement ladder](https://contributor-covenant.org/version/2/1/code_of_conduct/) | Contributor Covenant | Done |
| ['good first issue' label surfaces newcomer tasks](https://docs.github.com/en/communities/setting-up-your-project-for-healthy-contributions/encouraging-helpful-contributions-to-your-project-with-labels) | GitHub Docs | Later |
| [.github/release.yml groups auto-generated release notes by label](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes) | GitHub Docs | Done |
| [Artifact attestations record where and how a binary was built](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) | GitHub Docs | Done |
| [Immutable releases lock assets and tags after publishing](https://docs.github.com/en/code-security/concepts/supply-chain-security/immutable-releases) | GitHub Docs | Later |
| [Pin third-party actions to full commit SHAs](https://docs.github.com/en/actions/reference/security/secure-use) | GitHub Docs | Done |
| [dependabot.yml opens version update PRs](https://docs.github.com/en/code-security/dependabot/dependabot-version-updates/configuring-dependabot-version-updates) | GitHub Docs | Done |
| [bun audit checks the lockfile against npm advisories](https://bun.com/docs/pm/cli/audit) | Bun | Done |
| [CODEOWNERS requests review from named owners](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners) | GitHub Docs | No |
| [Keep a Changelog: Unreleased section, grouped human-written entries](https://keepachangelog.com/en/1.1.0/) | keepachangelog.com | Done |
| [Release PRs generated from conventional commits](https://github.com/googleapis/release-please) | release-please | No |
| [Publish to winget by PR to winget-pkgs with automated validation](https://learn.microsoft.com/en-us/windows/package-manager/package/repository) | Microsoft | Later |
| [wingetcreate generates and updates manifests](https://github.com/microsoft/winget-create) | microsoft/winget-create | Later |
| [Free signing needs OSI licence, no proprietary parts, released project](https://signpath.org/terms.html) | SignPath Foundation | Later |
| [Requires a 'Code signing policy' section, team roles and MFA](https://signpath.org/terms.html) | SignPath Foundation | Later |
| [SPDX identifiers and a LICENSES folder make licences machine-readable](https://reuse.software/tutorial/) | REUSE | Later |
| [An open source licence is what lets others use and modify the code](https://opensource.guide/starting-a-project/) | opensource.guide | Already |
| [Write processes and scope down so saying no is easy](https://opensource.guide/best-practices/) | opensource.guide | Done |
| [Require MFA for privileged contributors and harden the repo](https://opensource.guide/security-best-practices-for-your-project/) | opensource.guide | Later |
