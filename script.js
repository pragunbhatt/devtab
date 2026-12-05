const STORAGE_KEY = "devtabSettings";
const PHOTO_CACHE_KEY = "devtabPhotoCache";
const PHOTO_POOL_SIZE = 10;
const PHOTO_POOL_TTL_MS = 60 * 60 * 1000; // refresh the pool at most once an hour
const GITHUB_CACHE_KEY = "devtabGithubCache";
const GITHUB_TTL_MS = 30 * 60 * 1000;

const VERSION = chrome.runtime?.getManifest?.().version || "dev";

// Shown once under the settings button after an update. Newest first.
const WHATS_NEW = {
  "1.1.0": [
    "a search bar that knows dev shortcuts: gh, mdn, npm, so, yt, pypi. press / to jump to it",
    "focus mode with a pomodoro timer. press F",
    "light mode, five accent colours and four built-in gradients",
    "pick a 12-hour or 24-hour clock",
    "watch up to 3 repos: open PRs, issues and the latest CI run",
    "a scratchpad, your GitHub streak and this week vs last week",
    "share your setup as a code, and import other people's"
  ]
};

const defaultSettings = {
  name: "",
  github: "",
  unsplashKey: "",
  query: "minimal, dark, texture",
  background: "animation",
  mode: "dark",
  accent: "amber",
  clock: "auto",
  showMail: true,
  showNotes: false,
  repos: [],
  syncBookmarks: true,
  links: [
    { name: "GitHub", url: "https://github.com" },
    { name: "Gmail", url: "https://mail.google.com" },
    { name: "Docs", url: "https://developer.mozilla.org" }
  ]
};

let settings = { ...defaultSettings };

// ---------------------------------------------------------------
// storage helpers
// ---------------------------------------------------------------
function loadSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORAGE_KEY], (res) => {
      resolve({ ...defaultSettings, ...(res[STORAGE_KEY] || {}) });
    });
  });
}

function saveSettings(next) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: next }, resolve);
  });
}

function getPhotoCache() {
  return new Promise((resolve) => {
    chrome.storage.local.get([PHOTO_CACHE_KEY], (res) => {
      resolve(res[PHOTO_CACHE_KEY] || null);
    });
  });
}

function setPhotoCache(cache) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [PHOTO_CACHE_KEY]: cache }, resolve);
  });
}

// ---------------------------------------------------------------
// clock + greeting + date
// ---------------------------------------------------------------
function timeGreeting() {
  const h = new Date().getHours();
  if (h < 5) return "still up";
  if (h < 12) return "good morning";
  if (h < 17) return "good afternoon";
  if (h < 21) return "good evening";
  return "good night";
}

let greetingTimer = null;

function greetingText() {
  const name = settings.name ? `, ${settings.name.toLowerCase()}` : "";
  return `> ${timeGreeting()}${name}`;
}

function startGreetingLoop() {
  clearTimeout(greetingTimer);

  const el = document.getElementById("greeting");
  el.innerHTML = '<span class="type-text"></span><span class="cursor">_</span>';
  const textSpan = el.querySelector(".type-text");

  const TYPE_SPEED = 55;      // ms per character while typing
  const DELETE_SPEED = 28;    // ms per character while deleting
  const HOLD_TYPED = 2600;    // pause once fully typed
  const HOLD_EMPTY = 500;     // small delay before retyping

  let i = 0;
  let deleting = false;

  function tick() {
    const full = greetingText(); // re-read each cycle so it stays current (name/time of day)

    if (!deleting) {
      i++;
      textSpan.textContent = full.slice(0, i);
      if (i >= full.length) {
        deleting = true;
        greetingTimer = setTimeout(tick, HOLD_TYPED);
        return;
      }
      greetingTimer = setTimeout(tick, TYPE_SPEED);
    } else {
      i--;
      textSpan.textContent = full.slice(0, i);
      if (i <= 0) {
        deleting = false;
        greetingTimer = setTimeout(tick, HOLD_EMPTY);
        return;
      }
      greetingTimer = setTimeout(tick, DELETE_SPEED);
    }
  }

  tick();
}

// "auto" follows the computer's own setting
function clockFormat(choice = settings.clock) {
  if (choice === "12") return { hour: "numeric", minute: "2-digit", hour12: true };
  if (choice === "24") return { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
  return { hour: "2-digit", minute: "2-digit" };
}

function renderClock() {
  const now = new Date();
  const clockEl = document.getElementById("clock");
  clockEl.textContent = now.toLocaleTimeString([], clockFormat());

  const dateEl = document.getElementById("date-line");
  dateEl.textContent = now.toLocaleDateString([], {
    weekday: "long", month: "short", day: "numeric"
  });
}

// ---------------------------------------------------------------
// theme: dark/light and accent colour
// ---------------------------------------------------------------
// Light mode gets a deeper shade of each accent so text on a pale page stays readable.
const ACCENTS = {
  amber:  { dark: ["#e8a23d", "#b97f2e"], light: ["#9a5b06", "#7d4a05"] },
  mint:   { dark: ["#5fd3a5", "#3fa47c"], light: ["#1d7a55", "#165f42"] },
  sky:    { dark: ["#6cb6ff", "#4a8acb"], light: ["#1f63b0", "#184f8c"] },
  rose:   { dark: ["#ff7a90", "#cc5c6e"], light: ["#b4304a", "#92263c"] },
  violet: { dark: ["#b392f0", "#8b6fc4"], light: ["#6a43b8", "#563696"] }
};

function applyTheme(mode = settings.mode, accent = settings.accent) {
  const root = document.documentElement;
  const light = mode === "light";
  const [main, dim] = (ACCENTS[accent] || ACCENTS.amber)[light ? "light" : "dark"];
  root.dataset.mode = light ? "light" : "dark";
  root.style.setProperty("--amber", main);
  root.style.setProperty("--amber-dim", dim);
}

// ---------------------------------------------------------------
// background: built-in gradients
// ---------------------------------------------------------------
const GRADIENTS = {
  "gradient-dusk": "radial-gradient(ellipse at 20% 10%, #87509e 0%, transparent 55%), radial-gradient(ellipse at 85% 90%, #d07a55 0%, transparent 50%), linear-gradient(160deg, #1f1830, #120d17)",
  "gradient-ocean": "radial-gradient(ellipse at 80% 15%, #2a8fad 0%, transparent 55%), radial-gradient(ellipse at 10% 95%, #2f5cc0 0%, transparent 55%), linear-gradient(170deg, #0b1d2b, #070f18)",
  "gradient-forest": "radial-gradient(ellipse at 25% 85%, #43935a 0%, transparent 55%), radial-gradient(ellipse at 90% 10%, #94a53e 0%, transparent 45%), linear-gradient(170deg, #11201a, #090f0c)",
  "gradient-graphite": "radial-gradient(ellipse at 50% 0%, #565b60 0%, transparent 60%), linear-gradient(180deg, #1a1c1e, #0c0d0e)"
};
const LIGHT_GRADIENTS = {
  "gradient-dusk": "radial-gradient(ellipse at 20% 10%, #dcb0ea 0%, transparent 55%), radial-gradient(ellipse at 85% 90%, #f2b48a 0%, transparent 50%), linear-gradient(160deg, #f6eef4, #efe7e2)",
  "gradient-ocean": "radial-gradient(ellipse at 80% 15%, #9fd6e3 0%, transparent 55%), radial-gradient(ellipse at 10% 95%, #a9bff0 0%, transparent 55%), linear-gradient(170deg, #eef4f7, #e6edf3)",
  "gradient-forest": "radial-gradient(ellipse at 25% 85%, #b5dcab 0%, transparent 55%), radial-gradient(ellipse at 90% 10%, #dbe3a6 0%, transparent 45%), linear-gradient(170deg, #f1f4ec, #e8ece4)",
  "gradient-graphite": "radial-gradient(ellipse at 50% 0%, #ffffff 0%, transparent 60%), linear-gradient(180deg, #ecedee, #dfe0e2)"
};
const BACKGROUNDS = ["animation", "photos", ...Object.keys(GRADIENTS)];

function showGradient(name) {
  const layer = document.getElementById("bg-layer");
  const set = settings.mode === "light" ? LIGHT_GRADIENTS : GRADIENTS;
  layer.style.backgroundImage = set[name] || set["gradient-graphite"];
  layer.classList.add("loaded");
  document.getElementById("photo-credit").hidden = true;
}

// ---------------------------------------------------------------
// background: unsplash
// ---------------------------------------------------------------
async function fetchPhotoPool() {
  const terms = settings.query.split(",").map((s) => s.trim()).filter(Boolean).join(",");
  const url = `https://api.unsplash.com/photos/random?count=${PHOTO_POOL_SIZE}&orientation=landscape&query=${encodeURIComponent(terms || "minimal")}`;
  const res = await fetch(url, {
    headers: { Authorization: `Client-ID ${settings.unsplashKey}` }
  });
  if (!res.ok) throw new Error(`Unsplash error ${res.status}`);
  const data = await res.json();
  return data.map((p) => ({
    url: p.urls.full,
    thumb: p.urls.regular,
    downloadLocation: p.links.download_location,
    photographer: p.user.name,
    photographerUrl: p.user.links.html,
    unsplashUrl: p.links.html
  }));
}

async function refreshPhotoPool() {
  const query = settings.query;
  const photos = await fetchPhotoPool();
  const cache = { photos, query, fetchedAt: Date.now(), lastIndex: -1 };
  await setPhotoCache(cache);
  return cache;
}

function showBackground(options) {
  const video = document.getElementById("bg-video");
  document.documentElement.dataset.bg = settings.background === "animation" ? "video" : "image";
  if (GRADIENTS[settings.background]) {
    video.pause();
    video.hidden = true;
    showGradient(settings.background);
    return;
  }
  if (settings.background === "photos") {
    video.pause();
    video.hidden = true;
    pickBackground(options);
    return;
  }

  document.getElementById("photo-credit").hidden = true;
  video.hidden = false;

  // your own background.mp4 wins over the one that comes with DevTab
  const sources = ["background.mp4", "assets/contours.mp4"];
  const playNext = () => {
    const src = sources.shift();
    if (!src) {
      video.hidden = true;
      pickBackground(options);
      return;
    }
    video.src = src;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) video.play().catch(() => {});
  };
  video.onerror = playNext;
  playNext();
}

