/* ---------- Mozaik products (fillers, C mold, hoods, mitre fold shelves) ----------
   Ayden's own Mozaik library products, brought in part for part: every part's outline, notches, grooves, holes,
   tool paths and pockets come straight from his .moz files, with Mozaik's own formulas, so a product worked out at
   any size gives the parts Mozaik would. The library data is in js/mozlib.js (MOZ_LIB); a placed product is a
   cabinet with c.moz = the product's key.
   Mozaik works in mm with X across the product from its left, Y from the front to the back and Z up from the floor.
   A part is drawn with its length along x, its width along y and its thickness along z, then turned by its three
   angles (each about the product's own X, Y or Z axis, in order) and moved to its X, Y, Z. */
'use strict';

/* ----- Reading Mozaik files ----- */
// A small XML reader for Mozaik's files: { tag, a: attributes, k: children }.
function mozXml(text) {
  const s = String(text), i0 = s.indexOf('<?xml'), src = i0 >= 0 ? s.slice(i0) : s;
  const ent = v => v.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[e.toLowerCase()] ?? (e[1].toLowerCase() === 'x' ? String.fromCharCode(parseInt(e.slice(2), 16)) : String.fromCharCode(+e.slice(1))));
  const root = { tag: '#root', a: {}, k: [] }, stack = [root], re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*"[^"]*")*)\s*(\/?)>|<\?[^>]*\?>|<!--[\s\S]*?-->/g;
  let m;
  while ((m = re.exec(src))) {
    if (!m[2]) continue;
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const el = { tag: m[2], a: {}, k: [] }, ar = /([\w:.-]+)\s*=\s*"([^"]*)"/g; let q;
    while ((q = ar.exec(m[3]))) el.a[q[1]] = ent(q[2]);
    stack[stack.length - 1].k.push(el);
    if (!m[4]) stack.push(el);
  }
  return root.k[0] || null;
}
const mozKid = (el, tag) => (el && el.k.find(k => k.tag === tag)) || null;
const mozKids = (el, tag) => (el ? el.k.filter(k => k.tag === tag) : []);

// A library's parameters.dat: name, description, value, ..., in blocks of 17 lines.
function mozParseParams(text) {
  const L = String(text).replace(/\r/g, '').split('\n'), out = {};
  let i = 5; const nc = parseInt(L[i], 10); if (!(nc >= 0)) return out; i += 1 + nc * 2;
  const n = parseInt(L[i], 10); i++;
  for (let k = 0; k < n && i + 2 < L.length; k++, i += 17) { const v = parseFloat(L[i + 2]); if (L[i] && isFinite(v)) out[L[i]] = v; }
  return out;
}

// One .moz product into the library format (all mm; formulas kept as written).
// Each number is stored as [value, formula] when it has a formula, else as the plain value.
function mozParseProduct(text, lib) {
  const r = mozXml(text); if (!r || r.tag !== 'Product') return null;
  const A = r.a, num = v => { const x = parseFloat(v); return isFinite(x) ? Math.round(x * 1e5) / 1e5 : 0; };
  const nv = (v, e) => (e && e.trim() ? [num(v), e.trim()] : num(v));
  const pt = r.k.find(k => k.tag === 'ProductType') || { a: {} };
  const shape = sh => {
    if (!sh) return { t: 1, p: [] };
    return { t: +sh.a.Type || 0, p: mozKids(sh, 'ShapePoint').map(p => ({ x: nv(p.a.X, p.a.X_Eq), y: nv(p.a.Y, p.a.Y_Eq), k: +p.a.PtType || 0, d: nv(p.a.Data, p.a.Data_Eq), ...(+p.a.EBand ? { eb: 1 } : {}) })) };
  };
  const nodes = o => mozKids(o, 'OperationToolPathNode').map(n => ({ x: nv(n.a.X, n.a.X_Eq), y: nv(n.a.Y, n.a.Y_Eq), k: +n.a.PtType || 0, d: nv(n.a.Data, n.a.Data_Eq), ...(+n.a.DepthOR > -9000 ? { dz: num(n.a.DepthOR) } : {}) }));
  const op = o => {
    const a = o.a, base = { x: nv(a.X, a.X_Eq), y: nv(a.Y, a.Y_Eq), dp: nv(a.Depth, a.Depth_Eq), hide: nv(a.Hide === 'True' ? 1 : 0, a.Hide_Eq), ...(a.FlipSideOp === 'True' ? { flip: 1 } : {}), ...(a.IsUserOp === 'False' ? { auto: 1 } : {}) };
    if (o.tag === 'OperationGroove') return { t: 'groove', ...base, w: nv(a.Width, a.W_Eq), len: nv(a.Len, a.L_Eq), ang: nv(a.Ang, a.Ang_Eq) };
    if (o.tag === 'OperationHole') return { t: 'hole', ...base, dia: nv(a.Diameter, a.Diameter_Eq) };
    if (o.tag === 'OperationLineBore') return { t: 'linebore', ...base, dia: nv(a.Diameter, a.Diameter_Eq), n: nv(a.Quan, a.Quan_Eq), ang: nv(a.Ang, a.Ang_Eq) };
    if (o.tag === 'OperationToolPath') return { t: 'path', ...base, closed: a.ClosedShape === 'True' ? 1 : 0, tool: +a.ToolID, ...(+a.ToolGroupID > 0 ? { tg: +a.ToolGroupID } : {}), ...(+a.DecorativeProfileID > 0 ? { prof: +a.DecorativeProfileID } : {}), pts: nodes(o) };
    if (o.tag === 'OperationPocket') return { t: 'pocket', ...base, tool: +a.PocketingToolID, pts: nodes(o) };
    return { t: 'other', tag: o.tag, ...base };
  };
  const parts = mozKids(mozKid(r, 'CabProdParts'), 'CabProdPart').map(p => {
    const a = p.a, ops = mozKid(p, 'PartOpsXml');
    return {
      n: (a.Name || '').trim(), t: (a.Type || '').toUpperCase(), lay: +a.Layer || 0, q: nv(a.Quan, a.Q_EQ),
      l: nv(a.L, a.L_EQ), w: nv(a.W, a.W_EQ), x: nv(a.X, a.X_EQ), y: nv(a.Y, a.Y_EQ), z: nv(a.Z, a.Z_EQ),
      a: [nv(a.A1, a.A1_EQ), nv(a.A2, a.A2_EQ), nv(a.A3, a.A3_EQ)], r: [a.R1, a.R2, a.R3].map(v => v || ' ').join('').replace(/ +$/, ''),
      ...(a.Comment ? { note: a.Comment } : {}), sh: shape(mozKid(p, 'PartShapeXml')), ops: ops ? ops.k.map(op) : [],
    };
  });
  const prm = {}; mozKids(mozKid(r, 'CabProdParms'), 'CabProdParm').forEach(p => { prm[p.a.Name] = num(p.a.Value); });
  const top = mozKid(r, 'TopShapeXml');
  return {
    n: A.ProdName, lib: lib || A.SourceLib || '', desc: A.ProductDesc || '', W: num(A.Width), H: num(A.Height), D: num(A.Depth), elev: num(A.Elev),
    sub: +(pt.a.SubType || 0), ss: +(pt.a.SubSubType || 0), prm, parts,
    ...(top ? { top: mozKids(top, 'ShapePoint').map(p => [num(p.a.X), num(p.a.Y)]) } : {}),
  };
}

// 0.64.713 (buildable audit 2026-12-27: Mantel Hor Grain's right fold line had its end saved as 1828.8 and 1676.4 while
// every other point had a formula, so at any other depth the V-groove ran on a slant): the points of a tool path, pocket
// or part shape saved as a plain number (not 0) where another point of that path, at the same place, has a formula.
// Such a point stays where it was at the size the product was saved at. One line each, for the import to list.
function mozPlainPts(d) {
  const out = [], f = v => Array.isArray(v), plain = v => !f(v) && Math.abs(+v) > 0.01;
  (d.parts || []).forEach(p => {
    const look = (pts, what) => {
      if (!pts || pts.length < 2 || !pts.some(s => f(s.x) || f(s.y))) return;
      // A plain number is only a slip when another point of the path on the same line has a formula (it was meant to
      // move with that one); a plain number on its own, or beside a point at PartL / PartW, follows the part's nearer edge
      // when the part is resized (mozBuild), as it should.
      pts.forEach((s, k) => { const ax = ['x', 'y'].filter(a => plain(s[a]) && pts.some(t => f(t[a]) && Math.abs(t[a][0] - s[a]) < 0.01 && !/^\s*(-?[\d.]+|part[lw]|length|width)\s*$/i.test(t[a][1]))); if (ax.length) out.push(`${d.n} · ${p.n || p.t}: ${what} point ${k + 1} has ${ax.map(a => `${a.toUpperCase()} ${s[a]}`).join(', ')} saved as a number (no formula), so it won't follow the size.`); });
    };
    if (p.sh && p.sh.t !== 1) look(p.sh.p, 'outline');
    (p.ops || []).forEach((o, i) => { if (o.pts) look(o.pts, `${o.t === 'pocket' ? 'pocket' : 'tool path'} ${i + 1}`); });
  });
  return out;
}

