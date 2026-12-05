<img src="icons/icon128.png" width="72" alt="">

# DevTab

A new tab page for developers: a search bar that knows dev shortcuts, your GitHub streak and repos, a focus timer, and your bookmarks in a glass dock. It runs in Chrome, Brave, Edge and other Chromium browsers.

![DevTab showing a clock, a GitHub heatmap and the bookmarks dock](docs/screenshot.jpg)

## Install

1. Download [devtab.zip](https://github.com/pragunbhatt/devtab/releases/latest/download/devtab.zip) and unzip it somewhere you'll keep it. The browser loads DevTab from that folder.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the unzipped `devtab` folder.

Open a new tab and DevTab asks for your name and GitHub username. Both are optional. A few tips follow, and you can see them again from the bottom of settings.

To update, download the [latest release](https://github.com/pragunbhatt/devtab/releases/latest), replace the files in the folder and click the reload icon on DevTab's card in the extensions page.

## Search bar

Press `/` to jump to it. Plain text searches with your browser's own search engine, and anything that looks like an address (`example.com`, `localhost:3000`) opens directly. Start with a shortcut to search a dev site instead:

| Type | Searches |
| --- | --- |
| `gh react` | GitHub |
| `mdn flexbox` | MDN Web Docs |
| `npm zod` | npm |
| `so async await` | Stack Overflow |
| `yt rust talk` | YouTube |
| `pypi requests` | PyPI |

A shortcut on its own opens that site. Hold `Ctrl` or `⌘` with `Enter` to open in a new tab.

## Focus mode

Press `F`, or click the target button next to the gear. Everything except the clock disappears, and a 25 minute timer appears, followed by a 5 minute break. `Space` starts and pauses it. The timer is shared by every open tab, and the tab title counts down.

## The dock

![Icons in the dock growing as the cursor moves over them](docs/dock.webp)

The dock shows the bookmarks you already have, starting with your bookmarks bar. If they don't all fit, a **+** button opens the full list, sorted by folder and searchable.

![The full bookmark list with a search box](docs/bookmarks.jpg)

| Key | Action |
| --- | --- |
| `/` | Jump to the search bar |
| `F` | Focus mode |
| `Space` | Start or pause the focus timer |
| `1` to `9` | Open that bookmark |
| `Enter` | Open the first search result |
| `Esc` | Close a panel |

New tabs start with the cursor in the address bar, so click the page once before using the number keys.

If you'd rather pick the sites yourself, turn off **show my browser bookmarks in the dock** in settings.

## GitHub streak

Above the heatmap, DevTab shows how many days in a row you've contributed. Hover over it to see your longest streak this year. A quiet day doesn't break the streak until it's over. Below it, you can see the last 7 days next to the 7 before.

## Widgets

Turn these on in settings:

- **Repos:** watch up to 3 public repos, like `facebook/react`. Each shows open PRs, open issues and whether the latest CI run passed. It refreshes every 15 minutes, to stay inside GitHub's limit for apps without a login.
- **Scratchpad:** a notes box that saves as you type and stays on your computer.

## Share your setup

In settings, **copy my setup code** copies your look (mode, accent, background, wallpaper search terms) and dock links as one short code. Post it anywhere. Anyone with DevTab can paste it into **import** and hit save to get the same setup.

The code never includes your name, GitHub username, repos, notes or Unsplash key.

## Look

Settings has a light and a dark mode, five accent colours, and a 12-hour or 24-hour clock (by default it matches your computer).

DevTab comes with an animated background. You can change it in three ways:

- **Built-in gradients:** dusk, ocean, forest and graphite. No setup needed.
- **Your own video:** save it as `background.mp4` in the DevTab folder.
- **Unsplash photos:** choose **unsplash photos** in settings and add a free [Unsplash access key](https://unsplash.com/oauth/applications). Search terms decide what kind of photos you get.

## Mail buttons

The two mail buttons open the first and second Gmail accounts you're signed in to. You can hide them in settings. To rename them or point them somewhere else, edit the `mail-bar` section in `newtab.html`.

## Privacy

DevTab has no server, account or analytics. Your settings and notes stay in your browser. It does contact these services (full policy in [PRIVACY.md](PRIVACY.md)):

| Service | What it receives | Why |
| --- | --- | --- |
| Google | The domains in your dock and bookmark list | Site icons, saved for 30 days |
| GitHub API | The names of repos you watch, if you add any | Repo widget |
| [GitHub Contributions API](https://github.com/grubersjoe/github-contributions-api) | Your GitHub username, if you add one | Heatmap |
| Unsplash | Your access key and search terms, if you use photos | Wallpapers |

Searches go to your browser's own search engine, the same as typing in the address bar. The fonts come bundled with DevTab.

The browser will say DevTab can "read and change your bookmarks", because there is no read-only version of that permission. DevTab only reads them.

## Development

It's plain HTML, CSS and JavaScript, with no build step. Edit a file and open a new tab to see the change. Changes to `manifest.json` need a reload from the extensions page.

## License

[MIT](LICENSE). The bundled fonts, JetBrains Mono and Space Grotesk, are under the SIL Open Font License (see `fonts/`).
