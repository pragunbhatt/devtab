# Chrome Web Store and Edge Add-ons listing

Copy for the store dashboards. The Edge Add-ons form asks for the same things.

## Name

DevTab – Developer New Tab

## Summary (132 characters max)

A developer new tab: dev-shortcut search, GitHub streak and repos, a focus timer, and your bookmarks in a glass dock.

## Category

Developer Tools (or Productivity)

## Description

DevTab turns every new tab into a calm dashboard built for developers.

SEARCH LIKE A DEVELOPER
Press / and type. Plain text uses your normal search engine. Start with a shortcut to search straight inside a dev site:
• gh react: GitHub
• mdn flexbox: MDN Web Docs
• npm zod: npm
• so async await: Stack Overflow
• yt, pypi and more
Type localhost:3000 or any address to open it directly.

YOUR GITHUB AT A GLANCE
• Contribution heatmap with your current streak
• This week vs last week
• Watch up to 3 repos: open PRs, issues and the latest CI result

FOCUS MODE
Press F and everything but the clock disappears. A 25 minute pomodoro timer keeps you on track, shared across all your tabs.

YOUR BOOKMARKS IN A GLASS DOCK
Your bookmarks bar becomes a dock that magnifies as you hover. Keys 1 to 9 open them. The + button opens every bookmark, searchable.

MAKE IT YOURS
• Dark and light mode, five accent colours, 12 or 24-hour clock
• Animated background, four built-in gradients or Unsplash photos
• A scratchpad for quick notes
• Share your whole setup as a code, and import other people's

PRIVATE BY DESIGN
No account, no server, no analytics. Everything stays in your browser. Open source under the MIT licence: https://github.com/pragunbhatt/devtab

## Privacy policy URL

https://github.com/pragunbhatt/devtab/blob/main/PRIVACY.md

## Single purpose

DevTab replaces the new tab page with a developer dashboard: a search bar, the user's bookmarks, GitHub activity, a focus timer and notes.

## Permission justifications

- **storage**: saves the user's settings, notes, timer state and cached icons, heatmap and repo stats on their own computer.
- **bookmarks**: reads the user's bookmarks to show them in the dock and the bookmark list. DevTab never changes bookmarks.
- **search**: sends text typed into the search bar to the user's default search engine, via the browser's own search API.
- **api.github.com**: fetches open PR and issue counts and the latest CI run for the public repos the user chooses to watch.
- **github-contributions-api.jogruber.de**: fetches the public contribution calendar for the GitHub username the user enters.
- **api.unsplash.com**: fetches wallpapers when the user chooses Unsplash photos and enters their own key.
- **www.google.com/s2/favicons and gstatic.com faviconV2**: fetches site icons for the dock. The icons are processed on a canvas so they look right on the dark dock, which needs host access.

## Remote code

DevTab uses no remote code. All scripts, styles and fonts ship inside the extension.

## Data usage answers

- Collects: none of the listed data types leave the user's device, apart from the requests above, which the user starts by adding a username, repos or an Unsplash key.
- Sold to third parties: no
- Used for purposes unrelated to the single purpose: no
- Used for creditworthiness or lending: no

## Assets to prepare

- Icon: 128×128 (icons/icon128.png)
- Screenshots: up to 5, at 1280×800. Suggested: dark mode with the command menu open, focus mode, light mode with the ocean gradient, the repo and scratchpad widgets, and the bookmark list.
- Small promo tile: 440×280
- Optional: a 20–30 second YouTube video of the search bar and focus mode
