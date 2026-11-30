/* Wave Wall engine: turns a design into slats, rails, sheets and files.
   Everything is in inches. x runs along the wall from the left, y up from the bottom of the art,
   z out from the wall. Works in the page and in Node (for tests). */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const r3 = v => Math.round(v * 1000) / 1000;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const DEFAULT = {
    name: 'New wave wall', W: 96, H: 84, t: 0.75, gap: 0.75, dMin: 2.5, dMax: 7,
    style: 'ripple', waves: 1, seed: 7, bumps: [],
    panelMax: 48, bit: 0.5, clearance: 0.02, frame: false,
    top: 'flat', low: 60, highAt: 'right', walls: [],
    mat: { name: '3/4 MDF', sheetL: 97, sheetW: 49, trim: 0.25, grain: false },
    // Rails and ladder sides come from S4S hardwood boards: T thick (off the wall), H tall, cut from boards L x W.
    rail: { name: 'Hardwood S4S', T: 1.5, H: 3, boardL: 96, boardW: 7.25 },
    // Back: 'rails' (hardwood hook rails on the wall) or 'sheet' (one sheet back per panel, cut to the art, slats tab in).
    back: 'rails', backMat: { name: '1/4 HDF', T: 0.25, sheetL: 97, sheetW: 49, trim: 0.25 },
  };
  const STYLES = [
    { id: 'ripple', name: 'Ripple', note: 'Waves that roll across the wall' },
    { id: 'dunes', name: 'Dunes', note: 'Soft folds, like sand or cloth' },
    { id: 'columns', name: 'Columns', note: 'Bulges that pinch in and out' },
    { id: 'diagonal', name: 'Diagonal', note: 'Even waves on a slant' },
    { id: 'facets', name: 'Facets', note: 'Sharp zigzag lines, no curves', sharp: true },
    { id: 'pyramids', name: 'Pyramids', note: 'Sharp pointed diamonds, no curves', sharp: true },
    { id: 'picture', name: 'Picture', note: 'Turn a photo, face or logo into the wall' },
    { id: 'flat', name: 'Your own', note: 'Flat to start, add bumps on the Front view' },
  ];
  const isSharp = d => STYLES.some(s => s.id === d.style && s.sharp);
  // Triangle wave: 0 at whole numbers, 1 halfway between, straight in between.
  const tri = v => { const f = v - Math.floor(v); return f < 0.5 ? 2 * f : 2 - 2 * f; };
  // Pictures are stored small and grey (one byte a pixel, 255 = light) so a design stays light to save.
  const picCache = new Map();
  function picData(p) {
    if (!p || !p.b64 || !(p.w > 0) || !(p.h > 0)) return null;
    if (picCache.has(p.b64)) return picCache.get(p.b64);
    let bytes;
    try { const bin = (typeof atob === 'function' ? atob : (b => Buffer.from(b, 'base64').toString('binary')))(p.b64); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); } catch (e) { return null; }
    if (bytes.length < p.w * p.h) return null;
    const out = { w: p.w, h: p.h, px: bytes };
    if (picCache.size > 6) picCache.clear();
    picCache.set(p.b64, out);
    return out;
  }

  // Depth from a flat photo. "Light" uses brightness as depth. "Rounded" finds the subject (whatever differs from the
  // plain background around the edges), swells it up like a pillow so it has real form, then adds the photo's own
  // shading on top (dark eye sockets and creases sink, light cheeks and brows come forward). Detail sets how much.
  const mapCache = new Map();
  function picMap(d) {
    const P = picData(d.pic); if (!P) return null;
    const mode = d.picDepth === 'light' ? 'light' : 'shape', det = clamp(+d.picDetail || 0, 0, 1), key = `${mode}|${det}|${d.pic.b64}`;
    if (mapCache.has(key)) return mapCache.get(key);
    const w = P.w, h = P.h, n = w * h, g = new Float32Array(n);
    for (let i = 0; i < n; i++) g[i] = P.px[i] / 255;
    const blur = (src, r, passes) => {
      let a = Float32Array.from(src), b = new Float32Array(n);
      for (let p = 0; p < passes; p++) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0, c = 0; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) { t += a[y * w + xx]; c++; } } b[y * w + x] = t / c; }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0, c = 0; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) { t += b[yy * w + x]; c++; } } a[y * w + x] = t / c; }
      }
      return a;
    };
    let out = g;
    if (mode === 'shape') {
      const gs = blur(g, 1, 2), edge = [];
      for (let x = 0; x < w; x++) edge.push(gs[x], gs[(h - 1) * w + x]);
      for (let y = 0; y < h; y++) edge.push(gs[y * w], gs[y * w + w - 1]);
      edge.sort((a, b) => a - b);
      const bg = edge[edge.length >> 1], spread = edge[Math.floor(edge.length * 0.8)] - edge[Math.floor(edge.length * 0.2)];
      // Outside = background reached from the edges; everything it can't reach (eyes, mouth too) is the subject.
      const outside = new Uint8Array(n), stack = [];
      const near = i => Math.abs(gs[i] - bg) < 0.1;
      if (spread < 0.25) {
        for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
        for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
        while (stack.length) { const i = stack.pop(); if (outside[i] || !near(i)) continue; outside[i] = 1; const x = i % w, y = (i / w) | 0; if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1); if (y > 0) stack.push(i - w); if (y < h - 1) stack.push(i + w); }
      }
      let inside = 0; for (let i = 0; i < n; i++) inside += 1 - outside[i];
      // No plain background (a landscape, a full-frame photo): the whole picture gets one gentle swell.
      const whole = inside < n * 0.03 || inside > n * 0.97;
      const dist = new Float32Array(n), BIG = 1e9;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; dist[i] = whole ? Math.min(x + 1, y + 1, w - x, h - y) : (outside[i] ? 0 : BIG); }
      if (!whole) {
        const D = Math.SQRT2;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = dist[i]; if (x > 0) v = Math.min(v, dist[i - 1] + 1); if (y > 0) { v = Math.min(v, dist[i - w] + 1); if (x > 0) v = Math.min(v, dist[i - w - 1] + D); if (x < w - 1) v = Math.min(v, dist[i - w + 1] + D); } if (x === 0 || y === 0 || x === w - 1 || y === h - 1) v = Math.min(v, 1); dist[i] = v; }
        for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = dist[i]; if (x < w - 1) v = Math.min(v, dist[i + 1] + 1); if (y < h - 1) { v = Math.min(v, dist[i + w] + 1); if (x < w - 1) v = Math.min(v, dist[i + w + 1] + D); if (x > 0) v = Math.min(v, dist[i + w - 1] + D); } dist[i] = v; }
      }
      let Dm = 0; for (let i = 0; i < n; i++) Dm = Math.max(Dm, dist[i]);
      // Shading detail: the photo minus a blurred copy of itself, scaled to its own strength.
      const r = Math.max(2, Math.round(Math.min(w, h) / 22)), gb = blur(g, r, 3), hp = new Float32Array(n);
      let sd = 0, cnt = 0; for (let i = 0; i < n; i++) { hp[i] = g[i] - gb[i]; if (!outside[i]) { sd += hp[i] * hp[i]; cnt++; } }
      sd = Math.sqrt(sd / Math.max(1, cnt)) || 1;
      out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        if (outside[i]) { out[i] = 0; continue; }
        const t = Math.min(1, dist[i] / (Dm * (whole ? 1 : 0.85) || 1)), dome = (0.55 * Math.sqrt(t * (2 - t)) + 0.45 * Math.pow(t, 1.4)) * (whole ? 0.5 : 1) + (whole ? 0.25 : 0);
        const hq = clamp(hp[i] / (2.5 * sd), -1, 1);
        out[i] = clamp(0.08 + 0.72 * dome + det * 0.32 * hq * (0.35 + 0.65 * dome), 0, 1);
      }
      out = blur(out, 1, 1);
    }
    const res = { w, h, v: out };
    if (mapCache.size > 8) mapCache.clear();
    mapCache.set(key, res);
    return res;
  }

  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // Fills in missing keys so older saved designs keep working.
  function normalize(d) {
    const o = Object.assign({}, DEFAULT, d || {});
    o.mat = Object.assign({}, DEFAULT.mat, (d && d.mat) || {});
    if (o.picInvert && d.invert === undefined) o.invert = true;
    delete o.picInvert;
    o.picDepth = o.picDepth === 'light' ? 'light' : 'shape';
    o.joint = o.joint === 'stack' ? 'stack' : 'puzzle';   // 0.5.12: new walls glue tall slats into one (Ayden: 'separates it instead of trying to join it')
    // Carved walls (carve.js): solid wood panels with the grooves carved in. d.carve holds that design's settings.
    o.kind = o.kind === 'carved' ? 'carved' : 'slats'; o.carve = Object.assign({}, (d && d.carve) || {});
    o.rail = Object.assign({}, DEFAULT.rail, (d && d.rail) || {});
    ['T', 'H', 'boardL', 'boardW'].forEach(k => { o.rail[k] = +o.rail[k] > 0 ? +o.rail[k] : DEFAULT.rail[k]; });
    o.back = o.back === 'sheet' ? 'sheet' : 'rails';
    o.backMat = Object.assign({}, DEFAULT.backMat, (d && d.backMat) || {});
    ['T', 'sheetL', 'sheetW', 'trim'].forEach(k => { o.backMat[k] = +o.backMat[k] >= 0 && isFinite(+o.backMat[k]) ? +o.backMat[k] : DEFAULT.backMat[k]; });
    o.backMat.T = clamp(o.backMat.T || 0.25, 0.125, 1);
    o.rail.T = clamp(o.rail.T, 1.125, 3); o.rail.H = clamp(o.rail.H, 2.75, 8);
    o.picDetail = Number.isFinite(+o.picDetail) && o.picDetail !== null && o.picDetail !== '' ? clamp(+o.picDetail, 0, 1) : 0.6;
    o.invert = !!o.invert;
    o.top = ['flat', 'slope', 'peak', 'curve'].includes(o.top) ? o.top : 'flat';
    o.highAt = o.highAt === 'left' ? 'left' : 'right';
    o.low = +o.low > 0 ? +o.low : Math.max(12, +o.H - 24 || 60);
    o.walls = Array.isArray(o.walls) ? o.walls.slice(0, 3).map(w => ({ w: Math.max(12, +w.w || 48), corner: w.corner === 'outside' ? 'outside' : 'inside' })) : [];
    // Openings: boxes (in inches from the bottom left of the art) where a shelf, cabinet or TV goes; slats stop at them.
    o.openings = Array.isArray(o.openings) ? o.openings.slice(0, 8).map(q => ({ x: Math.max(0, +q.x || 0), y: Math.max(0, +q.y || 0), w: Math.max(2, +q.w || 24), h: Math.max(2, +q.h || 18) })) : [];
    o.bumps = Array.isArray(o.bumps) ? o.bumps.map(b => ({ x: +b.x, y: +b.y, r: +b.r || 0.2, h: +b.h || 0.5 })) : [];
    ['W', 'H', 't', 'gap', 'dMin', 'dMax', 'waves', 'panelMax', 'bit', 'clearance'].forEach(k => { o[k] = +o[k]; if (!isFinite(o[k])) o[k] = DEFAULT[k]; });
    if (o.dMax < o.dMin) { const s = o.dMax; o.dMax = o.dMin; o.dMin = s; }
    return o;
  }

  // The style's shape: a number from 0 (back at the minimum depth) to 1 (out at the maximum).
  function makeField(d) {
    const R = rng(d.seed), k = clamp(d.waves, 0.2, 4), H = d.H, Wa = areaW(d);
    const s = Array.from({ length: 12 }, () => R());
    let base;
    if (d.style === 'ripple') {
      base = (x, y) => {
        const u = x / Wa, v = y / H;
        const bend = 2.2 * Math.sin(TAU * (0.7 * k * u + s[0])) + 0.8 * Math.sin(TAU * (1.7 * k * u + s[1]));
        const amp = 0.65 + 0.35 * Math.sin(TAU * (0.45 * k * u + s[2]));
        return 0.5 + 0.5 * amp * Math.sin(TAU * (2 * k * v + s[3]) + bend);
      };
    } else if (d.style === 'dunes') {
      const waves = Array.from({ length: 5 }, (_, i) => ({ a: 1 / (1 + i * 0.6), th: R() * Math.PI, lam: H / (k * (0.7 + 0.9 * R())), ph: R() * TAU }));
      const sum = waves.reduce((t, w) => t + w.a, 0);
      base = (x, y) => {
        const wx = x + 0.18 * H * Math.sin(TAU * (y / H * 0.8 * k + s[4])), wy = y + 0.18 * H * Math.sin(TAU * (x / H * 0.7 * k + s[5]));
        let f = 0; waves.forEach(w => { f += w.a * Math.sin(TAU * (wx * Math.cos(w.th) + wy * Math.sin(w.th)) / w.lam + w.ph); });
        return 0.5 + 0.5 * f / sum * 1.6;
      };
    } else if (d.style === 'columns') {
      const nc = Math.max(2, Math.round(Wa / 24 * k)), cw = Wa / nc;
      const ph = Array.from({ length: nc + 2 }, () => R());
      base = (x, y) => {
        const v = y / H, ci = Math.floor(x / cw), p = ph[ci + 1] || 0;
        const sway = 0.16 * Math.sin(TAU * (v * (0.8 + 0.4 * k) + p));
        const u = clamp((x - ci * cw) / cw + sway, 0, 1);
        const env = Math.pow(Math.sin(Math.PI * u), 1.4);
        const pinch = 0.5 + 0.5 * Math.cos(TAU * (v * (0.6 + 0.6 * k) + p * 0.7));
        return env * (0.3 + 0.7 * pinch);
      };
    } else if (d.style === 'diagonal') {
      const th = (20 + 40 * s[6]) * Math.PI / 180, lam = H / (1.3 * k);
      base = (x, y) => 0.5 + 0.5 * Math.sin(TAU * (x * Math.cos(th) + y * Math.sin(th)) / lam + s[7] * TAU);
    } else if (d.style === 'facets') {
      // Chevrons: a straight zigzag up each slat whose points shift across the wall, so the ridges are sharp lines.
      const lam = H / (2 * k), shift = Wa / Math.max(1, Math.round(1.5 * k)), ph = s[8];
      base = (x, y) => 0.14 + 0.72 * tri(y / lam + 0.5 * tri(x / shift + s[9]) + ph);
    } else if (d.style === 'pyramids') {
      // Diamonds: each cell rises in straight faces to a point in its middle.
      const cell = Math.max(6, Math.min(Wa, H) / (2.2 * k)), ox = s[10] * cell, oy = s[11] * cell;
      base = (x, y) => { const u = tri((x + ox) / cell), v = tri((y + oy) / cell); return 0.14 + 0.72 * Math.min(u, v); };
    } else if (d.style === 'picture') {
      // The photo fills the wall (cropped to fit, like a print), light parts stand out unless flipped.
      const P = picMap(d);
      if (!P) base = () => 0.3;
      else {
        const wall = Wa / H, img = P.w / P.h; let sw = P.w, sh = P.h;
        if (img > wall) sw = P.h * wall; else sh = P.w / wall;
        const x0p = (P.w - sw) / 2, y0p = (P.h - sh) / 2, inv = false;
        const at = (i, j) => P.v[clamp(j, 0, P.h - 1) * P.w + clamp(i, 0, P.w - 1)];
        base = (x, y) => {
          const fx = x0p + clamp(x / Wa, 0, 1) * sw - 0.5, fy = y0p + (1 - clamp(y / H, 0, 1)) * sh - 0.5;
          const i = Math.floor(fx), j = Math.floor(fy), a = fx - i, b = fy - j;
          const v = at(i, j) * (1 - a) * (1 - b) + at(i + 1, j) * a * (1 - b) + at(i, j + 1) * (1 - a) * b + at(i + 1, j + 1) * a * b;
          return 0.12 + 0.76 * (inv ? 1 - v : v);
        };
      }
    } else base = () => 0.08;
    const bumps = d.bumps.map(b => ({ x: b.x * Wa, y: b.y * H, r: Math.max(0.5, b.r * H), h: b.h }));
    return (x, y) => {
      let f = base(x, y);
      bumps.forEach(b => { const q = ((x - b.x) ** 2 + (y - b.y) ** 2) / (b.r * b.r); if (q < 9) f += b.h * Math.exp(-q * 1.5); });
      // Inward: the whole shape is turned inside out, so what stood out is carved in.
      if (d.invert) f = 1 - f;
      // Soft limits so the edge never flattens with a sharp kink.
      if (f > 0.9) f = 0.9 + 0.1 * Math.tanh((f - 0.9) / 0.1);
      if (f < 0.1) f = 0.1 + 0.1 * Math.tanh((f - 0.1) / 0.1);
      return clamp(f, 0, 1);
    };
  }

  const frameT = d => (d.frame ? d.t : 0);
  const areaW = d => Math.max(4, d.W - 2 * frameT(d));
  const bitR = d => d.bit / 2;
  const maxLen = d => d.mat.sheetL - 2 * d.mat.trim - 0.5;
  /* Hook rails. A rail is a hardwood board flat on the wall. Each slat has a slot cut through the rail from its top
     (SLOT deep) and, behind it, a pocket cut into the rail's back HOOK deeper than the slot. The slat's back edge has a
     hook: lift the slat, push it to the wall so the hook passes through the slot, let go and it drops into the pocket,
     behind the lip of the rail. Pulled straight out, the hook catches on the lip; it only comes off lifted first.
       lip    the front of the rail left in front of the pocket
       lift   how far a slat is lifted to go on (hook height plus the slot's round corners)
       below  how far the slat's notch reaches under the rail (so it clears the rail while lifted)
       above  where the slat's notch stops, measured down from the rail top (the slat fills the slot above it) */
  const SLOT = 1, HOOK = 0.75, OPEN_EASE = 4;
  function hookGeo(d) {
    const T = d.rail.T, Hr = d.rail.H, cl = d.clearance, br = bitR(d), lip = r3(Math.max(0.375, T - 0.75)), pk = r3(T - lip);
    const seat = SLOT + HOOK, pocket = r3(seat + 0.0625), lift = r3(HOOK + br + 0.0625);
    return { T, Hr, cl, lip, pk, seat, pocket, lift, below: r3(lift + cl + br), above: r3(SLOT - br - 0.03125), sw: r3(d.t + cl) };
  }

  // Douglas-Peucker on an open polyline.
  function simplify(pts, tol) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const st = [[0, pts.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(); const [ax, ay] = pts[a], [bx, by] = pts[b]; const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
      let mi = -1, md = 0;
      for (let i = a + 1; i < b; i++) { const dd = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / L; if (dd > md) { md = dd; mi = i; } }
      if (md > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  // The top of the art along the unfolded wall: flat, one slope, a peak in the middle (vaulted ceiling), or a curve
  // (arched or barrel ceiling): a circle through both low ends and the high middle, stretched up if the rise is big.
  function topLine(d, Wt, Hmax) {
    const low = clamp(d.low, 6, Hmax);
    if (d.top === 'slope') return u => (d.highAt === 'left' ? Hmax - (Hmax - low) * u / Wt : low + (Hmax - low) * u / Wt);
    if (d.top === 'peak') return u => Hmax - (Hmax - low) * Math.abs(u - Wt / 2) / (Wt / 2);
    if (d.top === 'curve') {
      const c = Wt / 2, rise = Hmax - low, se = Math.min(rise, 0.8 * c) || 1e-6, R = (c * c + se * se) / (2 * se), k = rise / se;
      return u => Hmax - k * (R - Math.sqrt(Math.max(0, R * R - (u - c) * (u - c))));
    }
    return () => Hmax;
  }
  // The whole build: slats (with their pieces), rails, panels, checks.
  function build(dIn) {
    const d = normalize(dIn), warn = [];
    // A frame goes round a single flat-topped wall; the slats sit inside it and shape from the inside.
    const frameOn = d.frame && !d.walls.length && d.top === 'flat';
    if (d.frame && !frameOn) warn.push('The frame is only for a single wall with a flat top, so it is left off.');
    const ft = frameOn ? d.t : 0;
    const walls = [{ w: d.W, corner: null }, ...d.walls.map(w => ({ ...w }))];
    let acc = 0; walls.forEach(w => { w.u0 = acc; acc += w.w; });
    const Wt = acc, Hmax = Math.max(6, d.H - 2 * ft), topAt = topLine(d, Wt, Hmax);
    const di = { ...d, W: Wt - 2 * ft, H: Hmax, frame: false }, f = makeField(di), Wa = di.W;
    const SB = d.back === 'sheet', G = hookGeo(d), nd = SB ? 0 : r3(G.T + G.cl);
    G.back = SB ? d.backMat.T : 0;
    const dMin = Math.max(d.dMin, nd + 0.75);
    if (dMin > d.dMin + 1e-6) warn.push(SB ? `Least depth raised to ${fmt(dMin)}.` : `Least depth raised to ${fmt(dMin)} so each slat keeps 3/4" in front of the ${fmt(G.T)} rail.`);
    const dMax = Math.max(d.dMax, dMin + 0.25);
    const pitch = d.t + d.gap, step = 0.2, slats = [];
    let tightest = Infinity, softened = false, butt = false;
    // Slats wall by wall. At an inside corner the earlier wall runs into the corner and the next wall starts a slat
    // depth out, so the two sets never meet. At an outside corner both stop half a gap from the corner.
    walls.forEach((w, k) => {
      const next = walls[k + 1];
      const a = k === 0 ? ft + d.gap / 2 : (w.corner === 'inside' ? dMax + d.gap : d.gap / 2);
      const b = !next ? w.w - ft - d.gap / 2 : w.w - d.gap / 2;
      const len = b - a, n = Math.max(1, Math.floor((len + d.gap) / pitch));
      const sp = n > 1 ? (len - d.t) / (n - 1) : 0;
      w.a = a; w.b = b; w.gapAct = n > 1 ? sp - d.t : d.gap; w.first = slats.length;
      for (let i = 0; i < n; i++) {
        const lx = n > 1 ? a + i * sp : (a + b - d.t) / 2, u = w.u0 + lx + d.t / 2, h = Math.max(6, topAt(u));
        const ny = Math.max(2, Math.round(h / step)), st = h / ny;
        let z = Array.from({ length: ny + 1 }, (_, j) => f(u - ft, j * st));
        for (let pass = 0, np = isSharp(d) ? 0 : 6; pass < np; pass++) z = z.map((v, j) => (z[Math.max(0, j - 1)] + 2 * v + z[Math.min(ny, j + 1)]) / 4);
        z = z.map(v => dMin + (dMax - dMin) * v);
        // Near an opening the wave eases back to the least depth, so the opening gets a clean, even frame.
        if (d.openings.length) z = z.map((v, j) => { const y = j * st; let f = 1; d.openings.forEach(o => { const dx = Math.max(o.x - u, 0, u - o.x - o.w), dy = Math.max(o.y - y, 0, y - o.y - o.h), t = clamp(Math.hypot(dx, dy) / OPEN_EASE, 0, 1); f = Math.min(f, t * t * (3 - 2 * t)); }); return dMin + (v - dMin) * f; });
        // Tightest inside curve: where the edge dips back toward the wall, the outline bit must fit the curve.
        const tight = zz => { let m = Infinity; for (let j = 1; j < ny; j++) { const zp = (zz[j + 1] - zz[j - 1]) / (2 * st), zpp = (zz[j + 1] - 2 * zz[j] + zz[j - 1]) / (st * st); if (zpp > 1e-6) m = Math.min(m, Math.pow(1 + zp * zp, 1.5) / zpp); } return m; };
        // Curves the bit can't follow (fine detail in a picture, many waves) are softened on that slat until it can.
        let tz = tight(z);
        if (!isSharp(d)) for (let pass = 0; pass < 400 && tz < bitR(d) + 0.03; pass++) { z = z.map((v, j) => (z[Math.max(0, j - 1)] + 2 * v + z[Math.min(ny, j + 1)]) / 4); if (pass % 4 === 3) tz = tight(z); softened = true; }
        tightest = Math.min(tightest, tight(z));
        const num = slats.length + 1;
        // The slat's pieces of height: whole, or below and above every opening it runs into (bits under 3" left off).
        let segs = [[0, r3(h)]];
        d.openings.forEach(o => { if (u - d.t / 2 >= o.x + o.w || u + d.t / 2 <= o.x) return; segs = segs.flatMap(([a, b]) => (o.y >= b || o.y + o.h <= a ? [[a, b]] : [[a, Math.min(b, o.y)], [Math.max(a, o.y + o.h), b]])); });
        segs = segs.filter(([a, b]) => b - a >= 3).map(([a, b]) => [r3(a), r3(b)]);
        slats.push({ i: num - 1, num, wall: k, lx: r3(lx), x: r3(u - d.t / 2), u, h: r3(h), z, step: st, notches: [], segs });
      }
      w.last = slats.length - 1;
    });
    if (isSharp(d)) tightest = Infinity;
    if (softened) warn.push(`Some fine detail was softened so the ${fmt(d.bit)} bit can follow every curve.`);
    if (tightest < bitR(d) + 0.02) warn.push(`Some curves are tighter (${fmt(tightest)} radius) than the ${fmt(d.bit)} bit can cut. Use fewer waves or a smaller depth range.`);
    const ML = maxLen(d);
    // Panels: groups of slats on one wall whose rails are cut in one piece, no longer than the panel limit or the board.
    // Two rails end to end on a board when they're still a good length, so boards aren't half wasted.
    const half = (d.rail.boardL - 0.5 - Math.max(d.bit + 0.125, 0.4375)) / 2 - 0.01;
    const bm = d.backMat, backW = Math.min(bm.sheetL, bm.sheetW) - 2 * bm.trim - 0.5;
    const railMax = SB ? Math.min(d.panelMax, ML, backW) : Math.min(d.panelMax, ML, half >= 36 ? half : d.rail.boardL - 1), panels = [];
    walls.forEach((w, k) => {
      const ids = []; for (let i = w.first; i <= w.last; i++) ids.push(i);
      const sp = d.t + w.gapAct, per = Math.max(1, Math.floor(railMax / sp + 1e-6)), cnt = Math.ceil(ids.length / per), even = Math.ceil(ids.length / cnt);
      for (let p = 0; p < cnt; p++) {
        const from = ids[p * even], to = ids[Math.min(ids.length, (p + 1) * even) - 1]; if (from === undefined) break;
        const half = w.gapAct / 2;
        const left = from === w.first && frameOn ? ft : Math.max(0, slats[from].lx - half);
        const right = to === w.last && frameOn ? w.w - ft : Math.min(w.w, slats[to].lx + d.t + half);
        const num = panels.length + 1;
        panels.push({ num, wall: k, from, to, left: r3(left), right: r3(right), uL: r3(w.u0 + left), uR: r3(w.u0 + right) });
        for (let i = from; i <= to; i++) slats[i].panel = num;
      }
    });
    let rows = [], railParts = [], stiles = [];
    if (!SB) {
      // Rail rows, all level (y = the rail's bottom edge). Even rows from near the floor up, about 30" apart; then, under
      // a sloped, peaked or curved top, extra short rows wherever a slat's top would be more than 16" above its highest
      // rail, so every slat is held near its top. A row never comes within 4" of another rail on the same slat.
      const Hr = G.Hr, segOf = (i, y) => slats[i].segs.find(([a, b]) => y - G.below >= a + 0.5 && y + Hr + 2 <= b + 1e-6), fits = (i, y) => !!segOf(i, y);
      const yb = r3(Math.max(G.below + 0.75, Math.min(4, Hmax * 0.1))), yt = Hmax - Math.min(6, Hmax * 0.15) - Hr;
      const nBase = yt < yb + Hr + 4 ? 1 : Math.max(2, 1 + Math.ceil((yt - yb) / 30));
      const rowDefs = Array.from({ length: nBase }, (_, k) => { const y = r3(nBase > 1 ? yb + (yt - yb) * k / (nBase - 1) : yb); return { y, set: new Set(slats.filter(q => fits(q.i, y)).map(q => q.i)) }; });
      // Each part of a slat (whole, or below / above an opening) needs a rail, and one within 16" of its top.
      const gaveUp = new Set();
      for (let it = 0; it < 24; it++) {
        const want = [];
        slats.forEach(q => q.segs.forEach(([a, b], k) => {
          if (gaveUp.has(q.i + ':' + k)) return;
          const mine = rowDefs.filter(r => r.set.has(q.i) && r.y >= a && r.y <= b), hi = b - 5 - Hr, lo = r3(a + G.below + 0.5);
          if (!mine.length) { const y = fits(q.i, hi) ? hi : fits(q.i, lo) ? lo : null; if (y !== null) want.push({ q, k, y }); }
          else if (b - Math.max(...mine.map(r => r.y + Hr)) > 16 && fits(q.i, hi)) want.push({ q, k, y: hi });
        }));
        if (!want.length) break;
        const y = r3(Math.min(...want.map(w => w.y)));
        const set = new Set(slats.filter(q => fits(q.i, y) && rowDefs.every(r => !r.set.has(q.i) || Math.abs(r.y - y) >= Hr + 4)).map(q => q.i));
        want.filter(w => Math.abs(w.y - y) < 1e-6 && !set.has(w.q.i)).forEach(w => gaveUp.add(w.q.i + ':' + w.k));
        if (set.size) rowDefs.push({ y, set });
      }
      rowDefs.sort((a, b) => a.y - b.y);
      rows = rowDefs.map(r => r.y);
      const runsOf = (ids, ok) => { const runs = []; let cur = null; ids.forEach(i => { if (ok(i)) { if (!cur) runs.push(cur = []); cur.push(i); } else cur = null; }); return runs; };
      const ends = (p, run, y) => {
        const w = walls[p.wall], half = w.gapAct / 2;
        let xl = run[0] === p.from ? p.left : slats[run[0]].lx - half, xr = run[run.length - 1] === p.to ? p.right : slats[run[run.length - 1]].lx + d.t + half;
        // A rail stops at the edge of an opening it would poke into.
        const mid = (slats[run[0]].u + slats[run[run.length - 1]].u) / 2 - w.u0;
        d.openings.forEach(o => {
          const ox = o.x - w.u0; if (!(y < o.y + o.h && y + G.Hr > o.y) || xr <= ox || xl >= ox + o.w) return;
          if (mid < ox) xr = Math.min(xr, ox); else xl = Math.max(xl, ox + o.w);
        });
        return [r3(xl), r3(xr)];
      };
      const blocked = (u, half, y0, y1) => d.openings.some(o => u + half > o.x && u - half < o.x + o.w && y1 > o.y && y0 < o.y + o.h);
      let noLadder = false;
      panels.forEach(p => {
        const ids = []; for (let i = p.from; i <= p.to; i++) ids.push(i);
        const mine = [];
        rowDefs.forEach((row, k) => {
          // A stub of one or two slats is left off when those slats have another rail anyway.
          const runs = runsOf(ids, i => row.set.has(i)).filter(run => run.length >= 3 || run.some(i => rowDefs.filter(r => r.set.has(i)).length < 2));
          runs.forEach((run, ri) => {
            const y = row.y, [xl, xr] = ends(p, run, y), letter = String.fromCharCode(65 + k);
            run.forEach(i => slats[i].notches.push({ y, top: r3(y + Hr) }));
            const rp = railPart(d, G, { name: `Rail ${letter}${p.num}${runs.length > 1 ? '-' + (ri + 1) : ''}`, panel: p.num, wall: p.wall, rail: letter, y, m: 0, xl, xr, u0: walls[p.wall].u0, run }, run.map(i => slats[i].lx + d.t / 2));
            railParts.push(rp); mine.push(rp);
          });
        });
        // Ladder sides: narrow hardwood strips that stand in the gap between two slats and lap into the back of every
        // rail they cross, so the rails can only sit at their own heights. Two per panel, three on a wide one, near the
        // ends; one too long for a board is cut in pieces that each lap the same rail as the piece below, one gap over.
        const w = walls[p.wall], ws = r3(Math.min(1.5, w.gapAct - 0.125));
        if (ids.length < 3) return;
        if (ws < 0.375) { noLadder = true; return; }
        const gapRails = j => mine.filter(rp => rp.run.includes(ids[j]) && rp.run.includes(ids[j + 1])).sort((a, b) => a.y - b.y);
        const targets = (p.right - p.left > 40 ? [0.12, 0.5, 0.88] : [0.12, 0.88]), used = new Set(), Lmax = d.rail.boardL - 1;
        targets.forEach(tg => {
          let best = -1, bd = Infinity;
          for (let j = 0; j < ids.length - 2; j++) { if (used.has(j) || used.has(j + 1) || used.has(j - 1) || gapRails(j).length < 2) continue; const dd = Math.abs(j / Math.max(1, ids.length - 2) - tg); if (dd < bd) { bd = dd; best = j; } }
          if (best < 0) return; used.add(best);
          const all = gapRails(best); let a = 0, k = 0;
          while (a < all.length - 1) {
            let b = a + 1; while (b + 1 < all.length && all[b + 1].y + Hr - all[a].y <= Lmax) b++;
            if (all[b].y + Hr - all[a].y > Lmax) break;
            const j = best + (k % 2), rl = gapRails(j).filter(rp => rp.y >= all[a].y - 1e-6 && rp.y <= all[b].y + 1e-6);
            const xg = j + 1 < ids.length ? r3((slats[ids[j]].lx + d.t + slats[ids[j + 1]].lx) / 2) : 0;
            if (rl.length >= 2 && !blocked(w.u0 + xg, ws / 2, rl[0].y, rl[rl.length - 1].y + Hr)) {
              const x = xg, y0 = rl[0].y, y1 = rl[rl.length - 1].y + Hr;
              stiles.push(stilePart(d, G, { name: `Side ${p.num}${String.fromCharCode(97 + stiles.filter(q => q.panel === p.num).length)}`, panel: p.num, wall: p.wall, x, u0: w.u0, y0, y1, ws, rails: rl }));
              rl.forEach(rp => rp.laps.push({ x: r3(x - rp.xl), w: r3(ws + d.clearance) }));
            }
            if (b >= all.length - 1) break; a = b; k++;
          }
        });
        // A short rail that no ladder side crosses (the extra rows under a sloped top) gets a side of its own, down to
        // the nearest rail below it in the same gap.
        mine.filter(rp => !rp.laps.length).forEach(rp => {
          let best = null;
          for (let j = 0; j < ids.length - 1; j++) {
            if (!rp.run.includes(ids[j]) || !rp.run.includes(ids[j + 1]) || used.has(j) || used.has(j - 1) || used.has(j + 1)) continue;
            const lo = gapRails(j).filter(q => q.y < rp.y - 1e-6 && rp.y + Hr - q.y <= Lmax).pop(), xg = (slats[ids[j]].lx + d.t + slats[ids[j + 1]].lx) / 2;
            if (lo && !blocked(w.u0 + xg, ws / 2, lo.y, rp.y + Hr) && (!best || lo.y > best.lo.y)) best = { j, lo };
          }
          if (!best) return; used.add(best.j);
          const j = best.j, rl = gapRails(j).filter(q => q.y >= best.lo.y - 1e-6 && q.y <= rp.y + 1e-6);
          const x = r3((slats[ids[j]].lx + d.t + slats[ids[j + 1]].lx) / 2);
          stiles.push(stilePart(d, G, { name: `Side ${p.num}${String.fromCharCode(97 + stiles.filter(q => q.panel === p.num).length)}`, panel: p.num, wall: p.wall, x, u0: w.u0, y0: rl[0].y, y1: rl[rl.length - 1].y + Hr, ws, rails: rl }));
          rl.forEach(q => q.laps.push({ x: r3(x - q.xl), w: r3(ws + d.clearance) }));
        });
      });
      if (slats.length && railParts.some(rp => !rp.laps.length) && !noLadder) warn.push('Some short rails have no ladder side; set them from the heights on the build sheet.');
      if (noLadder) warn.push(`The gap between slats is too small for ladder sides, so the rails are set from the heights on the build sheet. A gap of ${fmt(0.5)} or more gets ladder sides.`);
      if (slats.some(q => q.segs.some(([a, b]) => !q.notches.some(n => n.y >= a && n.y <= b)))) warn.push(d.openings.length ? 'Some slat pieces next to an opening, or under a low ceiling, are too short to hold a rail. Move the opening, or make the art taller.' : 'Some slats are too short to hold a rail. Make the art taller or the low end higher.');
      slats.forEach(s => s.notches.sort((a, b) => a.y - b.y));
    }
    // Pieces: a slat taller than a sheet is cut in two. "Stack on site" (the default) cuts it between two rails: hang the
    // bottom piece, then hang the top piece right above it, and it comes down onto the bottom piece. Seams take turns
    // so they don't line up. "Puzzle key" joins the two with a glued key on the bench first.
    const nLo = n => n.y - G.below, nHi = n => n.top - G.above;
    // One-piece back: where each panel's back is cut in bands (taller than the sheet); slat tabs keep clear of those seams.
    if (SB) {
      const bL = Math.max(bm.sheetL, bm.sheetW) - 2 * bm.trim - 0.5;
      panels.forEach(p => {
        const w = walls[p.wall], L = p.right - p.left; p.Ht = r3(Math.max(...Array.from({ length: 41 }, (_, k) => Math.max(0.5, topAt(w.u0 + p.left + L * k / 40)))));
        const nb = Math.ceil(p.Ht / bL); p.cuts = Array.from({ length: nb + 1 }, (_, b) => r3(p.Ht * b / nb));
        for (let i = p.from; i <= p.to; i++) slats[i].cuts = p.cuts.slice(1, -1);
      });
    }
    let tooTall = false;
    slats.forEach(s => {
      s.pieces = []; s.seam = '';
      s.segs.forEach(([A, Bq], si) => {
        const tag = s.segs.length > 1 ? String.fromCharCode(97 + si) : '', ns = s.notches.filter(n => n.y >= A && n.y <= Bq);
        if (Bq - A <= ML) { s.pieces.push(slatPiece(d, G, s, A, Bq, '', null, tag)); return; }
        if (Bq - A > 2 * ML - 1) tooTall = true;
        if (SB && d.joint !== 'puzzle') {
          const y = r3(clamp((A + Bq) / 2 + (s.i % 2 ? 3 : -3), Bq - ML + 0.5, A + ML - 0.5));
          s.pieces.push(slatPiece(d, G, s, A, y, 'bottom', null, tag)); s.pieces.push(slatPiece(d, G, s, r3(y + 0.03125), Bq, 'top', null, tag));
          s.seam = 'stack'; return;
        }
        if (d.joint !== 'puzzle') {
          const cand = ns.slice(1).map((n, k) => r3((nHi(ns[k]) + nLo(n)) / 2)).filter(y => y - A <= ML - 0.5 && Bq - y <= ML - 0.5);
          if (cand.length) {
            const mid = Math.floor((cand.length - 1) / 2), y = cand[cand.length > 1 && s.i % 2 ? Math.min(cand.length - 1, mid + 1) : mid];
            s.pieces.push(slatPiece(d, G, s, A, y, 'bottom', null, tag));
            s.pieces.push(slatPiece(d, G, s, r3(y + 0.03125), Bq, 'top', null, tag));
            s.seam = 'stack'; return;
          }
        }
        s.seam = 'puzzle';
        const ys0 = ns.slice(1).map((n, k) => (nHi(ns[k]) + nLo(n)) / 2).filter(y => y - A <= ML - 2 && Bq - y <= ML - 1);
        const ys = r3(ys0.length ? ys0[Math.min(ys0.length - 1, Math.floor(ys0.length / 2) - (s.i % 2 && ys0.length > 1 ? 1 : 0))] : clamp((A + Bq) / 2 + (s.i % 2 ? 3 : -3), Bq - ML + 1, A + ML - 2));
        const K = puzzleKnob(d), zj = s.z[Math.round(ys / s.step)] || dMin;
        // The knob sits in the middle of the slat's depth at the joint; too shallow a slat gets a plain butt joint.
        const fits = zj >= 2 * K.half + 0.5, cu = r3(clamp(zj / 2, K.half + 0.25, zj - K.half - 0.25));
        const J = fits ? { K, cu } : null;
        s.pieces.push(slatPiece(d, G, s, A, J ? ys - K.c / 2 : ys, 'bottom', { top: J }, tag));
        s.pieces.push(slatPiece(d, G, s, J ? ys + K.c / 2 : ys, Bq, 'top', { bot: J }, tag));
        if (!fits) { butt = true; s.seam = 'butt'; }
      });
    });
    if (tooTall) warn.push(`A slat over ${fmt(2 * ML - 1)} tall needs more than two pieces; keep the art lower than that.`);
    if (butt) warn.push('Some tall slats are too shallow at the joint for the puzzle key, so they get a plain glued joint there.');
    const finger = Math.min(...walls.map(w => d.t + w.gapAct)) - G.sw;
    if (finger < 0.4 && !SB) warn.push(`The rail between slots is only ${fmt(finger)} wide. Widen the gap so the rails don't snap.`);
    const frameParts = frameOn ? framePartsOf(d, dMax) : [];
    // One-piece back: per panel, the panel's width by the art's height (cut along the ceiling line), in bands if taller
    // than the sheet. Slots for the tabs and the openings go through it.
    const backParts = [];
    if (SB) {
      const sl2 = d.clearance / 2;
      panels.forEach(p => {
        const w = walls[p.wall], L = r3(p.right - p.left), topU = x => Math.max(0.5, topAt(w.u0 + p.left + x));
        const cuts = p.cuts, nb = cuts.length - 1;
        for (let b = 0; b < nb; b++) {
          const ya = cuts[b], yb = cuts[b + 1], xs = [];
          for (let k = 0; k <= 40; k++) xs.push(r3(L * k / 40));
          const top = xs.map(x => [x, r3(Math.max(0.5, Math.min(yb, topU(x)) - ya))]);
          if (Math.max(...top.map(q => q[1])) < 1) continue;
          const outline = [[0, 0], [L, 0], ...top.reverse()];
          const pockets = [];
          for (let i = p.from; i <= p.to; i++) slats[i].pieces.forEach(pc => pc.tabs.forEach(([a0, a1]) => {
            const y0 = pc.y0 + a0 - sl2 - ya, y1 = pc.y0 + a1 + sl2 - ya; if (y1 <= 0 || y0 >= yb - ya) return;
            pockets.push({ x: r3(slats[i].lx - p.left - sl2), y: r3(y0), w: r3(d.t + d.clearance), h: r3(y1 - y0), depth: bm.T });
          }));
          d.openings.forEach(o => { const x0 = Math.max(0, o.x - w.u0 - p.left), x1 = Math.min(L, o.x + o.w - w.u0 - p.left), y0 = Math.max(0, o.y - ya), y1 = Math.min(yb - ya, o.y + o.h - ya); if (x1 - x0 > 0.5 && y1 - y0 > 0.5) pockets.push({ x: r3(x0), y: r3(y0), w: r3(x1 - x0), h: r3(y1 - y0), depth: bm.T, opening: true }); });
          backParts.push({ name: `Back ${p.num}${nb > 1 ? String.fromCharCode(97 + b) : ''}`, panel: p.num, wall: p.wall, xl: p.left, u0: w.u0, y0: ya, y1: yb, L, Wd: r3(Math.max(...top.map(q => q[1]))), T: bm.T, outline, pockets });
        }
      });
    }
    const Hs = slats.map(s => s.h);
    return { d, frameOn, walls, Wt, Wa, x0: ft, topAt, Hi: Hmax, y0: ft, Hlow: Math.min(...Hs), slats, rows, railParts, stiles, backParts, openings: d.openings, panels, frameParts, warn, tightest, dMin, dMax, nd, G, pitch, ML };
  }

  // One slat piece: back edge on the wall (y = 0 in the part), wavy front on top. Part x runs up the slat.
  /* Puzzle key for joining two pieces of a tall slat. Every curve is an arc at least as big as the cutout bit, so both
     sides cut true: a round head on a neck, with round fillets where the neck meets the joint line. The head is wider
     than the neck, so the pieces lock along the slat; the rails hold them on the wall. c is the glue gap. */
  function puzzleKnob(d) {
    const rb = bitR(d) + 0.02, c = 0.02, R = rb + 0.16, f = rb + 0.09, h = R + f + 0.0;
    const a = Math.sqrt((R + f) ** 2 - (h - f) ** 2);
    return { R, f, h, a, c, half: a + f, reach: h + R };
  }
  // Points of the joint curve, u across the slat (centred), v along it from the joint line. side +1 is the knob's own
  // piece (curve moved c/2 into it), -1 the socket piece. Runs from u = -(a + f) to +(a + f).
  function puzzleCurve(K, side) {
    const o = side * K.c / 2, rf = K.f + o, rh = K.R - o, out = [[-(K.a + K.f), -o]];
    const arc = (cx, cy, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } };
    const tL = Math.atan2(K.h - K.f, K.a), tR = Math.atan2(K.h - K.f, -K.a);
    arc(-K.a, K.f, rf, -Math.PI / 2, tL, 10);
    const h1 = Math.atan2(K.f - K.h, -K.a), h2 = Math.atan2(K.f - K.h, K.a);
    // Over the top of the head: from lower left, up and round, to lower right.
    arc(0, K.h, rh, h1 + 2 * Math.PI, h2, 28);
    arc(K.a, K.f, rf, tR, 3 * Math.PI / 2, 10);
    out.push([K.a + K.f, -o]);
    return out;
  }

  function slatPiece(d, G, s, y0, y1, which, join, tag) {
    join = join || {};
    const L = r3(y1 - y0), st = s.step;
    const front = [];
    for (let j = 0; j < s.z.length; j++) { const y = j * st; if (y > y0 - 1e-9 && y < y1 + 1e-9) front.push([y - y0, s.z[j]]); }
    const zAt = y => { const j = clamp(y / st, 0, s.z.length - 1), a = Math.floor(j), b = Math.min(s.z.length - 1, a + 1); return s.z[a] + (s.z[b] - s.z[a]) * (j - a); };
    if (!front.length || front[0][0] > 1e-6) front.unshift([0, zAt(y0)]);
    if (front[front.length - 1][0] < L - 1e-6) front.push([L, zAt(y1)]);
    const fr = simplify(front, 0.004).map(([x, z]) => [r3(x), r3(z)]);
    // A hook notch at every rail: clear of the whole rail (and the lift) below the hook, then only the rail's lip,
    // so the hook (the slat's back corner, behind the lip) drops into the rail's pocket.
    const P = [[0, 0]], out = r3(G.T + G.cl), hk = r3(G.T - G.lip - G.cl);
    s.notches.filter(n => n.y - G.below > y0 + 0.25 && n.top - G.above < y1 - 0.25).forEach(n => {
      const a = r3(n.y - G.below - y0), b = r3(n.top - G.seat - y0), c = r3(n.top - G.above - y0);
      P.push([a, 0], [a, out], [c, out], [c, hk], [b, hk], [b, 0]);
    });
    let Lmax = L;
    if (join.top) {
      // Knob on this piece's top end: up the end from the back, out round the key, on to the front.
      const { K, cu } = join.top, cv = puzzleCurve(K, 1);
      P.push([L, 0]);
      cv.forEach(([u, v]) => P.push([r3(L + K.c / 2 + v), r3(cu + u)]));
      Lmax = r3(L + K.c / 2 + K.reach - K.c / 2);
    } else P.push([L, 0]);
    for (let k = fr.length - 1; k >= 0; k--) P.push(fr[k]);
    // One-piece back: the slat stands on the back's face and its tabs (as long as the back is thick) go through slots
    // in it. Everything moves out by the back's thickness; the tabs reach back to y = 0.
    let tabs = [];
    if (G.back) {
      const n = Math.max(2, Math.round(L / 12)), tl = Math.min(1.5, Math.max(0.5, L / (2 * n)));
      tabs = Array.from({ length: n }, (_, k) => r3((k + 0.5) * L / n - tl / 2)).map(a => {
        (s.cuts || []).forEach(c => { const cy = c - y0; if (a < cy + 0.5 && a + tl > cy - 0.5) a = cy - 0.5 - tl >= 0.25 ? cy - 0.5 - tl : cy + 0.5; });
        return [r3(a), r3(a + tl)];
      }).filter(([a, b]) => a >= 0 && b <= L);
      // With no rails P starts [0, 0] and runs straight along the back edge to the top end; put the tabs on that run.
      const rest = P.slice(1).map(([x, y]) => [x, r3(y + G.back)]);
      P.length = 0; P.push([0, G.back]); tabs.forEach(([a, b]) => P.push([a, G.back], [a, 0], [b, 0], [b, G.back])); rest.forEach(q => P.push(q));
      fr.forEach(q => { q[1] = r3(q[1] + G.back); });
    }
    if (join.bot) {
      // Socket in this piece's bottom end: down the end from the front, in round the key, on to the back.
      const { K, cu } = join.bot, cv = puzzleCurve(K, -1);
      for (let k = cv.length - 1; k >= 0; k--) { const [u, v] = cv[k]; P.push([r3(v - K.c / 2), r3(cu + u)]); }
    }
    const name = `Slat ${s.num}${tag || ''}${which ? (which === 'bottom' ? ' bottom' : ' top') : ''}`;
    const maxZ = Math.max(...fr.map(q => q[1]));
    return { name, slat: s.num, L: Lmax, Wd: r3(maxZ), outline: P, front: fr, y0, y1, which, tabs, joint: !!(join.top || join.bot) };
  }

  // A rail as seen from the front: x along the wall from its left end, y up from its bottom edge. Slots go through
  // from the top; pockets (cut from the back, the face that goes on the wall) hold the hooks, laps take the ladder sides.
  function railPart(d, G, meta, centers) {
    const L = r3(meta.xr - meta.xl), H = G.Hr, P = [[0, 0], [L, 0], [L, H]], pockets = [];
    for (let k = centers.length - 1; k >= 0; k--) {
      const c = centers[k] - meta.xl, a = r3(c - G.sw / 2), b = r3(c + G.sw / 2);
      P.push([b, H], [b, r3(H - SLOT)], [a, r3(H - SLOT)], [a, H]);
      pockets.unshift({ x: a, y: r3(H - G.pocket), w: G.sw, h: G.pocket, depth: G.pk });
    }
    P.push([0, H]);
    return { ...meta, uL: r3(meta.u0 + meta.xl), uR: r3(meta.u0 + meta.xr), L, Wd: H, T: G.T, outline: P, pockets, laps: [] };
  }
  // A ladder side as seen from the front: x up from its bottom end, y across. Laps (cut from its front) take the rails.
  function stilePart(d, G, meta) {
    const L = r3(meta.y1 - meta.y0), W = meta.ws, cl = d.clearance;
    const pockets = meta.rails.map(rp => ({ x: r3(Math.max(0, rp.y - meta.y0 - cl / 2)), y: 0, w: r3(Math.min(L, rp.y - meta.y0 + G.Hr + cl / 2) - Math.max(0, rp.y - meta.y0 - cl / 2)), h: W, depth: r3(G.T / 2), rail: rp.name }));
    const { rails, ...m } = meta;
    return { ...m, rails: rails.map(r => r.name.replace(/^Rail /, '')), L, Wd: W, T: G.T, outline: [[0, 0], [L, 0], [L, W], [0, W]], pockets };
  }

  // Frame boards; one longer than a sheet is cut in two, joined in the middle.
  function framePartsOf(d, dMax) {
    const D = r3(dMax + 0.25), t = d.t, ML = maxLen(d), out = [];
    const rect = (L, W) => [[0, 0], [L, 0], [L, W], [0, W]];
    const add = (name, L) => {
      if (L <= ML) out.push({ name, L: r3(L), Wd: D, outline: rect(r3(L), D) });
      else { const h = r3(L / 2); out.push({ name: name + ' 1', L: h, Wd: D, outline: rect(h, D) }, { name: name + ' 2', L: r3(L - h), Wd: D, outline: rect(r3(L - h), D) }); }
    };
    add('Frame left', d.H); add('Frame right', d.H); add('Frame top', d.W - 2 * t); add('Frame bottom', d.W - 2 * t);
    return out;
  }

  // A rail's pockets plus a lap across its back for every ladder side.
  function railPockets(B, p) {
    return [...p.pockets, ...p.laps.map(l => ({ x: r3(l.x - l.w / 2), y: 0, w: l.w, h: p.Wd, depth: r3(p.T / 2), lap: true }))];
  }
  // Every part to cut, flat.
  function allParts(B) {
    const out = [];
    B.slats.forEach(s => s.pieces.forEach(p => out.push({ ...p, kind: 'slat', group: `Panel ${s.panel}` })));
    B.railParts.forEach(p => out.push({ ...p, kind: 'rail', group: `Panel ${p.panel}` }));
    B.stiles.forEach(p => out.push({ ...p, kind: 'stile', group: `Panel ${p.panel}` }));
    // A back taller than wide is laid along the sheet: x and y swapped (outline reversed to keep its turn).
    (B.backParts || []).forEach(p => out.push(p.Wd > p.L ? { ...p, kind: 'back', group: `Panel ${p.panel}`, L: p.Wd, Wd: p.L, outline: p.outline.map(([x, y]) => [y, x]).reverse(), pockets: p.pockets.map(q => ({ ...q, x: q.y, y: q.x, w: q.h, h: q.w })) } : { ...p, kind: 'back', group: `Panel ${p.panel}` }));
    B.frameParts.forEach(p => out.push({ ...p, kind: 'frame', group: 'Frame' }));
    return out;
  }

  /* ---------- Our own nesting (for VCarve files and the sheet count) ----------
     Slats are paired head to tail, wavy fronts facing, so the waves fit into each other. Pairs and the other parts
     go in strips across the sheet, each strip as wide as its widest item. */
  // Slats and frame go on sheets; rails and ladder sides on the hardwood boards.
  function nest(B) {
    const d = B.d, all = allParts(B), hw = p => p.kind === 'rail' || p.kind === 'stile', bk = p => p.kind === 'back';
    const a = nestOn(B, all.filter(p => !hw(p) && !bk(p)), d.mat.sheetL, d.mat.sheetW, d.mat.trim);
    const b = nestOn(B, all.filter(hw), d.rail.boardL, d.rail.boardW, 0.25);
    const c = nestOn(B, all.filter(bk), Math.max(d.backMat.sheetL, d.backMat.sheetW), Math.min(d.backMat.sheetL, d.backMat.sheetW), d.backMat.trim);
    return { sheets: a.sheets, boards: b.sheets, backs: c.sheets, tooBig: [...a.tooBig, ...b.tooBig, ...c.tooBig] };
  }
  function nestOn(B, parts, SL, SW, trim) {
    const d = B.d, sp = Math.max(d.bit + 0.125, 0.4375), Lu = SL - 2 * trim, Wu = SW - 2 * trim;
    const slatPs = parts.filter(p => p.kind === 'slat').sort((a, b) => b.L - a.L);
    const items = [];
    // Each slat's front edge sampled every 1/4" once, so pairing stays quick.
    const prof = p => { if (!p._s) { const xs = p.front, out = []; let k = 1; for (let x = 0; x <= p.L + 1e-9; x += 0.25) { while (k < xs.length - 1 && xs[k][0] < x) k++; const [ax, az] = xs[k - 1], [bx, bz] = xs[k]; out.push(az + (bz - az) * (bx === ax ? 0 : (x - ax) / (bx - ax))); } p._s = out; } return p._s; };
    const done = new Set();
    for (let i = 0; i < slatPs.length; i++) {
      if (done.has(i)) continue; done.add(i);
      const A = slatPs[i]; let best = -1, bw = Infinity;
      for (let j = i + 1; j < Math.min(slatPs.length, i + 12); j++) {
        if (done.has(j) || Math.abs(slatPs[j].L - A.L) > 0.01) continue;
        const w = pairWidth(A, slatPs[j], prof, sp); if (w < bw) { bw = w; best = j; }
      }
      if (best >= 0 && bw < A.Wd + slatPs[best].Wd + sp - 0.05) { done.add(best); items.push({ L: A.L, W: bw, members: [{ p: A, flip: false, dy: 0 }, { p: slatPs[best], flip: true, dy: bw }] }); }
      else items.push({ L: A.L, W: A.Wd, members: [{ p: A, flip: false, dy: 0 }] });
    }
    parts.filter(p => p.kind !== 'slat').forEach(p => items.push({ L: p.L, W: p.Wd, members: [{ p, flip: false, dy: 0 }] }));
    const tooBig = items.filter(it => it.L > Lu + 1e-6 || it.W > Wu + 1e-6);
    // Strips across the width: each strip holds items end to end along the sheet length.
    items.sort((a, b) => b.W - a.W || b.L - a.L);
    const sheets = [];
    items.filter(it => !tooBig.includes(it)).forEach(it => {
      for (const sh of sheets) for (const st of sh.strips) if (it.W <= st.W + 1e-6 && st.used + it.L <= Lu + 1e-6) { it.x = st.used; it.y = st.y; st.used += it.L + sp; st.items.push(it); return; }
      for (const sh of sheets) if (sh.usedW + it.W <= Wu + 1e-6) { const st = { y: sh.usedW, W: it.W, used: it.L + sp, items: [it] }; it.x = 0; it.y = st.y; sh.usedW += it.W + sp; sh.strips.push(st); return; }
      const st = { y: 0, W: it.W, used: it.L + sp, items: [it] }; it.x = 0; it.y = 0; sheets.push({ usedW: it.W + sp, strips: [st] });
    });
    // Placed outlines on each sheet, sheet corner at (0,0), trim included.
    const out = sheets.map((sh, si) => {
      const placed = [];
      sh.strips.forEach(st => st.items.forEach(it => it.members.forEach(m => {
        const p = m.p, ox = trim + it.x, oy = trim + it.y;
        const pts = p.outline.map(([x, y]) => m.flip ? [ox + p.L - x, oy + m.dy - y] : [ox + x, oy + y]);
        placed.push({ name: p.name, pts, cx: ox + p.L / 2, cy: m.flip ? oy + m.dy - p.Wd * 0.35 : oy + p.Wd * 0.35 });
      })));
      const area = placed.reduce((s, q) => s + Math.abs(polyArea(q.pts)), 0);
      return { num: si + 1, placed, L: SL, W: SW, yield: area / (SL * SW) };
    });
    return { sheets: out, tooBig: tooBig.flatMap(it => it.members.map(m => m.p.name)) };
  }
  function pairWidth(A, Bp, prof, sp) {
    const fa = prof(A), fb = prof(Bp), n = Math.min(fa.length, fb.length); let m = 0;
    for (let i = 0; i < n; i++) m = Math.max(m, fa[i] + fb[n - 1 - i]);
    return r3(m + sp);
  }
  function polyArea(P) { let s = 0; for (let i = 0; i < P.length; i++) { const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length]; s += ax * by - bx * ay; } return s / 2; }

  /* ---------- Files ---------- */
  const MM = 25.4, mm = v => Math.round(v * MM * 1000) / 1000;
  // CNC Cutlist part file ("cabinet-cnc-parts" version 1). CNC Cutlist nests it and writes CIX or G-code.
  function cncPartFile(B) {
    const d = B.d, slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-'), matId = 'm-wave-' + slug(d.mat.name), railId = 'm-wave-rail-' + slug(d.rail.name) + '-' + Math.round(d.rail.T * 1000), backId = 'm-wave-back-' + slug(d.backMat.name);
    // A rail is cut back face up (its pockets are in the back), so it is drawn mirrored: x runs from its right end.
    const pocketOp = q => ({ type: 'route', face: 'top', tool: '1_4SPDN', depth: mm(q.depth), path: [], pocket: { x: mm(q.x), y: mm(q.y), w: mm(q.w), h: mm(q.h) } });
    const parts = allParts(B).map((p, k) => {
      const hw = p.kind === 'rail' || p.kind === 'stile', flip = p.kind === 'rail';
      const pts = flip ? p.outline.map(([x, y]) => [p.L - x, y]).reverse() : p.outline;
      const pk = p.kind === 'rail' ? railPockets(B, p).map(q => ({ ...q, x: r3(p.L - q.x - q.w) })) : p.kind === 'stile' || p.kind === 'back' ? p.pockets : [];
      const o = pts.map(([x, y]) => [mm(x), mm(y)]), bx = [Math.min(...o.map(q => q[0])), Math.max(...o.map(q => q[0]))], by = [Math.min(...o.map(q => q[1])), Math.max(...o.map(q => q[1]))];
      // Pockets that run to an edge of the part end exactly on it, after rounding to mm.
      const fit = op => { const q = op.pocket, x0 = Math.max(bx[0], q.x), y0 = Math.max(by[0], q.y), x1 = Math.min(bx[1], q.x + q.w), y1 = Math.min(by[1], q.y + q.h); return { ...op, pocket: { x: x0, y: y0, w: r3(x1 - x0), h: r3(y1 - y0) } }; };
      return {
        id: `${k + 1}-${p.name.replace(/\s+/g, '')}`, name: p.name, cabinet: p.group, material: hw ? railId : p.kind === 'back' ? backId : matId, quantity: 1,
        outline: o, grain: hw ? 'x' : (d.mat.grain ? 'x' : 'none'), ops: pk.map(pocketOp).map(fit),
        ...(p.kind === 'slat' ? { comment: `${p.group}. Flat back edge goes on the wall, hooks over the rails${p.which ? `; ${p.which} piece` : ''}.` } : {}),
        ...(p.kind === 'rail' ? { comment: `${p.group}, rail ${p.rail}, bottom edge ${fmt(p.y)} up. Cut BACK face up (the face that goes on the wall); slots open at the top.` } : {}),
        ...(p.kind === 'back' ? { comment: `${p.group}, one-piece back. Front face up; the slots for the slat tabs and any openings cut right through.` } : {}),
        ...(p.kind === 'stile' ? { comment: `${p.group}, ladder side. Cut FRONT face up; the laps take rails ${p.rails.join(', ')}.` } : {}),
      };
    });
    return {
      format: 'cabinet-cnc-parts', version: 1, units: 'mm', job: { name: d.name },
      materials: [{ id: matId, name: d.mat.name, thickness: mm(d.t), grain: !!d.mat.grain, sheet: { length: mm(Math.max(d.mat.sheetL, d.mat.sheetW)), width: mm(Math.min(d.mat.sheetL, d.mat.sheetW)), trim: mm(d.mat.trim) } },
        ...((B.backParts || []).length ? [{ id: backId, name: d.backMat.name, thickness: mm(d.backMat.T), grain: false, sheet: { length: mm(Math.max(d.backMat.sheetL, d.backMat.sheetW)), width: mm(Math.min(d.backMat.sheetL, d.backMat.sheetW)), trim: mm(d.backMat.trim) } }] : []),
        ...(B.railParts.length ? [{ id: railId, name: `${d.rail.name} ${fmt(d.rail.T)}`, thickness: mm(d.rail.T), grain: true, sheet: { length: mm(Math.max(d.rail.boardL, d.rail.boardW)), width: mm(Math.min(d.rail.boardL, d.rail.boardW)), trim: mm(0.25) } }] : [])],
      parts,
    };
  }
  // DXF (R12, inches) of one nested sheet: SHEET, CUT and LABELS layers. VCarve reads this as-is.
  function dxfSheet(B, sheet) {
    const d = B.d, L = [];
    const add = (...a) => a.forEach(v => L.push(String(v)));
    add(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 1, 9, '$MEASUREMENT', 70, 0, 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 3);
    [['SHEET', 8], ['CUT', 5], ['LABELS', 1]].forEach(([n, c]) => add(0, 'LAYER', 2, n, 70, 0, 62, c, 6, 'CONTINUOUS'));
    add(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    const poly = (layer, pts) => { add(0, 'POLYLINE', 8, layer, 66, 1, 70, 1, 10, 0, 20, 0, 30, 0); pts.forEach(([x, y]) => add(0, 'VERTEX', 8, layer, 10, r3(x).toFixed(4), 20, r3(y).toFixed(4), 30, 0)); add(0, 'SEQEND', 8, layer); };
    poly('SHEET', [[0, 0], [d.mat.sheetL, 0], [d.mat.sheetL, d.mat.sheetW], [0, d.mat.sheetW]]);
    sheet.placed.forEach(p => { poly('CUT', p.pts); add(0, 'TEXT', 8, 'LABELS', 10, r3(p.cx).toFixed(4), 20, r3(p.cy).toFixed(4), 30, 0, 40, 0.5, 1, p.name, 72, 1, 11, r3(p.cx).toFixed(4), 21, r3(p.cy).toFixed(4), 31, 0); });
    add(0, 'ENDSEC', 0, 'EOF');
    return L.join('\r\n');
  }

  // Inches as a shop fraction (nearest 1/16).
  function fmt(v) {
    if (!isFinite(v)) return '—';
    const neg = v < 0; v = Math.abs(v);
    let whole = Math.floor(v), sx = Math.round((v - whole) * 16);
    if (sx === 16) { whole++; sx = 0; }
    let num = sx, den = 16; while (num && num % 2 === 0) { num /= 2; den /= 2; }
    const s = (whole ? whole : '') + (num ? (whole ? ' ' : '') + num + '/' + den : (whole ? '' : '0'));
    return (neg ? '-' : '') + s + '"';
  }
  // Reads 3/4, 1 1/2, 1-1/2, 2.5, 19mm or 5' 6".
  function parseLen(s) {
    s = String(s).trim().toLowerCase(); if (!s) return NaN;
    const mmM = s.match(/^([\d.]+)\s*mm$/); if (mmM) return +mmM[1] / MM;
    const ft = s.match(/^([\d.]+)\s*'\s*(.*)$/); if (ft) return +ft[1] * 12 + (ft[2] ? parseLen(ft[2].replace(/"$/, '')) || 0 : 0);
    s = s.replace(/"$/, '').trim();
    const m = s.match(/^(\d+)?[\s-]*(?:(\d+)\/(\d+))?$/);
    if (m && (m[1] || m[2])) return (+m[1] || 0) + (m[2] ? +m[2] / +m[3] : 0);
    const n = parseFloat(s); return isFinite(n) ? n : NaN;
  }

  const api = { picMap, hookGeo, railPockets, DEFAULT, STYLES, isSharp, normalize, makeField, build, allParts, nest, cncPartFile, dxfSheet, fmt, parseLen, r3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WaveWall = api;
})(typeof window !== 'undefined' ? window : globalThis);
