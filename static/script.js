// ═══════════════════════════════════════
// STATE
// ═══════════════════════════════════════
const API = "/api";
let authToken = localStorage.getItem("masroofy_token") || null;
let currentUser = JSON.parse(localStorage.getItem("masroofy_user") || "null");
let budgetData = null;
let allExpenses = [];
let selectedStrategy = "simple";

// ═══════════════════════════════════════
// API HELPERS
// ═══════════════════════════════════════
async function apiCall(endpoint, method = "GET", body = null) {
  const headers = { "Content-Type": "application/json" };
  if (authToken) headers["Authorization"] = `Token ${authToken}`;
  const opts = { method, headers };
  if (body) opts.body = JSON.stringify(body);

  let res;
  try {
    res = await fetch(`${API}${endpoint}`, opts);
  } catch (err) {
    console.error(`Network error on ${endpoint}:`, err);
    return { ok: false, status: 0, data: { error: "Network error" } };
  }

  if (res.status === 204) return null;

  const text = await res.text();
  try {
    const data = JSON.parse(text);
    return { ok: res.ok, status: res.status, data };
  } catch {
    console.error(
      `Non-JSON response from ${endpoint} (${res.status}):`,
      text.slice(0, 300),
    );
    // If 401/403, token is invalid — clear it
    if (res.status === 401 || res.status === 403) {
      authToken = null;
      currentUser = null;
      localStorage.removeItem("masroofy_token");
      localStorage.removeItem("masroofy_user");
    }
    return { ok: false, status: res.status, data: { error: "Server error" } };
  }
}

// ═══════════════════════════════════════
// SCREEN NAVIGATION
// ═══════════════════════════════════════
function showScreen(id) {
  document
    .querySelectorAll(".screen")
    .forEach((s) => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  window.scrollTo(0, 0);
}

function showAuth(tab) {
  showScreen("screen-auth");
  switchAuthTab(tab);
}

function switchAuthTab(tab) {
  document
    .getElementById("panel-login")
    .classList.toggle("active", tab === "login");
  document
    .getElementById("panel-register")
    .classList.toggle("active", tab === "register");
  document
    .getElementById("tab-login")
    .classList.toggle("active", tab === "login");
  document
    .getElementById("tab-register")
    .classList.toggle("active", tab === "register");
  const slider = document.getElementById("tab-slider");
  slider.style.transform =
    tab === "register" ? "translateX(100%)" : "translateX(0)";
}

function switchView(view) {
  document
    .querySelectorAll(".dash-view")
    .forEach((v) => v.classList.remove("active"));
  document.getElementById(`view-${view}`).classList.add("active");
  document.querySelectorAll(".nav-item").forEach((n) => {
    n.classList.toggle("active", n.dataset.view === view);
  });
  closeSidebar();
  if (view === "history") renderHistory();
  if (view === "stats") renderStats();
  if (view === "overview") refreshDashboard();
}

// ═══════════════════════════════════════
// PIN INPUT HELPERS
// ═══════════════════════════════════════
function getPIN(rowId) {
  return [...document.querySelectorAll(`#${rowId} .pin-box`)]
    .map((i) => i.value)
    .join("");
}

function clearPIN(rowId) {
  document
    .querySelectorAll(`#${rowId} .pin-box`)
    .forEach((i) => (i.value = ""));
}

function initPinInputs() {
  document.querySelectorAll(".pin-row").forEach((row) => {
    const boxes = row.querySelectorAll(".pin-box");
    boxes.forEach((box, idx) => {
      box.addEventListener("input", (e) => {
        // Only allow digits
        box.value = box.value.replace(/\D/g, "").slice(-1);
        if (box.value && idx < boxes.length - 1) boxes[idx + 1].focus();
      });
      box.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !box.value && idx > 0)
          boxes[idx - 1].focus();
      });
      box.addEventListener("paste", (e) => {
        e.preventDefault();
        const text = (e.clipboardData || window.clipboardData)
          .getData("text")
          .replace(/\D/g, "")
          .slice(0, 4);
        boxes.forEach((b, i) => {
          b.value = text[i] || "";
        });
        if (text.length < 4) boxes[Math.min(text.length, 3)].focus();
        else boxes[3].focus();
      });
    });
  });
}

