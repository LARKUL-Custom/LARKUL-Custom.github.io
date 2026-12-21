/* ---------- larkul.com designs into Cabinet Designer takeoffs (0.64.549) ----------
   Ayden 2026-12-17: customers' "Render my kitchen" is made in Blender on the shop PC. The website sends the design a
   customer drew (walls and pieces, in inches). SECURITY (Ayden: "goal number one"): everything from the website is
   treated as hostile. Only numbers in sane ranges and ids from the fixed lists below get through; every word in the
   takeoff (product names, materials) is written here from those lists, so nothing a visitor typed can reach Cabinet
   Designer's pages, Blender or Windows. Anything else in the design is dropped.
   The result is the same native takeoff Bid Reader sends (bidinbox.js bidNativeData), imported with draw: 'exact'. */

// The website's piece types (website part 9, DESIGNER.PIECES) and what each one is here.
// lib: a Cabinet Designer library product; fix: an appliance from the appliance library; open: an opening in the wall.
const BASE = 'base', WALL = 'wall', TALL = 'tall';
export const PIECE = {
  base:            { cat: BASE, lib: w => (w >= 24 ? 'Base 2 Door 1 Drawer' : 'Base 1 Door 1 Drawer') },
  drawers:         { cat: 'drawer', lib: () => 'Base 3 Drawer' },
  sink:            { cat: 'sink', lib: () => 'Sink Base' },
  pencil:          { cat: BASE, lib: () => 'Base 3 Drawer' },
  wall:            { cat: WALL, lib: w => (w >= 24 ? 'Wall 2 Door' : 'Wall 1 Door') },
  'fridge-cab':    { cat: WALL, lib: () => 'Wall 2 Door' },
  tall:            { cat: TALL, lib: () => 'Tall Pantry' },
  'oven-cab':      { cat: TALL, lib: () => 'Tall Pantry', with: { fix: 'Wall Oven Double 30', elev: 24, w: 28.5, h: 51.25 } },
  'corner-base':   { cat: BASE, lib: () => 'Base 90° Corner' },
  'diag-base':     { cat: BASE, lib: () => 'Base 45° Corner' },
  'blind-base':    { cat: BASE, lib: () => 'Base Blind Corner' },
  'corner-wall':   { cat: WALL, lib: () => 'Wall 90° Corner' },
  'diag-wall':     { cat: WALL, lib: () => 'Wall 45° Corner' },
  'blind-wall':    { cat: WALL, lib: () => 'Wall Blind Corner' },
  pocket:          { cat: BASE, lib: () => 'Pocket Door Base' },
  'pocket-upper':  { cat: TALL, lib: () => 'Pocket Door Tall' },
  'micro-cab':     { cat: BASE, lib: () => 'Microwave Drawer' },
  shelf:           { cat: 'shelf', lib: () => 'Sheppard Bracket shelf' },
  'floating-mantel': { cat: WALL, lib: () => 'Mantel Hor Grain' },
  'tapered-hood':  { cat: WALL, lib: () => 'CNC Taper Hood' },
  'box-hood':      { cat: WALL, lib: () => 'Square hood new style' },
  'sloped-hood':   { cat: WALL, lib: () => 'CNC Front Angle Paint Grade' },
  'curved-hood':   { cat: WALL, lib: () => 'Range Hood - Compound Curve Step' },
  filler:          { cat: 'filler' },
  fridge:          { fix: w => (w >= 42 ? '42in French Door (PR)' : w >= 36 ? 'French Door Fridge w Ice' : w >= 33 ? 'French Door Fridge' : 'Standard Fridge') },
  range:           { fix: w => (w >= 54 ? 'Pro Range 60' : w >= 42 ? 'Pro Range 48' : w >= 33 ? 'Pro Range 36' : 'Range-Slide In') },
  microwave:       { fix: () => 'Over the Range Microwave' },
  dishwasher:      { fix: () => 'Dishwasher' },
  toilet:          { fix: () => 'Toilet, elongated' },
  tub:             { fix: () => 'Alcove tub' },
  window:          { open: 'window' },
  door:            { open: 'cased opening' },
  // Left out on purpose: sinkfix (the sink base brings its sink), island (old imports), surround and fireplace
  // (supplier pieces with no model here yet).
};
const STYLE = { slab: 'Slab', shaker: 'Shaker', 'slim-shaker': 'Slim Shaker', fluted: 'Fluted' };
const WOOD = { hdm: 'paint grade MDF', maple: 'maple', 'white-oak': 'white oak', walnut: 'walnut', alder: 'alder', 'red-oak': 'red oak' };
const FINISH = new Set(['clear', 'stain', 'paint', 'raw']);
const LIMIT = { pts: 32, pieces: 250, inches: 2400, height: 180 };

