/* Tuấn PC Mobile – màn hình nền phong cách Windows 10 */
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "html") e.innerHTML = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) e.append(k);
  return e;
};
const store = {
  get(k, d) { try { const v = localStorage.getItem("tpc." + k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem("tpc." + k, JSON.stringify(v)); } catch (_) {} },
};
const isPhone = () => window.innerWidth < 760;

/* ================== Trình quản lý cửa sổ ================== */
let zTop = 10, winSeq = 0;
const wins = new Map();

function openWindow(app, opts = {}) {
  if (app.single) {
    for (const w of wins.values()) if (w.app.id === app.id) { focusWin(w); w.el.classList.remove("min"); return w; }
  }
  const id = ++winSeq;
  const W = Math.min(app.w || 560, window.innerWidth - 20);
  const H = Math.min(app.h || 420, window.innerHeight - 110);
  const off = (id % 6) * 26;
  const body = el("div", { class: "wbody" });
  const title = el("div", { class: "t-title" }, app.name);
  const win = el("div", { class: "win" },
    el("div", { class: "titlebar" },
      el("div", { class: "t-ic" }, app.icon), title,
      el("button", { title: "Thu nhỏ", onclick: (e) => { e.stopPropagation(); minimize(w); } }, "—"),
      el("button", { title: "Phóng to", onclick: (e) => { e.stopPropagation(); win.classList.toggle("max"); } }, "☐"),
      el("button", { class: "x", title: "Đóng", onclick: (e) => { e.stopPropagation(); closeWin(w); } }, "✕")),
    body, el("div", { class: "resize" }));
  win.style.left = (20 + off) + "px"; win.style.top = (20 + off) + "px";
  win.style.width = W + "px"; win.style.height = H + "px";
  if (isPhone() || opts.max) win.classList.add("max");
  $("#windows").append(win);

  const task = el("button", { class: "task", onclick: () => {
    if (win.classList.contains("min")) { win.classList.remove("min"); focusWin(w); }
    else if (win.classList.contains("focus")) minimize(w);
    else focusWin(w);
  } }, app.icon, el("span", {}, app.name));
  $("#tasks").append(task);

  const w = { id, app, el: win, body, task, setTitle: (t) => { title.textContent = t; task.querySelector("span").textContent = t; } };
  wins.set(id, w);
  win.addEventListener("pointerdown", () => focusWin(w), true);
  dragify(w);
  focusWin(w);
  app.create(body, w, opts);
  closeStart();
  return w;
}
function focusWin(w) {
  for (const o of wins.values()) { o.el.classList.remove("focus"); o.task.classList.remove("active"); }
  w.el.style.zIndex = ++zTop; w.el.classList.add("focus"); w.task.classList.add("active");
}
function minimize(w) { w.el.classList.add("min"); w.el.classList.remove("focus"); w.task.classList.remove("active"); }
function closeWin(w) { if (w.onclose) w.onclose(); w.el.remove(); w.task.remove(); wins.delete(w.id); }

function dragify(w) {
  const bar = $(".titlebar", w.el), grip = $(".resize", w.el);
  let mode = null, sx, sy, ox, oy, ow, oh, lastTap = 0;
  const start = (m) => (e) => {
    if (e.target.tagName === "BUTTON") return;
    if (m === "move") {
      const now = Date.now();
      if (now - lastTap < 300) { w.el.classList.toggle("max"); lastTap = 0; return; }
      lastTap = now;
      if (w.el.classList.contains("max")) return;
    }
    mode = m; sx = e.clientX; sy = e.clientY;
    ox = w.el.offsetLeft; oy = w.el.offsetTop; ow = w.el.offsetWidth; oh = w.el.offsetHeight;
    e.target.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (!mode) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (mode === "move") { w.el.style.left = (ox + dx) + "px"; w.el.style.top = Math.max(0, oy + dy) + "px"; }
    else { w.el.style.width = Math.max(240, ow + dx) + "px"; w.el.style.height = Math.max(160, oh + dy) + "px"; }
  };
  const end = () => { mode = null; };
  bar.addEventListener("pointerdown", start("move")); bar.addEventListener("pointermove", move); bar.addEventListener("pointerup", end);
  grip.addEventListener("pointerdown", start("size")); grip.addEventListener("pointermove", move); grip.addEventListener("pointerup", end);
}

/* ================== Ứng dụng ================== */
const APPS = {};

/* ---- Trình duyệt ---- */
APPS.browser = {
  id: "browser", name: "Trình duyệt", icon: "🌐", color: "#1a73e8", w: 760, h: 520,
  create(body, w, opts) {
    const hist = [], fwd = [];
    const addr = el("input", { type: "url", placeholder: "Nhập địa chỉ hoặc từ khóa", enterkeyhint: "go", autocapitalize: "off", autocorrect: "off" });
    const frame = el("iframe", { class: "app", referrerpolicy: "no-referrer-when-downgrade",
      sandbox: "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation" });
    const tip = el("div", { class: "bbar" }, el("span", { style: "flex:1" }, "Trang trắng trơn? Trang đó chặn mở lồng."),
      el("button", { onclick: () => openOutside() }, "Mở bằng Safari ↗"));
    tip.style.display = "none";
    const home = el("div", { class: "bhome" });
    const fill = el("div", { class: "fill", style: "overflow:hidden" }, frame, home);
    let current = "";

    // Chế độ hiển thị: di động hoặc giao diện máy tính (khung rộng rồi thu nhỏ cho vừa)
    let mode = store.get("bmode", "1024");
    const modeSel = el("select", { class: "btn", title: "Chế độ hiển thị", style: "padding:0 4px;max-width:92px" },
      el("option", { value: "m" }, "📱 Di động"), el("option", { value: "1024" }, "🖥️ 1024"), el("option", { value: "1280" }, "🖥️ 1280"), el("option", { value: "1600" }, "🖥️ 1600"));
    modeSel.value = mode;
    modeSel.addEventListener("change", () => { mode = modeSel.value; store.set("bmode", mode); layout(); if (current) frame.src = current; });
    function layout() {
      const r = fill.getBoundingClientRect();
      if (mode === "m" || r.width < 10) { frame.style.width = frame.style.height = frame.style.transform = ""; return; }
      const vw = +mode, sc = r.width / vw;
      if (sc >= 1) { frame.style.width = frame.style.height = frame.style.transform = ""; return; }
      frame.style.transformOrigin = "0 0";
      frame.style.width = vw + "px";
      frame.style.height = (r.height / sc) + "px";
      frame.style.transform = "scale(" + sc + ")";
    }
    const ro = new ResizeObserver(layout); ro.observe(fill); w.onclose = () => ro.disconnect();

    function normalize(q) {
      q = q.trim();
      if (!q) return "";
      if (/^https?:\/\//i.test(q)) return q;
      if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(q) && !/\s/.test(q)) return "https://" + q;
      return "https://www.google.com/search?igu=1&hl=vi&q=" + encodeURIComponent(q);
    }
    function show(url) {
      current = url;
      if (!url) { home.style.display = ""; tip.style.display = "none"; addr.value = ""; frame.removeAttribute("src"); w.setTitle("Trình duyệt"); return; }
      home.style.display = "none"; tip.style.display = "";
      addr.value = url.includes("igu=1&hl=vi&q=") ? decodeURIComponent(url.split("q=")[1]) : url;
      frame.src = url;
      try { w.setTitle(new URL(url).hostname.replace(/^www\./, "")); } catch (_) {}
    }
    function go(q) { const u = normalize(q); if (!u) return; hist.push(current); fwd.length = 0; show(u); }
    function openOutside() { if (current) window.open(current.replace("igu=1&", ""), "_blank", "noopener"); }

    const quick = [
      ["G", "Google", "https://www.google.com/webhp?igu=1&hl=vi"],
      ["W", "Wikipedia", "https://vi.wikipedia.org/"],
      ["▶", "YouTube", "https://www.youtube.com/"],
      ["📰", "VnExpress", "https://vnexpress.net/"],
      ["⚖️", "Thư viện PL", "https://thuvienphapluat.vn/"],
      ["🗺️", "Bản đồ", "https://www.openstreetmap.org/"],
      ["🌦️", "Thời tiết", "https://wttr.in/Quang_Tri?lang=vi"],
      ["🎮", "Trò chơi", "https://play2048.co/"],
    ];
    const hf = el("form", { onsubmit: (e) => { e.preventDefault(); go(hi.value); hi.blur(); } });
    const hi = el("input", { type: "text", placeholder: "Tìm kiếm Google hoặc nhập địa chỉ", enterkeyhint: "search" });
    hf.append(hi);
    home.append(el("h2", {}, "🌐 Trình duyệt"), hf,
      el("div", { class: "qlinks" }, ...quick.map(([i, n, u]) => el("button", { class: "ql", onclick: () => go(u) }, el("b", {}, i), n))),
      el("p", { class: "bnote" }, "Chọn 🖥️ ở thanh địa chỉ để xem giao diện máy tính (xoay ngang điện thoại để chữ to hơn), 📱 để xem dạng di động. Trang được mở ngay trong cửa sổ này. Trang nào chặn hiển thị lồng (trắng trơn) thì bấm ↗ để mở bằng Safari."));

    const form = el("form", { style: "display:contents", onsubmit: (e) => { e.preventDefault(); go(addr.value); addr.blur(); } }, addr);
    const bar = el("div", { class: "toolbar" },
      el("button", { title: "Quay lại", onclick: () => { if (hist.length) { fwd.push(current); show(hist.pop()); } } }, "←"),
      el("button", { class: "hide-sm", title: "Tiến", onclick: () => { if (fwd.length) { hist.push(current); show(fwd.pop()); } } }, "→"),
      el("button", { title: "Tải lại", onclick: () => { if (current) frame.src = current; } }, "⟳"),
      el("button", { title: "Trang chủ", onclick: () => { hist.push(current); show(""); } }, "⌂"),
      form, modeSel,
      el("button", { title: "Mở bằng Safari", onclick: openOutside }, "↗"));
    body.append(el("div", { class: "col" }, bar, tip, fill));
    show("");
    if (opts.query) go(opts.query);
  },
};

/* ---- Máy ảo ---- */
const vmApp = (id, name, icon, boot, color) => ({
  id, name, icon, color, w: 720, h: 560, single: true,
  create(body) { body.append(el("iframe", { class: "app", src: "vm.html" + (boot ? "?boot=" + boot : ""), allow: "fullscreen" })); },
});
APPS.kolibri = vmApp("kolibri", "KolibriOS", "🖥️", "kolibri", "#5c2d91");
APPS.reactos = vmApp("reactos", "ReactOS (giống Windows)", "🪟", "reactos", "#0063b1");
APPS.tinycore = vmApp("tinycore", "Tiny Core Linux", "🐧", "tinycore", "#e0a100");
APPS.freedos = vmApp("freedos", "FreeDOS", "⌨️", "freedos", "#333");
APPS.vm = vmApp("vm", "Máy ảo (ISO/ổ cứng)", "💽", "", "#00796b");

/* ---- Notepad ---- */
APPS.notepad = {
  id: "notepad", name: "Notepad", icon: "📝", color: "#2b88d8", w: 520, h: 420,
  create(body, w) {
    const ta = el("textarea", { class: "note", spellcheck: "false", placeholder: "Ghi chú được lưu tự động trên máy…" });
    ta.value = store.get("note", "");
    ta.addEventListener("input", () => store.set("note", ta.value));
    const bar = el("div", { class: "toolbar" },
      el("button", { onclick: () => { if (!ta.value || confirm("Xóa toàn bộ ghi chú?")) { ta.value = ""; store.set("note", ""); } } }, "Mới"),
      el("button", { onclick: () => download(new Blob([ta.value], { type: "text/plain;charset=utf-8" }), "Ghi chú.txt") }, "Tải xuống .txt"),
      el("button", { onclick: () => navigator.clipboard && navigator.clipboard.writeText(ta.value) }, "Sao chép"));
    body.append(el("div", { class: "col" }, bar, el("div", { class: "fill" }, ta)));
  },
};

/* ---- Máy tính ---- */
APPS.calc = {
  id: "calc", name: "Máy tính", icon: "🧮", color: "#444", w: 320, h: 500,
  create(body) {
    let cur = "0", acc = null, op = null, fresh = true, exprText = "";
    const val = el("div", { class: "val" }, "0"), expr = el("div", { class: "expr" });
    const fmt = (n) => { if (!isFinite(n)) return "Lỗi"; const s = String(+n.toPrecision(12)); return s.length > 14 ? n.toExponential(8) : s; };
    const render = () => { val.textContent = cur.replace(".", ","); expr.textContent = exprText; };
    const calc = (a, b, o) => o === "+" ? a + b : o === "−" ? a - b : o === "×" ? a * b : o === "÷" ? a / b : b;
    const press = (k) => {
      if (/^\d$/.test(k)) { cur = fresh || cur === "0" ? k : cur + k; fresh = false; }
      else if (k === ",") { if (fresh) { cur = "0."; fresh = false; } else if (!cur.includes(".")) cur += "."; }
      else if ("+−×÷".includes(k)) {
        if (op && !fresh) acc = calc(acc, +cur, op); else if (acc === null || !op) acc = +cur;
        op = k; fresh = true; cur = fmt(acc); exprText = cur.replace(".", ",") + " " + k;
      } else if (k === "=") {
        if (op) { exprText += " " + (fresh ? fmt(acc) : cur).replace(".", ",") + " ="; acc = calc(acc, fresh ? acc : +cur, op); cur = fmt(acc); op = null; acc = null; fresh = true; }
      } else if (k === "C") { cur = "0"; acc = null; op = null; exprText = ""; fresh = true; }
      else if (k === "CE") { cur = "0"; fresh = true; }
      else if (k === "⌫") { if (!fresh) cur = cur.length > 1 ? cur.slice(0, -1) : "0"; }
      else if (k === "±") { cur = fmt(-cur); }
      else if (k === "%") { cur = fmt(acc !== null ? acc * cur / 100 : cur / 100); fresh = false; }
      else if (k === "x²") { cur = fmt(cur * cur); fresh = true; }
      else if (k === "√") { cur = fmt(Math.sqrt(+cur)); fresh = true; }
      else if (k === "1/x") { cur = fmt(1 / cur); fresh = true; }
      render();
    };
    const keys = ["%", "CE", "C", "⌫", "1/x", "x²", "√", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "±", "0", ",", "="];
    body.append(el("div", { class: "calc" }, el("div", { class: "disp" }, expr, val),
      el("div", { class: "keys" }, ...keys.map((k) => el("button", { class: /^[\d,±]$/.test(k) ? "n" : k === "=" ? "eq" : "", onclick: () => press(k) }, k)))));
  },
};

/* ---- Paint ---- */
APPS.paint = {
  id: "paint", name: "Paint", icon: "🎨", color: "#d83b01", w: 640, h: 480,
  create(body, w) {
    const colors = ["#000000", "#e81123", "#ff8c00", "#fff100", "#00b294", "#0078d7", "#5c2d91", "#ffffff"];
    let color = "#000000", size = 4;
    const cv = el("canvas"); const ctx = cv.getContext("2d");
    const holder = el("div", { class: "fill paint" }, cv);
    const sizeSel = el("select", { class: "btn", onchange: () => { size = +sizeSel.value; } });
    [2, 4, 8, 16, 32].forEach((s) => sizeSel.append(el("option", { value: s }, s + " px")));
    sizeSel.value = "4";
    const sw = colors.map((c) => { const b = el("button", { class: "swatch" + (c === color ? " on" : ""), style: "background:" + c, onclick: () => { color = c; sw.forEach((x) => x.classList.remove("on")); b.classList.add("on"); } }); return b; });
    const bar = el("div", { class: "toolbar", style: "flex-wrap:wrap" }, ...sw, sizeSel,
      el("button", { onclick: () => { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); } }, "Xóa"),
      el("button", { onclick: () => cv.toBlob((b) => download(b, "Bản vẽ.png")) }, "Lưu PNG"));
    body.append(el("div", { class: "col" }, bar, holder));
    function fit() {
      const r = holder.getBoundingClientRect(), d = window.devicePixelRatio || 1;
      if (r.width < 10) return;
      const old = cv.width ? ctx.getImageData(0, 0, cv.width, cv.height) : null;
      cv.width = r.width * d; cv.height = r.height * d; cv.style.width = r.width + "px"; cv.style.height = r.height + "px";
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height);
      if (old) ctx.putImageData(old, 0, 0);
    }
    requestAnimationFrame(fit);
    const ro = new ResizeObserver(fit); ro.observe(holder); w.onclose = () => ro.disconnect();
    let last = null;
    const pt = (e) => { const r = cv.getBoundingClientRect(), d = cv.width / r.width; return [(e.clientX - r.left) * d, (e.clientY - r.top) * d]; };
    cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); last = pt(e); draw(e); });
    cv.addEventListener("pointermove", (e) => { if (last) draw(e); });
    cv.addEventListener("pointerup", () => { last = null; });
    function draw(e) {
      const p = pt(e), d = window.devicePixelRatio || 1;
      ctx.strokeStyle = color; ctx.lineWidth = size * d; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(last[0], last[1]); ctx.lineTo(p[0], p[1]); ctx.stroke(); last = p;
    }
  },
};

