/* Tuấn PC Mobile – máy tính ảo v86 chạy trong trình duyệt */
"use strict";

const V86_VERSION = "latest";
const CDN = "https://cdn.jsdelivr.net/npm/v86@" + V86_VERSION + "/build/";
const BIOS_CDN = "https://cdn.jsdelivr.net/gh/copy/v86@master/bios/";
const LOCAL = "vendor/";

const $ = (id) => document.getElementById(id);
const logEl = $("log");
let emulator = null;
let currentConfig = null;
let paths = null;

function log(msg) {
  const t = new Date().toLocaleTimeString("vi-VN");
  logEl.textContent += "[" + t + "] " + msg + "\n";
  logEl.scrollTop = logEl.scrollHeight;
}
function setStatus(s) { $("status").textContent = s; }

window.addEventListener("error", (e) => log("Lỗi: " + (e.message || e)));
window.addEventListener("unhandledrejection", (e) => log("Lỗi: " + (e.reason && e.reason.message || e.reason)));

/* ---------- Tải thư viện v86 (ưu tiên bản trong kho, dự phòng CDN) ---------- */
async function exists(url) {
  try { const r = await fetch(url, { method: "HEAD", cache: "no-store" }); return r.ok; }
  catch (_) { return false; }
}
function loadScript(src) {
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error("Không tải được " + src));
    document.head.appendChild(s);
  });
}
async function ensureV86() {
  if (paths) return paths;
  const local = await exists(LOCAL + "v86.wasm");
  paths = local ? {
    lib: LOCAL + "libv86.js", wasm: LOCAL + "v86.wasm",
    bios: LOCAL + "seabios.bin", vga: LOCAL + "vgabios.bin",
    freedos: LOCAL + "freedos722.img", kolibri: LOCAL + "kolibri.img", tinycore: LOCAL + "tinycore.iso", reactos: LOCAL + "reactos.iso",
  } : {
    lib: CDN + "libv86.js", wasm: CDN + "v86.wasm",
    bios: BIOS_CDN + "seabios.bin", vga: BIOS_CDN + "vgabios.bin",
    freedos: LOCAL + "freedos722.img", kolibri: LOCAL + "kolibri.img", tinycore: LOCAL + "tinycore.iso", reactos: LOCAL + "reactos.iso",
  };
  log(local ? "Dùng thư viện v86 có sẵn trên trang." : "Dùng thư viện v86 từ CDN jsDelivr.");
  if (typeof V86 === "undefined" && typeof V86Starter === "undefined") {
    setStatus("Đang tải v86…");
    try { await loadScript(paths.lib); }
    catch (e) {
      if (local) { log("Thử lại bằng CDN…"); paths.lib = CDN + "libv86.js"; paths.wasm = CDN + "v86.wasm"; await loadScript(paths.lib); }
      else throw e;
    }
  }
  return paths;
}

/* ---------- Khởi động ---------- */
async function boot(kind, initialState) {
  if (emulator) { await stop(); }
  const p = await ensureV86();
  const ram = parseInt($("ram").value, 10);
  const cfg = {
    wasm_path: p.wasm,
    memory_size: ram * 1024 * 1024,
    vga_memory_size: 8 * 1024 * 1024,
    screen_container: $("screen"),
    bios: { url: p.bios },
    vga_bios: { url: p.vga },
    autostart: true,
    disable_mouse: false,
  };
  const meta = { kind, ram, files: {} };

  const BUILTIN = { freedos: ["FreeDOS", p.freedos, "fda"], kolibri: ["KolibriOS", p.kolibri, "fda"], tinycore: ["Tiny Core Linux", p.tinycore, "cdrom"], reactos: ["ReactOS", p.reactos, "cdrom"] };
  if (BUILTIN[kind]) {
    const [name, url, dev] = BUILTIN[kind];
    if (!(await exists(url))) {
      log("Không thấy ảnh " + name + " trên trang (" + url + "). Kiểm tra lượt build GitHub Actions.");
      setStatus("Thiếu ảnh " + name);
      return;
    }
    cfg[dev] = { url };
    if (kind === "reactos") {
      cfg.cdrom = { url, async: true }; // ISO lớn: chỉ tải phần cần đọc
      if (ram < 256) { cfg.memory_size = 256 * 1048576; meta.ram = 256; $("ram").value = "256"; log("ReactOS cần 256 MB RAM, đã tự chỉnh."); }
      log("ReactOS: đợi khoảng 3–5 phút. Khi hiện bảng chọn ngôn ngữ, bấm Enter; sau đó chọn \"Run ReactOS LiveCD\" (dùng ngay, không cần cài) và bấm Enter.");
    }
    if (kind === "tinycore" && ram < 128) { cfg.memory_size = 128 * 1048576; meta.ram = 128; $("ram").value = "128"; log("Tiny Core Linux cần 128 MB RAM, đã tự chỉnh."); }
  } else {
    const cd = $("cdFile").files[0], hd = $("hdFile").files[0], fd = $("fdFile").files[0];
    if (!cd && !hd && !fd) { alert("Anh chọn ít nhất một tệp ISO, ổ cứng hoặc đĩa mềm trước."); return; }
    if (cd) { cfg.cdrom = { buffer: cd, async: cd.size > 32 * 1048576 }; meta.files.cd = cd.name + "|" + cd.size; }
    if (hd) { cfg.hda = { buffer: hd, async: hd.size > 32 * 1048576 }; meta.files.hd = hd.name + "|" + hd.size; }
    if (fd) { cfg.fda = { buffer: fd }; meta.files.fd = fd.name + "|" + fd.size; }
    cfg.boot_order = cd ? 0x123 : (hd ? 0x312 : 0x321);
  }
  // Windows Vista/7/8/10 bắt buộc BIOS có ACPI (nếu không sẽ báo lỗi 0xc0000225)
  if (ram >= 512) cfg.acpi = true;
  if (initialState) cfg.initial_state = { buffer: initialState };

  const Ctor = typeof V86 !== "undefined" ? V86 : V86Starter;
  if (ram >= 512) log("Lưu ý: RAM " + ram + " MB rất nặng, Safari trên iPhone có thể tự đóng trang; Windows 7 trở lên chạy rất chậm trong máy ảo này.");
  log("Khởi động: " + (BUILTIN[kind] ? BUILTIN[kind][0] : "tệp của anh") + ", RAM " + meta.ram + " MB" + (initialState ? ", từ trạng thái đã lưu" : ""));
  setStatus("Đang khởi động…");
  emulator = new Ctor(cfg);
  currentConfig = meta;
  $("screenWrap").classList.add("on");
  $("keys").classList.add("on");
  emulator.add_listener("emulator-ready", () => { setStatus("Đang chạy"); log("Máy ảo đã sẵn sàng."); });
  emulator.add_listener("download-error", (e) => log("Lỗi tải tệp: " + (e && e.file_name || "")));
  $("screenWrap").scrollIntoView({ behavior: "smooth", block: "start" });
}