/* ----- Mozaik formulas ----- */
// "base | If cond Then Name= value | If ...": the base value, then each If that holds replaces it, in order.
// Numbers are mm; TOMM is 25.4. Angles in SQRT/COS/ATAN/ASIN are degrees, like Mozaik's.
const MOZ_FN = {
  sqrt: Math.sqrt, abs: Math.abs, int: Math.trunc, round: v => Math.round(v), min: Math.min, max: Math.max,
  sin: d => Math.sin(d * Math.PI / 180), cos: d => Math.cos(d * Math.PI / 180), tan: d => Math.tan(d * Math.PI / 180),
  asin: v => Math.asin(Math.max(-1, Math.min(1, v))) * 180 / Math.PI, acos: v => Math.acos(Math.max(-1, Math.min(1, v))) * 180 / Math.PI, atan: v => Math.atan(v) * 180 / Math.PI,
};
const mozExprCache = new Map();
function mozCompile(src) {
  let f = mozExprCache.get(src); if (f) return f;
  const s = src; let i = 0;
  const err = m => { throw new Error(m); };
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const kw = w => { ws(); const m = new RegExp('^' + w + '\\b', 'i').exec(s.slice(i)); if (m) { i += m[0].length; return true; } return false; };
  // Each piece returns a function of the name lookup.
  function primary() {
    ws(); const ch = s[i];
    if (ch === '(') { i++; const v = orx(); ws(); if (s[i] !== ')') err('Missing )'); i++; return v; }
    if (ch === '-') { i++; const v = power(); return e => -v(e); }
    if (ch === '+') { i++; return power(); }
    // A name may start with a digit, like Ayden's 1Fin.
    let m = /^\d+[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?/.exec(s.slice(i));
    if (!m || /^\d+e[+-]?\d+$/i.test(m[0])) {
      m = /^\d*\.?\d+(?:e[+-]?\d+)?/i.exec(s.slice(i));
      if (m) { i += m[0].length; const v = parseFloat(m[0]); return () => v; }
    }
    m = m || /^[A-Za-z_][\w]*(?:\.[A-Za-z_]\w*)?/.exec(s.slice(i));
    if (m) {
      i += m[0].length; const name = m[0].toLowerCase(); ws();
      if (s[i] === '(' && MOZ_FN[name]) {
        i++; const args = []; ws();
        if (s[i] !== ')') { args.push(orx()); ws(); while (s[i] === ',') { i++; args.push(orx()); ws(); } }
        if (s[i] !== ')') err('Missing )'); i++;
        const fn = MOZ_FN[name]; return e => fn(...args.map(a => a(e)));
      }
      return e => { const v = e(name); if (v === undefined || !isFinite(v)) err('Unknown name ' + m[0]); return v; };
    }
    err(ch === undefined ? 'Unfinished formula' : `Unexpected "${ch}"`);
  }
  function power() { const a = primary(); ws(); if (s[i] === '^') { i++; const b = power(); return e => Math.pow(a(e), b(e)); } return a; }
  function product() {
    let a = power();
    for (;;) { ws(); const c = s[i]; if (c === '*') { i++; if (s[i] === '*') i++; const l = a, b = power(); a = e => l(e) * b(e); } else if (c === '/') { i++; const l = a, b = power(); a = e => { const d = b(e); return d ? l(e) / d : 0; }; } else return a; }
  }
  // Mozaik works + - * / strictly left to right (h-(1.75*TOMM)/2 is (h - 1.75")/2), only brackets group.
  function chain() {
    let a = power();
    for (;;) {
      ws(); const c = s[i]; if (!'+-*/'.includes(c) || !c) return a;
      i++; ws(); if (s[i] === '*') i++; // a stray * after an operator (d-*(2*tomm), 5**TOMM) is skipped, as Mozaik does
      const l = a, b = power();
      a = c === '+' ? e => l(e) + b(e) : c === '-' ? e => l(e) - b(e) : c === '*' ? e => l(e) * b(e) : e => { const d = b(e); return d ? l(e) / d : 0; };
    }
  }
  function sum() {
    if (mozLtr) return chain();
    let a = product();
    for (;;) { ws(); const c = s[i]; if (c === '+') { i++; const l = a, b = product(); a = e => l(e) + b(e); } else if (c === '-') { i++; const l = a, b = product(); a = e => l(e) - b(e); } else return a; }
  }
  function compare() {
    const a = sum(); ws();
    const m = /^(<=|>=|<>|!=|==|=<|=>|<|>|=)/.exec(s.slice(i)); if (!m) return a;
    i += m[0].length; const b = sum(), op = m[0], E = 1e-4;
    return e => { const x = a(e), y = b(e); return (op === '<' ? x < y - E : op === '>' ? x > y + E : op === '<=' || op === '=<' ? x <= y + E : op === '>=' || op === '=>' ? x >= y - E : op === '<>' || op === '!=' ? Math.abs(x - y) > E : Math.abs(x - y) <= E) ? 1 : 0; };
  }
  function notx() { if (kw('not')) { const a = notx(); return e => (a(e) ? 0 : 1); } return compare(); }
  function andx() { let a = notx(); while (kw('and')) { const l = a, b = notx(); a = e => (l(e) && b(e) ? 1 : 0); } return a; }
  function orx() { let a = andx(); while (kw('or')) { const l = a, b = andx(); a = e => (l(e) || b(e) ? 1 : 0); } return a; }
  f = orx(); ws(); if (i < s.length) err(`Unexpected "${s[i]}"`);
  mozExprCache.set(src, f); return f;
}
// Works out a stored number: [value, formula] or a plain value. fb gives the value when there is no formula
// (or no base before the first If). bad(formula, message) hears about a formula that failed; its saved value is used.
let mozTrace = null, mozWhere = '', mozLtr = true, mozQuiet = false;
function mozVal(v, env, fb, bad) {
  if (mozTrace && Array.isArray(v) && !mozQuiet) { const r = mozVal0(v, env, fb, bad); mozTrace(v, r, mozWhere); return r; }
  return mozVal0(v, env, fb, bad);
}
function mozVal0(v, env, fb, bad) {
  if (!Array.isArray(v)) return fb ? fb(v) : v;
  const [saved, eq] = v, parts = String(eq).split('|');
  if (/^\s*If\b/i.test(parts[0])) parts.unshift('');
  try {
    // A formula that is only Ifs starts from 0 (Mozaik's own: a part whose quantity is " | If 1fin = 1*tomm Then Quan= 1" is 0 otherwise).
    let val = parts[0].trim() ? mozCompile(parts[0].trim())(env) : 0;
    for (let k = 1; k < parts.length; k++) {
      const st = parts[k].trim(); if (!st) continue;
      const m = /^If\s+([\s\S]+?)\s+Then\s+([^=]*?)=\s*([\s\S]*)$/i.exec(st);
      if (!m) throw new Error('Not a Mozaik If: ' + st);
      if (mozCompile(m[1])(env)) val = mozCompile(m[3].trim())(env);
    }
    return isFinite(val) ? val : saved;
  } catch (e) { if (bad) bad(eq, e.message); return saved; }
}

/* ----- Working out a product at a size ----- */
// The thickness a Mozaik part type is cut from in Ayden's Mozaik materials (mm); the program uses its own
// materials when it builds the parts (mozThick in the cabinet code).
const MOZ_TYPE_THICK = { UBACK: 19.05, FBACK: 19.05, METAL: 1.5875, DOORPANEL: 19.05 };
// 0.64.713 (buildable audit 2026-12-27): a formula can read the thickness of a part type the product has no part of
// (Delta's kerf depth is (KerfDepth/100)*ToeSkin.th/TOMM, and Delta has no toe skin). Mozaik used the thickness of that
// type in its own materials (1/4" toe skin), the program fell back to 3/4", and the kerfs came out 46.7 mm deep in a 19 mm
// skin. The thickness Mozaik used is worked out once per product from the values it saved with those formulas: each one
// is a straight line in the thickness, so two builds at the product's own size give it. It is used only when at least 3
// formulas agree on it and it is a different stock from the 3/4" fallback (over 1 mm off): a few tenths of a mm is the
// saved material's rounding, not a different part, and leaves the product as it was.
const mozThSeen = new WeakMap();
function mozSavedTh(def, libPrm) {
  let out = mozThSeen.get(def); if (out) return out;
  out = {}; mozThSeen.set(def, out);
  const has = new Set(def.parts.map(p => p.t)), want = new Set();
  JSON.stringify(def.parts).replace(/\b([A-Za-z_]\w*)\.th\b/g, (m, t) => { const T = t.toUpperCase(); if (!has.has(T) && !(def.th && def.th[T])) want.add(T); return m; });
  if (!want.size) return out;
  const tr = mozTrace, where = mozWhere;
  try {
    want.forEach(X => {
      const re = new RegExp('\\b' + X + '\\.th\\b', 'i'), at = t => {
        const got = []; mozTrace = (v, r) => { if (re.test(v[1])) got.push([v[0], r]); };
        mozBuild(def, { W: def.W, H: def.H, D: def.D }, { libPrm, thick: k => k === X ? t : (def.th && def.th[k]) || 19.05 });
        mozTrace = null; return got;
      };
      const a = at(10), b = at(20), n = {};
      if (a.length !== b.length) return;
      a.forEach(([saved, ra], i) => { const s = (b[i][1] - ra) / 10; if (Math.abs(s) < 1e-6) return; const t = Math.round((10 + (saved - ra) / s) * 1000) / 1000; n[t] = (n[t] || 0) + 1; });
      const [t, k] = Object.entries(n).sort((x, y) => y[1] - x[1])[0] || [];
      const all = Object.values(n).reduce((s, v) => s + v, 0);
      if (k >= 3 && k >= all * 0.8 && +t > 0.5 && +t < 40 && Math.abs(+t - 19.05) > 1) out[X] = +t;
    });
  } finally { mozTrace = tr; mozWhere = where; }
  return out;
}
const mozGroup = t => /^(UBACK|FBACK)$/.test(t) ? 'back' : /^(DOOR|DOORFRAME|DOORPANEL|FRAME|PANELIZEDEND|FINSKIN|FINEXTERIOR|FININTERIOR|FEND|MOLDING|TOESKIN|FRAMELESSRAIL|DRAWERFRAME|DRAWERPANEL)$/.test(t) ? 'show' : t === 'METAL' ? 'metal' : 'box';

/* mozBuild(def, { W, H, D }, opts) → { parts: [...], warn: [...] }, all mm.
   opts.thick(type) gives a part type's thickness (mm); opts.prm adds or changes parameters; opts.libPrm is the
   library's parameters.dat. Each part: { name, type, group, qty, L, W, T, pos: {x,y,z}, ang: [a1,a2,a3], axes,
   outline: [{x,y}] (y up from the part's bottom edge), ops: [...] (x along the length, y up, mm) }. */
function mozBuild(def, size, opts = {}) {
  const warn = [], W = size.W, H = size.H, D = size.D;
  const thick = opts.thick || (t => MOZ_TYPE_THICK[t] || 19.05);
  const P = {}; Object.entries(opts.libPrm || {}).forEach(([k, v]) => { P[k.toLowerCase()] = v; });
  Object.entries(def.prm || {}).forEach(([k, v]) => { P[k.toLowerCase()] = v; });
  Object.entries(opts.prm || {}).forEach(([k, v]) => { if (isFinite(v)) P[k.toLowerCase()] = +v; });
  const types = new Set(def.parts.map(p => p.t));
  const base = { w: W, h: H, d: D, tomm: 25.4, mm: 1, width: W, height: H, depth: D, lethick: thick('FEND'), rethick: thick('FEND') };
  const thByName = n => { const m = /^(\w+)\.th$/.exec(n); return m ? thick(m[1].toUpperCase()) : undefined; };
  const envFor = own => n => own[n] !== undefined ? own[n] : base[n] !== undefined ? base[n] : P[n] !== undefined ? P[n] : thByName(n);
  // Without a formula, a size that was close to the product's width, height or depth follows it; a place past the
  // middle keeps its distance from the far side (like Mozaik's standard parts and the part editor's anchors).
  const follow = (v0, olds, news) => {
    let best = -1, bd = Infinity;
    olds.forEach((o, k) => { const dd = Math.abs(v0 - o); if (o > 0 && dd <= Math.max(1, o * 0.2) && dd < bd) { bd = dd; best = k; } });
    return best < 0 ? v0 : v0 + news[best] - olds[best];
  };
  const anchor = (v0, old, now) => (old > 0 && v0 > old / 2 + 1e-6 ? v0 + now - old : v0);
  const out = [];
  // A shape point saved without a formula that lies off its own part is a slip in the library (one of the compound
  // curve hood's angled ribs has one). When a part of the same name has a formula for that point, that one is used.
  const offPart = (v, n) => !Array.isArray(v) && (v < -1 || v > n + 1);
  const fixPt = (p, s, j, l0, w0) => {
    if (!offPart(s.x, l0) && !offPart(s.y, w0)) return s;
    const o = def.parts.filter(q => q !== p && q.n === p.n && q.sh && q.sh.p.length === p.sh.p.length).map(q => q.sh.p[j]).find(t => Array.isArray(t.x) && Array.isArray(t.y));
    return o ? { ...s, x: o.x, y: o.y } : s;
  };
  def.parts.forEach(p => {
    const name = p.n || p.t, bad = (eq, m) => warn.push(`${def.n} · ${name}: "${eq}" did not work (${m}); its saved value is used.`);
    const T = (opts.thickPart && opts.thickPart(p)) || thick(p.t), own = { partth: T, partt: T }; mozWhere = name;
    let env = envFor(own);
    const qty = Math.round(mozVal(p.q, env, null, bad));
    const l0 = Array.isArray(p.l) ? p.l[0] : p.l, w0 = Array.isArray(p.w) ? p.w[0] : p.w;
    // Length and width can name each other (PartW in a length), so each is worked out with the other's saved value first.
    const fol = v => follow(v, [def.W, def.H, def.D], [W, H, D]);
    own.partw = own.width = w0; own.partl = own.length = l0;
    let L = mozVal(p.l, env, fol, null); own.length = own.partl = L;
    const Wd = mozVal(p.w, env, fol, bad); own.width = own.partw = Wd;
    L = mozVal(p.l, env, fol, bad); own.length = own.partl = L;
    own.partlength = L; own.partwidth = Wd; own.partthickness = T;
    env = envFor(own);
    const pos = {
      x: mozVal(p.x, env, v => anchor(v, def.W, W), bad), y: mozVal(p.y, env, v => anchor(v, def.D, D), bad), z: mozVal(p.z, env, v => anchor(v, def.H, H), bad),
    };
    const ang = p.a.map(a => mozVal(a, env, null, bad));
    const X = v => mozVal(v, env, v0 => anchor(v0, l0, L), bad), Y = v => mozVal(v, env, v0 => anchor(v0, w0, Wd), bad);
    const pts = p.sh.t === 1 || p.sh.p.length < 3 ? [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: Wd }, { x: 0, y: Wd }]
      : p.sh.p.map((s0, j) => { const s = fixPt(p, s0, j, l0, w0); return { x: X(s.x), y: Y(s.y), k: s.k, d: mozVal(s.d, env, null, bad) }; });
    let outline = mozOutline(pts, true);
    // 0.64.713 (buildable audit 2026-12-27): an arc whose end lies past the edge that comes after it (Compound Curve
    // Step's Angled Rib: the bulged front edge ends 82 mm past the top cleat's notch, 10 mm under the rib's bottom edge)
    // crosses that edge, and the CNC path crossed itself. Where an arc crosses another edge of the outline, the arc stops
    // where it meets that edge: the small loop past the crossing is cut off. Crossings between straight edges are left
    // as they are (they are the library's to fix; the build check names them).
    if (pts.some(s => s.k === 2)) outline = mozArcLoops(outline, mozOutline(pts.map(s => s.k === 2 ? { ...s, k: 0 } : s), true));
    const ops = [];
    p.ops.forEach((o, oi) => {
      mozWhere = name + ' op' + oi + ' ' + o.t;
      if (mozVal(o.hide, env, null, bad)) return;
      // A back side (flip) operation's formulas are written looking at the back, so a worked out y is turned
      // over (PartW - y) and a worked out angle reversed; saved numbers are already as the part is machined.
      const fy = o.flip ? v => { if (!Array.isArray(v)) return Y(v); mozQuiet = true; const r = Wd - Y(v); mozQuiet = false; if (mozTrace) mozTrace(v, r, mozWhere); return r; } : Y;
      const fa = v => { if (!o.flip || !Array.isArray(v)) return mozVal(v, env, null, bad); mozQuiet = true; const r = -mozVal(v, env, null, bad); mozQuiet = false; return r; };
      // The same slip happens on operations: an X saved as a plain number (one of the Sheppard shelf's bracket slots)
      // takes the formula of an operation of the same kind on this part that was saved at the same place.
      const twin = Array.isArray(o.x) ? null : p.ops.find(t => t !== o && t.t === o.t && Array.isArray(t.x) && Math.abs(t.x[0] - o.x) < 0.01);
      const face = o.flip ? 'bottom' : 'top', depth = mozVal(o.dp, env, null, bad), ox = X(twin ? twin.x : o.x), oy = fy(o.y), id = oi;
      if (o.t === 'groove') {
        const len = mozVal(o.len, env, v0 => anchor(v0, Math.abs(Math.cos((Array.isArray(o.ang) ? o.ang[0] : o.ang) * Math.PI / 180)) > 0.5 ? l0 : w0, Math.abs(Math.cos((Array.isArray(o.ang) ? o.ang[0] : o.ang) * Math.PI / 180)) > 0.5 ? L : Wd), bad);
        const a = fa(o.ang) * Math.PI / 180, wd = mozVal(o.w, env, null, bad);
        if (!(len > 0) || !(wd > 0)) return;
        ops.push({ type: 'groove', x1: ox, y1: oy, x2: ox + Math.cos(a) * len, y2: oy + Math.sin(a) * len, width: wd, depth, face, id });
      } else if (o.t === 'hole') {
        ops.push({ type: 'bore', x: ox, y: oy, dia: mozVal(o.dia, env, null, bad), depth, face, id, ...(o.auto ? { auto: 1 } : {}) });
      } else if (o.t === 'linebore') {
        const n = Math.max(0, Math.round(mozVal(o.n, env, null, bad))), a = fa(o.ang) * Math.PI / 180, dia = mozVal(o.dia, env, null, bad);
        for (let k = 0; k < n; k++) ops.push({ type: 'bore', x: ox + Math.cos(a) * 32 * k, y: oy + Math.sin(a) * 32 * k, dia, depth, face, id, line: 1 });
      } else if (o.t === 'path' || o.t === 'pocket') {
        // The nodes are where they are on the part (the operation's own X, Y is its first node), not offsets from it.
        const np = o.pts.map(s => ({ x: X(s.x), y: fy(s.y), k: s.k, d: mozVal(s.d, env, null, bad) }));
        if (np.length < 2) return;
        const closed = o.t === 'pocket' || !!o.closed;
        ops.push({ type: 'path', pts: mozOutline(np, closed), closed, pocket: o.t === 'pocket', depth, tool: o.tool, face, id, ...(o.tg ? { tg: o.tg } : {}), ...(o.prof ? { prof: o.prof } : {}) });
      } else warn.push(`${def.n} · ${name}: a Mozaik ${o.tag} operation isn't brought in yet.`);
    });
    out.push({ name, type: p.t, group: mozGroup(p.t), layer: p.lay, qty, L, W: Wd, T, pos, ang, axes: p.r, outline, ops, note: p.note || '' , ...(p.drop ? { drop: String(p.drop) } : {}) });
  });
  return { parts: out, warn };
}

// Points with Mozaik's point types into plain points: 1 rounds the corner at the point with radius Data, 2 bends
// the line to the next point into an arc that rises Data off the straight line (+ to the right of travel).
function mozOutline(pts, closed) {
  const n = pts.length, R = v => Math.round(v * 1e4) / 1e4;
  // 0.64.713 (buildable audit 2026-12-27): how far each rounded corner reaches back along its two edges. Two rounded
  // corners on one short edge used to reach past each other (New Sloped's Upper Gusset: its two Uend.th corners on a
  // 45 mm edge), so the outline ran 8 mm past the next corner's start and came back, and the CNC path crossed itself.
  // Where the two reaches add up to more than the edge, both are cut back in proportion so they meet on it.
  const reach = pts.map((P, i) => {
    const A = pts[(i - 1 + n) % n], B = pts[(i + 1) % n];
    if (P.k !== 1 || !(P.d > 0) || (!closed && (i === 0 || i === n - 1))) return 0;
    const la = Math.hypot(A.x - P.x, A.y - P.y), lb = Math.hypot(B.x - P.x, B.y - P.y); if (!la || !lb) return 0;
    const phi = Math.acos(Math.max(-1, Math.min(1, ((A.x - P.x) * (B.x - P.x) + (A.y - P.y) * (B.y - P.y)) / la / lb)));
    return phi < 0.01 || phi > Math.PI - 0.01 ? 0 : P.d / Math.tan(phi / 2);
  });
  const cut = reach.map(() => 1);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, P = pts[i], Q = pts[j], l = Math.hypot(Q.x - P.x, Q.y - P.y), s = reach[i] + reach[j];
    if (reach[i] > 0 && reach[j] > 0 && s > l && l > 0) { cut[i] = Math.min(cut[i], l / s); cut[j] = Math.min(cut[j], l / s); }
  }
  const corner = [];
  for (let i = 0; i < n; i++) {
    const P = pts[i], A = pts[(i - 1 + n) % n], B = pts[(i + 1) % n];
    const ends = !closed && (i === 0 || i === n - 1);
    if (P.k !== 1 || !(P.d > 0) || ends) { corner.push([{ x: P.x, y: P.y }]); continue; }
    const la = Math.hypot(A.x - P.x, A.y - P.y), lb = Math.hypot(B.x - P.x, B.y - P.y);
    if (!la || !lb) { corner.push([{ x: P.x, y: P.y }]); continue; }
    const v1 = { x: (A.x - P.x) / la, y: (A.y - P.y) / la }, v2 = { x: (B.x - P.x) / lb, y: (B.y - P.y) / lb };
    const phi = Math.acos(Math.max(-1, Math.min(1, v1.x * v2.x + v1.y * v2.y)));
    if (phi < 0.01 || phi > Math.PI - 0.01) { corner.push([{ x: P.x, y: P.y }]); continue; }
    let dd = P.d / Math.tan(phi / 2) * cut[i]; dd = Math.min(dd, la, lb); const r = dd * Math.tan(phi / 2);
    const t1 = { x: P.x + v1.x * dd, y: P.y + v1.y * dd }, t2 = { x: P.x + v2.x * dd, y: P.y + v2.y * dd };
    const bx = v1.x + v2.x, by = v1.y + v2.y, bl = Math.hypot(bx, by) || 1, h = r / Math.sin(phi / 2);
    const C = { x: P.x + bx / bl * h, y: P.y + by / bl * h };
    const a0 = Math.atan2(t1.y - C.y, t1.x - C.x); let da = Math.atan2(t2.y - C.y, t2.x - C.x) - a0;
    while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    const steps = Math.max(4, Math.ceil(Math.abs(da) / 0.12)), arc = [];
    for (let k = 0; k <= steps; k++) { const t = a0 + da * k / steps; arc.push({ x: C.x + r * Math.cos(t), y: C.y + r * Math.sin(t) }); }
    corner.push(arc);
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(...corner[i]);
    const P = pts[i], Q = pts[(i + 1) % n];
    if (P.k === 2 && P.d && (closed || i < n - 1)) out.push(...mozArc(corner[i][corner[i].length - 1], corner[(i + 1) % n][0], P.d));
  }
  return out.map(p => ({ x: R(p.x), y: R(p.y) }));
}
// Arc from a to b rising s off the chord, + to the right of travel.
function mozArc(a, b, s) {
  const c = Math.hypot(b.x - a.x, b.y - a.y); if (!s || c < 1e-6) return [];
  const nx = (b.y - a.y) / c, ny = -(b.x - a.x) / c, as = Math.abs(s), sg = Math.sign(s);
  const R = (c * c / 4 + as * as) / (2 * as), m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const C = { x: m.x - nx * sg * (R - as), y: m.y - ny * sg * (R - as) }, apex = { x: m.x + nx * s, y: m.y + ny * s };
  const a0 = Math.atan2(a.y - C.y, a.x - C.x), a1 = Math.atan2(b.y - C.y, b.x - C.x), am = Math.atan2(apex.y - C.y, apex.x - C.x);
  const wrap = v => { while (v <= -Math.PI) v += 2 * Math.PI; while (v > Math.PI) v -= 2 * Math.PI; return v; };
  let d = wrap(a1 - a0); const dm = wrap(am - a0);
  if (!(Math.sign(dm) === Math.sign(d) && Math.abs(dm) < Math.abs(d))) d -= 2 * Math.PI * Math.sign(d || 1);
  const n = Math.max(8, Math.ceil(Math.abs(d) / 0.08)), out = [];
  for (let k = 1; k < n; k++) { const t = a0 + d * k / n; out.push({ x: C.x + R * Math.cos(t), y: C.y + R * Math.sin(t) }); }
  return out;
}
// The 3×3 turn of a part: each angle about the product's own axis, in order (Mozaik's A1/R1, A2/R2, A3/R3).
function mozRot(ang, axes) {
  let M = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 0; k < 3; k++) {
    const ax = (axes || '')[k], a = (ang[k] || 0) * Math.PI / 180; if (!ax || ax === ' ' || !a) continue;
    const c = Math.cos(a), s = Math.sin(a);
    const Rm = ax === 'X' ? [[1, 0, 0], [0, c, -s], [0, s, c]] : ax === 'Y' ? [[c, 0, s], [0, 1, 0], [-s, 0, c]] : [[c, -s, 0], [s, c, 0], [0, 0, 1]];
    M = Rm.map(row => [0, 1, 2].map(j => row[0] * M[0][j] + row[1] * M[1][j] + row[2] * M[2][j]));
  }
  return M;
}