/* ---- Cài đặt ---- */
APPS.settings = {
  id: "settings", name: "Cài đặt", icon: "⚙️", color: "#555", w: 460, h: 420, single: true,
  create(body) {
    const walls = [1, 2, 3, 4].map((n) => {
      const b = el("button", { class: store.get("wall", 1) === n ? "on" : "", onclick: () => { setWall(n); walls.forEach((x) => x.classList.remove("on")); b.classList.add("on"); } });
      b.style.backgroundImage = { 1: "radial-gradient(#3aa0ff,#06306b)", 2: "linear-gradient(135deg,#1d2b64,#6b3fa0,#f8a07a)", 3: "linear-gradient(160deg,#0f3d2e,#1f7a5a,#a8e0b8)", 4: "linear-gradient(#232526,#414345)" }[n];
      return b;
    });
    const dark = el("input", { type: "checkbox" }); dark.checked = store.get("dark", false);
    dark.addEventListener("change", () => { store.set("dark", dark.checked); document.body.classList.toggle("dark", dark.checked); });
    body.append(el("div", { class: "settings" },
      el("h3", {}, "Hình nền"), el("div", { class: "walls" }, ...walls),
      el("label", { class: "switch" }, "Chế độ tối cho cửa sổ", dark),
      el("div", { class: "switch" }, "Cài lên màn hình chính", el("span", { style: "font-size:12px;opacity:.7" }, "Safari → Chia sẻ → Thêm vào MH chính")),
      el("p", { style: "font-size:12px;opacity:.7" }, "Tuấn PC Mobile – giao diện web, dữ liệu ghi chú và cài đặt chỉ lưu trên máy này.")));
  },
};