// ═══════════════════════════════════════
// AUTH
// ═══════════════════════════════════════
async function handleRegister() {
  const name = document.getElementById("reg-name").value.trim();
  const username = document.getElementById("reg-username").value.trim();
  const pin = getPIN("reg-pin-row");
  const errEl = document.getElementById("register-error");
  errEl.classList.add("hidden");

  if (!name || !username || pin.length !== 4) {
    errEl.textContent = "Please fill all fields and enter a 4-digit PIN.";
    errEl.classList.remove("hidden");
    return;
  }

  const btn = document.getElementById("register-btn");
  btn.disabled = true;
  btn.textContent = "Creating account…";

  const res = await apiCall("/register/", "POST", { name, username, pin });
  btn.disabled = false;
  btn.innerHTML =
    'Create account <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';

  if (res.ok) {
    authToken = res.data.token;
    currentUser = { name: res.data.name, username: res.data.username };
    localStorage.setItem("masroofy_token", authToken);
    localStorage.setItem("masroofy_user", JSON.stringify(currentUser));
    goToSetup();
  } else {
    const msg =
      res.data.username?.[0] || res.data.pin?.[0] || "Registration failed.";
    errEl.textContent = msg;
    errEl.classList.remove("hidden");
  }
}

async function handleLogin() {
  const username = document.getElementById("login-username").value.trim();
  const pin = getPIN("login-pin-row");
  const errEl = document.getElementById("login-error");
  errEl.classList.add("hidden");

  if (!username || pin.length !== 4) {
    errEl.textContent = "Please enter your username and 4-digit PIN.";
    errEl.classList.remove("hidden");
    return;
  }

  const btn = document.getElementById("login-btn");
  btn.disabled = true;
  btn.textContent = "Signing in…";

  const res = await apiCall("/login/", "POST", { username, pin });
  btn.disabled = false;
  btn.innerHTML =
    'Sign in <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';

  if (res.ok) {
    authToken = res.data.token;
    currentUser = { name: res.data.name, username: res.data.username };
    localStorage.setItem("masroofy_token", authToken);
    localStorage.setItem("masroofy_user", JSON.stringify(currentUser));
    if (res.data.has_budget) {
      await loadAndShowDashboard();
    } else {
      goToSetup();
    }
  } else {
    errEl.textContent = res.data.error || "Invalid credentials.";
    errEl.classList.remove("hidden");
    clearPIN("login-pin-row");
  }
}

function logout() {
  authToken = null;
  currentUser = null;
  budgetData = null;
  allExpenses = [];
  localStorage.removeItem("masroofy_token");
  localStorage.removeItem("masroofy_user");
  showScreen("screen-landing");
}

// ═══════════════════════════════════════
// SETUP
// ═══════════════════════════════════════
function goToSetup() {
  const today = new Date().toISOString().split("T")[0];
  const nextMonth = new Date();
  nextMonth.setMonth(nextMonth.getMonth() + 1);
  document.getElementById("setup-start").value = today;
  document.getElementById("setup-end").value = nextMonth
    .toISOString()
    .split("T")[0];
  showScreen("screen-setup");
}

async function handleSetup() {
  const total_amount = parseFloat(
    document.getElementById("setup-budget").value,
  );
  const start_date = document.getElementById("setup-start").value;
  const end_date = document.getElementById("setup-end").value;
  const errEl = document.getElementById("setup-error");
  errEl.classList.add("hidden");

  if (!total_amount || total_amount <= 0 || !start_date || !end_date) {
    errEl.textContent = "Please fill all fields.";
    errEl.classList.remove("hidden");
    return;
  }
  if (new Date(end_date) <= new Date(start_date)) {
    errEl.textContent = "End date must be after start date.";
    errEl.classList.remove("hidden");
    return;
  }

  const btn = document.getElementById("setup-btn");
  btn.disabled = true;
  btn.textContent = "Saving…";

  const res = await apiCall("/budget/", "POST", {
    total_amount,
    start_date,
    end_date,
    strategy: selectedStrategy,
  });
  btn.disabled = false;
  btn.innerHTML =
    'Start Tracking <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';

  if (res.ok) {
    await loadAndShowDashboard();
  } else {
    errEl.textContent = "Failed to save budget. Try again.";
    errEl.classList.remove("hidden");
  }
}

