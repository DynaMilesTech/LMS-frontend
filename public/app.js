const $ = (s) => document.querySelector(s),
  root = $("#app"),
  dialog = $("dialog"),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (x) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[x],
    ),
  icon = (n) => (n ? `<i data-lucide="${n}"></i>` : ""),
  icons = () => lucide.createIcons(),
  find = (a, i) => a.find((x) => x.id === i),
  join = (a, f, empty = "Nothing here yet.") =>
    a.map(f).join("") || `<p class="empty">${empty}</p>`,
  dt = (n) =>
    n
      ? new Date(n).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : "—",
  time = (n) => (n ? new Date(n).toLocaleString() : "—"),
  today = () => new Date().toISOString().slice(0, 10),
  dur = (n) =>
    n < 60
      ? n + "s"
      : `${Math.floor(n / 3600)}h ${Math.floor((n % 3600) / 60)}m`,
  sum = (a) => a.reduce((s, x) => s + x, 0),
  avg = (a) => (a.length ? Math.round(sum(a) / a.length) : 0);
let S,
  U,
  staff,
  page = "Dashboard",
  args = [],
  timer,
  callbacks = [],
  days = 7,
  report = {},
  draft,
  query = "",
  toastTimer;
let playerCollapsed = false, expandedModules = new Set(), playerEnrollment = "";
let uploadsInProgress = 0;
let notificationOwner = "", seenAlerts = new Set(), polling = false;
function showNotifications(state) {
  if (!state?.me || state.onboarding) return;
  const alerts = state.alerts || [];
  if (notificationOwner !== state.me) {
    notificationOwner = state.me; seenAlerts = new Set(alerts.map(a => a.id));
    return;
  }
  for (const a of [...alerts].reverse()) {
    if (!seenAlerts.has(a.id) && !a.read) {
      const stack = document.querySelector("#notification-stack") || document.body.appendChild(Object.assign(document.createElement("div"), {id:"notification-stack"}));
      stack.setAttribute("aria-live", "polite");
      const item = document.createElement("div"); item.className = "notification-snack";
      const heading = document.createElement("strong"); heading.textContent = "New notification";
      const text = document.createElement("p"); text.textContent = a.text;
      const close = document.createElement("button"); close.type = "button"; close.textContent = "×"; close.setAttribute("aria-label","Dismiss notification");
      close.onclick = () => item.remove();
      item.append(heading, close, text); stack.append(item);
      setTimeout(() => item.remove(), 8000);
    }
    seenAlerts.add(a.id);
  }
  if (seenAlerts.size > 500) seenAlerts = new Set(alerts.map(a => a.id));
}
function toast(text) {
  let el = $("#toast");
  (dialog.open ? dialog : document.body).append(el);
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.textContent = ""), 3700);
}
function safe(f) {
  return async (...a) => {
    try {
      await f(...a);
    } catch (e) {
      toast(e.message);
      console.error(e);
    }
  };
}
function bind(f) {
  return callbacks.push(f) - 1;
}
function btn(label, fn, i = "", cls = "") {
  let accessible = !label ? ` aria-label="${esc(i === "menu" ? "Open navigation" : i === "bell" ? "Notifications" : i.replaceAll("-", " ") || "Action")}"` : "";
  return `<button type=button class="${cls}" data-click="${bind(fn)}"${accessible}>${icon(i)}${esc(label)}</button>`;
}
const primary = (s, f, i = "plus") => btn(s, f, i, "primary"),
  flat = (s, f, i) => btn(s, f, i, "flat"),
  tag = (t, c = "green") => `<span class="tag ${c}">${esc(t)}</span>`,
  link = (s, url) =>
    `<a class="btn" target="_blank" rel="noopener" href="${esc(url)}">${esc(s)}</a>`,
  title = (h, p, actions = "") =>
    `<div class="between"><div><h1>${esc(h)}</h1><p>${esc(p)}</p></div><div class="row">${actions}</div></div>`,
  box = (h, body, actions = "") =>
    `<section class="panel"><div class="between"><h2>${esc(h)}</h2><div class="row">${actions}</div></div>${body}</section>`,
  table = (cols, rows) =>
    `<div class="scroll"><table><thead><tr>${cols.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((x) => `<td>${x ?? ""}</td>`).join("")}</tr>`).join("")}</tbody></table>${rows.length ? "" : '<p class="empty">No records found.</p>'}</div>`,
  entry = (h, p, act = "") =>
    `<div class="entry between"><div><b>${esc(h)}</b><p>${esc(p)}</p></div><div class="row">${act}</div></div>`;
function input(label, n, v = "", type = "text", required = true, attr = "") {
  return `<label>${esc(label)}<input name="${n}" type="${type}" value="${esc(v)}" ${required ? "required" : ""} ${attr}></label>`;
}
function area(label, n, v = "", req = true) {
  return `<label>${esc(label)}<textarea name="${n}" ${req ? "required" : ""}>${esc(v)}</textarea></label>`;
}
function select(label, n, options, value, fn) {
  return `<label>${esc(label)}<select name="${n}" ${fn ? `data-change="${bind(fn)}"` : ""}>${options
    .map((x) => {
      let [k, l] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(k)}" ${String(value) === String(k) ? "selected" : ""}>${esc(l)}</option>`;
    })
    .join("")}</select></label>`;
}
function check(label, n, v = "1", on = false, type = "checkbox") {
  return `<label class="check"><input type=${type} name="${n}" value="${esc(v)}" ${on ? "checked" : ""} ${type === "radio" ? "required" : ""}>${esc(label)}</label>`;
}
const data = (f) => Object.fromEntries(new FormData(f)),
  multi = (f, k) => new FormData(f).getAll(k),
  form = (body, fn, label = "Save") =>
    `<form data-submit="${bind(fn)}">${body}<button class="primary">${esc(label)}</button></form>`;
function close() {
  document.body.append($("#toast"));
  dialog.close();
}
function modal(h, body, wide = false) {
  close();
  dialog.className = wide ? "wide" : "";
  dialog.innerHTML = `<div class="between"><h2>${esc(h)}</h2>${flat("Close", close, "x")}</div>${body}`;
  dialog.showModal();
  icons();
}
document.addEventListener(
  "click",
  safe(async (e) => {
    let b = e.target.closest("[data-click]");
    if (b) await callbacks[b.dataset.click](b);
    else if (!e.target.closest("aside")) $("aside")?.classList.remove("open");
  }),
);
document.addEventListener(
  "change",
  safe(async (e) => {
    let n = e.target.dataset.change;
    if (n != null) await callbacks[n](e.target.value, e.target);
  }),
);
document.addEventListener(
  "submit",
  safe(async (e) => {
    e.preventDefault();
    let f = e.target;
    let b = e.submitter;
    if (b) b.disabled = true;
    try {
      await callbacks[f.dataset.submit](data(f), f);
    } finally {
      if (b) b.disabled = false;
    }
  }),
);
dialog.addEventListener("cancel", () => document.body.append($("#toast")));
async function api(path, body) {
  const base = (window.ATLAS_API_BASE || "").replace(/\/$/, "");
  let r = await fetch(
    base + "/" + path,
    body
      ? {
          credentials: "include",
          method: "POST",
          headers: {
            "X-Atlas": "1",
            ...(body instanceof FormData
              ? {}
              : { "Content-Type": "application/json" }),
          },
          body: body instanceof FormData ? body : JSON.stringify(body),
        }
      : { credentials: "include" },
  );
  let j;
  try { j = await r.json(); } catch { j = {}; }
  if (!r.ok) {
    if (r.status === 401 && path !== "login" && path !== "state") {
      S = await api("state");
      render();
    }
    throw Error(j.error || "Please try again");
  }
  return j;
}
const apiUrl = (path) => (window.ATLAS_API_BASE || "").replace(/\/$/, "") + path;
async function act(action, b = {}, msg = "Changes saved") {
  S = await api("action", { ...b, action });
  showNotifications(S);
  render();
  if (msg) toast(msg);
}
const routeNames = {
  Dashboard: "dashboard", Students: "students", Enrollments: "enrollments",
  Reports: "reports", Courses: "courses", "My courses": "my-courses",
  "Question bank": "question-bank", "Administrators": "administrators",
  Certificates: "certificates", Calendar: "calendar", Support: "support",
  Notifications: "notifications", Automations: "automations", Settings: "settings",
  "Audit log": "audit-log", Progress: "progress", Notes: "notes",
};
const pagesByRoute = Object.fromEntries(Object.entries(routeNames).map(([p, slug]) => [slug, p]));
function routeFor(p, a = []) {
  if (p === "Editor") return a[0]?.id ? `/courses/${encodeURIComponent(a[0].id)}/edit` : "/courses/new";
  if (p === "Lesson") {
    const enrollmentId = encodeURIComponent(a[0] || "");
    const lessonId = a[1] || lessonForEnrollment(a[0]);
    return `/learn/${enrollmentId}${lessonId ? `/${encodeURIComponent(lessonId)}` : ""}`;
  }
  return `/${routeNames[p] || "dashboard"}`;
}
function lessonForEnrollment(eid) {
  const e = S?.enrollments?.find((x) => x.id === eid), c = e && course(e);
  return c?.lessons.find((l) => !e.done.includes(l.id))?.id || c?.lessons[0]?.id || "";
}
function routeFromLocation() {
  const path = decodeURIComponent(location.pathname).replace(/\/+$/, "") || "/";
  if (path === "/courses/new") return { page: "Editor", args: [] };
  const edit = path.match(/^\/courses\/([^/]+)\/edit$/);
  if (edit) {
    const c = [...(S?.courses || []), ...(S?.history || [])].find((x) => x.id === edit[1]);
    return c ? { page: "Editor", args: [c] } : { page: "Courses", args: [] };
  }
  const lesson = path.match(/^\/learn\/([^/]+)(?:\/([^/]+))?$/);
  if (lesson) return { page: "Lesson", args: [lesson[1], lesson[2] || lessonForEnrollment(lesson[1])] };
  return { page: pagesByRoute[path.slice(1)] ? pagesByRoute[path.slice(1)] : "Dashboard", args: [] };
}
function showPage(p, a = []) {
  if (p === "Lesson" && (page !== "Lesson" || playerEnrollment !== a[0])) {
    playerCollapsed = false;
    expandedModules.clear();
    playerEnrollment = a[0];
  }
  page = p;
  args = a;
  query = "";
  if (!S.me) report = {};
  $("#toast").textContent = "";
  render();
  window.scrollTo(0, 0);
}
function go(p, ...a) {
  if (p === "Lesson" && !a[1]) a[1] = lessonForEnrollment(a[0]);
  history.pushState({ atlasPage: p, args: a }, "", routeFor(p, a));
  showPage(p, a);
}
window.addEventListener("popstate", (event) => {
  const route = event.state?.atlasPage
    ? { page: event.state.atlasPage, args: event.state.args || [] }
    : routeFromLocation();
  showPage(route.page, route.args);
});
const user = (i) => find(S.users, i),
  course = (e) =>
    [...S.courses, ...S.history].find(
      (c) => c.id === e.c && c.version === e.version,
    ),
  percent = (e) => Math.round((100 * e.done.length) / course(e).lessons.length),
  bar = (n) =>
    `<div class="line"><div class="progress grow"><i style="width:${Number(n)}%"></i></div><b>${n}%</b></div>`,
  avatar = (u) =>
    `<span class="avatar">${esc(
      u.name
        .split(" ")
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
    )}</span>`,
  cover = (c, mini = false) =>
    c.cover
      ? `<div class="cover image-cover ${mini ? "mini" : ""}"><img src="${apiUrl("/files/" + encodeURIComponent(c.cover))}" alt="${esc(c.title)} cover"></div>`
      : `<div class="cover c${Number(c.color)} ${mini ? "mini" : ""}">${icon(["pen-tool", "chart-no-axes-combined", "messages-square", "layers"][+c.color] || "book-open")}</div>`,
  nameCell = (c) =>
    `<div class="line">${cover(c, true)}<b>${esc(c.title)}</b></div>`,
  can = (p) => U.role === "owner" || U.permissions.includes(p),
  students = () => S.users.filter((u) => u.role === "student"),
  groups = () => [
    ...new Set(
      students()
        .map((x) => x.group)
        .filter(Boolean),
    ),
  ],
  brand = () =>
    `<div class="brand"><svg viewBox="0 0 40 40"><path fill="#72e1bb" d="M2 34 17 5h7L9 34zM15 34l11-21 12 21h-8l-4-8-4 8z"/></svg>${esc(S.settings?.brand || "Atlas")}</div>`;
async function login(b) {
  S = await api("login", b);
  go("Dashboard");
}
function render() {
  clearInterval(timer);
  close();
  callbacks = [];
  U = S.me && user(S.me);
  showNotifications(S);
  if (!U) {
    notificationOwner = ""; seenAlerts.clear(); document.querySelector("#notification-stack")?.replaceChildren();
    const resetToken = new URLSearchParams(location.search).get("token");
    if (location.pathname === "/reset-password" && resetToken) {
      root.innerHTML = `<div class="login"><div class="land">${brand()}<h1>Learning, one<br>step at a time.</h1></div><div class="signin stack"><div><h1>Set a new password</h1><p>Choose a strong password (at least 10 characters).</p></div>${form(input("New password", "password", "", "password", true, "minlength=10 maxlength=200"), async (b) => {
        const res = await api("/password-reset/confirm", { token: resetToken, password: b.password });
        toast(res.message || "Password updated");
        history.replaceState({}, "", "/");
        render();
      }, "Update password")}<p>${flat("Back to sign in", () => { history.replaceState({}, "", "/"); render(); })}</p></div></div>`;
      icons();
      return;
    }
    const isAdminLogin = window.__atlasLoginMode === "admin";
    const modeToggle = `<div class="row" role="tablist" aria-label="Sign in role">${isAdminLogin ? btn("Student", () => { window.__atlasLoginMode = "student"; render(); }, "graduation-cap") : primary("Student", () => { window.__atlasLoginMode = "student"; render(); }, "graduation-cap")}${isAdminLogin ? primary("Admin", () => { window.__atlasLoginMode = "admin"; render(); }, "shield-check") : btn("Admin", () => { window.__atlasLoginMode = "admin"; render(); }, "shield-check")}</div>`;
    const otpField = isAdminLogin ? input("Authenticator or recovery code", "otp", "", "text", false, 'maxlength=12 autocomplete="one-time-code"') : "";
    root.innerHTML = `<div class="login"><div class="land">${brand()}<h1>Learning, one<br>step at a time.</h1></div><div class="signin stack"><div><h1>Welcome back</h1><p>${isAdminLogin ? "Administrator sign in." : "Sign in to your learning workspace."}</p></div>${modeToggle}${form(input("Email address", "email", "", "email") + input("Password", "password", "", "password") + otpField, login, "Sign in")}<div class="row">${flat("Forgot password?", () => modal("Reset password", form('<p>Enter your account email and we will send a single-use reset link (valid for 30 minutes).</p>' + input("Email address", "email", "", "email"), async (b) => {
      const res = await api("/password-reset/request", { email: b.email });
      toast(res.message || "If that account exists, a reset link has been sent.");
      dialog.close();
    }, "Send reset link")))}</div></div></div>`;
    icons();
    return;
  }
  staff = U.role !== "student";
  if (S.onboarding) {
    const signout = btn("Sign out", async () => { S = await api("logout", {}); go("Dashboard"); }, "log-out");
    const body = S.onboarding === "authenticator"
      ? securityPanel()
      : form(input("Temporary password", "old", "", "password", true, 'autocomplete="current-password"') + input("New password", "password", "", "password", true, 'minlength="10" maxlength="200" autocomplete="new-password"') + input("Confirm new password","confirm","", "password"), async b => {
          if (b.password !== b.confirm) return toast("Passwords do not match");
          await changePassword(b);
        }, "Set new password");
    root.innerHTML = `<div class="login"><div class="land">${brand()}<h1>Secure your<br>learning account.</h1></div><div class="signin stack onboarding"><h1>${S.onboarding === "authenticator" ? "Set up your authenticator" : "Choose a new password"}</h1><p>${S.onboarding === "authenticator" ? "Required before accessing administrator tools." : "Your temporary password must be replaced before accessing any courses."}</p>${body}${signout}</div></div>`;
    icons(); return;
  }
  const restricted = {"Students":"Students","Enrollments":"Students","Reports":"Reports","Courses":"Courses","Editor":"Courses","Question bank":"Courses","Support":"Support","Automations":"Communications","Settings":"Owner","Administrators":"Owner","Audit log":"Owner"};
  if (page === "Learning paths" || (!staff && (["Editor","Courses","Students","Enrollments","Reports","Question bank","Automations","Settings","Administrators","Audit log"].includes(page))) || (staff && (["My courses","Lesson","Notes","Progress"].includes(page) || (restricted[page] && !can(restricted[page]) && !(page==="Courses"&&can("Students"))) || (page==="Certificates"&&!can("Students"))))) {
    page="Dashboard"; args=[]; history.replaceState({atlasPage:page,args}, "", "/dashboard");
  }
  if (page === "Lesson" && !staff) {
    root.innerHTML = `<div class="player-shell"><main class="player-main">${lesson(...args)}</main></div>`;
    icons();
    return;
  }
  let nav = [
    ["Workspace"],
    ["Dashboard", "layout-dashboard"],
    ...(staff
      ? [
          ["Students", "users", "Students"],
          ["Enrollments", "user-round-check", "Students"],
          ["Reports", "chart-column", "Reports"],
          ["Learning"],
          ["Courses", "book-open", can("Courses") || can("Students") ? "" : "Courses"],
          ["Question bank", "list-checks", "Courses"],
          ["Certificates", "award", "Students"],
        ]
      : [
          ["My courses", "book-open"],
          ["Progress", "chart-column"],
          ["Notes", "notebook-pen"],
          ["Certificates", "award"],
        ]),
    ["Communication"],
    ["Calendar", "calendar-days"],
    ["Support", "messages-square", staff ? "Support" : ""],
    ["Notifications", "bell"],
    ...(staff
      ? [
          ["Automations", "workflow", "Communications"],
          ["Administration"],
          ["Administrators", "shield-check", "Owner"],
          ["Settings", "settings", "Owner"],
          ["Audit log", "history", "Owner"],
        ]
      : []),
  ];
  root.innerHTML = `<aside>${brand()}<nav>${nav
    .filter((x) => !x[2] || can(x[2]))
    .map(([p, i]) =>
      i
        ? btn(p, () => go(p), i, page === p ? "active" : "")
        : `<small>${p}</small>`,
    )
    .join("")}</nav><hr>${btn(
    "Sign out",
    async () => {
      S = await api("logout", {});
      go("Dashboard");
    },
    "log-out",
  )}</aside><div class="main"><header>${btn("", () => $("aside").classList.toggle("open"), "menu", "mobile flat")}<button class="search" data-click="${bind(search)}">${icon("search")} Search${staff ? " workspace" : " courses"}<kbd>⌘ K</kbd></button>${btn("", () => go("Notifications"), "bell", "flat bell " + (S.alerts.some((x) => !x.read) ? "dot" : ""))}<button class="account" data-click="${bind(profile)}">${avatar(U)}<div>${esc(U.name)}<br><small>${staff ? "Administrator" : "Student"}</small></div></button></header><main class="stack"></main></div>`;
  $("main").innerHTML = {
    Dashboard: staff ? dashboard : home,
    Students: people,
    Enrollments: enrollments,
    Courses: catalog,
    "My courses": catalog,
    Lesson: lesson,
    Progress: progress,
    Notes: notes,
    Certificates: certificates,
    Support: support,
    Calendar: calendar,
    Reports: reports,
    Notifications: notifications,
    "Question bank": bank,
    Administrators: administrators,
    Automations: rules,
    Settings: settings,
    "Audit log": audit,
    Editor: editor,
  }[page](...args);
  icons();
  document.querySelectorAll("[data-rich]").forEach((el) => {
    const remember = () => { const selection = getSelection(); if (selection?.rangeCount && el.contains(selection.anchorNode)) richRanges.set(el.dataset.rich, selection.getRangeAt(0).cloneRange()); };
    el.addEventListener("keyup", remember);
    el.addEventListener("mouseup", remember);
    el.addEventListener("input", () => { const [mi, li] = el.dataset.rich.split("-").map(Number); const lesson = draft?.modules?.[mi]?.lessons?.[li]; if (lesson) lesson.text = safeRichHtml(el.innerHTML); remember(); });
  });
}
async function changePassword(b) {
  await api("action", { ...b, action: "password" });
  S = await api("state");
  go("Dashboard");
  toast("Password changed successfully.");
}
function profile() {
  modal(
    U.name,
    `<p>${esc(U.email)}</p><hr>${form(input("Current password", "old", "", "password") + input("New password", "password", "", "password", true, "minlength=10"), (b) => changePassword(b), "Change password")}${staff ? "<hr>" + securityPanel() : ""}<hr>${btn(
      "Sign out",
      async () => {
        S = await api("logout", {});
        go("Dashboard");
      },
      "log-out",
    )}`,
  );
}
function search() {
  modal(
    "Search workspace",
    input("Courses and students", "q") + "<div id=results></div>",
  );
  let el = $("[name=q]");
  el.oninput = () => {
    let q = el.value.toLowerCase();
    $("#results").innerHTML = join(
      [...S.courses, ...(can("Students") ? students() : [])]
        .filter((x) => (x.title || x.name).toLowerCase().includes(q))
        .slice(0, 12),
      (x) =>
        entry(
          x.title || x.name,
          x.title ? "Course" : "Student",
          flat("Open", () =>
            x.name
              ? detail(x)
              : staff
                ? can("Courses")
                  ? go("Editor", x)
                  : go("Dashboard")
                : resume(S.enrollments.find((e) => e.c === x.id)),
          ),
        ),
    );
  };
  el.oninput();
}
document.onkeydown = (e) => {
  if (U && (e.ctrlKey || e.metaKey) && e.key === "k") {
    e.preventDefault();
    search();
  }
};
const stats = (items) =>
  `<div class="grid stats">${items.map(([n, v, i, s], j) => `<div class="panel"><div class="line"><span class="tile ${["", "blue", "purple", "gold"][j]}">${icon(i)}</span>${n}</div><h1>${v}</h1><small>${esc(s)}</small></div>`).join("")}</div>`;
function dashboard() {
  let E = S.enrollments,
    C = S.courses,
    A = students(),
    done = E.filter((e) => e.completed).length,
    started = E.filter(
      (e) => !e.completed && (e.updated || e.done.length),
    ).length,
    counts = [done, started, E.length - done - started],
    colors = ["#129783", "#739bf1", "#e3eaf0"],
    p = 100 / (E.length || 1);
  let series = Array.from({ length: days }, (_, i) => {
    let d = new Date(Date.now() - (days - 1 - i) * 86400000),
      k = d.toISOString().slice(0, 10);
    return [
      d.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }),
      sum(
        E.flatMap((e) =>
          e.logs.filter((l) => l.date === k).map((l) => l.seconds),
        ),
      ) / 3600,
    ];
  });
  let max = Math.max(
      1,
      Math.ceil(Math.max(...series.map((x) => x[1])) * 1.12 * 2) / 2,
    ),
    pts = series.map((x, i) => [
      38 + (i * 496) / (days - 1),
      182 - (160 * x[1]) / max,
    ]),
    path = "M" + pts.map((p) => p.join(",")).join(" L");
  return (
    title(
      "Dashboard",
      "Welcome back, " +
        U.name.split(" ")[0] +
        ". Here’s your learning overview.",
      (can("Students") ? btn("Enroll students", assign, "user-plus") : "") +
        (can("Courses") ? primary("Create course", () => go("Editor")) : ""),
    ) +
    (!can("Reports") && !can("Students")
      ? box(
          "Workspace",
          `<p>Use the sidebar to manage your assigned areas.</p>`,
        )
      : stats([
          [
            "Total students",
            A.length,
            "users",
            A.filter((a) => a.active).length + " active accounts",
          ],
          [
            "Published courses",
            C.filter((c) => c.published).length,
            "book-open",
            C.length + " courses in total",
          ],
          [
            "Completion rate",
            Math.round(done * p) + "%",
            "circle-check-big",
            done + " of " + E.length + " enrollments",
          ],
          [
            "Learning time",
            dur(sum(E.map((e) => e.seconds))),
            "clock-3",
            "Total active time",
          ],
        ]) +
        `<div class="split">` +
        box(
          "Learning activity",
          `<p>Active learning hours</p><svg class="chart" viewBox="0 0 560 220"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#12b69c" stop-opacity=".23"/><stop offset="1" stop-color="#12b69c" stop-opacity="0"/></linearGradient></defs>${[0, 1, 2, 3, 4].map((n) => `<path d="M38 ${182 - 40 * n}h496" stroke="#dce6e9" stroke-dasharray="4 4"/><text y="${186 - 40 * n}" fill="#70838e" font-size="12">${+((max * n) / 4).toFixed(2)}</text>`).join("")}<path d="${path} V182H38Z" fill="url(#fill)"/><path d="${path}" fill="none" stroke="#0a9380" stroke-width="3" stroke-linejoin="round"/>${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" fill="white" stroke="#0a9380" stroke-width="2"><title>${series[i][0]} · ${series[i][1].toFixed(2)} h</title></circle>${i % Math.ceil(days / 7) ? "" : `<text text-anchor="middle" x="${x}" y="210" font-size="12" fill="#70838e">${series[i][0]}</text>`}`).join("")}</svg>`,
          select(
            "",
            "days",
            [
              [7, "Last 7 days"],
              [14, "Last 14 days"],
              [30, "Last 30 days"],
            ],
            days,
            (v) => {
              days = +v;
              render();
            },
          ),
        ) +
        box(
          "Enrollment status",
          `<div class="donut" style="background:conic-gradient(${colors[0]} ${done * p}%,${colors[1]} 0 ${(done + started) * p}%,${colors[2]} 0)"><div class="hole"><h1>${E.length}</h1><small>Enrollments</small></div></div>${["Completed", "In progress", "Not started"].map((x, i) => `<div class="legend"><i style="background:${colors[i]}"></i>${x}<b>${counts[i]}</b></div>`).join("")}`,
        ) +
        "</div>" +
        box(
          "Course performance",
          table(
            [
              "Course",
              "Enrolled",
              "Avg. progress",
              "Completed",
              "Learning time",
            ],
            C.map((c) => {
              let a = E.filter((e) => e.c === c.id);
              return [
                nameCell(c),
                a.length,
                bar(avg(a.map(percent))),
                a.filter((e) => e.completed).length,
                dur(sum(a.map((e) => e.seconds))),
              ];
            }),
          ),
          can("Reports")
            ? flat("View reports", () => go("Reports"), "arrow-up-right")
            : "",
        ))
  );
}