function showPlainBackground() {
  const layer = document.getElementById("bg-layer");
  layer.style.backgroundImage = "radial-gradient(circle at 30% 20%, #1c1f1a, #0b0e0c 70%)";
  layer.classList.add("loaded");
  document.getElementById("photo-credit").hidden = true;
}

// Shows a saved photo straight away and refreshes an old pool in the background
// for the next tab. waitForFresh is for settings changes, where the new photos
// should appear now.
async function pickBackground({ waitForFresh = false } = {}) {
  if (!settings.unsplashKey) {
    showPlainBackground();
    return;
  }

  let cache = await getPhotoCache();
  const hasPhotos = Boolean(cache?.photos?.length);
  let stale = !hasPhotos
    || cache.query !== settings.query
    || (Date.now() - cache.fetchedAt) > PHOTO_POOL_TTL_MS;

  if (waitForFresh || !hasPhotos) {
    try {
      cache = await refreshPhotoPool();
      stale = false;
    } catch (err) {
      console.error("DevTab: wallpaper refresh failed", err);
      if (!hasPhotos) {
        showPlainBackground();
        return;
      }
    }
  }

  let idx = Math.floor(Math.random() * cache.photos.length);
  if (cache.photos.length > 1 && idx === cache.lastIndex) {
    idx = (idx + 1) % cache.photos.length;
  }
  const photo = cache.photos[idx];
  applyBackground(photo);

  // Unsplash asks for a download_location ping when a photo is used. Once per
  // photo is enough; pinging on every tab burns through the hourly limit.
  const needsPing = !photo.pinged;
  photo.pinged = true;
  cache.lastIndex = idx;
  await setPhotoCache(cache);

  if (needsPing) {
    fetch(photo.downloadLocation, {
      headers: { Authorization: `Client-ID ${settings.unsplashKey}` }
    }).catch(() => {});
  }

  if (stale && !waitForFresh) {
    refreshPhotoPool().catch((err) => console.error("DevTab: wallpaper refresh failed", err));
  }
}

// Ask Unsplash for a screen-sized copy instead of the multi-megabyte original.
function screenSizedUrl(fullUrl) {
  const url = new URL(fullUrl);
  url.searchParams.delete("fm");
  url.searchParams.set("auto", "format");
  url.searchParams.set("fit", "max");
  url.searchParams.set("q", "75");
  url.searchParams.set("w", Math.ceil(screen.width * devicePixelRatio));
  return url.href;
}

function applyBackground(photo) {
  const layer = document.getElementById("bg-layer");
  const src = screenSizedUrl(photo.url);
  const img = new Image();
  img.onload = () => {
    layer.style.backgroundImage = `url("${src}")`;
    layer.classList.add("loaded");
  };
  img.onerror = showPlainBackground;
  img.src = src;

  const credit = document.getElementById("photo-credit");
  credit.textContent = `photo by ${photo.photographer} on unsplash`;
  credit.href = `${photo.photographerUrl}?utm_source=devtab_extension&utm_medium=referral`;
  credit.hidden = false;
}

// ---------------------------------------------------------------
// github contribution heatmap
// ---------------------------------------------------------------
function getGithubCache() {
  return new Promise((resolve) => {
    chrome.storage.local.get([GITHUB_CACHE_KEY], (res) => {
      resolve(res[GITHUB_CACHE_KEY] || null);
    });
  });
}

function drawGithub(user, days) {
  const grid = document.getElementById("gh-grid");
  grid.innerHTML = "";
  days.forEach((d) => {
    const cell = document.createElement("div");
    cell.className = "gh-cell";
    cell.dataset.level = d.level;
    cell.title = `${d.count} contributions on ${d.date}`;
    grid.appendChild(cell);
  });

  document.getElementById("gh-username-label").textContent = `@${user}`;
  const total = days.reduce((sum, d) => sum + d.count, 0);
  document.getElementById("gh-total").textContent = `${total} in the last year`;

  const { current, longest } = contributionStreaks(days);
  const streakEl = document.getElementById("gh-streak");
  streakEl.textContent = current ? `${current}-day streak` : "no streak yet";
  streakEl.title = `longest streak this year: ${longest} day${longest === 1 ? "" : "s"}`;

  const { thisWeek, lastWeek } = weeklyTotals(days);
  const week = document.getElementById("gh-week");
  week.replaceChildren(`last 7 days: ${thisWeek} · the 7 before: ${lastWeek}`);
  if (thisWeek !== lastWeek) {
    const change = document.createElement("span");
    const up = thisWeek > lastWeek;
    change.className = up ? "up" : "down";
    change.textContent = lastWeek ? ` ${up ? "↑" : "↓"} ${Math.round(Math.abs(thisWeek - lastWeek) / lastWeek * 100)}%` : " ↑";
    week.appendChild(change);
  }

  document.getElementById("gh-card").hidden = false;
  requestAnimationFrame(() => {
    const wrap = document.getElementById("gh-grid-wrap");
    wrap.scrollLeft = wrap.scrollWidth;
  });
}