// ═══════════════════════════════════════
// DASHBOARD LOAD
// ═══════════════════════════════════════
async function loadAndShowDashboard() {
  const [budRes, expRes] = await Promise.all([
    apiCall("/budget/"),
    apiCall("/expenses/"),
  ]);
  // Token expired or invalid
  if (!budRes || budRes.status === 401 || budRes.status === 403) {
    logout();
    return;
  }
  if (!budRes.ok) {
    goToSetup();
    return;
  }
  budgetData = budRes.data;
  allExpenses = expRes.ok ? expRes.data : [];

  updateSidebarUser();
  showScreen("screen-dashboard");
  refreshDashboard();
}

function updateSidebarUser() {
  if (!currentUser) return;
  document.getElementById("sidebar-username").textContent =
    currentUser.name || currentUser.username;
  document.getElementById("user-avatar").textContent = (currentUser.name ||
    currentUser.username)[0].toUpperCase();
}

// ═══════════════════════════════════════
// DASHBOARD RENDER
// ═══════════════════════════════════════
function refreshDashboard() {
  if (!budgetData) return;

  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];
  const start = new Date(budgetData.start_date);
  const end = new Date(budgetData.end_date);

  // Days remaining (inclusive of today)
  const msPerDay = 86400000;
  const daysLeft = Math.max(0, Math.ceil((end - today) / msPerDay));
  const totalDays = Math.ceil((end - start) / msPerDay);

  // Totals
  const totalBudget = parseFloat(budgetData.total_amount);
  const totalSpent = allExpenses.reduce((s, e) => s + parseFloat(e.amount), 0);
  const remaining = totalBudget - totalSpent;
  const todaySpent = allExpenses
    .filter((e) => e.date === todayStr)
    .reduce((s, e) => s + parseFloat(e.amount), 0);

  // Daily limit
  let dailyLimit =
    daysLeft > 0
      ? budgetData.strategy === "weighted"
        ? (remaining * 0.8) / daysLeft
        : remaining / daysLeft
      : 0;
  dailyLimit = Math.max(0, dailyLimit);

  // Yesterday spent for rollover
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toISOString().split("T")[0];
  const yesterdaySpent = allExpenses
    .filter((e) => e.date === yesterdayStr)
    .reduce((s, e) => s + parseFloat(e.amount), 0);
  const rollover = dailyLimit - yesterdaySpent;

  // Percent
  const pct =
    totalBudget > 0 ? Math.min(100, (totalSpent / totalBudget) * 100) : 0;

  // Update DOM
  document.getElementById("today-date").textContent = today.toLocaleDateString(
    "en-EG",
    { weekday: "long", year: "numeric", month: "long", day: "numeric" },
  );
  document.getElementById("stat-daily-limit").textContent =
    `EGP ${fmt(dailyLimit)}`;
  document.getElementById("stat-strategy-label").textContent =
    budgetData.strategy === "weighted" ? "Weighted (80%)" : "Simple Division";
  document.getElementById("stat-remaining").textContent =
    `EGP ${fmt(remaining)}`;
  document.getElementById("stat-days-left").textContent =
    `${daysLeft} day${daysLeft !== 1 ? "s" : ""} left`;
  document.getElementById("stat-spent").textContent = `EGP ${fmt(totalSpent)}`;
  document.getElementById("stat-total-budget").textContent =
    `of EGP ${fmt(totalBudget)}`;
  document.getElementById("stat-today-spent").textContent =
    `EGP ${fmt(todaySpent)}`;
  document.getElementById("stat-rollover").textContent =
    `Rollover: EGP ${fmt(rollover)}`;

  // Progress bar
  const bar = document.getElementById("budget-progress-bar");
  bar.style.width = `${pct}%`;
  bar.style.background =
    pct >= 80 ? "var(--rose)" : pct >= 60 ? "var(--amber)" : "var(--green)";
  document.getElementById("budget-pct-badge").textContent =
    `${Math.round(pct)}%`;
  document.getElementById("progress-label-left").textContent =
    `EGP ${fmt(totalSpent)} spent`;
  document.getElementById("progress-label-right").textContent =
    `EGP ${fmt(totalBudget)} total`;

  // 80% notification
  if (pct >= 80) {
    document.getElementById("notif-banner").classList.remove("hidden");
    document.getElementById("notif-message").textContent =
      `⚠️ You've used ${Math.round(pct)}% of your total budget!`;
  }

  // Spending status banner
  const ssb = document.getElementById("spending-status-banner");
  ssb.classList.remove("hidden");
  const diff = dailyLimit - todaySpent;
  if (todaySpent === 0) {
    document.getElementById("ssb-emoji").textContent = "💤";
    document.getElementById("ssb-title").textContent = "No spending today yet.";
    document.getElementById("ssb-sub").textContent =
      `Your daily limit is EGP ${fmt(dailyLimit)}.`;
    document.getElementById("ssb-diff").textContent = "";
    document.getElementById("ssb-diff-label").textContent = "";
  } else if (diff >= 0) {
    document.getElementById("ssb-emoji").textContent = "🟢";
    document.getElementById("ssb-title").textContent = "You're on track today!";
    document.getElementById("ssb-sub").textContent =
      `EGP ${fmt(diff)} left in today's limit.`;
    document.getElementById("ssb-diff").textContent = `-EGP ${fmt(todaySpent)}`;
    document.getElementById("ssb-diff-label").textContent = "spent today";
  } else {
    document.getElementById("ssb-emoji").textContent = "🔴";
    document.getElementById("ssb-title").textContent = "Over your daily limit!";
    document.getElementById("ssb-sub").textContent =
      `You exceeded by EGP ${fmt(Math.abs(diff))}.`;
    document.getElementById("ssb-diff").textContent =
      `+EGP ${fmt(Math.abs(diff))}`;
    document.getElementById("ssb-diff-label").textContent = "over limit";
  }

  renderRecentExpenses();
}

