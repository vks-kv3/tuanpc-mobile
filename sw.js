/* Service worker: lưu giao diện và thư viện v86 để mở nhanh lần sau */
const CACHE = "tuanpc-v10";
const SHELL = ["./", "index.html", "desktop.js", "desktop.css", "vm.html", "app.js", "manifest.json", "icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (req.headers.has("range")) return; // đọc từng phần ổ đĩa lớn (ReactOS): đi thẳng lên mạng
  const url = new URL(req.url);
  const isVendor = url.pathname.includes("/vendor/") || url.hostname === "cdn.jsdelivr.net";
  if (isVendor) {
    // Thư viện và BIOS: lấy từ bộ nhớ đệm trước
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
  } else if (url.origin === location.origin) {
    // Giao diện: lấy bản mới trên mạng trước, mất mạng thì dùng bản đã lưu
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
      return res;
    }).catch(() => caches.match(req)));
  }
});