function localDateString(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Current streak counts back from today; a quiet today doesn't break it yet,
// since there's still time to commit.
function contributionStreaks(days) {
  const today = localDateString(new Date());
  const past = days.filter((d) => d.date <= today).sort((a, b) => a.date.localeCompare(b.date));

  let longest = 0, run = 0;
  past.forEach((d) => {
    run = d.count > 0 ? run + 1 : 0;
    longest = Math.max(longest, run);
  });

  let current = 0;
  let i = past.length - 1;
  if (i >= 0 && past[i].date === today && past[i].count === 0) i--;
  for (; i >= 0 && past[i].count > 0; i--) current++;

  return { current, longest };
}

// Rolling weeks ending today, so the numbers don't reset every Monday.
function weeklyTotals(days) {
  const dayStart = (offset) => localDateString(new Date(Date.now() - offset * 864e5));
  const today = dayStart(0), weekAgo = dayStart(7), twoWeeksAgo = dayStart(14);
  let thisWeek = 0, lastWeek = 0;
  days.forEach((d) => {
    if (d.date > weekAgo && d.date <= today) thisWeek += d.count;
    else if (d.date > twoWeeksAgo && d.date <= weekAgo) lastWeek += d.count;
  });
  return { thisWeek, lastWeek };
}

// Draws the saved heatmap first, then updates it if the copy is old.
async function renderGithub() {
  const card = document.getElementById("gh-card");
  const user = settings.github;
  if (!user) { card.hidden = true; return; }

  const cache = await getGithubCache();
  const saved = cache?.user === user ? cache : null;
  if (saved) {
    drawGithub(user, saved.days);
    if (Date.now() - saved.fetchedAt < GITHUB_TTL_MS) return;
  } else {
    card.hidden = true;
  }

  try {
    const res = await fetch(`https://github-contributions-api.jogruber.de/v4/${encodeURIComponent(user)}?y=last`);
    if (!res.ok) throw new Error(`GitHub API error ${res.status}`);
    const data = await res.json();
    const days = data.contributions || [];
    if (settings.github !== user) return; // username changed while loading

    drawGithub(user, days);
    chrome.storage.local.set({ [GITHUB_CACHE_KEY]: { user, days, fetchedAt: Date.now() } });
  } catch (err) {
    console.error("DevTab: github fetch failed", err);
  }
}

// ---------------------------------------------------------------
// quick access dock
// ---------------------------------------------------------------
function faviconFor(url) {
  try {
    const domain = new URL(url).hostname;
    return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
  } catch {
    return "";
  }
}

const ICON_CACHE_KEY = "devtabDarkIcons";
const ICON_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const iconJobs = new Map(); // favicon url -> promise of its dark version
const savedIcons = chrome.storage.local.get(ICON_CACHE_KEY).then((res) => res[ICON_CACHE_KEY] || {});
let iconSaveTimer = null;

function createLinkIcon(link) {
  const img = document.createElement("img");
  img.alt = "";
  const src = faviconFor(link.url);
  if (!iconJobs.has(src)) iconJobs.set(src, loadDarkIcon(src));
  iconJobs.get(src).then(
    (dark) => { img.src = dark; },
    () => { img.src = src; } // can't be read, so show it as it is
  );
  return img;
}

async function loadDarkIcon(src) {
  const saved = await savedIcons;
  if (saved[src] && Date.now() - saved[src].savedAt < ICON_TTL_MS) return saved[src].dark;

  const res = await fetch(src);
  if (!res.ok) throw new Error(`icon error ${res.status}`);
  const dark = darkenIcon(await createImageBitmap(await res.blob()));

  saved[src] = { dark, savedAt: Date.now() };
  clearTimeout(iconSaveTimer);
  iconSaveTimer = setTimeout(() => chrome.storage.local.set({ [ICON_CACHE_KEY]: saved }), 300);
  return dark;
}

// Cuts away a white box behind the logo, then turns black logos white.
// Colours are left alone, and so are icons that already fill their own tile.
function darkenIcon(bitmap) {
  const { width: w, height: h } = bitmap;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(bitmap, 0, 0);
  const image = ctx.getImageData(0, 0, w, h);
  const px = image.data;

  const lowest = (i) => Math.min(px[i], px[i + 1], px[i + 2]);
  const colour = (i) => Math.max(px[i], px[i + 1], px[i + 2]) - lowest(i);
  const isWhite = (i) => px[i + 3] > 200 && lowest(i) > 225;

  const edge = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) edge.push(y * w, y * w + w - 1);

  if (edge.filter((p) => isWhite(p * 4)).length > edge.length / 2) {
    const seen = new Uint8Array(w * h);
    const queue = [...edge];
    while (queue.length) {
      const p = queue.pop();
      if (seen[p]) continue;
      seen[p] = 1;
      const i = p * 4;
      if (!isWhite(i)) {
        // soft edge of the logo: take the white out of it
        const white = lowest(i);
        const alpha = 255 - white;
        for (let c = 0; c < 3; c++) px[i + c] = alpha ? ((px[i + c] - white) * 255) / alpha : 0;
        px[i + 3] = (px[i + 3] * alpha) / 255;
        continue;
      }
      px[i + 3] = 0;
      const x = p % w;
      if (x > 0) queue.push(p - 1);
      if (x < w - 1) queue.push(p + 1);
      if (p >= w) queue.push(p - w);
      if (p < w * (h - 1)) queue.push(p + w);
    }
  }

  let filled = 0, black = 0, coloured = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 128) continue;
    filled++;
    if (colour(i) > 60) coloured++;
    else if (px[i + 1] < 90) black++;
  }

  const fillsTile = filled > w * h * 0.85;
  if (!fillsTile && black > filled * 0.3) {
    const onlyBlack = coloured < filled * 0.05;
    for (let i = 0; i < px.length; i += 4) {
      if (colour(i) > 60 || (!onlyBlack && px[i + 1] > 128)) continue;
      for (let c = 0; c < 3; c++) px[i + c] = 255 - px[i + c];
    }
  }

  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

function createLink(link, className) {
  const a = document.createElement("a");
  a.className = className;
  a.href = link.url;
  a.title = link.name;
  // pages can't link to brave:// or file:// addresses directly, but the tabs API can
  if (!/^https?:/i.test(link.url)) {
    a.addEventListener("click", (e) => {
      e.preventDefault();
      chrome.tabs.update({ url: link.url });
    });
  }
  return a;
}

// ---------------------------------------------------------------
// bookmarks bar sync
// ---------------------------------------------------------------
function findBookmarksBarFolder(rootChildren) {
  if (!rootChildren) return null;
  // Chrome usually names the top bar folder "Bookmarks bar" (id "1"),
  // but match by name first in case a browser/locale differs, then fall
  // back to the first top-level folder.
  const byName = rootChildren.find(
    (n) => n.title && /bookmark.*bar/i.test(n.title)
  );
  if (byName) return byName;
  return rootChildren.find((n) => Array.isArray(n.children)) || null;
}

// Bookmarklets (javascript: links) can't run from an extension page.
function bookmarkLinks(folder) {
  return (folder?.children || [])
    .filter((n) => n.url && !/^javascript:/i.test(n.url))
    .map((n) => ({ name: n.title || n.url, url: n.url }));
}

// Every folder that has links in it, bookmarks bar first:
// [{ title: "Bookmarks / College", links: [...] }, ...]
function collectFolders(folder, path = []) {
  const here = [...path, folder.title || "untitled"];
  const links = bookmarkLinks(folder);
  const nested = (folder.children || [])
    .filter((n) => n.children)
    .flatMap((n) => collectFolders(n, here));
  return links.length ? [{ title: here.join(" / "), links }, ...nested] : nested;
}

async function getBookmarkFolders() {
  if (!chrome.bookmarks) return [];
  const [root] = await chrome.bookmarks.getTree();
  const bar = findBookmarksBarFolder(root.children);
  const ordered = [bar, ...(root.children || []).filter((n) => n !== bar)].filter(Boolean);
  return ordered.flatMap((n) => collectFolders(n));
}