// ═══════════════════════════════════════
// EXPENSE RENDERING
// ═══════════════════════════════════════
const CAT_ICONS = {
  Food: "🍔",
  Transport: "🚌",
  Shopping: "🛍️",
  Entertainment: "🎬",
  Health: "💊",
  Bills: "💡",
  Education: "📚",
  Other: "📦",
};

function expenseRow(exp, showDelete = true) {
  const d = document.createElement("div");
  d.className = "expense-row";
  d.innerHTML = `
    <span class="exp-cat-icon">${CAT_ICONS[exp.category] || "📦"}</span>
    <div class="exp-details">
      <div class="exp-name">${exp.note || exp.category}</div>
      <div class="exp-meta">${exp.category} · ${formatDate(exp.date)}</div>
    </div>
    <div class="exp-right">
      <span class="exp-amount">-EGP ${fmt(exp.amount)}</span>
      ${showDelete ? `<button class="exp-delete-btn" data-id="${exp.id}" title="Delete">✕</button>` : ""}
    </div>
  `;
  if (showDelete) {
    d.querySelector(".exp-delete-btn").addEventListener("click", () =>
      deleteExpense(exp.id),
    );
  }
  return d;
}

function renderRecentExpenses() {
  const container = document.getElementById("recent-expenses-list");
  container.innerHTML = "";
  const recent = [...allExpenses].slice(0, 5);
  if (!recent.length) {
    container.innerHTML =
      '<div class="empty-state"><div class="empty-icon">💸</div><p>No expenses logged yet.</p></div>';
    return;
  }
  recent.forEach((e) => container.appendChild(expenseRow(e)));
}

function renderHistory(filterCat = "all") {
  const container = document.getElementById("all-expenses-list");
  container.innerHTML = "";
  const filtered =
    filterCat === "all"
      ? allExpenses
      : allExpenses.filter((e) => e.category === filterCat);
  document.getElementById("expense-count-label").textContent =
    `${filtered.length} transaction${filtered.length !== 1 ? "s" : ""}`;
  if (!filtered.length) {
    container.innerHTML =
      '<div class="empty-state"><div class="empty-icon">💸</div><p>No expenses found.</p></div>';
    return;
  }
  filtered.forEach((e) => container.appendChild(expenseRow(e)));
}

