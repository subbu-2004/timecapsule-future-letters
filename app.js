/* =========================================================
   TimeCapsule – Letters to My Future Self
   Client-side application using Vanilla JS + LocalStorage
   ========================================================= */

(() => {
  "use strict";

  const STORAGE_KEY = "timecapsule_letters_v1";
  const TITLE_MAX = 120;
  const MESSAGE_MAX = 10000;
  const VALID_MOODS = new Set([
    "Hopeful",
    "Grateful",
    "Reflective",
    "Calm",
    "Excited",
    "Determined"
  ]);

  // Application state
  const state = {
    capsules: [],
    currentView: "home",
    filter: "all", // "all" | "locked" | "unlocked"
    searchQuery: "",
    activeRevealId: null,
    pendingDeleteId: null,
    countdownTimer: null,
    revealTimers: [],
    toastTimer: null,
    lastFocusedBeforeModal: null
  };

  // Cached DOM references
  const els = {
    navToggle: document.getElementById("nav-toggle"),
    siteNav: document.getElementById("site-nav"),
    navLinks: document.querySelectorAll(".nav-link"),
    navCapsuleCount: document.getElementById("nav-capsule-count"),

    views: {
      home: document.getElementById("view-home"),
      create: document.getElementById("view-create"),
      capsules: document.getElementById("view-capsules"),
      reveal: document.getElementById("view-reveal")
    },

    // Home
    heroCtaBtn: document.getElementById("hero-cta-btn"),
    heroViewBtn: document.getElementById("hero-view-btn"),
    homeTotalCount: document.getElementById("home-total-count"),
    homeTotalLabel: document.getElementById("home-total-label"),
    homeLockedCount: document.getElementById("home-locked-count"),
    homeUnlockedCount: document.getElementById("home-unlocked-count"),

    // Create form
    form: document.getElementById("capsule-form"),
    formTodayLabel: document.getElementById("form-today-label"),
    titleInput: document.getElementById("letter-title"),
    messageInput: document.getElementById("letter-message"),
    dateInput: document.getElementById("opening-date"),
    moodInput: document.getElementById("letter-mood"),
    moodButtons: document.querySelectorAll(".mood-chip"),
    titleError: document.getElementById("title-error"),
    messageError: document.getElementById("message-error"),
    dateError: document.getElementById("date-error"),
    titleCount: document.getElementById("title-count"),
    messageCount: document.getElementById("message-count"),

    // My Capsules
    capsulesSubtitle: document.getElementById("capsules-subtitle"),
    toolbar: document.getElementById("capsules-toolbar"),
    searchInput: document.getElementById("search-input"),
    filterButtons: document.querySelectorAll(".filter-btn"),
    filterCountAll: document.getElementById("filter-count-all"),
    filterCountLocked: document.getElementById("filter-count-locked"),
    filterCountUnlocked: document.getElementById("filter-count-unlocked"),
    capsulesGrid: document.getElementById("capsules-grid"),
    emptyState: document.getElementById("empty-state"),
    noResultsState: document.getElementById("no-results-state"),
    clearFiltersBtn: document.getElementById("clear-filters-btn"),

    // Reveal
    revealTopbarActions: document.getElementById("reveal-topbar-actions"),
    replayBtn: document.getElementById("replay-animation-btn"),
    revealDeleteBtn: document.getElementById("reveal-delete-btn"),
    revealStage: document.getElementById("reveal-stage"),
    envelopeStage: document.getElementById("envelope-stage"),
    revealEnvelope: document.getElementById("reveal-envelope"),
    revPreviewTitle: document.getElementById("rev-preview-title"),
    revealHint: document.getElementById("reveal-hint"),
    unfoldedLetter: document.getElementById("unfolded-letter"),
    revealMood: document.getElementById("reveal-mood"),
    revealTitle: document.getElementById("reveal-title"),
    revealCreatedDate: document.getElementById("reveal-created-date"),
    revealOpeningDate: document.getElementById("reveal-opening-date"),
    revealMessage: document.getElementById("reveal-message"),
    revealLockedGuard: document.getElementById("reveal-locked-guard"),
    revealLockedText: document.getElementById("reveal-locked-text"),

    // Modal & Toast
    deleteModal: document.getElementById("delete-modal"),
    deleteModalTitle: document.getElementById("delete-modal-letter-title"),
    cancelDeleteBtn: document.getElementById("cancel-delete-btn"),
    confirmDeleteBtn: document.getElementById("confirm-delete-btn"),
    toast: document.getElementById("toast")
  };

  /* ---------------------------------------------------------
     Date & Time Helpers (Local Timezone Safe)
     --------------------------------------------------------- */
  function pad2(num) {
    return String(num).padStart(2, "0");
  }

  function getLocalDateString(date = new Date()) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function getTomorrowStart() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  }

  function parseLocalDateStart(dateStr) {
    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return null;
    }
    const [year, month, day] = dateStr.split("-").map(Number);
    const parsed = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (
      parsed.getFullYear() !== year ||
      parsed.getMonth() !== month - 1 ||
      parsed.getDate() !== day
    ) {
      return null;
    }
    return parsed;
  }

  function formatDisplayDate(dateInput) {
    const date = typeof dateInput === "string"
      ? (parseLocalDateStart(dateInput) || new Date(dateInput))
      : dateInput;

    if (!date || Number.isNaN(date.getTime())) {
      return "Unknown date";
    }

    return date.toLocaleDateString(undefined, {
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function isCapsuleUnlocked(capsule, nowMs = Date.now()) {
    const openDate = parseLocalDateStart(capsule.openingDate);
    if (!openDate) return false;
    return nowMs >= openDate.getTime();
  }

  function getRemainingParts(openingDateStr, nowMs = Date.now()) {
    const openDate = parseLocalDateStart(openingDateStr);
    if (!openDate) return null;
    const diff = openDate.getTime() - nowMs;
    if (diff <= 0) return null;

    const totalSeconds = Math.floor(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    return { days, hours, minutes, seconds };
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `cap_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  /* ---------------------------------------------------------
     LocalStorage Persistence
     --------------------------------------------------------- */
  function isValidCapsule(item) {
    return (
      item &&
      typeof item === "object" &&
      typeof item.id === "string" &&
      typeof item.title === "string" &&
      typeof item.message === "string" &&
      typeof item.createdAt === "string" &&
      parseLocalDateStart(item.openingDate) !== null
    );
  }

  function loadCapsules() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(isValidCapsule)
        .map((item) => ({
          id: item.id,
          title: item.title,
          message: item.message,
          mood: VALID_MOODS.has(item.mood) ? item.mood : "",
          createdAt: item.createdAt,
          openingDate: item.openingDate
        }))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } catch {
      return [];
    }
  }

  function saveCapsules() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.capsules));
      return true;
    } catch {
      showToast("Unable to save to browser storage. Please free some space.", true);
      return false;
    }
  }

  /* ---------------------------------------------------------
     UI Feedback Helpers
     --------------------------------------------------------- */
  function showToast(message, isError = false) {
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
    }
    els.toast.textContent = message;
    els.toast.classList.toggle("is-error", isError);
    els.toast.hidden = false;

    state.toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 3200);
  }

  function createIconSvg(paths, viewBox = "0 0 24 24", size = 14) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");

    paths.forEach(([tag, attrs]) => {
      const el = document.createElementNS(ns, tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      svg.appendChild(el);
    });

    return svg;
  }

  /* ---------------------------------------------------------
     Navigation & Routing
     --------------------------------------------------------- */
  function closeMobileNav() {
    els.siteNav.classList.remove("open");
    els.navToggle.setAttribute("aria-expanded", "false");
  }

  function navigateTo(view, revealId = null, updateHash = true) {
    clearRevealTimers();
    closeMobileNav();

    const targetView = Object.prototype.hasOwnProperty.call(els.views, view) ? view : "home";
    state.currentView = targetView;

    Object.entries(els.views).forEach(([name, section]) => {
      section.classList.toggle("active", name === targetView);
    });

    els.navLinks.forEach((link) => {
      const navTarget = link.getAttribute("data-nav");
      const isActive = navTarget === targetView || (targetView === "reveal" && navTarget === "capsules");
      link.classList.toggle("active", isActive);
    });

    if (updateHash) {
      const nextHash = targetView === "reveal" && revealId
        ? `#reveal/${encodeURIComponent(revealId)}`
        : `#${targetView}`;
      if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
    }

    if (targetView === "home") {
      updateStats();
    } else if (targetView === "create") {
      prepareCreateForm();
    } else if (targetView === "capsules") {
      updateStats();
      renderCapsules();
    } else if (targetView === "reveal") {
      state.activeRevealId = revealId;
      renderRevealView(revealId);
    }

    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function handleHashRoute() {
    const raw = window.location.hash.replace(/^#/, "");
    if (!raw || raw === "home") {
      navigateTo("home", null, false);
    } else if (raw === "create") {
      navigateTo("create", null, false);
    } else if (raw === "capsules") {
      navigateTo("capsules", null, false);
    } else if (raw.startsWith("reveal/")) {
      let id = "";
      try {
        id = decodeURIComponent(raw.slice("reveal/".length));
      } catch {
        navigateTo("capsules", null, false);
        return;
      }
      navigateTo("reveal", id, false);
    } else {
      navigateTo("home", null, false);
    }
  }

  /* ---------------------------------------------------------
     Counts & Home Stats
     --------------------------------------------------------- */
  function getCounts() {
    const now = Date.now();
    let unlocked = 0;
    for (const c of state.capsules) {
      if (isCapsuleUnlocked(c, now)) unlocked += 1;
    }
    const total = state.capsules.length;
    return { total, locked: total - unlocked, unlocked };
  }

  function updateStats() {
    const { total, locked, unlocked } = getCounts();

    els.navCapsuleCount.textContent = String(total);
    els.homeTotalCount.textContent = String(total);
    els.homeTotalLabel.textContent = total === 1 ? "Saved Capsule" : "Saved Capsules";
    els.homeLockedCount.textContent = String(locked);
    els.homeUnlockedCount.textContent = String(unlocked);

    els.filterCountAll.textContent = String(total);
    els.filterCountLocked.textContent = String(locked);
    els.filterCountUnlocked.textContent = String(unlocked);

    if (total === 0) {
      els.heroCtaBtn.textContent = "Create Your First Time Capsule";
      els.heroViewBtn.hidden = true;
      els.capsulesSubtitle.textContent = "Write a letter to your future self to begin your archive.";
    } else {
      els.heroCtaBtn.textContent = "Write a New Time Capsule";
      els.heroViewBtn.hidden = false;
      els.capsulesSubtitle.textContent = unlocked > 0
        ? `${unlocked} ${unlocked === 1 ? "letter is" : "letters are"} ready to open right now.`
        : "Every saved letter is resting safely until its opening date.";
    }
  }

  /* ---------------------------------------------------------
     Create Capsule Form & Validation
     --------------------------------------------------------- */
  function prepareCreateForm() {
    const tomorrowStr = getLocalDateString(getTomorrowStart());
    els.dateInput.min = tomorrowStr;
    els.formTodayLabel.textContent = `Written on ${formatDisplayDate(new Date())}`;
    updateCharCounters();
  }

  function updateCharCounters() {
    els.titleCount.textContent = `${els.titleInput.value.length} / ${TITLE_MAX}`;
    els.messageCount.textContent = `${els.messageInput.value.length.toLocaleString()} / ${MESSAGE_MAX.toLocaleString()}`;
  }

  function clearFieldError(inputEl, errorEl) {
    inputEl.classList.remove("is-invalid");
    errorEl.textContent = "";
  }

  function setFieldError(inputEl, errorEl, message) {
    inputEl.classList.add("is-invalid");
    errorEl.textContent = message;
  }

  function clearAllFormErrors() {
    clearFieldError(els.titleInput, els.titleError);
    clearFieldError(els.messageInput, els.messageError);
    clearFieldError(els.dateInput, els.dateError);
  }

  function setMood(mood) {
    const current = els.moodInput.value;
    const next = current === mood ? "" : mood;
    els.moodInput.value = next;

    els.moodButtons.forEach((btn) => {
      const selected = btn.getAttribute("data-mood") === next;
      btn.classList.toggle("selected", selected);
      btn.setAttribute("aria-pressed", String(selected));
    });
  }

  function resetForm() {
    els.form.reset();
    els.moodInput.value = "";
    els.moodButtons.forEach((btn) => {
      btn.classList.remove("selected");
      btn.setAttribute("aria-pressed", "false");
    });
    clearAllFormErrors();
    updateCharCounters();
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    clearAllFormErrors();

    const title = els.titleInput.value.trim();
    const message = els.messageInput.value.trim();
    const openingDate = els.dateInput.value;
    const mood = VALID_MOODS.has(els.moodInput.value) ? els.moodInput.value : "";

    let firstInvalid = null;

    if (!title) {
      setFieldError(els.titleInput, els.titleError, "Please give your letter a title.");
      firstInvalid = firstInvalid || els.titleInput;
    } else if (title.length > TITLE_MAX) {
      setFieldError(els.titleInput, els.titleError, `Title must be ${TITLE_MAX} characters or fewer.`);
      firstInvalid = firstInvalid || els.titleInput;
    }

    if (!message) {
      setFieldError(els.messageInput, els.messageError, "Please write a message for your future self.");
      firstInvalid = firstInvalid || els.messageInput;
    } else if (message.length > MESSAGE_MAX) {
      setFieldError(els.messageInput, els.messageError, `Message must be ${MESSAGE_MAX.toLocaleString()} characters or fewer.`);
      firstInvalid = firstInvalid || els.messageInput;
    }

    if (!openingDate) {
      setFieldError(els.dateInput, els.dateError, "Please choose a future opening date.");
      firstInvalid = firstInvalid || els.dateInput;
    } else {
      const parsedDate = parseLocalDateStart(openingDate);
      const tomorrowStart = getTomorrowStart();
      if (!parsedDate) {
        setFieldError(els.dateInput, els.dateError, "Please enter a valid calendar date.");
        firstInvalid = firstInvalid || els.dateInput;
      } else if (parsedDate.getTime() < tomorrowStart.getTime()) {
        setFieldError(
          els.dateInput,
          els.dateError,
          "Opening date must be in the future (tomorrow or later)."
        );
        firstInvalid = firstInvalid || els.dateInput;
      }
    }

    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const capsule = {
      id: generateId(),
      title,
      message,
      mood,
      createdAt: new Date().toISOString(),
      openingDate
    };

    state.capsules.unshift(capsule);
    if (!saveCapsules()) {
      state.capsules.shift();
      return;
    }

    resetForm();
    state.filter = "all";
    state.searchQuery = "";
    els.searchInput.value = "";
    syncFilterButtons();
    updateStats();
    showToast("Time capsule sealed and saved.");
    navigateTo("capsules");
  }

  /* ---------------------------------------------------------
     My Time Capsules Rendering & Live Countdown
     --------------------------------------------------------- */
  function syncFilterButtons() {
    els.filterButtons.forEach((btn) => {
      const isMatch = btn.getAttribute("data-filter") === state.filter;
      btn.classList.toggle("active", isMatch);
      btn.setAttribute("aria-selected", String(isMatch));
    });
  }

  function getFilteredCapsules() {
    const query = state.searchQuery.trim().toLowerCase();
    const now = Date.now();

    return state.capsules.filter((capsule) => {
      const unlocked = isCapsuleUnlocked(capsule, now);

      if (state.filter === "locked" && unlocked) return false;
      if (state.filter === "unlocked" && !unlocked) return false;

      if (!query) return true;

      const haystack = [
        capsule.title,
        capsule.mood,
        capsule.openingDate,
        formatDisplayDate(capsule.openingDate),
        formatDisplayDate(capsule.createdAt),
        // Only allow searching inside message text once the letter has unlocked
        unlocked ? capsule.message : ""
      ].join(" ").toLowerCase();

      return haystack.includes(query);
    });
  }

  function buildCountdownElement(openingDateStr, nowMs) {
    const parts = getRemainingParts(openingDateStr, nowMs);
    const box = document.createElement("div");
    box.className = "countdown-box";
    box.setAttribute("data-countdown-for", openingDateStr);

    const label = document.createElement("span");
    label.className = "countdown-label";
    label.textContent = "Unlocks in";

    const values = document.createElement("div");
    values.className = "countdown-values";

    const units = [
      { key: "days", suffix: "d", value: parts ? parts.days : 0 },
      { key: "hours", suffix: "h", value: parts ? parts.hours : 0 },
      { key: "minutes", suffix: "m", value: parts ? parts.minutes : 0 },
      { key: "seconds", suffix: "s", value: parts ? parts.seconds : 0 }
    ];

    units.forEach(({ key, suffix, value }) => {
      const unitWrap = document.createElement("span");
      unitWrap.className = "cd-unit";

      const numEl = document.createElement("span");
      numEl.className = "cd-num";
      numEl.setAttribute("data-unit", key);
      numEl.textContent = key === "days" ? String(value) : pad2(value);

      const lblEl = document.createElement("span");
      lblEl.className = "cd-lbl";
      lblEl.textContent = suffix;

      unitWrap.append(numEl, lblEl);
      values.appendChild(unitWrap);
    });

    box.append(label, values);
    return box;
  }

  function buildCapsuleCard(capsule, nowMs) {
    const unlocked = isCapsuleUnlocked(capsule, nowMs);

    const card = document.createElement("article");
    card.className = `capsule-card${unlocked ? " is-unlocked" : " is-locked"}`;
    card.setAttribute("data-capsule-id", capsule.id);
    card.setAttribute("data-unlocked", String(unlocked));

    // Top row: status badge + optional mood badge
    const top = document.createElement("div");
    top.className = "card-top";

    const statusBadge = document.createElement("span");
    statusBadge.className = `status-badge ${unlocked ? "status-unlocked" : "status-locked"}`;
    const statusIcon = unlocked
      ? createIconSvg([
          ["rect", { x: "4", y: "11", width: "16", height: "10", rx: "2" }],
          ["path", { d: "M8 11V7a4 4 0 0 1 7.6-1.8" }]
        ], "0 0 24 24", 13)
      : createIconSvg([
          ["rect", { x: "4", y: "11", width: "16", height: "10", rx: "2" }],
          ["path", { d: "M8 11V7a4 4 0 0 1 8 0v4" }]
        ], "0 0 24 24", 13);
    const statusText = document.createElement("span");
    statusText.textContent = unlocked ? "Unlocked" : "Locked";
    statusBadge.append(statusIcon, statusText);
    top.appendChild(statusBadge);

    if (capsule.mood) {
      const moodBadge = document.createElement("span");
      moodBadge.className = "mood-badge";
      moodBadge.textContent = capsule.mood;
      top.appendChild(moodBadge);
    }

    // Title
    const titleEl = document.createElement("h2");
    titleEl.className = "card-title";
    titleEl.textContent = capsule.title;

    // Creation & opening dates
    const dates = document.createElement("div");
    dates.className = "card-dates";

    const createdItem = document.createElement("div");
    createdItem.className = "date-item";
    const createdLbl = document.createElement("span");
    createdLbl.className = "date-label";
    createdLbl.textContent = "Written";
    const createdVal = document.createElement("span");
    createdVal.className = "date-value";
    createdVal.textContent = formatDisplayDate(capsule.createdAt);
    createdItem.append(createdLbl, createdVal);

    const openItem = document.createElement("div");
    openItem.className = "date-item";
    const openLbl = document.createElement("span");
    openLbl.className = "date-label";
    openLbl.textContent = "Opens";
    const openVal = document.createElement("span");
    openVal.className = "date-value";
    openVal.textContent = formatDisplayDate(capsule.openingDate);
    openItem.append(openLbl, openVal);

    dates.append(createdItem, openItem);

    // Countdown or unlocked notice
    const statusPanel = unlocked
      ? (() => {
          const banner = document.createElement("div");
          banner.className = "unlocked-banner";
          banner.textContent = "The day has arrived — ready to open";
          return banner;
        })()
      : buildCountdownElement(capsule.openingDate, nowMs);

    // Actions row
    const actions = document.createElement("div");
    actions.className = "card-actions";

    const actionsLeft = document.createElement("div");
    actionsLeft.className = "card-actions-left";

    if (unlocked) {
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn btn-primary btn-sm";
      openBtn.textContent = "Open Letter";
      openBtn.addEventListener("click", () => {
        navigateTo("reveal", capsule.id);
      });
      actionsLeft.appendChild(openBtn);
    } else {
      const note = document.createElement("span");
      note.className = "sealed-note";
      note.textContent = "Sealed until opening day";
      actionsLeft.appendChild(note);
    }

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn btn-danger-ghost btn-sm";
    deleteBtn.setAttribute("aria-label", `Delete letter: ${capsule.title}`);
    deleteBtn.textContent = "Delete";
    deleteBtn.addEventListener("click", () => {
      openDeleteModal(capsule.id);
    });

    actions.append(actionsLeft, deleteBtn);
    card.append(top, titleEl, dates, statusPanel, actions);
    return card;
  }

  function renderCapsules() {
    const hasAny = state.capsules.length > 0;
    els.toolbar.hidden = !hasAny;

    if (!hasAny) {
      els.capsulesGrid.replaceChildren();
      els.emptyState.hidden = false;
      els.noResultsState.hidden = true;
      return;
    }

    els.emptyState.hidden = true;
    const filtered = getFilteredCapsules();

    if (filtered.length === 0) {
      els.capsulesGrid.replaceChildren();
      els.noResultsState.hidden = false;
      return;
    }

    els.noResultsState.hidden = true;
    const nowMs = Date.now();
    const fragment = document.createDocumentFragment();
    filtered.forEach((capsule) => {
      fragment.appendChild(buildCapsuleCard(capsule, nowMs));
    });
    els.capsulesGrid.replaceChildren(fragment);
  }

  function tickCountdowns() {
    const nowMs = Date.now();
    let unlockedStateChanged = false;

    if (state.currentView === "capsules") {
      const cards = els.capsulesGrid.querySelectorAll(".capsule-card");
      cards.forEach((card) => {
        const id = card.getAttribute("data-capsule-id");
        const wasUnlocked = card.getAttribute("data-unlocked") === "true";
        const capsule = state.capsules.find((c) => c.id === id);
        if (!capsule) return;

        const nowUnlocked = isCapsuleUnlocked(capsule, nowMs);
        if (nowUnlocked !== wasUnlocked) {
          unlockedStateChanged = true;
          return;
        }

        if (!nowUnlocked) {
          const box = card.querySelector("[data-countdown-for]");
          const parts = getRemainingParts(capsule.openingDate, nowMs);
          if (box && parts) {
            box.querySelector('[data-unit="days"]').textContent = String(parts.days);
            box.querySelector('[data-unit="hours"]').textContent = pad2(parts.hours);
            box.querySelector('[data-unit="minutes"]').textContent = pad2(parts.minutes);
            box.querySelector('[data-unit="seconds"]').textContent = pad2(parts.seconds);
          }
        }
      });
    } else if (state.currentView === "home") {
      // Keep home unlocked/locked counts fresh if midnight passes while idle
      const prevTotal = Number(els.homeUnlockedCount.textContent);
      const { unlocked } = getCounts();
      if (prevTotal !== unlocked) {
        updateStats();
      }
    }

    if (unlockedStateChanged) {
      updateStats();
      renderCapsules();
    }
  }

  function startCountdownLoop() {
    if (state.countdownTimer) clearInterval(state.countdownTimer);
    state.countdownTimer = setInterval(tickCountdowns, 1000);
  }

  /* ---------------------------------------------------------
     Letter Reveal & Opening Animation
     --------------------------------------------------------- */
  function clearRevealTimers() {
    state.revealTimers.forEach((id) => clearTimeout(id));
    state.revealTimers = [];
  }

  function playRevealAnimation() {
    clearRevealTimers();

    const prefersReduced = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced) {
      els.envelopeStage.classList.add("is-hidden");
      els.unfoldedLetter.classList.add("is-visible");
      els.unfoldedLetter.setAttribute("aria-hidden", "false");
      return;
    }

    // Reset animation classes cleanly
    els.envelopeStage.classList.remove("is-hidden");
    els.revealEnvelope.classList.remove("is-opening", "is-sliding");
    els.unfoldedLetter.classList.remove("is-visible");
    els.unfoldedLetter.setAttribute("aria-hidden", "true");
    els.revealHint.textContent = "Unsealing your letter...";

    // Force reflow so replay always restarts transitions smoothly
    void els.revealEnvelope.offsetWidth;

    state.revealTimers.push(
      setTimeout(() => {
        els.revealEnvelope.classList.add("is-opening");
      }, 280),
      setTimeout(() => {
        els.revealEnvelope.classList.add("is-sliding");
        els.revealHint.textContent = "Opening your memories...";
      }, 920),
      setTimeout(() => {
        els.envelopeStage.classList.add("is-hidden");
        els.unfoldedLetter.classList.add("is-visible");
        els.unfoldedLetter.setAttribute("aria-hidden", "false");
      }, 1780)
    );
  }

  function renderRevealView(capsuleId) {
    const capsule = state.capsules.find((c) => c.id === capsuleId);
    if (!capsule) {
      navigateTo("capsules");
      showToast("That time capsule could not be found.", true);
      return;
    }

    if (!isCapsuleUnlocked(capsule)) {
      els.revealStage.hidden = true;
      els.revealTopbarActions.hidden = true;
      els.revealLockedGuard.hidden = false;
      els.revealLockedText.textContent =
        `“${capsule.title}” is sealed until ${formatDisplayDate(capsule.openingDate)}. Come back when the day arrives.`;
      return;
    }

    els.revealLockedGuard.hidden = true;
    els.revealTopbarActions.hidden = false;
    els.revealStage.hidden = false;

    els.revPreviewTitle.textContent = capsule.title;
    els.revealTitle.textContent = capsule.title;
    els.revealMessage.textContent = capsule.message;
    els.revealCreatedDate.textContent = formatDisplayDate(capsule.createdAt);
    els.revealOpeningDate.textContent = formatDisplayDate(capsule.openingDate);

    if (capsule.mood) {
      els.revealMood.textContent = capsule.mood;
      els.revealMood.hidden = false;
    } else {
      els.revealMood.hidden = true;
    }

    playRevealAnimation();
  }

  /* ---------------------------------------------------------
     Delete Confirmation Modal
     --------------------------------------------------------- */
  function openDeleteModal(capsuleId) {
    const capsule = state.capsules.find((c) => c.id === capsuleId);
    if (!capsule) return;

    state.pendingDeleteId = capsuleId;
    state.lastFocusedBeforeModal = document.activeElement;
    els.deleteModalTitle.textContent = `“${capsule.title}”`;
    els.deleteModal.hidden = false;
    els.cancelDeleteBtn.focus();
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    els.deleteModal.hidden = true;
    if (state.lastFocusedBeforeModal && typeof state.lastFocusedBeforeModal.focus === "function") {
      state.lastFocusedBeforeModal.focus();
      state.lastFocusedBeforeModal = null;
    }
  }

  function confirmDelete() {
    const id = state.pendingDeleteId;
    if (!id) return;

    const index = state.capsules.findIndex((c) => c.id === id);
    if (index === -1) {
      closeDeleteModal();
      return;
    }

    const [removed] = state.capsules.splice(index, 1);
    if (!saveCapsules()) {
      state.capsules.splice(index, 0, removed);
      closeDeleteModal();
      return;
    }

    const wasViewingDeleted = state.currentView === "reveal" && state.activeRevealId === id;
    closeDeleteModal();
    updateStats();
    showToast("Time capsule deleted.");

    if (wasViewingDeleted) {
      navigateTo("capsules");
    } else if (state.currentView === "capsules") {
      renderCapsules();
    }
  }

  /* ---------------------------------------------------------
     Event Bindings
     --------------------------------------------------------- */
  function bindEvents() {
    // Mobile nav toggle
    els.navToggle.addEventListener("click", () => {
      const open = els.siteNav.classList.toggle("open");
      els.navToggle.setAttribute("aria-expanded", String(open));
    });

    // Close mobile nav when clicking outside
    document.addEventListener("click", (event) => {
      if (
        els.siteNav.classList.contains("open") &&
        !els.siteNav.contains(event.target) &&
        !els.navToggle.contains(event.target)
      ) {
        closeMobileNav();
      }
    });

    // Delegated navigation triggers ([data-nav] and [data-go])
    document.addEventListener("click", (event) => {
      const target = event.target.closest("[data-nav], [data-go]");
      if (!target) return;
      const dest = target.getAttribute("data-nav") || target.getAttribute("data-go");
      if (dest) {
        event.preventDefault();
        navigateTo(dest);
      }
    });

    // Form events
    els.form.addEventListener("submit", handleFormSubmit);
    els.titleInput.addEventListener("input", () => {
      clearFieldError(els.titleInput, els.titleError);
      updateCharCounters();
    });
    els.messageInput.addEventListener("input", () => {
      clearFieldError(els.messageInput, els.messageError);
      updateCharCounters();
    });
    els.dateInput.addEventListener("input", () => {
      clearFieldError(els.dateInput, els.dateError);
    });
    els.moodButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        setMood(btn.getAttribute("data-mood"));
      });
    });

    // Search & filter events
    els.searchInput.addEventListener("input", () => {
      state.searchQuery = els.searchInput.value;
      renderCapsules();
    });

    els.filterButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        state.filter = btn.getAttribute("data-filter");
        syncFilterButtons();
        renderCapsules();
      });
    });

    els.clearFiltersBtn.addEventListener("click", () => {
      state.searchQuery = "";
      state.filter = "all";
      els.searchInput.value = "";
      syncFilterButtons();
      renderCapsules();
      els.searchInput.focus();
    });

    // Reveal view buttons
    els.replayBtn.addEventListener("click", playRevealAnimation);
    els.revealDeleteBtn.addEventListener("click", () => {
      if (state.activeRevealId) {
        openDeleteModal(state.activeRevealId);
      }
    });

    // Delete modal events
    els.cancelDeleteBtn.addEventListener("click", closeDeleteModal);
    els.confirmDeleteBtn.addEventListener("click", confirmDelete);
    els.deleteModal.addEventListener("click", (event) => {
      if (event.target === els.deleteModal) {
        closeDeleteModal();
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !els.deleteModal.hidden) {
        closeDeleteModal();
      }
    });

    // Hash routing
    window.addEventListener("hashchange", handleHashRoute);
  }

  /* ---------------------------------------------------------
     Initialize
     --------------------------------------------------------- */
  function init() {
    state.capsules = loadCapsules();
    bindEvents();
    prepareCreateForm();
    updateStats();
    handleHashRoute();
    startCountdownLoop();
  }

  init();
})();