function createDockItem(link, index) {
  const a = createLink(link, "dock-item");
  a.removeAttribute("title"); // the dock shows its own name tag
  a.setAttribute("aria-label", link.name);
  if (index < 9) a.dataset.key = index + 1;
  a.appendChild(createLinkIcon(link));
  return a;
}

function createPlusButton(label, onClick) {
  const btn = document.createElement("button");
  btn.className = "dock-item dock-add";
  btn.setAttribute("aria-label", label);
  btn.textContent = "+";
  btn.addEventListener("click", onClick);
  return btn;
}

async function renderDock() {
  const row = document.getElementById("dock-items");
  const folders = settings.syncBookmarks ? await getBookmarkFolders() : [];
  resetDockHover();

  if (folders.length) {
    // add bookmarks until the dock is full, then make room for the + button
    const links = folders.flatMap((f) => f.links);
    const isFull = () => {
      const last = row.lastElementChild;
      return last && last.offsetLeft + last.offsetWidth > row.clientWidth;
    };
    row.replaceChildren();
    for (let i = 0; i < links.length && !isFull(); i++) {
      row.appendChild(createDockItem(links[i], i));
    }
    if (isFull()) {
      const plus = createPlusButton("All bookmarks", () => openBookmarks(folders));
      row.appendChild(plus);
      while (isFull() && plus.previousElementSibling) plus.previousElementSibling.remove();
    }
  } else {
    row.replaceChildren(...settings.links.map(createDockItem));
    if (!settings.syncBookmarks) row.appendChild(createPlusButton("Add a site", openModal));
  }

  drawGlassMap();
}

// ---------------------------------------------------------------
// dock glass + magnification
// ---------------------------------------------------------------
const DOCK_ZOOM = 1.2;   // size of the icon right under the cursor
const DOCK_REACH = 150;  // px either side of the cursor that still grows

const dockHover = { x: 0, cursor: 0, over: false, item: null, amount: 0, frame: 0, last: 0 };

// Red bends the backdrop sideways, blue up and down, mid grey leaves it alone.
// Only the rim is coloured, so the middle of the dock stays clear.
function drawGlassMap() {
  const glass = document.getElementById("dock-glass");
  const w = glass.offsetWidth;
  const h = glass.offsetHeight;
  const rim = 9;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <linearGradient id="x"><stop stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient>
    <linearGradient id="y" x2="0" y2="1"><stop stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient>
    <filter id="soft"><feGaussianBlur stdDeviation="6"/></filter>
    <rect width="${w}" height="${h}" fill="url(#x)"/>
    <rect width="${w}" height="${h}" fill="url(#y)" style="mix-blend-mode:screen"/>
    <rect x="${rim}" y="${rim}" width="${Math.max(0, w - rim * 2)}" height="${Math.max(0, h - rim * 2)}" rx="16" fill="#808080" filter="url(#soft)"/>
  </svg>`;
  const map = document.getElementById("glass-map");
  map.setAttribute("href", `data:image/svg+xml,${encodeURIComponent(svg)}`);
  map.setAttribute("width", w);
  map.setAttribute("height", h);
}

function resetDockHover() {
  cancelAnimationFrame(dockHover.frame);
  Object.assign(dockHover, { over: false, item: null, amount: 0, frame: 0 });
  document.getElementById("dock-glass").style.transform = "";
  placeDockTip();
}

// Grows icons near the cursor and pushes the others aside, keeping whatever is
// under the cursor in place so nothing slips away as you reach for it.
function magnifyDock() {
  const items = [...document.getElementById("dock-items").children];
  const sizes = items.map((el) => {
    const left = el.offsetLeft;
    const width = el.offsetWidth;
    const distance = Math.min(1, Math.abs(dockHover.x - left - width / 2) / DOCK_REACH);
    const scale = 1 + (DOCK_ZOOM - 1) * dockHover.amount * Math.cos(distance * Math.PI / 2) ** 2;
    return { el, left, width, scale };
  });

  let grown = 0;      // extra width added so far
  let underCursor = 0; // extra width to the left of the cursor
  sizes.forEach((item) => {
    item.offset = grown;
    const extra = item.width * (item.scale - 1);
    underCursor += extra * Math.min(1, Math.max(0, (dockHover.x - item.left) / item.width));
    grown += extra;
  });

  sizes.forEach(({ el, offset, scale }) => {
    el.style.transform = dockHover.amount ? `translateX(${offset - underCursor}px) scale(${scale})` : "";
  });
  const glass = document.getElementById("dock-glass");
  const stretch = 1 + grown / glass.offsetWidth;
  glass.style.transform = `translateX(${-underCursor}px) scaleX(${stretch})`;
}

let tippedItem = null;

function placeDockTip() {
  const tip = document.getElementById("dock-tip");
  const item = dockHover.item;

  if (item !== tippedItem) {
    tippedItem = item;
    tip.hidden = !item;
    tip.textContent = item ? item.getAttribute("aria-label") : "";
    if (item?.dataset.key) {
      const key = document.createElement("kbd");
      key.textContent = item.dataset.key;
      tip.appendChild(key);
    }
  }
  if (!item) return;

  const box = item.getBoundingClientRect();
  const width = tip.offsetWidth;
  const left = Math.min(innerWidth - width - 12, Math.max(12, box.left + (box.width - width) / 2));
  tip.style.transform = `translate(${left}px, ${box.top - tip.offsetHeight - 12}px)`;
}

function animateDock(now) {
  const elapsed = Math.min(50, now - dockHover.last);
  const target = dockHover.over ? 1 : 0;
  dockHover.last = now;
  dockHover.amount += (target - dockHover.amount) * (1 - Math.exp(-elapsed / 90));
  dockHover.x += (dockHover.cursor - dockHover.x) * (1 - Math.exp(-elapsed / 60));

  const settled = Math.abs(target - dockHover.amount) < 0.004
    && Math.abs(dockHover.cursor - dockHover.x) < 0.2;
  if (settled) {
    dockHover.amount = target;
    dockHover.x = dockHover.cursor;
  }

  magnifyDock();
  placeDockTip();
  dockHover.frame = settled ? 0 : requestAnimationFrame(animateDock);
}

function updateDock() {
  if (dockHover.frame) return;
  dockHover.last = performance.now();
  dockHover.frame = requestAnimationFrame(animateDock);
}

function initDock() {
  const dock = document.getElementById("dock");
  const row = document.getElementById("dock-items");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  dock.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    dockHover.cursor = e.clientX - row.getBoundingClientRect().left;
    if (dockHover.amount < 0.05) dockHover.x = dockHover.cursor; // start where the cursor came in
    dockHover.over = !calm.matches;
    dockHover.item = e.target.closest(".dock-item");
    updateDock();
  });
  dock.addEventListener("pointerleave", () => {
    dockHover.over = false;
    dockHover.item = null;
    updateDock();
  });
  dock.addEventListener("focusin", (e) => {
    if (!e.target.matches(":focus-visible")) return;
    dockHover.item = e.target;
    updateDock();
  });
  dock.addEventListener("focusout", () => {
    dockHover.item = null;
    updateDock();
  });
  window.addEventListener("resize", renderDock);
}

// ---------------------------------------------------------------
// all bookmarks panel
// ---------------------------------------------------------------
let panelFolders = [];

function openBookmarks(folders) {
  panelFolders = folders;
  const search = document.getElementById("bookmark-search");
  search.value = "";
  renderBookmarkPanel();
  document.getElementById("bookmarks-backdrop").hidden = false;
  search.focus();
}

function closeBookmarks() {
  document.getElementById("bookmarks-backdrop").hidden = true;
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function renderBookmarkPanel() {
  const list = document.getElementById("bookmark-list");
  const words = document.getElementById("bookmark-search").value.toLowerCase().split(/\s+/).filter(Boolean);
  list.innerHTML = "";

  panelFolders.forEach((folder) => {
    const matches = folder.links.filter((link) => {
      const text = `${link.name} ${link.url} ${folder.title}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    if (!matches.length) return;

    const heading = document.createElement("h2");
    heading.className = "bookmark-folder";
    heading.textContent = folder.title.toLowerCase();

    const grid = document.createElement("div");
    grid.className = "bookmark-grid";
    matches.forEach((link) => {
      const a = createLink(link, "bookmark-item");

      const icon = document.createElement("span");
      icon.className = "bookmark-icon";
      icon.appendChild(createLinkIcon(link));

      const name = document.createElement("span");
      name.className = "bookmark-name";
      name.textContent = link.name;
      const host = document.createElement("span");
      host.className = "bookmark-host";
      host.textContent = hostOf(link.url);
      const text = document.createElement("span");
      text.className = "bookmark-text";
      text.append(name, host);

      a.append(icon, text);
      grid.appendChild(a);
    });

    list.append(heading, grid);
  });

  if (!list.children.length) {
    const empty = document.createElement("p");
    empty.className = "hint-note";
    empty.textContent = "no bookmarks match that search.";
    list.appendChild(empty);
  }
}