// ═══════════════════════════════════════
// ADD EXPENSE
// ═══════════════════════════════════════
async function handleAddExpense() {
  const amount = parseFloat(document.getElementById("exp-amount").value);
  const category = document.getElementById("exp-category").value;
  const date = document.getElementById("exp-date").value;
  const note = document.getElementById("exp-note").value.trim();
  const errEl = document.getElementById("expense-error");
  errEl.classList.add("hidden");

  if (!amount || amount <= 0 || !date) {
    errEl.textContent = "Please enter a valid amount and date.";
    errEl.classList.remove("hidden");
    return;
  }

  const btn = document.getElementById("add-expense-btn");
  btn.disabled = true;
  btn.textContent = "Saving…";

  const res = await apiCall("/expenses/", "POST", {
    amount,
    category,
    date,
    note,
  });
  btn.disabled = false;
  btn.innerHTML =
    'Log Expense <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';

  if (res.ok) {
    allExpenses.unshift(res.data);
    document.getElementById("exp-amount").value = "";
    document.getElementById("exp-note").value = "";
    showToast("Expense logged! 💸");
    switchView("overview");
  } else {
    errEl.textContent = "Failed to save expense.";
    errEl.classList.remove("hidden");
  }
}

async function deleteExpense(id) {
  const res = await fetch(`${API}/expenses/${id}/`, {
    method: "DELETE",
    headers: { Authorization: `Token ${authToken}` },
  });
  if (res.ok || res.status === 204) {
    allExpenses = allExpenses.filter((e) => e.id !== id);
    const filterCat = document.getElementById("filter-category").value;
    renderHistory(filterCat);
    refreshDashboard();
    showToast("Expense deleted.");
  }
}

// ═══════════════════════════════════════
// RESET BUDGET
// ═══════════════════════════════════════
async function handleResetBudget() {
  if (!confirm("Reset your budget and delete all expenses?")) return;
  const res = await apiCall("/budget/", "DELETE");
  if (res === null || (res && res.ok)) {
    budgetData = null;
    allExpenses = [];
    goToSetup();
  }
}

// ═══════════════════════════════════════
// STATS
// ═══════════════════════════════════════
function renderStats() {
  if (!budgetData) return;
  renderCategoryBreakdown();
  renderDailyChart();
  renderTimeline();
}

function renderCategoryBreakdown() {
  const container = document.getElementById("category-breakdown");
  container.innerHTML = "";
  const totals = {};
  allExpenses.forEach((e) => {
    totals[e.category] = (totals[e.category] || 0) + parseFloat(e.amount);
  });
  const grand = Object.values(totals).reduce((a, b) => a + b, 0);
  if (!grand) {
    container.innerHTML = '<p class="empty-text">No data yet.</p>';
    return;
  }
  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const colors = [
    "#16A34A",
    "#3B82F6",
    "#F59E0B",
    "#F43F5E",
    "#8B5CF6",
    "#14B8A6",
    "#EC4899",
    "#6366F1",
  ];
  sorted.forEach(([cat, amt], i) => {
    const pct = (amt / grand) * 100;
    const row = document.createElement("div");
    row.className = "cat-row";
    row.innerHTML = `
      <div class="cat-row-top">
        <span>${CAT_ICONS[cat] || "📦"} ${cat}</span>
        <span>EGP ${fmt(amt)} <small>(${Math.round(pct)}%)</small></span>
      </div>
      <div class="cat-bar-track">
        <div class="cat-bar-fill" style="width:${pct}%;background:${colors[i % colors.length]}"></div>
      </div>
    `;
    container.appendChild(row);
  });
}

function renderDailyChart() {
  const container = document.getElementById("daily-chart");
  container.innerHTML = "";
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().split("T")[0]);
  }
  const dayTotals = days.map((day) => ({
    label: new Date(day).toLocaleDateString("en-EG", { weekday: "short" }),
    total: allExpenses
      .filter((e) => e.date === day)
      .reduce((s, e) => s + parseFloat(e.amount), 0),
  }));
  const max = Math.max(...dayTotals.map((d) => d.total), 1);
  const chart = document.createElement("div");
  chart.className = "bar-chart";
  dayTotals.forEach(({ label, total }) => {
    const col = document.createElement("div");
    col.className = "bar-col";
    const pct = (total / max) * 100;
    col.innerHTML = `
      <div class="bar-wrap">
        <div class="bar-fill" style="height:${pct}%" title="EGP ${fmt(total)}"></div>
      </div>
      <div class="bar-label">${label}</div>
    `;
    chart.appendChild(col);
  });
  container.appendChild(chart);
}