/* ----- In Cabinet Designer ----- */
// 0.63.25: products from a Mozaik job with nothing like them in the library (a closet's "WM Double Hang", "Top Cap")
// come in part for part from the job's own copy of the product, kept in the job (S.mozJob).
const mozDef = key => (key && ((typeof MOZ_LIB !== 'undefined' && MOZ_LIB.items.find(d => d.key === key)) || (S.mozJob || []).find(d => d.key === key))) || null;
const isMoz = c => !!(c && c.moz && mozDef(c.moz));
// 0.60.8: Ayden's Mozaik Corner Filler closes an empty inside corner (Ayden 2026-11-20: bids leave the corner empty, "it
// needs a corner filler to fill the gap"). Mozaik saved it for one size only (27" x 27" with 3" fillers in its notch, the
// fin ends 24" deep), so resized it grew its fillers to the width. Here it is worked out for the cabinet's own size and
// notch: c.cfN = [along its width, along its depth] in inches, how far the notch's fillers reach out to the cabinets on
// each wall (default 3" each, which gives Mozaik's own parts at 27" x 27").
const MOZ_CF = 'moz-frost-corner-filler';
const isCornerFiller = c => !!(c && c.moz === MOZ_CF);
const cfNotch = c => { const n = Array.isArray(c.cfN) ? c.cfN : [3, 3]; return [Math.max(0, Math.min(c.w - 1, +n[0] || 0)), Math.max(0, Math.min(c.d - 1, +n[1] || 0))]; };
function mozDefFor(c) {
  const d = mozDef(c.moz); if (!d || !isCornerFiller(c) || d.parts.length !== 4) return d;
  const W = c.w * 25.4, D = c.d * 25.4, [nx, ny] = cfNotch(c).map(v => v * 25.4), th = 18.9992, cp = JSON.parse(JSON.stringify(d));
  const P = cp.parts, ht = [774.7, 'H-ToeH'];
  cp.W = W; cp.D = D;
  cp.top = [[nx, ny], [nx, 0], [W, 0], [W, D], [0, D], [0, ny]];
  Object.assign(P[0], { x: nx + th, y: 0, w: [76.2, String(+ny.toFixed(4))], l: ht });
  Object.assign(P[1], { x: nx, y: ny + th, w: [76.2, String(+nx.toFixed(4))], l: ht });
  Object.assign(P[2], { x: 0, y: D - 6.35, w: [P[2].w[0], `${+(D - ny).toFixed(4)}-PanelizedEnd.th+TongueDado`] });
  Object.assign(P[3], { x: nx, y: 0, w: [603.25, String(+(W - nx - 6.35).toFixed(4))], l: ht });
  // 0.64.243 (Ayden 2026-12-04, Covered Bridge pantry shelving: "look at how bad"): a corner filler up off the floor (on a
  // counter, between uppers) has no toe, so its faces and back run its full height instead of stopping 4" short of the bottom.
  if ((+c.elev || 0) > 0) {
    const H = c.h * 25.4, full = [+H.toFixed(4), String(+H.toFixed(4))];
    [P[0], P[1], P[3]].forEach(q => {
      Object.assign(q, { l: full, z: 0 });
      if (q.sh && q.sh.p) q.sh.p.forEach(pt => { if (Math.abs(+pt.x - 774.7) < 0.01) pt.x = +H.toFixed(4); });
    });
    const fe = P.find(q => q.t === 'FEND');
    if (fe && fe.sh && fe.sh.p) fe.sh.p.forEach(pt => ['x', 'y'].forEach(k => {
      if (Array.isArray(pt[k]) && /toe[hr]/i.test(pt[k][1])) pt[k] = /toeh/i.test(pt[k][1]) ? [12.7, 'fscribe'] : [fe.w[0], 'PartW'];
    }));
  }
  return cp;
}
// Part kinds for the cut list, from Mozaik's part types.
const MOZ_KIND = { FEND: 'side', UEND: 'side', TOP: 'topbot', BOTTOM: 'topbot', STRETCHER: 'stretcher', NAILER: 'stretcher', CLEAT: 'stretcher', FRAMELESSRAIL: 'stretcher',
  UBACK: 'back', FBACK: 'back', PARTITION: 'divider', FIXEDSHELF: 'shelf', DOOR: 'door', DOORPANEL: 'door', DOORFRAME: 'frame', FRAME: 'frame', DRAWERSIDE: 'drawerBox', TOESKIN: 'toekick' };
