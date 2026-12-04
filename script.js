const STORAGE_KEY = "devtabSettings";
const PHOTO_CACHE_KEY = "devtabPhotoCache";
const PHOTO_POOL_SIZE = 10;
const PHOTO_POOL_TTL_MS = 60 * 60 * 1000; // refresh the pool at most once an hour
const GITHUB_CACHE_KEY = "devtabGithubCache";
const GITHUB_TTL_MS = 30 * 60 * 1000;

const defaultSettings = {
  name: "",
  github: "",
  unsplashKey: "",
  query: "minimal, dark, texture",
  background: "animation",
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

function renderClock() {
  const now = new Date();
  const clockEl = document.getElementById("clock");
  clockEl.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const dateEl = document.getElementById("date-line");
  dateEl.textContent = now.toLocaleDateString([], {
    weekday: "long", month: "short", day: "numeric"
  });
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

  document.getElementById("gh-card").hidden = false;
  requestAnimationFrame(() => {
    const wrap = document.getElementById("gh-grid-wrap");
    wrap.scrollLeft = wrap.scrollWidth;
  });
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
    btn.addEventListener("click", () => {
      settings.links.splice(i, 1);
      renderLinkList();
    });
    row.appendChild(btn);
    list.appendChild(row);
  });
}

function openModal() {
  document.getElementById("input-name").value = settings.name;
  document.getElementById("input-github").value = settings.github;
  document.getElementById("input-unsplash").value = settings.unsplashKey;
  document.getElementById("input-query").value = settings.query;
  document.getElementById("input-background").value = settings.background;
  document.getElementById("input-sync-bookmarks").checked = settings.syncBookmarks;
  renderLinkList();
  updateSyncVisibility();
  document.getElementById("modal-backdrop").hidden = false;
  document.getElementById("input-name").focus();
}

function updateSyncVisibility() {
  const synced = document.getElementById("input-sync-bookmarks").checked;
  document.getElementById("manual-links-block").hidden = synced;
  document.getElementById("sync-note").hidden = !synced;
}

function closeModal() {
  document.getElementById("modal-backdrop").hidden = true;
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
  const backgroundChanged = newBackground !== settings.background;
  settings.background = newBackground;

  await saveSettings(settings);
  closeModal();
  startGreetingLoop();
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
// keyboard: escape closes panels, 1-9 opens a dock site
// ---------------------------------------------------------------
function initKeyboard() {
  document.addEventListener("keydown", (e) => {
    const panelOpen = document.querySelector(".modal-backdrop:not([hidden])");
    if (panelOpen) {
      if (e.key === "Escape") {
        closeModal();
        closeBookmarks();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (/^[1-9]$/.test(e.key)) {
      document.querySelector(`#dock [data-key="${e.key}"]`)?.click();
    }
  });
}

// ---------------------------------------------------------------
// init
// ---------------------------------------------------------------
async function init() {
  settings = await loadSettings();

  startGreetingLoop();
  renderClock();
  setInterval(renderClock, 1000);

  await renderDock();
  renderGithub();
  showBackground();
  initDock();
  initKeyboard();
  initBookmarkPanel();

  document.getElementById("settings-btn").addEventListener("click", openModal);
  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  });
  document.getElementById("save-settings").addEventListener("click", handleSave);
  document.getElementById("add-link-btn").addEventListener("click", handleAddLink);
  document.getElementById("input-sync-bookmarks").addEventListener("change", updateSyncVisibility);

  // ask for a name once, on the first new tab
  if (!settings.name && !settings.seenSetup) {
    settings.seenSetup = true;
    saveSettings(settings);
    openModal();
  }
}

document.addEventListener("DOMContentLoaded", init);