function editUser(u = {}, admin = false) {
  modal(
    (u.id ? "Edit " : "Add ") + (admin ? "administrator" : "student"),
    form(
      input("Full name", "name", u.name) +
        input("Email address", "email", u.email, "email") +
        input(
          u.id
            ? "Reset password (optional)"
            : "Initial password · 10+ characters",
          "password",
          "",
          "password",
          !u.id,
          "minlength=10",
        ) +
        (admin
          ? (S.rights || ["Students","Courses","Reports","Support","Communications"])
              .map((p) =>
                check(p, "permissions", p, u.permissions?.includes(p)),
              )
              .join("")
          : input("Group or batch", "group", u.group, "text", false)),
      (b, f) =>
        act(admin ? "admin" : "student", {
          ...b,
          id: u.id,
          permissions: multi(f, "permissions"),
        }, admin ? "Administrator saved" : S.mail ? "Student saved. Credentials are queued if a password was set." : "Student saved. SMTP is not configured; share the temporary password securely."),
    ),
  );
}
function people() {
  return (
    title(
      "Students",
      `${students().length} students across ${groups().length} groups`,
      btn("Bulk actions", () => modal("Bulk student actions", form(
        '<div class="choices">' + join(students(), x => `<label class="check"><input type="checkbox" name="ids" value="${esc(x.id)}"><span>${esc(x.name)}<br><small>${esc(x.email)}${x.group ? " · " + esc(x.group) : ""}</small></span></label>`) + '</div>' +
        select("Action", "mode", [["group", "Move to group"], ["deactivate", "Deactivate selected"], ["activate", "Activate selected"]], "group") +
        input("Group name (for Move to group)", "group", "", "text", false),
        (b, f) => act("bulk_students", { ids: multi(f, "ids"), mode: b.mode, group: b.group || "" }, "Bulk action applied"),
        "Apply to selected"
      )), "layers") +
      btn(
        "Import CSV",
        () =>
          modal(
            "Import students",
            form(
              `<p>Use the header below with one student per row. Set unique passwords of at least 10 characters.</p>` +
                input(
                  "CSV file",
                  "file",
                  "",
                  "file",
                  false,
                  'accept=".csv" data-change="' +
                    bind(async (_, el) => {
                      $("[name=csv]").value = await el.files[0].text();
                    }) +
                    '"',
                ) +
                area("CSV data", "csv", "name,email,password,group\n"),
              (b) => act("import", b),
              "Import",
            ),
          ),
        "upload",
      ) + primary("Add student", () => editUser()),
    ) +
    box(
      "Directory",
      table(
        ["Student", "Group", "Courses", "Last login", "Status", ""],
        students().map((u) => [
          `<div class="line">${avatar(u)}<div><b>${esc(u.name)}</b><br><small>${esc(u.email)}</small></div></div>`,
          esc(u.group),
          S.enrollments.filter((e) => e.u === u.id).length,
          time(u.last),
          tag(u.active ? "Active" : "Disabled", u.active ? "green" : "") + (u.active && u.mustChangePassword ? tag("Pending password change") : ""),
          btn("Manage", () => detail(u)),
        ]),
      ),
      filter(),
    )
  );
}
function filter() {
  return '<input placeholder="Filter records…" aria-label="Filter records" style="width:185px" data-filter>';
}
document.addEventListener("input", (e) => {
  if (e.target.hasAttribute("data-filter"))
    e.target
      .closest("section")
      .querySelectorAll("tbody tr")
      .forEach(
        (r) =>
          (r.hidden =
            !r.innerText.toLowerCase().includes(e.target.value.toLowerCase()) &&
            !r.textContent
              .toLowerCase()
              .includes(e.target.value.toLowerCase())),
      );
});
function detail(u) {
  modal(
    u.name,
    `<p>${esc(u.email)} · ${esc(u.group)}</p><hr><div class="row">${btn("Edit profile", () => editUser(u))}${btn(u.active ? "Disable account" : "Activate", () => act("toggle", { id: u.id }))}${primary("Enroll", () => assign(null, u.id))}</div>` +
      join(
        S.enrollments.filter((e) => e.u === u.id),
        (e) =>
          entry(
            course(e).title,
            percent(e) + "% · " + dur(e.seconds),
            btn("Details", () => record(e)) + btn("Access", () => access(e)),
          ),
      ),
  );
}
const choices = (arr, n, selected = []) =>
    `<div class="choices">${join(arr, (x) => check(x.title || x.name, n, x.id, selected.includes(x.id)))}</div>`,
  dates = (e = {}) =>
    input("Available from", "start", e.start, "date", false) +
    `<div class="pair">${input("Due date", "due", e.due, "date", false)}${input("Access expires", "expiry", e.expiry, "date", false)}</div>`;