function initBookmarkPanel() {
  const search = document.getElementById("bookmark-search");
  search.addEventListener("input", renderBookmarkPanel);
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) document.querySelector(".bookmark-item")?.click();
  });
  document.getElementById("bookmarks-close").addEventListener("click", closeBookmarks);
  document.getElementById("bookmarks-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "bookmarks-backdrop") closeBookmarks();
  });
}

// ---------------------------------------------------------------
// settings modal
// ---------------------------------------------------------------
function renderLinkList() {
  const list = document.getElementById("link-list");
  list.innerHTML = "";
  settings.links.forEach((link, i) => {
    const row = document.createElement("div");
    row.className = "link-row";
    const label = document.createElement("span");
    label.textContent = `${link.name} (${hostOf(link.url)})`;
    row.appendChild(label);
    const btn = document.createElement("button");
    btn.className = "remove-link";
    btn.textContent = "\u2715";
    btn.setAttribute("aria-label", `Remove ${link.name}`);
    btn.addEventListener("click", () => {
      settings.links.splice(i, 1);
      renderLinkList();
    });
    row.appendChild(btn);
    list.appendChild(row);
  });
}

let pendingAccent = "amber";
let modalReturnFocus = null;

function renderAccentPicker() {
  const picker = document.getElementById("accent-picker");
  const mode = document.getElementById("input-mode").value;
  picker.replaceChildren(...Object.entries(ACCENTS).map(([name, shades]) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "accent-swatch";
    btn.style.background = shades[mode === "light" ? "light" : "dark"][0];
    btn.setAttribute("role", "radio");
    btn.setAttribute("aria-checked", name === pendingAccent);
    btn.setAttribute("aria-label", name);
    btn.title = name;
    btn.addEventListener("click", () => {
      pendingAccent = name;
      previewLook();
    });
    return btn;
  }));
}

// try the look out while the settings are open; closing without saving undoes it
function previewLook() {
  applyTheme(document.getElementById("input-mode").value, pendingAccent);
  renderAccentPicker();
}

function updatePhotoFields() {
  document.getElementById("photo-fields").hidden = document.getElementById("input-background").value !== "photos";
}

function openModal() {
  modalReturnFocus = document.activeElement;
  document.getElementById("input-name").value = settings.name;
  document.getElementById("input-github").value = settings.github;
  document.getElementById("input-unsplash").value = settings.unsplashKey;
  document.getElementById("input-query").value = settings.query;
  document.getElementById("input-background").value = settings.background;
  document.getElementById("input-mode").value = settings.mode;
  document.getElementById("input-clock").value = settings.clock;
  document.getElementById("input-show-mail").checked = settings.showMail;
  document.getElementById("input-show-notes").checked = settings.showNotes;
  document.getElementById("input-repos").value = settings.repos.join(", ");
  document.getElementById("input-sync-bookmarks").checked = settings.syncBookmarks;
  pendingAccent = settings.accent;
  renderAccentPicker();
  updatePhotoFields();
  renderLinkList();
  updateSyncVisibility();
  showWhatsNewInSettings();
  document.getElementById("input-setup-code").value = "";
  document.getElementById("share-status").hidden = true;
  document.getElementById("modal-backdrop").hidden = false;
  document.getElementById("input-name").focus();
}

function updateSyncVisibility() {
  const synced = document.getElementById("input-sync-bookmarks").checked;
  document.getElementById("manual-links-block").hidden = synced;
  document.getElementById("sync-note").hidden = !synced;
}

function closeModal() {
  const backdrop = document.getElementById("modal-backdrop");
  if (backdrop.hidden) return;
  backdrop.hidden = true;
  applyTheme(); // drop an unsaved preview
  modalReturnFocus?.focus?.();
  maybeStartTour();
}

async function handleSave() {
  settings.name = document.getElementById("input-name").value.trim();
  settings.github = document.getElementById("input-github").value.trim();
  const newKey = document.getElementById("input-unsplash").value.trim();
  const keyChanged = newKey !== settings.unsplashKey;
  settings.unsplashKey = newKey;
  const newQuery = document.getElementById("input-query").value.trim() || defaultSettings.query;
  const queryChanged = newQuery !== settings.query;
  settings.query = newQuery;
  settings.syncBookmarks = document.getElementById("input-sync-bookmarks").checked;
  const newBackground = document.getElementById("input-background").value;
  const newMode = document.getElementById("input-mode").value;
  const backgroundChanged = newBackground !== settings.background || newMode !== settings.mode;
  settings.background = newBackground;
  settings.mode = newMode;
  settings.accent = pendingAccent;
  settings.clock = document.getElementById("input-clock").value;
  settings.showMail = document.getElementById("input-show-mail").checked;
  settings.showNotes = document.getElementById("input-show-notes").checked;
  settings.repos = parseRepos(document.getElementById("input-repos").value);

  await saveSettings(settings);
  closeModal();
  applyTheme();
  startGreetingLoop();
  renderClock();
  renderMail();
  renderNotes();
  renderRepos();
  await renderDock();
  renderGithub();

  if (keyChanged || queryChanged || backgroundChanged) {
    showBackground({ waitForFresh: keyChanged || queryChanged });
  }
}

function handleAddLink() {
  const nameInput = document.getElementById("input-link-name");
  const urlInput = document.getElementById("input-link-url");
  let name = nameInput.value.trim();
  let url = urlInput.value.trim();
  if (!name || !url) return;
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  if (settings.links.length >= 9) {
    alert("The dock holds 9 sites max. Remove one to add another.");
    return;
  }
  settings.links.push({ name, url });
  nameInput.value = "";
  urlInput.value = "";
  renderLinkList();
}

// ---------------------------------------------------------------
// command bar: web search, dev site shortcuts, and addresses
// ---------------------------------------------------------------
const COMMANDS = [
  { key: "gh",   desc: "search GitHub",         home: "https://github.com",            search: (q) => `https://github.com/search?q=${q}&type=repositories` },
  { key: "mdn",  desc: "search MDN Web Docs",   home: "https://developer.mozilla.org", search: (q) => `https://developer.mozilla.org/en-US/search?q=${q}` },
  { key: "npm",  desc: "search npm packages",   home: "https://www.npmjs.com",         search: (q) => `https://www.npmjs.com/search?q=${q}` },
  { key: "so",   desc: "search Stack Overflow", home: "https://stackoverflow.com",     search: (q) => `https://stackoverflow.com/search?q=${q}` },
  { key: "yt",   desc: "search YouTube",        home: "https://www.youtube.com",       search: (q) => `https://www.youtube.com/results?search_query=${q}` },
  { key: "pypi", desc: "search Python packages", home: "https://pypi.org",             search: (q) => `https://pypi.org/search/?q=${q}` }
];
const ADDRESS = /^(https?:\/\/)?(localhost|[\w-]+(\.[\w-]+)+|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]\S*)?$/i;

