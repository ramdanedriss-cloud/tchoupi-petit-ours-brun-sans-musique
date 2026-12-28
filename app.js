(() => {
  const STORAGE_KEY = "tchoupi_pob_state_v1";
  const THEME_KEY = "tchoupi_pob_theme_v1";
  const SPEEDS = [0.75, 1, 1.25, 1.5];

  const state = {
    videos: [],
    filtered: [],
    currentId: null,
    search: "",
    series: "all",
    status: "all",
    sort: "duration_asc",
    autoplay: true,
    speedIdx: 1,
    saved: loadSaved(),
  };

  const els = {
    headerStats: document.getElementById("header-stats"),
    btnResume: document.getElementById("btn-resume"),
    themeToggle: document.getElementById("theme-toggle"),
    video: document.getElementById("video"),
    playerSeries: document.getElementById("player-series"),
    playerTitle: document.getElementById("player-title"),
    playerSub: document.getElementById("player-sub"),
    btnPrev: document.getElementById("btn-prev"),
    btnNext: document.getElementById("btn-next"),
    speedBtn: document.getElementById("speed-btn"),
    btnCopyLink: document.getElementById("btn-copy-link"),
    btnDownload: document.getElementById("btn-download"),
    searchInput: document.getElementById("search-input"),
    clearSearch: document.getElementById("clear-search"),
    seriesFilter: document.getElementById("series-filter"),
    statusFilter: document.getElementById("status-filter"),
    sortSelect: document.getElementById("sort-select"),
    resultsCount: document.getElementById("results-count"),
    autoplayCheckbox: document.getElementById("autoplay-checkbox"),
    resetFilters: document.getElementById("reset-filters"),
    grid: document.getElementById("video-grid"),
    emptyState: document.getElementById("empty-state"),
    emptyReset: document.getElementById("empty-reset"),
    toast: document.getElementById("toast"),
  };

  function loadSaved() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  function persistSaved() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.saved));
    } catch {
      /* ignore */
    }
  }

  function getEntry(id) {
    if (!state.saved.progress) state.saved.progress = {};
    if (!state.saved.favorites) state.saved.favorites = [];
    return state.saved.progress[id] || { time: 0, done: false };
  }

  function isFav(id) {
    return (state.saved.favorites || []).includes(id);
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.add("hidden"), 2200);
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) {
      document.documentElement.setAttribute("data-theme", saved);
    } else if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
      document.documentElement.setAttribute("data-theme", "dark");
    }
    els.themeToggle.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(THEME_KEY, next);
    });
  }

  function applyFilters() {
    const q = state.search.trim().toLowerCase();
    let list = state.videos.filter((v) => {
      if (state.series !== "all" && v.series !== state.series) return false;
      if (q && !v.title.toLowerCase().includes(q) && !v.series.toLowerCase().includes(q) && !v.id.toLowerCase().includes(q)) {
        return false;
      }
      const p = getEntry(v.id);
      if (state.status === "favorites" && !isFav(v.id)) return false;
      if (state.status === "completed" && !p.done) return false;
      if (state.status === "in_progress" && !(p.time > 3 && !p.done)) return false;
      if (state.status === "unwatched" && (p.done || p.time > 3)) return false;
      return true;
    });

    if (state.sort === "duration_asc") {
      list.sort((a, b) => a.duration - b.duration || a.title.localeCompare(b.title, "fr"));
    } else if (state.sort === "duration_desc") {
      list.sort((a, b) => b.duration - a.duration || a.title.localeCompare(b.title, "fr"));
    } else {
      list.sort((a, b) => a.title.localeCompare(b.title, "fr"));
    }

    state.filtered = list;
    renderGrid();
  }

  function renderGrid() {
    const count = state.filtered.length;
    els.resultsCount.textContent = `${count} épisode${count > 1 ? "s" : ""}`;
    const hasFilters = state.search.trim() !== "" || state.status !== "all" || state.series !== "all";
    els.resetFilters.classList.toggle("hidden", !hasFilters);

    els.grid.innerHTML = "";
    els.emptyState.classList.toggle("hidden", count > 0);

    for (const v of state.filtered) {
      const p = getEntry(v.id);
      const pct = v.duration ? Math.min(100, Math.round(((p.done ? v.duration : p.time) / v.duration) * 100)) : 0;
      const fav = isFav(v.id);

      const card = document.createElement("article");
      card.className = "video-card" + (v.id === state.currentId ? " active" : "");
      card.innerHTML = `
        <div class="thumb-wrap">
          <img src="${v.thumb}" alt="" loading="lazy" />
          <span class="duration-badge">${formatDuration(v.duration)}</span>
          ${pct > 0 ? `<div class="card-progress"><div class="card-progress-fill" style="width:${pct}%"></div></div>` : ""}
        </div>
        <div class="card-body">
          <span class="pill-tag" style="align-self:flex-start;margin-bottom:2px;">${v.series}</span>
          <h3 class="card-title">${v.title}</h3>
          <div class="card-footer">
            <span class="status-chip ${p.done ? "done" : ""}">
              ${p.done ? "Terminé" : p.time > 3 ? `En cours (${formatDuration(p.time)})` : `${v.sizeMB} Mo`}
            </span>
            <button class="fav-btn ${fav ? "is-fav" : ""}" type="button" aria-label="Favori" title="Favori">
              ${fav ? "★" : "☆"}
            </button>
          </div>
        </div>
      `;

      card.addEventListener("click", (e) => {
        if (e.target.closest(".fav-btn")) {
          e.stopPropagation();
          toggleFav(v.id);
          return;
        }
        playVideo(v.id, true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      els.grid.appendChild(card);
    }
  }

  function toggleFav(id) {
    if (!state.saved.favorites) state.saved.favorites = [];
    const idx = state.saved.favorites.indexOf(id);
    if (idx === -1) state.saved.favorites.push(id);
    else state.saved.favorites.splice(idx, 1);
    persistSaved();
    applyFilters();
  }

  function playVideo(id, autoplayNow = true) {
    const v = state.videos.find((item) => item.id === id);
    if (!v) return;
    state.currentId = id;
    state.saved.lastId = id;
    persistSaved();

    els.video.poster = v.thumb;
    if (els.video.getAttribute("src") !== v.src) {
      els.video.src = v.src;
    }
    els.video.playbackRate = SPEEDS[state.speedIdx];
    els.playerSeries.textContent = `${v.series} • Sans musique`;
    els.playerTitle.textContent = v.title;
    els.playerSub.textContent = `${formatDuration(v.duration)} • ${v.sizeMB} Mo • Voix uniquement`;
    els.btnDownload.href = v.src;
    els.btnDownload.setAttribute("download", `${v.series} - ${v.title} [${v.id}] - voix.mp4`);

    const url = new URL(window.location.href);
    url.searchParams.set("v", v.id);
    window.history.replaceState({}, "", url.toString());

    const p = getEntry(id);
    const restoreTime = () => {
      if (!p.done && p.time > 3 && p.time < v.duration - 5) {
        try {
          els.video.currentTime = p.time;
        } catch {
          /* ignore */
        }
      }
      if (autoplayNow) {
        els.video.play().catch(() => {});
      }
    };

    if (els.video.readyState >= 1) restoreTime();
    else els.video.addEventListener("loadedmetadata", restoreTime, { once: true });

    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: v.title,
        artist: v.series,
        album: "T’choupi & Petit Ours Brun — Sans musique",
        artwork: [{ src: v.thumb, sizes: "480x360", type: "image/jpeg" }],
      });
    }

    renderGrid();
  }

  function playRelative(delta) {
    const list = state.filtered.length ? state.filtered : state.videos;
    if (!list.length) return;
    const idx = list.findIndex((v) => v.id === state.currentId);
    const nextIdx = (idx + delta + list.length) % list.length;
    playVideo(list[nextIdx].id, true);
  }

  function setupEvents() {
    els.searchInput.addEventListener("input", () => {
      state.search = els.searchInput.value;
      els.clearSearch.classList.toggle("hidden", !state.search);
      applyFilters();
    });
    els.clearSearch.addEventListener("click", () => {
      els.searchInput.value = "";
      state.search = "";
      els.clearSearch.classList.add("hidden");
      applyFilters();
    });
    els.seriesFilter.addEventListener("change", () => {
      state.series = els.seriesFilter.value;
      applyFilters();
    });
    els.statusFilter.addEventListener("change", () => {
      state.status = els.statusFilter.value;
      applyFilters();
    });
    els.sortSelect.addEventListener("change", () => {
      state.sort = els.sortSelect.value;
      applyFilters();
    });
    els.autoplayCheckbox.addEventListener("change", () => {
      state.autoplay = els.autoplayCheckbox.checked;
    });
    const resetAll = () => {
      state.search = "";
      state.series = "all";
      state.status = "all";
      els.searchInput.value = "";
      els.clearSearch.classList.add("hidden");
      els.seriesFilter.value = "all";
      els.statusFilter.value = "all";
      applyFilters();
    };
    els.resetFilters.addEventListener("click", resetAll);
    els.emptyReset.addEventListener("click", resetAll);

    els.btnPrev.addEventListener("click", () => playRelative(-1));
    els.btnNext.addEventListener("click", () => playRelative(1));
    els.speedBtn.addEventListener("click", () => {
      state.speedIdx = (state.speedIdx + 1) % SPEEDS.length;
      const spd = SPEEDS[state.speedIdx];
      els.video.playbackRate = spd;
      els.speedBtn.textContent = `${spd}×`;
    });
    els.btnCopyLink.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("Lien direct copié !");
      } catch {
        showToast("Copie impossible — utilisez la barre d’adresse");
      }
    });

    els.btnResume.addEventListener("click", () => {
      if (state.saved.lastId) {
        playVideo(state.saved.lastId, true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });

    let lastSave = 0;
    els.video.addEventListener("timeupdate", () => {
      if (!state.currentId) return;
      const now = Date.now();
      if (now - lastSave < 2000) return;
      lastSave = now;
      if (!state.saved.progress) state.saved.progress = {};
      state.saved.progress[state.currentId] = {
        time: els.video.currentTime,
        done: els.video.duration > 0 && els.video.currentTime >= els.video.duration - 5,
      };
      persistSaved();
    });

    els.video.addEventListener("ended", () => {
      if (!state.currentId) return;
      if (!state.saved.progress) state.saved.progress = {};
      state.saved.progress[state.currentId] = { time: els.video.duration || 0, done: true };
      persistSaved();
      renderGrid();
      if (state.autoplay) playRelative(1);
    });

    document.addEventListener("keydown", (e) => {
      if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
      if (e.code === "Space") {
        e.preventDefault();
        if (els.video.paused) els.video.play().catch(() => {});
        else els.video.pause();
      } else if (e.code === "ArrowRight") {
        els.video.currentTime = Math.min(els.video.duration || 0, els.video.currentTime + 10);
      } else if (e.code === "ArrowLeft") {
        els.video.currentTime = Math.max(0, els.video.currentTime - 10);
      } else if (e.key === "n" || e.key === "N") {
        playRelative(1);
      } else if (e.key === "p" || e.key === "P") {
        playRelative(-1);
      }
    });
  }

  async function init() {
    initTheme();
    setupEvents();
    try {
      const res = await fetch("./videos.json", { cache: "no-store" });
      state.videos = await res.json();
    } catch {
      els.headerStats.textContent = "Erreur de chargement du catalogue";
      return;
    }

    const totalSec = state.videos.reduce((acc, v) => acc + (v.duration || 0), 0);
    const totalMin = Math.round(totalSec / 60);
    els.headerStats.textContent = `${state.videos.length} épisodes • ~${totalMin} min • français sans musique`;

    if (state.saved.lastId && state.videos.some((v) => v.id === state.saved.lastId)) {
      els.btnResume.classList.remove("hidden");
    }

    applyFilters();

    const params = new URLSearchParams(window.location.search);
    const requestedId = params.get("v");
    const initialId =
      requestedId && state.videos.some((v) => v.id === requestedId)
        ? requestedId
        : state.saved.lastId && state.videos.some((v) => v.id === state.saved.lastId)
          ? state.saved.lastId
          : state.filtered[0]?.id || state.videos[0]?.id;

    if (initialId) {
      playVideo(initialId, false);
    }
  }

  init();
})();