function assign(_, uid, cids = []) {
  modal(
    "Enroll students",
    form(
      select(
        "Student group",
        "group",
        [["", "Select individuals"], ...groups()],
        "",
        (g) =>
          document
            .querySelectorAll("[name=users]")
            .forEach((x) => (x.checked = g && user(x.value).group === g)),
      ) +
        choices(students(), "users", [uid]) +
        "<b>Published courses</b>" +
        choices(
          S.courses.filter((c) => c.published),
          "courses",
          cids,
        ) +
        dates(),
      (b, f) =>
        act(
          "assign",
          { ...b, users: multi(f, "users"), courses: multi(f, "courses") },
          "Enrollment saved",
        ),
      "Enroll students",
    ),
  );
}
function enrollFromCourse(c) {
  modal("Enroll students · " + c.title,
    '<p>Choose existing students or create a new student and enroll them in this course.</p>' +
    '<div class="row">' + primary("Existing students", () => modal("Find students · " + c.title,
      form(input("Search by name or email","studentSearch","", "search",false,'data-enroll-search') +
        '<div class="choices">'+join(students().filter(x=>x.active),x=>
        '<label class="check student-choice" data-student-search="'+esc((x.name+" "+x.email).toLowerCase())+'"><input type="checkbox" name="users" value="'+esc(x.id)+'"><span>'+esc(x.name)+'<br><small>'+esc(x.email)+'</small></span></label>')+'</div>'+dates(),
        (b,f)=>act("assign",{...b,users:multi(f,"users"),courses:[c.id]},"Enrollment saved"),"Enroll selected students"))) +
    btn("Create new student", () => modal("Create and enroll · "+c.title,
      form(input("Full name","name")+input("Email address","email","","email")+input("Temporary password","password","","password",true,'minlength=10 maxlength=200')+input("Group or batch","group","","text",false)+
      '<p>'+ (S.mail ? "Credentials will be queued for email delivery. The student must change the password at first sign-in." : "SMTP is not configured. Share the temporary password securely; the student must change it at first sign-in.")+'</p>',
      b=>act("create_enroll",{...b,courseId:c.id},S.mail?"Student enrolled. Credentials queued for email.":"Student enrolled. SMTP is not configured."),"Create and enroll"))) +
    btn("Bulk upload (CSV / Excel)", () => modal("Bulk enroll · "+c.title,
      form('<p>Upload a <b>.csv</b> or <b>.xlsx</b> file (or paste CSV rows) with columns: <code>name,email,password,group</code>. Existing active students are enrolled automatically; new students are created and enrolled.</p>' +
        '<div class="row">' + btn("Download sample CSV", () => {
          const sample = "name,email,password,group\nMaya Chen,maya@example.org,TempPass!234,Batch-1\n";
          const url = URL.createObjectURL(new Blob([sample], { type: "text/csv;charset=utf-8" }));
          const a = document.createElement("a"); a.href = url; a.download = "atlas-bulk-enroll-sample.csv"; a.click(); URL.revokeObjectURL(url);
        }, "download") + '</div>' +
        '<label>CSV or Excel file<input type="file" name="sheet" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>' +
        area("Or paste CSV rows","csv","name,email,password,group\n",false) +
        dates(),
      async (b, f) => {
        const file = f.elements.sheet?.files?.[0];
        let payload = { courseId: c.id, start: b.start || "", due: b.due || "", expiry: b.expiry || "" };
        if (file) {
          if (/\.xlsx$/i.test(file.name)) {
            const bytes = new Uint8Array(await file.arrayBuffer());
            let binary = "";
            for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            payload.xlsx = btoa(binary);
          } else {
            payload.csv = await file.text();
          }
        } else {
          payload.csv = b.csv || "";
        }
        await act("bulk_enroll", payload);
        const r = S?.bulkResult;
        if (r) {
          const errHtml = r.errors?.length ? `<hr><b>Skipped / errors (${r.errors.length})</b><ul>${r.errors.map(e => `<li>Row ${e.row}${e.email ? " (" + esc(e.email) + ")" : ""}: ${esc(e.reason)}</li>`).join("")}</ul>` : "";
          modal("Bulk enroll summary · " + c.title, `<p><b>${r.created}</b> new student(s) created &amp; enrolled<br><b>${r.existingEnrolled}</b> existing student(s) enrolled<br><b>${r.alreadyEnrolled}</b> already enrolled (skipped)</p>${errHtml}${primary("Done", () => dialog.close())}`);
        }
      }, "Upload and enroll")))+'</div>');
}
document.addEventListener("input", e => {
  if (e.target.matches("[data-enroll-search]")) {
    const q=e.target.value.trim().toLowerCase();
    dialog.querySelectorAll(".student-choice").forEach(el=>el.hidden=!el.dataset.studentSearch.includes(q));
  }
});
function access(e) {
  modal(
    "Manage access",
    form(
      `<p>${esc(user(e.u).name)} · ${esc(course(e).title)}</p>` +
        dates(e) +
        check("Enable enrollment", "active", 1, e.active) +
        check("Start a new cycle and reset current progress", "restart"),
      (b) =>
        act("access", {
          ...b,
          id: e.id,
          active: !!b.active,
          restart: !!b.restart,
        }),
    ),
  );
}
function enrollments() {
  return (
    title(
      "Enrollments",
      "Manage course dates, access and renewals.",
      primary("Enroll students", assign),
    ) +
    box(
      "All enrollments",
      table(
        ["Student", "Course", "Progress", "Due", "Access", ""],
        S.enrollments.map((e) => [
          esc(user(e.u).name),
          esc(course(e).title),
          bar(percent(e)),
          dt(e.due),
          e.allowed && user(e.u).active ? tag("Open") : tag("Restricted", ""),
          btn("Manage", () => access(e)),
        ]),
      ),
      filter(),
    )
  );
}
function record(e) {
  let c = course(e);
  modal(
    c.title,
    `<p>${esc(user(e.u).name)} · Version ${e.version} · Last updated ${time(e.updated)}</p>` +
      table(
        ["Lesson", "Status", "Active time", "Scores"],
        c.lessons.map((l) => [
          esc(l.title),
          e.done.includes(l.id) ? tag("Completed") : tag("Pending", ""),
          dur(sum(e.logs.filter((x) => x.l === l.id).map((x) => x.seconds))),
          e.attempts
            .filter((a) => a.l === l.id)
            .map((a) => a.score + "%")
            .join(", "),
        ]),
      ) +
      `<br><br><b>Attempt history</b>` +
      join(
        e.attempts,
        (a) =>
          entry(
            find(c.lessons, a.l)?.title || "Previous quiz",
            time(a.at),
            tag(a.score + "%", a.score >= c.pass ? "green" : "gold"),
          ),
        "No attempts yet.",
      ) +
      (e.feedback
        ? entry(
            e.feedback.question,
            e.feedback.text,
            tag(e.feedback.rating + "/5"),
          )
        : ""),
    true,
  );
}
function resume(e) {
  if (!e?.allowed) return toast("Access restricted. Contact support.");
  let c = course(e);
  go(
    "Lesson",
    e.id,
    c.lessons.find(
      (l) => l.id === e.current && !l.locked && !e.done.includes(l.id),
    )?.id ||
      c.lessons.find((l) => !e.done.includes(l.id))?.id ||
      c.lessons[0].id,
  );
}
function studentCard(e) {
  let c = course(e);
  return `<article class="panel course-card">${cover(c)}<div class="course-card-body"><h2>${esc(c.title)}</h2><p class="course-card-description">${esc(c.description || `${c.lessons.length} lessons · ${e.due ? "Due " + dt(e.due) : "Self-paced"}`)}</p><div class="course-card-meta">${c.lessons.length} lessons <span>·</span> ${e.due ? "Due " + dt(e.due) : "Self-paced"}</div><div class="course-card-progress"><small>${e.done.length} of ${c.lessons.length} lessons complete</small>${bar(percent(e))}</div>${e.completed && S.certs.some(x=>x.e===e.id && x.status==="requested") ? tag("Completion in review","") : ""}<div class="course-card-actions">${e.allowed ? primary(e.completed ? "Review" : e.updated || e.done.length ? "Continue" : "Start course", () => resume(e), "play") : tag("Restricted", "")}${e.completed ? flat("Feedback", () => survey(e)) : flat("Details", () => record(e))}</div></div></article>`;
}
function home() {
  let E = S.enrollments;
  const next=E.filter(e=>e.allowed&&!e.completed).sort((a,b)=>(b.updated||0)-(a.updated||0))[0];
  const nextCourse=next&&course(next);
  const nextLesson=nextCourse?.lessons.find(l=>!next.done.includes(l.id)&&!l.locked);
  const spotlight=nextCourse ? `<section class="learner-spotlight"><div class="stack"><span class="spotlight-label">Continue your training</span><h2>${esc(nextCourse.title)}</h2><p>${esc(nextLesson?.title || "Your next lesson")}</p><div class="spotlight-progress">${bar(percent(next))}</div>${primary(next.done.length ? "Resume learning" : "Start learning",()=>resume(next),"play")}</div>${cover(nextCourse)}</section>` : "";
  const expiringCerts = S.certs.filter(c => c.status === "approved" && !c.revoked && c.expires && c.expires - Date.now() <= 30 * 86400000);
  const renewalBanner = expiringCerts.length ? `<section class="panel stack"><b>Certificate renewal reminder</b><p>${expiringCerts.map(c => `${esc(c.title)} ${c.expires < Date.now() ? "expired on" : "expires on"} ${dt(c.expires)}`).join(" · ")}</p><div class="row">${btn("View certificates", () => go("Certificates"), "award")}</div></section>` : "";
  const pendingFeedback = E.find(e => e.completed && !e.feedback);
  const feedbackBanner = pendingFeedback ? `<section class="panel stack"><b>How was ${esc(course(pendingFeedback)?.title || "your course")}?</b><p>You completed this course. Share quick feedback to help us improve.</p><div class="row">${primary("Give feedback", () => survey(pendingFeedback), "message-square")}</div></section>` : "";
  return (
    title(
      "Welcome back, " + U.name.split(" ")[0],
      "Your next step starts here. Continue your training at your own pace.",
      btn("Raise a concern", () => ticket(), "message-circle-question-mark"),
    ) + renewalBanner + feedbackBanner + spotlight +
    stats([
      ["Assigned courses", E.length, "book-open", "All courses"],
      [
        "Completed",
        E.filter((e) => e.completed).length,
        "circle-check",
        "Courses finished",
      ],
      [
        "Progress",
        avg(E.map(percent)) + "%",
        "chart-column",
        "Average completion",
      ],
      [
        "Learning time",
        dur(sum(E.map((e) => e.seconds))),
        "clock",
        "Active time",
      ],
    ]) +
    `<h2>Continue learning</h2><div class="course-grid">${join(
      E.filter((e) => !e.completed).sort(
        (a, b) => (b.updated || 0) - (a.updated || 0),
      ),
      studentCard,
      "No unfinished courses.",
    )}</div>` +
    box(
      "Recent notifications",
      join(S.alerts.slice(0, 4), (x) => entry(x.text, time(x.at))),
      flat("View all", () => go("Notifications")),
    )
  );
}
function catalog() {
  return (
    title(
      page,
      staff
        ? "Build, revise and publish course content."
        : "Your assigned learning library.",
      staff && can("Courses") ? primary("Create course", () => go("Editor")) : "",
    ) +
    `<div class="course-grid">${staff ? join(S.courses, (c) => `<article class="panel admin-course-card">${cover(c)}<div class="admin-course-body"><div class="between">${tag(c.published ? "Published" : "Draft", c.published ? "green" : "")}<small>Version ${c.version}</small></div><h2>${esc(c.title)}</h2><p>${esc(c.description || `${c.lessons.length} lessons · ${(c.modules || []).length || new Set(c.lessons.map((l) => l.module)).size} modules`)}</p><div class="admin-course-meta">${c.lessons.length} lessons <span>·</span> ${(c.modules || []).length || new Set(c.lessons.map((l) => l.module)).size} modules</div><div class="admin-course-actions">${can("Courses") ? btn("Edit", () => go("Editor", c), "pencil")+flat(c.published ? "Unpublish" : "Publish", () => act("publish", { id: c.id }))+flat("Duplicate", () => go("Editor", { ...c, id: null, title: c.title + " copy", published: false })) : ""}${c.published && can("Students") ? primary("Enroll students", () => enrollFromCourse(c), "user-plus") : ""}</div></div></article>`) : join(S.enrollments, studentCard)}</div>`
  );
}
function progress() {
  return (
    title("My progress", "Track lesson time, quiz attempts and results.") +
    box(
      "Course history",
      table(
        ["Course", "Progress", "Active time", "Last activity", ""],
        S.enrollments.map((e) => [
          nameCell(course(e)),
          bar(percent(e)),
          dur(e.seconds),
          time(e.updated),
          btn("Details", () => record(e)),
        ]),
      ),
    )
  );
}
let activity = Date.now();
["pointermove", "keydown", "scroll", "touchstart", "click"].forEach((n) =>
  document.addEventListener(n, () => (activity = Date.now()), {
    passive: true,
  }),
);
function youtubeId(value) {
  if (/^[A-Za-z0-9_-]{11}$/.test(value || "")) return value;
  try {
    const url=new URL(value), host=url.hostname.toLowerCase();
    if (!["https:","http:"].includes(url.protocol)) return "";
    const id=host==="youtu.be" ? url.pathname.split("/")[1] : ["youtube.com","www.youtube.com","m.youtube.com","www.youtube-nocookie.com","youtube-nocookie.com"].includes(host) ? (url.searchParams.get("v") || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1]) : "";
    return /^[A-Za-z0-9_-]{11}$/.test(id||"") ? id : "";
  } catch {return "";}
}
function lesson(eid, lid) {
  let e = find(S.enrollments, eid),
    c = e && course(e),
    l = c && find(c.lessons, lid);
  if (!e?.allowed || !l || l.locked)
    return btn("Back to courses", () => go("My courses"));
  let done = e.done.includes(l.id),
    quiz = l.type === "Quiz",
    a = e.attempts.filter((x) => x.l === l.id),
    next = c.lessons.find((x) => !e.done.includes(x.id) && !x.locked),
    file = l.file ? apiUrl("/files/" + encodeURIComponent(l.file)) : "";
  let index = c.lessons.findIndex((x) => x.id === l.id),
    previousLesson = c.lessons[index - 1],
    nextLesson = c.lessons[index + 1];
  let navigation = (c.modules?.length ? c.modules : [{id:"legacy",title:"Course lessons",lessons:c.lessons}]).map((m, i) => {
    const moduleKey = m.id || "module-"+i;
    if (m.lessons.some(x => x.id === l.id)) expandedModules.add(moduleKey);
    return `<details class="course-module" data-module="${esc(moduleKey)}" ${expandedModules.has(moduleKey) ? "open" : ""}><summary><span>${esc(m.title)}</span><small>${m.lessons.filter((x) => e.done.includes(x.id)).length}/${m.lessons.length} completed</small></summary><div class="module-items">${m.lessons.map((x) => `<button type="button" class="lesson-link ${x.id === l.id ? "active" : ""}" ${x.id === l.id ? 'aria-current="step"' : ""} data-click="${bind(() => x.locked ? toast("Complete the previous lessons first") : go("Lesson", eid, x.id))}">${icon(e.done.includes(x.id) ? "circle-check" : x.locked ? "lock" : x.type === "Video" ? "play-circle" : x.type === "Quiz" ? "list-checks" : "book-open")}<span><b>${esc(x.title)}</b><small>${esc(x.type)}${x.locked ? " · Locked" : e.done.includes(x.id) ? " · Completed" : ""}</small></span></button>`).join("")}</div></details>`;
  }).join("");
  let resources = [...(l.resources || [])];
  if (file && (l.youtubeId || !/\.(mp4|webm|mp3|png|jpeg|jpg|webp)$/.test(file))) resources.unshift({file:l.file,name:"Lesson attachment"});
  let resourcePanel = resources.length ? `<section class="player-resources stack"><h3>Lesson resources</h3>${resources.map(r => entry(r.name, r.file.split(".").pop().toUpperCase(), link("Open resource", apiUrl("/files/" + encodeURIComponent(r.file))))).join("")}</section>` : "";
  const videoId = youtubeId(l.youtubeId);
  let media = videoId
    ? `<div class="video-frame"><div class="video-guard-top" aria-hidden="true"></div><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1&disablekb=1&origin=${encodeURIComponent(location.origin)}" title="${esc(l.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`
    : file
      ? /\.(mp4|webm)$/.test(file)
        ? `<video controls src="${file}"></video>`
        : file.endsWith(".mp3")
          ? `<audio controls src="${file}"></audio>`
          : /\.(png|jpeg|jpg|webp)$/.test(file)
            ? `<img src="${file}" alt="${esc(l.title)}">`
            : ""
      : "";
  let tick = safe(async (initial) => {
    let v = $("video,audio");
    if (
      !initial &&
      (document.hidden || (Date.now() - activity > 60000 && (!v || v.paused)))
    )
      return;
    try {
      await api("action", {
        action: "tick",
        id: e.id,
        l: l.id,
        position: v?.currentTime,
        initial,
      });
    } catch (err) {
      clearInterval(timer);
      S = await api("state");
      go("My courses");
      throw err;
    }
  });
  setTimeout(() => {
    if (page !== "Lesson" || args[0] !== eid || args[1] !== lid) return;
    document.querySelectorAll(".course-module").forEach(el => el.addEventListener("toggle", () => el.open ? expandedModules.add(el.dataset.module) : expandedModules.delete(el.dataset.module)));
    let v = $("video,audio");
    if (v) v.currentTime = e.position?.[l.id] || 0;
    tick(true);
    timer = setInterval(() => tick(false), 10000);
  }, 0);
  async function complete(answers = []) {
    S = await api("action", {action:"complete", id: e.id, l: l.id, answers});
    let updated = find(S.enrollments, e.id);
    render();
    toast(updated.completed && S.certs.some(x=>x.e===e.id && x.status==="requested") ? "Training completed. Your certificate is in review." : updated.done.includes(l.id) ? "Progress saved" : "Quiz not passed. Review your result and try again.");
  }
  let quizOrder = [];
  if (quiz) {
    quizOrder = l.questions.map((q, i) => ({ q, i }));
    if (l.shuffle) {
      const seedKey = `${e.id}:${l.id}:${a.length}`;
      let h = 0; for (let ch of seedKey) h = ((h << 5) - h + ch.charCodeAt(0)) | 0;
      quizOrder.sort((x, y) => Math.sin(h + x.i + 1) - Math.sin(h + y.i + 1));
    }
  }
  const attemptHistory = quiz && a.length
    ? box("Attempt history", table(["Attempt", "Score", "Result", "Date"], a.map((at, idx) => [idx + 1, at.score + "%", tag(at.score >= c.pass ? "Passed" : "Not passed", at.score >= c.pass ? "green" : ""), at.at ? time(at.at) : "—"])))
    : "";
  const timerHtml = quiz && !done && l.timeLimit > 0 && !(c.limit && a.length >= c.limit)
    ? `<div class="row">${tag("Time remaining: " + l.timeLimit + ":00", "")}<span hidden data-quiz-limit="${Number(l.timeLimit) * 60}"></span></div>`
    : "";
  if (quiz && !done && l.timeLimit > 0 && !(c.limit && a.length >= c.limit)) {
    clearInterval(window.__atlasQuizTimer);
    let left = Number(l.timeLimit) * 60;
    window.__atlasQuizTimer = setInterval(() => {
      const badge = document.querySelector("[data-quiz-limit]")?.previousElementSibling;
      if (!badge || !document.body.contains(badge)) { clearInterval(window.__atlasQuizTimer); return; }
      left -= 1;
      const m = Math.max(0, Math.floor(left / 60)), s = Math.max(0, left % 60);
      badge.textContent = `Time remaining: ${m}:${String(s).padStart(2, "0")}`;
      if (left <= 0) {
        clearInterval(window.__atlasQuizTimer);
        const f = document.querySelector(".player-content form");
        if (f) f.requestSubmit();
      }
    }, 1000);
  } else {
    clearInterval(window.__atlasQuizTimer);
  }
  return (
        `<div class="player-top"><div class="row">${btn("My courses", () => go("My courses"), "arrow-left")}<b>${esc(c.title)}</b></div>${btn(playerCollapsed ? "Show curriculum" : "Hide curriculum", (button) => { playerCollapsed = !playerCollapsed; $(".player-layout").classList.toggle("curriculum-hidden", playerCollapsed); button.textContent = playerCollapsed ? "Show curriculum" : "Hide curriculum"; button.setAttribute("aria-expanded", String(!playerCollapsed)); })}</div><div class="player-layout lesson ${playerCollapsed ? "curriculum-hidden" : ""}"><nav class="player-curriculum panel" aria-label="Course curriculum"><div class="stack curriculum-header"><h2>Course content</h2>${bar(percent(e))}<small>${e.done.length} of ${c.lessons.length} lessons completed</small></div>${navigation}</nav><article class="panel stack player-content"><div class="between lesson-controls">${previousLesson ? btn("Previous", () => go("Lesson", eid, previousLesson.id), "arrow-left") : "<span></span>"}${nextLesson ? btn("Next", () => nextLesson.locked ? toast("Complete the previous lessons first") : go("Lesson", eid, nextLesson.id), "arrow-right") : ""}</div><div class="between"><h2>${esc(l.title)}</h2>${tag(l.type, "")}</div><div class="prose">${formatted(l.text)}</div>${media}${resourcePanel}${quiz ? `<p>Pass mark ${c.pass}% · ${a.length} of ${c.limit || "unlimited"} attempts used${l.shuffle ? " · Shuffled" : ""}${l.timeLimit ? " · " + l.timeLimit + " min limit" : ""}</p>` + timerHtml + (a.length ? entry("Last score: " + a.at(-1).score + "%", a.at(-1).explanations?.join("\n")) : "") : ""}${done ? `<div class="between">${tag("Completed")}${next ? primary("Next lesson", () => go("Lesson", eid, next.id), "arrow-right") : (S.certs.some(x => x.e === e.id) ? btn("My certificates", () => go("Certificates")) : btn("My courses", () => go("My courses")))}</div>` + (e.completed ? btn("Course feedback", () => survey(e)) : "") : quiz ? (c.limit && a.length >= c.limit ? "<p>Attempt limit reached. Please contact support.</p>" : form(quizOrder.map(({ q, i }, displayIdx) => `<b>${displayIdx + 1}. ${esc(q.title)}${q.multiple ? " (select all that apply)" : ""}</b>` + q.options.map((o, j) => check(o, "q" + i, j, false, q.multiple ? "checkbox" : "radio")).join("")).join(""), (b, f) => { clearInterval(window.__atlasQuizTimer); complete(l.questions.map((q, i) => (q.multiple ? multi(f, "q" + i).map(Number) : +b["q" + i]))); }, "Submit quiz")) : primary("Mark complete", () => complete(), "check")}${attemptHistory}<hr><div class="row">${btn("Notes & bookmark", () => note(e, l), "bookmark")}${flat("Raise a concern", () => ticket(c.title + " · " + l.title + ($("video") ? " · " + dur(Math.floor($("video").currentTime)) : "")), "message-circle")}</div></article></div>`
  );
}
function note(e, l) {
  let n = e.notes[l.id];
  modal(
    "Personal notes",
    form(
      area(l.title, "text", n?.text, false) +
        check("Bookmark this lesson", "bookmark", 1, n?.bookmark),
      (b) => act("note", { ...b, id: e.id, l: l.id, bookmark: !!b.bookmark }),
    ),
  );
}
function notes() {
  return (
    title("Notes & bookmarks", "Private to your account.") +
    box(
      "Saved lessons",
      join(
        S.enrollments.flatMap((e) =>
          course(e)
            .lessons.filter(
              (l) => e.notes[l.id]?.text || e.notes[l.id]?.bookmark,
            )
            .map((l) => [e, l]),
        ),
        ([e, l]) =>
          entry(
            (e.notes[l.id].bookmark ? "★ " : "") + l.title,
            e.notes[l.id].text,
            btn("Open lesson", () => go("Lesson", e.id, l.id)),
          ),
      ),
    )
  );
}
function survey(e) {
  modal(
    "Course feedback",
    form(
      select("Rating out of 5", "rating", [5, 4, 3, 2, 1], e.feedback?.rating) +
        area(S.settings.survey, "text", e.feedback?.text),
      (b) => act("feedback", { ...b, id: e.id }),
    ),
  );
}
function certificates() {
  const pendingCount = S.certs.filter(x => x.status === "requested" || x.status === "eligible").length;
  return (
    title(
      "Certificates",
      staff
        ? "Review certificate requests and issued certificates."
        : "Your completion certificate is reviewed automatically after you finish training and pass the evaluation.",
      staff && can("Students") && pendingCount ? primary(`Approve all pending (${pendingCount})`, () => act("bulk_cert_approve", {}, "Pending certificates approved"), "check-check") : "",
    ) +
    box(
      staff ? "Certificate requests and records" : "My certificates",
      table(
        ["Course", "Student", "Issued", "Expires", "Status", ""],
        S.certs.map((x) => [
          esc(x.title),
          esc(x.name),
          x.status === "approved" ? dt(x.approvedAt || x.at) : "—",
          dt(x.expires),
          tag(
            x.revoked
              ? "Revoked"
              : x.status === "requested"
                ? "Completion in review"
                : x.status === "rejected"
                  ? "Rejected"
                  : x.status === "approved"
                    ? x.expires && x.expires < Date.now()
                      ? "Expired"
                      : "Approved"
                    : "Completion in review",
            x.status === "approved" && !x.revoked ? "green" : "",
          ),
          `<div class="row">${
            !staff && x.status === "rejected"
              ? primary("Request approval", () => act("certificate_request", { id: x.id }))
              : ""
          }${staff && x.status === "requested" ? btn("Approve", () => act("certificate_approve", { id: x.id })) + btn("Reject", () => modal("Reject certificate request", form(area("Reason", "reason"), (b) => act("certificate_reject", { id: x.id, reason: b.reason })))) : ""}${x.status === "approved" && !x.revoked && (!x.expires || x.expires >= Date.now()) ? link("Download certificate", apiUrl("/certificate/" + x.id)) + link("Verify", apiUrl("/verify/" + x.id)) + btn("Transcript", () => {
            const en = S.enrollments.find((e) => e.u === x.u && e.c === x.c) || S.enrollments.find((e) => e.id === x.e);
            const bestScore = en?.attempts?.length ? Math.max(...en.attempts.map((a) => +a.score || 0)) + "%" : "—";
            const activeTime = en ? dur(en.seconds || 0) : "—";
            const verifyUrl = apiUrl("/verify/" + x.id);
            const text = [
              (S.settings?.brand || "Atlas") + " — Completion Transcript",
              "----------------------------------------",
              "Student: " + (x.name || ""),
              "Course: " + (x.title || ""),
              "Issued: " + dt(x.approvedAt || x.at),
              "Expires: " + (x.expires ? dt(x.expires) : "Does not expire"),
              "Best quiz score: " + bestScore,
              "Estimated active time: " + activeTime,
              "Certificate ID: " + x.id,
              "Verification URL: " + verifyUrl,
            ].join("\n");
            const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
            const a = document.createElement("a"); a.href = url; a.download = "transcript-" + x.id + ".txt"; a.click(); URL.revokeObjectURL(url);
          }, "file-text") : ""}${staff && x.status === "approved" && !x.revoked ? btn("Revoke", () => confirm("Revoke this certificate?") && act("revoke", { id: x.id })) : ""}</div>`,
        ]),
      ),
      filter(),
    )
  );
}

