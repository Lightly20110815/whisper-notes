/* ============================================================
   絮语 · whisper — local-first stream-of-consciousness journal
   No build step. Works in any browser; in Electron uses native menus for text.
   ============================================================ */

(function () {
  "use strict";

  const STORAGE_KEY = "whisper:entries:v1";
  const THEME_KEY = "whisper:theme";
  const SAVE_DEBOUNCE = 450;

  const state = {
    entries: [],
    currentId: null,
    query: "",
    saveTimer: null,
    flashTimer: null,
    toastTimer: null,
    ctxEntryId: null,
    renamingId: null,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    app: $("app"),
    timeline: $("timeline"),
    editor: $("editor"),
    entryTime: $("entryTime"),
    wordCount: $("wordCount"),
    saveIndicator: $("saveIndicator"),
    searchInput: $("searchInput"),
    stats: $("stats"),
    moodSelector: $("moodSelector"),
    btnNew: $("btnNew"),
    btnDelete: $("btnDelete"),
    btnTheme: $("btnTheme"),
    btnExport: $("btnExport"),
    mobileToggle: $("mobileToggle"),
  };

  /* ---------- persistence ---------- */

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.entries));
    } catch (err) {
      console.warn("save failed:", err);
    }
  }

  /* ---------- helpers ---------- */

  function uid() {
    return "e" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function countChars(t) {
    return t ? Array.from(t).filter((c) => !/\s/.test(c)).length : 0;
  }
  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  function pad(n) {
    return String(n).padStart(2, "0");
  }
  function formatFullTime(ts) {
    const d = new Date(ts);
    return `${d.getFullYear()}年${pad(d.getMonth() + 1)}月${pad(d.getDate())}日 · ${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`;
  }
  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }
  function formatRelative(ts) {
    const now = Date.now();
    const diff = now - ts;
    if (diff < 60_000) return "刚刚";
    if (diff < 3600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
    const d = new Date(ts);
    const today = startOfDay(now);
    const that = startOfDay(ts);
    if (today === that) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    if (today - that === 86_400_000) return "昨天 " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  function dateGroupKey(ts) {
    const today = startOfDay(Date.now());
    const that = startOfDay(ts);
    const days = Math.round((today - that) / 86_400_000);
    if (days === 0) return "今天";
    if (days === 1) return "昨天";
    if (days < 7) {
      return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][new Date(ts).getDay()];
    }
    const d = new Date(ts);
    if (d.getFullYear() === new Date().getFullYear()) return `${d.getMonth() + 1} 月`;
    return `${d.getFullYear()} 年`;
  }

  /* ---------- entry ops ---------- */

  function findById(id) {
    return state.entries.find((e) => e.id === id) || null;
  }
  function getCurrent() {
    return findById(state.currentId);
  }
  function sortEntries(a, b) {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
    return b.updatedAt - a.updatedAt;
  }

  function ensureAtLeastOne() {
    if (state.entries.length === 0) {
      const now = Date.now();
      state.entries.push({
        id: uid(),
        content: "",
        mood: null,
        title: null,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      });
      persist();
    }
  }

  function createWelcomeIfNew() {
    if (state.entries.length > 0) return;
    const now = Date.now();
    state.entries.push({
      id: uid(),
      content:
        "欢迎来到絮语。\n\n" +
        "在这里，可以放心写下任何漂浮在脑海里的念头——\n" +
        "一闪而过的灵感、未完成的诗句、对昨天的回忆、对明天的期待。\n\n" +
        "所有内容都自动保存在你自己的设备里，只属于你。\n\n" +
        "小提示：\n" +
        "· 按 Ctrl + N 开始新的一段\n" +
        "· 按 Ctrl + / 搜索\n" +
        "· 右键任意片段 → 置顶 / 重命名 / 复制 / 导出 / 删除\n" +
        "· 右键正文文本框 → 系统的剪切 · 复制 · 粘贴",
      mood: "🌤️",
      title: null,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    });
    persist();
  }

  function newEntry() {
    closeContextMenu();
    const now = Date.now();
    const entry = {
      id: uid(),
      content: "",
      mood: null,
      title: null,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
    state.entries.unshift(entry);
    persist();
    select(entry.id);
    renderTimeline();
    renderStats();
    el.editor.focus();
  }

  function select(id) {
    state.currentId = id;
    const entry = getCurrent();
    if (!entry) {
      el.editor.value = "";
      el.entryTime.textContent = "";
      el.wordCount.textContent = "0 字";
      return;
    }
    el.editor.value = entry.content;
    el.entryTime.textContent = formatFullTime(entry.createdAt);
    el.wordCount.textContent = `${countChars(entry.content)} 字`;
    updateMoodSelector();
    renderTimeline();
    el.app.classList.remove("sidebar-open");
  }

  function onEditorInput() {
    const entry = getCurrent();
    if (!entry) return;
    entry.content = el.editor.value;
    entry.updatedAt = Date.now();
    el.wordCount.textContent = `${countChars(entry.content)} 字`;

    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => {
      persist();
      renderTimeline();
      renderStats();
      flashSaved();
    }, SAVE_DEBOUNCE);
  }

  function flashSaved() {
    const d = new Date();
    el.saveIndicator.textContent = `已保存 · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    el.saveIndicator.classList.add("show");
    clearTimeout(state.flashTimer);
    state.flashTimer = setTimeout(() => el.saveIndicator.classList.remove("show"), 1600);
  }

  function deleteById(id) {
    const entry = findById(id);
    if (!entry) return;
    const hasContent = (entry.content || "").trim().length > 0 || !!entry.title;
    if (hasContent && !confirm("确定要删除这段文字吗？此操作无法撤销。")) return;

    state.entries = state.entries.filter((e) => e.id !== id);
    persist();

    if (state.entries.length === 0) {
      newEntry();
      return;
    }
    if (state.currentId === id) {
      const sorted = [...state.entries].sort(sortEntries);
      select(sorted[0].id);
    } else {
      renderTimeline();
      renderStats();
    }
  }

  function deleteCurrent() {
    if (state.currentId) deleteById(state.currentId);
  }

  function setMood(mood) {
    const entry = getCurrent();
    if (!entry) return;
    entry.mood = entry.mood === mood ? null : mood;
    entry.updatedAt = Date.now();
    persist();
    updateMoodSelector();
    renderTimeline();
  }

  function updateMoodSelector() {
    const entry = getCurrent();
    const mood = entry ? entry.mood : null;
    el.moodSelector.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("selected", btn.dataset.mood === mood);
    });
  }

  function togglePin(id) {
    const entry = findById(id);
    if (!entry) return;
    entry.pinned = !entry.pinned;
    entry.updatedAt = Date.now();
    persist();
    renderTimeline();
    flashToast(entry.pinned ? "已置顶" : "已取消置顶");
  }

  async function copyEntry(id) {
    const entry = findById(id);
    if (!entry) return;
    const text = entry.content || "";
    try {
      await navigator.clipboard.writeText(text);
      flashToast("已复制全文");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {}
      document.body.removeChild(ta);
      flashToast(ok ? "已复制全文" : "复制失败");
    }
  }

  function exportOne(id) {
    const entry = findById(id);
    if (!entry) return;
    const first = (entry.content || "").trim().split(/\r?\n/)[0] || "片段";
    const fileTitle = (entry.title || first).slice(0, 40);
    const lines = [
      `# ${fileTitle}`,
      "",
      `时间：${formatFullTime(entry.createdAt)}${entry.mood ? " " + entry.mood : ""}`,
      "",
      "---",
      "",
      entry.content && entry.content.trim() ? entry.content : "*（空白）*",
      "",
    ];
    const dateStr = new Date(entry.createdAt).toISOString().slice(0, 10);
    downloadMarkdown(`whisper-${dateStr}.md`, lines.join("\n"));
    flashToast("已导出");
  }

  function exportAll() {
    if (state.entries.length === 0) {
      alert("还没有任何内容可以导出。");
      return;
    }
    const sorted = [...state.entries].sort((a, b) => a.createdAt - b.createdAt);
    const lines = [];
    lines.push("# 絮语 · 导出", "");
    lines.push(`导出时间：${formatFullTime(Date.now())}`);
    const totalChars = sorted.reduce((s, e) => s + countChars(e.content), 0);
    lines.push(`共 ${sorted.length} 段，${totalChars} 字`, "", "---", "");
    for (const e of sorted) {
      const head =
        formatFullTime(e.createdAt) +
        (e.mood ? " " + e.mood : "") +
        (e.pinned ? " 📌" : "");
      if (e.title) {
        lines.push(`## ${e.title}`);
        lines.push(`*${head}*`, "");
      } else {
        lines.push(`## ${head}`, "");
      }
      lines.push(e.content && e.content.trim() ? e.content : "*（空白）*", "");
      lines.push("---", "");
    }
    downloadMarkdown(`whisper-${new Date().toISOString().slice(0, 10)}.md`, lines.join("\n"));
  }

  function downloadMarkdown(filename, content) {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- inline rename ---------- */

  function startRename(id) {
    closeContextMenu();
    const entry = findById(id);
    if (!entry) return;
    const node = el.timeline.querySelector(`.entry-item[data-id="${id}"]`);
    if (!node) return;

    state.renamingId = id;

    const titleNode = node.querySelector(".entry-title");
    const previewNode = node.querySelector(".entry-preview");

    const input = document.createElement("input");
    input.type = "text";
    input.className = "rename-input";
    input.value = entry.title || "";
    input.placeholder = "取个标题…";
    input.maxLength = 60;

    if (titleNode) {
      titleNode.replaceWith(input);
    } else if (previewNode) {
      node.insertBefore(input, previewNode);
    } else {
      node.prepend(input);
    }

    input.focus();
    input.select();

    let done = false;
    const finish = (commit) => {
      if (done) return;
      done = true;
      state.renamingId = null;
      if (commit) {
        const v = input.value.trim();
        entry.title = v || null;
        entry.updatedAt = Date.now();
        persist();
      }
      renderTimeline();
    };

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        finish(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        finish(false);
      }
    });
    input.addEventListener("click", (e) => e.stopPropagation());
    input.addEventListener("blur", () => finish(true));
  }

  /* ---------- context menu ---------- */

  function ensureContextMenu() {
    let menu = document.getElementById("ctxMenu");
    if (menu) return menu;
    menu = document.createElement("div");
    menu.id = "ctxMenu";
    menu.className = "context-menu";
    menu.setAttribute("role", "menu");
    menu.innerHTML =
      '<button data-action="pin" role="menuitem">置顶</button>' +
      '<button data-action="rename" role="menuitem">重命名</button>' +
      '<button data-action="copy" role="menuitem">复制全文</button>' +
      '<button data-action="export" role="menuitem">导出此片段</button>' +
      '<div class="ctx-sep"></div>' +
      '<button data-action="delete" class="danger" role="menuitem">删除</button>';
    document.body.appendChild(menu);
    menu.addEventListener("click", onContextMenuClick);
    menu.addEventListener("contextmenu", (e) => e.preventDefault());
    return menu;
  }

  function showContextMenu(id, x, y) {
    state.ctxEntryId = id;
    const menu = ensureContextMenu();
    const entry = findById(id);
    const pinBtn = menu.querySelector('[data-action="pin"]');
    if (pinBtn) pinBtn.textContent = entry && entry.pinned ? "取消置顶" : "置顶";

    menu.style.left = "0px";
    menu.style.top = "0px";
    menu.classList.add("show");
    const w = menu.offsetWidth;
    const h = menu.offsetHeight;
    const px = Math.max(4, Math.min(x, window.innerWidth - w - 6));
    const py = Math.max(4, Math.min(y, window.innerHeight - h - 6));
    menu.style.left = px + "px";
    menu.style.top = py + "px";
  }

  function closeContextMenu() {
    const menu = document.getElementById("ctxMenu");
    if (menu) menu.classList.remove("show");
    state.ctxEntryId = null;
  }

  function onContextMenuClick(e) {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = state.ctxEntryId;
    closeContextMenu();
    if (!id) return;
    switch (btn.dataset.action) {
      case "pin":
        togglePin(id);
        break;
      case "rename":
        startRename(id);
        break;
      case "copy":
        copyEntry(id);
        break;
      case "export":
        exportOne(id);
        break;
      case "delete":
        deleteById(id);
        break;
    }
  }

  /* ---------- toast ---------- */

  function flashToast(text) {
    let toast = document.getElementById("toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "toast";
      toast.className = "toast";
      document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove("show"), 1600);
  }

  /* ---------- rendering ---------- */

  function renderTimeline() {
    let entries = [...state.entries];
    const q = state.query;
    if (q) {
      entries = entries.filter((e) =>
        ((e.content || "") + " " + (e.title || "")).toLowerCase().includes(q)
      );
    }
    entries.sort(sortEntries);

    if (entries.length === 0) {
      el.timeline.innerHTML = `<div class="empty-list">${
        q ? "没有找到相关片段" : "还没有任何记录<br />按 + 开始第一段"
      }</div>`;
      return;
    }

    const PIN_KEY = "__pinned__";
    const groups = new Map();
    for (const e of entries) {
      const key = e.pinned ? PIN_KEY : dateGroupKey(e.updatedAt);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(e);
    }

    const parts = [];
    for (const [key, list] of groups) {
      const label = key === PIN_KEY ? "📌 置顶" : key;
      parts.push(`<div class="date-group"><div class="date-label">${escapeHtml(label)}</div>`);
      for (const e of list) {
        const firstLine = (e.content || "").trim().split(/\r?\n/)[0] || "";
        const previewText = firstLine.slice(0, 70);
        const isEmpty = !previewText;
        const previewClass = isEmpty ? "entry-preview empty" : "entry-preview";
        const displayPreview = isEmpty ? "空白片段" : previewText;
        const activeCls = e.id === state.currentId ? " active" : "";
        const titleHtml = e.title
          ? `<div class="entry-title">${escapeHtml(e.title)}</div>`
          : "";
        const moodHtml = e.mood ? `<span class="entry-mood-tag">${e.mood}</span>` : "";
        const pinHtml = e.pinned
          ? `<span class="entry-pin-tag" title="已置顶">📌</span>`
          : "";
        parts.push(
          `<div class="entry-item${activeCls}" data-id="${e.id}">` +
            titleHtml +
            `<div class="${previewClass}">${escapeHtml(displayPreview)}</div>` +
            `<div class="entry-meta"><span>${escapeHtml(
              formatRelative(e.updatedAt)
            )}</span><span class="entry-tags">${pinHtml}${moodHtml}</span></div>` +
            `</div>`
        );
      }
      parts.push("</div>");
    }
    el.timeline.innerHTML = parts.join("");

    el.timeline.querySelectorAll(".entry-item").forEach((node) => {
      node.addEventListener("click", () => select(node.dataset.id));
      node.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        showContextMenu(node.dataset.id, e.clientX, e.clientY);
      });
    });
  }

  function renderStats() {
    const totalEntries = state.entries.length;
    const totalChars = state.entries.reduce((s, e) => s + countChars(e.content), 0);
    const todayStart = startOfDay(Date.now());
    const todayChars = state.entries
      .filter((e) => e.updatedAt >= todayStart)
      .reduce((s, e) => s + countChars(e.content), 0);

    el.stats.textContent =
      todayChars > 0
        ? `今日 ${todayChars} · 共 ${totalEntries} 段 ${totalChars} 字`
        : `共 ${totalEntries} 段 · ${totalChars} 字`;
  }

  /* ---------- theme ---------- */

  function loadTheme() {
    let theme = localStorage.getItem(THEME_KEY);
    if (!theme) {
      theme =
        window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    }
    document.documentElement.setAttribute("data-theme", theme);
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme") || "light";
    const next = cur === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
  }

  /* ---------- events ---------- */

  function bindEvents() {
    el.editor.addEventListener("input", onEditorInput);
    el.btnNew.addEventListener("click", newEntry);
    el.btnDelete.addEventListener("click", deleteCurrent);
    el.btnTheme.addEventListener("click", toggleTheme);
    el.btnExport.addEventListener("click", exportAll);

    el.searchInput.addEventListener("input", (e) => {
      state.query = e.target.value.trim().toLowerCase();
      renderTimeline();
    });

    el.moodSelector.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-mood]");
      if (btn) setMood(btn.dataset.mood);
    });

    el.mobileToggle.addEventListener("click", () => {
      el.app.classList.toggle("sidebar-open");
    });

    // Close the custom context menu on any click outside, scroll, blur, resize
    document.addEventListener("click", (e) => {
      const menu = document.getElementById("ctxMenu");
      if (menu && menu.classList.contains("show") && !menu.contains(e.target)) {
        closeContextMenu();
      }
    });
    document.addEventListener("scroll", closeContextMenu, true);
    window.addEventListener("blur", closeContextMenu);
    window.addEventListener("resize", closeContextMenu);

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeContextMenu();
        if (document.activeElement === el.searchInput) {
          el.searchInput.value = "";
          state.query = "";
          renderTimeline();
          el.searchInput.blur();
          return;
        }
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        newEntry();
      }
      if (mod && e.key === "/") {
        e.preventDefault();
        el.searchInput.focus();
        el.searchInput.select();
      }
    });

    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) {
        state.entries = load();
        const current = getCurrent();
        if (!current && state.entries.length > 0) {
          const sorted = [...state.entries].sort(sortEntries);
          select(sorted[0].id);
        }
        renderTimeline();
        renderStats();
      }
    });

    window.addEventListener("beforeunload", () => {
      if (state.saveTimer) {
        clearTimeout(state.saveTimer);
        persist();
      }
    });
  }

  /* ---------- boot ---------- */

  function init() {
    loadTheme();
    state.entries = load();
    createWelcomeIfNew();
    ensureAtLeastOne();
    bindEvents();
    const sorted = [...state.entries].sort(sortEntries);
    select(sorted[0].id);
    renderTimeline();
    renderStats();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