const mozKind = t => MOZ_KIND[t] || 'filler';
// Each part is cut from the cabinet's material for its kind: show panels from the front material (like fillers),
// box parts from the carcass, backs from the back material. When Mozaik cut a part from a different thickness
// (1/4" back, 1" strapping), the sheet material closest to that thickness is used instead.
// 0.64.705 (Ayden 2026-12-25, Argyle master closet: "drawers are all rustic oak and the fronts should be rustic oak, all the
// closet parts should be rustic oak since you can see all of it and they count as finished"): a product from a Mozaik closet
// library counts as finished, like c.finished: its box parts (shelves, nailers, toes, its drawer boxes) take the finish
// material at Mozaik's own thickness (its saved sizes are cut for that). Mozaik's drawer face parts (DRAWERFRAME stiles and
// rails, DRAWERPANEL) are show parts in every product (mozGroup): they were cut from the carcass.
const mozCloset = c => { const d = c && mozDef(c.moz); return !!(d && /closet/i.test(d.lib || '')); };
function mozMatFor(c, q) {
  const mt = cabMatTOf(c), cm = mat(mt.carcass) || S.materials[0], fin = c.finished || mozCloset(c);
  const g = mozGroup(q.t), m = g === 'back' ? mat(mt.back) || cm : g === 'show' || (fin && g === 'box') ? mat(finishMat(c)) || cm : cm;
  const want = (q.mt || 19.05) / 25.4;
  if (!m || Math.abs(m.thick - want) <= 0.06) return m;
  const near = S.materials.filter(x => x.kind === 'sheet' && Math.abs(x.thick - want) <= 0.06).sort((a, b) => Math.abs(a.thick - want) - Math.abs(b.thick - want));
  return near.find(x => x.color === m.color) || near[0] || m;
}
const mozCache = new Map();
// The product worked out at this cabinet's size, in mm, with each part's material. Cached by everything it reads.
// 0.64.140 (Ayden 2026-12-01: "the inside supports go through the front, i want that gone"; the build check found them):
// Mozaik draws some hood supports longer than they can be. CNC Front Angle's Hood Rib and Delta 2-Piece's Partitions run
// out through the finished front band (their tips show on its face). A hidden part (not a finished one) that comes out on
// the outside face of a finished panel on the outside of the hood is cut back to that panel's inside face, where the
// panel covers it. A part that stops inside the panel (a dado or a rabbet) is left alone. The cut list, the CNC file, 3D and the elevation all get it.
function mozTrimHidden(r, W, D, H) {
  const rot = q => mozRot(q.ang, q.axes), axT = R => [0, 1, 2].reduce((b, i) => Math.abs(R[i][2]) > Math.abs(R[b][2]) ? i : b, 0);
  const box = q => { const R = rot(q), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; q.outline.forEach(p => [0, q.T].forEach(z => { for (let i = 0; i < 3; i++) { const v = R[i][0] * p.x + R[i][1] * p.y + R[i][2] * z + [q.pos.x, q.pos.y, q.pos.z][i]; lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); } })); return { lo, hi }; };
  const mid = [W / 2, D / 2, H / 2];
  const live = r.parts.filter(q => q.qty > 0 && q.outline && q.outline.length >= 3 && q.group !== 'metal');
  // Finished panels on the outside of the hood (not a skin saved flat: mozKerf bends those over the ribs).
  const shows = live.filter(q => mozGroup(q.type) === 'show' && !mozSkin(r, q, W)).map(q => ({ q, R: rot(q), b: box(q) }))
    .filter(({ R, b }) => { const k = axT(R), S = [W, D, H][k]; return b.lo[k] < 1 || b.hi[k] > S - 1; });
  live.filter(q => mozGroup(q.type) !== 'show').forEach(a => {
    const Ra = rot(a), ka = axT(Ra), P0 = [a.pos.x, a.pos.y, a.pos.z];
    const toL = w => [0, 1, 2].map(j => Ra[0][j] * (w[0] - P0[0]) + Ra[1][j] * (w[1] - P0[1]) + Ra[2][j] * (w[2] - P0[2]));
    shows.forEach(({ q: b, R: Rb, b: bb }) => {
      if (b === a) return;
      const k = axT(Rb); if (k === ka) return;
      const T = bb.hi[k] - bb.lo[k]; if (T < 3) return;
      // The panel's box in the support's own flat (x, y) and through its thickness (z).
      const C = []; for (let m = 0; m < 8; m++) C.push(toL([m & 1 ? bb.hi[0] : bb.lo[0], m & 2 ? bb.hi[1] : bb.lo[1], m & 4 ? bb.hi[2] : bb.lo[2]]));
      const rl = [0, 1, 2].map(j => Math.min(...C.map(c => c[j]))), rh = [0, 1, 2].map(j => Math.max(...C.map(c => c[j])));
      if (rh[2] < 0.5 || rl[2] > a.T - 0.5) return;
      const j = [0, 1].reduce((m, i) => Math.abs(Ra[k][i]) > Math.abs(Ra[k][m]) ? i : m, 0), o = 1 - j;
      const cL = toL(mid), inner = cL[j] > (rl[j] + rh[j]) / 2 ? rh[j] : rl[j], outer = inner === rh[j] ? rl[j] : rh[j], sgn = inner > outer ? 1 : -1;
      const P = a.outline, deep = Math.max(0, ...P.filter(p => p[o === 0 ? 'x' : 'y'] > rl[o] + 0.5 && p[o === 0 ? 'x' : 'y'] < rh[o] - 0.5).map(p => (inner - p[j === 0 ? 'x' : 'y']) * sgn));
      if (deep < T - 0.5) return; // it has to come out on the panel's outside face to show
      const J = j === 0 ? 'x' : 'y', O = o === 0 ? 'x' : 'y', inR = p => p[O] > rl[o] - 0.01 && p[O] < rh[o] + 0.01 && (inner - p[J]) * sgn > 0.01;
      // Add the points where the outline crosses the panel's inside face and its two ends, then push what is inside back.
      const out = [];
      P.forEach((p, i) => { const n = P[(i + 1) % P.length]; out.push({ ...p }); const ts = [];
        [[J, inner], [O, rl[o]], [O, rh[o]]].forEach(([K, v]) => { const d = n[K] - p[K]; if (Math.abs(d) < 1e-9) return; const t = (v - p[K]) / d; if (t > 1e-6 && t < 1 - 1e-6) ts.push(t); });
        ts.sort((x, y) => x - y).forEach(t => out.push({ x: p.x + (n.x - p.x) * t, y: p.y + (n.y - p.y) * t })); });
      out.forEach(p => { if (inR(p)) p[J] = inner; });
      if (!a.outline0) a.outline0 = a.outline; // the skin still bends over the rib's full front edge (mozRibPolys)
      a.outline = out.filter((p, i) => { const n = out[(i + 1) % out.length]; return Math.hypot(n.x - p.x, n.y - p.y) > 0.01; });
      a.trimmed = (a.trimmed || []).concat(b.name);
    });
  });
}
// Where a closed outline crosses itself: the first pair of edges [i, j] that cross, with the crossing point, or null.
function mozCrossAt(P) {
  const n = P.length; if (!P || n < 5) return null;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = P[i], b = P[(i + 1) % n], p = P[j], q = P[(j + 1) % n], d = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x); if (Math.abs(d) < 1e-9) continue;
    const t = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / d, u = ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / d;
    if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) return { i, j, x: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t } };
  }
  return null;
}
// The outline with each loop an arc makes past the edge it runs into cut off at the crossing. flat: the same outline
// with straight edges in place of its arcs; a point not in it is one of an arc's.
function mozArcLoops(P, flat) {
  const key = p => Math.round(p.x * 100) + ',' + Math.round(p.y * 100), plain = new Set(flat.map(key)), arc = p => !plain.has(key(p));
  const area = Q => Math.abs(Q.reduce((s, p, k) => { const n = Q[(k + 1) % Q.length]; return s + p.x * n.y - n.x * p.y; }, 0)) / 2;
  for (let guard = 0; guard < 10; guard++) {
    const X = mozCrossAt(P); if (!X) break;
    const n = P.length; if (![P[X.i], P[(X.i + 1) % n], P[X.j], P[(X.j + 1) % n]].some(arc)) break;
    const A = [X.x, ...P.slice(X.i + 1, X.j + 1)], B = [...P.slice(0, X.i + 1), X.x, ...P.slice(X.j + 1)];
    const [big, small] = area(A) >= area(B) ? [A, B] : [B, A];
    // Only a small loop (an arc's end running past the next edge). A big one is a rib whose arc no longer fits at this
    // size at all: cutting it off would leave the rib short of the parts it holds, so it is left for the build check.
    if (area(small) > area(big) * 0.02) break;
    P = big;
  }
  return P;
}
// The outline untangled where it folds over itself. First try leaving out one corner of the two crossing edges (Delta's
// rib: its inside corner, so the inside line runs straight down to the rib's foot and the front edge the skin bends over
// keeps its whole length); the one that leaves the most rib wins. Else the folded loop is cut off at the crossing.
function mozUncross(P) {
  const area = Q => Math.abs(Q.reduce((s, p, k) => { const n = Q[(k + 1) % Q.length]; return s + p.x * n.y - n.x * p.y; }, 0)) / 2;
  for (let guard = 0; guard < 20; guard++) {
    const X = mozCrossAt(P); if (!X) break;
    const n = P.length, ks = [...new Set([X.j + 1, X.j, X.i + 1, X.i].map(k => k % n))];
    const fix = ks.map(k => P.filter((_, m) => m !== k)).filter(Q => !mozCrossAt(Q)).sort((A, B) => area(B) - area(A))[0];
    if (fix) { P = fix; continue; }
    const A = [X.x, ...P.slice(X.i + 1, X.j + 1)], B = [...P.slice(0, X.i + 1), X.x, ...P.slice(X.j + 1)];
    P = area(A) >= area(B) ? A : B;
  }
  return P;
}
function mozRun(c) {
  // 0.64.564: a to-the-floor base filler beside toe-skinned cabinets is built as the toe-height one (fillerToeH, layout.js).
  const ftk = typeof fillerToeH === 'function' ? fillerToeH(c) : 0, bth = ftk > 0 && mozDef(c.moz.replace('-btf-', '-bth-'));
  if (bth) c = { ...c, moz: bth.key, mozPrm: { ...(c.mozPrm || {}), ToeH: ftk } };
  const def = mozDefFor(c); if (!def) return null;
  const mats = def.parts.map(q => mozMatFor(c, q)), key = [c.moz, c.w, c.h, c.d, JSON.stringify(c.mozPrm || {}), isCornerFiller(c) ? cfNotch(c).join('x') : '', c.mozFinR ? 'R' : '', typeof fillerBetween === 'function' && fillerBetween(c) ? 'btw' : '', mats.map(m => m && m.id + ':' + m.thick).join(','), typeof hoodLayerKey === 'function' ? hoodLayerKey(c) : ''].join('|');
  let r = mozCache.get(key); if (r) return r;
  const thByType = {}; def.parts.forEach((q, i) => { if (mats[i] && !(q.t in thByType)) thByType[q.t] = mats[i].thick * 25.4; });
  const prm = {}; Object.entries(c.mozPrm || {}).forEach(([k, v]) => { prm[k] = +v * 25.4; });
  const bk = mozBracket(c); if (bk && bk.auto) prm[bk.k] = bk.now * 25.4;
  // The rod slots go where that bracket's rods are, unless the cabinet sets them itself.
  const rods = bk && SHEPPARD_RODS[bk.now];
  if (rods) [['edgebracket', rods[0]], ['bracketspace', rods[1]]].forEach(([n, v]) => { const k = mozPrmKey(def, n); if (k && !(k in prm)) prm[k] = v * 25.4; });
  const libPrm = MOZ_LIB.libs[def.lib] || {}, savedTh = mozSavedTh(def, libPrm);
  r = mozBuild(def, { W: c.w * 25.4, H: c.h * 25.4, D: c.d * 25.4 }, {
    libPrm, prm,
    thick: t => thByType[t] || (def.th && def.th[t]) || savedTh[t] || 19.05,
    thickPart: q => { const m = mats[def.parts.indexOf(q)]; return m ? m.thick * 25.4 : q.mt; },
  });
  r.mats = mats; r.def = def;
  // 0.64.196: a filler between two cabinets has a face its own width, starting at its left end (not Mozaik's 3" scribe face
  // reaching over the cabinet beside it). Slots in the face keep their place on the box; any off the narrower face go.
  if (def.group === 'filler' && typeof fillerBetween === 'function' && fillerBetween(c)) {
    const W = c.w * 25.4;
    r.parts.forEach(q => {
      if (!(q.qty > 0) || q.axes !== 'YZ' || !q.pos || q.W <= W + 0.5) return;
      const dx = 0 - q.pos.x; q.pos = { ...q.pos, x: 0 }; q.W = W;
      q.outline = [{ x: 0, y: 0 }, { x: q.L, y: 0 }, { x: q.L, y: W }, { x: 0, y: W }];
      q.ops = (q.ops || []).map(o => o.type === 'groove' ? { ...o, y1: o.y1 - dx, y2: o.y2 - dx } : o.type === 'bore' ? { ...o, y: o.y - dx } : o)
        .filter(o => o.type === 'groove' ? Math.min(o.y1, o.y2) >= 0 && Math.max(o.y1, o.y2) <= W : o.type === 'bore' ? o.y >= 0 && o.y <= W : true);
    });
  }
  // 0.64.133 (Ayden 2026-12-01: "the inside supports go through the front, i want that gone"): some of Mozaik's hood
  // formulas only hold near the hood's own settings. Delta's ribs keep their inside corner where it was when the Bottom
  // band is made shorter than 9", so each rib folds over itself and its tip pokes out through the skin. A hood part that
  // crosses itself at these settings (and not at the style's own) loses the folded-over loop: the rib stays the shape
  // the skin bends over, inside the hood, in 3D, the elevation, the cut list and the CNC file.
  if (def.group === 'hood') mozTrimHidden(r, c.w * 25.4, c.d * 25.4, c.h * 25.4);
  if (def.group === 'hood' && c.mozPrm && Object.keys(c.mozPrm).length) {
    const r0 = mozRun({ ...c, mozPrm: {} }), was = new Set(r0 ? r0.parts.filter(q => q.qty > 0 && mozCrossAt(q.outline)).map(q => q.name) : []);
    r.parts.forEach(q => { if (q.qty > 0 && q.outline && q.outline.length > 4 && !was.has(q.name) && mozCrossAt(q.outline)) { q.outline = mozUncross(q.outline); q.uncrossed = true; } });
  }
  // Mozaik only hides the shelf's rod slots by shelf width, so a shorter bracket would leave slots past its end.
  // A slot is kept only where it lands on the bracket (the long back groove is the bracket's backplate).
  if (bk) r.parts.forEach(q => {
    const bp = q.ops.find(o => o.type === 'groove' && Math.abs(o.y2 - o.y1) < 1 && Math.abs(Math.abs(o.x2 - o.x1) - (bk.now + 1) * 25.4) < 1); if (!bp) return;
    const lo = Math.min(bp.x1, bp.x2), hi = Math.max(bp.x1, bp.x2);
    q.ops = q.ops.filter(o => !(o.type === 'groove' && Math.abs(o.x2 - o.x1) < 1 && Math.abs(o.y2 - o.y1) < q.W - 1 && (o.x1 < lo || o.x1 > hi)));
  });
  // One finished end on the right (0.58.36, Ayden 2026-11-19): Mozaik's one-finished skin folds its end flap on the left,
  // so for the right it is the same part turned end for end (outline and every slot and hole mirrored along its length).
  const en = c.mozFinR && mozEnds(c);
  if (en && en.now === 'R') r.parts.forEach(q => { if (q.qty > 0 && q.group !== 'metal') mozMirrorL(q); });
  // 0.64.548: a laminate mitre fold shelf (or mantel) is built from flat pieces, as the shop makes it (mozLamBox).
  mozLamBox(r);
  // A hood's front (its door-style pieces in place of its own front, 0.64.263), any product's skirt and its bend to a drawn
  // shape (0.64.284, 0.64.287): hood.js, as parts of this run.
  if (typeof hoodLayer === 'function') hoodLayer(r, c);
  if (mozCache.size > 200) mozCache.clear();
  mozCache.set(key, r); return r;
}
// A Mozaik part turned end for end: x runs back from its far end (mm). Outlines and paths keep their winding.
function mozMirrorL(q) {
  const L = q.L, fx = p => ({ ...p, x: L - p.x });
  q.outline = q.outline.map(fx).reverse();
  q.ops = q.ops.map(o => o.type === 'bore' ? { ...o, x: L - o.x } : o.type === 'groove' ? { ...o, x1: L - o.x1, x2: L - o.x2 } : o.type === 'path' ? { ...o, pts: o.pts.map(fx).reverse() } : o);
}
// A library part turned to an angle that isn't square, with that angle and a place (not 0) saved as plain numbers in
// formulas, so neither follows the product's size.
function mozFixedAngled(p) {
  const lit = v => Array.isArray(v) && /^\s*-?[\d.]+\s*$/.test(v[1]), num = v => Array.isArray(v) ? +v[0] : +v;
  const odd = p.a.some(a => { const x = ((num(a) % 90) + 90) % 90; return x > 0.5 && x < 89.5 && (lit(a) || !Array.isArray(a)); });
  return odd && ['x', 'y', 'z'].some(k => lit(p[k]) && Math.abs(num(p[k])) > 0.5);
}
// Cut list parts: outline and every operation from Mozaik, in inches. The drawing's y runs up; operations measure
// y down from the top edge (L1), as the rest of the program does.
function mozBuildParts(c) {
  const r = mozRun(c), lbl = LBL[c.id] || c.name, parts = [], bom = {}, warn = r ? r.warn.slice(0, 6) : ['This Mozaik product is not in the library any more.'];
  if (!r) return { parts, bom, warn, fronts: [], inD: c.d, inW: c.w, removed: [] };
  const ptT = partTpl(cabSet(c, 'partT')), I = v => r3(v / 25.4), tools = typeof peTools === 'function' ? peTools() : [];
  // 0.64.385 (Ayden 2026-12-14, Argil closet drawers: the pulls had no price): the pull on a Mozaik drawer is drawn as the
  // job's drawer pull (mozPull3d), so the hardware list counts the job's pull for it too. It is priced and drilled like
  // every other pull, not listed as Mozaik's own metal plate at no cost. Other metal (rods, hangers) stays as Mozaik names it.
  const pullIx = new Set(mozDrawers(c).flatMap(d => d.pulls)), jobPull = pullIx.size ? hwPick(cabSet(c, 'pull') || doorTpl(cabSet(c, 'doorT')).drawerPull, 'pull') : null;
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0)) return;
    if (q.group === 'metal' && jobPull && pullIx.has(i)) { bom[jobPull.name] = (bom[jobPull.name] || 0) + q.qty; return; }
    // A hood's door-style front piece: cut like the room's applied panels, or bought (hood.js).
    if (q.front) { const pt = hoodFrontPart(q, r.mats[i], lbl, c, i, bom, warn); if (pt) parts.push(pt); return; }
    // 0.64.395 (Ayden 2026-12-14, Argil (2) Master Closet ClosetRod at $0): Mozaik's closet rod is the job's Closet rods pick,
    // at its length, priced by the foot like every closet rod (closetRod, core.js).
    const rod = q.group === 'metal' && /closet\s*rod/i.test(q.name) ? closetRod(c) : null;
    if (rod) { const k = rodBomName(rod, I(q.L)); bom[k] = (bom[k] || 0) + q.qty; return; }
    if (q.group === 'metal') { const k = `${q.name} (metal, ${fmtLen(I(q.L))} × ${fmtLen(I(q.W))})`; bom[k] = (bom[k] || 0) + q.qty; return; }
    const m = r.mats[i] || S.materials[0], kind = mozKind(q.type), L = I(q.L), W = I(q.W), T = m.thick;
    // A part whose size works out to nothing (a 0 wide trim band) is not cut in Mozaik either. 0.64.713 (buildable audit
    // 2026-12-27): but one that has a size at the product's own library size and is squeezed out at this one (Nelson's
    // and Nielson's lower legs, H-48", at 48" tall or less) is a part the hood needs, so the build says so instead of dropping it unseen.
    if (!(L > 0.001 && W > 0.001)) {
      const dp = !q.lam && r.def.parts[i], sv = v => Array.isArray(v) ? +v[0] : +v;
      if (dp && dp.n === q.name && sv(dp.l) > 0.5 && sv(dp.w) > 0.5) warn.push(`${r.def.n} · ${q.name}: works out to ${fmtLen(L)} × ${fmtLen(W)} at this size, so it is left out (it is ${fmtLen(I(sv(dp.l)))} × ${fmtLen(I(sv(dp.w)))} at the product's own ${fmtLen(I(r.def.W))} × ${fmtLen(I(r.def.H))} × ${fmtLen(I(r.def.D))}). Make the product bigger, or check the hood can be built without it.`);
      return;
    }
    // 0.64.713: a part turned to an odd angle at a fixed spot (as Microwave full angle's front panels were saved: 277° at
    // y 98.425, z 844.55, before hoodrebuild.js gave them formulas) stays where Mozaik drew it for the product's own size,
    // so at another size it can float free of the parts around it. A job's own Mozaik products can still have them.
    const dp0 = !q.lam && r.def.parts[i];
    if (dp0 && dp0.n === q.name && mozFixedAngled(dp0) && ['W', 'H', 'D'].some(k => Math.abs(r.def[k] - [c.w, c.h, c.d][['W', 'H', 'D'].indexOf(k)] * 25.4) > 0.5))
      warn.push(`${r.def.n} · ${q.name}: Mozaik places it at a fixed spot and angle, drawn for the product's own ${fmtLen(I(r.def.W))} × ${fmtLen(I(r.def.H))} × ${fmtLen(I(r.def.D))}. At this size check that it still meets the parts around it.`);
    // 0.64.713: a groove deeper than its part can't be cut as drawn; it is cut half way through (as before), and said.
    const deep = q.ops.filter(o => o.type === 'groove' && I(o.depth) > T + 0.0005);
    if (deep.length) warn.push(`${r.def.n} · ${q.name}: ${deep.length} groove${deep.length > 1 ? 's are' : ' is'} ${fmtLen(I(Math.max(...deep.map(o => o.depth))))} deep in a ${fmtLen(T)} part; cut ${fmtLen(r3(T / 2))} deep (half way) instead. Check the library's depth.`);
    const outline = q.outline.map(p => ({ x: I(p.x), y: I(p.y) }));
    const rect = outline.length === 4 && outline.every(p => (Math.abs(p.x) < 0.01 || Math.abs(p.x - L) < 0.01) && (Math.abs(p.y) < 0.01 || Math.abs(p.y - W) < 0.01));
    // Edge banding from Mozaik's banded edges: first edge along the bottom (L2), then the right end, top, left end.
    const tplBand = partBands(ptT, kind), eb = Object.values(tplBand).find(Boolean) || (S.edgebands[0] || {}).id || '';
    const def = (!q.lam && r.def.parts[i]) || { n: q.name, sh: { t: 1, p: [] } }, band = { L1: '', L2: '', W1: '', W2: '' };
    if (rect && def.sh.t !== 1) def.sh.p.forEach((p, k) => { if (p.eb && k < 4) band[['L2', 'W2', 'L1', 'W1'][k]] = eb; });
    // A laminate fold's flat pieces (mozLamBox) band the edges that show.
    if (q.lamBand) Object.keys(band).forEach(k => { if (q.lamBand[k]) band[k] = eb; });
    const Y = y => r3(W - I(y)), why = 'Mozaik ' + (def.n || q.type), ops = [];
    q.ops.forEach(o => {
      const face = o.face, depth = I(o.depth), through = !(depth > 0 && depth < T - 0.001);
      if (o.type === 'bore') ops.push({ type: 'bore', x: I(o.x), y: Y(o.y), dia: I(o.dia), depth: through ? T : depth, through, face, why: why + ' hole' });
      else if (o.type === 'groove') {
        // Mozaik saves some grooves running past the end of the part (Corner Filler's finished end: 0.145" past the top);
        // its own CNC output stops them at the edge, so they are cut back to the part here (Ayden 2026-11-10: it skimmed the next part).
        const g = clipSegRect(I(o.x1), Y(o.y1), I(o.x2), Y(o.y2), L, W); if (!g) return;
        ops.push({ type: 'groove', x1: r3(g[0]), y1: r3(g[1]), x2: r3(g[2]), y2: r3(g[3]), width: I(o.width), depth: through ? r3(T / 2) : depth, tool: 'flat bit', face, why: why + ' groove' });
      }
      else if (o.type === 'path') {
        // Mozaik tool -1 with no tool group is not machined: door frame profile outlines (drawn around the panel, off the part)
        // and depth-0 edge lines. Cutting them ran the bit up to 25" off the square hood's door parts or along part edges.
        if (+o.tool < 0 && !o.tg) return;
        const tool = mozToolFor(o, tools);
        ops.push({ type: 'path', pts: o.pts.map(p => ({ x: I(p.x), y: Y(p.y) })), closed: o.closed, pocket: o.pocket, side: 'center', depth: through ? T : depth, through, tool, dia: r3(typeof peToolDia === 'function' ? peToolDia(tool) : 0.375), face, why: why + (o.pocket ? ' pocket' : ' tool path') + ` (Mozaik tool ${o.tool})`, passes: typeof pePassCount === 'function' ? pePassCount(tool, through ? T : depth) : 1, mozTool: o.tool,
          ...(o.pocket ? { pocketOpts: { style: 'raster', order: 'out-in', dir: '', stepover: 80 } } : {}) });
      }
    });
    const pt = { cab: lbl, cabId: c.id, name: q.name, kind, mat: m.id, L, W, T, qty: q.qty, grain: !!m.grain, band, edges: edgeSummary(kind, band), ops, moz: i };
    if (q.finBottom) { pt.finIn = true; pt.name += ' (finished)'; }
    if (!rect) pt.outline = outline;
    if (q.note) pt.note = q.note;
    parts.push(pt);
  });
  if (c.addParts && c.addParts.length && typeof addedParts === 'function') addedParts(c, parts, warn, (name, m, L, Wd, o = {}) => { const q = { cab: lbl, cabId: c.id, name, kind: o.kind || '', mat: m.id, L, W: Wd, T: m.thick, qty: o.qty || 1, grain: !!m.grain, band: partBands(ptT, o.kind), edges: '', ops: o.ops || [] }; parts.push(q); return q; }, mat(cabMatTOf(c).carcass) || S.materials[0]);
  const removed = (c.partEdits && typeof applyPartEdits === 'function') ? applyPartEdits(c, parts, warn, ptT) : [];
  return { parts, bom, warn, fronts: [], inD: c.d, inW: c.w, removed };
}
// 0.64.507 (Ayden 2026-12-17, "copy that exactly, literally exactly"): a cabinet's filler (fillersOf) as his Mozaik library's
// filler product for its kind, built by mozBuildParts like a placed one: Wall cabinet = Wall Filler; Base / Tall with a toe
// kick = BTH / TTH (toe height, Mozaik's ToeH set to the cabinet's toe), without = BTF / TTF (to the floor). The cabinet's
// L end takes the Left product (return on the face's right, against the cabinet), R the Right. Depth = the product's own
// (4"). Parts are in the cabinet's filler material. o: { H, tk, w, fm }. null when the library has no such product.
const MOZ_FILL_D = 4;
function mozFillerParts(c, fl, o) {
  const kind = c.cat === 'Wall' ? 'wall' : (c.cat === 'Tall' ? 't' : 'b') + 't' + (o.tk > 0 ? 'h' : 'f'), key = `moz-frost-${kind}-${fl.end === 'L' ? 'left' : 'right'}`;
  if (!mozDef(key)) return null;
  const t = { ...c, id: c.id, moz: key, w: o.w, h: o.H, d: MOZ_FILL_D, wall: undefined, mozPrm: o.tk > 0 ? { ToeH: o.tk } : {}, mozFinR: undefined, partEdits: undefined, addParts: undefined, made: undefined };
  const b = mozBuildParts(t);
  return b.parts.map(pt => ({ ...pt, mat: o.fm && Math.abs((o.fm.thick || 0) - pt.T) < 0.06 ? o.fm.id : pt.mat, kind: 'filler', moz: undefined }));
}
// Mozaik's tool numbers (from Ayden's Mozaik machine setup) matched to this shop's CNC bits. Until they are
// matched, a tool path uses the CNC's usual straight bit; the Mozaik number stays on the operation.
const MOZ_TOOLS = {};
function mozToolFor(o, tools) { const t = MOZ_TOOLS[o.tool]; if (t) return t; return typeof peDefTool === 'function' ? peDefTool() : (tools[0] || {}).v || '3_8COMP'; }

