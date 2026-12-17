/* ==========================================================================
   Hobbyvio — Frontend Popups, Modals, Validation & UI Interactions
   (No backend: data lives in localStorage. Demo only — a real backend must
   hash passwords and repeat every validation on the server.)
   ========================================================================== */

(function () {
  "use strict";

  /* ------------------------------------------------------------------------
     0. Constants, helpers & state
     ------------------------------------------------------------------------ */
  const API_AUTH = "http://localhost:8081/api/auth";
  const API_ADMIN = "http://localhost:8081/api/admin";
    const STORAGE_KEY = "hobbyvio_demo_state_v2";
  const USERS_KEY = "hobbyvio_demo_users_v1";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,49}$/;
  const PASSWORD_RE = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;

  // Demo admin account (admin.html is only reachable with this role)
  const DEMO_ADMIN = {
    name: "Site Admin",
    email: "admin@hobbyvio.com",
    password: "Admin@123",
    skill: "Advanced",
    interests: ["Arts & Crafts"],
    role: "admin"
  };

  // Modals that need a signed-in user
  const LOGIN_REQUIRED_MODALS = ["surveyModal", "reviewModal", "editProfileModal"];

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
      points: 0,
      milestones: {}, // { challengeTitle: "YYYY-MM-DD" }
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
      points: Number.isFinite(p.points) && p.points >= 0 ? p.points : 0,
      milestones: p.milestones && typeof p.milestones === "object" && !Array.isArray(p.milestones) ? p.milestones : {},
      surveyDone: p.surveyDone === true,
      registeredWorkshops: Array.isArray(p.registeredWorkshops) ? p.registeredWorkshops : base.registeredWorkshops
    };
  }

  function pickProgress(state) {
    return normalizeProgress(state);
  }

  /* ---- users (demo "database") ---- */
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
    } catch (e) {
      /* ignore quota / private mode */
    }
  }

  function ensureSeedAdmin() {
    const users = loadUsers();
    if (!users.some((u) => u.email === DEMO_ADMIN.email)) {
      users.push({ ...DEMO_ADMIN, progress: freshProgress() });
      saveUsers(users);
    }
  }

  /* ---- app state ---- */
  function loadState() {
    const fallback = {
      user: null,
      ...freshProgress(),
      seatsTaken: {}, // { workshopTitle: number }
      reviews: [] // community reviews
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
    } catch (e) {
      /* ignore */
    }
    // Keep the signed-in user's progress in their own record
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
    const first = modal.querySelector("input:not([type='hidden']), select, textarea");
    if (first) setTimeout(() => first.focus(), 50);
  }

  function closeModal(modalId) {
    const modal = typeof modalId === "string" ? document.getElementById(modalId) : modalId;
    if (!modal) return;
    modal.classList.remove("is-open");
    modal.setAttribute("aria-hidden", "true");
    if (!document.querySelector(".modal-overlay.is-open")) {
      document.body.style.overflow = "";
      if (lastFocused && document.body.contains(lastFocused) && lastFocused.focus) lastFocused.focus();
    }
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-overlay.is-open").forEach((m) => {
      m.classList.remove("is-open");
      m.setAttribute("aria-hidden", "true");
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

  /** Shows a validation error, marks/focuses the field, and returns false. */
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
    let count = 0;
    if (appState.completedLessons.length >= 1) count++; // First Brushstroke
    if (appState.favorites.length >= 2) count++; // Curious Explorer
    const email = appState.user && appState.user.email;
    if (appState.surveyDone || appState.reviews.some((r) => r.email === email)) count++; // Community Voice
    return count;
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

    // Only admins see the Admin link
    document.querySelectorAll('a[href="admin.html"]').forEach((a) => {
      const holder = a.closest("li") || a;
      holder.style.display = isAdmin() ? "" : "none";
    });

    // Profile page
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
    refreshLearningUI();
    updateSeatBadges();
    renderReviews();
  }

  function startSession(record) {
    appState.user = {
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
  /** Opens of login-required popups are intercepted for guests (capture phase). */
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
     4. Hobby Discovery Filters, Favourites & Detail Popup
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

  function openHobbyDetailPopup(trigger) {
    const title = trigger.getAttribute("data-title") || "Hobby Overview";
    const category = trigger.getAttribute("data-category") || "General";
    const skill = trigger.getAttribute("data-skill") || "Beginner";
    const time = trigger.getAttribute("data-time") || "3-4 hrs / week";
    const desc = trigger.getAttribute("data-desc") || "";
    const gear = trigger.getAttribute("data-gear") || "Basic starter kit";

    const modalTitle = document.getElementById("hobbyModalTitle");
    const modalCat = document.getElementById("hobbyModalCategory");
    const modalSkill = document.getElementById("hobbyModalSkill");
    const modalTime = document.getElementById("hobbyModalTime");
    const modalDesc = document.getElementById("hobbyModalDesc");
    const modalGear = document.getElementById("hobbyModalGear");
    const modalFavBtn = document.getElementById("hobbyModalFavBtn");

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
    openModal("hobbyDetailModal");
  }

  /* ------------------------------------------------------------------------
     5. Learning Roadmap, Lesson Tracking & Tutorial Popup
     ------------------------------------------------------------------------ */
  function completeLesson(id) {
    if (appState.completedLessons.includes(id)) return;
    appState.completedLessons.push(id);
    appState.points += 20;
    saveState(appState);
    updateAuthUI();
    showToast("Lesson completed! +20 learning points.");
  }

  function uncompleteLesson(id) {
    if (!appState.completedLessons.includes(id)) return;
    appState.completedLessons = appState.completedLessons.filter((item) => item !== id);
    appState.points = Math.max(0, appState.points - 20);
    saveState(appState);
    updateAuthUI();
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

    if (selector) {
      selector.addEventListener("change", () => {
        const val = selector.value;
        roadmapSections.forEach((sec) => {
          sec.hidden = sec.getAttribute("data-roadmap-group") !== val;
        });
        refreshProgress();
      });
    }

    refreshProgress();
  }

  function openTutorialPopup(trigger) {
    const title = trigger.getAttribute("data-tutorial-title") || "Curated Video Tutorial";
    const creator = trigger.getAttribute("data-tutorial-creator") || "Hobbyvio Curated";
    const duration = trigger.getAttribute("data-tutorial-duration") || "18 mins";
    const summary = trigger.getAttribute("data-tutorial-summary") || "";
    const lessonId = trigger.getAttribute("data-lesson-target") || "";

    const tTitle = document.getElementById("tutorialModalTitle");
    const tCreator = document.getElementById("tutorialModalCreator");
    const tDuration = document.getElementById("tutorialModalDuration");
    const tSummary = document.getElementById("tutorialModalSummary");
    const tCompleteBtn = document.getElementById("tutorialMarkCompleteBtn");

    if (tTitle) tTitle.textContent = title;
    if (tCreator) tCreator.textContent = creator;
    if (tDuration) tDuration.textContent = duration;
    if (tSummary) tSummary.textContent = summary;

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
            cb.dispatchEvent(new Event("change")); // checkbox handler awards the points once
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

    const joinBtn = document.getElementById("joinChallengeBtn");
    const joined = appState.joinedChallenges.includes(title);
    const loggedToday = appState.milestones[title] === today();
    joinBtn.textContent = !joined ? "Join Challenge" : loggedToday ? "Milestone logged today ✓" : "Joined (Log Milestone +25 pts)";

    joinBtn.onclick = function () {
      if (!requireLogin("join challenges")) return;
      if (!appState.joinedChallenges.includes(title)) {
        appState.joinedChallenges.push(title);
        appState.points += 50;
        showToast("Joined \"" + title + "\"! +50 bonus points.", "gold");
      } else if (appState.milestones[title] === today()) {
        showToast("You already logged a milestone today. Come back tomorrow!", "warm");
        return;
      } else {
        appState.milestones[title] = today();
        appState.points += 25;
        showToast("Progress logged for \"" + title + "\"! +25 points.", "gold");
      }
      saveState(appState);
      updateAuthUI();
      closeModal("challengeModal");
    };

    openModal("challengeModal");
  }

  /* ---- workshop seats (read from the "N Seats Left" badge on each card) ---- */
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
    if (!badge) return Infinity; // no limit published for this workshop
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

    openModal("storeModal");
  }

  /* ---- reviews ---- */
  function renderReviews() {
    const feedList = document.getElementById("recentReviewsList");
    if (!feedList) return;
    feedList.querySelectorAll("[data-user-review]").forEach((el) => el.remove());
    appState.reviews
      .slice()
      .reverse()
      .forEach((r) => {
        const item = document.createElement("div");
        item.className = "card";
        item.setAttribute("data-user-review", "true");
        item.innerHTML = `
          <div>
            <div class="card-top">
              <h3>${escapeHtml(r.topic)}</h3>
              <span class="badge badge-gold">${escapeHtml(String(r.rating))} / 5 &#9733;</span>
            </div>
            <p>${escapeHtml(r.comment)}</p>
          </div>
          <div class="card-meta"><span>By ${escapeHtml(r.author)}</span><span>${escapeHtml(new Date(r.ts).toLocaleDateString())}</span></div>`;
        feedList.prepend(item);
      });
  }

  function initModule4Forms() {
    /* Workshop registration */
    const workshopForm = document.getElementById("workshopRegForm");
    if (workshopForm) {
      workshopForm.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!requireLogin("reserve a workshop seat")) return;

        const nameInput = document.getElementById("wsName");
        const emailInput = document.getElementById("wsEmail");
        const name = cleanText(nameInput.value);
        const email = emailInput.value.trim().toLowerCase();
        const title = (document.getElementById("workshopFormTarget") || {}).value || "";

        if (!NAME_RE.test(name)) return invalid("Enter a valid full name (letters only).", nameInput);
        if (!EMAIL_RE.test(email)) return invalid("Enter a valid contact email.", emailInput);
        if (!title) return invalid("Please choose a workshop first.");
        if (appState.registeredWorkshops.includes(title)) return invalid("You are already registered for this workshop.");
        if (currentWorkshopTrigger && seatsLeftFor(currentWorkshopTrigger) <= 0) return invalid("Sorry, this workshop is fully booked.");

        appState.registeredWorkshops.push(title);
        appState.seatsTaken[title] = (appState.seatsTaken[title] || 0) + 1;
        saveState(appState);
        updateSeatBadges();
        closeModal("workshopModal");
        showToast("Seat reserved for " + title + "!");
        workshopForm.reset();
      });
    }

    /* Survey (+30 points, once per user) */
    const surveyForm = document.getElementById("surveyForm");
    if (surveyForm) {
      surveyForm.addEventListener("submit", (e) => {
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

        appState.surveyDone = true;
        appState.points += 30;
        saveState(appState);
        updateAuthUI();
        closeModal("surveyModal");
        showToast("Thank you! Survey submitted (+30 points).", "gold");
        surveyForm.reset();
      });
    }

    /* Star rating selector */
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

    /* Review */
    const reviewForm = document.getElementById("reviewForm");
    if (reviewForm) {
      reviewForm.addEventListener("submit", (e) => {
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

        appState.reviews.unshift({
          topic,
          rating,
          comment,
          author: appState.user.name,
          email: appState.user.email,
          ts: Date.now()
        });
        appState.reviews = appState.reviews.slice(0, 20);
        saveState(appState);
        renderReviews();
        updateAuthUI();

        closeModal("reviewModal");
        showToast("Feedback published! Thank you for sharing.");
        reviewForm.reset();
        if (ratingInput) ratingInput.value = "5";
        paintStars(5);
      });
    }
  }

  /* ------------------------------------------------------------------------
     7. Profile Edit Popup
     ------------------------------------------------------------------------ */
  function initProfileEdit() {
    const editForm = document.getElementById("editProfileForm");
    if (!editForm) return;

    // Pre-fill with the signed-in user's details when the popup opens
    document.addEventListener("click", (e) => {
      if (!e.target.closest('[data-open-modal="editProfileModal"]') || !appState.user) return;
      editForm.querySelector("[name='displayName']").value = appState.user.name;
      editForm.querySelector("[name='displayEmail']").value = appState.user.email;
      editForm.querySelector("[name='skillLevel']").value = appState.user.skill || "Beginner";
    });

    editForm.addEventListener("submit", (e) => {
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

      const users = loadUsers();
      if (email !== appState.user.email && users.some((u) => u.email === email)) {
        return invalid("That email is already used by another account.", emailInput);
      }

      const idx = users.findIndex((u) => u.email === appState.user.email);
      if (idx >= 0) {
        users[idx].name = name;
        users[idx].email = email;
        users[idx].skill = skill;
        saveUsers(users);
      }
      appState.user = { ...appState.user, name, email, skill };
      saveState(appState);
      updateAuthUI();
      closeModal("editProfileModal");
      showToast("Profile updated.");
    });
  }

  /* ------------------------------------------------------------------------
     8. Administration Tabs & Popups (admin role only)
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
      tr.innerHTML = `
        <td><strong>${escapeHtml(col1)}</strong></td>
        <td>${escapeHtml(col2)}</td>
        <td><span class="badge badge-sage">${escapeHtml(status)}</span></td>
        <td>
          <button type="button" class="btn btn-outline btn-sm" data-admin-view="${escapeHtml(col1)}" data-admin-note="${escapeHtml(note)}">Inspect</button>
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
              tbody.appendChild(
                makeRow(
                  r.reviewId || r.id,
                  "reviews",
                  r.topic || "Feedback",
                  r.authorName || r.submittedBy || "Learner",
                  r.rating ? `${r.rating} / 5 Review` : "Survey",
                  r.comment || r.notes || ""
                )
              );
            });
          }
        }
      } catch (err) {
        showToast("Could not load admin tables from backend (port 8081).", "warm");
      }
    }

    document.querySelectorAll("[data-admin-add]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!isAdmin()) return;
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
        payload = { title, listingType: "Workshop", addressOrLocation: category, isActive: status !== "Draft" };
      } else if (tableId === "adminFeedbackTable") {
        endpoint = "reviews";
        payload = { topic: title, authorName: category, rating: 5, comment: title };
      }

      if (!endpoint) return invalid("Could not match this table to an API endpoint.");

      try {
        const res = await fetch(`${API_ADMIN}/${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
        if (!res.ok) return invalid("Backend rejected the new record. Check Eclipse console.");

        closeModal("adminFormModal");
        showToast("Record saved to MySQL!");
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
    if (!initAdminGuard()) return; // non-admins are redirected away from admin.html

    initNavigation();
    initGlobalPopups();
    initLoginGate();
    initAuthForms();
    initHobbyFilters();
    initLearningTracker();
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