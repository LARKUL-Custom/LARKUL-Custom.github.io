/* Carved walls: solid wood panels with flowing grooves carved into the face (a swirl, flowing lines, ripples, contour
   lines...), cut on the CNC from a 3D model. Everything is in inches: x along the wall from the left, y up from the
   bottom, z is the carved depth below the panel's face (0 = face, negative = carved in).
   Used by Wave Wall (the shop's designer) and by the client sample designer. Works in the page and in Node. */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const r3 = v => Math.round(v * 1000) / 1000;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  const DESIGNS = [
    { id: 'blank', name: 'Blank', note: 'Flat wood with no grooves: shape it all by hand with the brush or a picture' },
    { id: 'swirl', name: 'Swirl', note: 'A whirl that flows out into long waves' },
    { id: 'flow', name: 'Flow', note: 'Long lines that sweep and bend across the panel' },
    { id: 'ripple', name: 'Ripple', note: 'Rings spreading out from a point, like a drop in water' },
    { id: 'topo', name: 'Topo', note: 'Contour lines, like a map of hills' },
    { id: 'dunes', name: 'Dunes', note: 'Upright flutes that wander side to side' },
    { id: 'burst', name: 'Burst', note: 'Rays fanning out from a point' },
    { id: 'twin', name: 'Twin swirl', note: 'Two whirls turning against each other', mid: 1 },
    { id: 'galaxy', name: 'Galaxy', note: 'A spiral with several arms' },
    { id: 'pebbles', name: 'Pebbles', note: 'Rings round many stones, meeting in seams' },
    { id: 'echo', name: 'Echo', note: 'Rings round two points that pinch into a figure eight' },
    { id: 'marble', name: 'Marble', note: 'Lines swirled like marbled paper' },
    { id: 'chevron', name: 'Chevron', note: 'Soft zigzags' },
    { id: 'bloom', name: 'Bloom', note: 'Petal rings, like a flower' },
    { id: 'diamond', name: 'Diamond', note: 'Nested rounded diamonds' },
    { id: 'bubbles', name: 'Bubbles', note: 'Rows of round hills and hollows' },
    { id: 'tide', name: 'Tide', note: 'Waves that grow taller up the wall' },
    { id: 'whorl', name: 'Whorl', note: 'A fingerprint' },
    { id: 'weave', name: 'Weave', note: 'Lines that turn every square, like a basket' },
    { id: 'canyon', name: 'Canyon', note: 'Contours of sharp ridges and wide valleys' },
  ];
  // Designs that have a middle you can move.
  const MIDDLE = ['swirl', 'ripple', 'burst', 'twin', 'galaxy', 'echo', 'bloom', 'diamond', 'whorl'];
  const WOODS = [
    { id: 'white-oak', name: 'White oak', rgb: [196, 158, 116] },
    { id: 'walnut', name: 'Walnut', rgb: [104, 76, 60] },
    { id: 'maple', name: 'Maple', rgb: [226, 200, 162] },
    { id: 'cherry', name: 'Cherry', rgb: [172, 110, 82] },
    { id: 'red-oak', name: 'Red oak', rgb: [194, 146, 112] },
    { id: 'painted', name: 'Painted white', rgb: [236, 233, 226] },
  ];
  const DEFAULT = {
    design: 'swirl', spacing: 2.5, relief: 0.625, profile: 'round', flow: 1, angle: 15, warp: 0.3, cx: 0.55, cy: 0.72, seed: 5,
    wood: 'white-oak', sculpt: [], pic: 'none', picRelief: 0.75, picInvert: false, T: 1.5, panelW: 48, panelH: 96, board: 5.5, bit: 0.25, feed: 150, res: 0.15, bdepth: 1,
  };

  function normalizeCarve(c) {
    const o = Object.assign({}, DEFAULT, c || {});
    o.design = DESIGNS.some(q => q.id === o.design) ? o.design : 'swirl';
    o.wood = WOODS.some(q => q.id === o.wood) ? o.wood : 'white-oak';
    o.profile = o.profile === 'bold' ? 'bold' : 'round';
    o.sculpt = normSculpt(o.sculpt);
    o.pic = ['relief', 'blend', 'grooves'].includes(o.pic) ? o.pic : 'none'; o.picInvert = !!o.picInvert; o.picRelief = +o.picRelief; if (!isFinite(o.picRelief)) o.picRelief = DEFAULT.picRelief;
    ['spacing', 'relief', 'flow', 'angle', 'warp', 'cx', 'cy', 'seed', 'T', 'panelW', 'panelH', 'board', 'bit', 'feed', 'res'].forEach(k => { o[k] = +o[k]; if (!isFinite(o[k])) o[k] = DEFAULT[k]; });
    o.spacing = clamp(o.spacing, 0.5, 8); o.T = clamp(o.T, 0.75, 4); o.relief = clamp(o.relief, 0.0625, Math.max(0.0625, o.T - 0.5)); o.picRelief = clamp(o.picRelief, 0.0625, Math.max(0.0625, o.T - 0.5));
    o.flow = clamp(o.flow, 0, 3); o.warp = clamp(o.warp, 0, 4); o.cx = clamp(o.cx, -0.5, 1.5); o.cy = clamp(o.cy, -0.5, 1.5);
    o.panelW = clamp(o.panelW, 6, 120); o.panelH = clamp(o.panelH, 6, 144); o.board = clamp(o.board, 1, 24); o.bit = clamp(o.bit, 0.0625, 1);
    o.feed = clamp(o.feed, 20, 1000); o.res = clamp(o.res, 0.05, 0.5);
    // Shape depth: the brush's whole range. Once anything is brushed, the untouched wood sits half way down it, so
    // Raise can go up half of it (to the face) and Lower down the other half.
    o.bdepth = clamp(Math.round((isFinite(+o.bdepth) ? +o.bdepth : DEFAULT.bdepth) * 16) / 16, 0.125, Math.max(0.25, o.T - 0.5));
    return o;
  }

  // Smooth value noise, seeded, about -1..1.
  function noise2(seed) {
    const h = (i, j) => { let n = (i * 374761393 + j * 668265263 + seed * 2246822519) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return ((n >>> 0) / 4294967295) * 2 - 1; };
    const one = (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), e = h(i + 1, j + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
    };
    return (x, y) => 0.7 * one(x, y) + 0.3 * one(x * 2.1 + 17.3, y * 2.1 - 9.1);
  }

  /* The design is a smooth "flow" value psi over the wall; a groove runs along every line where psi is a whole number
     of groove spacings. Where the lines crowd together the grooves get shallower, so the ball-nose bit can always
     follow them: a round groove's valley is never tighter than the bit. */
  function makeCarve(W, H, cIn) {
    const c = normalizeCarve(cIn), F = cIn && typeof cIn._field === 'function' ? cIn._field : null, sp = c.spacing, L = Math.max(W, H), M = Math.min(W, H), n = noise2(c.seed | 0);
    const cx = c.cx * W, cy = c.cy * H, a = c.angle * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const wn = (x, y, s) => c.warp * sp * 1.2 * n(x / L * s, y / L * s);   // the small wiggles Wild adds (calmed a little in 0.5.9)
    let psi;
    if (c.design === 'swirl') {
      // An even spiral in the middle (one groove per turn) that unwinds into a stream of long waves. The turn term
      // is there everywhere, so where the angle wraps round psi jumps by exactly one groove and no seam shows.
      const R = (0.22 + 0.12 * c.flow) * M;
      psi = (x, y) => {
        const X = x - cx, Y = y - cy, r = Math.hypot(X, Y) + 1e-6, w = Math.exp(-Math.pow(r / R, 2));
        return sp * Math.atan2(Y, X) / TAU + w * r + (1 - w) * ((Y * ca - X * sa) * 0.9 + 0.1 * r) + (1 - w) * wn(x, y, 2.2);
      };
    } else if (c.design === 'flow') {
      const k1 = 0.6 + 0.4 * c.flow, ph = n(3.1, 7.7) * 3;
      psi = (x, y) => (y * ca - x * sa) + c.flow * 0.11 * L * Math.sin(TAU * (k1 * x / L + 0.45 * y / L) + ph) + 0.05 * L * c.flow * Math.sin(TAU * (1.7 * y / L - 0.3 * x / L) + 2 * ph) + wn(x, y, 1.8);
    } else if (c.design === 'ripple') {
      psi = (x, y) => Math.hypot(x - cx, y - cy) * (1 + 0.08 * c.flow * Math.sin(Math.atan2(y - cy, x - cx) * 2 + c.seed)) + wn(x, y, 2.5);
    } else if (c.design === 'topo') {
      const s = 1.2 + 0.8 * c.flow;
      psi = (x, y) => n(x / L * s + 5.3, y / L * s - 2.1) * L * 0.28 + 0.6 * wn(x, y, 3.5);
    } else if (c.design === 'dunes') {
      psi = (x, y) => (x * Math.cos(a * 0.5) + y * Math.sin(a * 0.5)) + c.flow * 0.06 * L * Math.sin(TAU * (y / L * 1.3) + n(1, 2) * 3 + 0.8 * x / L) + wn(x, y, 2);
    } else if (c.design !== 'burst') {
      psi = moreDesigns(c, W, H, sp, L, M, cx, cy, ca, sa, a, n, wn);
    } else {
      // Burst: rays from the point; the angle is scaled so a whole number of grooves goes round.
      const rays = Math.max(6, Math.round(TAU * 0.45 * M / sp));
      psi = (x, y) => { const X = x - cx, Y = y - cy; return (Math.atan2(Y, X) + c.flow * 0.15 * Math.log(Math.hypot(X, Y) + 1)) * rays * sp / TAU + 0.5 * wn(x, y, 2); };
    }
    // Wrapped difference, so a whole-groove jump in psi (where an angle wraps round) doesn't look like a crowd.
    const wrap = v => v - sp * Math.round(v / sp);
    const SG = cIn && cIn._sg && cIn._sg.W === W && cIn._sg.H === H && cIn._sg.lim === Math.max(0.25, c.T - 0.5) && cIn._sg.floor === c.bdepth / 2 ? cIn._sg : sculptGrid(W, H, c);
    const e = 0.005, rb = c.bit / 2   // a small step, so even where grooves crowd in (the middle of a burst) none are skipped
   , k = c.profile === 'bold' ? 0.5 : 1;
    /* The part of a point that comes from the pattern and picture alone (it doesn't change while brushing), so the
       Sculpt view can keep it per point and only redo the brush part: [groove shape, depth cap, taper, picture, S]. */
    function base(x, y, o, k0) {
      // Push moves the pattern: the point shows what was at x - D(x). The slope is taken across real inches, so where
      // Push squeezes the grooves together the spacing (and so the depth the bit can reach) is the squeezed one.
      const D = SG && SG.DX ? SG.disp(x, y) : null, Dx = D ? SG.disp(x + e, y) : null, Dy = D ? SG.disp(x, y + e) : null;
      blendAmp = 1; const p0 = D ? psi(x - D[0], y - D[1]) : psi(x, y);
      const amp = blendAmp;
      const gx = wrap((D ? psi(x + e - Dx[0], y - Dx[1]) : psi(x + e, y)) - p0) / e, gy = wrap((D ? psi(x - Dy[0], y + e - Dy[1]) : psi(x, y + e)) - p0) / e;
      const g = Math.hypot(gx, gy) || 1e-9;
      const S = sp / g;                                            // groove spacing right here
      // A cosine groove of depth A and pitch S has its tightest curve S^2 / (2 pi^2 A) at the bottom.
      const ph = p0 / sp - Math.floor(p0 / sp), u = 0.5 - 0.5 * Math.cos(TAU * ph);
      o[k0] = c.profile === 'bold' ? u * u : u; o[k0 + 1] = k * S * S / (2 * Math.PI * Math.PI * rb * 1.15); o[k0 + 2] = smooth((S - c.bit) / c.bit) * amp;
      o[k0 + 3] = F && c.pic !== 'none' ? (c.picInvert ? 1 - F(x, y) : F(x, y)) : -1; o[k0 + 4] = S;
      return o;
    }
    function fromBase(o, k0, x, y) {
      const sg = SG ? SG.at(x, y) : null, deep = sg ? clamp(1 + sg[1], 0, 2.5) : 1;
      const A = Math.min(c.relief * deep, o[k0 + 1]) * o[k0 + 2];
      let z = c.design === 'blank' ? 0 : -A * o[k0];
      // A picture (photo, face, logo or depth file) turned into depth, 0 = deepest .. 1 = the face: on its own as a
      // relief, as a relief with the grooves running over it, or drawn by the grooves (light = shallow, dark = deep).
      const v = o[k0 + 3];
      if (v >= 0) {
        if (c.pic === 'relief') z = -c.picRelief * (1 - v);
        else if (c.pic === 'blend') z = -c.picRelief * (1 - v) + 0.6 * z;
        else z *= 0.08 + 0.92 * (1 - v);
      }
      if (sg) z += sg[0];
      return { z: Math.max(Math.min(z, 0), -(c.T - 0.5)), S: o[k0 + 4], A };
    }
    const tmp = [0, 0, 0, 0, 0];
    function at(x, y) { return fromBase(base(x, y, tmp, 0), 0, x, y); }
    const z = (x, y) => at(x, y).z;
    // zView: the same surface with the brush's raised parts above the board face, for showing (nothing else moves).
    return { c, W, H, psi, at, z, sg: SG, zView: SG ? (x, y) => at(x, y).z + SG.top : z, base, zViewB: (o, k0, x, y) => fromBase(o, k0, x, y).z + (SG ? SG.top : 0), sh: SG ? SG.raw : null, get top() { return SG ? Math.min(SG.top, c.T - 0.5) : 0; } };
  }

  // Groove phases blended as unit vectors, so two patterns run into each other without a seam.
  /* Two or more groove patterns blended by their phase. Where they pull opposite ways the phase has no clear value and
     the grooves would break into specks too small for any bit, so blendAmp (read right after the call) says how clear
     it is there and the grooves fade out smoothly where it isn't. */
  let blendAmp = 1;
  const blendPh = (sp, parts) => { let X = 0, Y = 0, S = 0; parts.forEach(([w, p]) => { const t = p / sp * TAU; X += w * Math.cos(t); Y += w * Math.sin(t); S += Math.abs(w); }); const q = S > 0 ? Math.hypot(X, Y) / S : 1, t = clamp((q - 0.2) / 0.5, 0, 1); blendAmp = t * t * (3 - 2 * t); return Math.atan2(Y, X) / TAU * sp; };
  function moreDesigns(c, W, H, sp, L, M, cx, cy, ca, sa, a, n, wn) {
    const f = c.flow, ox = (1 - c.cx) * W, oy = (1 - c.cy) * H, th = (x, y) => Math.atan2(y, x);
    switch (c.design) {
      case 'twin': return (x, y) => { const X1 = x - cx, Y1 = y - cy, X2 = x - ox, Y2 = y - oy, r1 = Math.hypot(X1, Y1), r2 = Math.hypot(X2, Y2), R = (0.2 + 0.1 * f) * M;
        const w1 = Math.exp(-((r1 / R) ** 2)), w2 = Math.exp(-((r2 / R) ** 2)), rest = Math.max(0, 1 - w1 - w2);
        return sp * (th(X1, Y1) - th(X2, Y2)) / TAU + w1 * r1 + w2 * r2 + rest * ((y * ca - x * sa) * 0.9 + wn(x, y, 2)); };
      case 'galaxy': { const arms = 2 + Math.round(f * 2); return (x, y) => { const X = x - cx, Y = y - cy, r = Math.hypot(X, Y); return r + arms * sp * th(X, Y) / TAU + 0.12 * M * Math.log(1 + r / M) * f + 0.6 * wn(x, y, 2); }; }
      case 'pebbles': { const R = (q => () => (q = (q * 16807) % 2147483647) / 2147483647)((c.seed | 0) * 7 + 3), cnt = Math.max(3, Math.round(W * H / (M * M) * (3 + 3 * f))), pts = Array.from({ length: cnt }, () => [R() * W, R() * H]);
        return (x, y) => { let b = Infinity; pts.forEach(([px, py]) => { const d = Math.hypot(x - px, y - py); if (d < b) b = d; }); return b + 0.4 * wn(x, y, 3); }; }
      case 'echo': return (x, y) => 2 * Math.sqrt(Math.hypot(x - cx, y - cy) * Math.hypot(x - ox, y - oy) + 1) * (0.8 + 0.2 * f) + 0.5 * wn(x, y, 2);
      case 'marble': return (x, y) => { const q = n(x / L * 1.5 + 3, y / L * 1.5) * L * 0.25 * (0.6 + f); return (y * ca - x * sa) + q + 0.12 * L * n(x / L * 4 + q / L, y / L * 4 - 7) + wn(x, y, 3); };
      case 'chevron': { const per = Math.max(4, L / (3 + 3 * f)); return (x, y) => { const X = x * ca + y * sa, Y = y * ca - x * sa, t = X / per - Math.floor(X / per), tri = Math.abs(t - 0.5) * 2; return Y + per * 0.45 * (tri * tri * (3 - 2 * tri)) + wn(x, y, 2); }; }
      case 'bloom': { const pet = 3 + Math.round(f * 3); return (x, y) => { const X = x - cx, Y = y - cy, r = Math.hypot(X, Y); return r * (1 + 0.22 * Math.cos(pet * th(X, Y) + c.seed) * Math.min(1, r / (0.2 * M))) + 0.5 * wn(x, y, 2); }; }
      // 0.5.12 (Ayden 2026-11-29: "diamond pattern ... is odd and doesnt line up"): straight-sided diamonds with their
      // corners rounded by about a groove's spacing (Flow rounds them more). The old sharp corners made a crease straight
      // across the wall through the middle, both ways, that read as a panel seam where the grooves didn't line up.
      case 'diamond': { const R = sp * (1.6 + 1.6 * Math.min(1, f / 2)), sab = v => Math.sqrt(v * v + R * R);
        return (x, y) => { const X = (x - cx) * ca + (y - cy) * sa, Y = (y - cy) * ca - (x - cx) * sa; return (sab(X) + sab(Y)) / Math.SQRT2 + 0.3 * wn(x, y, 2); }; }
      case 'bubbles': { const per = Math.max(10, M / (1 + f)); return (x, y) => { const X = x * ca + y * sa, Y = y * ca - x * sa; return per * 0.7 * Math.sin(TAU * X / per) * Math.sin(TAU * Y / per) + wn(x, y, 2); }; }
      case 'tide': return (x, y) => y + (0.02 + 0.09 * f * (y / H)) * L * Math.sin(TAU * x / L * (1.2 + f) + n(2, 5) * 4 + y / L * 2) + wn(x, y, 2);
      case 'whorl': return (x, y) => { const X = x - cx, Y = y - cy, r = Math.hypot(X, Y); return Math.hypot(X * 0.8, Y * 1.15) + sp * th(X, Y) / TAU + (0.4 + f) * sp * 2.5 * n(x / L * 3, y / L * 3) * Math.min(1, r / (0.15 * M)) + wn(x, y, 2); };
      case 'weave': { const cell = Math.max(6, M / (2 + 2 * f)); return (x, y) => { const X = x * ca + y * sa, Y = y * ca - x * sa, ch = Math.sin(Math.PI * X / cell) * Math.sin(Math.PI * Y / cell), w = smooth(0.5 + ch * 2.5);
        return blendPh(sp, [[w, Y + 0.3 * wn(x, y, 2)], [1 - w, X + 0.3 * wn(x, y, 2)]]); }; }
      case 'canyon': { const s2 = 1.4 + 0.8 * f; return (x, y) => (1 - Math.abs(n(x / L * s2 + 5.3, y / L * s2 - 2.1))) * L * 0.3 + 0.3 * n(x / L * s2 * 3, y / L * s2 * 3) * L * 0.05 + 0.6 * wn(x, y, 3); }
      default: return (x, y) => y;
    }
  }
  /* Brush: strokes made of dabs. A stroke has a size r (inches), k 'h' (the face up or down) or 'd' (grooves bolder or
     fainter) and s +1 / -1. Each dab p = [x, y, m]: x, y as parts of the wall, m how much it adds at its middle
     (inches of face, or extra groove depth). Dabs add up, so the longer you hold the brush on a spot, or the more you
     go over it, the higher or deeper it gets, like sculpting. Older saves (single dabs {x, y}, or paths [x, y]) are
     turned into dabs that give about the same shape. */
  const OLD = { h: 0.3, d: 0.4 };
  function normSculpt(sc) {
    if (!Array.isArray(sc)) return [];
    const out = sc.map(q => {
      const r = clamp(+q.r || 6, 1, 35), k = q.k === 'd' ? 'd' : q.k === 'm' ? 'm' : 'h', a = clamp(Math.round(+q.a || 2), 1, 3);
      let p = Array.isArray(q.p) ? q.p : [[q.x, q.y, (k === 'h' ? 0.13 : 0.16) * a]];
      if (p.some(v => v.length < 3)) p = p.map((v, i) => { const D = OLD[k] * a, pr = p[i - 1]; return [v[0], v[1], p.length === 1 ? D : pr ? D * Math.hypot(v[0] - pr[0], v[1] - pr[1]) * 96 / (1.4 * r) : 0]; });
      const o = { p: p.map(v => [clamp(+v[0] || 0, -0.2, 1.2), clamp(+v[1] || 0, -0.2, 1.2), clamp(+v[2] || 0, 0, k === 'm' ? 1 : 4)]), r, k, s: k === 'm' || +q.s >= 0 ? 1 : -1 };
      if (k === 'h' && q.to != null && isFinite(+q.to)) o.to = clamp(Math.round(+q.to * 16) / 16, 0, 6);
      return o;
    }).filter(q => q.p.length);
    let n = 0, i = out.length; while (i > 0 && n + out[i - 1].p.length <= 8000) { n += out[i - 1].p.length; i--; }
    return out.slice(i);
  }
  // A dab's cross-section: full strength over the middle 40%, then a smooth (smootherstep) wall out to its edge.
  const brushW = r => { if (r <= 0.4) return 1; const t = (r - 0.4) / 0.6; return 1 - t * t * t * (t * (6 * t - 15) + 10); };
  // The dabs added up on a fine grid: raw face change (H) and groove depth change (D). The face can't rise above the
  // board, so whatever is highest becomes the face and the rest goes down by that much (top). The brush never lets the
  // highest and lowest spots get further apart than the wood allows (lim = thickness less 1/2"), so what you shape is
  // what gets cut: once a hollow is as deep as the wood, raising elsewhere stops at the face.
  function sgrid(W, H, g, nx, ny, Hs, Ds, top, lim, min, floor) {
    // floor: half of Shape depth; once anything is raised or lowered, the face is at least that far above untouched wood.
    const G = { W, H, g, nx, ny, Hs, Ds, top: top || 0, min: min || 0, lim, floor: floor || 0, hasH: false, DX: null, DY: null };
    // to: for Raise / Lower, how far above or below the untouched face this stroke may take the wood (inches); the
    // brush builds up to that level and flattens there, and never pulls back a spot that was already past it.
    G.dab = (x, y, R, k, sg, m, to) => {
      const lv = k === 'h' && to != null ? sg * to : null;
      if (k === 'h' && !G.hasH) { G.hasH = true; G.top = Math.max(G.top, G.floor); }
      const A = k === 'h' ? Hs : Ds, amt = sg * m, R2 = R * R;
      const i0 = Math.max(0, Math.floor((x - R) / g)), i1 = Math.min(nx - 1, Math.ceil((x + R) / g)), j0 = Math.max(0, Math.floor((y - R) / g)), j1 = Math.min(ny - 1, Math.ceil((y + R) / g));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const r2 = ((i * g - x) ** 2 + (j * g - y) ** 2) / R2; if (r2 >= 1) continue;
        const q = j * nx + i, was = A[q]; A[q] += amt * brushW(Math.sqrt(r2));
        if (lv !== null) A[q] = sg > 0 ? Math.min(A[q], Math.max(was, lv)) : Math.max(A[q], Math.min(was, lv));
        if (k === 'h') { const v = A[q]; A[q] = clamp(v, G.top - lim, G.min + lim); if (A[q] !== v) G.hit = true; if (A[q] > G.top) G.top = A[q]; if (A[q] < G.min) G.min = A[q]; }
      }
      return [i0 * g, j0 * g, i1 * g, j1 * g];
    };
    /* Push: drags the grooves along with the brush, like smudging. DX, DY say where each spot's pattern comes from
       (the pattern at x shows what was at x - D). Each dab moves what is under it by v (inches) times the dab's
       weight, carrying what was already moved along, so the grooves bend and never cross. */
    G.push = (x, y, R, vx, vy) => {
      if (!G.DX) { G.DX = new Float32Array(nx * ny); G.DY = new Float32Array(nx * ny); }
      const i0 = Math.max(0, Math.floor((x - R) / g)), i1 = Math.min(nx - 1, Math.ceil((x + R) / g)), j0 = Math.max(0, Math.floor((y - R) / g)), j1 = Math.min(ny - 1, Math.ceil((y + R) / g));
      const R2 = R * R, w = i1 - i0 + 1, h = j1 - j0 + 1, ox = new Float32Array(w * h), oy = new Float32Array(w * h);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * nx + i, t = (j - j0) * w + i - i0; ox[t] = G.DX[q]; oy[t] = G.DY[q]; }
      const old = (A, B, X, Y) => {                                // the displacement before this dab, at any point
        const fx = clamp(X / g, 0, nx - 1.001), fy = clamp(Y / g, 0, ny - 1.001), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
        const get = (ii, jj) => (ii >= i0 && ii <= i1 && jj >= j0 && jj <= j1 ? B[(jj - j0) * w + ii - i0] : A[jj * nx + ii]);
        return get(i, j) * (1 - u) * (1 - v) + get(i + 1, j) * u * (1 - v) + get(i, j + 1) * (1 - u) * v + get(i + 1, j + 1) * u * v;
      };
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const r2 = ((i * g - x) ** 2 + (j * g - y) ** 2) / R2; if (r2 >= 1) continue;
        const wt = brushW(Math.sqrt(r2)), sx = i * g - vx * wt, sy = j * g - vy * wt, q = j * nx + i;
        G.DX[q] = old(G.DX, ox, sx, sy) + vx * wt; G.DY[q] = old(G.DY, oy, sx, sy) + vy * wt;
      }
      return [i0 * g, j0 * g, i1 * g, j1 * g];
    };
    G.stroke = q => q.p.forEach((v, i) => {
      if (q.k !== 'm') return G.dab(v[0] * W, v[1] * H, q.r, q.k, q.s, v[2], q.to);
      const pr = q.p[i - 1]; if (pr) G.push(v[0] * W, v[1] * H, q.r, (v[0] - pr[0]) * W * v[2], (v[1] - pr[1]) * H * v[2]);
    });
    G.disp = (x, y) => (G.DX ? [L2(G.DX, x, y), L2(G.DY, x, y)] : null);
    G.retop = () => { let t = 0, b = 0; for (let i = 0; i < Hs.length; i++) { if (Hs[i] > t) t = Hs[i]; if (Hs[i] < b) b = Hs[i]; } G.top = Math.max(t, G.hasH ? G.floor : 0); G.min = b; };
    const L2 = (A, x, y) => { const fx = clamp(x / g, 0, nx - 1.001), fy = clamp(y / g, 0, ny - 1.001), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k0 = j * nx + i;
      return A[k0] * (1 - u) * (1 - v) + A[k0 + 1] * u * (1 - v) + A[k0 + nx] * (1 - u) * v + A[k0 + nx + 1] * u * v; };
    G.raw = (x, y) => L2(Hs, x, y);
    G.at = (x, y) => [L2(Hs, x, y) - G.top, L2(Ds, x, y)];
    G.clone = () => { const o = sgrid(W, H, g, nx, ny, Hs.slice(), Ds.slice(), G.top, lim, G.min, G.floor); o.hasH = G.hasH; if (G.DX) { o.DX = G.DX.slice(); o.DY = G.DY.slice(); } return o; };
    return G;
  }
  function newGrid(W, H, T, bdepth) { const g = Math.max(0.2, Math.min(W, H) / 360), nx = Math.ceil(W / g) + 2, ny = Math.ceil(H / g) + 2; return sgrid(W, H, g, nx, ny, new Float32Array(nx * ny), new Float32Array(nx * ny), 0, Math.max(0.25, (T || 1.5) - 0.5), 0, (bdepth || 0) / 2); }
  // Built from the strokes; all but the newest are kept from last time, so brushing only redoes the newest stroke.
  const sgCache = [];
  function sculptGrid(W, H, c) {
    if (!c.sculpt.length) return null;
    const n = c.sculpt.length, key = [W, H, c.T, c.bdepth].join() + JSON.stringify(c.sculpt.slice(0, -1));
    const hit = sgCache.find(e => e.key === key); let G;
    if (hit) G = hit.G.clone();
    else { G = newGrid(W, H, c.T, c.bdepth); for (let i = 0; i < n - 1; i++) G.stroke(c.sculpt[i]); G.retop(); sgCache.unshift({ key, G: G.clone() }); sgCache.length = Math.min(sgCache.length, 4); }
    G.stroke(c.sculpt[n - 1]); G.retop();
    return G;
  }

  /* Price. Starting rates (US, late 2026): small pro CNC shops bill $50-85 an hour of machine time; 8/4 hardwood runs
     about $6-12 a board foot for oak, maple and cherry and $10-15 for walnut; shop labor $45-65 an hour. Carved solid
     wood wall art sells for about $110-450 a square foot, so these rates land at the low, competitive end. */
  const RATES = { cnc: 75, labor: 55, markup: 30, finish: 1.5, waste: 35, wood: { 'white-oak': 10, walnut: 14, maple: 7, cherry: 8, 'red-oak': 6, painted: 5 } };
  function price(P, W, H, r) {
    r = Object.assign({}, RATES, r || {}); r.wood = Object.assign({}, RATES.wood, (r && r.wood) || {});
    const c = P.c, sqft = W * H / 144, stock = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5].find(t => t >= c.T + 0.375) || c.T + 0.5;
    const bf = sqft * stock * (1 + r.waste / 100), wood = bf * (r.wood[c.wood] || 8), finish = sqft * r.finish;
    const hours = P.hours, machine = hours * r.cnc, n = P.panels.length;
    const laborH = n * 2.5 + sqft * 0.1 + n * 0.5, labor = laborH * r.labor;
    const cost = wood + finish + machine + labor, total = cost * (1 + r.markup / 100), rd = v => Math.round(v / 50) * 50;
    return { sqft, stock, bf, wood, finish, machine, hours, laborH, labor, cost, total: rd(total), low: rd(total * 0.88), high: rd(total * 1.12), perSqft: total / sqft, rates: r };
  }

  // Panels: the wall split into equal panels no bigger than the glue-up / machine size. Each is cut from its own
  // glued-up blank; the carving runs across the seams because every panel is cut from the same design.
  function panelsOf(W, H, cIn) {
    const c = normalizeCarve(cIn), nx = Math.ceil(W / c.panelW - 1e-9), ny = Math.ceil(H / c.panelH - 1e-9), pw = W / nx, ph = H / ny, out = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out.push({ num: out.length + 1, col: i, row: j, x0: r3(i * pw), y0: r3(j * ph), w: r3(pw), h: r3(ph), boards: Math.ceil(pw / c.board - 1e-9), name: ny > 1 ? `Panel ${String.fromCharCode(65 + j)}${i + 1}` : `Panel ${i + 1}` });
    return out;
  }

  // What the whole job needs: panels, the shallowest spots, the time to cut.
  function plan(W, H, cIn) {
    const C = makeCarve(W, H, cIn), c = C.c, P = panelsOf(W, H, c), warn = [];
    // Sample the wall to find where the lines crowd (grooves made shallower) and the deepest carving.
    let crowd = 0, n = 0, deep = 0;
    const st = Math.max(0.5, Math.min(W, H) / 60);
    for (let y = st / 2; y < H; y += st) for (let x = st / 2; x < W; x += st) { const q = C.at(x, y); n++; if (q.A < c.relief * 0.6) crowd++; deep = Math.max(deep, -q.z); }
    if (crowd / n > 0.25) warn.push('A lot of the grooves are packed tight, so they come out shallow. Make the grooves wider or the bit smaller.');
    if (c.relief > c.T - 0.5) warn.push(`Keep at least 1/2" of wood under the deepest groove.`);
    // Time: a roughing pass with a 1/2" end mill, then a finishing pass with the ball nose, rastered.
    const rb = c.bit / 2, step = Math.max(0.02, 2 * Math.sqrt(2 * rb * 0.004)), area = W * H;
    const finishMin = area / step / c.feed, roughMin = (area / 0.2) * Math.ceil(Math.max(deep, 0.25) / 0.25) * 0.55 / (c.feed * 1.4);
    return { C, c, panels: P, warn, deep: r3(deep), step: r3(step), hours: r3((finishMin + roughMin) / 60), finishMin, roughMin, boards: P.reduce((t, p) => t + p.boards, 0) };
  }

  // One panel as a closed solid (binary STL, inches): the carved face on top at z = T, flat back at z = 0. x and y
  // start at the panel's lower left corner, so every panel opens in VCarve the same size as its blank.
  /* What the bit really cuts. The ball-nose bit is run over the design the way the CNC does it: at every spot its tip
     goes as low as it can without cutting into the design anywhere under the ball, and the wood it leaves is the
     lowest the ball reached there. A ball nose follows any slope; the only thing it can't do is get into a hollow
     tighter than its own radius, where it leaves a little rounding. The bit may run a ball's width past the edges of
     the wall, as VCarve's toolpaths do. Works over the box x0..x1, y0..y1 (inches) at a step of half the ball's
     radius or so; returns the design (Z) and the cut (K) on that grid, and how far apart they are. */
  // A generator: it yields now and then so a page can run it a bit at a time without freezing (runCut runs it through).
  function* cutSurfaceGen(C, x0, y0, x1, y1, maxPts) {
    const c = C.c, W = C.W, H = C.H, rb = c.bit / 2;
    let h = Math.min(rb / 2, 1 / 16); while (((x1 - x0) / h) * ((y1 - y0) / h) > (maxPts || 3.2e6)) h *= 1.25;
    const n = Math.ceil(rb / h), nx = Math.round((x1 - x0) / h) + 1, ny = Math.round((y1 - y0) / h) + 1, hx = (x1 - x0) / (nx - 1), hy = (y1 - y0) / (ny - 1);
    const Z = new Float32Array(nx * ny); let deep = 0;
    for (let j = 0; j < ny; j++) { for (let i = 0; i < nx; i++) { const z = C.z(Math.min(W, x0 + i * hx), Math.min(H, y0 + j * hy)); Z[j * nx + i] = z; if (z < deep) deep = z; } if (j % 24 === 23) yield; }
    const off = [];
    for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) { const d2 = (a * hx) ** 2 + (b * hy) ** 2; if (d2 <= rb * rb) off.push([a, b, rb - Math.sqrt(rb * rb - d2)]); }
    const px = nx + 2 * n, py = ny + 2 * n, T = new Float32Array(px * py);
    for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
      if (i === 0 && j % 96 === 95) yield;
      let t = -1e9; for (const [a, b, l] of off) { const ii = i - n + a, jj = j - n + b; if (ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const v = Z[jj * nx + ii] - l; if (v > t) t = v; }
      T[j * px + i] = t;
    }
    const K = new Float32Array(nx * ny); let worst = 0, wx = x0, wy = y0, over = 0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (i === 0 && j % 96 === 95) yield;
      let cz = 1e9; for (const [a, b, l] of off) { const v = T[(j + n - b) * px + i + n - a] + l; if (v < cz) cz = v; }
      const k = j * nx + i, gap = cz - Z[k]; K[k] = Math.max(Z[k], cz);
      if (gap > 1 / 16) over++; if (gap > worst) { worst = gap; wx = x0 + i * hx; wy = y0 + j * hy; }
    }
    return { Z, K, nx, ny, hx, hy, x0, y0, left: worst, at: [wx, wy], area: over * hx * hy, deepest: -deep, bit: c.bit };
  }
  const cutSurface = (...a) => { const g = cutSurfaceGen(...a); let r; do r = g.next(); while (!r.done); return r.value; };
  // The cut check for the whole wall: the most wood the bit leaves anywhere, where, how much of the wall has more than
  // 1/16" left (less sands away), and the deepest cut (the bit must cut at least that deep).
  function* cutCheckGen(W, H, cIn, opt) {
    const r = yield* cutSurfaceGen(makeCarve(W, H, cIn), 0, 0, W, H, opt && opt.max);
    if (opt && opt.map) {                         // a small picture of where the bit leaves wood, for the Look view
      const mw = opt.map, mh = Math.max(1, Math.round(mw * H / W)), M = new Float32Array(mw * mh);
      for (let j = 0; j < r.ny; j++) for (let i = 0; i < r.nx; i++) { const k = j * r.nx + i, g = r.K[k] - r.Z[k]; if (g <= 0) continue; const q = Math.min(mh - 1, Math.floor(j / r.ny * mh)) * mw + Math.min(mw - 1, Math.floor(i / r.nx * mw)); if (g > M[q]) M[q] = g; }
      r.map = { w: mw, h: mh, M };
    }
    delete r.Z; delete r.K; return r;
  }
  const cutCheck = (...a) => { const g = cutCheckGen(...a); let r; do r = g.next(); while (!r.done); return r.value; };
  function stlPanel(W, H, cIn, p) {
    // The panel's face is what the bit really cuts (cutSurface), worked out a little past the panel so the wood next
    // door counts at the seams; so the file never asks for anything the ball can't do.
    const C = makeCarve(W, H, cIn), c = C.c, res = Math.min(c.res, c.spacing / 12), nx = Math.max(2, Math.ceil(p.w / res) + 1), ny = Math.max(2, Math.ceil(p.h / res) + 1);
    const m = c.bit, S = cutSurface(C, Math.max(0, p.x0 - m), Math.max(0, p.y0 - m), Math.min(W, p.x0 + p.w + m), Math.min(H, p.y0 + p.h + m), 2.4e6);
    const cutAt = (x, y) => { const fx = Math.max(0, Math.min(S.nx - 1.0001, (x - S.x0) / S.hx)), fy = Math.max(0, Math.min(S.ny - 1.0001, (y - S.y0) / S.hy)), i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, k = j * S.nx + i;
      return S.K[k] * (1 - u) * (1 - v) + S.K[k + 1] * u * (1 - v) + S.K[k + S.nx] * (1 - u) * v + S.K[k + S.nx + 1] * u * v; };
    const Z = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) Z[j * nx + i] = c.T + Math.max(-(c.T - 0.5), Math.min(0, cutAt(p.x0 + p.w * i / (nx - 1), p.y0 + p.h * j / (ny - 1))));
    const X = i => p.w * i / (nx - 1), Y = j => p.h * j / (ny - 1);
    const tris = 2 * (nx - 1) * (ny - 1) + 6 * (nx - 1) + 6 * (ny - 1);
    const buf = new ArrayBuffer(84 + tris * 50), dv = new DataView(buf);
    const head = `Wave Wall carved panel ${p.name}, inches`;
    for (let i = 0; i < 80; i++) dv.setUint8(i, i < head.length ? head.charCodeAt(i) : 32);
    dv.setUint32(80, tris, true);
    let o = 84;
    const tri = (a, b, d) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      let nx_ = uy * vz - uz * vy, ny_ = uz * vx - ux * vz, nz_ = ux * vy - uy * vx; const l = Math.hypot(nx_, ny_, nz_) || 1;
      [nx_ / l, ny_ / l, nz_ / l, ...a, ...b, ...d].forEach(v => { dv.setFloat32(o, v, true); o += 4; });
      dv.setUint16(o, 0, true); o += 2;
    };
    const P = (i, j) => [X(i), Y(j), Z[j * nx + i]];
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { tri(P(i, j), P(i + 1, j), P(i + 1, j + 1)); tri(P(i, j), P(i + 1, j + 1), P(i, j + 1)); }
    // The flat back: a fan from its middle to every edge point, so it meets the sides with no gaps.
    const mid = [p.w / 2, p.h / 2, 0];
    for (let i = 0; i < nx - 1; i++) { tri(mid, [X(i + 1), 0, 0], [X(i), 0, 0]); tri(mid, [X(i), p.h, 0], [X(i + 1), p.h, 0]); }
    for (let j = 0; j < ny - 1; j++) { tri(mid, [0, Y(j), 0], [0, Y(j + 1), 0]); tri(mid, [p.w, Y(j + 1), 0], [p.w, Y(j), 0]); }
    for (let i = 0; i < nx - 1; i++) {
      tri([X(i), 0, 0], [X(i + 1), 0, 0], P(i + 1, 0)); tri([X(i), 0, 0], P(i + 1, 0), P(i, 0));
      tri([X(i + 1), p.h, 0], [X(i), p.h, 0], P(i, ny - 1)); tri([X(i + 1), p.h, 0], P(i, ny - 1), P(i + 1, ny - 1));
    }
    for (let j = 0; j < ny - 1; j++) {
      tri([0, Y(j + 1), 0], [0, Y(j), 0], P(0, j)); tri([0, Y(j + 1), 0], P(0, j), P(0, j + 1));
      tri([p.w, Y(j), 0], [p.w, Y(j + 1), 0], P(nx - 1, j + 1)); tri([p.w, Y(j), 0], P(nx - 1, j + 1), P(nx - 1, j));
    }
    return buf;
  }

  /* A lit picture of the carving, straight on, the way it looks on the wall: light raking across from one side so the
     grooves throw soft shadows. Fills an RGBA array of w x h pixels for the area x0..x0+aw, y0..y0+ah (inches). */
  /* The Look picture, rendered like a photo of the finished wall.
     Wood: glued-up boards running up the panel, each sawn from its own log. The growth rings are worked out in 3D
     round each board's pith, so where the bit cuts down through them they show as rings and cathedrals that follow
     the carving, the way real carved oak does. Fine rings, broader bands, pores along the grain, a little colour
     change board to board; ring detail fades out smoothly where it would be finer than a pixel (no shimmer).
     Light: worked in linear light like a camera. A warm key light from the upper left with soft shadows, cool light
     from the room that falls more on what faces out and up, hollows darker (from the shape round each spot), a satin
     finish sheen that brightens at grazing angles, the key light falling off a little across the wall, then a filmic
     tone curve. */
  const GRAIN = {
    'white-oak': { ring: 0.13, late: 0.5, band: 0.22, pore: 0.14, late_c: [0.5, 0.38, 0.27], early_c: [1.08, 1.05, 0.98] },
    'red-oak': { ring: 0.15, late: 0.52, band: 0.24, pore: 0.14, late_c: [0.56, 0.38, 0.3], early_c: [1.08, 1.04, 0.98] },
    'walnut': { ring: 0.17, late: 0.42, band: 0.3, pore: 0.08, late_c: [0.52, 0.46, 0.46], early_c: [1.14, 1.1, 1.06] },
    'maple': { ring: 0.11, late: 0.32, band: 0.14, pore: 0.02, late_c: [0.74, 0.62, 0.48], early_c: [1.03, 1.03, 1.0] },
    'cherry': { ring: 0.13, late: 0.42, band: 0.2, pore: 0.04, late_c: [0.62, 0.46, 0.4], early_c: [1.06, 1.03, 1.0] },
  };
  const lin = v => Math.pow(v / 255, 2.2), FILM = new Float32Array(4097);
  for (let i = 0; i <= 4096; i++) { const v = i / 1024, a = v * (2.51 * v + 0.03), b = v * (2.43 * v + 0.59) + 0.14; FILM[i] = Math.pow(Math.min(1, a / b), 1 / 2.2) * 255; }
  const filmic = v => FILM[v <= 0 ? 0 : v >= 4 ? 4096 : (v * 1024) | 0];
  function shade(C, w, h, opt) { const g = shadeGen(C, w, h, opt); let x; do x = g.next(); while (!x.done); return x.value; }
  // The same, a row at a time (it yields after each), so a big sharp picture can be made without freezing the page.
  function* shadeGen(C, w, h, opt) {
    opt = opt || {};
    const c = C.c, x0 = opt.x0 || 0, y0 = opt.y0 || 0, aw = opt.aw || C.W, ah = opt.ah || C.H, px = aw / w;
    const woodO = WOODS.find(q => q.id === c.wood) || WOODS[0], out = opt.out || new Uint8ClampedArray(w * h * 4);
    const painted = c.wood === 'painted', G = GRAIN[woodO.id] || GRAIN['white-oak'], base = woodO.rgb.map(lin);
    // Heights, with a margin round the picture so the hollows and blur match across patch edges.
    const el0 = (opt.elev || 35) * Math.PI / 180, R = Math.max(2, Math.min(24, Math.round(0.7 / px))), P = Math.max(R, Math.min(48, Math.ceil(c.relief / Math.tan(el0) / px) + 2)) + 1, w2 = w + 2 * P, h2 = h + 2 * P, n2 = w2 * h2;
    const Z = new Float32Array(n2);
    for (let j = 0; j < h2; j++) { yield; for (let i = 0; i < w2; i++) Z[j * w2 + i] = C.z(x0 + (i - P + 0.5) * px, y0 + ah - (j - P + 0.5) * px); }
    // A touch of smoothing (3 x 3) before the slopes, so fine steps don't sparkle.
    const Zs = new Float32Array(n2);
    for (let j = 0; j < h2; j++) for (let i = 0; i < w2; i++) {
      const k = j * w2 + i; if (!i || !j || i === w2 - 1 || j === h2 - 1) { Zs[k] = Z[k]; continue; }
      Zs[k] = (4 * Z[k] + 2 * (Z[k - 1] + Z[k + 1] + Z[k - w2] + Z[k + w2]) + Z[k - w2 - 1] + Z[k - w2 + 1] + Z[k + w2 - 1] + Z[k + w2 + 1]) / 16;
    }
    // The shape round each spot (a box blur about 1 1/2" across, twice): below it means a hollow that sees less light.
    const Zb = new Float32Array(n2), tmp = new Float32Array(n2);
    const blur = (src, dst) => {
      for (let j = 0; j < h2; j++) { let a = 0; const o = j * w2; for (let i = -R; i <= R; i++) a += src[o + clamp(i, 0, w2 - 1)]; for (let i = 0; i < w2; i++) { tmp[o + i] = a / (2 * R + 1); a += src[o + Math.min(w2 - 1, i + R + 1)] - src[o + Math.max(0, i - R)]; } }
      for (let i = 0; i < w2; i++) { let a = 0; for (let j = -R; j <= R; j++) a += tmp[clamp(j, 0, h2 - 1) * w2 + i]; for (let j = 0; j < h2; j++) { dst[j * w2 + i] = a / (2 * R + 1); a += tmp[Math.min(h2 - 1, j + R + 1) * w2 + i] - tmp[Math.max(0, j - R) * w2 + i]; } }
    };
    blur(Zs, Zb); blur(Zb, Zb);
    const la = (opt.light === undefined ? 135 : opt.light) * Math.PI / 180, el = (opt.elev || 35) * Math.PI / 180;
    const L = [Math.cos(la) * Math.cos(el), Math.sin(la) * Math.cos(el), Math.sin(el)];
    const nz0 = noise2(c.seed + 99), nb = noise2(c.seed + 313), nf = noise2(c.seed + 727);
    const steps = Math.min(48, Math.ceil(c.relief / Math.tan(el) / px) + 2), sx = L[0] / Math.hypot(L[0], L[1]), sy = -L[1] / Math.hypot(L[0], L[1]), rise = Math.tan(el) * px;
    const Hh = [L[0], L[1], L[2] + 1], hl = Math.hypot(...Hh), rel = c.relief + 1e-6, T = c.T || 1.5;
    const key = [1.0, 0.93, 0.82], sky = [0.68, 0.7, 0.75], expo = opt.exposure || 0.78;
    // One log per board: where its pith runs (beside and below the board) and how its rings are spaced.
    const hsh = (a, b) => { let n = (a * 374761393 + b * 668265263 + (c.seed | 0) * 2246822519) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); n ^= n >>> 16; return (n >>> 0) / 4294967295; };
    const boards = {};
    const board = b => boards[b] || (boards[b] = { px: (b + 0.5) * c.board + (hsh(b, 1) - 0.5) * c.board * 1.4, pz: -T - 1.5 - hsh(b, 2) * 6, tilt: (hsh(b, 3) - 0.5) * 0.05, ring: G.ring * (0.75 + hsh(b, 4) * 0.6),
      tint: [1 + (hsh(b, 5) - 0.5) * 0.22, 1 + (hsh(b, 5) - 0.5) * 0.2 + (hsh(b, 6) - 0.5) * 0.04, 1 + (hsh(b, 5) - 0.5) * 0.18 - (hsh(b, 6) - 0.5) * 0.06] });
    const col = [0, 0, 0], rad = [0, 0, 0];
    for (let j = 0; j < h; j++) { yield; for (let i = 0; i < w; i++) {
      const k = (j + P) * w2 + i + P, z = Zs[k], dzx = (Zs[k + 1] - Zs[k - 1]) / (2 * px), dzy = (Zs[k - w2] - Zs[k + w2]) / (2 * px);
      const nl = Math.sqrt(dzx * dzx + dzy * dzy + 1), nx_ = -dzx / nl, ny_ = -dzy / nl, nz = 1 / nl, nd = nx_ * L[0] + ny_ * L[1] + nz * L[2];
      // Soft shadow from the key light.
      let sh = 1;
      for (let s = 1; s < steps; s++) {
        const ii = Math.round(i + P + sx * s), jj = Math.round(j + P + sy * s); if (ii < 0 || jj < 0 || ii >= w2 || jj >= h2) break;
        const over = Zs[jj * w2 + ii] - (z + rise * s); if (over > 0) { sh = Math.min(sh, Math.max(0.12, 1 - over / (0.05 + 0.035 * s * px / 0.1))); if (sh <= 0.12) break; }
      }
      const x = x0 + (i + 0.5) * px, y = y0 + ah - (j + 0.5) * px;
      // Wood colour.
      if (painted) { const g = 1 + 0.012 * nf(x * 9, y * 9); col[0] = base[0] * g; col[1] = base[1] * g; col[2] = base[2] * g; }
      else {
        const bi = Math.floor(x / c.board), B = board(bi);
        if (B.j !== j) { B.j = j; B.pxv = B.px + 0.8 * nb(bi * 3.1, y / 70); B.pzv = B.pz + B.tilt * y + 1.6 * nb(bi * 3.1 + 40, y / 45); B.bo = 0.35 * nz0(bi + 0.5, y * 0.03); }
        const dx = x - B.pxv, dz = z - B.pzv, r0 = Math.sqrt(dx * dx + dz * dz) || 1e-6;
        // Rings wander a little, and their spacing changes from year to year.
        const r1 = r0 + 0.14 * nz0(x * 0.6, y * 0.035) + 0.04 * nz0(x * 2.4 + 7, y * 0.2), r = r1 + 0.35 * B.ring * nf(r1 * 1.7 + bi * 9, 0.5);
        // How fast the rings change from pixel to pixel, to fade them where they'd be finer than a pixel.
        const drx = (dx + dz * dzx) / r0, dry = dz * dzy / r0, gr = Math.sqrt(drx * drx + dry * dry) * px;
        const f = r / B.ring - Math.floor(r / B.ring), fw = gr / B.ring;
        const lt = (f < 0.4 ? 0 : Math.pow((f - 0.4) / 0.6, 1.4)) * clamp((1 - f) / Math.max(fw * 1.5, 0.07), 0, 1), fa = clamp((fw - 0.12) * 4, 0, 1), late = lt * (1 - fa) + 0.17 * fa;
        const bandP = r / (B.ring * 6.5) + B.bo, bf = 0.5 - 0.5 * Math.cos(bandP * 2 * Math.PI), bw = gr / (B.ring * 6.5);
        const ba = clamp((bw - 0.2) * 2.5, 0, 1), band = bf * (1 - ba) + 0.5 * ba;
        const pv = clamp((0.09 - px) / 0.04, 0, 1), pore = pv > 0 ? G.pore * pv * Math.max(0, nf(x * 22, y * 0.6)) * (1 - late) : 0;
        const m = G.late * late + G.band * band - 0.06 + 0.05 * nf(x * 0.4 + bi, y * 0.07) + 0.06 * nf(x * 5 + bi * 13, y * 0.12) * (1 - fa * 0.5) + 0.07 * nf(x * 1.3 + bi * 7, y * 0.025);
        for (let ch = 0; ch < 3; ch++) col[ch] = base[ch] * B.tint[ch] * (G.early_c[ch] * (1 - m) + G.late_c[ch] * m) * (1 - pore);
        // The glue line between boards, barely there.
        const gx = Math.abs(x / c.board - Math.round(x / c.board)) * c.board; if (gx < px * 0.5) for (let ch = 0; ch < 3; ch++) col[ch] *= 0.9;
      }
      // Light.
      const cav = clamp((z - Zb[k]) / rel, -1, 0.6), aoL = clamp(1 + 1.2 * cav, 0.3, 1.1);
      const deep = 1 + Math.min(0, z + (C.top || 0)) / (rel * 4) * 0.35;
      const fall = 1.06 - 0.16 * clamp(((x / C.W) * 0.6 + (1 - y / C.H) * 0.8), 0, 1.4) / 1.4;
      const diff = Math.max(0, (nd + 0.12) / 1.12) * sh * fall, amb = (0.2 + 0.16 * nz + 0.08 * Math.max(0, ny_ + 0.3)) * aoL * deep;
      const hdot = Math.max(0, (nx_ * Hh[0] + ny_ * Hh[1] + nz * Hh[2]) / hl), fres = 0.04 + 0.96 * Math.pow(1 - nz, 5);
      const spec = (painted ? 0.5 : 1) * (Math.pow(hdot, 40) * 0.75 + Math.pow(hdot, 8) * 0.05) * (0.4 + fres * 4) * sh * fall + fres * 0.05 * aoL;
      const q = (j * w + i) * 4;
      for (let ch = 0; ch < 3; ch++) rad[ch] = expo * (col[ch] * (key[ch] * diff * 1.7 + sky[ch] * amb * 0.8 + 0.05 * aoL * deep) + spec * key[ch] * 0.5);
      // The tone curve adds colour, so a little is taken back first.
      const Y = 0.2126 * rad[0] + 0.7152 * rad[1] + 0.0722 * rad[2];
      for (let ch = 0; ch < 3; ch++) out[q + ch] = filmic(Y + (rad[ch] - Y) * 0.8);
      out[q + 3] = 255;
    } }
    return out;
  }

  /* A short design code made only of letters, digits and dashes, so it survives being texted, emailed or put after the
     # of a link: c1-design-wood-W-H-spacing-relief-flow-angle-cx-cy-seed-profile (sizes in tenths / hundredths). */
  function shortCode(o) {
    const c = normalizeCarve(o.carve), wi = Math.max(0, WOODS.findIndex(q => q.id === c.wood)), R = Math.round;
    return ['c1', c.design, wi, R((+o.W || 96) * 10), R((+o.H || 96) * 10), R(c.spacing * 100), R(c.relief * 1000), R(c.flow * 100), R(c.angle + 180), R(c.cx * 1000 + 500), R(c.cy * 1000 + 500), c.seed | 0, c.profile === 'bold' ? 1 : 0, R(c.warp * 100), R(c.bdepth * 16)].join('-') + sculptCode(c.sculpt);
  }
  // Brush strokes, each '-u', its size and kind (1 letter each) and its dabs (5 letters each: x, y in base 36, and how
  // much in hundredths of an inch). Dabs closer than a third of the brush are merged, and the code keeps the newest 500.
  const p36 = v => Math.max(0, Math.min(1295, Math.round((v + 0.2) / 1.4 * 1295))).toString(36).padStart(2, '0');
  function sculptCode(sc) {
    const parts = []; let left = 500;
    for (let i = sc.length - 1; i >= 0 && left > 0; i--) {
      const q = sc[i], dabs = [];
      q.p.forEach(v => { const l = dabs[dabs.length - 1]; if (l && Math.hypot(v[0] - l[0], v[1] - l[1]) * 96 < q.r / 3) { if (q.k !== 'm') l[2] += v[2]; } else dabs.push(v.slice()); });
      const out = []; if (q.k === 'm') dabs.forEach(v => out.push(p36(v[0]) + p36(v[1]) + Math.max(1, Math.min(35, Math.round(v[2] * 35))).toString(36)));
      else dabs.forEach(v => { let m = Math.round(v[2] * 100); if (m <= 0) return; while (m > 0) { const t = Math.min(35, m); out.push(p36(v[0]) + p36(v[1]) + t.toString(36)); m -= t; } });
      const use = out.slice(-left); left -= use.length; if (!use.length) continue;
      parts.unshift('-u' + Math.max(1, Math.min(35, Math.round(q.r))).toString(36) + (q.k === 'm' ? 8 : (q.k === 'd' ? 2 : 0) + (q.s < 0 ? 1 : 0) + (q.to != null ? 4 : 0)).toString(36) + (q.to != null ? p36s(Math.round(q.to * 16)) : '') + use.join(''));
    }
    return parts.join('');
  }
  const strokeFrom = t => { const v = parseInt(t[1], 36), k = v % 4, p = []; for (let i = 2; i + 4 <= t.length; i += 4) p.push([parseInt(t.slice(i, i + 2), 36) / 1295 * 1.4 - 0.2, parseInt(t.slice(i + 2, i + 4), 36) / 1295 * 1.4 - 0.2]); return { p, r: parseInt(t[0], 36), k: k >= 2 ? 'd' : 'h', s: k % 2 ? -1 : 1, a: Math.max(1, Math.floor(v / 4)) }; };
  const p36s = n => Math.max(0, Math.min(1295, n)).toString(36).padStart(2, '0');
  // '-u' r kind [to, 2 chars in 1/16", when kind has 4 added] then 5-char dabs.
  const strokeFromU = t => { let k = parseInt(t[1], 36), i0 = 2, to; const push = k >= 8; if (push) k = 0; else if (k >= 4) { k -= 4; to = parseInt(t.slice(2, 4), 36) / 16; i0 = 4; } const p = []; for (let i = i0; i + 5 <= t.length; i += 5) p.push([parseInt(t.slice(i, i + 2), 36) / 1295 * 1.4 - 0.2, parseInt(t.slice(i + 2, i + 4), 36) / 1295 * 1.4 - 0.2, parseInt(t[i + 4], 36) / (push ? 35 : 100)]); const q = { p, r: parseInt(t[0], 36), k: push ? 'm' : k >= 2 ? 'd' : 'h', s: k % 2 ? -1 : 1 }; if (to != null && q.k === 'h') q.to = to; return q; };
  function fromShort(text) {
    const m = String(text).match(/c1-([a-z]+)((?:-\d+){11,13})(?:-s([0-9a-z]+)|((?:-t[0-9a-z]+)+)|((?:-u[0-9a-z]+)+))?/); if (!m) return null;
    const n = m[2].slice(1).split('-').map(Number);
    const carve = normalizeCarve({ bdepth: n[12] !== undefined ? n[12] / 16 : DEFAULT.bdepth, warp: n[11] !== undefined ? n[11] / 100 : DEFAULT.warp, sculpt: m[3] ? sculptFrom(m[3]) : m[4] ? m[4].split('-t').filter(Boolean).map(strokeFrom) : m[5] ? m[5].split('-u').filter(Boolean).map(strokeFromU) : [], design: m[1], wood: (WOODS[n[0]] || WOODS[0]).id, spacing: n[3] / 100, relief: n[4] / 1000, flow: n[5] / 100, angle: n[6] - 180, cx: (n[7] - 500) / 1000, cy: (n[8] - 500) / 1000, seed: n[9], profile: n[10] ? 'bold' : 'round' });
    const o = { v: 1, W: n[1] / 10, H: n[2] / 10, carve }, line = k => { const q = String(text).match(new RegExp('^\\s*' + k + ':\\s*(.+)$', 'mi')); return q ? q[1].trim() : ''; };
    const client = { name: line('Name'), contact: line('Contact'), note: line('Note') };
    if (client.name || client.contact || client.note) o.client = client;
    return o;
  }

  // A design packed into a short code (for the client designer's link and "send to the shop").
  function encodeDesign(o) {
    const s = JSON.stringify(o);
    const b = typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64');
    return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeDesign(code) {
    const sc = fromShort(code); if (sc) return sc;
    try {
      let b = String(code).trim().replace(/^.*[#?&]d=/, '').replace(/-/g, '+').replace(/_/g, '/'); while (b.length % 4) b += '=';
      const s = typeof atob === 'function' ? decodeURIComponent(escape(atob(b))) : Buffer.from(b, 'base64').toString('utf8');
      const o = JSON.parse(s); return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }

  // A plain zip (no compression) of [{ name, data: Uint8Array | ArrayBuffer }], so the panels download as one file.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function zip(files) {
    const enc = s => new TextEncoder().encode(s), parts = [], dir = []; let off = 0;
    files.forEach(f => {
      const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(f.data), nm = enc(f.name);
      let c = 0xffffffff; for (let i = 0; i < data.length; i++) c = CRC[(c ^ data[i]) & 255] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0;
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [14, c, 4], [18, data.length, 4], [22, data.length, 4], [26, nm.length, 2]].forEach(([o, v, n]) => (n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true)));
      const e = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [16, c, 4], [20, data.length, 4], [24, data.length, 4], [28, nm.length, 2], [42, off, 4]].forEach(([o, v, n]) => (n === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true)));
      parts.push(new Uint8Array(h.buffer), nm, data); dir.push(new Uint8Array(e.buffer), nm); off += 30 + nm.length + data.length;
    });
    const size = dir.reduce((t, a) => t + a.length, 0), end = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, off, 4]].forEach(([o, v, n]) => (n === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
    const all = [...parts, ...dir, new Uint8Array(end.buffer)], out = new Uint8Array(all.reduce((t, a) => t + a.length, 0)); let p = 0;
    all.forEach(a => { out.set(a, p); p += a.length; });
    return out;
  }

  const api = { newGrid, RATES, price, MIDDLE, DESIGNS, WOODS, DEFAULT, normalizeCarve, makeCarve, panelsOf, plan, cutCheck, cutCheckGen, stlPanel, shade, shadeGen, encodeDesign, decodeDesign, shortCode, fromShort, zip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Carve = api;
})(typeof window !== 'undefined' ? window : globalThis);