// Each part's corners in the cabinet's own inches: x from its left, y from the front (0) back, z up from its bottom.
function mozPlace(q, T) {
  const R = mozRot(q.ang, q.axes), P = q.pos;
  return (x, y, z) => ({ x: (R[0][0] * x + R[0][1] * y + R[0][2] * z + P.x) / 25.4, y: (R[1][0] * x + R[1][1] * y + R[1][2] * z + P.y) / 25.4, z: (R[2][0] * x + R[2][1] * y + R[2][2] * z + P.z) / 25.4 });
}
// A kerfed skin is saved flat (that is how it is cut), but on the hood it is bent over the ribs. Its bent shape is
// the ribs' outside edge, from the top down for the skin's length, as thick as the skin. The front skin runs between
// the side skins' outside faces, and the side skins run from behind the front skin to the wall.
// Gives the skin as slices up its height, each the four corners (inside and outside at both ends) in mm, product frame.
const mozSideOf = n => /front/i.test(n) ? 'F' : /left/i.test(n) ? 'L' : /right/i.test(n) ? 'R' : null;
// 0.64.131 (Ayden 2026-12-01, "make sure all my hoods work"): Mozaik saves a hood's bendable skin flat, and only the
// ones named "Kerfed Skin" were bent over the ribs. Delta's "Top Panel", the double taper's three "Top Panel"s, test
// delta's "Bulge End" and the CNC Front Angle's "Font Skin" are the same kind of part: a sheet with rows of kerf cuts
// across it. On a hood, a part with 20 or more parallel grooves is a skin too. Its bend runs along its length when the
// kerfs cross it (dir 'L'), along its width when they run its length (dir 'W'). The side it covers comes from its name
// (left, right, front, "froont"...), else from where Mozaik put it (as wide as the hood = the front).
function mozSkin(r, q, Wmm) {
  if (q.virt) return { side: q.side, dir: 'L', len: q.L, wid: q.W };
  if (!r._skin) r._skin = new Map();
  if (r._skin.has(q)) return r._skin.get(q);
  let out = null;
  const named = /kerf/i.test(q.name), hood = r.def && r.def.group === 'hood';
  if (named || hood) {
    const g = q.ops.filter(o => o.type === 'groove'), cross = g.filter(o => Math.abs(o.x2 - o.x1) < 1).length, along = g.filter(o => Math.abs(o.y2 - o.y1) < 1).length;
    const dir = named ? 'L' : cross >= 20 && cross >= along ? 'L' : along >= 20 ? 'W' : null;
    if (dir) {
      let side = /left/i.test(q.name) ? 'L' : /right/i.test(q.name) ? 'R' : /fr?o+n?t/i.test(q.name) ? 'F' : null;
      if (!side) {
        const at = mozPlace(q), P = q.outline.map(p => at(p.x, p.y, 0)), xs = P.map(p => p.x * 25.4);
        side = Math.max(...xs) - Math.min(...xs) > Wmm * 0.7 ? 'F' : (Math.max(...xs) + Math.min(...xs)) / 2 < Wmm / 2 ? 'L' : 'R';
      }
      out = { side, dir, len: dir === 'L' ? q.L : q.W, wid: dir === 'L' ? q.W : q.L };
    }
  }
  r._skin.set(q, out); return out;
}
function mozRibEdge(r, side, Wmm) {
  let named = mozRibPolys(r, side, Wmm, o => /rib/i.test(o.name) && !/angled/i.test(o.name));
  // A side with no rib of its own takes its edge from a rib running the whole width (CNC Hood 1's back rib, seen from the front).
  if (!named.length && side !== 'F') named = mozRibPolys(r, side, Wmm, o => /rib/i.test(o.name) && !/angled/i.test(o.name), true);
  // A hood whose ribs are not named rib (Delta 2-Piece's Partitions, test delta): any shaped part standing across the skin.
  const polys = named.length ? named : r.def && r.def.group === 'hood' ? mozRibPolys(r, side, Wmm, o => o.outline.length > 4 && !mozSkin(r, o, Wmm)) : [];
  if (!polys.length) return null;
  const out = side === 'R' ? 1 : -1, all = polys.flat(), z0 = Math.min(...all.map(p => p.z)), z1 = Math.max(...all.map(p => p.z));
  const at = z => { let best = null; polys.forEach(P => P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if ((a.z - z) * (b.z - z) > 0 || a.z === b.z) return; const u = a.u + (z - a.z) / (b.z - a.z) * (b.u - a.u); if (best === null || u * out > best * out) best = u; })); return best; };
  return { out, z0, z1, at };
}
function mozRibPolys(r, side, Wmm, pick, wide) {
  const polys = [];
  r.parts.forEach(o => {
    if (!pick(o) || !(o.qty > 0) || o.outline.length < 3) return;
    const M = mozRot(o.ang, o.axes), pt = p => ({ x: M[0][0] * p.x + M[0][1] * p.y + o.pos.x, y: M[1][0] * p.x + M[1][1] * p.y + o.pos.y, z: M[2][0] * p.x + M[2][1] * p.y + o.pos.z });
    const P = (o.outline0 || o.outline).map(pt), span = k => Math.max(...P.map(p => p[k])) - Math.min(...P.map(p => p[k])), mid = k => P.reduce((a, p) => a + p[k], 0) / P.length;
    if (side === 'F' ? span('x') > 40 : span('y') > 40) return;
    if (wide) { if (span('x') < Wmm * 0.8) return; }
    else if (side === 'L' && mid('x') > Wmm / 2) return; else if (side === 'R' && mid('x') < Wmm / 2) return;
    polys.push(P.map(p => ({ u: side === 'F' ? p.y : p.x, z: p.z })));
  });
  return polys;
}
function mozKerf(r, q, Wmm, Dmm) {
  const sk = mozSkin(r, q, Wmm); if (!sk) return null;
  const side = sk.side, key = '_kerf' + side + (q.virt ? 'v' : r.parts.indexOf(q)); if (r[key] !== undefined) return r[key];
  const E = mozRibEdge(r, side, Wmm); if (!E) return (r[key] = null);
  const skinT = o => { const k = r.parts.concat(r._virt || []).find(x => x.qty > 0 && (mozSkin(r, x, Wmm) || {}).side === o); return k ? k.T : 0; };
  // The rib edge from the top down, for the skin's length.
  const edge = [];
  for (let z = E.z1 - 0.01; z >= E.z0 + 0.01; z -= 3) { const u = E.at(z); if (u !== null) edge.push({ u, z }); }
  const pts = edge.slice(0, 1); let left = sk.len;
  for (let i = 1; i < edge.length && left > 0; i++) {
    const a = edge[i - 1], b = edge[i], d = Math.hypot(b.u - a.u, b.z - a.z);
    if (d >= left) { const t = left / d; pts.push({ u: a.u + (b.u - a.u) * t, z: a.z + (b.z - a.z) * t }); left = 0; } else { pts.push(b); left -= d; }
  }
  if (pts.length < 2) return (r[key] = null);
  const T = q.T, outer = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tu = b.u - a.u, tz = b.z - a.z, l = Math.hypot(tu, tz) || 1;
    let nu = tz / l, nz = -tu / l; if (nu * E.out < 0) { nu = -nu; nz = -nz; }
    return { u: p.u + nu * T, z: p.z + nz * T };
  });
  // Where the skin stops along the hood at a height: the other skins' faces, or the product's own ends.
  const other = {}; ['F', 'L', 'R'].filter(o => o !== side).forEach(o => { const e = mozRibEdge(r, o, Wmm), t = skinT(o); if (e && t) other[o] = { e, t }; });
  const lim = (o, z, fb) => { const k = other[o]; if (!k) return fb; const u = k.e.at(Math.min(k.e.z1 - 0.01, Math.max(k.e.z0 + 0.01, z))); return u === null ? fb : u + k.e.out * (o === 'F' ? 0 : k.t); };
  const P3 = (a, b, e) => side === 'F' ? { x: e, y: a, z: b } : { x: a, y: e, z: b };
  const slices = pts.map((p, i) => {
    const o = outer[i], z = (p.z + o.z) / 2;
    const e0 = side === 'F' ? lim('L', z, (Wmm - sk.wid) / 2) : lim('F', z, 0), e1 = side === 'F' ? lim('R', z, (Wmm + sk.wid) / 2) : Dmm;
    return [P3(p.u, p.z, e0), P3(o.u, o.z, e0), P3(o.u, o.z, e1), P3(p.u, p.z, e1)];
  });
  return (r[key] = { side, slices });
}
// 0.64.131: CNC Hood 1 is only its frame in Mozaik (ribs, cleats and trim; its skins are bent on at the bench and its picture
// was a SketchUp graphic). So it does not show as a bare skeleton, a hood with ribs and no skin part gets a 1/4" skin over
// its ribs on the front and both sides, in 3D and the elevation only. It is not cut, priced or listed.
function mozVirtSkins(r, Wmm, Dmm) {
  if (r._virt) return r._virt;
  r._virt = [];
  if (!(r.def && r.def.group === 'hood') || !r.parts.some(o => o.qty > 0 && /rib/i.test(o.name)) || r.parts.some(q => q.qty > 0 && mozSkin(r, q, Wmm))) return r._virt;
  ['F', 'L', 'R'].forEach(side => { if (!mozRibEdge(r, side, Wmm)) return; r._virt.push({ name: 'Skin (drawn only)', virt: true, side, qty: 1, T: 6.35, L: 1e6, W: side === 'F' ? Wmm : Dmm, outline: [], ops: [], type: 'FINSKIN', group: 'show' }); });
  return r._virt;
}
const mozVirtMat = r => { const i = r.parts.findIndex(q => q.qty > 0 && mozGroup(q.type) === 'show'); return i >= 0 ? [r.mats[i], r.parts[i]] : [r.mats.find(Boolean), r.parts[0]]; };
// The bent skin as a closed solid between its slices.
function mozKerfGeo(kf, D) {
  const S = kf.slices, pos = [], uv = [], k = 24 * 25.4;
  const V = p => [p.x / 25.4, p.z / 25.4, D - p.y / 25.4];
  const tri = (a, b, c) => [a, b, c].forEach(p => { pos.push(...V(p)); uv.push((p.x + p.y) / k, p.z / k); });
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let i = 1; i < S.length; i++) { const A = S[i - 1], B = S[i]; for (let j = 0; j < 4; j++) quad(A[j], A[(j + 1) % 4], B[(j + 1) % 4], B[j]); }
  [S[0], S[S.length - 1]].forEach(A => quad(A[0], A[1], A[2], A[3]));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  return g;
}
// Seen from the front: the front skin as the face it covers, a side skin as its curved edge.
function mozKerfFace(kf) {
  const S = kf.slices, F = kf.side === 'F';
  const a = S.map(s => F ? s[1] : s[0]), b = S.map(s => F ? s[2] : s[1]).reverse();
  return a.concat(b).map(p => ({ x: p.x / 25.4, y: p.y / 25.4, z: p.z / 25.4 }));
}
// A part's Mozaik turn and place (mm, product frame) as a matrix into the cabinet group's frame
// (x right, y up, z out to the front, inches).
function mozMtx(R, P, D) {
  const s = 1 / 25.4;
  return new THREE.Matrix4().set(
    R[0][0] * s, R[0][1] * s, R[0][2] * s, P.x * s,
    R[2][0] * s, R[2][1] * s, R[2][2] * s, P.z * s,
    -R[1][0] * s, -R[1][1] * s, -R[1][2] * s, D - P.y * s,
    0, 0, 0, 1);
}
// 0.64.132 (Ayden 2026-12-01: "square custom inset door needs to have an inset door look"): a hood's face panel can carry
// its look as CNC work. The Square Custom Inset Door's front has a window cut through it (a recessed panel shows behind)
// and a 1/4" deep line around the door, the reveal of an inset door. On a hood part, a closed cut through the part is a
// hole, and a closed cut part way in (not a pocket) is a reveal line, drawn dark on that face.
function mozLook(r, q) {
  if (!(r.def && r.def.group === 'hood') || q.group === 'metal') return null;
  const ps = (q.ops || []).filter(o => o.type === 'path' && o.closed && !o.pocket && o.pts && o.pts.length >= 3 && o.tool !== -1);
  // A cut that runs past the part's edge (an insert cutout wider than the hood's bottom) is not a hole: mozOffPart lists it.
  const holes = ps.filter(o => o.depth >= q.T - 0.5 && !mozOffCut(q, o)), lines = ps.filter(o => o.depth > 0.5 && o.depth < q.T - 0.5);
  return holes.length || lines.length ? { holes, lines } : null;
}
// 0.64.135 (Ayden 2026-12-01, the hood picture: the bottom stuck out past the sides): does a closed cut leave its part?
// Delta's insert cutout is 32 3/8" wide however wide the hood is, so on a 28 1/2" hood it ran past the bottom's ends
// (on the CNC it would cut the bottom in two). Points within 1 mm of the edge count as on it.
function mozOffCut(q, o) {
  const P = q.outline, inP = (x, y) => { let c = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { if ((P[a].y > y) !== (P[b].y > y) && x < (P[b].x - P[a].x) * (y - P[a].y) / (P[b].y - P[a].y) + P[a].x) c = !c; } return c; };
  const near = (x, y) => P.some((a, k) => { const b = P[(k + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)); return Math.hypot(x - a.x - t * dx, y - a.y - t * dy) < 1; });
  return o.pts.some(p => !inP(p.x, p.y) && !near(p.x, p.y));
}
// The closed through cuts that run off their part, for the Hood tab: [{ part, name, over (mm past the edge, widest) }].
function mozOffPart(r) {
  const out = [];
  (r ? r.parts : []).forEach(q => { if (!(q.qty > 0) || !q.outline || q.outline.length < 3) return;
    (q.ops || []).forEach(o => { if (o.type !== 'path' || !o.closed || o.pocket || !(o.depth >= q.T - 0.5) || !o.pts || o.pts.length < 3 || o.tool === -1 || !mozOffCut(q, o)) return;
      const xs = q.outline.map(p => p.x), ys = q.outline.map(p => p.y), over = Math.max(...o.pts.map(p => Math.max(Math.min(...xs) - p.x, p.x - Math.max(...xs), Math.min(...ys) - p.y, p.y - Math.max(...ys))));
      out.push({ part: q, name: q.name, over }); }); });
  return out;
}
const MOZ_REVEAL = 3.175; // the reveal's width on the face, mm (an 1/8" bit)
function mozRevealGeo(o, T) {
  const z = o.face === 'top' ? T + 0.4 : -0.4, gs = [];
  o.pts.forEach((a, k) => { const b = o.pts[(k + 1) % o.pts.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 0.5) return;
    const g = new THREE.BoxGeometry(L + MOZ_REVEAL, MOZ_REVEAL, 0.6); g.rotateZ(Math.atan2(b.y - a.y, b.x - a.x)); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, z); gs.push(g); });
  return gs;
}
// 3D: every part as its real outline, cut to its thickness, turned and placed as Mozaik places it.
function mozMeshes(c, opts = {}) {
  const grp = new THREE.Group(), grp0 = grp, r = mozRun(c); if (!r) return grp;
  const D = c.d;
  // A mitre fold part is drawn flat in Mozaik's file; once folded it is the product's box, so that is what is shown.
  if (mozFolded(r)) {
    const F = mozFoldModel(r, c);
    if (F) { mozFold3d(F, r, c, opts).forEach(o => grp.add(o)); grp.traverse(o => { o.userData.cabId = c.id; }); return grp; }
    const m = texLook(r.mats.find(Boolean), 'finished', c); grp.add(box3(c.w, c.h, c.d, mat3(m, opts), c.w / 2, c.h / 2, c.d / 2)); grp.traverse(o => { o.userData.cabId = c.id; }); return grp;
  }
  // 0.64.180: each drawer in its own group, so it slides out when the cabinet opens (view3d.js moveFront).
  const drw = mozDrawers(c), dOf = mozDrawerOf(c), dg = drw.map(d => { const g = new THREE.Group(); g.userData.open = { kind: 'drawer' }; grp.add(g); const pl = mozPull3d(c, d, r, D); if (pl) g.add(pl); return g; });
  const pullIdx = new Set(drw.flatMap(d => d.pulls));
  // 0.64.629 (Ayden 2026-12-20: "spice racks that drop down ... push to open on the bottom, they just slow glide down and
  // can be pushed back up and lock"): a product's parts tagged with the same drop name (part.drop in its definition) are
  // one pull-down unit: they move as one group, down as far as the unit is tall (moveFront kind 'drop', dropY in walk3d.js),
  // each on its own with a tap in Walk / right-click Open this front, all with Open Cabinet, in the app and walk files.
  const drops = {}, dropG = k => drops[k] || (drops[k] = (() => { const g = new THREE.Group(); grp0.add(g); return g; })());
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || q.outline.length < 3 || pullIdx.has(i)) return;
    const grp = dOf.has(i) ? dg[dOf.get(i)] : q.drop ? dropG(q.drop) : grp0;
    if (q.front) { grp.add(hoodFrontMesh(q, c, D, opts)); return; }
    const m0 = r.mats[i], T = q.group === 'metal' ? q.T : (m0 ? m0.thick * 25.4 : q.T);
    const M = q.group === 'metal' ? (typeof metal3 === 'function' && R3 ? metal3('#8a9096') : flat3('#8a9096')) : mat3((s => (q.type || q.t) === 'TOP' && typeof topLook === 'function' ? topLook(m0, c) : c.finInt && (s === 'inside' || s === boxKey(c)) && !(q.group === 'back' && !finBack(c)) ? inLook(m0, s, c) : texLook(m0, s, c))(mozSurf(q, c)), opts);
    const kf = q.group === 'metal' ? null : mozKerf(r, q, c.w * 25.4, D * 25.4);
    if (kf) {
      const g = mozKerfGeo(kf, D), Md = M.clone(); Md.side = THREE.DoubleSide;
      const mesh = new THREE.Mesh(g, Md); if (!R3) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3()));
      mesh.userData.part = q.name; grp.add(mesh); return;
    }
    const sh = new THREE.Shape(q.outline.map(p => new THREE.Vector2(p.x, p.y))), look = mozLook(r, q);
    if (look) look.holes.forEach(o => sh.holes.push(new THREE.Path(o.pts.map(p => new THREE.Vector2(p.x, p.y)))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 1 });
    const k = ((M.userData && M.userData.texScale) || 24) * 25.4, uv = g.attributes.uv;
    // 0.64.178 (Ayden 2026-12-02, WTC: "fillers are going the wrong grain direction - vertical is default like the
    // cabinets"): the grain runs along the part's length (the outline's x, Mozaik's L, as the cut list has it). The wood
    // pictures run their grain up the picture (v), so u and v swap: a filler or gable standing up shows its grain upright.
    // Mozaik's frame (X right, Y back from the front, Z up, mm) into the cabinet group's (x right, y up, z out to the front, inches).
    const mtx = mozMtx(mozRot(q.ang, q.axes), q.pos, D);
    // 0.64.197 (Ayden 2026-12-03, Covered Bridge hood: "hood bottom skirt all has to go the same direction and thats
    // horizontal"): on a hood, a skirt or band piece (12" tall or less) whose length stands upright (the fin ends on the
    // sides of the skirt) has its grain turned to run across, level with the front skirt.
    const xs = q.outline.map(p => p.x), lenU = Math.max(...xs) - Math.min(...xs), up = new THREE.Vector3(1, 0, 0).transformDirection(mtx);
    // 0.64.441 RULE (Ayden 2026-12-15: floating shelves' grain "always runs long unless i specify, long meaning horizontal"):
    // on a floating shelf every board runs its grain level: a piece whose length stands up turns; a flat piece runs along its
    // longer side. c.grain 'short' turns them all the other way.
    const ys = q.outline.map(p => p.y), lenV = Math.max(...ys) - Math.min(...ys), vAx = new THREE.Vector3(0, 1, 0).transformDirection(mtx);
    const shelfX = r.def.group === 'shelf' ? (Math.abs(up.y) > 0.7 ? true : Math.abs(vAx.y) > 0.7 ? false : lenV > lenU) !== (c.grain === 'short') : null;
    // 0.64.656 (Ayden 2026-12-22, Covered Bridge hood: inspiration picture with the boards and grain running across the
    // whole hood): the cabinet's Grain pick (grainDir, job/room/cabinet) set to Horizontal turns every show piece of a
    // Mozaik product so its grain runs level, whichever way the piece was drawn (a sloped hood front, a skirt, a chimney).
    const levelX = grainH(c) && q.group === 'show' ? (Math.abs(up.y) > 0.7 ? true : Math.abs(vAx.y) > 0.7 ? false : null) : null;
    const across = shelfX !== null ? shelfX : levelX !== null ? levelX : r.def.group === 'hood' && q.group === 'show' && Math.abs(up.y) > 0.7 && lenU <= 12 * 25.4;
    if (uv) for (let j = 0; j < uv.count; j++) { const u0 = uv.getX(j), v0 = uv.getY(j); if (across) uv.setXY(j, u0 / k, v0 / k); else uv.setXY(j, v0 / k, u0 / k); }
    const mesh = new THREE.Mesh(g, M); mesh.applyMatrix4(mtx);
    if (!R3) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3()));
    mesh.userData.part = q.name; grp.add(mesh);
    if (look && look.lines.length) { const dk = (mozLook.mat = mozLook.mat || new THREE.MeshStandardMaterial({ color: 0x3b3833, roughness: 0.9 }));
      look.lines.forEach(o => mozRevealGeo(o, T).forEach(gg => { const rv = new THREE.Mesh(gg, dk); rv.applyMatrix4(mtx); rv.userData.part = q.name; grp.add(rv); })); }
  });
  mozVirtSkins(r, c.w * 25.4, D * 25.4).forEach(q => {
    const kf = mozKerf(r, q, c.w * 25.4, D * 25.4); if (!kf) return;
    const [m0, q0] = mozVirtMat(r), M = mat3(texLook(m0, mozSurf(q0, c), c), opts).clone(); M.side = THREE.DoubleSide;
    const g = mozKerfGeo(kf, D), mesh = new THREE.Mesh(g, M); if (!R3) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3()));
    mesh.userData.part = q.name; grp.add(mesh);
  });
  Object.keys(drops).forEach(k => { const g = drops[k], b = new THREE.Box3().setFromObject(g); if (b.isEmpty()) return;
    g.userData.open = { kind: 'drop', fk: 'drop' + k + ':0:drop', down: b.max.y - b.min.y, pace: DROP_DUR }; });
  if (c.addParts && c.addParts.length && typeof addedParts3d === 'function') addedParts3d(c, grp, m => mat3(m, opts));
  grp.traverse(o => { o.userData.cabId = c.id; });
  return grp;
}
// 0.64.629: does this Mozaik product have pull-down units (part.drop)? Its opening then takes their slow pace.
function mozDropsOf(c) { const r = c && c.moz && typeof mozRun === 'function' && mozRun(c); return !!(r && r.parts && r.parts.some(q => q.drop && q.qty > 0)); }
/* 0.64.180 (Ayden 2026-12-02, Tracy Argyle closet: "cant open these two cabinets ... and they have different handles"):
   a Mozaik product's drawers. Mozaik saves each drawer as loose parts (the face's stiles, rails and panel, the box's
   sides, front, back and bottom, and a flat metal plate for the pull), so the product was one fixed block. The face parts
   that touch each other make one drawer front; the box parts behind it and the pull on it go with it, and the whole drawer
   slides out when the cabinet is opened, like the program's own drawers. The pull is drawn as the job's drawer pull.
   Gives [{ x0, x1, z0, z1, yF, parts: Set of part indexes, pulls: [part indexes] }] in the cabinet's inches, or []. */