const blank = () => ({ title: "", type: "Reading", text: "" });
function editorCourse(c) {
  let out = structuredClone(
    c || {
      title: "",
      description: "",
      color: 0,
      sequence: true,
      pass: 70,
      limit: 3,
      renew: 0,
      modules: [{ title: "Module 1", description: "", lessons: [blank()] }],
    },
  );
  if (!out.modules?.length) {
    let groups = [];
    for (let l of out.lessons || []) {
      let m = groups.find((x) => x.title === l.module);
      if (!m) groups.push((m = { title: l.module || "Module 1", description: "", lessons: [] }));
      let { module, ...lesson } = l;
      m.lessons.push(lesson);
    }
    out.modules = groups.length ? groups : [{ title: "Module 1", description: "", lessons: [blank()] }];
  }
  return out;
}
function editor(c) {
  draft = editorCourse(c);
  let coverField = input(
    "Course cover image · PNG, JPG or WebP",
    "coverUpload",
    "",
    "file",
    false,
    `accept=".png,.jpg,.jpeg,.webp" data-change="${bind(async (_, el) => {
      if (!el.files[0]) return;
      sync();
      const editing = draft;
      let fd = new FormData();
      fd.append("file", el.files[0]);
      el.disabled = true;
      uploadsInProgress++;
      try {
        toast("Uploading cover…");
        const saved = await api("upload", fd);
        if (page === "Editor" && editing === draft) {
          sync();
          draft.cover = saved.file;
          el.parentElement.outerHTML = `<div class="cover-preview"><img src="/files/${encodeURIComponent(draft.cover)}" alt="Course cover preview">${btn("Remove cover", () => { if (uploadsInProgress) return toast("Wait for the uploads to finish."); sync(); delete draft.cover; go("Editor", draft); }, "trash-2", "flat danger")}</div>`;
          icons();
          toast("Cover uploaded");
        }
      } catch (err) {
        toast(err.message);
      } finally {
        uploadsInProgress--;
        el.disabled = false;
      }
    })}"`,
  );
  return (
    title(
      c?.id ? "Edit course" : "Create course",
      "Create modules first, then add multiple lessons inside each module.",
      btn("Cancel", () => go("Courses")) + btn("Preview", preview, "eye"),
    ) +
    form(
      box(
        "Course details",
        `<br><div class="stack">${input("Course title", "title", draft.title)}${area("Overview", "description", draft.description, false)}<div class="pair">${select("Fallback color", "color", [[0, "Apricot · Design"], [1, "Blue · Data"], [2, "Violet · Communication"], [3, "Teal · Projects"]], draft.color)}${select("Visibility", "published", [[0, "Draft · restrict access"], [1, "Published"]], Number(!!draft.published))}</div>${draft.cover ? `<div class="cover-preview"><img src="/files/${encodeURIComponent(draft.cover)}" alt="Course cover preview">${btn("Remove cover", () => { sync(); delete draft.cover; go("Editor", draft); }, "trash-2", "flat danger")}</div>` : coverField}</div>`,
      ) +
        `<div class="between"><h2>Curriculum</h2><div class="row">${btn("New module", addModule, "folder-plus")}</div></div><div id="curriculum" class="stack">${curriculum()}</div><div class="row">${btn("New module", addModule, "folder-plus")}</div>` +
        box(
          "Completion rules",
          `<br><div class="stack"><div class="grid">${input("Quiz pass mark (%)", "pass", draft.pass, "number", true, "min=1 max=100")}${input("Attempts (0 = unlimited)", "limit", draft.limit, "number", true, "min=0")}${input("Certificate validity (days, 0 = forever)", "renew", draft.renew, "number", true, "min=0")}</div>${check("Require lessons in sequence", "sequence", 1, draft.sequence)}${draft.id ? select("Existing enrollments", "mode", [["Update", "Update all enrollments and retain matching completions"], ["Keep", "Keep each student on their current version"], ["Restart", "Restart all enrollments on this version"]], draft.mode || "Update") + select("Restore content from", "version", [["", "Select version"], ...S.history.filter((h) => h.id === draft.id).map((h) => [h.version, "Version " + h.version])], "", (v) => { if (v && confirm("Replace the unsaved editor contents?")) go("Editor", S.history.find((h) => h.id === draft.id && h.version === +v)); }) : ""}</div>`,
        ),
      async (b) => {
        if (uploadsInProgress) return toast("Wait for the uploads to finish.");
        sync();
        if (b.mode === "Restart" && !confirm("Reset progress for every enrollment?")) return;
        S = await api("action", { action: "course", ...draft, title: b.title, description: b.description, pass: +b.pass, limit: +b.limit, sequence: !!b.sequence, published: b.published === "1", color: +b.color, renew: +b.renew, mode: b.mode });
        go("Courses");
        toast("Course saved");
      },
      "Save course",
    )
  );
}
function sync() {
  let b = data($("main form"));
  draft.title = b.title;
  draft.description = b.description;
  draft.color = +b.color;
  draft.published = b.published === "1";
  draft.pass = +b.pass;
  draft.limit = +b.limit;
  draft.renew = +b.renew;
  draft.sequence = !!b.sequence;
  draft.mode = b.mode;
  draft.modules.forEach((m, mi) => {
    m.title = b["moduleTitle" + mi];
    m.description = b["moduleDescription" + mi];
    m.lessons.forEach((l, li) => {
      for (let k of ["title", "type", "text", "youtubeId"])
        if (k !== "text") l[k] = b[`m${mi}l${li}${k}`];
      if (l.type === "Quiz") {
        l.timeLimit = Math.max(0, Number(b[`m${mi}l${li}timeLimit`] || 0));
        l.shuffle = Boolean($(`[name="m${mi}l${li}shuffle"]`)?.checked);
      }
      const rich = $(`[data-rich="${mi}-${li}"]`);
      if (rich) l.text = safeRichHtml(rich.innerHTML);
    });
  });
}
function rerender() {
  $("#curriculum").innerHTML = curriculum();
  icons();
}
function addLesson(mi) {
  sync();
  draft.modules[mi].lessons.push(blank());
  rerender();
}
function addModule() {
  sync();
  draft.modules.push({ title: "Module " + (draft.modules.length + 1), description: "", lessons: [blank()] });
  rerender();
  $("#curriculum").lastElementChild.scrollIntoView({ block: "center" });
}
function moveModule(i, d) {
  sync();
  let m = draft.modules.splice(i, 1)[0];
  draft.modules.splice(i + d, 0, m);
  rerender();
}
function removeModule(i) {
  if (draft.modules.length === 1) return toast("A course needs at least one module");
  sync();
  draft.modules.splice(i, 1);
  rerender();
}
function moveLesson(mi, li, d) {
  sync();
  let lessons = draft.modules[mi].lessons;
  let l = lessons.splice(li, 1)[0];
  lessons.splice(li + d, 0, l);
  rerender();
}
function removeLesson(mi, li) {
  if (draft.modules[mi].lessons.length === 1) return toast("A module needs at least one lesson");
  sync();
  draft.modules[mi].lessons.splice(li, 1);
  rerender();
}
function lessonEditor(l, mi, li, total) {
  let resources = l.resources || [];
  let resourceEditor = `<div class="stack"><h3>Lesson resources</h3>${resources.map((r, i) => entry(r.name, r.file.split(".").pop().toUpperCase(), link("View", "/files/" + encodeURIComponent(r.file)) + flat("Remove", () => { sync(); l.resources.splice(i, 1); rerender(); }, "trash-2"))).join("")}${input("Add resources · PDFs, slides, documents or media", `resources${mi}-${li}`, "", "file", false, `multiple accept=".mp4,.webm,.pdf,.mp3,.png,.jpg,.jpeg,.webp,.pptx,.docx" data-change="${bind(async (_, el) => {
    if (!el.files.length) return;
    sync();
    const editing = draft;
    let files = [...el.files];
    if (resources.length + files.length > 20) return toast("A lesson supports up to 20 resources.");
    el.disabled = true;
    uploadsInProgress++;
    try {
      for (let file of files) {
        let fd = new FormData();
        fd.append("file", file);
        toast("Uploading " + file.name + "…");
        let saved = await api("upload", fd);
        (l.resources ??= []).push({file: saved.file, name: file.name.slice(0, 200)});
      }
      toast("Resources uploaded");
    } finally {
      uploadsInProgress--;
      if (page === "Editor" && editing === draft) { sync(); rerender(); }
    }
  })}"`)} </div>`;
  let attachment =
    l.type === "Quiz"
      ? ""
      : `<div class="row">${l.file ? link("View attachment", apiUrl("/files/" + l.file)) + flat("Remove file", () => { sync(); delete l.file; rerender(); }) : ""}${input("Attach media or document · up to 250 MB", `file${mi}-${li}`, "", "file", false, `accept=".mp4,.webm,.pdf,.mp3,.png,.jpg,.jpeg,.webp,.pptx,.docx" data-change="${bind(async (_, el) => { if (!el.files[0]) return; sync(); const editing = draft; let fd = new FormData(); fd.append("file", el.files[0]); el.disabled = true; uploadsInProgress++; try { toast("Uploading…"); l.file = (await api("upload", fd)).file; if (page === "Editor" && editing === draft) { sync(); rerender(); toast("Uploaded"); } } catch (err) { toast(err.message); } finally { uploadsInProgress--; el.disabled = false; } })}"`)}</div>`;
  let quiz =
    l.type === "Quiz"
      ? `<div class="pair">${input("Time limit (minutes, 0 = none)", `m${mi}l${li}timeLimit`, l.timeLimit || 0, "number", false, "min=0 max=240")}${check("Shuffle question order", `m${mi}l${li}shuffle`, "1", Boolean(l.shuffle))}</div><div>${join(l.questions || [], (q, qi) => entry(q.title, answerText(q), flat("Edit", () => question(q, (x) => { l.questions[qi] = x; sync(); rerender(); close(); })) + flat("Remove", () => { sync(); l.questions.splice(qi, 1); rerender(); })), "Add questions below.")}</div><div class="row">${btn("New question", () => question({}, (q) => { sync(); (l.questions ??= []).push(q); rerender(); close(); }), "plus")}${btn("From bank", () => modal("Choose question", join(S.bank, (q) => entry(q.title, answerText(q), btn("Add", () => { sync(); (l.questions ??= []).push(structuredClone(q)); rerender(); close(); })))), "library")}</div>`
      : "";
  return `<div class="panel stack lesson-card"><div class="between"><b>Lesson ${li + 1} of ${total}</b><div class="row">${li ? flat("Up", () => moveLesson(mi, li, -1), "arrow-up") : ""}${li < total - 1 ? flat("Down", () => moveLesson(mi, li, 1), "arrow-down") : ""}${btn("Remove", () => removeLesson(mi, li), "trash-2", "flat danger")}</div></div><div class="grid">${input("Lesson title", `m${mi}l${li}title`, l.title)}${select("Format", `m${mi}l${li}type`, ["Reading", "Video", "Resource", "Quiz"], l.type, () => { sync(); rerender(); })}</div><div class="rich-toolbar">${[["Paragraph","format:p"],["H1","format:h1"],["H2","format:h2"],["Bold","bold"],["Italic","italic"],["Underline","underline"],["Bullets","insertUnorderedList"],["Numbered","insertOrderedList"],["Align left","align:justifyLeft"],["Center","align:justifyCenter"],["Align right","align:justifyRight"],["Callout","callout"],["Table","table"],["+ Column","table-add-column"],["− Column","table-delete-column"],["+ Row","table-add-row"],["− Row","table-delete-row"],["Resize","resize-block"],["Image","image"],["Diagram","diagram"]].map(([label,command])=>btn(label,()=>richCommand(mi,li,command),"","tiny")).join("")}</div>${richEditor(mi, li, l.text)}${l.type === "Video" ? input("YouTube URL or video ID · Unlisted videos can still be shared", `m${mi}l${li}youtubeId`, l.youtubeId || "", "text", false) : ""}${quiz}${attachment}${resourceEditor}</div>`;
}
function curriculum() {
  return join(draft.modules, (m, mi) => `<section class="panel stack module-card"><div class="between"><div><h2>Module ${mi + 1}</h2><small>${m.lessons.length} lesson${m.lessons.length === 1 ? "" : "s"}</small></div><div class="row">${mi ? flat("Up", () => moveModule(mi, -1), "arrow-up") : ""}${mi < draft.modules.length - 1 ? flat("Down", () => moveModule(mi, 1), "arrow-down") : ""}${btn("Remove module", () => removeModule(mi), "trash-2", "flat danger")}</div></div>${input("Module title", "moduleTitle" + mi, m.title)}${area("Module description", "moduleDescription" + mi, m.description, false)}<div class="module-lessons">${m.lessons.map((l, li) => lessonEditor(l, mi, li, m.lessons.length)).join("")}</div>${btn("Add lesson to this module", () => addLesson(mi), "plus")}</section>`, "Create a module to begin.");
}
function formatted(text) {
  if (/^\s*<(?:p|h[1-6]|ul|ol|blockquote|table|figure|div)\b/i.test(text || "")) return safeRichHtml(text);
  return esc(text)
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/__([^_]+)__/g, "<em>$1</em>")
    .replace(/^## (.+)$/gm, "<h2>$1</h2>");
}
function safeRichHtml(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, "text/html");
  const allowed = new Set(["P", "BR", "H1", "H2", "H3", "UL", "OL", "LI", "STRONG", "B", "EM", "I", "U", "S", "BLOCKQUOTE", "TABLE", "THEAD", "TBODY", "TR", "TH", "TD", "FIGURE", "FIGCAPTION", "IMG", "A", "DIV"]);
  const clean = (node) => {
    [...node.children].forEach((child) => {
      if (!allowed.has(child.tagName)) { child.replaceWith(...child.childNodes); return; }
      [...child.attributes].forEach((attr) => {
        const key = attr.name.toLowerCase(), value = attr.value;
        if (key === "style" && ["P", "DIV"].includes(child.tagName) && /^text-align:\s*(left|center|right|justify)\s*;?$/i.test(value)) child.setAttribute("style", value);
        else if (child.tagName === "IMG" && key === "src" && /^\/files\/[a-zA-Z0-9._-]+$/.test(value)) {}
        else if (child.tagName === "IMG" && key === "alt") {}
        else if (["IMG", "TABLE"].includes(child.tagName) && key === "width" && /^\d{1,3}%$/.test(value)) {}
        else if (child.tagName === "A" && key === "href" && /^https?:\/\//i.test(value)) {}
        else child.removeAttribute(key);
      });
      clean(child);
    });
  };
  clean(doc.body.firstElementChild);
  return doc.body.firstElementChild.innerHTML;
}
const richRanges = new Map();
function richEditor(mi, li, value) {
  const html = /<\w+[^>]*>/.test(value || "") ? safeRichHtml(value) : formatted(value || "");
  return `<div class="rich-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Lesson content" data-rich="${mi}-${li}">${html || "<p><br></p>"}</div>`;
}
function richCommand(mi, li, command) {
  const key = `${mi}-${li}`, el = $(`[data-rich="${key}"]`);
  if (!el) return;
  el.focus();
  const saved = richRanges.get(key);
  if (saved) { const selection = getSelection(); selection.removeAllRanges(); selection.addRange(saved); }
  if (command === "image") {
    const input = document.createElement("input"); input.type = "file"; input.accept = ".png,.jpg,.jpeg,.webp";
    input.onchange = async () => { if (!input.files[0]) return; const fd = new FormData(); fd.append("file", input.files[0]); uploadsInProgress++; try { const uploaded = await api("upload", fd); el.focus(); const range = richRanges.get(key); if (range) { const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); } document.execCommand("insertHTML", false, `<figure><img src="/files/${encodeURIComponent(uploaded.file)}" alt="Course image" width="70%"><figcaption>Image caption</figcaption></figure><p><br></p>`); const lesson = draft.modules[mi]?.lessons[li]; if (lesson) lesson.text = safeRichHtml(el.innerHTML); toast("Image added"); } catch (error) { toast(error.message); } finally { uploadsInProgress--; } };
    input.click(); return;
  }
  if (command === "table") document.execCommand("insertHTML", false, "<table><tbody><tr><th>Heading</th><th>Heading</th></tr><tr><td>Cell</td><td>Cell</td></tr></tbody></table><p><br></p>");
  else if (command === "callout") document.execCommand("insertHTML", false, '<blockquote><strong>Key idea</strong><br>Add a helpful note for learners.</blockquote><p><br></p>');
  else if (command === "diagram") document.execCommand("insertHTML", false, '<table class="diagram-table"><tbody><tr><td>Start</td><td>→</td><td>Next step</td><td>→</td><td>Outcome</td></tr></tbody></table><p><br></p>');
  else if (["bold", "italic", "underline", "insertUnorderedList", "insertOrderedList"].includes(command)) document.execCommand(command);
  else if (command.startsWith("table-")) {
    const selection = getSelection(), cell = selection?.anchorNode?.nodeType === 1 ? selection.anchorNode.closest("td,th") : selection?.anchorNode?.parentElement?.closest("td,th");
    const table = cell?.closest("table");
    if (!table) return toast("Place the cursor in a table first");
    const index = cell.cellIndex;
    if (command === "table-add-column") [...table.rows].forEach((row) => { const newCell = document.createElement(row.cells[0]?.tagName === "TH" ? "th" : "td"); newCell.textContent = row.cells[0]?.tagName === "TH" ? "Heading" : "Cell"; row.insertBefore(newCell, row.cells[index + 1] || null); });
    if (command === "table-delete-column") { if (table.rows[0].cells.length < 2) return toast("A table needs at least one column"); [...table.rows].forEach((row) => row.deleteCell(index)); }
    if (command === "table-add-row") { const row = table.insertRow(cell.parentElement.rowIndex + 1); for (let i = 0; i < table.rows[0].cells.length; i++) { const newCell = document.createElement("td"); newCell.textContent = "Cell"; row.append(newCell); } }
    if (command === "table-delete-row") { if (table.rows.length < 2) return toast("A table needs at least one row"); table.deleteRow(cell.parentElement.rowIndex); }
  }
  else if (command === "resize-block") {
    const selection = getSelection(), node = selection?.anchorNode?.nodeType === 1 ? selection.anchorNode : selection?.anchorNode?.parentElement;
    const block = node?.closest("img,table");
    if (!block) return toast("Select an image or place the cursor in a table first");
    const width = prompt("Block width (%)", block.getAttribute("width")?.replace("%", "") || "80");
    if (width === null) return;
    block.setAttribute("width", `${Math.max(20,Math.min(100,parseInt(width,10)||80))}%`);
  }
  else if (command.startsWith("format:")) document.execCommand("formatBlock", false, command.slice(7));
  else if (command.startsWith("align:")) document.execCommand(command.slice(6));
  const selection = getSelection(); if (selection?.rangeCount) richRanges.set(key, selection.getRangeAt(0).cloneRange());
  const lesson = draft.modules[mi]?.lessons[li]; if (lesson) lesson.text = safeRichHtml(el.innerHTML);
}
function formatLesson(mi, li, mark) {
  let el = $("[name=m" + mi + "l" + li + "text]"),
    start = el.selectionStart,
    end = el.selectionEnd,
    t = el.value.slice(start, end) || "Text";
  el.setRangeText(mark + t + (mark === "## " ? "" : mark), start, end, "end");
  el.focus();
  el.setSelectionRange(start + mark.length, start + mark.length + t.length);
}
function preview() {
  sync();
  let lessons = draft.modules.flatMap((m) =>
    m.lessons.map((l) => ({ ...l, module: m.title })),
  );
  modal(
    data($("main form")).title || "Course preview",
    join(
      lessons,
      (l) =>
        '<div class="entry"><h3>' +
        esc(l.module + " · " + l.title) +
        '</h3><div class="prose">' +
        formatted(l.text) +
        esc(
          l.type === "Quiz"
            ? "\n" +
                (l.questions || [])
                  .map((q) => q.title + "\n" + q.options.join(" / "))
                  .join("\n")
            : "",
        ) +
        "</div>" +
        (l.file ? link("Resource", apiUrl("/files/" + l.file)) : "") +
        "</div>",
    ),
    true,
  );
}
function answerText(q) {
  return [q.answer]
    .flat()
    .map((n) => q.options[n])
    .join(" · ");
}
function question(q = {}, fn = (x) => act("bank", x)) {
  modal(
    "Choice question",
    form(
      input("Question", "title", q.title) +
        area("Options · one per line", "options", q.options?.join("\n")) +
        input(
          "Correct options · enter 1 for the first, or 1,3 for multiple",
          "answer",
          [q.answer ?? 0]
            .flat()
            .map((n) => n + 1)
            .join(","),
        ) +
        area(
          "Explanation shown after passing",
          "explanation",
          q.explanation,
          false,
        ),
      (b) =>
        fn({
          ...b,
          id: q.id,
          answer: b.answer.includes(",")
            ? [...new Set(b.answer.split(",").map((n) => +n - 1))].sort(
                (a, b) => a - b,
              )
            : +b.answer - 1,
          options: b.options.split("\n").map((x) => x.trim()),
        }),
    ),
  );
}
const remove = (collection, id) =>
  flat("Remove", () => act("remove", { collection, id }), "trash-2");
