<img src="icons/icon128.png" width="72" alt="">

# DevTab

A new tab page that puts your bookmarks in a glass dock, next to a clock and your GitHub activity. It runs in Chrome, Brave, Edge and other Chromium browsers.

![DevTab showing a clock, a GitHub heatmap and the bookmarks dock](docs/screenshot.jpg)

## Install

1. Download [devtab.zip](https://github.com/pragunbhatt/devtab/releases/latest/download/devtab.zip) and unzip it somewhere you'll keep it. The browser loads DevTab from that folder.
2. Open `chrome://extensions` (or `brave://extensions`, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the unzipped `devtab` folder.

Open a new tab and DevTab asks for your name and GitHub username. Both are optional.

To update, download the [latest release](https://github.com/pragunbhatt/devtab/releases/latest), replace the files in the folder and click the reload icon on DevTab's card in the extensions page.

## The dock

![Icons in the dock growing as the cursor moves over them](docs/dock.webp)

The dock shows the bookmarks you already have, starting with your bookmarks bar. If they don't all fit, a **+** button opens the full list, sorted by folder and searchable.

![The full bookmark list with a search box](docs/bookmarks.jpg)

| Key | Action |
| --- | --- |
| `1` to `9` | Open that bookmark |
| `Enter` | Open the first search result |
| `Esc` | Close a panel |

New tabs start with the cursor in the address bar, so click the page once before using the number keys.

If you'd rather pick the sites yourself, turn off **show my browser bookmarks in the dock** in settings.

## Backgrounds

DevTab comes with an animated background. You can change it in two ways:

- **Your own video:** save it as `background.mp4` in the DevTab folder.
- **Unsplash photos:** choose **unsplash photos** in settings and add a free [Unsplash access key](https://unsplash.com/oauth/applications). Search terms decide what kind of photos you get.

## Mail buttons

The two mail buttons open the first and second Gmail accounts you're signed in to. To rename them or point them somewhere else, edit the `mail-bar` section in `newtab.html`.

## Privacy

DevTab has no server, account or analytics. Your settings stay in your browser. It does contact these services:

| Service | What it receives | Why |
| --- | --- | --- |
| Google | The domains in your dock and bookmark list | Site icons, saved for 30 days |
| Google Fonts | A request for two fonts | Text |
| [GitHub Contributions API](https://github.com/grubersjoe/github-contributions-api) | Your GitHub username, if you add one | Heatmap |
| Unsplash | Your access key and search terms, if you use photos | Wallpapers |

The browser will say DevTab can "read and change your bookmarks", because there is no read-only version of that permission. DevTab only reads them.

## Development

It's plain HTML, CSS and JavaScript, with no build step. Edit a file and open a new tab to see the change. Changes to `manifest.json` need a reload from the extensions page.

## License

[MIT](LICENSE)