const MOZ_DRW_FACE = /^(DRAWERFRAME|DRAWERPANEL|DRAWERFACE)$/, MOZ_DRW_BOX = /^(DRAWERSIDE|DRAWERBACK|DRAWERFRONT|DRAWERBOTTOM|DRAWERSUB)$/;
function mozDrawers(c) {
  const r = c && c.moz && typeof mozRun === 'function' && mozRun(c); if (!r || mozFolded(r)) return [];
  if (r.drw) return r.drw;
  const bx = r.parts.map((q, i) => {
    if (!(q.qty > 0) || !q.outline || q.outline.length < 3) return null;
    const m0 = r.mats[i], T = q.group === 'metal' ? q.T : (m0 ? m0.thick * 25.4 : q.T), at = mozPlace(q), b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    q.outline.forEach(p => [0, T].forEach(z => { const v = at(p.x, p.y, z); b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.y0 = Math.min(b.y0, v.y); b.y1 = Math.max(b.y1, v.y); b.z0 = Math.min(b.z0, v.z); b.z1 = Math.max(b.z1, v.z); }));
    return b;
  });
  // Face parts that touch (stile to rail to panel) are one front; a 1/8" reveal keeps the next drawer apart.
  const tol = 0.03, touch = (a, b) => a.x0 <= b.x1 + tol && b.x0 <= a.x1 + tol && a.z0 <= b.z1 + tol && b.z0 <= a.z1 + tol;
  const out = [];
  r.parts.forEach((q, i) => {
    if (!bx[i] || !MOZ_DRW_FACE.test(q.type)) return;
    const hits = out.filter(d => d.boxes.some(b => touch(b, bx[i])));
    const d = hits[0] || { boxes: [], parts: new Set(), pulls: [] }; if (!hits.length) out.push(d);
    hits.slice(1).forEach(o => { d.boxes.push(...o.boxes); o.parts.forEach(k => d.parts.add(k)); out.splice(out.indexOf(o), 1); });
    d.boxes.push(bx[i]); d.parts.add(i);
  });
  out.forEach(d => { const B = d.boxes; Object.assign(d, { x0: Math.min(...B.map(b => b.x0)), x1: Math.max(...B.map(b => b.x1)), z0: Math.min(...B.map(b => b.z0)), z1: Math.max(...B.map(b => b.z1)), yF: Math.min(...B.map(b => b.y0)) }); delete d.boxes; });
  // A box part rides with the front its middle height is behind; a pull with the front it is on.
  const within = (d, x, z) => x >= d.x0 - 0.1 && x <= d.x1 + 0.1 && z >= d.z0 - 0.1 && z <= d.z1 + 0.1;
  r.parts.forEach((q, i) => {
    const b = bx[i]; if (!b) return;
    const box = MOZ_DRW_BOX.test(q.type), pull = q.group === 'metal' && (/pull|knob|handle/i.test(q.name) || b.y0 < Math.min(...out.map(d => d.yF), 1e9) - 0.05);
    if (!box && !pull) return;
    const d = out.find(o => within(o, (b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2)); if (!d) return;
    d.parts.add(i); if (pull) d.pulls.push(i);
  });
  return (r.drw = out.filter(d => d.z1 - d.z0 > 1 && d.x1 - d.x0 > 1));
}
// The part index -> drawer it slides with.
function mozDrawerOf(c) { const m = new Map(); mozDrawers(c).forEach((d, k) => d.parts.forEach(i => m.set(i, k))); return m; }
// The job's drawer pull for a Mozaik drawer: across the middle of the face, at the height Mozaik put its pull (Mozaik's
// pull is saved as a flat 10 x 127 mm plate that came in turned on its side, sticking into the drawer).
function mozPull3d(c, d, r, D) {
  const dt = doorTpl(cabSet(c, 'doorT')), hwp = hwPick(cabSet(c, 'pull') || dt.drawerPull, 'pull'); if (!hwp) return null;
  // 0.64.196: the Drawer pulls setting (centred / near the top), when picked, wins over where Mozaik put the pull.
  const dn = typeof drawerPullDown === 'function' ? drawerPullDown(c, null, dt) : +dt.drawerPullFromTop || 0, own = !!(effParams(c) || {}).drawerPullAt;
  let px = (d.x0 + d.x1) / 2, pzz = dn > 0 ? d.z1 - Math.min(dn, (d.z1 - d.z0) / 2) : (d.z0 + d.z1) / 2;
  const q = !own && d.pulls.length && r.parts[d.pulls[0]];
  if (q) { const at = mozPlace(q), v = q.outline.flatMap(p => [at(p.x, p.y, 0), at(p.x, p.y, q.T)]), mid = k => (Math.min(...v.map(p => p[k])) + Math.max(...v.map(p => p[k]))) / 2; pzz = mid('z'); }
  const L = Math.max(hwp.lengthMM * MM, 1), pm = pullMat3(pullColor(c, hwp), hwp), pz = D - d.yF + 0.55;
  const o = pullMesh3(hwp, false, pm, px, pzz, pz - 0.55);
  o.userData.layer = 'pulls'; o.userData.part = 'Pull'; return o;
}
// Each part's box in the cabinet's own inches (x from its left, y back from the front, z up), for a Mozaik product
// with no doors or drawers. 0.64.101 (Ayden 2026-11-30, Argil island: the doors under the seating overhang opened
// only 11°): Mozaik's Light Rail is one 3/4" board at the front of a 12" deep product, so a door may swing under it
// until it meets that board, not the whole 12" box. Null when the product is folded or has no parts to read.
function mozPartBoxes(c) {
  const r = c && c.moz && typeof mozRun === 'function' && mozRun(c); if (!r || mozFolded(r)) return null;
  const out = [];
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || !q.outline || q.outline.length < 3 || q.group === 'metal') return;
    const m0 = r.mats[i], T = m0 ? m0.thick * 25.4 : q.T, at = mozPlace(q), b = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    q.outline.forEach(p => [0, T].forEach(z => { const v = at(p.x, p.y, z); b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.y0 = Math.min(b.y0, v.y); b.y1 = Math.max(b.y1, v.y); b.z0 = Math.min(b.z0, v.z); b.z1 = Math.max(b.z1, v.z); }));
    out.push(b);
  });
  return out.length ? out : null;
}
// The plan footprint when Mozaik drew the product as more than a box (the corner filler's notch). Points near an edge
// stay that far from it as the product is resized, so a 3" notch stays 3". x across from the left, y out from the wall.
function mozTopShape(c) {
  const d = c && c.moz && mozDefFor(c), t = d && d.top; if (!t || t.length < 3) return null;
  const W = d.W, D = d.D, rect = t.length === 4 && t.every(([x, y]) => (Math.abs(x) < 0.5 || Math.abs(x - W) < 0.5) && (Math.abs(y) < 0.5 || Math.abs(y - D) < 0.5));
  if (rect) return null;
  const k = (v, n, N) => (v <= n / 2 ? v : N - (n - v)) / 25.4, w = c.w * 25.4, dd = c.d * 25.4;
  return { pts: t.map(([x, y]) => ({ x: r3(k(x, W, w)), y: r3(c.d - k(y, D, dd)) })), w: c.w, h: c.d, moz: true };
}
// A mitre fold part folded up: the flat part is split along its V-groove fold lines (Mozaik's tool 197 paths, or any
// open line cut most of the way through), each piece turned up 90° about its fold so the grooved face ends up inside,
// and the folded part turned over and set in the product's box. Each piece's inside face is cut back at its folds,
// so the mitres show. Gives the pieces (bottom and inside outlines and their 4×4 turn), in mm.
function mozFoldModel(r, c) {
  if (r._fold !== undefined) return r._fold;
  r._fold = null;
  const i = r.parts.findIndex(q => q.qty > 0 && q.outline.length >= 3 && q.group !== 'metal'); if (i < 0 || typeof THREE === 'undefined') return null;
  const q = r.parts[i], m = r.mats[i], T = m ? m.thick * 25.4 : q.T, O = q.outline;
  const cr = (u, v) => u.x * v.y - u.y * v.x, sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
  const area = P => P.reduce((a, p, k) => a + cr(p, P[(k + 1) % P.length]), 0) / 2;
  const segDist = (p, a, b) => { const d = sub(b, a), l2 = d.x * d.x + d.y * d.y || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * d.x + (p.y - a.y) * d.y) / l2)); return Math.hypot(p.x - a.x - d.x * t, p.y - a.y - d.y * t); };
  const onEdge = (p, P) => P.some((a, k) => segDist(p, a, P[(k + 1) % P.length]) < 0.5);
  const vlines = q.ops.filter(o => o.type === 'path' && !o.closed && !o.pocket && o.pts.length === 2 && (o.tool === 197 || o.depth >= 0.6 * T)).map(o => {
    const a = o.pts[0], b = o.pts[1], len = Math.hypot(b.x - a.x, b.y - a.y); return { a, u: { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, len };
  }).filter(f => f.len > 1);
  // V lines along the part's own edge bevel that edge; the others are folds.
  const folds = vlines.filter(f => ![0.1, 0.3, 0.5, 0.7, 0.9].every(t => onEdge({ x: f.a.x + f.u.x * f.len * t, y: f.a.y + f.u.y * f.len * t }, O)));
  if (!folds.length) return null;
  const side = (f, p) => cr(f.u, sub(p, f.a));
  const clip = (P, f, sg) => { const out = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], sa = sg * side(f, a), sb = sg * side(f, b); if (sa >= -1e-6) out.push(a); if ((sa > 1e-6 && sb < -1e-6) || (sa < -1e-6 && sb > 1e-6)) { const t = sa / (sa - sb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); } }); return out; };
  // Split every piece a fold line runs across (only where the cut actually is).
  let regs = [O.map(p => ({ x: p.x, y: p.y }))];
  folds.forEach(f => {
    const next = [];
    regs.forEach(P => {
      const sd = P.map(p => side(f, p));
      if (!(Math.max(...sd) > 0.5 && Math.min(...sd) < -0.5)) { next.push(P); return; }
      const ts = []; P.forEach((a, k) => { const b = P[(k + 1) % P.length], sa = side(f, a), sb = side(f, b); if (Math.abs(sa) < 1e-6) ts.push((a.x - f.a.x) * f.u.x + (a.y - f.a.y) * f.u.y); if (sa * sb < 0) { const t = sa / (sa - sb), x = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; ts.push((x.x - f.a.x) * f.u.x + (x.y - f.a.y) * f.u.y); } });
      const t0 = Math.min(...ts), t1 = Math.max(...ts);
      if (Math.min(t1, f.len) - Math.max(t0, 0) < 1) { next.push(P); return; }
      next.push(clip(P, f, 1), clip(P, f, -1));
    });
    regs = next.filter(P => P.length >= 3 && Math.abs(area(P)) > 1);
  });
  // Clipping can leave the same corner twice in a row, which would spoil the mitre at it.
  const dedupe = P => P.filter((p, k) => { const n = P[(k + 1) % P.length]; return Math.hypot(n.x - p.x, n.y - p.y) > 0.01; });
  regs = regs.map(dedupe).filter(P => P.length >= 3).map(P => (area(P) < 0 ? P.slice().reverse() : P));
  // Which pieces meet at which fold.
  const onLine = (f, a, b) => Math.abs(side(f, a)) < 0.5 && Math.abs(side(f, b)) < 0.5;
  const foldEdges = regs.map(P => P.map((a, k) => folds.findIndex(f => onLine(f, a, P[(k + 1) % P.length]))));
  const span = (f, P, k) => { const a = P[k], b = P[(k + 1) % P.length], ta = (a.x - f.a.x) * f.u.x + (a.y - f.a.y) * f.u.y, tb = (b.x - f.a.x) * f.u.x + (b.y - f.a.y) * f.u.y; return [Math.min(ta, tb), Math.max(ta, tb)]; };
  const meets = (A, B, fi) => foldEdges[A].some((g, k) => g === fi && foldEdges[B].some((h, j) => { if (h !== fi) return false; const s1 = span(folds[fi], regs[A], k), s2 = span(folds[fi], regs[B], j); return Math.min(s1[1], s2[1]) - Math.max(s1[0], s2[0]) > 1; }));
  // The first piece across the profile (the top) stays put; the others fold up from it.
  const minY = Math.min(...O.map(p => p.y)), cand = regs.map((P, k) => k).filter(k => Math.min(...regs[k].map(p => p.y)) < minY + 1);
  const base = (cand.length ? cand : regs.map((P, k) => k)).sort((a, b) => Math.abs(area(regs[b])) - Math.abs(area(regs[a])))[0];
  const M = regs.map(() => null); M[base] = new THREE.Matrix4(); const todo = [base];
  while (todo.length) {
    const A = todo.shift();
    regs.forEach((P, B) => {
      if (M[B]) return; const fi = folds.findIndex((f, k) => meets(A, B, k)); if (fi < 0) return;
      const f = folds[fi], cc = P.reduce((a, p) => ({ x: a.x + p.x / P.length, y: a.y + p.y / P.length }), { x: 0, y: 0 });
      const th = side(f, cc) > 0 ? Math.PI / 2 : -Math.PI / 2;
      const R = new THREE.Matrix4().makeTranslation(f.a.x, f.a.y, 0).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(f.u.x, f.u.y, 0), th)).multiply(new THREE.Matrix4().makeTranslation(-f.a.x, -f.a.y, 0));
      M[B] = M[A].clone().multiply(R); todo.push(B);
    });
  }
  // Inside face: cut back by the thickness along each fold, so the pieces meet in mitres.
  const inset = (P, d) => P.map((p, k) => {
    const n = P.length, a = P[(k - 1 + n) % n], b = P[(k + 1) % n];
    const e1 = sub(p, a), e2 = sub(b, p), l1 = Math.hypot(e1.x, e1.y) || 1, l2 = Math.hypot(e2.x, e2.y) || 1;
    const n1 = { x: -e1.y / l1, y: e1.x / l1 }, n2 = { x: -e2.y / l2, y: e2.x / l2 }, d1 = d[(k - 1 + n) % n], d2 = d[k];
    const p1 = { x: p.x + n1.x * d1, y: p.y + n1.y * d1 }, p2 = { x: p.x + n2.x * d2, y: p.y + n2.y * d2 }, den = cr(e1, e2);
    if (Math.abs(den) < 1e-9) return { x: p.x + n2.x * Math.max(d1, d2), y: p.y + n2.y * Math.max(d1, d2) };
    const t = cr(sub(p2, p1), e2) / den; return { x: p1.x + e1.x / l1 * l1 * t, y: p1.y + e1.y / l1 * l1 * t };
  });
  // Every edge along a V line (a fold, or a V-cut edge where the piece meets another end) is mitred: its inside face
  // stops the thickness short of it.
  const onV = (a, b) => vlines.some(f => { if (!onLine(f, a, b)) return false; const ta = (a.x - f.a.x) * f.u.x + (a.y - f.a.y) * f.u.y, tb = (b.x - f.a.x) * f.u.x + (b.y - f.a.y) * f.u.y; return Math.min(Math.max(ta, tb), f.len) - Math.max(Math.min(ta, tb), 0) > 1; });
  const pieces = regs.map((P, k) => M[k] && { P, top: inset(P, P.map((a, j) => (onV(a, P[(j + 1) % P.length]) ? T : 0))), M: M[k] }).filter(Boolean);
  // Turned over (the grooved face goes inside, under the top), then set at the product's corner.
  const flip = new THREE.Matrix4().makeRotationX(Math.PI), bb = new THREE.Box3();
  pieces.forEach(pc => { pc.M = flip.clone().multiply(pc.M); pc.P.forEach(p => [0, T].forEach(z => bb.expandByPoint(new THREE.Vector3(p.x, p.y, z).applyMatrix4(pc.M)))); });
  const sh = new THREE.Matrix4().makeTranslation(-bb.min.x, -bb.min.y, -bb.min.z);
  pieces.forEach(pc => { pc.M = sh.clone().multiply(pc.M); });
  r._fold = { pieces, T, q, i, size: bb.getSize(new THREE.Vector3()) };
  return r._fold;
}
// The folded pieces as solids, and the part's grooves, holes and pockets drawn on the faces they are cut in.
function mozFold3d(F, r, c, opts) {
  const D = c.d, out = [], m = texLook(r.mats[F.i], 'finished', c), M0 = mat3(m, opts), Md = M0.clone(); Md.side = THREE.DoubleSide;
  const toG = v => new THREE.Vector3(v.x / 25.4, v.z / 25.4, D - v.y / 25.4);
  // No polygon offset: it pulled inside marks through the folded skin at a slant (rod slots showed through the shelf face).
  // They sit half a millimetre off their face instead.
  const opM = new THREE.MeshBasicMaterial({ color: 0x5b6170, side: THREE.DoubleSide });
  F.pieces.forEach(pc => {
    const n = pc.P.length, pos = [], uv = [], k = 24 * 25.4;
    const V = (p, z) => toG(new THREE.Vector3(p.x, p.y, z).applyMatrix4(pc.M));
    const push = (p, z) => { const v = V(p, z); pos.push(v.x, v.y, v.z); uv.push(p.x / k, p.y / k); };
    const caps = THREE.ShapeUtils.triangulateShape(pc.P.map(p => new THREE.Vector2(p.x, p.y)), []);
    // The face at z 0 looks the other way, so its triangles go round the other way. Wound the same as the top, the
    // outside skin faced in: the Realistic shading pass (one-sided) skipped it and shaded the inside onto it.
    caps.forEach(t => { t.slice().reverse().forEach(j => push(pc.P[j], 0)); t.forEach(j => push(pc.top[j], F.T)); });
    for (let j = 0; j < n; j++) { const a = j, b = (j + 1) % n; [[pc.P[a], 0], [pc.P[b], 0], [pc.top[b], F.T], [pc.P[a], 0], [pc.top[b], F.T], [pc.top[a], F.T]].forEach(([p, z]) => push(p, z)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, Md); if (!R3) mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat3())); mesh.userData.part = F.q.name; out.push(mesh);
  });
  // Operations: each drawn on the piece it falls in, on the face it is cut from (top = inside once folded).
  const inPoly = (p, P) => { let c = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { if ((P[a].y > p.y) !== (P[b].y > p.y) && p.x < (P[b].x - P[a].x) * (p.y - P[a].y) / (P[b].y - P[a].y) + P[a].x) c = !c; } return c; };
  const clipTo = (S, P) => { let o = S; P.forEach((a, k) => { const b = P[(k + 1) % P.length], e = { x: b.x - a.x, y: b.y - a.y }, sd = p => e.x * (p.y - a.y) - e.y * (p.x - a.x), I = o; o = []; I.forEach((p, j) => { const q2 = I[(j + 1) % I.length], s1 = sd(p), s2 = sd(q2); if (s1 >= 0) o.push(p); if (s1 * s2 < 0) { const t = s1 / (s1 - s2); o.push({ x: p.x + (q2.x - p.x) * t, y: p.y + (q2.y - p.y) * t }); } }); }); return o; };
  const marks = [];
  F.q.ops.forEach(o => {
    if (o.type === 'groove') { const dx = o.x2 - o.x1, dy = o.y2 - o.y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l * o.width / 2, ny = dx / l * o.width / 2; marks.push({ S: [{ x: o.x1 + nx, y: o.y1 + ny }, { x: o.x2 + nx, y: o.y2 + ny }, { x: o.x2 - nx, y: o.y2 - ny }, { x: o.x1 - nx, y: o.y1 - ny }], face: o.face }); }
    else if (o.type === 'bore') { const S = []; for (let k = 0; k < 16; k++) S.push({ x: o.x + Math.cos(k * Math.PI / 8) * o.dia / 2, y: o.y + Math.sin(k * Math.PI / 8) * o.dia / 2 }); marks.push({ S, face: o.face }); }
    else if (o.type === 'path' && (o.closed || o.pocket) && o.pts.length > 2) marks.push({ S: o.pts, face: o.face });
  });
  marks.forEach(mk => F.pieces.forEach(pc => {
    let S = mk.S; if (area2(S) < 0) S = S.slice().reverse();
    // Inside operations only show on the inside face, which stops short of each mitre.
    S = clipTo(S, mk.face === 'bottom' ? pc.P : pc.top); if (S.length < 3) return;
    const z = mk.face === 'bottom' ? -0.5 : F.T + 0.5, tri = THREE.ShapeUtils.triangulateShape(S.map(p => new THREE.Vector2(p.x, p.y)), []), pos = [];
    tri.forEach(t => t.forEach(j => { const v = toG(new THREE.Vector3(S[j].x, S[j].y, z).applyMatrix4(pc.M)); pos.push(v.x, v.y, v.z); }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.push(new THREE.Mesh(g, opM));
  }));
  return out;
}
const area2 = P => P.reduce((a, p, k) => { const n = P[(k + 1) % P.length]; return a + p.x * n.y - n.x * p.y; }, 0);
const mozFolded = r => (r.def.group === 'shelf' || r.def.group === 'mantel') && !r.lam;
/* 0.64.548 (Ayden 2026-12-18: "they arent all miterfolded, the top and bottom are cut out flat the sides are 3/4 off from
   the front so the other laminate will cover it, if they are not finished both sides then we just do the front"):
   laminate, HPL, TFM and melamine (lamMat) can't be mitre folded, so a folded product in one of those is made of flat
   pieces instead of the one V-grooved blank:
     Front: the whole width and height, covering the top's and bottom's front edges ("front covers top and bottom");
            its top and bottom edges banded, its ends banded where an end is finished (that corner shows).
     Top and Bottom: cut flat, the whole width, the depth behind the front; any finished end banded.
     Ends: only where the folded product has a finished end; between the top and the bottom, set back behind the front
           (the front's thickness, 3/4") so the front covers its edge. An end on a cleat gets no piece ("just the front").
     Back: only if the folded product has one; between top and bottom, behind the ends.
   Which pieces there are comes from folding the blank (mozFoldModel), so every folded product (Sheppard shelf at any
   finished-ends pick, mantel, a Mozaik job's own fold) is built by the same rule. The blank's cuts (rod slots, back
   grooves, cleat dados) move onto the flat piece they land on, on its inside face; its fold V lines and edge bevels go.
   The pieces replace the blank in r.parts, so the cut list, the CNC file, 3D, the elevation and the price all have them. */
function mozLamBox(r) {
  if (!(r.def.group === 'shelf' || r.def.group === 'mantel') || typeof THREE === 'undefined' || typeof lamMat !== 'function') return;
  const i = r.parts.findIndex(q => q.qty > 0 && q.outline.length >= 3 && q.group !== 'metal'); if (i < 0 || !lamMat(r.mats[i])) return;
  const F = mozFoldModel(r, null); delete r._fold; if (!F || !F.pieces.length) return;
  const q0 = F.q, T = F.T, tol = 1, Wb = F.size.x, Db = F.size.y, Hb = F.size.z;
  // Each folded piece's box (product frame, mm) and the face it covers.
  const boxOf = pc => { const b = new THREE.Box3(); pc.P.forEach(p => [0, T].forEach(z => b.expandByPoint(new THREE.Vector3(p.x, p.y, z).applyMatrix4(pc.M)))); return b; };
  const has = { L: false, R: false, back: false, front: false };
  F.pieces.forEach(pc => {
    const b = boxOf(pc), s = b.getSize(new THREE.Vector3());
    if (s.x <= T + tol && s.y > T + tol && s.z > T + tol) has[b.min.x < tol ? 'L' : 'R'] = true;
    else if (s.y <= T + tol && s.x > T + tol && s.z > T + tol) has[b.min.y < tol ? 'front' : 'back'] = true;
  });
  // A new piece: Mozaik frame turn (ang/axes) and place, outline length x width, inside face = 'top' (z = T).
  const mk = (name, L, W, ang, axes, pos, band) => ({ name, type: q0.type, group: q0.group, layer: q0.layer, qty: q0.qty, L, W, T, pos, ang, axes, outline: [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: W }, { x: 0, y: W }], ops: [], note: '', lamBand: band, lam: true });
  const tF = has.front ? T : 0, tB = has.back ? T : 0, hIn = Hb - 2 * T, xL = has.L ? T : 0, xR = has.R ? T : 0;
  // Ayden 2026-12-18: "front covers top and bottom": the front runs the whole height; top and bottom stop behind it.
  const out = [
    mk('Bottom', Wb, Db - tF, [0, 0, 0], '', { x: 0, y: tF, z: 0 }, { W1: has.L, W2: has.R }),
    mk('Top', Wb, Db - tF, [180, 0, 0], 'X', { x: 0, y: Db, z: Hb }, { W1: has.L, W2: has.R }),
  ];
  if (has.front) out.push(mk('Front', Wb, Hb, [-90, 0, 0], 'X', { x: 0, y: 0, z: Hb }, { L1: true, L2: true, W1: has.L, W2: has.R }));
  if (has.back) out.push(mk('Back', Wb - xL - xR, hIn, [90, 0, 0], 'X', { x: xL, y: Db, z: T }, {}));
  if (has.L) out.push(mk('Left end', Db - tF - tB, hIn, [90, 90, 0], 'XZ', { x: 0, y: tF, z: T }, {}));
  if (has.R) out.push(mk('Right end', Db - tF - tB, hIn, [90, -90, 0], 'XZ', { x: Wb, y: Db - tB, z: T }, {}));
  // Each new piece's turn, and its box, to take the blank's cuts.
  out.forEach(p => { p.R = mozRot(p.ang, p.axes); const b = new THREE.Box3(); p.outline.forEach(o => [0, T].forEach(z => b.expandByPoint(new THREE.Vector3(...[0, 1, 2].map(k => p.R[k][0] * o.x + p.R[k][1] * o.y + p.R[k][2] * z + [p.pos.x, p.pos.y, p.pos.z][k]))))); p.box = b; });
  const toLocal = (p, v) => { const d = [v.x - p.pos.x, v.y - p.pos.y, v.z - p.pos.z]; return { x: p.R[0][0] * d[0] + p.R[1][0] * d[1] + p.R[2][0] * d[2], y: p.R[0][1] * d[0] + p.R[1][1] * d[1] + p.R[2][1] * d[2] }; };
  const inPoly = (pt, P) => { let c = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { if ((P[a].y > pt.y) !== (P[b].y > pt.y) && pt.x < (P[b].x - P[a].x) * (pt.y - P[a].y) / (P[b].y - P[a].y) + P[a].x) c = !c; } return c; };
  // The 3D point of a spot on the blank (on the face the cut is made from), and the new piece it lands in.
  const at = (pc, pt, face) => new THREE.Vector3(pt.x, pt.y, face === 'bottom' ? 0 : T).applyMatrix4(pc.M);
  // The one it lands in that faces the same way (a slot on the bottom's inside face is not on the end standing on it).
  const thin = b => { const s = b.getSize(new THREE.Vector3()); return ['x', 'y', 'z'].reduce((a, k) => s[k] < s[a] ? k : a, 'x'); };
  const pieceAt = (v, pc) => { const ax = thin(boxOf(pc)), hit = out.filter(p => p.box.clone().expandByScalar(0.5).containsPoint(v)); return hit.find(p => thin(p.box) === ax) || hit[0]; };
  // A straight cut split where it crosses from one folded piece into the next (a cleat dado runs over top, front and bottom).
  const segParts = (a, b) => {
    const cuts = [0, 1];
    F.pieces.forEach(pc => pc.P.forEach((e0, k) => {
      const e1 = pc.P[(k + 1) % pc.P.length], dx = b.x - a.x, dy = b.y - a.y, ex = e1.x - e0.x, ey = e1.y - e0.y, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return;
      const t = ((e0.x - a.x) * ey - (e0.y - a.y) * ex) / den, u = ((e0.x - a.x) * dy - (e0.y - a.y) * dx) / den;
      if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) cuts.push(t);
    }));
    cuts.sort((x, y) => x - y);
    return cuts.slice(1).map((t1, k) => [cuts[k], t1]).filter(([t0, t1]) => t1 - t0 > 1e-4).map(([t0, t1]) => [{ x: a.x + (b.x - a.x) * t0, y: a.y + (b.y - a.y) * t0 }, { x: a.x + (b.x - a.x) * t1, y: a.y + (b.y - a.y) * t1 }]);
  };
  q0.ops.forEach(o => {
    if (o.type === 'path' && !o.closed && !o.pocket && o.pts.length === 2) return; // fold V lines and edge bevels
    if (o.type === 'groove') {
      segParts({ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }).forEach(([a, b]) => {
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, pc = F.pieces.find(z => inPoly(mid, z.P)); if (!pc) return;
        const p = pieceAt(at(pc, mid, o.face), pc); if (!p) return;
        const A = toLocal(p, at(pc, a, o.face)), B = toLocal(p, at(pc, b, o.face));
        p.ops.push({ ...o, x1: A.x, y1: A.y, x2: B.x, y2: B.y });
      });
      return;
    }
    const pts = o.type === 'bore' ? [{ x: o.x, y: o.y }] : o.pts || [];
    if (!pts.length) return;
    const mid = pts.reduce((s, v) => ({ x: s.x + v.x / pts.length, y: s.y + v.y / pts.length }), { x: 0, y: 0 }), pc = F.pieces.find(z => inPoly(mid, z.P)); if (!pc) return;
    const p = pieceAt(at(pc, mid, o.face), pc); if (!p) return;
    const L = pts.map(v => toLocal(p, at(pc, v, o.face)));
    p.ops.push(o.type === 'bore' ? { ...o, x: L[0].x, y: L[0].y } : { ...o, pts: L });
  });
  out.forEach(p => { delete p.R; delete p.box; });
  const m = r.mats[i];
  r.parts = out; r.mats = out.map(() => m); r.lam = { has, blank: { L: q0.L, W: q0.W }, sq: out.reduce((a, p) => a + p.L * p.W, 0) / 645.16 / 144 };
}
// Elevation: each part's outline seen from the front, back parts first, so the drawing has the product's real shape.
function mozFrontSVG(c, ex, by, opts = {}) {
  const r = mozRun(c), mats = []; let s = '';
  if (!r) { s = `<rect class="ev-box" x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/>`; return opts.withDefs ? { svg: s, mats } : s; }
  if (mozFolded(r) || r.lam) { const m = texLook(r.mats.find(Boolean), 'finished', c); mats.push(m && m.id); s = `<rect ${fillFor(m, 'ev-box')} x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/>`; return opts.withDefs ? { svg: s, mats } : s; }
  const faces = [], fronts = [];
  r.parts.forEach((q, i) => {
    if (!(q.qty > 0) || q.outline.length < 3) return;
    const m0 = r.mats[i], m = texLook(m0, mozSurf(q, c), c), T = m0 ? m0.thick * 25.4 : q.T;
    // A hood's door-style front piece: drawn last, over the hood, as its door (hood.js).
    if (q.front) { fronts.push([q, T]); return; }
    const kf = q.group === 'metal' ? null : mozKerf(r, q, c.w * 25.4, c.d * 25.4), f = mozPlace(q, T);
    if (kf) { const pts = mozKerfFace(kf); faces.push({ y: Math.min(...pts.map(p => p.y)), pts, m }); return; }
    [0, T].forEach(z => {
      const pts = q.outline.map(p => f(p.x, p.y, z)), ys = pts.map(p => p.y);
      const area = pts.reduce((a, p, k) => { const n = pts[(k + 1) % pts.length]; return a + p.x * n.z - n.x * p.z; }, 0);
      if (Math.abs(area) < 0.05) return; // seen edge on
      const look = mozLook(r, q), ls = [];
      // The hood's window and reveal show on the face that looks out to the front.
      if (look && z === (f(0, 0, 0).y < f(0, 0, T).y ? 0 : T)) [...look.holes, ...look.lines].forEach(o => { if ((o.face === 'top' ? T : 0) === z || look.holes.includes(o)) ls.push({ pts: o.pts.map(p => f(p.x, p.y, z)), hole: look.holes.includes(o) }); });
      faces.push({ y: ys.reduce((a, b) => a + b, 0) / ys.length, pts, m, metal: q.group === 'metal', ls, i });
    });
  });
  mozVirtSkins(r, c.w * 25.4, c.d * 25.4).forEach(q => { const kf = mozKerf(r, q, c.w * 25.4, c.d * 25.4); if (!kf) return; const [m0, q0] = mozVirtMat(r), pts = mozKerfFace(kf); faces.push({ y: Math.min(...pts.map(p => p.y)), pts, m: texLook(m0, mozSurf(q0, c), c) }); });
  faces.sort((a, b) => b.y - a.y);
  // A product with a notch in its footprint (the corner filler) stands in a corner: what sits in front of the notch's
  // face line is hidden by the cabinets on the other wall, so it is drawn as a dashed outline.
  const top = mozTopShape(c), front = top ? Math.max(...top.pts.map(p => c.d - p.y).filter(v => v < c.d / 2)) : 0;
  faces.forEach(F => {
    if (front > 0.1 && F.y < front - 0.1) { s += `<polygon class="nss" style="fill:none;stroke:#8a8f98;stroke-width:0.25;stroke-dasharray:1.5 1" points="${F.pts.map(p => `${r3(ex + p.x)},${r3(by - p.z)}`).join(' ')}"/>`; return; }
    // 0.64.284: on the hood's Face tab each part can be clicked (opts.pick: the picked part's index).
    const pk = opts.pick && F.i !== undefined ? `<g data-act="hood-pick" data-id="${c.id}:${F.i}" class="hood-pk${opts.pick.i === F.i ? ' on' : ''}">` : '';
    mats.push(F.m && F.m.id); s += `${pk}<polygon ${F.metal ? 'class="ev-box nss" style="fill:#9aa0a6"' : fillFor(F.m, 'ev-box')} points="${F.pts.map(p => `${r3(ex + p.x)},${r3(by - p.z)}`).join(' ')}"/>`;
    (F.ls || []).forEach(L => { s += `<polygon class="nss" style="fill:${L.hole ? 'rgba(0,0,0,.12)' : 'none'};stroke:#3b3833;stroke-width:${L.hole ? 0.25 : 0.4}" points="${L.pts.map(p => `${r3(ex + p.x)},${r3(by - p.z)}`).join(' ')}"/>`; });
    if (pk) s += '</g>';
  });
  if (fronts.length) { let hs = ''; fronts.forEach(([q, T]) => { const hf = hoodFrontSVG(q, c, T, ex, by); hs += hf.svg; mats.push(hf.m); }); s += opts.pick ? `<g data-act="hood-pick" data-id="${c.id}:front" class="hood-pk${opts.pick.front ? ' on' : ''}">${hs}</g>` : hs; }
  // 0.64.562 (Ayden 2026-12-18, Covered Bridge scullery filler #424 drawn as a tall bar past the top, below the floor and
  // over the doors beside it): a Mozaik filler's parts are cut with scribe stock (Mozaik's own formulas: at least 3x the
  // thickness wide, ScribeWall, ScribeFloor), which is ripped off on site. The elevation shows the filler as it is
  // installed: its parts kept inside its own box (w x h). The cut list keeps the stock sizes.
  if ((mozDef(c.moz) || {}).group === 'filler') { const id = 'mzf' + (++mozFillClipN); s = `<clipPath id="${id}"><rect x="${ex}" y="${by - c.h}" width="${c.w}" height="${c.h}"/></clipPath><g clip-path="url(#${id})">${s}</g>`; }
  return opts.withDefs ? { svg: s, mats } : s;
}
let mozFillClipN = 0;

