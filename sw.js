// 調色パレット Service Worker  v0.65
// 改変履歴:
//   v0.65 キャッシュ名更新のみ（アプリv0.93）
//   v0.64 キャッシュ名更新のみ（アプリv0.92）
//   v0.63 キャッシュ名更新のみ（アプリv0.91）
//   v0.62 キャッシュ名更新のみ（アプリv0.90）
//   v0.61 キャッシュ名更新のみ（アプリv0.89）
//   v0.60 キャッシュ名更新のみ（アプリv0.88）
//   v0.59 キャッシュ名更新のみ（アプリv0.87）
//   v0.58 キャッシュ名更新のみ（アプリv0.86）
//   v0.57 キャッシュ名更新のみ（アプリv0.85）
//   v0.56 キャッシュ名更新のみ（アプリv0.84）
//   v0.55 キャッシュ名更新のみ（アプリv0.83）
//   v0.54 キャッシュ名更新のみ（アプリv0.82）
//   v0.53 キャッシュ名更新のみ（アプリv0.81、mixer.js v0.04）
//   v0.52 キャッシュ名更新のみ（アプリv0.80）
//   v0.51 キャッシュ名更新のみ（アプリv0.79）
//   v0.50 キャッシュ名更新のみ（アプリv0.78）
//   v0.49 キャッシュ名更新のみ（アプリv0.77）
//   v0.48 キャッシュ名更新のみ（アプリv0.76）
//   v0.47 キャッシュ名更新のみ（アプリv0.75）
//   v0.46 キャッシュ名更新のみ（アプリv0.74）
//   v0.45 キャッシュ名更新のみ（アプリv0.73）
//   v0.44 キャッシュ名更新のみ（アプリv0.72）
//   v0.43 キャッシュ名更新のみ（アプリv0.71）
//   v0.42 キャッシュ名更新のみ（アプリv0.70）
//   v0.41 キャッシュ名更新のみ（アプリv0.69）
//   v0.40 キャッシュ名更新のみ（アプリv0.68）
//   v0.39 キャッシュ名更新のみ（アプリv0.67）
//   v0.38 キャッシュ名更新のみ（アプリv0.66）
//   v0.37 キャッシュ名更新のみ（アプリv0.65）
//   v0.36 キャッシュ名更新のみ（アプリv0.64）
//   v0.35 キャッシュ名更新のみ（アプリv0.63）
//   v0.34 キャッシュ名更新のみ（アプリv0.62）
//   v0.33 キャッシュ名更新のみ（アプリv0.61）
//   v0.32 キャッシュ名更新のみ（アプリv0.60）
//   v0.31 キャッシュ名更新のみ（アプリv0.59）
//   v0.30 キャッシュ名更新のみ（アプリv0.58）
//   v0.29 キャッシュ名更新のみ（アプリv0.57）
//   v0.28 キャッシュ名更新のみ（アプリv0.56）
//   v0.27 キャッシュ名更新のみ（アプリv0.55）
//   v0.26 キャッシュ名更新のみ（アプリv0.54）
//   v0.25 キャッシュ名更新のみ（アプリv0.53）
//   v0.24 キャッシュ名更新のみ（アプリv0.52）
//   v0.23 キャッシュ名更新のみ（アプリv0.51、mixer.js v0.03）
//   v0.22 キャッシュ名更新のみ（アプリv0.50）
//   v0.21 キャッシュ名更新のみ（アプリv0.49）
//   v0.20 キャッシュ名更新のみ（アプリv0.48）
//   v0.19 キャッシュ名更新のみ（アプリv0.47）
//   v0.18 調色機能の計算ファイル（mixer.js、lib-spectral.min.js）をオフライン用に保存
//   v0.17 キャッシュ名更新のみ（アプリv0.45）
//   v0.16 キャッシュ名更新のみ（アプリv0.44）
//   v0.15 キャッシュ名更新のみ（アプリv0.43）
//   v0.14 キャッシュ名更新のみ（アプリv0.42）
//   v0.13 キャッシュ名更新のみ（アプリv0.41）
//   v0.12 文字認識モデル（models/）はキャッシュ優先にして、毎回の再ダウンロードを防止
//   v0.09 色カタログ(paints.json)をオフライン用に保存
//   v0.04 キャッシュ名更新のみ
//   v0.03 キャッシュ名更新のみ
//   v0.02 アプリ本体はネットワーク優先に変更（更新がすぐ反映されるように）。通信できない時はキャッシュで起動
//   v0.01 初版（画面一式をキャッシュしてオフライン起動に対応）
const C = 'paint-v0.65';
const SHELL = ['./', './index.html', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png', './paints.json', './mixer.js', './lib-spectral.min.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))));
  self.clients.claim();
});
const put = (req, res) => { const cp = res.clone(); caches.open(C).then(c => c.put(req, cp)); };
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin && !u.pathname.includes('/models/')) {
    // アプリ本体：ネットワーク優先
    e.respondWith(fetch(req).then(res => { if (res.ok) put(req, res); return res; })
      .catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))));
  } else {
    // 外部ライブラリ（文字認識など）：キャッシュ優先
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') put(req, res);
      return res;
    })));
  }
});
