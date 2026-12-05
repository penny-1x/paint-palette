// 調色パレット 混色計算（Web Worker）  v0.04
// 改変履歴:
//   v0.04 返す候補を最大12件に（画面で3件ずつ表示）
//   v0.03 ベースの色（fixed）を必ず含める計算を追加（ベースに加える色と分量の提案用）
//   v0.02 混ぜるグループは画面側で指定（メーカー単位／選んだメーカーの組み合わせ）
//   v0.01 初版。目標色に近くなる塗料の組み合わせ（1〜3色）と比率を探す
//
// 混色の計算は spectral.js（MIT License, © 2025 Ronald van Wijnen）の Kubelka-Munk 混色を使用。
// RGBから分光反射率を推定して混ぜるため、絵の具の実際の混色に近い結果になるが、あくまで近似。
importScripts('lib-spectral.min.js');
const S = self.spectral;

// 色の差（OKLab上の距離×100。2未満でほぼ同じ、5未満で近い）
const dE = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// 比率の候補（約分済みで重複なし）
function ratios(n, max) {
  const out = [], seen = new Set();
  const rec = (arr) => {
    if (arr.length === n) {
      const g = arr.reduce(gcd);
      const r = arr.map((v) => v / g), k = r.join(':');
      if (!seen.has(k)) { seen.add(k); out.push(r); }
      return;
    }
    for (let v = 1; v <= max; v++) rec([...arr, v]);
  };
  rec([]);
  return out;
}
const R2 = ratios(2, 10), R3 = ratios(3, 6);

self.onmessage = (e) => {
  const { target, paints, maxN, fixed } = e.data; // fixed: 必ず含める塗料のid（ベースの色） // paints: [{id, hex, g(混ぜられるグループ)}]
  const T = new S.Color(target).OKLab;
  const P = paints.map((p) => { const c = new S.Color(p.hex); return { ...p, c, lab: c.OKLab, d: dE(c.OKLab, T) }; });
  const res = [];
  const add = (items, lab) => { res.push({ items, hex: null, lab, d: dE(lab, T) }); };
  const mixLab = (cs, rs) => S.mix(...cs.map((c, i) => [c, rs[i]])).OKLab;

  if (fixed) {
    // ベースの色＋加える色（1〜2色）。ベースだけの場合も比較用に入れる
    const F = P.find((p) => p.id === fixed), O = P.filter((p) => p.id !== fixed);
    add([{ id: F.id, parts: 1 }], F.lab);
    O.forEach((p) => R2.forEach((r) => add([{ id: F.id, parts: r[0] }, { id: p.id, parts: r[1] }], mixLab([F.c, p.c], r))));
    if (maxN >= 3) {
      // 2色加える場合は、1色加えた結果の良い色から候補を絞る
      const best = new Map();
      res.forEach((r) => { if (r.items.length === 2) { const k = r.items[1].id; if (!best.has(k) || best.get(k) > r.d) best.set(k, r.d); } });
      const C = [...best.entries()].sort((a, b) => a[1] - b[1]).slice(0, 12).map(([id]) => P.find((p) => p.id === id));
      for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++)
        for (const r of R3) add([{ id: F.id, parts: r[0] }, { id: C[i].id, parts: r[1] }, { id: C[j].id, parts: r[2] }], mixLab([F.c, C[i].c, C[j].c], r));
    }
    return finish();
  }
  // 1色：そのまま
  P.forEach((p) => add([{ id: p.id, parts: 1 }], p.lab));

  // グループ（同じ種類どうし）ごとに候補を絞って組み合わせる
  const groups = {};
  P.forEach((p) => (groups[p.g] = groups[p.g] || []).push(p));
  let done = 0;
  const total = Object.keys(groups).length;
  for (const g in groups) {
    const L = groups[g];
    // 候補：目標に近い色＋明るさの調整役（最も明るい・暗い色）＋色合いの近い色
    const near = [...L].sort((a, b) => a.d - b.d);
    const byL = [...L].sort((a, b) => a.lab[0] - b.lab[0]);
    const hue = (l) => Math.atan2(l[2], l[1]);
    const ch = (l) => Math.hypot(l[1], l[2]);
    const th = hue(T);
    const byHue = L.filter((p) => ch(p.lab) > 0.03).sort((a, b) => Math.abs(Math.atan2(Math.sin(hue(a.lab) - th), Math.cos(hue(a.lab) - th))) - Math.abs(Math.atan2(Math.sin(hue(b.lab) - th), Math.cos(hue(b.lab) - th))));
    const pick = (n) => [...new Set([...near.slice(0, n), ...byHue.slice(0, Math.ceil(n / 2)), byL[0], byL[1], byL[byL.length - 1], byL[byL.length - 2]].filter(Boolean))];
    if (maxN >= 2) {
      const C = pick(24);
      for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++)
        for (const r of R2) add([{ id: C[i].id, parts: r[0] }, { id: C[j].id, parts: r[1] }], mixLab([C[i].c, C[j].c], r));
    }
    if (maxN >= 3) {
      const C = pick(10);
      for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) for (let k = j + 1; k < C.length; k++)
        for (const r of R3) add([{ id: C[i].id, parts: r[0] }, { id: C[j].id, parts: r[1] }, { id: C[k].id, parts: r[2] }], mixLab([C[i].c, C[j].c, C[k].c], r));
    }
    self.postMessage({ progress: ++done / total });
  }

  finish();
  function finish() {
  // 並べ替え：色の差が小さい順。色数が多いものは少し不利に（同程度なら少ない色数を優先）
  res.forEach((r) => (r.score = r.d + (r.items.length - 1) * 1.0));
  res.sort((a, b) => a.score - b.score);
  // 同じ塗料の組み合わせは最良の比率だけ残す
  const seen = new Set(), top = [];
  for (const r of res) {
    const k = r.items.map((i) => i.id).sort().join('|');
    if (seen.has(k)) continue;
    seen.add(k);
    const c = S.mix(...r.items.map((it) => [new S.Color(P.find((p) => p.id === it.id).hex), it.parts]));
    r.hex = c.toString();
    delete r.lab;
    top.push(r);
    if (top.length >= 12) break;
  }
  self.postMessage({ done: true, results: top, count: res.length });
  }
};