async function stop() {
  if (!emulator) return;
  try { await emulator.destroy(); } catch (_) { try { emulator.stop(); } catch (_) {} }
  emulator = null;
  $("screenWrap").classList.remove("on");
  $("keys").classList.remove("on");
  setStatus("Đã tắt");
  log("Đã tắt máy ảo.");
}

/* ---------- Lưu / phục hồi trạng thái (IndexedDB trên máy) ---------- */
function db() {
  return new Promise((ok, fail) => {
    const r = indexedDB.open("tuanpc", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("state");
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
}
async function dbPut(key, val) {
  const d = await db();
  return new Promise((ok, fail) => { const tx = d.transaction("state", "readwrite"); tx.objectStore("state").put(val, key); tx.oncomplete = ok; tx.onerror = () => fail(tx.error); });
}
async function dbGet(key) {
  const d = await db();
  return new Promise((ok, fail) => { const q = d.transaction("state").objectStore("state").get(key); q.onsuccess = () => ok(q.result); q.onerror = () => fail(q.error); });
}

async function saveState() {
  if (!emulator) return;
  setStatus("Đang lưu…");
  let st;
  const r = emulator.save_state((err, s) => { if (!err) st = s; });
  if (r && typeof r.then === "function") st = await r;
  if (!st) { await new Promise((ok) => setTimeout(ok, 500)); }
  if (!st) { log("Không lưu được trạng thái."); setStatus("Đang chạy"); return; }
  await dbPut("snapshot", { meta: currentConfig, state: st, at: Date.now() });
  log("Đã lưu trạng thái (" + (st.byteLength / 1048576).toFixed(1) + " MB) vào bộ nhớ của Safari.");
  setStatus("Đang chạy");
}

async function restoreState() {
  const snap = await dbGet("snapshot");
  if (!snap) { alert("Chưa có trạng thái nào được lưu."); return; }
  const m = snap.meta;
  $("ram").value = String(m.ram);
  if (m.kind === "files") {
    const pick = { cd: $("cdFile").files[0], hd: $("hdFile").files[0], fd: $("fdFile").files[0] };
    for (const k of Object.keys(m.files)) {
      const f = pick[k];
      if (!f || f.name + "|" + f.size !== m.files[k]) {
        alert("Cần chọn lại đúng tệp đã dùng khi lưu: " + m.files[k].split("|")[0]);
        return;
      }
    }
  }
  log("Phục hồi trạng thái lưu lúc " + new Date(snap.at).toLocaleString("vi-VN"));
  await boot(m.kind, snap.state);
}

/* ---------- Bàn phím ảo ---------- */
const SC = {
  esc: [0x01], tab: [0x0f], enter: [0x1c], bksp: [0x0e], space: [0x39],
  f1: [0x3b], f4: [0x3e], f5: [0x3f], f8: [0x42],
  up: [0xe0, 0x48], down: [0xe0, 0x50], left: [0xe0, 0x4b], right: [0xe0, 0x4d],
  win: [0xe0, 0x5b], alt: [0x38], ctrl: [0x1d], del: [0xe0, 0x53],
};
function press(...names) {
  if (!emulator) return;
  const down = [], up = [];
  for (const n of names) {
    const c = SC[n];
    down.push(...c);
    up.unshift(...(c.length === 2 ? [0xe0, c[1] | 0x80] : [c[0] | 0x80]));
  }
  emulator.keyboard_send_scancodes(down.concat(up));
}
const COMBO = { altf4: ["alt", "f4"], altab: ["alt", "tab"], cad: ["ctrl", "alt", "del"] };
document.querySelectorAll("[data-k]").forEach((b) => {
  b.addEventListener("click", () => { const k = b.dataset.k; press(...(COMBO[k] || [k])); });
});

const typer = $("typer");
$("btnKbd").addEventListener("click", () => { typer.value = ""; typer.focus(); });
typer.addEventListener("input", (e) => {
  const v = typer.value;
  if (v && emulator) emulator.keyboard_send_text(v);
  typer.value = "";
});
const KEYMAP = { Enter: "enter", Backspace: "bksp", Escape: "esc", Tab: "tab", ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
typer.addEventListener("keydown", (e) => {
  const k = KEYMAP[e.key];
  if (k) { e.preventDefault(); press(k); }
});

/* ---------- Bàn di chuột cảm ứng ---------- */
function attachTouchpad(el) {
  let last = null, moved = false, fingers = 0;
  el.addEventListener("touchstart", (e) => {
    e.preventDefault();
    fingers = Math.max(fingers, e.touches.length);
    const t = e.touches[0]; last = { x: t.clientX, y: t.clientY }; moved = false;
    if (document.activeElement === typer) typer.blur();
  }, { passive: false });
  el.addEventListener("touchmove", (e) => {
    e.preventDefault();
    if (!emulator || !last) return;
    const t = e.touches[0];
    const dx = (t.clientX - last.x) * 1.6, dy = (t.clientY - last.y) * 1.6;
    if (Math.abs(dx) + Math.abs(dy) > 1) moved = true;
    last = { x: t.clientX, y: t.clientY };
    emulator.bus.send("mouse-delta", [dx, -dy]);
  }, { passive: false });
  el.addEventListener("touchend", (e) => {
    e.preventDefault();
    if (e.touches.length) return;
    if (emulator && !moved) {
      const right = fingers >= 2;
      emulator.bus.send("mouse-click", [!right, false, right]);
      setTimeout(() => emulator && emulator.bus.send("mouse-click", [false, false, false]), 60);
    }
    fingers = 0; last = null;
  }, { passive: false });
}
attachTouchpad($("pad"));
attachTouchpad($("screenOverlay"));

/* ---------- Co giãn màn hình vừa chiều ngang điện thoại ---------- */
function fit() {
  const wrap = $("screenWrap"), scr = $("screen");
  if (!wrap.classList.contains("on")) return;
  const canvas = scr.querySelector("canvas"), text = scr.querySelector("div");
  let w, h;
  if (canvas.style.display !== "none" && canvas.width > 1) {
    w = canvas.width; h = canvas.height;
    // v86 có thể tự đặt kích thước hiển thị khác khi đổi độ phân giải (ReactOS 800×600) → ép về đúng điểm ảnh
    if (canvas.style.width !== w + "px") { canvas.style.width = w + "px"; canvas.style.height = h + "px"; }
  }
  else { w = text.scrollWidth || 720; h = text.scrollHeight || 400; }
  const s = (wrap.clientWidth - 16) / w;
  scr.style.transform = "scale(" + s + ")";
  wrap.style.height = Math.ceil(h * s) + 16 + "px";
}
setInterval(fit, 400);
window.addEventListener("resize", fit);

/* ---------- Nút ---------- */
$("btnKolibri").addEventListener("click", () => boot("kolibri").catch((e) => log("Lỗi: " + e.message)));
$("btnTinycore").addEventListener("click", () => boot("tinycore").catch((e) => log("Lỗi: " + e.message)));
$("btnReactos").addEventListener("click", () => boot("reactos").catch((e) => log("Lỗi: " + e.message)));
$("btnFreedos").addEventListener("click", () => boot("freedos").catch((e) => log("Lỗi: " + e.message)));
$("btnBoot").addEventListener("click", () => boot("files").catch((e) => log("Lỗi: " + e.message)));
$("btnRestore").addEventListener("click", () => restoreState().catch((e) => log("Lỗi: " + e.message)));
$("btnSave").addEventListener("click", () => saveState().catch((e) => log("Lỗi: " + e.message)));
$("btnStop").addEventListener("click", () => { if (confirm("Tắt máy ảo? Phần chưa lưu sẽ mất.")) stop(); });

/* ---------- PWA ---------- */
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
if (window.self !== window.top) document.body.classList.add("embed");
const autoBoot = new URLSearchParams(location.search).get("boot");
if (["kolibri", "freedos", "tinycore", "reactos"].includes(autoBoot)) {
  document.getElementById("setup").style.display = "none";
  boot(autoBoot).catch((e) => log("Lỗi: " + e.message));
}
log("Sẵn sàng. Bấm \"Thử KolibriOS\" để vào giao diện đồ họa.");