function bank() {
  return (
    title(
      "Question bank",
      "Reuse questions across quizzes. Existing quizzes keep their own copies.",
      primary("New question", () => question()),
    ) +
    box(
      "Saved questions",
      join(S.bank, (q) =>
        entry(
          q.title,
          "Correct answer: " + answerText(q),
          btn("Edit", () => question(q)) + remove("bank", q.id),
        ),
      ),
    )
  );
}
function ticket(context = "") {
  modal(
    "Raise a concern",
    form(
      input("Subject", "subject") +
        input("Course or lesson", "context", context, "text", false) +
        area("How can we help?", "text"),
      (b) => act("ticket", b, "Concern submitted"),
      "Submit concern",
    ),
  );
}
function support() {
  return (
    title(
      "Support",
      "Follow up on concerns and course questions.",
      staff ? "" : primary("Raise a concern", () => ticket()),
    ) +
    box(
      "Conversations",
      join([...S.tickets].reverse(), (t) =>
        entry(
          t.subject,
          user(t.u).name + " · " + dt(t.at) + " · " + t.context,
          tag(t.status, t.status === "Open" ? "gold" : "green") +
            btn("View", () =>
              modal(
                t.subject,
                join(t.messages, (m) => entry(m.name, m.text)) +
                  form(
                    (staff
                      ? select(
                          "Status",
                          "status",
                          [
                            "Open",
                            "In progress",
                            "Awaiting student",
                            "Resolved",
                            "Closed",
                          ],
                          t.status,
                        )
                      : "") + area("Reply", "text", "", !staff),
                    (b) => act("reply", { ...b, id: t.id }),
                    staff ? "Update ticket" : "Send reply",
                  ),
              ),
            ),
        ),
      ),
    )
  );
}
function notifications() {
  const unreadOnly = Boolean(window.__atlasUnreadOnly);
  const items = unreadOnly ? S.alerts.filter((x) => !x.read) : S.alerts;
  const targetPage = (text) => {
    const t = String(text || "").toLowerCase();
    if (t.includes("certificate")) return "Certificates";
    if (t.includes("ticket") || t.includes("concern")) return "Support";
    if (t.includes("authenticator") || t.includes("mfa")) return "Settings";
    if (t.includes("course") || t.includes("assigned")) return staff ? "Courses" : "My courses";
    return "";
  };
  return (
    title(
      "Notifications",
      "Account, course and support updates.",
      btn(unreadOnly ? "Show all" : "Unread only", () => { window.__atlasUnreadOnly = !unreadOnly; render(); }) +
        btn("Mark all read", () => act("read")) +
        (can("Communications")
          ? primary("Announcement", () =>
              modal(
                "Send announcement",
                form(
                  select("Audience", "group", [
                    ["", "All students"],
                    ...groups(),
                  ]) + area("Message", "text"),
                  (b) => act("announce", b),
                  "Send",
                ),
              ),
            )
          : ""),
    ) +
    box(
      unreadOnly ? `Unread (${items.length})` : `Inbox (${items.length})`,
      items.length
        ? join(items, (x) => {
            const dest = targetPage(x.text);
            return entry(x.text, time(x.at), (x.read ? "" : tag("New")) + (dest ? btn("Open", () => go(dest), "arrow-right") : ""));
          })
        : "<p>No notifications to show.</p>",
    )
  );
}
function calendar() {
  let events = [
    ...S.events,
    ...S.enrollments
      .filter((e) => e.due && !e.completed)
      .map((e) => ({
        date: e.due,
        title: course(e).title + " due",
        student: user(e.u).name,
      })),
  ];
  return (
    title(
      "Calendar",
      "Course deadlines and shared events · UTC",
      can("Communications")
        ? primary("New event", () =>
            modal(
              "Calendar event",
              form(
                input("Event title", "title") +
                  input("Date", "date", today(), "date"),
                (b) => act("event", b),
              ),
            ),
          )
        : "",
    ) +
    box(
      "Agenda",
      join(
        events.sort((a, b) => a.date.localeCompare(b.date)),
        (x) =>
          entry(
            x.title,
            dt(x.date) + (staff && x.student ? " · " + x.student : ""),
            (x.date < today() ? tag("Past", "") : "") +
              (x.id && can("Communications") ? remove("events", x.id) : ""),
          ),
      ),
    )
  );
}
const courseOptions = () => [
  ["", "All courses"],
  ...S.courses.map((c) => [c.id, c.title]),
];
function rules() {
  return (
    title(
      "Automations",
      "Rules run every minute, once per matching enrollment, including existing records.",
      primary("New rule", () =>
        modal(
          "Automation rule",
          form(
            select("When", "trigger", [
              "Inactive",
              "Deadline",
              "Completed",
              "Recertification",
              "Enrolled",
              "Failed",
            ]) +
              select("For course", "c", courseOptions()) +
              input(
                "Days inactive, days before due / expiry, or failed attempts",
                "days",
                3,
                "number",
                true,
                "min=1",
              ) +
              select("Action", "actionType", [
                ["Notify", "Notify student"],
                "Alert admin",
                ["Assign", "Assign course"],
                ["Restart", "Reset cycle for recertification"],
              ]) +
              select("Course to assign", "target", courseOptions().slice(1)) +
              area(
                "Notification message",
                "text",
                "Please review your learning progress.",
                false,
              ),
            (b) => act("rule", { ...b, days: +b.days }),
            "Enable rule",
          ),
        ),
      ),
    ) +
    box(
      "Active rules",
      join(S.rules, (r) =>
        entry(
          r.trigger +
            " · " +
            (find(S.courses, r.c)?.title || "All courses") +
            " → " +
            r.action,
          r.days +
            " days / attempts · " +
            r.sent.length +
            " matches · " +
            r.text,
          remove("rules", r.id),
        ),
      ),
    )
  );
}
function securityPanel() {
  async function update(action, b = {}) {
    let fromProfile = dialog.open;
    await act(action, b);
    if ((action === "mfa_enable" || action === "mfa_recovery") && Array.isArray(S?.recoveryCodes) && S.recoveryCodes.length) {
      const codesText = S.recoveryCodes.join("\n");
      modal("Save your MFA recovery codes", `<p>Store these 8 single-use codes in a safe place. Each code can be used once if you lose access to your authenticator app.</p><pre class="secret">${esc(codesText)}</pre><div class="row">${btn("Copy codes", () => { navigator.clipboard.writeText(codesText); toast("Recovery codes copied"); }, "copy")}${primary("I saved these codes", () => dialog.close())}</div>`);
      return;
    }
    if (fromProfile) profile();
  }
  return S.security?.mfaEnabled
    ? `<p class="security-active">Authenticator protection is enabled. Sign in with your password and a six-digit code (or a one-time recovery code).</p><p>${U.recoveryCodesLeft || 0} recovery code(s) remaining.</p><div class="row">${btn("Generate new recovery codes", () => update("mfa_recovery"), "key-round")}</div>`
    : S.security?.mfaPending
      ? `<div class="setup-qr"><img src="${esc(S.security.qr)}" alt="Authenticator setup QR code"><div><h3>Scan with your authenticator app</h3><p>Or enter this time-based setup key manually.</p><pre class="secret">${esc(S.security.setupSecret)}</pre>${btn("Copy setup key",()=>navigator.clipboard.writeText(S.security.setupSecret),"copy")}</div></div>${form(input("Six-digit authenticator code", "code", "", "text", true, 'inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code"'), (b) => update("mfa_enable", b), "Verify and continue")}`
      : `<p>Use Google Authenticator, Microsoft Authenticator or another TOTP app.</p>${primary("Set up authenticator", () => update("mfa_start"), "shield-check")}`;
}
function administrators() {
  const adminBadges = (u) =>
    tag(u.active ? "Active" : "Disabled") +
    tag(u.mfaEnabled ? "MFA active" : "Pending MFA", u.mfaEnabled ? "green" : "") +
    (u.mustChangePassword ? tag("Pending password change") : "");
  return title("Administrators","Manage delegated administrator access.",primary("Add administrator",()=>editUser({},true),"user-plus"))+
    box("Super administrator",entry(U.name,U.email,tag("Owner")+tag(U.mfaEnabled?"MFA active":"Pending MFA",U.mfaEnabled?"green":"")))+
    box("Administrators",join(S.users.filter(u=>u.role==="admin"),u=>entry(u.name,u.email+" · "+(u.permissions||[]).join(", "),adminBadges(u)+btn("Edit",()=>editUser(u,true))+(u.mfaEnabled?btn("Reset MFA",()=>act("reset_mfa",{id:u.id},"MFA reset. Admin must re-enroll on next sign-in.")):"")+btn(u.active?"Disable":"Enable",()=>act("toggle",{id:u.id})))));
}
function settings() {
  let security = securityPanel();
  return (
    title(
      "Settings",
      S.mail
        ? "SMTP configured. Check the audit log for delivery errors."
        : "In-app notifications enabled. External email is off.",
    ) +
    box(
      "Workspace",
      `<br>` +
        form(
          input("Workspace name", "brand", S.settings.brand) +
            input("Certificate signatory", "signature", S.settings.signature) +
            input("Course survey question", "survey", S.settings.survey),
          (b) => act("settings", b),
        ),
    ) +
    box("Administrator security", security) +
    (can("Communications")
      ? box(
          "Email queue",
          S.mailQueue?.length
            ? `<div class="row">${btn("Retry all", () => act("mail_retry", { id: "all" }, "All queued emails reset for retry"), "rotate-cw")}</div>` +
              table(
                ["Recipient", "Subject", "Attempts", "Status", ""],
                S.mailQueue.map((m) => [
                  esc(m.to),
                  esc(m.subject || ""),
                  m.attempts || 0,
                  tag((m.attempts || 0) >= 5 ? "Failed" : m.attempts ? "Retrying" : "Queued", (m.attempts || 0) >= 5 ? "" : ""),
                  btn("Retry", () => act("mail_retry", { id: m.id }, "Email queued for retry"), "rotate-cw"),
                ]),
              )
            : `<p>No emails currently queued.${S.mail ? "" : " SMTP is not configured."}</p>`,
        )
      : "")
  );
}
function audit() {
  return (
    title("Audit log", "Most recent 500 recorded actions.") +
    box(
      "Activity",
      table(
        ["Time", "User", "Action", "Details"],
        S.audit.map((x) => [
          time(x.at),
          esc(x.name),
          esc(x.action),
          esc(x.detail),
        ]),
      ),
      filter(),
    )
  );
}
function reports() {
  let E = S.enrollments.filter(
      (e) =>
        (!report.from ||
          new Date(e.created).toISOString().slice(0, 10) >= report.from) &&
        (!report.to ||
          new Date(e.created).toISOString().slice(0, 10) <= report.to) &&
        (!report.c || report.c === e.c) &&
        (!report.group || report.group === user(e.u).group),
    ),
    A = E.flatMap((e) => e.attempts),
    R = E.filter((e) => e.feedback),
    cols = [
      "Student",
      "Email",
      "Group",
      "Course",
      "Version",
      "Enrolled",
      "Progress",
      "Minutes",
      "Attempts",
      "Scores",
      "Deadline",
      "Updated",
      "Completed",
      "Rating",
      "Feedback",
      "Access",
    ];
  let url = new URLSearchParams(report);
  return (
    title(
      "Reports",
      "Explore performance and export a custom report.",
      btn(
        "Customize columns",
        () =>
          modal(
            "Export columns",
            form(
              cols
                .map((c) =>
                  check(
                    c,
                    "cols",
                    c,
                    !report.columns || report.columns.includes(c),
                  ),
                )
                .join(""),
              (_, f) => {
                report.columns = multi(f, "cols");
                if (!report.columns.length) delete report.columns;
                render();
              },
            ),
          ),
        "sliders-horizontal",
      ) +
        btn(
          "Schedule",
          () =>
            modal(
              "Schedule this report",
              form(
                `<p>${S.mail ? "CSV delivery to " + esc(U.email) : "Email disabled. The latest CSV will appear here with an in-app notification."}</p>` +
                  select("Repeat every", "days", [
                    [1, "Day"],
                    [7, "Week"],
                    [30, "30 days"],
                  ]),
                (b) => act("job", { ...report, days: +b.days }),
                "Schedule",
              ),
            ),
          "calendar",
        ),
    ) +
    `<div class="between"><div class="row">${
      ["from", "to"]
        .map((k) =>
          input(
            "Enrolled " + k,
            k,
            report[k],
            "date",
            false,
            'data-change="' +
              bind((v) => {
                report[k] = v;
                render();
              }) +
              '"',
          ),
        )
        .join("") +
      select("", "c", courseOptions(), report.c, (v) => {
        report.c = v;
        render();
      })
    }${select(
      "",
      "group",
      [["", "All groups"], ...groups()],
      report.group,
      (v) => {
        report.group = v;
        render();
      },
    )}</div><div class="row">${["csv", "xlsx", "pdf"].map((k) => link(k.toUpperCase(), apiUrl("/report/" + k + "?" + url))).join("")}</div></div>` +
    stats([
      [
        "Avg. progress",
        avg(E.map(percent)) + "%",
        "chart-column",
        E.length + " enrollments",
      ],
      [
        "Avg. score",
        avg(A.map((a) => a.score)) + "%",
        "list-checks",
        A.length + " attempts",
      ],
      [
        "Overdue",
        E.filter((e) => !e.completed && e.due && e.due < today()).length,
        "clock",
        "Unfinished courses",
      ],
      [
        "Feedback",
        R.length
          ? (sum(R.map((e) => +e.feedback.rating)) / R.length).toFixed(1) + "/5"
          : "—",
        "star",
        R.length + " surveys",
      ],
    ]) +
    (() => {
      const selectedCourse = report.c ? S.courses.find((c) => c.id === report.c) : null;
      if (!selectedCourse || !selectedCourse.lessons?.length) return "";
      const total = E.length || 1;
      return box(
        "Lesson completion & drop-off funnel · " + selectedCourse.title,
        table(
          ["#", "Lesson", "Format", "Completed", "Completion rate"],
          selectedCourse.lessons.map((l, i) => {
            const doneCount = E.filter((e) => (e.done || []).includes(l.id)).length;
            const pct = E.length ? Math.round((doneCount / total) * 100) : 0;
            return [i + 1, esc(l.title), esc(l.type), `${doneCount} / ${E.length}`, bar(pct)];
          }),
        ),
      );
    })() +
    box(
      "Student activity",
      table(
        ["Student", "Course", "Progress", "Time", "Last update", ""],
        E.map((e) => [
          esc(user(e.u).name),
          esc(course(e).title),
          bar(percent(e)),
          dur(e.seconds),
          time(e.updated),
          btn("Details", () => record(e)),
        ]),
      ),
      filter(),
    ) +
    box(
      "Scheduled reports",
      join(S.jobs, (j) =>
        entry(
          "Every " +
            j.days +
            " day(s) · " +
            (find(S.courses, j.c)?.title || "All courses"),
          "Next run " + time(j.next),
          (j.generated ? link("Latest CSV", "/scheduled/" + j.id) : "") +
            remove("jobs", j.id),
        ),
      ),
    )
  );
}
safe(async () => {
  S = await api("state");
  const route = history.state?.atlasPage
    ? { page: history.state.atlasPage, args: history.state.args || [] }
    : routeFromLocation();
  showPage(route.page, route.args);
  history.replaceState({ atlasPage: route.page, args: route.args }, "", routeFor(route.page, route.args));
})();
async function refreshNotifications() {
  if (!S?.me || S.onboarding || document.hidden || polling) return;
  const owner=S.me; polling=true;
  try {
    const state=await api("state");
    if (S?.me!==owner) return;
    if (!state.me || state.onboarding) { S=state; render(); return; }
    showNotifications(state);
    const changed=JSON.stringify(state.alerts)!==JSON.stringify(S.alerts);
    const certChanged=JSON.stringify(state.certs)!==JSON.stringify(S.certs);
    const courseChanged=JSON.stringify([state.courses,state.enrollments])!==JSON.stringify([S.courses,S.enrollments]);
    S.alerts=state.alerts; S.certs=state.certs;
    document.querySelector(".bell")?.classList.toggle("dot",S.alerts.some(a=>!a.read));
    if (!dialog.open && ((["Notifications","Certificates"].includes(page) && (changed || certChanged)) ||
       (user(owner)?.role==="student" && ["Dashboard","My courses","Progress"].includes(page) && (courseChanged || changed || certChanged)))) {
      S=state; render();
    }
  } catch {} finally {polling=false;}
}
setInterval(refreshNotifications,5000);
window.addEventListener("focus",refreshNotifications);
document.addEventListener("visibilitychange",refreshNotifications);