const num = (v, lo, hi) => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? Math.round(v * 1000) / 1000 : null);
const hex = v => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null);
const pt = p => (Array.isArray(p) && p.length === 2 && num(p[0], -LIMIT.inches, LIMIT.inches) != null && num(p[1], -LIMIT.inches, LIMIT.inches) != null ? [num(p[0], -1e4, 1e4), num(p[1], -1e4, 1e4)] : null);
class Bad extends Error {}

/* The design, checked. Throws Bad when the design itself can't be used; drops pieces it doesn't know. */
export function cleanDesign(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Bad('No design.');
  const pts = Array.isArray(d.pts) ? d.pts.slice(0, LIMIT.pts + 1).map(pt) : [];
  if (pts.length < 2 || pts.length > LIMIT.pts || pts.some(p => !p)) throw new Bad('The walls are missing or not readable.');
  const island = d.island && typeof d.island === 'object' ? { a: pt(d.island.a), b: pt(d.island.b), flip: d.island.flip === true } : null;
  const tone = t => {
    t = t && typeof t === 'object' ? t : {};
    return { wood: Object.hasOwn(WOOD, t.wood) ? t.wood : 'hdm', finish: FINISH.has(t.finish) ? t.finish : 'paint', hex: hex(t.hex), stain: hex(t.stain) };
  };
  const pieces = (Array.isArray(d.pieces) ? d.pieces.slice(0, LIMIT.pieces) : []).map(p => {
    if (!p || typeof p !== 'object' || typeof p.type !== 'string' || !Object.hasOwn(PIECE, p.type)) return null;
    const wall = typeof p.wall === 'string' && /^(?:[A-Z]|Island)$/.test(p.wall) ? p.wall : null;
    const w = num(p.w, 0.25, 240), h = num(p.h, 0.25, LIMIT.height), dd = num(p.d, 0, 60), elev = num(p.elev ?? 0, 0, LIMIT.height), s = num(p.s ?? 0, -1, LIMIT.inches);
    if (!wall || w == null || h == null || dd == null || elev == null || s == null) return null;
    return { type: p.type, wall, w, h, d: dd, elev, s, tone: p.tone === 1 ? 1 : 0 };
  }).filter(Boolean);
  return {
    pts, closed: d.closed === true, flip: d.flip === true,
    island: island && island.a && island.b ? island : null,
    height: num(d.height, 72, LIMIT.height) || 96,
    style: Object.hasOwn(STYLE, d.style) ? d.style : 'shaker',
    tones: [tone(d.tones && d.tones[0]), tone(d.tones && d.tones[1])],
    pieces,
  };
}

