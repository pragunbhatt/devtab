# DevTab privacy policy

Last updated: 5 December 2026

DevTab is a new tab page. It has no server, no account and no analytics, and it doesn't sell or share anything about you. This page lists everything it stores and every service it talks to.

## What DevTab stores

Everything is kept in your browser's extension storage on your own computer:

- the settings you choose: your name, GitHub username, look, dock links, watched repos and, if you add one, your Unsplash access key
- your scratchpad notes
- your focus timer's state
- copies of things it downloaded, so new tabs open fast: site icons, wallpaper details, your contribution heatmap and repo stats

Removing DevTab deletes all of it.

## Services DevTab contacts

DevTab only contacts these services, and only for the features you use:

| Service | What it sends | When |
| --- | --- | --- |
| Google favicon service | The domain names of sites in your dock and bookmark list | To show site icons |
| GitHub Contributions API (github-contributions-api.jogruber.de) | Your GitHub username | If you add a username, for the heatmap and streak |
| GitHub API (api.github.com) | The names of the repos you watch | If you add repos |
| Unsplash | Your access key and wallpaper search terms | If you choose Unsplash photos |

Each service gets the normal details any web request carries, such as your IP address, and handles them under its own privacy policy.

When you search from the search bar, DevTab passes the text to your browser's own default search engine, exactly as if you'd typed it in the address bar. Shortcuts like `gh` or `npm` open that site's search page directly.

## Bookmarks

DevTab reads your bookmarks to show them in the dock and the bookmark list. It never changes them and never sends them anywhere. Only the domain names go to the favicon service, to fetch icons.

## Setup codes

A setup code contains only your look and your dock links. It never contains your name, GitHub username, repos, notes or Unsplash key. Nothing is shared until you copy the code and post it yourself.

## Changes and questions

Changes to this policy will appear in this file, with a new date. For questions, open an issue at https://github.com/pragunbhatt/devtab/issues.