// "node.js" or "package.json" is something to search for, not a website.
const CODE_EXTENSIONS = /\.(js|mjs|cjs|jsx|ts|tsx|py|json|md|css|scss|html|rs|java|cpp|c|h|rb|php|sh|yml|yaml|toml|txt|lock|vue|svelte|kt|swift|dart|lua|sql|go)$/i;
function looksLikeFileName(text) {
  return !/^https?:\/\//i.test(text) && !/[/:?#]/.test(text) && CODE_EXTENSIONS.test(text);
}

// Works out what Enter would do with the text, without doing it.
function parseCommand(raw) {
  const text = raw.trim();
  if (!text) return null;

  const [first, ...rest] = text.split(/\s+/);
  const command = COMMANDS.find((c) => c.key === first.toLowerCase());
  if (command) {
    const query = rest.join(" ");
    return query
      ? { kind: "command", command, query, url: command.search(encodeURIComponent(query)) }
      : { kind: "home", command, url: command.home };
  }

  if (!/\s/.test(text) && ADDRESS.test(text) && !looksLikeFileName(text)) {
    const local = /^(localhost|\d{1,3}(\.\d{1,3}){3})/i.test(text);
    const url = /^https?:\/\//i.test(text) ? text : `${local ? "http" : "https"}://${text}`;
    return { kind: "address", url };
  }

  return { kind: "search", query: text };
}

function go(action, newTab) {
  if (action.kind === "search") {
    // the browser's own search engine, whatever the user picked
    if (chrome.search?.query) {
      chrome.search.query({ text: action.query, disposition: newTab ? "NEW_TAB" : "CURRENT_TAB" });
      return;
    }
    action = { url: `https://www.google.com/search?q=${encodeURIComponent(action.query)}` };
  }
  if (newTab) window.open(action.url, "_blank", "noopener");
  else location.assign(action.url);
}

function renderCmdHint() {
  const input = document.getElementById("cmd-input");
  const hint = document.getElementById("cmd-hint");
  const action = parseCommand(input.value);
  hint.replaceChildren();
  if (!action || document.activeElement !== input) return;

  const strong = (text) => Object.assign(document.createElement("b"), { textContent: text });
  if (action.kind === "command") hint.append(strong(action.command.key), ` ${action.command.desc} for “${action.query}”`);
  else if (action.kind === "home") hint.append(strong(action.command.key), ` ${action.command.desc}, or press enter to open ${hostOf(action.command.home)}`);
  else if (action.kind === "address") hint.append("open ", strong(hostOf(action.url) || action.url));
  else hint.append("search the web");
  hint.append(" · ctrl/⌘ enter for a new tab");
}

let menuIndex = -1;

function menuMatches() {
  const text = document.getElementById("cmd-input").value;
  if (/\s/.test(text.trim()) || text !== text.trimStart()) return [];
  const word = text.trim().toLowerCase();
  return COMMANDS.filter((c) => c.key.startsWith(word) && c.key !== word);
}

function renderCmdMenu() {
  const menu = document.getElementById("cmd-menu");
  const input = document.getElementById("cmd-input");
  const matches = document.activeElement === input ? menuMatches() : [];
  menuIndex = Math.min(menuIndex, matches.length - 1);

  menu.replaceChildren(...matches.map((c, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-selected", i === menuIndex);
    const name = Object.assign(document.createElement("span"), { className: "cmd-name", textContent: c.key });
    const desc = Object.assign(document.createElement("span"), { className: "cmd-desc", textContent: c.desc });
    btn.append(name, desc);
    btn.addEventListener("mousedown", (e) => e.preventDefault()); // keep focus in the input
    btn.addEventListener("click", () => pickCommand(c));
    return btn;
  }));
  menu.hidden = !matches.length;
}

function pickCommand(command) {
  const input = document.getElementById("cmd-input");
  input.value = `${command.key} `;
  input.focus();
  menuIndex = -1;
  renderCmdMenu();
  renderCmdHint();
}

function initCommandBar() {
  const form = document.getElementById("cmd-form");
  const input = document.getElementById("cmd-input");
  let newTab = false;

  const refresh = () => { renderCmdMenu(); renderCmdHint(); };
  input.addEventListener("input", () => { menuIndex = -1; refresh(); });
  input.addEventListener("focus", refresh);
  input.addEventListener("blur", refresh);

  input.addEventListener("keydown", (e) => {
    const matches = menuMatches();
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && matches.length) {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      menuIndex = (menuIndex + step + matches.length + 1) % (matches.length + 1) - 1;
      renderCmdMenu();
    } else if (e.key === "Tab" && matches.length && !e.shiftKey) {
      e.preventDefault();
      pickCommand(matches[Math.max(0, menuIndex)]);
    } else if (e.key === "Enter" && menuIndex >= 0 && matches[menuIndex]) {
      e.preventDefault();
      pickCommand(matches[menuIndex]);
    } else if (e.key === "Enter") {
      newTab = e.metaKey || e.ctrlKey;
    } else if (e.key === "Escape") {
      input.value = "";
      input.blur();
    }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const action = parseCommand(input.value);
    if (!action) return;
    go(action, newTab);
    newTab = false;
    if (action.kind !== "search" || !chrome.search) input.value = "";
  });
}

// ---------------------------------------------------------------
// repo watcher: open PRs, issues and the latest CI run
// ---------------------------------------------------------------
const REPO_CACHE_KEY = "devtabRepoCache";
const REPO_TTL_MS = 15 * 60 * 1000; // GitHub allows 60 calls an hour without a login
const MAX_REPOS = 3;

function parseRepos(text) {
  const repos = text.split(/[\s,]+/)
    .map((r) => r.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$|\/+$/g, ""))
    .filter((r) => /^[\w.-]+\/[\w.-]+$/.test(r));
  return [...new Set(repos)].slice(0, MAX_REPOS);
}

async function githubJson(path) {
  const res = await fetch(`https://api.github.com/${path}`, { headers: { Accept: "application/vnd.github+json" } });
  if (res.status === 404) return null;
  if (!res.ok) throw Object.assign(new Error(`GitHub error ${res.status}`), { status: res.status });
  return res.json();
}

async function fetchRepo(name) {
  const [repo, pulls, runs] = await Promise.all([
    githubJson(`repos/${name}`),
    githubJson(`repos/${name}/pulls?state=open&per_page=100`),
    githubJson(`repos/${name}/actions/runs?per_page=1`).catch(() => null)
  ]);
  if (!repo) return { name, missing: true };

  const prs = pulls?.length ?? 0;
  const run = runs?.workflow_runs?.[0];
  let ci = "none";
  if (run) ci = run.status !== "completed" ? "running" : run.conclusion === "success" ? "success" : run.conclusion === "failure" ? "failure" : "none";
  return {
    name: repo.full_name,
    prs,
    morePrs: prs >= 100,
    issues: Math.max(0, repo.open_issues_count - prs),
    openTotal: repo.open_issues_count,
    ci,
    ciName: run?.name || ""
  };
}