// The website's walls (website part 9, walls()): lettered in the order drawn, each one facing into the room, a piece
// sitting s inches from its left end as you face it. That is how Cabinet Designer's takeoff walls run too.
function inPoly(x, z, pts) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function siteWalls(D) {
  const pts = D.pts, n = pts.length, list = [];
  const cx = pts.reduce((t, p) => t + p[0], 0) / n, cz = pts.reduce((t, p) => t + p[1], 0) / n;
  for (let i = 0; i < n - 1 + (D.closed ? 1 : 0); i++) {
    let a = pts[i], b = pts[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let inward = D.closed ? inPoly(m[0] - dir[1], m[1] + dir[0], pts) : (cx - m[0]) * -dir[1] + (cz - m[1]) * dir[0] >= 0;
    if (!D.closed && D.flip) inward = !inward;
    if (!inward) { [a, b] = [b, a]; dir = [-dir[0], -dir[1]]; }
    list.push({ id: LET[i], a, b, len, dir, n: [-dir[1], dir[0]] });
  }
  return list;
}
const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5;
// The walls in one chain, each starting where the one before ends, with the turn at each corner (a turn toward the
// room is 'right', as Cabinet Designer chains them). Corners off square are taken to the nearer square turn.
export function chainWalls(ws, closed) {
  let start = ws.find(w => !ws.some(o => o !== w && near(o.b, w.a))) || ws[0];
  const out = [start], left = new Set(ws.filter(w => w !== start));
  while (left.size) {
    const last = out[out.length - 1], next = [...left].find(w => near(last.b, w.a)) || [...left][0];
    out.push(next); left.delete(next);
  }
  return out.map((w, k) => {
    const nx = out[k + 1] || (closed ? out[0] : null);
    if (!nx) return { w, turn: 'right' };
    const cross = w.dir[0] * nx.dir[1] - w.dir[1] * nx.dir[0];
    return { w, turn: cross >= 0 ? 'right' : 'left', joined: near(w.b, nx.a) };
  });
}

// Paint and stain looks, in Cabinet Designer's own color names (textures/paint-colors.json): the closest color.
function closest(list, h) {
  if (!h || !list) return null;
  const rgb = x => [0, 2, 4].map(i => parseInt(x.replace('#', '').slice(i, i + 2), 16)), [r, g, b] = rgb(h);
  let best = null, bd = Infinity;
  for (const [code, name, hx] of list) {
    const [r2, g2, b2] = rgb(hx), dd = (r - r2) ** 2 * 0.3 + (g - g2) ** 2 * 0.59 + (b - b2) ** 2 * 0.11;
    if (dd < bd) { bd = dd; best = `SW ${code} ${name}`; }
  }
  return best;
}
function lookWords(t, paints) {
  if (t.finish === 'paint') return `Painted ${closest(paints, t.hex) || 'SW 7006 Extra White'}`;
  const w = WOOD[t.wood] || 'maple';
  if (t.finish === 'stain') return `${w}, stained`;
  return w === 'paint grade MDF' ? 'maple' : w;
}

/* The takeoff for one room. paints: Cabinet Designer's Sherwin-Williams list ([code, name, hex] rows). */
export function toTakeoff(raw, { name = 'Website design', paints = null } = {}) {
  const D = cleanDesign(raw);
  const ws = siteWalls(D);
  if (!ws.length) throw new Bad('The room has no walls.');
  const chain = chainWalls(ws, D.closed), idx = {};
  chain.forEach((c, k) => { idx[c.w.id] = k + 1; });
  const walls = chain.map(c => ({ len: Math.round(c.w.len * 100) / 100, turn: c.turn, openings: [] }));
  // The island line (website D.island), as a free-standing wall facing the wall it runs along.
  let isle = null;
  if (D.island) {
    const { a, b } = D.island, len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len >= 12) {
      let o = a, dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      if (D.island.flip) { o = b; dir = [-dir[0], -dir[1]]; }
      const nn = [-dir[1], dir[0]];
      // The wall it faces: the one its front looks toward, most nearly parallel.
      let best = null;
      chain.forEach((c, k) => {
        const par = Math.abs(c.w.dir[0] * dir[0] + c.w.dir[1] * dir[1]);
        const dist = (o[0] - c.w.a[0]) * c.w.n[0] + (o[1] - c.w.a[1]) * c.w.n[1];
        if (par > 0.9 && dist > 0 && (!best || dist < best.dist)) best = { k, dist, c };
      });
      if (best) {
        const along = (o[0] - best.c.w.a[0]) * best.c.w.dir[0] + (o[1] - best.c.w.a[1]) * best.c.w.dir[1];
        isle = { len: Math.round(len * 100) / 100, island: true, faces: best.k + 1, along: Math.round(along * 100) / 100, distance: Math.round(best.dist * 100) / 100, sameWay: best.c.w.dir[0] * dir[0] + best.c.w.dir[1] * dir[1] > 0 };
        walls.push({ len: isle.len, island: true, faces: isle.faces, along: isle.sameWay ? isle.along : isle.along - isle.len, distance: isle.distance });
      }
    }
  }
  const room = 'Kitchen', rows = [];
  for (const p of D.pieces) {
    const P = PIECE[p.type];
    let wall = p.wall === 'Island' ? (isle ? walls.length : 0) : idx[p.wall] || 0;
    if (!wall) continue;
    const x = p.s;
    // Cabinet Designer runs an island the opposite way to the wall it faces. Island pieces face into the room away
    // from the line (the website's n), so when the website's island runs the same way as that wall they stand on the
    // island's back side (2), which measures from the same end; otherwise on its front (1). Checked on the plan.
    const side = p.wall === 'Island' ? (isle && isle.sameWay ? 2 : 1) : undefined;
    if (P.open) {
      const W = walls[wall - 1]; if (!W || W.island) continue;
      W.openings.push({ kind: P.open, x, width: p.w, height: p.h, elev: P.open === 'window' ? p.elev : 0 });
      continue;
    }
    const base = { room, wall, x, W: p.w, H: p.h, D: p.d, elev: p.elev, ...(side ? { side } : {}) };
    if (P.fix) { rows.push({ ...base, category: 'appliance', lib: P.fix(p.w), product: P.fix(p.w) }); continue; }
    const material = lookWords(D.tones[p.tone], paints);
    if (P.cat === 'filler') { rows.push({ ...base, category: 'filler', product: 'Filler', material }); continue; }
    const lib = P.lib(p.w);
    rows.push({ ...base, category: P.cat, lib, product: lib, material });
    if (P.with) rows.push({ room, wall, x: x + (p.w - P.with.w) / 2, elev: P.with.elev, W: P.with.w, H: P.with.h, category: 'appliance', lib: P.with.fix, product: P.with.fix });
  }
  walls.forEach(w => { if (w.openings && !w.openings.length) delete w.openings; });
  return {
    from: 'bid-reader', native: true, draw: 'exact', job: String(name).replace(/[^\w .,'()-]/g, '').slice(0, 60) || 'Website design',
    rooms: [{ name: room, height: D.height, walls }],
    rows,
    // The door style (bidBrief knows shaker and slab; the rest keep the shop's Shaker bevel) and the main finish.
    brief: { doors: { style: D.style === 'slab' || D.style === 'fluted' ? 'slab' : 'shaker' },
             finish: { kind: D.tones[0].finish === 'paint' ? 'paint' : 'wood', text: lookWords(D.tones[0], paints) } },
  };
}
export { Bad as BadDesign };