function setWall(n) { document.body.dataset.wall = n; store.set("wall", n); }
function download(blob, name) {
  const a = el("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}

/* ================== Màn hình nền, menu Bắt đầu, thanh tác vụ ================== */
const DESK = ["browser", "reactos", "kolibri", "tinycore", "notepad", "calc", "paint", "freedos", "vm", "settings"];
for (const id of DESK) {
  const a = APPS[id];
  $("#icons").append(el("div", { class: "dicon", onclick: () => openWindow(a) },
    el("div", { class: "ic", style: "background:" + a.color }, a.icon), a.name));
}
const LIST = ["browser", "calc", "freedos", "kolibri", "reactos", "tinycore", "vm", "notepad", "paint", "settings"].sort((x, y) => APPS[x].name.localeCompare(APPS[y].name, "vi"));
for (const id of LIST) {
  const a = APPS[id];
  $("#startList").append(el("button", { class: "sitem", onclick: () => openWindow(a) }, el("span", { class: "ic" }, a.icon), a.name));
}
const TILES = [["browser", true], ["reactos"], ["kolibri"], ["calc"], ["notepad"], ["paint"], ["settings"], ["tinycore"], ["freedos"]];
for (const [id, wide] of TILES) {
  const a = APPS[id];
  $("#startTiles").append(el("button", { class: "tile" + (wide ? " wide" : ""), style: "background:" + a.color, onclick: () => openWindow(a) }, el("span", { class: "ic" }, a.icon), a.name));
}
function closeStart() { $("#start").hidden = true; $("#startBtn").classList.remove("on"); }
$("#startBtn").addEventListener("click", (e) => { e.stopPropagation(); const s = $("#start"); s.hidden = !s.hidden; $("#startBtn").classList.toggle("on", !s.hidden); });
$("#desktop").addEventListener("pointerdown", (e) => { if (!$("#start").hidden && !e.target.closest("#start")) closeStart(); });
$("#searchForm").addEventListener("submit", (e) => {
  e.preventDefault(); const q = $("#searchBox").value.trim(); if (!q) return;
  $("#searchBox").value = ""; $("#searchBox").blur(); openWindow(APPS.browser, { query: q });
});

function tick() {
  const d = new Date();
  $("#clock").innerHTML = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" }) + "<br>" + d.toLocaleDateString("vi-VN");
}
tick(); setInterval(tick, 10000);

setWall(store.get("wall", 1));
document.body.classList.toggle("dark", store.get("dark", false));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