function drawRepos(items, fetchedAt, note = "") {
  const list = document.getElementById("repo-list");
  list.replaceChildren(...items.map((r) => {
    const li = document.createElement("li");
    if (r.missing) {
      li.className = "repo-error";
      li.textContent = `${r.name}: not found, or private`;
      return li;
    }
    const a = document.createElement("a");
    a.href = `https://github.com/${r.name}/pulls`;
    const dot = Object.assign(document.createElement("span"), { className: "ci-dot" });
    dot.dataset.state = r.ci;
    const ciText = { success: "passed", failure: "failed", running: "running", none: "no runs" }[r.ci];
    dot.title = r.ciName ? `latest CI (${r.ciName}): ${ciText}` : `latest CI: ${ciText}`;
    const name = Object.assign(document.createElement("span"), { className: "repo-name", textContent: r.name });
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    // past 100 open PRs the split isn't known, so show GitHub's combined count
    const statText = r.morePrs ? `${r.openTotal} open issues + PRs` : `${plural(r.prs, "PR")} · ${plural(r.issues, "issue")}`;
    const stat = Object.assign(document.createElement("span"), { className: "repo-stat", textContent: statText });
    a.setAttribute("aria-label", `${r.name}: ${stat.textContent}, CI ${ciText}`);
    a.append(dot, name, stat);
    li.appendChild(a);
    return li;
  }));

  const time = new Date(fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  document.getElementById("repo-updated").textContent = note || `updated ${time}`;
  document.getElementById("repo-card").hidden = false;
}

async function renderRepos() {
  const card = document.getElementById("repo-card");
  const repos = settings.repos;
  if (!repos.length) { card.hidden = true; return; }

  const key = repos.join(",");
  const cache = (await chrome.storage.local.get(REPO_CACHE_KEY))[REPO_CACHE_KEY];
  const saved = cache?.key === key ? cache : null;
  if (saved) {
    drawRepos(saved.items, saved.fetchedAt);
    if (Date.now() - saved.fetchedAt < REPO_TTL_MS) return;
  }

  try {
    const items = await Promise.all(repos.map(fetchRepo));
    if (settings.repos.join(",") !== key) return; // changed while loading
    const fetchedAt = Date.now();
    drawRepos(items, fetchedAt);
    chrome.storage.local.set({ [REPO_CACHE_KEY]: { key, items, fetchedAt } });
  } catch (err) {
    console.error("DevTab: repo fetch failed", err);
    const note = err.status === 403 || err.status === 429 ? "github rate limit, trying later" : "couldn't reach github";
    if (saved) drawRepos(saved.items, saved.fetchedAt, note);
    else {
      card.hidden = false;
      document.getElementById("repo-list").replaceChildren(Object.assign(document.createElement("li"), { className: "repo-error", textContent: note }));
      document.getElementById("repo-updated").textContent = "";
    }
  }
}

// ---------------------------------------------------------------
// scratchpad
// ---------------------------------------------------------------
const NOTES_KEY = "devtabNotes";
let notesTimer = null;

async function renderNotes() {
  const card = document.getElementById("notes-card");
  card.hidden = !settings.showNotes;
  if (!settings.showNotes) return;
  const input = document.getElementById("notes-input");
  if (document.activeElement !== input) {
    input.value = (await chrome.storage.local.get(NOTES_KEY))[NOTES_KEY] || "";
  }
}

function initNotes() {
  const input = document.getElementById("notes-input");
  const saved = document.getElementById("notes-saved");
  input.addEventListener("input", () => {
    saved.textContent = "…";
    clearTimeout(notesTimer);
    notesTimer = setTimeout(async () => {
      await chrome.storage.local.set({ [NOTES_KEY]: input.value });
      saved.textContent = "saved";
    }, 400);
  });
}

// ---------------------------------------------------------------
// focus mode + pomodoro, shared by every open tab through storage
// ---------------------------------------------------------------
const FOCUS_KEY = "devtabFocus";
const PHASES = { focus: 25 * 60 * 1000, break: 5 * 60 * 1000 };
let focusState = { on: false, phase: "focus", endsAt: null, remaining: PHASES.focus };
let focusTicker = null;

function saveFocus(next) {
  focusState = next;
  chrome.storage.local.set({ [FOCUS_KEY]: next });
  applyFocus();
}

function timeLeft() {
  return focusState.endsAt ? Math.max(0, focusState.endsAt - Date.now()) : focusState.remaining;
}

function formatMs(ms) {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function tickFocus() {
  if (focusState.endsAt && Date.now() >= focusState.endsAt) {
    const phase = focusState.phase === "focus" ? "break" : "focus";
    saveFocus({ ...focusState, phase, endsAt: null, remaining: PHASES[phase] });
    document.title = phase === "break" ? "time for a break" : "back to it";
    return;
  }
  const left = formatMs(timeLeft());
  document.getElementById("timer-time").textContent = left;
  document.getElementById("timer-phase").textContent = focusState.phase;
  document.getElementById("timer-toggle").textContent = focusState.endsAt ? "pause" : "start";
  if (focusState.on && focusState.endsAt) document.title = `${left} · ${focusState.phase}`;
  else if (!focusState.on) document.title = "New Tab";
}

function applyFocus() {
  document.body.classList.toggle("focus", focusState.on);
  document.getElementById("focus-btn").setAttribute("aria-pressed", focusState.on);
  document.getElementById("focus-timer").hidden = !focusState.on;
  clearInterval(focusTicker);
  tickFocus();
  if (focusState.on) focusTicker = setInterval(tickFocus, 1000);
}

function toggleFocus() {
  saveFocus({ ...focusState, on: !focusState.on });
}

function toggleTimer() {
  if (focusState.endsAt) saveFocus({ ...focusState, endsAt: null, remaining: timeLeft() });
  else saveFocus({ ...focusState, endsAt: Date.now() + focusState.remaining });
}

function resetTimer() {
  saveFocus({ ...focusState, phase: "focus", endsAt: null, remaining: PHASES.focus });
  document.title = "New Tab";
}

async function initFocus() {
  const saved = (await chrome.storage.local.get(FOCUS_KEY))[FOCUS_KEY];
  if (saved) focusState = { ...focusState, ...saved };
  applyFocus();
  document.getElementById("focus-btn").addEventListener("click", toggleFocus);
  document.getElementById("timer-toggle").addEventListener("click", toggleTimer);
  document.getElementById("timer-reset").addEventListener("click", resetTimer);
}

// another tab changed the timer or the notes
function initStorageSync() {
  chrome.storage.onChanged?.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[FOCUS_KEY]?.newValue) {
      focusState = changes[FOCUS_KEY].newValue;
      applyFocus();
    }
    if (changes[NOTES_KEY] && document.activeElement !== document.getElementById("notes-input")) {
      document.getElementById("notes-input").value = changes[NOTES_KEY].newValue || "";
    }
  });
}

// ---------------------------------------------------------------
// first-run tips
// ---------------------------------------------------------------
const TOUR = [
  "press <kbd>/</kbd> to search. start with <kbd>gh</kbd>, <kbd>mdn</kbd> or <kbd>npm</kbd> to search those sites instead.",
  "<kbd>1</kbd> to <kbd>9</kbd> open the sites in your dock. new tabs start in the address bar, so click the page first.",
  "press <kbd>F</kbd> for focus mode: just the clock and a 25 minute timer.",
  "the gear has light mode, accent colours, widgets, and a code to share your setup with friends."
];
let tourStep = 0;

function showTourStep() {
  document.getElementById("tour-count").textContent = `tip ${tourStep + 1} of ${TOUR.length}`;
  document.getElementById("tour-text").innerHTML = TOUR[tourStep]; // fixed strings above, never user text
  document.getElementById("tour-next").textContent = tourStep === TOUR.length - 1 ? "done" : "next";
}

function startTour() {
  tourStep = 0;
  showTourStep();
  document.getElementById("tour").hidden = false;
}

function endTour() {
  document.getElementById("tour").hidden = true;
  if (!settings.seenTour) {
    settings.seenTour = true;
    saveSettings(settings);
  }
}

function maybeStartTour() {
  if (!settings.seenTour && document.getElementById("modal-backdrop").hidden) startTour();
}

function initTour() {
  document.getElementById("tour-next").addEventListener("click", () => {
    if (tourStep >= TOUR.length - 1) return endTour();
    tourStep++;
    showTourStep();
  });
  document.getElementById("tour-skip").addEventListener("click", endTour);
  document.getElementById("replay-tour").addEventListener("click", () => {
    closeModal();
    startTour();
  });
}