// Mozaik products that come in versions picked by their own settings. The mitre fold shelves: both ends finished,
// one finished (left or right) and one cleated, or both cleated (Mozaik's 1Fin and BothFin, 1" meaning yes; the right
// hand version is c.mozFinR, the left one mirrored).
const MOZ_ENDS = [['none', 'None'], ['L', 'Left'], ['R', 'Right'], ['both', 'Both']];
const MOZ_ENDS_SAY = { none: 'No finished ends (both on cleats)', L: 'Left end finished, right on a cleat', R: 'Right end finished, left on a cleat', both: 'Both ends finished' };
const mozPrmKey = (d, n) => d && Object.keys(d.prm || {}).find(k => k.toLowerCase() === n);
function mozEnds(c) {
  const d = mozDef(c.moz), k1 = mozPrmKey(d, '1fin'), kb = mozPrmKey(d, 'bothfin'); if (!k1 || !kb) return null;
  const v = k => { const o = (c.mozPrm || {})[k]; return o !== undefined ? +o * 25.4 : d.prm[k]; };
  return { k1, kb, now: v(kb) > 0 ? 'both' : v(k1) > 0 ? (c.mozFinR ? 'R' : 'L') : 'none' };
}
// Sheppard rod brackets come in these backplate lengths (sheppardbrackets.com). Left on Auto, the shelf takes the
// longest one at least 2" shorter than the shelf, as Sheppard advises; the slots are laid out from it.
const SHEPPARD_SIZES = [10, 16, 22, 28, 34, 40, 46, 58, 70, 82];
// Where the rods are on each bracket, from Ayden's Sheppard sheet: first rod in from the end, and between rods.
const SHEPPARD_RODS = { 10: [2, 6], 16: [2, 12], 22: [2, 18], 28: [2, 12], 34: [5, 12], 40: [2, 12], 46: [5, 12], 58: [5, 12], 70: [5, 12], 82: [5, 12] };
const sheppardFit = w => SHEPPARD_SIZES.filter(s => s <= w - 2).pop() || SHEPPARD_SIZES[0];
function mozBracket(c) {
  const d = mozDef(c.moz), k = mozPrmKey(d, 'bracketsize'); if (!k) return null;
  const o = (c.mozPrm || {})[k], auto = o === undefined || o === null;
  return { k, auto, fit: sheppardFit(c.w), now: auto ? sheppardFit(c.w) : +o };
}
// Finished ends: only the Sheppard (mitre fold) shelves have them (Ayden 2026-11-19).
const shelfEnds = c => (c && isMoz(c) ? mozEnds(c) : null);
function mozBox(c) {
  if (!isMoz(c)) return ''; const e = mozEnds(c), b = mozBracket(c); let s = '';
  if (e) s += `<div class="psec box">${secHead('plan', 'Finished ends', 'violet')}${mozEndsSeg(c, e)}<div class="note">${MOZ_ENDS_SAY[e.now]}.</div></div>`;
  if (b) s += `<div class="psec box">${secHead('plan', 'Bracket', 'violet')}${shelfHoldSeg(c)}<select data-act="moz-bracket" data-id="${c.id}" aria-label="Bracket size"><option value="auto"${b.auto ? ' selected' : ''}>Auto (${b.fit}")</option>${SHEPPARD_SIZES.map(z => `<option value="${z}"${!b.auto && b.now === z ? ' selected' : ''}>${z}"${z > c.w - 2 ? ' (too long)' : ''}</option>`).join('')}</select></div>`;
  return s;
}
// 0.64.473 (Ayden 2026-12-16: "for the Sheppard bracket shelf we need to have an option in the pricing of the product to
// deselect the metal bracket and select the wood ladder that cost $30"): what holds a Sheppard (rod bracket) shelf up.
//   metal (default): one Sheppard metal bracket of the shelf's bracket size (Auto or picked), on the hardware list as
//          "Sheppard metal bracket 34\"" and priced like any hardware (Edit prices › Hardware, each size its own line;
//          blank = the hardware library's price for that size, none until Ayden gives them, so Quote check names it);
//   ladder: one wood ladder bracket in its place, $30 (hardware library, Wood ladder bracket; Edit prices › Hardware).
// The shelf's own Concealed brackets count (from a bid) is what its Sheppard bracket is, so a Sheppard shelf lists its
// holder instead of those. The parts are built the same either way.
const SHEPPARD_HW = 'Sheppard metal bracket', LADDER_HW = 'Wood ladder bracket', LADDER_COST = 30;
const shelfHold = c => c && c.shelfHold === 'ladder' ? 'ladder' : 'metal';
// 0.64.493 (Ayden 2026-12-16: "they are based on depth of the shelf, the the shelf is 12 i buy like 9s"): the support rods
// follow the shelf's depth, Sheppard's chart: 4" rods for shelves up to 9" deep, 9" rods from 10" (6" and 9" cost the same).
// The line names both, "Sheppard metal bracket 34", 9" rods", and is priced from that rod's price list (hwLibCost).
const sheppardRod = c => { const D = [+c.w || 0, +c.h || 0, +c.d || 0].sort((a, b) => b - a)[1]; return D < 10 ? 4 : 9; };
const sheppardLine = (n, c) => `${SHEPPARD_HW} ${n}"${c ? `, ${sheppardRod(c)}" rods` : ''}`;
function shelfHoldLine(c) { const b = mozBracket(c); if (!b) return ''; return shelfHold(c) === 'ladder' ? LADDER_HW : sheppardLine(b.now, c); }
function shelfHoldSeg(c) {
  const b = c && c.moz && mozBracket(c); if (!b) return '';
  const ps = typeof priceSheet === 'function' && priceSheet() ? jobSheet(priceSheet()) : null, px = n => ps && typeof hwItemCost === 'function' ? hwItemCost(ps, n) : 0;
  const pm = px(sheppardLine(b.now, c)), pl = px(LADDER_HW), now = shelfHold(c);
  return `<div class="seg" role="group" aria-label="What holds the shelf up"><button data-act="shelf-hold" data-id="${c.id}:metal" aria-pressed="${now === 'metal'}">Sheppard metal bracket ${b.now}", ${sheppardRod(c)}" rods${pm > 0 ? ` (${money(pm)})` : ''}</button><button data-act="shelf-hold" data-id="${c.id}:ladder" aria-pressed="${now === 'ladder'}">Wood ladder (${money(pl)})</button></div>
    <div class="note">${now === 'ladder' ? 'A wood ladder holds this shelf up in place of the metal bracket.' : pm > 0 ? `One ${b.now}" Sheppard bracket.` : `One ${b.now}" Sheppard bracket. <b>No price set for it yet</b>: type it in Pricing › Edit prices › Hardware.`}</div>`;
}
function setShelfHold(c, v) {
  if (!mozBracket(c) || shelfHold(c) === v) return;
  mutate(() => { if (v === 'ladder') c.shelfHold = 'ladder'; else delete c.shelfHold; if (typeof cabLog === 'function') cabLog(c, 'Held up by: ' + (v === 'ladder' ? 'wood ladder' : 'Sheppard metal bracket')); });
}
if (typeof document !== 'undefined') document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="shelf-hold"]'); if (!b) return;
  ev.stopPropagation(); const [id, v] = b.dataset.id.split(':'), c = cab(id); if (c) setShelfHold(c, v);
  if (ui.quick && typeof renderQuick === 'function') renderQuick();
}, true);
function setMozBracket(c, v) {
  const b = mozBracket(c); if (!b) return;
  mutate(() => { const p = { ...(c.mozPrm || {}) }; if (v === 'auto') delete p[b.k]; else p[b.k] = +v; c.mozPrm = p; if (typeof cabLog === 'function') cabLog(c, 'Bracket: ' + (v === 'auto' ? 'Auto' : v + '"')); });
}
if (typeof document !== 'undefined') document.addEventListener('change', ev => {
  const t = ev.target; if (!t.matches || !t.matches('[data-act="moz-bracket"]')) return;
  ev.stopPropagation(); const c = cab(t.dataset.id); if (c) setMozBracket(c, t.value);
  if (ui.quick && typeof renderQuick === 'function') renderQuick();
}, true);
// The four buttons, also in the bottom item bar when a shelf is picked so it is one click to change.
const mozEndsSeg = (c, e) => `<div class="seg" role="group" aria-label="Finished ends">${MOZ_ENDS.map(([v, l]) => `<button data-act="moz-ends" data-id="${c.id}:${v}" aria-pressed="${e.now === v}" title="${MOZ_ENDS_SAY[v]}">${l}</button>`).join('')}</div>`;
function setMozEnds(c, v) {
  if (v === 'one') v = 'L';
  const e = shelfEnds(c); if (!e || e.now === v || !MOZ_ENDS_SAY[v]) return;
  mutate(() => { c.mozPrm = { ...(c.mozPrm || {}), [e.k1]: v === 'L' || v === 'R' ? 1 : 0, [e.kb]: v === 'both' ? 1 : 0 }; if (v === 'R') c.mozFinR = true; else delete c.mozFinR; if (typeof cabLog === 'function') cabLog(c, 'Finished ends: ' + MOZ_ENDS_SAY[v]); });
}
if (typeof document !== 'undefined') document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="moz-ends"]'); if (!b) return;
  ev.stopPropagation(); const [id, v] = b.dataset.id.split(':'), c = cab(id); if (c) setMozEnds(c, v);
  if (ui.quick && typeof renderQuick === 'function') renderQuick();
}, true);
// The products go into the job's own library once each (a product deleted from the library stays deleted).
// 0.64.131 (Ayden 2026-12-01, "make sure they work"): where a Mozaik hood goes up the wall when placed. Mozaik saved a height
// for some, but not for the range (Charlie 2-Piece's 54" is 18" over the cooktop; Square Hood's 33" and Quagmire 2-Piece's
// 36" put them on the range), so it is not used; the rest came in at 0 and were put at the uppers' 54",
// so a 45" Delta ran 3" through a 96" ceiling and a 30" hood sat 18" over the range. Those now go 30" over a 36" range
// (66", the shop's insert height) or as high as a 96" ceiling lets them, never under 54"; one taller than 60" (a hood wall
// with shelves either side) stands on the counter (36"); microwave hoods stay with the uppers (54").
const mozHoodElev = d => { const I = v => v / 25.4, h = I(d.H); if (h > 60) return 36; if (/microwave/i.test(d.name)) return 54; return r3(Math.max(54, Math.min(HOOD_BOTTOM, 96 - h))); };
// 0.64.132 (Ayden 2026-12-01, going through the hoods): hoods that are not kept in the library. test delta "is wrong";
// Square Hood is the same as Tango; Square Vaulted Hood "should be unnecessary with the hood designer" (any hood can be
// sized up); New Sloped Hood and Range Hood - Compound Curve Step are almost the same (the Compound Curve Step stays);
// Nielson Bead is the Nelson Hood without its bead groove, so it is the Nelson Hood's Bead groove: no (Hood tab).
// They stay in MOZ_LIB, so a job that already has one still builds, prices and cuts it.
const MOZ_RETIRED = new Set(['moz-hood-test-delta', 'moz-hood-square-hood', 'moz-hood-square-vaulted-hood', 'moz-hood-new-sloped-hood', 'moz-hood-nielson-bead']);
function ensureMozLib(s) {
  if (typeof MOZ_LIB === 'undefined' || !s) return s;
  const lib = s.libSet && s.libSet !== 'main' ? ((s.libSets = s.libSets || {}).main = s.libSets.main || []) : (s.library = s.library || []);
  const had = new Set(s.mozLibKeys || []);
  // Hoods already in the library at the old 54" move to their height once (a height changed by hand stays).
  if (!s.hoodElev1201) { s.hoodElev1201 = 1; lib.forEach(l => { const d = l.moz && l.group === 'hood' && MOZ_LIB.items.find(x => x.key === l.moz); if (d && l.elev === r3(d.elev > 0 ? d.elev / 25.4 : 54)) l.elev = mozHoodElev(d); }); }
  if (!s.hoodTidy1201) { s.hoodTidy1201 = 1; for (let i = lib.length - 1; i >= 0; i--) if (MOZ_RETIRED.has(lib[i].id) && lib[i].moz === lib[i].id) lib.splice(i, 1); else if (lib[i].id === 'moz-hood-square-custom-inset-doot' && lib[i].name === 'Square Custom Inset Doot') lib[i].name = 'Square Custom Inset Door'; }
  MOZ_LIB.items.forEach(d => {
    if (had.has(d.key)) return; had.add(d.key);
    if (MOZ_RETIRED.has(d.key)) return;
    if (lib.some(l => l.id === d.key)) return;
    const cat = d.sub === 3 ? 'Tall' : d.sub === 2 ? 'Wall' : 'Base', I = v => r3(v / 25.4);
    lib.push({ id: d.key, name: d.name, cat, w: I(d.W), h: I(d.H), d: I(d.D), elev: d.group === 'hood' ? mozHoodElev(d) : d.elev > 0 ? I(d.elev) : cat === 'Wall' ? 54 : 0, group: d.group, folder: d.folder, moz: d.key,
      rows: [], params: {}, construction: { toeKick: false, top: 'full' }, ...(d.desc ? { desc: d.desc } : {}) });
  });
  s.mozLibKeys = [...had];
  return s;
}
if (typeof module !== 'undefined') module.exports = { setTrace: f => { mozTrace = f; }, setLtr: v => { mozLtr = v; mozExprCache.clear(); }, mozXml, mozParseParams, mozParseProduct, mozPlainPts, mozBuild, mozVal, mozCompile, mozOutline, mozRot };
