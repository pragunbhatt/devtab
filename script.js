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
  syncBookmarks: false,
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

const AI_LINKS = [
  { name: "Gemini", url: "https://gemini.google.com" },
  { name: "Claude", url: "https://claude.ai" },
  { name: "ChatGPT", url: "https://chat.openai.com" }
];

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

function getBookmarksBarLinks() {
  return new Promise((resolve) => {
    if (!chrome.bookmarks) { resolve([]); return; }
    chrome.bookmarks.getTree((tree) => {
      const root = tree[0];
      const bar = findBookmarksBarFolder(root.children);
      const links = (bar?.children || [])
        .filter((n) => n.url)
        .map((n) => ({ name: n.title || n.url, url: n.url }));
      resolve(links);
    });
  });
}

function renderLinksRow(container, links) {
  container.innerHTML = "";
  links.forEach((link) => {
    const a = document.createElement("a");
    a.className = "dock-item";
    a.href = link.url;
    a.title = link.name;

    const img = document.createElement("img");
    img.src = faviconFor(link.url);
    img.alt = "";

    const label = document.createElement("span");
    label.className = "dock-label";
    label.textContent = link.name;

    a.append(img, label);
    container.appendChild(a);
  });
}

async function renderDock() {
  const dock = document.getElementById("dock");

  let links = settings.links;
  if (settings.syncBookmarks) {
    const bookmarked = await getBookmarksBarLinks();
    links = bookmarked.length ? bookmarked : settings.links;
  }

  renderLinksRow(dock, links.slice(0, 9));

  if (!settings.syncBookmarks) {
    const addBtn = document.createElement("button");
    addBtn.className = "dock-add";
    addBtn.title = "Add a site";
    addBtn.textContent = "+";
    addBtn.addEventListener("click", openModal);
    dock.appendChild(addBtn);
  }
}

function renderAiDock() {
  renderLinksRow(document.getElementById("ai-dock"), AI_LINKS);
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
    row.innerHTML = `<span>${link.name} — ${link.url}</span>`;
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

  await saveSettings(settings);
  closeModal();
  startGreetingLoop();
  await renderDock();
  renderGithub();

  if (keyChanged || queryChanged) {
    pickBackground({ waitForFresh: true });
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
// modal escape-to-close
// ---------------------------------------------------------------
function initEscToClose() {
  document.addEventListener("keydown", (e) => {
    const modalOpen = !document.getElementById("modal-backdrop").hidden;
    if (e.key === "Escape" && modalOpen) closeModal();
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
  renderAiDock();
  renderGithub();
  pickBackground();
  initEscToClose();

  document.getElementById("settings-btn").addEventListener("click", openModal);
  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal-backdrop").addEventListener("click", (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  });
  document.getElementById("save-settings").addEventListener("click", handleSave);
  document.getElementById("add-link-btn").addEventListener("click", handleAddLink);
  document.getElementById("input-sync-bookmarks").addEventListener("change", updateSyncVisibility);

  // first run: no name set yet, prompt for setup
  if (!settings.name && !settings.unsplashKey) {
    openModal();
  }
}

document.addEventListener("DOMContentLoaded", init);