function renderTimeline() {
  if (!budgetData) return;
  const start = new Date(budgetData.start_date);
  const end = new Date(budgetData.end_date);
  const today = new Date();
  const total = end - start;
  const elapsed = Math.min(Math.max(today - start, 0), total);
  const pct = total > 0 ? (elapsed / total) * 100 : 0;

  document.getElementById("timeline-bar").style.width = `${pct}%`;
  document.getElementById("timeline-marker").style.left = `${pct}%`;
  document.getElementById("timeline-start-label").textContent = formatDate(
    budgetData.start_date,
  );
  document.getElementById("timeline-end-label").textContent = formatDate(
    budgetData.end_date,
  );
  document.getElementById("timeline-today-label").textContent =
    `Today (${Math.round(pct)}%)`;
}

// ═══════════════════════════════════════
// UTILS
// ═══════════════════════════════════════
function fmt(n) {
  return parseFloat(n).toLocaleString("en-EG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatDate(str) {
  return new Date(str + "T00:00:00").toLocaleDateString("en-EG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  document.getElementById("toast-message").textContent = msg;
  toast.classList.remove("hidden");
  setTimeout(() => toast.classList.add("hidden"), 3000);
}

// ═══════════════════════════════════════
// SIDEBAR
// ═══════════════════════════════════════
function openSidebar() {
  document.getElementById("sidebar").classList.add("open");
  document.getElementById("sidebar-overlay").classList.add("visible");
}

function closeSidebar() {
  document.getElementById("sidebar").classList.remove("open");
  document.getElementById("sidebar-overlay").classList.remove("visible");
}

// ═══════════════════════════════════════
// INIT
// ═══════════════════════════════════════
document.addEventListener("DOMContentLoaded", async () => {
  initPinInputs();

  // Auto-login if token exists
  if (authToken && currentUser) {
    await loadAndShowDashboard();
  }

  // Set today's date on expense form
  document.getElementById("exp-date").value = new Date()
    .toISOString()
    .split("T")[0];

  // AUTH buttons
  document.getElementById("login-btn").addEventListener("click", handleLogin);
  document
    .getElementById("register-btn")
    .addEventListener("click", handleRegister);

  // Enter key on login username
  document.getElementById("login-username").addEventListener("keydown", (e) => {
    if (e.key === "Enter") handleLogin();
  });

  // SETUP
  document.getElementById("setup-btn").addEventListener("click", handleSetup);
  document.querySelectorAll(".strategy-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".strategy-card")
        .forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      selectedStrategy = btn.dataset.strategy;
    });
  });

  // DASHBOARD
  document
    .getElementById("add-expense-btn")
    .addEventListener("click", handleAddExpense);
  document.getElementById("logout-btn").addEventListener("click", logout);
  document
    .getElementById("reset-budget-btn")
    .addEventListener("click", handleResetBudget);
  document.getElementById("notif-close").addEventListener("click", () => {
    document.getElementById("notif-banner").classList.add("hidden");
  });

  // NAV items
  document.querySelectorAll(".nav-item[data-view]").forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      switchView(item.dataset.view);
    });
  });

  // Category filter
  document.getElementById("filter-category").addEventListener("change", (e) => {
    renderHistory(e.target.value);
  });

  // Sidebar mobile
  document
    .getElementById("sidebar-toggle")
    .addEventListener("click", openSidebar);
  document
    .getElementById("sidebar-close")
    .addEventListener("click", closeSidebar);
  document
    .getElementById("sidebar-overlay")
    .addEventListener("click", closeSidebar);

  // Mobile menu (landing)
  document.getElementById("mobile-menu-btn").addEventListener("click", () => {
    document.getElementById("mobile-menu").classList.toggle("open");
  });

  // Smooth scroll for anchor links
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const target = document.querySelector(a.getAttribute("href"));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth" });
      }
    });
  });
});