// ---------------------------------------------------------------
// what's new: a dot on the gear after an update
// ---------------------------------------------------------------
function hasNews() {
  return Boolean(WHATS_NEW[VERSION]) && settings.lastSeenVersion !== VERSION;
}

function initWhatsNew() {
  // a brand new install has nothing to catch up on
  if (!settings.lastSeenVersion && !settings.seenSetup) {
    settings.lastSeenVersion = VERSION;
    saveSettings(settings);
  }
  document.getElementById("news-dot").hidden = !hasNews();
}

function showWhatsNewInSettings() {
  const box = document.getElementById("whats-new");
  if (!hasNews()) { box.hidden = true; return; }
  document.getElementById("whats-new-list").replaceChildren(
    ...WHATS_NEW[VERSION].map((line) => Object.assign(document.createElement("li"), { textContent: line }))
  );
  box.hidden = false;
  settings.lastSeenVersion = VERSION;
  saveSettings(settings);
  document.getElementById("news-dot").hidden = true;
}

function renderMail() {
  document.getElementById("mail-bar").hidden = !settings.showMail;
}

// ---------------------------------------------------------------
// shareable setups: a code with the look and the dock, nothing private
// ---------------------------------------------------------------
const SETUP_PREFIX = "devtab1:";
const MAX_LINKS = 9;

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => { binary += String.fromCharCode(b); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(code) {
  const b64 = code.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

// Reads what's in the form right now, so unsaved edits are shared too.
function currentSetup() {
  return {
    background: document.getElementById("input-background").value,
    mode: document.getElementById("input-mode").value,
    accent: pendingAccent,
    query: document.getElementById("input-query").value.trim() || defaultSettings.query,
    syncBookmarks: document.getElementById("input-sync-bookmarks").checked,
    links: settings.links.map(({ name, url }) => ({ name, url }))
  };
}

function encodeSetup(setup) {
  return SETUP_PREFIX + toBase64Url(JSON.stringify(setup));
}

// Codes come from strangers, so only take known fields with sane values.
function decodeSetup(code) {
  const trimmed = code.trim();
  if (!trimmed.startsWith(SETUP_PREFIX)) throw new Error("that isn't a devtab setup code");

  let raw;
  try {
    raw = JSON.parse(fromBase64Url(trimmed.slice(SETUP_PREFIX.length)));
  } catch {
    throw new Error("that code looks broken, copy it again");
  }
  if (!raw || typeof raw !== "object") throw new Error("that code looks broken, copy it again");

  const setup = {};
  if (BACKGROUNDS.includes(raw.background)) setup.background = raw.background;
  if (raw.mode === "dark" || raw.mode === "light") setup.mode = raw.mode;
  if (Object.hasOwn(ACCENTS, raw.accent)) setup.accent = raw.accent;
  if (typeof raw.query === "string" && raw.query.trim()) setup.query = raw.query.trim().slice(0, 200);
  if (typeof raw.syncBookmarks === "boolean") setup.syncBookmarks = raw.syncBookmarks;
  if (Array.isArray(raw.links)) {
    setup.links = raw.links
      .filter((l) => l && typeof l.name === "string" && typeof l.url === "string")
      .filter((l) => /^https?:\/\//i.test(l.url))
      .slice(0, MAX_LINKS)
      .map((l) => ({ name: l.name.trim().slice(0, 40) || hostOf(l.url), url: l.url.trim().slice(0, 500) }));
  }
  return setup;
}

function showShareStatus(message, isError = false) {
  const el = document.getElementById("share-status");
  el.textContent = message;
  el.classList.toggle("error", isError);
  el.hidden = false;
}

async function handleCopySetup() {
  const code = encodeSetup(currentSetup());
  try {
    await navigator.clipboard.writeText(code);
    showShareStatus("copied. paste it anywhere, friends import it here.");
  } catch {
    const input = document.getElementById("input-setup-code");
    input.value = code;
    input.select();
    showShareStatus("couldn't reach the clipboard, the code is in the box below.");
  }
}

function handleImportSetup() {
  const input = document.getElementById("input-setup-code");
  let setup;
  try {
    setup = decodeSetup(input.value);
  } catch (err) {
    showShareStatus(err.message, true);
    return;
  }

  if (setup.background) document.getElementById("input-background").value = setup.background;
  if (setup.mode) document.getElementById("input-mode").value = setup.mode;
  if (setup.accent) pendingAccent = setup.accent;
  previewLook();
  updatePhotoFields();
  if (setup.query) document.getElementById("input-query").value = setup.query;
  if (setup.syncBookmarks !== undefined) document.getElementById("input-sync-bookmarks").checked = setup.syncBookmarks;
  if (setup.links?.length) settings.links = setup.links;

  renderLinkList();
  updateSyncVisibility();
  input.value = "";
  const needsKey = setup.background === "photos" && !document.getElementById("input-unsplash").value.trim();
  showShareStatus(needsKey
    ? "setup loaded. it uses unsplash photos, so add your own key above, then save."
    : "setup loaded. check it over, then hit save.");
}

// ---------------------------------------------------------------
// keyboard: escape closes panels, 1-9 opens a dock site
// ---------------------------------------------------------------
function initKeyboard() {
  document.addEventListener("keydown", (e) => {
    const panelOpen = document.querySelector(".modal-backdrop:not([hidden])");
    if (panelOpen) {
      if (e.key === "Escape") {
        closeModal();
        closeBookmarks();
      } else if (e.key === "Tab") {
        trapFocus(e, panelOpen);
      }
      return;
    }
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;

    if (e.key === "/") {
      e.preventDefault();
      if (focusState.on) toggleFocus();
      document.getElementById("cmd-input").focus();
    } else if (e.key === "f" || e.key === "F") {
      toggleFocus();
    } else if (e.key === " " && focusState.on && e.target === document.body) {
      e.preventDefault();
      toggleTimer();
    } else if (/^[1-9]$/.test(e.key) && !focusState.on) {
      document.querySelector(`#dock [data-key="${e.key}"]`)?.click();
    }
  });
}

// keeps Tab inside an open panel
function trapFocus(e, panel) {
  const items = [...panel.querySelectorAll("button, input, select, textarea, a[href]")]
    .filter((el) => !el.disabled && el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// ---------------------------------------------------------------
// init
// ---------------------------------------------------------------
async function init() {
  settings = await loadSettings();
  applyTheme();
  renderMail();

  startGreetingLoop();
  renderClock();
  setInterval(renderClock, 1000);

  await renderDock();
  renderGithub();
  renderRepos();
  renderNotes();
  showBackground();
  initDock();
  initKeyboard();
  initBookmarkPanel();
  initCommandBar();
  initNotes();
  initFocus();
  initStorageSync();
  initTour();
  initWhatsNew();

  document.getElementById("settings-btn").addEventListener("click", openModal);
  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  });
  document.getElementById("save-settings").addEventListener("click", handleSave);
  document.getElementById("add-link-btn").addEventListener("click", handleAddLink);
  document.getElementById("copy-setup-btn").addEventListener("click", handleCopySetup);
  document.getElementById("import-setup-btn").addEventListener("click", handleImportSetup);
  document.getElementById("input-setup-code").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) handleImportSetup();
  });
  document.getElementById("input-sync-bookmarks").addEventListener("change", updateSyncVisibility);
  document.getElementById("input-mode").addEventListener("change", previewLook);
  document.getElementById("input-background").addEventListener("change", updatePhotoFields);

  // ask for a name once, on the first new tab
  if (!settings.name && !settings.seenSetup) {
    settings.seenSetup = true;
    saveSettings(settings);
    openModal();
  } else {
    maybeStartTour();
  }
}

document.addEventListener("DOMContentLoaded", init);
