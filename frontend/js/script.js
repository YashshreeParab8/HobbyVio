/* ==========================================================================
   Hobbyvio — Frontend Popups, Modals, Validation & UI Interactions
   (Connected to Spring Boot + MySQL backend on localhost:8081)
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
0. Constants, helpers & state
     ------------------------------------------------------------------------ */
  const API_AUTH = "http://localhost:8081/api/auth";
  const API_ADMIN = "http://localhost:8081/api/admin";
  const API_BASE = "http://localhost:8081/api";
  const STORAGE_KEY = "hobbyvio_demo_state_v2";
  const USERS_KEY = "hobbyvio_demo_users_v1";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,49}$/;
  const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;

  const DEMO_ADMIN = {
    name: "Site Admin",
    email: "admin@hobbyvio.com",
    password: "Admin@123",
    skill: "Advanced",
    interests: ["Arts & Crafts"],
    role: "admin"
  };

  const LOGIN_REQUIRED_MODALS = ["surveyModal", "reviewModal", "editProfileModal"];

  const BADGE_DEFINITIONS = [
    {
      name: "Community Voice",
      icon: "&#128172;",
      threshold: 30,
      desc: "Submitted feedback or completed a learner survey."
    },
    {
      name: "First Brushstroke",
      icon: "&#127793;",
      threshold: 50,
      desc: "Completed your first introductory hobby lesson in the Learning Hub."
    },
    {
      name: "Curious Explorer",
      icon: "&#128218;",
      threshold: 75,
      desc: "Saved multiple hobby paths across different creative categories."
    },
    {
      name: "Master Finisher",
      icon: "&#127942;",
      threshold: 250,
      desc: "Complete every lesson in any full hobby roadmap."
    }
  ];

  const CHALLENGE_TASKS = {
    "30-Day Sketchbook Habit": [
      "Day 1: Sketch a household object using only contour lines (no erasing).",
      "Day 2: Draw 3 different leaves or flowers using light watercolor washes.",
      "Day 3: Practice shading a sphere, cube, and cylinder from one light source."
    ],
    "14-Day Clean Chord Sprint": [
      "Drill Em ↔ G switches for 1 minute at 75 BPM.",
      "Drill C ↔ D switches for 1 minute with zero muted strings.",
      "Record a 30-second audio clip of your cleanest 4-chord loop."
    ],
    "Weekend Artisan Bake-Off": [
      "Feed your starter at a 1:2:2 ratio and mark peak rise time.",
      "Complete 4 sets of stretch-and-folds spaced 30 minutes apart.",
      "Score the dough, bake in a preheated Dutch oven, and log crumb notes."
    ]
  };

  function cleanText(value) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function cssEscape(value) {
    return window.CSS && CSS.escape ? CSS.escape(value) : String(value).replace(/[^\w-]/g, "\\$&");
  }

  function freshProgress() {
    return {
      favorites: [],
      completedLessons: [],
      joinedChallenges: [],
      challengeTasks: {},
      points: 0,
      milestones: {},
      surveyDone: false,
      registeredWorkshops: []
    };
  }

  function normalizeProgress(p) {
    const base = freshProgress();
    p = p && typeof p === "object" ? p : {};
    return {
      favorites: Array.isArray(p.favorites) ? p.favorites : base.favorites,
      completedLessons: Array.isArray(p.completedLessons) ? p.completedLessons : base.completedLessons,
      joinedChallenges: Array.isArray(p.joinedChallenges) ? p.joinedChallenges : base.joinedChallenges,
      challengeTasks: p.challengeTasks && typeof p.challengeTasks === "object" && !Array.isArray(p.challengeTasks) ? p.challengeTasks : {},
      points: Number.isFinite(p.points) && p.points >= 0 ? p.points : 0,
      milestones: p.milestones && typeof p.milestones === "object" && !Array.isArray(p.milestones) ? p.milestones : {},
      surveyDone: p.surveyDone === true,
      registeredWorkshops: Array.isArray(p.registeredWorkshops) ? p.registeredWorkshops : base.registeredWorkshops
    };
  }

  function pickProgress(state) {
    return normalizeProgress(state);
  }

  function loadUsers() {
    try {
      const list = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveUsers(users) {
    try {
      localStorage.setItem(USERS_KEY, JSON.stringify(users));
    } catch (e) {}
  }

  function ensureSeedAdmin() {
    const users = loadUsers();
    if (!users.some((u) => u.email === DEMO_ADMIN.email)) {
      users.push({ ...DEMO_ADMIN, progress: freshProgress() });
      saveUsers(users);
    }
  }

  function loadState() {
    const fallback = {
      user: null,
      ...freshProgress(),
      seatsTaken: {},
      reviews: []
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        user: parsed.user && parsed.user.email ? parsed.user : null,
        ...normalizeProgress(parsed),
        seatsTaken: parsed.seatsTaken && typeof parsed.seatsTaken === "object" ? parsed.seatsTaken : {},
        reviews: Array.isArray(parsed.reviews) ? parsed.reviews.slice(0, 20) : []
      };
    } catch (e) {
      return fallback;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
    if (state.user) {
      const users = loadUsers();
      const idx = users.findIndex((u) => u.email === state.user.email);
      if (idx >= 0) {
        users[idx].progress = pickProgress(state);
        saveUsers(users);
      }
    }
  }

  let appState = loadState();
  let refreshLearningUI = function () {};
  let currentWorkshopTrigger = null;
  let lastFocused = null;
  let userCoords = null;

  function isAdmin() {
    return !!(appState.user && appState.user.role === "admin");
  }

  /* ------------------------------------------------------------------------
1. Modal / Popup System
     ------------------------------------------------------------------------ */
  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    syncPasswordToggles(modal);
    const first = modal.querySelector("input:not([type='hidden']), select, textarea");
    if (first) setTimeout(() => first.focus(), 50);
  }

  function closeModal(modalId) {
    const modal = typeof modalId === "string" ? document.getElementById(modalId) : modalId;
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    // Stop any playing YouTube video/playlist immediately when closing the modal
    const iframe = modal.querySelector("iframe");
    if (iframe) iframe.src = "";
    resetPasswordVisibility(modal);
    if (!document.querySelector(".modal-overlay.is-open")) {
      document.body.style.overflow = "";
      if (lastFocused && document.body.contains(lastFocused) && lastFocused.focus) lastFocused.focus();
    }
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-overlay.is-open").forEach((m) => {
      m.classList.remove("is-open");
      m.setAttribute("aria-hidden", "true");
      const iframe = m.querySelector("iframe");
      if (iframe) iframe.src = "";
      resetPasswordVisibility(m);
    });
    document.body.style.overflow = "";
  }

  /* ------------------------------------------------------------------------
2. Toasts & validation feedback
     ------------------------------------------------------------------------ */
  function ensureToastContainer() {
    let container = document.getElementById("toastContainer");
    if (!container) {
      container = document.createElement("div");
      container.id = "toastContainer";
      container.className = "toast-container";
      container.setAttribute("aria-live", "polite");
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(message, variant = "primary") {
    const container = ensureToastContainer();
    const toast = document.createElement("div");
    toast.className = "toast" + (variant === "warm" ? " toast-warm" : variant === "gold" ? " toast-gold" : "");
    toast.innerHTML = `<span>${escapeHtml(message)}</span><button type="button" class="btn-ghost btn-sm" style="color:#FFFFFF;padding:0.15rem 0.4rem;" aria-label="Dismiss">&times;</button>`;
    toast.querySelector("button").addEventListener("click", () => toast.remove());
    container.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 3600);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function invalid(message, input) {
    showToast(message, "warm");
    if (input) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
      input.addEventListener("input", () => input.removeAttribute("aria-invalid"), { once: true });
    }
    return false;
  }

  function requireLogin(action) {
    if (appState.user) return true;
    closeAllModals();
    showToast("Please sign in to " + action + ".", "warm");
    openModal("loginModal");
    return false;
  }

  /* ------------------------------------------------------------------------
3. Navigation, Auth UI & Authentication
     ------------------------------------------------------------------------ */
  function initNavigation() {
    const toggle = document.querySelector(".nav-toggle");
    const links = document.querySelector(".nav-links");
    if (toggle && links) {
      toggle.addEventListener("click", () => {
        const isOpen = links.classList.toggle("is-open");
        toggle.setAttribute("aria-expanded", String(isOpen));
      });
    }
  }

  function computeBadgeCount() {
    const pts = appState.points || 0;
    return BADGE_DEFINITIONS.filter((b) => pts >= b.threshold).length;
  }

  function updateAuthUI() {
    const guestGroup = document.getElementById("navGuestActions");
    const userGroup = document.getElementById("navUserActions");
    const userNameLabel = document.getElementById("navUserName");

    if (guestGroup && userGroup) {
      if (appState.user) {
        guestGroup.style.display = "none";
        userGroup.style.display = "flex";
        if (userNameLabel) userNameLabel.textContent = appState.user.name;
      } else {
        guestGroup.style.display = "flex";
        userGroup.style.display = "none";
      }
    }

    document.querySelectorAll('a[href="admin.html"]').forEach((a) => {
      const holder = a.closest("li") || a;
      holder.style.display = isAdmin() ? "" : "none";
    });

    const profileName = document.getElementById("profileDisplayName");
    const profileEmail = document.getElementById("profileDisplayEmail");
    const profileSkill = document.getElementById("profileDisplaySkill");
    const profilePoints = document.getElementById("profilePointsCount");
    const profileFavCount = document.getElementById("profileFavCount");
    const profileLessonCount = document.getElementById("profileLessonCount");
    const profileBadgeCount = document.getElementById("profileBadgeCount");

    if (profileName) {
      profileName.textContent = appState.user ? appState.user.name : "Guest";
      if (profileEmail) profileEmail.textContent = appState.user ? appState.user.email : "Sign in to see your details";
      if (profileSkill) profileSkill.textContent = appState.user ? appState.user.skill || "Beginner" : "—";
    }
    if (profilePoints) profilePoints.textContent = String(appState.points);
    if (profileFavCount) profileFavCount.textContent = String(appState.favorites.length);
    if (profileLessonCount) profileLessonCount.textContent = String(appState.completedLessons.length);
    if (profileBadgeCount) profileBadgeCount.textContent = String(computeBadgeCount());
  }

  function refreshAllUI() {
    updateAuthUI();
    syncFavoriteButtons();
    renderProfileWorkshops();
    renderProfileBadges();
    refreshLearningUI();
    updateSeatBadges();
    renderReviews();
  }

  function startSession(record) {
    appState.user = {
      userId: record.userId,
      name: record.name,
      email: record.email,
      skill: record.skill || "Beginner",
      interests: record.interests || [],
      role: record.role || "user"
    };
    Object.assign(appState, normalizeProgress(record.progress));
    saveState(appState);
    refreshAllUI();
  }

  function syncPasswordToggleState(input, toggleBtn) {
    const hasValue = input.value.length > 0;
    toggleBtn.hidden = !hasValue;
    if (!hasValue && input.type !== "password") {
      input.type = "password";
    }
    const isVisible = input.type === "text";
    toggleBtn.textContent = isVisible ? "Hide" : "Show";
    toggleBtn.setAttribute("aria-label", isVisible ? "Hide password" : "Show password");
    toggleBtn.setAttribute("aria-pressed", String(isVisible));
  }

  function syncPasswordToggles(container) {
    (container || document).querySelectorAll("[data-toggle-password]").forEach((toggleBtn) => {
      const input = document.getElementById(toggleBtn.getAttribute("data-toggle-password"));
      if (input) syncPasswordToggleState(input, toggleBtn);
    });
  }

  function resetPasswordVisibility(container) {
    (container || document).querySelectorAll("[data-toggle-password]").forEach((toggleBtn) => {
      const input = document.getElementById(toggleBtn.getAttribute("data-toggle-password"));
      if (!input) return;
      input.type = "password";
      syncPasswordToggleState(input, toggleBtn);
    });
  }

  function initPasswordToggles() {
    document.querySelectorAll("[data-toggle-password]").forEach((toggleBtn) => {
      const input = document.getElementById(toggleBtn.getAttribute("data-toggle-password"));
      if (!input) return;

      syncPasswordToggleState(input, toggleBtn);

      input.addEventListener("input", () => syncPasswordToggleState(input, toggleBtn));
      input.addEventListener("change", () => syncPasswordToggleState(input, toggleBtn));

      toggleBtn.addEventListener("click", () => {
        if (!input.value.length) return;
        input.type = input.type === "password" ? "text" : "password";
        syncPasswordToggleState(input, toggleBtn);
        input.focus();
      });

      const form = input.closest("form");
      if (form) {
        form.addEventListener("reset", () => {
          setTimeout(() => {
            input.type = "password";
            syncPasswordToggleState(input, toggleBtn);
          }, 0);
        });
      }
    });
  }

  function initAuthForms() {
    const loginForm = document.getElementById("loginForm");
    if (loginForm) {
      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const emailInput = loginForm.querySelector("[name='email']");
        const passInput = loginForm.querySelector("[name='password']");
        const email = emailInput.value.trim().toLowerCase();
        const password = passInput.value;

        if (!EMAIL_RE.test(email)) return invalid("Enter a valid email address.", emailInput);
        if (!password) return invalid("Enter your password.", passInput);

        try {
          const res = await fetch(`${API_AUTH}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password })
          });
          const data = await res.json();
          if (!res.ok) return invalid(data.error || "Incorrect email or password.", passInput);

          saveState(appState);
          startSession({
            userId: data.userId,
            name: data.fullName,
            email: data.email,
            skill: data.preferredLevel || "Beginner",
            interests: [],
            role: data.role || "learner",
            progress: freshProgress()
          });
          closeModal("loginModal");
          showToast("Signed in as " + appState.user.name);
          loginForm.reset();
        } catch (err) {
          showToast("Cannot reach backend server on port 8081.", "warm");
        }
      });
    }

    const registerForm = document.getElementById("registerForm");
    if (registerForm) {
      registerForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const nameInput = registerForm.querySelector("[name='fullName']");
        const emailInput = registerForm.querySelector("[name='email']");
        const passInput = registerForm.querySelector("[name='password']");
        const fullName = cleanText(nameInput.value);
        const email = emailInput.value.trim().toLowerCase();
        const password = passInput.value;
        const skill = registerForm.querySelector("[name='skill']").value;
        const interests = Array.from(registerForm.querySelectorAll("[name='interests']:checked")).map((c) => c.value);

        if (!NAME_RE.test(fullName)) return invalid("Name must be 2–50 characters: letters, spaces, . ' - only.", nameInput);
        if (!EMAIL_RE.test(email)) return invalid("Enter a valid email address.", emailInput);
        if (!PASSWORD_RE.test(password)) return invalid("Password needs 8+ characters with at least one letter and one number.", passInput);
        if (!interests.length) return invalid("Pick at least one interest.");

        try {
          const res = await fetch(`${API_AUTH}/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fullName,
              email,
              passwordHash: password,
              preferredLevel: skill,
              role: "learner"
            })
          });
          const data = await res.json();
          if (!res.ok) return invalid(data.error || "Could not create account.", emailInput);

          saveState(appState);
          startSession({
            userId: data.userId,
            name: data.fullName,
            email: data.email,
            skill: data.preferredLevel || skill,
            interests,
            role: data.role || "learner",
            progress: freshProgress()
          });
          closeModal("registerModal");
          showToast("Welcome to Hobbyvio, " + appState.user.name + "!");
          registerForm.reset();
        } catch (err) {
          showToast("Cannot reach backend server on port 8081.", "warm");
        }
      });
    }

    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        saveState(appState);
        appState.user = null;
        Object.assign(appState, freshProgress());
        saveState(appState);
        refreshAllUI();
        showToast("Signed out of demo session.", "warm");
        if (document.getElementById("adminEntryForm")) window.location.replace("index.html");
      });
    }
  }

  function initLoginGate() {
    document.addEventListener(
      "click",
      (e) => {
        const trigger = e.target.closest("[data-open-modal]");
        if (!trigger) return;
        const id = trigger.getAttribute("data-open-modal");
        if (LOGIN_REQUIRED_MODALS.includes(id) && !appState.user) {
          e.preventDefault();
          e.stopPropagation();
          requireLogin(id === "surveyModal" ? "take the survey" : id === "reviewModal" ? "write a review" : "edit your profile");
        }
      },
      true
    );
  }

  function initAdminGuard() {
    const isAdminPage = !!document.getElementById("adminEntryForm");
    if (isAdminPage && !isAdmin()) {
      document.body.style.display = "none";
      window.location.replace("index.html?admin=denied");
      return false;
    }
    return true;
  }

  /* ------------------------------------------------------------------------
4. Hobby Discovery Filters, Favourites, Workshops & Badges
     ------------------------------------------------------------------------ */
  function syncFavoriteButtons() {
    document.querySelectorAll("[data-fav-hobby]").forEach((btn) => {
      const hobbyName = btn.getAttribute("data-fav-hobby");
      const isFav = appState.favorites.includes(hobbyName);
      btn.classList.toggle("is-fav", isFav);
      btn.innerHTML = isFav ? "&#9829; Saved" : "&#9825; Save";
      btn.setAttribute("aria-pressed", String(isFav));
    });
    renderProfileFavorites();
  }

  function toggleFavorite(hobbyName) {
    if (!requireLogin("save hobbies")) return;
    const idx = appState.favorites.indexOf(hobbyName);
    if (idx >= 0) {
      appState.favorites.splice(idx, 1);
      showToast(hobbyName + " removed from favourites.", "warm");
    } else {
      appState.favorites.push(hobbyName);
      showToast(hobbyName + " saved to your favourites!");
    }
    saveState(appState);
    syncFavoriteButtons();
    updateAuthUI();
  }

  function renderProfileFavorites() {
    const container = document.getElementById("profileFavoritesList");
    if (!container) return;
    if (!appState.user) {
      container.innerHTML = `<div class="empty-state"><p>Sign in to see your saved hobbies.</p><button type="button" class="btn btn-primary btn-sm" data-open-modal="loginModal">Sign In</button></div>`;
      return;
    }
    if (!appState.favorites.length) {
      container.innerHTML = `<div class="empty-state"><p>You have not saved any hobbies yet.</p><a href="hobbies.html" class="btn btn-primary btn-sm">Explore Hobbies</a></div>`;
      return;
    }
    container.innerHTML = appState.favorites
      .map(
        (name) => `
      <div class="card">
        <div>
          <div class="card-top">
            <h3>${escapeHtml(name)}</h3>
            <span class="badge badge-sage">Saved</span>
          </div>
          <p>Continue your roadmap, watch curated tutorials, and track completed lessons.</p>
        </div>
        <div class="card-actions">
          <a href="learning.html" class="btn btn-primary btn-sm">Open Roadmap</a>
          <button type="button" class="btn btn-outline btn-sm" data-remove-fav="${escapeHtml(name)}">Remove</button>
        </div>
      </div>`
      )
      .join("");

    container.querySelectorAll("[data-remove-fav]").forEach((btn) => {
      btn.addEventListener("click", () => toggleFavorite(btn.getAttribute("data-remove-fav")));
    });
  }

  function renderProfileWorkshops() {
    const container = document.getElementById("profileWorkshopsList");
    if (!container) return;
    if (!appState.user) {
      container.innerHTML = `<div class="empty-state"><p>Sign in to see your reserved workshops.</p><button type="button" class="btn btn-primary btn-sm" data-open-modal="loginModal">Sign In</button></div>`;
      return;
    }
    if (!appState.registeredWorkshops.length) {
      container.innerHTML = `<div class="empty-state"><p>You haven't reserved any workshop seats yet.</p><a href="workshops.html" class="btn btn-primary btn-sm">Browse Workshops</a></div>`;
      return;
    }
    container.innerHTML = appState.registeredWorkshops
      .map(
        (title) => `
      <div class="card">
        <div>
          <div class="card-top">
            <h3>${escapeHtml(title)}</h3>
            <span class="badge badge-sage">Seat Reserved ✓</span>
          </div>
          <p>Your spot is confirmed in our database. Show your name at the venue check-in.</p>
        </div>
        <div class="card-actions">
          <a href="workshops.html" class="btn btn-outline btn-sm">View Workshops</a>
        </div>
      </div>`
      )
      .join("");
  }

  function renderProfileBadges() {
    const container = document.getElementById("profileBadgesList");
    if (!container) return;

    const pts = appState.points || 0;
    container.innerHTML = BADGE_DEFINITIONS.map((b) => {
      const unlocked = pts >= b.threshold;
      const pct = Math.min(100, Math.round((pts / b.threshold) * 100));
      return `
        <article class="card" style="${unlocked ? "" : "opacity:0.75;"}">
          <div>
            <div class="card-top">
              <div class="card-icon">${b.icon}</div>
              <span class="badge ${unlocked ? "badge-success" : "badge-sage"}">
                ${unlocked ? "&#10003; Unlocked" : `${pct}%`}
              </span>
            </div>
            <h3>${escapeHtml(b.name)}</h3>
            <p>${escapeHtml(b.desc)}</p>
            <div style="height:6px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-top:0.75rem;">
              <div style="height:100%;width:${pct}%;background:${unlocked ? "#16a34a" : "#f59e0b"};transition:width 0.3s ease;"></div>
            </div>
          </div>
          <div class="card-meta">
            <span>${unlocked ? "Earned!" : `${b.threshold - pts} more pts needed`}</span>
            <span>${Math.min(pts, b.threshold)} / ${b.threshold} pts</span>
          </div>
        </article>`;
    }).join("");
  }

  function initHobbyFilters() {
    const searchInput = document.getElementById("hobbySearch");
    const categorySelect = document.getElementById("hobbyCategoryFilter");
    const skillSelect = document.getElementById("hobbySkillFilter");
    const resetBtn = document.getElementById("resetHobbyFilters");
    const cards = document.querySelectorAll("[data-hobby-card]");
    const emptyNotice = document.getElementById("hobbyEmptyState");
    const countLabel = document.getElementById("hobbyResultCount");

    if (!cards.length) return;

    function applyFilter() {
      const query = (searchInput ? searchInput.value : "").trim().toLowerCase();
      const category = categorySelect ? categorySelect.value : "all";
      const skill = skillSelect ? skillSelect.value : "all";

      let visible = 0;
      cards.forEach((card) => {
        const title = (card.getAttribute("data-title") || "").toLowerCase();
        const desc = (card.getAttribute("data-desc") || "").toLowerCase();
        const cardCat = card.getAttribute("data-category") || "";
        const cardSkill = card.getAttribute("data-skill") || "";

        const matchQuery = !query || title.includes(query) || desc.includes(query) || cardCat.toLowerCase().includes(query);
        const matchCat = category === "all" || cardCat === category;
        const matchSkill = skill === "all" || cardSkill === skill;

        const show = matchQuery && matchCat && matchSkill;
        card.style.display = show ? "flex" : "none";
        if (show) visible++;
      });

      if (emptyNotice) emptyNotice.style.display = visible === 0 ? "block" : "none";
      if (countLabel) countLabel.textContent = `Showing ${visible} ${visible === 1 ? "hobby" : "hobbies"}`;
    }

    if (searchInput) searchInput.addEventListener("input", applyFilter);
    if (categorySelect) categorySelect.addEventListener("change", applyFilter);
    if (skillSelect) skillSelect.addEventListener("change", applyFilter);
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (searchInput) searchInput.value = "";
        if (categorySelect) categorySelect.value = "all";
        if (skillSelect) skillSelect.value = "all";
        applyFilter();
      });
    }
    applyFilter();
  }

  const HOBBY_ROADMAP_MAP = {
    "watercolor painting": "watercolor",
    "acoustic guitar": "guitar",
    "sourdough baking": "sourdough",
    "street & portrait photography": "photography",
    "hand-built pottery": "pottery",
    "manual pour-over coffee": "coffee"
  };

  const HOBBY_KEYWORD_FALLBACKS = [
    ["watercolor", "watercolor"],
    ["guitar", "guitar"],
    ["sourdough", "sourdough"],
    ["photography", "photography"],
    ["pottery", "pottery"],
    ["coffee", "coffee"],
    ["pour-over", "coffee"]
  ];

  function getRoadmapKeyForHobby(title, explicitKey) {
    if (explicitKey) return String(explicitKey).trim().toLowerCase();
    const normalized = cleanText(title).toLowerCase();
    if (HOBBY_ROADMAP_MAP[normalized]) return HOBBY_ROADMAP_MAP[normalized];
    const match = HOBBY_KEYWORD_FALLBACKS.find(([keyword]) => normalized.includes(keyword));
    return match ? match[1] : "watercolor";
  }

  function openHobbyDetailPopup(trigger) {
    const title = trigger.getAttribute("data-title") || "Hobby Overview";
    const category = trigger.getAttribute("data-category") || "General";
    const skill = trigger.getAttribute("data-skill") || "Beginner";
    const time = trigger.getAttribute("data-time") || "3-4 hrs / week";
    const desc = trigger.getAttribute("data-desc") || "";
    const gear = trigger.getAttribute("data-gear") || "Basic starter kit";
    const roadmapKey = getRoadmapKeyForHobby(title, trigger.getAttribute("data-roadmap"));

    const modalTitle = document.getElementById("hobbyModalTitle");
    const modalCat = document.getElementById("hobbyModalCategory");
    const modalSkill = document.getElementById("hobbyModalSkill");
    const modalTime = document.getElementById("hobbyModalTime");
    const modalDesc = document.getElementById("hobbyModalDesc");
    const modalGear = document.getElementById("hobbyModalGear");
    const modalFavBtn = document.getElementById("hobbyModalFavBtn");
    const modalRoadmapLink =
      document.getElementById("hobbyModalRoadmapLink") ||
      document.querySelector("#hobbyDetailModal a[href^='learning.html']");

    if (modalTitle) modalTitle.textContent = title;
    if (modalCat) modalCat.textContent = category;
    if (modalSkill) modalSkill.textContent = skill;
    if (modalTime) modalTime.textContent = time;
    if (modalDesc) modalDesc.textContent = desc;
    if (modalGear) {
      modalGear.innerHTML = gear
        .split("|")
        .map((item) => `<li>${escapeHtml(item.trim())}</li>`)
        .join("");
    }
    if (modalFavBtn) {
      modalFavBtn.setAttribute("data-fav-hobby", title);
      syncFavoriteButtons();
    }
    if (modalRoadmapLink) {
      modalRoadmapLink.href = `learning.html?hobby=${encodeURIComponent(roadmapKey)}`;
    }
    openModal("hobbyDetailModal");
  }

  /* ------------------------------------------------------------------------
5. Learning Roadmap, Lesson Tracking & Embedded YouTube Player
     ------------------------------------------------------------------------ */
  function completeLesson(id) {
    if (appState.completedLessons.includes(id)) return;
    appState.completedLessons.push(id);
    appState.points += 20;
    saveState(appState);
    updateAuthUI();
    renderProfileBadges();
    showToast("Lesson completed! +20 learning points.");
  }

  function uncompleteLesson(id) {
    if (!appState.completedLessons.includes(id)) return;
    appState.completedLessons = appState.completedLessons.filter((item) => item !== id);
    appState.points = Math.max(0, appState.points - 20);
    saveState(appState);
    updateAuthUI();
    renderProfileBadges();
  }

  function initLearningTracker() {
    const selector = document.getElementById("roadmapHobbySelect");
    const roadmapSections = document.querySelectorAll("[data-roadmap-group]");
    const checkboxes = document.querySelectorAll(".lesson-check[data-lesson-id]");

    if (!checkboxes.length && !roadmapSections.length) return;

    function refreshProgress() {
      checkboxes.forEach((cb) => {
        const id = cb.getAttribute("data-lesson-id");
        const checked = appState.completedLessons.includes(id);
        cb.checked = checked;
        const item = cb.closest(".lesson-item");
        if (item) item.classList.toggle("completed", checked);
      });

      const activeGroup = document.querySelector("[data-roadmap-group]:not([hidden])") || roadmapSections[0];
      if (activeGroup) {
        const groupChecks = activeGroup.querySelectorAll(".lesson-check[data-lesson-id]");
        const doneCount = Array.from(groupChecks).filter((c) => c.checked).length;
        const total = groupChecks.length || 1;
        const pct = Math.round((doneCount / total) * 100);

        const bar = document.getElementById("learningProgressBar");
        const label = document.getElementById("learningProgressText");
        if (bar) bar.style.width = pct + "%";
        if (label) label.textContent = `${doneCount} of ${total} lessons completed (${pct}%)`;
      }
    }
    refreshLearningUI = refreshProgress;

    checkboxes.forEach((cb) => {
      cb.addEventListener("change", () => {
        const id = cb.getAttribute("data-lesson-id");
        if (!appState.user) {
          cb.checked = false;
          requireLogin("track your lessons");
          return;
        }
        if (cb.checked) completeLesson(id);
        else uncompleteLesson(id);
        refreshProgress();
      });
    });

    function selectRoadmapGroup(val) {
      const normalized = String(val || "").trim().toLowerCase();
      const valid = Array.from(roadmapSections).some(
        (sec) => sec.getAttribute("data-roadmap-group") === normalized
      );
      const target = valid
        ? normalized
        : roadmapSections[0] && roadmapSections[0].getAttribute("data-roadmap-group");
      if (!target) return;
      if (selector && selector.value !== target) selector.value = target;
      roadmapSections.forEach((sec) => {
        sec.hidden = sec.getAttribute("data-roadmap-group") !== target;
      });
      refreshProgress();
    }

    if (selector) {
      selector.addEventListener("change", () => {
        selectRoadmapGroup(selector.value);
        if (window.history && history.replaceState) {
          const nextUrl = `${window.location.pathname}?hobby=${encodeURIComponent(selector.value)}`;
          history.replaceState(null, "", nextUrl);
        }
      });
    }

    const params = new URLSearchParams(window.location.search);
    const requestedHobby = params.get("hobby");
    if (requestedHobby) {
      selectRoadmapGroup(requestedHobby);
    } else if (selector) {
      selectRoadmapGroup(selector.value);
    } else {
      refreshProgress();
    }
  }

  function toYouTubeEmbedUrl(url) {
    if (!url) return "";
    const trimmed = String(url).trim();
    if (trimmed.includes("/embed/")) return trimmed;

    // 1. Check for YouTube playlist link (?list=PL...)
    const listMatch = trimmed.match(/[?&]list=([A-Za-z0-9_-]+)/);
    if (listMatch && listMatch[1]) {
      return `https://www.youtube-nocookie.com/embed/videoseries?list=${listMatch[1]}`;
    }

    // 2. Check for single video link (watch?v=... or youtu.be/...)
    const videoMatch = trimmed.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    if (videoMatch && videoMatch[1]) {
      return `https://www.youtube-nocookie.com/embed/${videoMatch[1]}?rel=0`;
    }

    return "";
  }

  function openTutorialPopup(trigger) {
    const title = trigger.getAttribute("data-tutorial-title") || "Curated Video Tutorial";
    const creator = trigger.getAttribute("data-tutorial-creator") || "Hobbyvio Curated";
    const duration = trigger.getAttribute("data-tutorial-duration") || "18 mins";
    const summary = trigger.getAttribute("data-tutorial-summary") || "";
    const lessonId = trigger.getAttribute("data-lesson-target") || "";
    const rawUrl = trigger.getAttribute("data-tutorial-url") || "";
    const embedUrl = toYouTubeEmbedUrl(rawUrl);

    const tTitle = document.getElementById("tutorialModalTitle");
    const tCreator = document.getElementById("tutorialModalCreator");
    const tDuration = document.getElementById("tutorialModalDuration");
    const tSummary = document.getElementById("tutorialModalSummary");
    const tCompleteBtn = document.getElementById("tutorialMarkCompleteBtn");
    const tFrame = document.getElementById("tutorialVideoFrame");
    const tWrap = document.getElementById("tutorialVideoWrap");

    if (tTitle) tTitle.textContent = title;
    if (tCreator) tCreator.textContent = creator;
    if (tDuration) tDuration.textContent = duration;
    if (tSummary) tSummary.textContent = summary;

    if (tFrame && tWrap) {
      if (embedUrl) {
        tFrame.src = embedUrl;
        tWrap.style.display = "block";
      } else {
        tFrame.src = "";
        tWrap.style.display = "none";
      }
    }

    if (tCompleteBtn) {
      tCompleteBtn.style.display = lessonId ? "inline-flex" : "none";
      tCompleteBtn.onclick = function () {
        if (!lessonId) return;
        if (!requireLogin("track your lessons")) return;
        if (appState.completedLessons.includes(lessonId)) {
          showToast("Lesson is already marked complete.");
        } else {
          const cb = document.querySelector(`.lesson-check[data-lesson-id="${cssEscape(lessonId)}"]`);
          if (cb) {
            cb.checked = true;
            cb.dispatchEvent(new Event("change"));
          } else {
            completeLesson(lessonId);
          }
        }
        closeModal("tutorialModal");
      };
    }

    openModal("tutorialModal");
  }

  /* ------------------------------------------------------------------------
5.5 Nearby Workshops & Stores (Auto-Geolocation + 5–10 km Haversine Filter)
     ------------------------------------------------------------------------ */
  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth radius in km
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function buildDirectionsUrl(destLat, destLng, label) {
    const dest = destLat && destLng ? `${destLat},${destLng}` : encodeURIComponent(label);
    if (userCoords) {
      return `https://www.google.com/maps/dir/?api=1&origin=${userCoords.lat},${userCoords.lng}&destination=${dest}&travelmode=driving`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(label)}`;
  }

  function applyRadiusFilter() {
    if (!userCoords) return;
    const radiusEl = document.getElementById("radiusSelect");
    const maxKm = radiusEl ? Number(radiusEl.value) : 10;
    const statusEl = document.getElementById("nearbyStatusText");

    let shown = 0;
    document.querySelectorAll("[data-geo-card]").forEach((card) => {
      const lat = parseFloat(card.getAttribute("data-lat"));
      const lng = parseFloat(card.getAttribute("data-lng"));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const km = haversineKm(userCoords.lat, userCoords.lng, lat, lng);
      const inRange = km <= maxKm;
      card.style.display = inRange ? "flex" : "none";
      if (inRange) shown++;

      let distBadge = card.querySelector(".distance-badge");
      if (!distBadge) {
        distBadge = document.createElement("span");
        distBadge.className = "badge badge-sage distance-badge";
        const top = card.querySelector(".card-top");
        if (top) top.appendChild(distBadge);
      }
      distBadge.textContent = `${km.toFixed(1)} km away`;
    });

    if (statusEl) {
      if (shown === 0 && userCoords) {
        const searchUrl = `https://www.google.com/maps/search/art+and+craft+stores+workshops/@${userCoords.lat},${userCoords.lng},13z`;
        statusEl.innerHTML = `No Hobbyvio-listed venues found within ${maxKm} km. <a href="${searchUrl}" target="_blank" rel="noopener noreferrer" style="font-weight:600;text-decoration:underline;">Search nearby on Google Maps &rarr;</a>`;
      } else {
        statusEl.textContent = `Showing ${shown} venue${shown === 1 ? "" : "s"} within ${maxKm === 999 ? "all areas" : maxKm + " km"} of your location.`;
      }
    }
  }

  function initNearbyFilter() {
    const btn = document.getElementById("findNearbyBtn");
    const radiusEl = document.getElementById("radiusSelect");
    const statusEl = document.getElementById("nearbyStatusText");
    if (!btn) return;

    btn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        if (statusEl) statusEl.textContent = "Geolocation is not supported by this browser.";
        return;
      }
      if (statusEl) statusEl.textContent = "Detecting your location...";
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          userCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          applyRadiusFilter();
          showToast("Filtered workshops & stores near your location!");
        },
        () => {
          if (statusEl) statusEl.textContent = "Location access denied. Please allow location permission in your browser.";
          showToast("Location permission denied.", "warm");
        }
      );
    });

    if (radiusEl) radiusEl.addEventListener("change", applyRadiusFilter);
  }

  async function loadDynamicWorkshopsAndStores() {
    const workshopsGrid = document.getElementById("workshopsGrid");
    const storesGrid = document.getElementById("storesGrid");
    if (!workshopsGrid && !storesGrid) return;

    try {
      const res = await fetch(`${API_BASE}/workshops`);
      if (!res.ok) return;
      const listings = await res.json();

      // Track titles already shown in hardcoded HTML so we don't duplicate them
      const existingTitles = new Set(
        Array.from(document.querySelectorAll("[data-workshop-title], [data-store-name]"))
          .map((el) => (el.getAttribute("data-workshop-title") || el.getAttribute("data-store-name") || "").trim().toLowerCase())
      );

      listings.forEach((item) => {
        const title = cleanText(item.title);
        if (!title || existingTitles.has(title.toLowerCase()) || item.isActive === false) return;

        const isStore = String(item.listingType || "").toLowerCase().includes("store");
        const location = cleanText(item.addressOrLocation || "Pune");
        const schedule = cleanText(item.scheduleInfo || "Upcoming");
        const fee = cleanText(item.feeOrContact || "Check details");

        const card = document.createElement("article");
        card.className = "card";

        if (isStore && storesGrid) {
          card.innerHTML = `
            <div>
              <div class="card-top">
                <div class="card-icon">&#127978;</div>
                <span class="badge badge-sage">Local Store</span>
              </div>
              <h3>${escapeHtml(title)}</h3>
              <p>Newly added local hobby supply store from the database.</p>
              <div class="card-meta"><span>${escapeHtml(location)}</span></div>
            </div>
            <div class="card-actions">
              <button type="button" class="btn btn-outline btn-sm btn-block"
                data-open-store
                data-store-name="${escapeHtml(title)}"
                data-store-area="${escapeHtml(location)}"
                data-store-hours="${escapeHtml(schedule)}"
                data-store-specialty="Hobby &amp; Craft Supplies"
                data-store-contact="${escapeHtml(fee)}"
              >Store Details &amp; Contact</button>
            </div>`;
          storesGrid.appendChild(card);
        } else if (workshopsGrid) {
          const seatsText = item.seatsLeft != null ? `${item.seatsLeft} Seats Left` : "Open";
          card.innerHTML = `
            <div>
              <div class="card-top">
                <span class="badge badge-warm">Workshop</span>
                <span class="badge badge-neutral">${escapeHtml(seatsText)}</span>
              </div>
              <h3>${escapeHtml(title)}</h3>
              <p>Newly added community workshop managed via the Admin Dashboard.</p>
              <div class="card-meta"><span>${escapeHtml(schedule)}</span><span>• ${escapeHtml(location)}</span></div>
            </div>
            <div class="card-actions">
              <strong>${escapeHtml(fee)}</strong>
              <button type="button" class="btn btn-primary btn-sm"
                data-open-workshop
                data-listing-id="${escapeHtml(item.listingId || "")}"
                data-workshop-title="${escapeHtml(title)}"
                data-workshop-host="Hobbyvio Mentor"
                data-workshop-schedule="${escapeHtml(schedule)}"
                data-workshop-location="${escapeHtml(location)}"
                data-workshop-fee="${escapeHtml(fee)}"
              >Reserve Seat</button>
            </div>`;
          workshopsGrid.appendChild(card);
        }
      });

      updateSeatBadges();
    } catch (err) {
      console.warn("Could not load dynamic workshops from backend:", err);
    }
  }

  /* ------------------------------------------------------------------------
6. Challenges, Workshops, Stores, Surveys & Reviews
     ------------------------------------------------------------------------ */
  function openChallengePopup(trigger) {
    const title = trigger.getAttribute("data-challenge-title") || "Hobby Challenge";
    const reward = trigger.getAttribute("data-challenge-reward") || "150 pts";
    const duration = trigger.getAttribute("data-challenge-duration") || "14 Days";
    const rules = trigger.getAttribute("data-challenge-rules") || "";

    document.getElementById("challengeModalTitle").textContent = title;
    document.getElementById("challengeModalReward").textContent = reward;
    document.getElementById("challengeModalDuration").textContent = duration;
    document.getElementById("challengeModalRules").textContent = rules;

    // Render interactive checklist
    const checklistEl = document.getElementById("challengeChecklist");
    const proofInput = document.getElementById("challengeProofInput");
    if (proofInput) proofInput.value = "";

    if (checklistEl) {
      if (!appState.challengeTasks) appState.challengeTasks = {};
      const savedTasks = appState.challengeTasks[title] || [];
      const tasks = CHALLENGE_TASKS[title] || [
        "Complete one 15-minute focused practice session.",
        "Note one thing you improved today.",
        "Log your milestone below to earn +25 points."
      ];

      checklistEl.innerHTML = tasks
        .map((task, idx) => {
          const isChecked = savedTasks.includes(idx);
          return `
            <label class="checkbox-item" style="align-items:flex-start;">
              <input type="checkbox" data-challenge-task="${idx}" ${isChecked ? "checked" : ""} style="margin-top:0.2rem;" />
              <span style="${isChecked ? "text-decoration:line-through;color:var(--text-muted);" : ""}">${escapeHtml(task)}</span>
            </label>`;
        })
        .join("");

      checklistEl.querySelectorAll("[data-challenge-task]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const idx = Number(cb.getAttribute("data-challenge-task"));
          if (!appState.challengeTasks[title]) appState.challengeTasks[title] = [];
          const list = appState.challengeTasks[title];
          if (cb.checked && !list.includes(idx)) list.push(idx);
          if (!cb.checked) appState.challengeTasks[title] = list.filter((i) => i !== idx);
          saveState(appState);

          const span = cb.nextElementSibling;
          if (span) {
            span.style.textDecoration = cb.checked ? "line-through" : "none";
            span.style.color = cb.checked ? "var(--text-muted)" : "";
          }

          // If user unchecks ALL tasks, reset today's milestone state so the button goes back
          if (appState.challengeTasks[title].length === 0 && appState.milestones[title] === today()) {
            delete appState.milestones[title];
            saveState(appState);
            const joinBtnEl = document.getElementById("joinChallengeBtn");
            if (joinBtnEl) {
              joinBtnEl.textContent = appState.joinedChallenges.includes(title)
                ? "Joined (Log Milestone +25 pts)"
                : "Join Challenge";
            }
          }
        });
      });
    }

    const joinBtn = document.getElementById("joinChallengeBtn");
    const joined = appState.joinedChallenges.includes(title);
    const loggedToday = appState.milestones[title] === today();
    joinBtn.textContent = !joined
      ? "Join Challenge"
      : loggedToday
      ? "Milestone logged today ✓"
      : "Joined (Log Milestone +25 pts)";

    joinBtn.onclick = function () {
      if (!requireLogin("join challenges")) return;
      const note = proofInput ? cleanText(proofInput.value) : "";

      if (!appState.joinedChallenges.includes(title)) {
        appState.joinedChallenges.push(title);
        appState.points += 50;
        showToast(
          note
            ? `Joined "${title}" — logged: "${note}" (+50 pts)`
            : `Joined "${title}"! +50 bonus points.`,
          "gold"
        );
      } else if (appState.milestones[title] === today()) {
        showToast("You already logged a milestone today. Come back tomorrow!", "warm");
        return;
      } else {
        appState.milestones[title] = today();
        appState.points += 25;
        showToast(
          note
            ? `Milestone logged: "${note}" (+25 pts)`
            : `Progress logged for "${title}"! +25 points.`,
          "gold"
        );
      }
      if (proofInput) proofInput.value = "";
      saveState(appState);
      updateAuthUI();
      renderProfileBadges();
      closeModal("challengeModal");
    };

    openModal("challengeModal");
  }

  function seatBadgeFor(trigger) {
    const card = trigger.closest(".card");
    if (!card) return null;
    return (
      Array.from(card.querySelectorAll(".badge")).find(
        (b) => b.dataset.baseSeats !== undefined || /seats?\s+left/i.test(b.textContent)
      ) || null
    );
  }

  function seatsLeftFor(trigger) {
    const badge = seatBadgeFor(trigger);
    if (!badge) return Infinity;
    if (badge.dataset.baseSeats === undefined) {
      const n = parseInt(badge.textContent, 10);
      badge.dataset.baseSeats = String(Number.isFinite(n) ? n : 0);
    }
    const title = trigger.getAttribute("data-workshop-title") || "";
    return Math.max(0, Number(badge.dataset.baseSeats) - (appState.seatsTaken[title] || 0));
  }

  function updateSeatBadges() {
    document.querySelectorAll("[data-open-workshop]").forEach((trigger) => {
      const badge = seatBadgeFor(trigger);
      if (!badge) return;
      const left = seatsLeftFor(trigger);
      badge.textContent = left <= 0 ? "Fully Booked" : `${left} Seat${left === 1 ? "" : "s"} Left`;
    });
  }

  function openWorkshopPopup(trigger) {
    if (!requireLogin("reserve a workshop seat")) return;

    const title = trigger.getAttribute("data-workshop-title") || "Workshop Registration";
    const host = trigger.getAttribute("data-workshop-host") || "Studio Mentor";
    const schedule = trigger.getAttribute("data-workshop-schedule") || "Saturday, 10:00 AM";
    const location = trigger.getAttribute("data-workshop-location") || "Pune Craft Studio";
    const fee = trigger.getAttribute("data-workshop-fee") || "Free";

    if (appState.registeredWorkshops.includes(title)) {
      showToast("You are already registered for this workshop.", "warm");
      return;
    }
    if (seatsLeftFor(trigger) <= 0) {
      showToast("Sorry, this workshop is fully booked.", "warm");
      return;
    }

    currentWorkshopTrigger = trigger;
    document.getElementById("workshopModalTitle").textContent = title;
    document.getElementById("workshopModalHost").textContent = host;
    document.getElementById("workshopModalSchedule").textContent = schedule;
    document.getElementById("workshopModalLocation").textContent = location;
    document.getElementById("workshopModalFee").textContent = fee;

    const wsCard = trigger.closest("[data-geo-card]");
    const wsMapLink = document.getElementById("workshopMapLink");
    if (wsMapLink) {
      wsMapLink.href = buildDirectionsUrl(
        wsCard ? wsCard.getAttribute("data-lat") : "",
        wsCard ? wsCard.getAttribute("data-lng") : "",
        location
      );
    }

    const hiddenTitle = document.getElementById("workshopFormTarget");
    if (hiddenTitle) hiddenTitle.value = title;

    const nameInput = document.getElementById("wsName");
    const emailInput = document.getElementById("wsEmail");
    if (nameInput) nameInput.value = appState.user.name;
    if (emailInput) emailInput.value = appState.user.email;

    openModal("workshopModal");
  }

  function openStorePopup(trigger) {
    const name = trigger.getAttribute("data-store-name") || "Local Hobby Store";
    const area = trigger.getAttribute("data-store-area") || "City Center";
    const hours = trigger.getAttribute("data-store-hours") || "10:00 AM - 8:30 PM";
    const specialty = trigger.getAttribute("data-store-specialty") || "Art & Craft Supplies";
    const contact = trigger.getAttribute("data-store-contact") || "+91 98000 00000";

    document.getElementById("storeModalTitle").textContent = name;
    document.getElementById("storeModalArea").textContent = area;
    document.getElementById("storeModalHours").textContent = hours;
    document.getElementById("storeModalSpecialty").textContent = specialty;
    document.getElementById("storeModalContact").textContent = contact;

    const stCard = trigger.closest("[data-geo-card]");
    const stMapLink = document.getElementById("storeMapLink");
    if (stMapLink) {
      stMapLink.href = buildDirectionsUrl(
        stCard ? stCard.getAttribute("data-lat") : "",
        stCard ? stCard.getAttribute("data-lng") : "",
        `${name}, ${area}`
      );
    }

    openModal("storeModal");
  }

  async function renderReviews() {
    const feedList = document.getElementById("recentReviewsList");
    if (!feedList) return;

    try {
      const res = await fetch(`${API_BASE}/reviews`);
      if (!res.ok) return;
      const reviews = await res.json();

      feedList.querySelectorAll("[data-user-review]").forEach((el) => el.remove());

      reviews
        .slice()
        .reverse()
        .forEach((r) => {
          const author = r.user && r.user.fullName ? r.user.fullName : "Learner";
          const dateText = r.createdAt
            ? new Date(r.createdAt).toLocaleDateString()
            : "Recently";
          const item = document.createElement("div");
          item.className = "card";
          item.setAttribute("data-user-review", "true");
          item.innerHTML = `
            <div>
              <div class="card-top">
                <h3>${escapeHtml(r.topicTitle || "Feedback")}</h3>
                <span class="badge badge-gold">${escapeHtml(String(r.rating || 5))} / 5 &#9733;</span>
              </div>
              <p>${escapeHtml(r.comment || r.notes || "")}</p>
            </div>
            <div class="card-meta"><span>By ${escapeHtml(author)}</span><span>${escapeHtml(dateText)}</span></div>`;
          feedList.prepend(item);
        });
    } catch (err) {
      console.warn("Could not load reviews from backend:", err);
    }
  }

  function initModule4Forms() {
    const workshopForm = document.getElementById("workshopRegForm");
    if (workshopForm) {
      workshopForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!requireLogin("reserve a workshop seat")) return;

        const nameInput = document.getElementById("wsName");
        const emailInput = document.getElementById("wsEmail");
        const name = cleanText(nameInput.value);
        const email = emailInput.value.trim().toLowerCase();
        const title = (document.getElementById("workshopFormTarget") || {}).value || "";
        const listingId = Number(
          (currentWorkshopTrigger && currentWorkshopTrigger.getAttribute("data-listing-id")) || 1
        );

        if (!NAME_RE.test(name)) return invalid("Enter a valid full name (letters only).", nameInput);
        if (!EMAIL_RE.test(email)) return invalid("Enter a valid contact email.", emailInput);
        if (!title) return invalid("Please choose a workshop first.");

        try {
          const res = await fetch(`${API_BASE}/workshops/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: appState.user.userId,
              listingId: listingId
            })
          });
          const data = await res.json();
          if (!res.ok) return invalid(data.error || "Could not register for this workshop.");

          appState.registeredWorkshops.push(title);
          appState.seatsTaken[title] = (appState.seatsTaken[title] || 0) + 1;
          saveState(appState);
          updateSeatBadges();
          renderProfileWorkshops();
          closeModal("workshopModal");
          showToast("Seat reserved for " + title + " & saved to MySQL!");
          workshopForm.reset();
        } catch (err) {
          showToast("Cannot reach backend server on port 8081.", "warm");
        }
      });
    }

    const surveyForm = document.getElementById("surveyForm");
    if (surveyForm) {
      surveyForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!requireLogin("take the survey")) return;

        const notesInput = surveyForm.querySelector("[name='surveyNotes']");
        const notes = cleanText(notesInput ? notesInput.value : "");
        if (notes.length > 300) return invalid("Suggestion must be 300 characters or fewer.", notesInput);
        if (appState.surveyDone) {
          closeModal("surveyModal");
          showToast("You have already completed the survey. Thank you!", "warm");
          surveyForm.reset();
          return;
        }

        try {
          const res = await fetch(`${API_BASE}/reviews`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              topicTitle: "Learner Survey Response",
              rating: 5,
              comment: notes || "Completed the learner preference survey.",
              hobbyId: 1,
              user: { userId: appState.user.userId || 1 }
            })
          });

          if (!res.ok) return invalid("Backend rejected the survey. Check Eclipse console.");

          appState.surveyDone = true;
          appState.points += 30;
          saveState(appState);
          await renderReviews();
          updateAuthUI();
          renderProfileBadges();
          closeModal("surveyModal");
          showToast("Thank you! Survey saved to MySQL (+30 points).", "gold");
          surveyForm.reset();
        } catch (err) {
          showToast("Cannot reach backend server on port 8081.", "warm");
        }
      });
    }

    const starBtns = document.querySelectorAll("#reviewStarPicker .star-btn");
    const ratingInput = document.getElementById("reviewRatingValue");
    function paintStars(val) {
      starBtns.forEach((s) => s.classList.toggle("active", Number(s.getAttribute("data-star")) <= val));
    }
    if (starBtns.length && ratingInput) {
      starBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = Number(btn.getAttribute("data-star"));
          ratingInput.value = String(val);
          paintStars(val);
        });
      });
    }

    const reviewForm = document.getElementById("reviewForm");
    if (reviewForm) {
      reviewForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!requireLogin("write a review")) return;

        const topicSelect = reviewForm.querySelector("[name='reviewTopic']");
        const commentInput = reviewForm.querySelector("[name='reviewComment']");
        const topic = topicSelect.value;
        const rating = Number((ratingInput && ratingInput.value) || 5);
        const comment = cleanText(commentInput.value);

        if (!topic) return invalid("Choose what you are reviewing.", topicSelect);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) return invalid("Pick a rating from 1 to 5 stars.");
        if (comment.length < 10) return invalid("Please write at least 10 characters.", commentInput);
        if (comment.length > 500) return invalid("Review must be 500 characters or fewer.", commentInput);

        try {
          const res = await fetch(`${API_BASE}/reviews`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              topicTitle: topic,
              rating,
              comment,
              hobbyId: 1,
              user: { userId: appState.user.userId || 1 }
            })
          });

          if (!res.ok) return invalid("Backend rejected the review. Check Eclipse console.");

          await renderReviews();
          updateAuthUI();
          closeModal("reviewModal");
          showToast("Feedback published to database!");
          reviewForm.reset();
          if (ratingInput) ratingInput.value = "5";
          paintStars(5);
        } catch (err) {
          showToast("Cannot reach backend server on port 8081.", "warm");
        }
      });
    }
  }

  /* ------------------------------------------------------------------------
7. Profile Edit Popup (persisted to MySQL via PUT /api/admin/users/{id})
     ------------------------------------------------------------------------ */
  function initProfileEdit() {
    const editForm = document.getElementById("editProfileForm");
    if (!editForm) return;

    document.addEventListener("click", (e) => {
      if (!e.target.closest('[data-open-modal="editProfileModal"]') || !appState.user) return;
      editForm.querySelector("[name='displayName']").value = appState.user.name;
      editForm.querySelector("[name='displayEmail']").value = appState.user.email;
      editForm.querySelector("[name='skillLevel']").value = appState.user.skill || "Beginner";
    });

    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!requireLogin("edit your profile")) return;

      const nameInput = editForm.querySelector("[name='displayName']");
      const emailInput = editForm.querySelector("[name='displayEmail']");
      const name = cleanText(nameInput.value);
      const email = emailInput.value.trim().toLowerCase();
      const skill = editForm.querySelector("[name='skillLevel']").value;

      if (!NAME_RE.test(name)) return invalid("Name must be 2–50 characters: letters, spaces, . ' - only.", nameInput);
      if (!EMAIL_RE.test(email)) return invalid("Enter a valid email address.", emailInput);
      if (!["Beginner", "Intermediate", "Advanced"].includes(skill)) return invalid("Choose a valid skill level.");

      const userId = appState.user.userId;
      if (!userId) return invalid("Please sign out and sign back in to sync your account ID.");

      try {
        const res = await fetch(`${API_ADMIN}/users/${userId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: name,
            email: email,
            preferredLevel: skill.toLowerCase(),
            role: appState.user.role || "learner",
            isActive: true
          })
        });

        if (!res.ok) return invalid("Backend rejected the profile update. Check Eclipse console.");

        appState.user = { ...appState.user, name, email, skill };
        saveState(appState);
        updateAuthUI();
        closeModal("editProfileModal");
        showToast("Profile updated in MySQL!");
      } catch (err) {
        showToast("Cannot reach backend server on port 8081.", "warm");
      }
    });
  }

  /* ------------------------------------------------------------------------
8. Administration Tabs & Popups (admin role only — Full CRUD with PUT)
     ------------------------------------------------------------------------ */
  function initTabs() {
    document.querySelectorAll("[data-tabs-root]").forEach((root) => {
      const buttons = root.querySelectorAll(".tab-btn[data-tab]");
      const panels = root.querySelectorAll(".tab-panel[data-tab-panel]");
      buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
          const target = btn.getAttribute("data-tab");
          buttons.forEach((b) => b.classList.toggle("active", b === btn));
          panels.forEach((p) => p.classList.toggle("active", p.getAttribute("data-tab-panel") === target));
        });
      });
    });
  }

  const ADMIN_FIELD_LABELS = {
    adminUsersTable: "Role / Interests",
    adminHobbiesTable: "Category",
    adminResourcesTable: "Hobby / Type",
    adminListingsTable: "Type & Area",
    adminFeedbackTable: "Submitted By"
  };

  function initAdminDashboard() {
    const adminForm = document.getElementById("adminEntryForm");
    const adminModalTitle = document.getElementById("adminFormModalTitle");
    const adminTargetTable = document.getElementById("adminTargetTable");
    if (!adminForm) return;

    let editingRecord = null;

    async function loadAdminStats() {
      try {
        const res = await fetch(`${API_ADMIN}/stats`);
        if (!res.ok) return;
        const stats = await res.json();
        const cards = document.querySelectorAll(".stat-card .stat-value");
        if (cards[0] && stats.registeredLearners != null) cards[0].textContent = stats.registeredLearners;
        if (cards[1] && stats.hobbyCategories != null) cards[1].textContent = stats.hobbyCategories;
        if (cards[2] && stats.workshopsAndStores != null) cards[2].textContent = stats.workshopsAndStores;
        if (cards[3] && stats.surveysAndReviews != null) cards[3].textContent = stats.surveysAndReviews;
      } catch (err) {
        console.warn("Could not load admin stats:", err);
      }
    }

    function makeRow(id, endpoint, col1, col2, status, note) {
      const tr = document.createElement("tr");
      tr.dataset.id = id;
      tr.dataset.endpoint = endpoint;
      tr.dataset.col1 = col1;
      tr.dataset.col2 = col2;
      tr.dataset.status = status;
      tr.innerHTML = `
        <td><strong>${escapeHtml(col1)}</strong></td>
        <td>${escapeHtml(col2)}</td>
        <td><span class="badge badge-sage">${escapeHtml(status)}</span></td>
        <td>
          <button type="button" class="btn btn-outline btn-sm" data-admin-view="${escapeHtml(col1)}" data-admin-note="${escapeHtml(note)}">Inspect</button>
          <button type="button" class="btn btn-outline btn-sm" data-admin-edit>Edit</button>
          <button type="button" class="btn btn-danger btn-sm" data-admin-delete>Remove</button>
        </td>`;
      return tr;
    }

    async function loadAllTables() {
      try {
        const uRes = await fetch(`${API_ADMIN}/users`);
        if (uRes.ok) {
          const users = await uRes.json();
          const tbody = document.querySelector("#adminUsersTable tbody");
          if (tbody) {
            tbody.innerHTML = "";
            users.forEach((u) => {
              tbody.appendChild(
                makeRow(
                  u.userId || u.id,
                  "users",
                  u.fullName || u.email,
                  `${u.role || "learner"} • ${u.preferredLevel || "Beginner"}`,
                  u.isActive === false ? "Inactive" : "Active",
                  `Email: ${u.email} | Role: ${u.role || "learner"}`
                )
              );
            });
          }
        }

        const hRes = await fetch(`${API_ADMIN}/hobbies`);
        if (hRes.ok) {
          const hobbies = await hRes.json();
          const tbody = document.querySelector("#adminHobbiesTable tbody");
          if (tbody) {
            tbody.innerHTML = "";
            hobbies.forEach((h) => {
              const cat = h.category ? (h.category.categoryName || h.category.name || h.category) : "General";
              tbody.appendChild(
                makeRow(
                  h.hobbyId || h.id,
                  "hobbies",
                  h.title,
                  cat,
                  h.isActive === false ? "Draft" : "Published",
                  `Skill Level: ${h.skillLevel || "Beginner"} | ${h.description || ""}`
                )
              );
            });
          }
        }

        const lRes = await fetch(`${API_ADMIN}/lessons`);
        if (lRes.ok) {
          const lessons = await lRes.json();
          const tbody = document.querySelector("#adminResourcesTable tbody");
          if (tbody) {
            tbody.innerHTML = "";
            lessons.forEach((l) => {
              tbody.appendChild(
                makeRow(
                  l.lessonId || l.id,
                  "lessons",
                  l.lessonTitle || l.title,
                  `${l.durationMinutes || 15} mins • +${l.pointsReward || 20} pts`,
                  "Active",
                  l.description || l.tutorialUrl || "Curated learning resource"
                )
              );
            });
          }
        }

        const wRes = await fetch(`${API_ADMIN}/workshops-stores`);
        if (wRes.ok) {
          const listings = await wRes.json();
          const tbody = document.querySelector("#adminListingsTable tbody");
          if (tbody) {
            tbody.innerHTML = "";
            listings.forEach((w) => {
              tbody.appendChild(
                makeRow(
                  w.listingId || w.id,
                  "workshops-stores",
                  w.title,
                  `${w.listingType || "Workshop"} • ${w.addressOrLocation || "Pune"}`,
                  w.isActive === false ? "Draft" : "Upcoming",
                  `${w.scheduleInfo || ""} | Fee/Contact: ${w.feeOrContact || ""}`
                )
              );
            });
          }
        }

        const rRes = await fetch(`${API_ADMIN}/reviews`);
        if (rRes.ok) {
          const reviews = await rRes.json();
          const tbody = document.querySelector("#adminFeedbackTable tbody");
          if (tbody) {
            tbody.innerHTML = "";
            reviews.forEach((r) => {
              const author = r.user && r.user.fullName ? r.user.fullName : "Learner";
              tbody.appendChild(
                makeRow(
                  r.reviewId || r.id,
                  "reviews",
                  r.topicTitle || "Feedback",
                  author,
                  r.rating ? `${r.rating} / 5 Review` : "Survey",
                  r.comment || ""
                )
              );
            });
          }
        }
      } catch (err) {
        console.error("loadAllTables error:", err);
        showToast("Could not load admin tables from backend (port 8081).", "warm");
      }
    }

    document.querySelectorAll("[data-admin-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!isAdmin()) return;
        editingRecord = null;
        adminForm.reset();
        const type = btn.getAttribute("data-admin-add");
        const tableId = btn.getAttribute("data-table-id") || "";
        if (adminModalTitle) adminModalTitle.textContent = "Add New " + type;
        if (adminTargetTable) adminTargetTable.value = tableId;
        const label = document.querySelector("label[for='entryCategory']");
        if (label && ADMIN_FIELD_LABELS[tableId]) label.textContent = ADMIN_FIELD_LABELS[tableId];
        openModal("adminFormModal");
      });
    });

    adminForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isAdmin()) return invalid("Admin access only.");

      const titleInput = adminForm.querySelector("[name='entryName']");
      const categoryInput = adminForm.querySelector("[name='entryCategory']");
      const title = cleanText(titleInput.value);
      const category = cleanText(categoryInput.value);
      const status = adminForm.querySelector("[name='entryStatus']").value;
      const tableId = adminTargetTable ? adminTargetTable.value : "";

      if (title.length < 2 || title.length > 80) return invalid("Title must be 2–80 characters.", titleInput);
      if (category.length < 2 || category.length > 60) return invalid("Category / details must be 2–60 characters.", categoryInput);

      let endpoint = "";
      let payload = {};

      if (tableId === "adminUsersTable") {
        endpoint = "users";
        payload = { fullName: title, email: `${title.toLowerCase().replace(/\s+/g, "")}@hobbyvio.com`, role: "learner", preferredLevel: category, isActive: status !== "Draft" };
      } else if (tableId === "adminHobbiesTable") {
        endpoint = "hobbies";
        payload = { title, description: category, skillLevel: "Beginner", isActive: status !== "Draft" };
      } else if (tableId === "adminResourcesTable") {
        endpoint = "lessons";
        payload = { lessonTitle: title, description: category, durationMinutes: 15, pointsReward: 20 };
      } else if (tableId === "adminListingsTable") {
        endpoint = "workshops-stores";
        const isStore = category.toLowerCase().includes("store");
        payload = {
          title,
          description: category,
          listingType: isStore ? "Store" : "Workshop",
          addressOrLocation: category,
          scheduleInfo: isStore ? "10:00 AM - 8:30 PM" : "Upcoming",
          feeOrContact: isStore ? "Contact Venue" : "Free / Contact Venue",
          seatsLeft: isStore ? 0 : 10,
          hobbyId: 2,
          isActive: status !== "Draft"
        };
      } else if (tableId === "adminFeedbackTable") {
        endpoint = "reviews";
        payload = {
          topicTitle: title,
          rating: 5,
          comment: category,
          hobbyId: 1,
          user: { userId: appState.user.userId || 1 }
        };
      }

      if (!endpoint) return invalid("Could not match this table to an API endpoint.");

      const isEdit = !!(editingRecord && editingRecord.id);
      const url = isEdit ? `${API_ADMIN}/${endpoint}/${editingRecord.id}` : `${API_ADMIN}/${endpoint}`;
      const method = isEdit ? "PUT" : "POST";

      try {
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) return invalid("Backend rejected the request. Check Eclipse console.");

        editingRecord = null;
        closeModal("adminFormModal");
        showToast(isEdit ? "Record updated in MySQL!" : "Record saved to MySQL!");
        adminForm.reset();
        loadAdminStats();
        loadAllTables();
      } catch (err) {
        showToast("Cannot reach backend server on port 8081.", "warm");
      }
    });

    let pendingRowToDelete = null;
    document.addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-admin-delete]");
      if (delBtn) {
        if (!isAdmin()) return;
        pendingRowToDelete = delBtn.closest("tr");
        const firstCell = pendingRowToDelete ? pendingRowToDelete.querySelector("td") : null;
        const label = firstCell ? firstCell.textContent.trim() : "this item";
        const msgEl = document.getElementById("confirmDeleteMessage");
        if (msgEl) msgEl.textContent = `Are you sure you want to remove "${label}" from the database?`;
        openModal("confirmDeleteModal");
      }

      const editBtn = e.target.closest("[data-admin-edit]");
      if (editBtn) {
        if (!isAdmin()) return;
        const row = editBtn.closest("tr");
        const table = row ? row.closest("table") : null;
        if (!row || !table) return;

        const tableId = table.id;
        editingRecord = { id: row.dataset.id, endpoint: row.dataset.endpoint, tableId };

        if (adminModalTitle) adminModalTitle.textContent = "Edit Entry";
        if (adminTargetTable) adminTargetTable.value = tableId;
        const label = document.querySelector("label[for='entryCategory']");
        if (label && ADMIN_FIELD_LABELS[tableId]) label.textContent = ADMIN_FIELD_LABELS[tableId];

        const titleInput = adminForm.querySelector("[name='entryName']");
        const categoryInput = adminForm.querySelector("[name='entryCategory']");
        if (titleInput) titleInput.value = row.dataset.col1 || "";
        if (categoryInput) categoryInput.value = row.dataset.col2 || "";

        openModal("adminFormModal");
      }

      const viewBtn = e.target.closest("[data-admin-view]");
      if (viewBtn) {
        const title = viewBtn.getAttribute("data-admin-view");
        const detailBody = document.getElementById("adminDetailText");
        const detailTitle = document.getElementById("adminDetailTitle");
        if (detailTitle) detailTitle.textContent = title;
        if (detailBody) detailBody.textContent = viewBtn.getAttribute("data-admin-note") || "";
        openModal("adminDetailModal");
      }
    });

    const confirmBtn = document.getElementById("confirmDeleteBtn");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", async () => {
        if (pendingRowToDelete && isAdmin()) {
          const id = pendingRowToDelete.dataset.id;
          const endpoint = pendingRowToDelete.dataset.endpoint;
          if (id && endpoint) {
            try {
              const res = await fetch(`${API_ADMIN}/${endpoint}/${id}`, { method: "DELETE" });
              if (!res.ok) {
                showToast("Failed to delete from database.", "warm");
                closeModal("confirmDeleteModal");
                return;
              }
            } catch (err) {
              showToast("Cannot reach backend server on port 8081.", "warm");
              closeModal("confirmDeleteModal");
              return;
            }
          }
          pendingRowToDelete.remove();
          pendingRowToDelete = null;
          loadAdminStats();
          showToast("Entry removed from MySQL.", "warm");
        }
        closeModal("confirmDeleteModal");
      });
    }

    loadAdminStats();
    loadAllTables();
  }

  /* ------------------------------------------------------------------------
9. Global Click Bindings & Initialization
     ------------------------------------------------------------------------ */
  function initGlobalPopups() {
    document.addEventListener("click", (e) => {
      const openTrigger = e.target.closest("[data-open-modal]");
      if (openTrigger) {
        e.preventDefault();
        openModal(openTrigger.getAttribute("data-open-modal"));
        return;
      }

      const closeTrigger = e.target.closest("[data-close-modal]");
      if (closeTrigger) {
        e.preventDefault();
        const targetId = closeTrigger.getAttribute("data-close-modal");
        if (targetId) {
          closeModal(targetId);
        } else {
          const parentModal = closeTrigger.closest(".modal-overlay");
          if (parentModal) closeModal(parentModal);
        }
        return;
      }

      if (e.target.classList.contains("modal-overlay")) {
        closeModal(e.target);
        return;
      }

      const switchTrigger = e.target.closest("[data-switch-modal]");
      if (switchTrigger) {
        e.preventDefault();
        closeAllModals();
        openModal(switchTrigger.getAttribute("data-switch-modal"));
        return;
      }

      const favTrigger = e.target.closest("[data-fav-hobby]");
      if (favTrigger) {
        e.preventDefault();
        toggleFavorite(favTrigger.getAttribute("data-fav-hobby"));
        return;
      }

      const hobbyTrigger = e.target.closest("[data-open-hobby]");
      if (hobbyTrigger) {
        e.preventDefault();
        openHobbyDetailPopup(hobbyTrigger);
        return;
      }

      const tutTrigger = e.target.closest("[data-open-tutorial]");
      if (tutTrigger) {
        e.preventDefault();
        openTutorialPopup(tutTrigger);
        return;
      }

      const chalTrigger = e.target.closest("[data-open-challenge]");
      if (chalTrigger) {
        e.preventDefault();
        openChallengePopup(chalTrigger);
        return;
      }

      const workTrigger = e.target.closest("[data-open-workshop]");
      if (workTrigger) {
        e.preventDefault();
        openWorkshopPopup(workTrigger);
        return;
      }

      const storeTrigger = e.target.closest("[data-open-store]");
      if (storeTrigger) {
        e.preventDefault();
        openStorePopup(storeTrigger);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllModals();
    });
  }

  function initFaqAccordion() {
    document.querySelectorAll(".faq-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".faq-item");
        if (!item) return;
        const isOpen = item.classList.toggle("is-open");
        btn.setAttribute("aria-expanded", String(isOpen));
        const icon = btn.querySelector(".faq-icon");
        if (icon) icon.textContent = isOpen ? "−" : "+";
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    ensureSeedAdmin();
    if (!initAdminGuard()) return;

    initNavigation();
    initGlobalPopups();
    initLoginGate();
    initPasswordToggles();
    initAuthForms();
    initHobbyFilters();
    initLearningTracker();
    initNearbyFilter();
    loadDynamicWorkshopsAndStores();
    initModule4Forms();
    initProfileEdit();
    initTabs();
    initAdminDashboard();
    initFaqAccordion();
    refreshAllUI();

    if (new URLSearchParams(window.location.search).get("admin") === "denied") {
      showToast("Admin access only. Sign in with an admin account.", "warm");
      if (!appState.user) openModal("loginModal");
      if (window.history && history.replaceState) history.replaceState(null, "", window.location.pathname);
    }
  });
})();