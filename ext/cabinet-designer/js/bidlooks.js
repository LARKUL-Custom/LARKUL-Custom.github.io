/* ---------- What a bid's rows say about looks, tops, backs, curtains and fronts (0.64.336) ---------- */
// Ayden 2026-12-10 (Covered Bridge rev8, built by a chat Claude from the bid): "its missing like everything the wood
// textures, the wood tops, the brass footrail and shelving it built a random hall to the scullery all the curtains are
// gone, he swapped it to faceframe, he got rid of the T&G backs, the pantry drawer design, our dead corner with a corner
// filler, tops arent extending over the panels".
// Root causes on the import side (the reading side is in Bid Reader's rules file):
//   - a row's material reached the import only as one job-wide look (bidFinishLook), so a stained oak hood, oak floating
//     shelves and a walnut-on-ash vanity in a painted job came in painted; rooms painted another color came in the job's;
//   - wood tops the shop makes (butcher block) were dropped, and stone tops by others were drawn as plain quartz;
//   - "T&G back", a curtain in place of doors, a window curtain, U notch slab fronts and fronts dropped to see into the
//     drawer had no import at all, and a hall with no cabinets in it came in as a room of its own;
//   - a bid import started from the open job, so it kept that job's face frame.
// Each pass below works on every bid import, from Bid Reader or a chat Claude's takeoff (Jobs › Import job).
'use strict';

// A bid import starts as the shop's: the open job's construction (face frame) is not the bid's. bidBrief sets what the
// bid names (and notes a face frame or inset it calls for).
function bidJobStart(s) {
  const d = s.job.defaults = s.job.defaults || {};
  d.faceFrame = 'none';
}

/* ----- Legend codes and paint brands ----- */
// "P4" on a row is the color the finish legend gives P4 ("P4 51 Sudbury Yellow"); a brand the legend names once
// (Farrow & Ball) goes with every color in it.
function bidLegend(tk) {
  const b = (tk && tk.brief) || {}, fin = b.finish || {};
  const text = [typeof fin === 'string' ? fin : fin.text, tk && tk.finish, b.notes, b.summary].filter(Boolean).join('; ');
  const map = {};
  text.split(/[;,\n]/).forEach(seg => { const m = seg.trim().match(/^(?:[^:]*:\s*)?\b([PWC]\d{1,2})\b\s*[-:=]?\s*(.{3,60})$/i); if (m) map[m[1].toUpperCase()] = m[2].trim(); });
  const brand = /farrow|\bf\s*&\s*b\b/i.test(text) ? 'F&B' : /benjamin|\bbm\b/i.test(text) ? 'BM' : /sherwin|\bsw\b/i.test(text) ? 'SW' : '';
  return { map, brand };
}
function bidMatWords(m, lg) {
  let t = String(m || '').trim(); if (!t) return '';
  const code = (t.match(/^([PWC]\d{1,2})\b/i) || [])[1];
  if (code && lg.map[code.toUpperCase()] && t.replace(/^[PWC]\d{1,2}\b\W*/i, '').length < 4) t = `${code} ${lg.map[code.toUpperCase()]}`;
  if (lg.brand && !/farrow|\bf\s*&\s*b\b|benjamin|\bbm\b|sherwin|\bsw\b/i.test(t) && !BID_WOOD_TX(t)) t = `${lg.brand} ${t}`;
  return t;
}
// Words that make a material wood (stain, a species, veneer) and not paint.
const BID_WOOD_TX = t => /stain|veneer|\b(?:white|red|rift|aged|rustic)\s+oak\b|\b(?:oak|maple|walnut|cherry|alder|hickory|ash|birch)\b/i.test(t) && !/\bpaint/i.test(t);
// The shop finish for the wood the words name (Rift White Oak for white/aged oak...), or null. Never a new finish.
function bidWoodFinish(text) {
  const t = String(text || '').toLowerCase(), fins = typeof finishList === 'function' ? finishList() : (S.finishes || []);
  const by = re => fins.find(f => re.test(f.name || '') && !/paint|mdf|laminate|melamine/i.test(f.name || ''));
  if (/rustic/.test(t) && /oak/.test(t)) return by(/rustic white oak/i);
  if (/red oak/.test(t)) return by(/red oak/i);
  if (/rift/.test(t) && /oak/.test(t)) return by(/rift white oak/i) || by(/white oak/i);
  // 0.64.375: plain "white oak" (no cut named) is the job's own white oak finish when it has one (Rustic on Argil), else Rift.
  const jf = fins.find(f => f.id === ((S.job || {}).defaults || {}).finish && /white oak/i.test(f.name || ''));
  if (/oak/.test(t)) return jf || by(/rift white oak|white oak/i) || by(/oak/i);
  if (/maple/.test(t)) return by(/maple.*stain|stain.*maple/i) || by(/maple/i);
  const sp = BID_SPECIES.find(s => new RegExp(`\\b${s}\\b`).test(t));
  return sp ? by(new RegExp(`\\b${sp}\\b`, 'i')) : null;
}
const BID_LOOK_KEYS = ['doors', 'drawers', 'finished', 'toe'];
// bidCabOf (a cabinet the bid brought in) lives in bidrules.js, shared by every bid rule.

/* ----- Looks per room and per cabinet from each row's material ----- */
// The job's look is the bid's main finish (bidFinishLook). A room whose cabinets are mostly another color gets that as its
// look; a cabinet that differs from its room (a stained hood, oak floating shelves) gets its own, and a wood one is cut from
// the shop's finish for that wood. Look only, except that wood finish.
function bidRowLooks(rooms, tk, done) {
  const lg = bidLegend(tk), jt = S.job.tex || {}, notes = [];
  let nr = 0, nc = 0;
  const pickOf = m => { const t = bidMatWords(m, lg); return t ? bidFinishPick(t) : ''; };
  rooms.forEach(rm => withRoom(rm, () => {
    const cabs = (rm.cabinets || []).filter(c => bidCabOf(c) && c.bidMat);
    if (!cabs.length) return;
    const n = {}; cabs.forEach(c => { n[c.bidMat] = (n[c.bidMat] || 0) + 1; });
    const main = Object.entries(n).sort((a, b) => b[1] - a[1])[0][0], mp = pickOf(main);
    if (mp && mp !== jt.doors) {
      rm.tex = { ...(rm.tex || {}), ...Object.fromEntries(BID_LOOK_KEYS.map(k => [k, mp])) }; nr++;
      if (BID_WOOD_TX(main)) {
        const f = bidWoodFinish(main);
        if (f) rm.settings = { ...(rm.settings || {}), finish: f.id };
        else notes.push(`${rm.name}: the bid's "${main}" is wood but the shop has no finish for it; pick one in the room's Settings › Finish.`);
      }
    }
    const roomPick = mp || jt.doors || '';
    cabs.forEach(c => {
      if (c.bidMat === main) return;
      let p = pickOf(c.bidMat); if (!p || p === roomPick) return;
      // A T&G wall panel shows the same wood in boards (Aged Oak -> Aged Oak Tongue and Groove).
      if (BID_TG.test(String(c.notes || '').toLowerCase()) && /\.jpg$/i.test(p)) { const tg = p.replace(/\.jpg$/i, ' Tongue and Groove.jpg'); if ((typeof TEXLIB !== 'undefined' ? TEXLIB : []).some(x => 'textures/' + x.p === tg)) p = tg; }
      c.tex = { ...(c.tex || {}), doors: p, drawers: p, finished: p }; nc++;
      if (BID_WOOD_TX(c.bidMat)) { const f = bidWoodFinish(c.bidMat); if (f && f.id !== cabSet(c, 'finish')) c.finish = f.id; }
    });
  }));
  if (nr || nc) done.options.push(`colors and wood from the bid's materials on ${nr} room${nr === 1 ? '' : 's'} and ${nc} cabinet${nc === 1 ? '' : 's'}`);
  notes.forEach(t => done.options.push(t));
}

/* ----- Countertops: the look the bid names, and wood tops the shop makes ----- */
// The countertop picture that fits the words ("C1 Taj Mahal quartzite" -> TajRoyale, "Imperial Danby marble" -> white
// marble, "soapstone" -> gray soapstone, "walnut butcher block" -> walnut), or ''.
const BID_TOP_STOP = new Set(['top', 'tops', 'run', 'wall', 'sink', 'edge', 'honed', 'polished', 'others', 'by', 'east', 'west', 'north', 'south', 'island', 'with', 'the', 'and', 'over', 'corner', 'seating', 'overhang', 'vanity', 'splash', 'cut', 'outs', 'eased', 'ogee', 'bullnose', 'double', 'cm', '2cm', '3cm', 'fabricator', 'station']);
function bidTopTex(text) {
  const t = String(text || '').toLowerCase(), list = (typeof TEXLIB !== 'undefined' && Array.isArray(TEXLIB) ? TEXLIB : []);
  const find = re => list.find(x => re.test(x.p || ''));
  const hit = x => x ? 'textures/' + x.p : '';
  if (/butcher|wood\s*top|end\s*grain/.test(t)) {
    if (/end\s*grain/.test(t)) return hit(find(/^Tops\/Endgrain/i));
    const sp = BID_SPECIES.find(s => new RegExp(`\\b${s}\\b`).test(t));
    if (sp) { const cap = sp[0].toUpperCase() + sp.slice(1); return hit(find(new RegExp(`^Wood/${cap}/${cap}\\.jpg$`)) || find(new RegExp(`^Wood/${cap}/`))); }
    return hit(find(/^Tops\/Butcher Block Top/));
  }
  if (/soapstone/.test(t)) return hit(/black|jet|charcoal|dark/.test(t) && !/gr[ae]y/.test(t) ? find(/^Tops\/1K Black Soapstone/) : find(/^Tops\/1D Gray Soapstone/));
  if (/\btaj\b/.test(t)) return hit(find(/TajRoyale/));
  if (/marble/.test(t) && /danby|carrara|statuario|calacatta|white/.test(t)) return hit(find(/^Tops\/Marble white/));
  // A named color from the brands on file (Caesarstone, Cambria, Corian, Zodiaq...).
  const words = t.split(/[^a-z0-9]+/).filter(w => w.length > 2 && !BID_TOP_STOP.has(w));
  let best = null, bs = 0;
  list.forEach(x => {
    if (!/^Tops\//.test(x.p || '') || /backsplash|tile/i.test(x.p)) return;
    const n = String(x.n || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2);
    const s = n.filter(w => words.includes(w)).length; if (s > bs || (s === bs && s && n.length < best.n)) { bs = s; best = { x, n: n.length }; }
  });
  if (best && bs >= 1 && (bs >= 2 || best.n === 1)) return hit(best.x);
  if (/marble/.test(t)) return hit(find(/^Tops\/Marble white/));
  if (/granite/.test(t)) return hit(find(/^Tops\/Granite Grey/));
  return '';
}
// The shop countertop for a wood top the bid has us make: the butcher block of that wood (made once per job from the
// shop's butcher block, so its price follows the wood: Edit prices › Countertops), endgrain, else butcher block.
function bidWoodTopTpl(text) {
  const t = String(text || '').toLowerCase(), tops = S.countertops || [];
  if (/end\s*grain/.test(t)) return tops.find(x => /end ?grain/i.test(x.name || '')) || null;
  const base = tops.find(x => x.id === 'top-butcher') || tops.find(x => /butcher/i.test(x.name || '') && !/end ?grain/i.test(x.name || ''));
  if (!base) return null;
  const sp = BID_SPECIES.find(s => new RegExp(`\\b${s}\\b`).test(t));
  if (!sp || new RegExp(`\\b${sp}\\b`, 'i').test(base.name || '')) return base;
  const name = `${sp[0].toUpperCase() + sp.slice(1)} butcher block`;
  let tp = tops.find(x => (x.name || '').toLowerCase() === name.toLowerCase());
  if (!tp) { tp = { ...JSON.parse(JSON.stringify(base)), id: uid('top'), name }; tops.push(tp); }
  return tp;
}

/* ----- T&G backs ----- */
// "T&G back" on a cabinet row (open shelving with a tongue and groove back) is the shop's T&G back sheet (0.64.325).
function bidTGBacks(rooms, done) {
  let n = 0;
  rooms.forEach(rm => (rm.cabinets || []).forEach(c => {
    if (!bidCabOf(c) || c.backMat) return;
    const t = `${c.notes || ''} ${c.name || ''}`.toLowerCase();
    if (BID_TG.test(t) && /\bbacks?\b(?!\s*splash)/.test(t)) { c.backMat = ensureTGBack(); n++; }
  }));
  if (n) done.options.push(`T&G backs on ${n} cabinet${n === 1 ? '' : 's'} (Interior › Back)`);
}

/* ----- Curtains ----- */
// A cabinet the bid says has a curtain in place of doors comes in open with a cupboard curtain on its front; a curtain
// the bid puts on a window is a curtain pair over it (2" past each side and above, 3" off the wall).
function bidCurtains(rooms, tk, done) {
  if (typeof fixtNew !== 'function') return;
  let nc = 0, nw = 0;
  const key = s => String(s || '').trim().toLowerCase();
  rooms.forEach(rm => withRoom(rm, () => {
    rm.fixtures = rm.fixtures || [];
    (rm.cabinets || []).forEach(c => {
      const t = String(c.notes || '').toLowerCase();
      if (!bidCabOf(c) || !/curtain|skirt(?!\s*board)/.test(t) || /curtain\s+(?:rod|light)/.test(t) || !Array.isArray(c.rows)) return;
      if (!/\b(?:no|without)\s+doors?\b|in\s+place\s+of\s+(?:the\s+)?doors?|instead\s+of\s+doors?|open\s+front|curtain\s+(?:panel\s+)?under|cupboard\s+curtain|sink\s+curtain/.test(t)) return;
      c.rows.forEach(r => { if (r.type === 'door') { r.type = 'open'; delete r.hinge; } });
      const f = fixtNew('cu-cupboard'); if (!f) return;
      const toe = c.elev > 0 ? 0 : +((S.job.params || {}).toeKickHeight) || 4.5, apron = /apron|farm/.test(`${t} ${c.libId || ''} ${c.name || ''}`) ? 8 : 1.5;
      Object.assign(f, { name: 'Cupboard curtain (from the bid)', wall: c.wall, side: c.side, off: c.off, w: c.w, elev: r3(c.elev + toe), h: r3(Math.max(6, c.h - toe - apron)), out: r3(c.d + 0.875) });
      if (/stripe|ticking/.test(t)) f.pattern = 'ticking';
      rm.fixtures.push(f); nc++;
    });
    const rows = (tk.rows || []).filter(r => key(r.room || 'Room') === key(rm.name) && /curtain|drape/.test(bidTx(r)) && !/cupboard|sink|under|in place of doors/.test(bidTx(r)));
    const wins = rm.fixtures.filter(f => f.kind === 'window');
    const want = new Set();
    wins.forEach(w => { if (/curtain|drape/i.test(w.name || '')) want.add(w); });
    rows.forEach(r => { const on = wins.filter(w => !(r.wall > 0) || w.wall === (rm.walls[(+r.wall || 1) - 1] || {}).id); if (on.length) want.add(on[0]); });
    want.forEach(w => {
      if (rm.fixtures.some(f => f.kind === 'curtain' && f.wall === w.wall && Math.abs(f.off - (w.off - 2)) < 6)) return;
      const f = fixtNew('cu-pair'); if (!f) return;
      Object.assign(f, { name: 'Window curtains (from the bid)', wall: w.wall, side: w.side, off: r3(w.off - 2), w: r3(w.w + 4), elev: w.elev, h: r3(w.h + 2), out: 3 });
      const t = rows.map(bidTx).join(' ') + ' ' + (w.name || '').toLowerCase();
      if (/floral|flower/.test(t)) f.pattern = 'floral'; else if (/stripe|ticking/.test(t)) f.pattern = 'ticking';
      rm.fixtures.push(f); nw++;
    });
  }));
  if (nc) done.options.push(`${nc} cupboard curtain${nc === 1 ? '' : 's'} in place of doors, as the bid says`);
  if (nw) done.options.push(`curtains on ${nw} window${nw === 1 ? '' : 's'}, as the bid says`);
}

/* ----- U notch fronts are slab, and fronts dropped to see into the drawer ----- */
// A U finger notch is cut into a slab front (Covered Bridge pantry, Ayden 2026-12-04): notch fronts are the shop's slab
// style in the room's finish unless the notes name another style. "Fronts dropped 2in" lowers each drawer front 2" (row
// drop, the box tops out under it).
function bidNotchFronts(rooms, done) {
  const lib = typeof jobDoorLib === 'function' ? jobDoorLib() : '';
  const slabs = (S.doorStyles || []).filter(x => x.type === 'slab' && (!x.design || x.design === 'none'));
  const slab = slabs.find(x => (x.lib || '') === (lib || '')) || slabs[0];
  let n = 0, nd = 0;
  rooms.forEach(rm => (rm.cabinets || []).forEach(c => {
    if (!bidCabOf(c) || !Array.isArray(c.rows)) return;
    const t = String(c.notes || '').toLowerCase();
    const notch = /\bu[\s-]?notch|finger[\s-]*notch/.test(t) && !/shaker|5[\s-]?piece|raised/.test(t);
    const dm = t.match(/(?:fronts?\s+)?dropped\s+(\d+(?:\.\d+)?)\s*(?:"|in\b|inch)|(\d+(?:\.\d+)?)\s*(?:"|in\b|inch)\s*drop(?:ped)?\b/);
    const drop = dm ? +(dm[1] || dm[2]) : 0;
    let hit = false;
    c.rows.forEach(r => {
      if (r.type !== 'drawer' && r.type !== 'door') return;
      if (notch && slab && !r.style) { r.style = slab.id; hit = true; }
      if (drop > 0 && drop <= 4 && r.type === 'drawer' && !(+r.drop > 0)) { r.drop = drop; nd++; }
    });
    if (hit) n++;
  }));
  if (n) done.options.push(`${n} cabinet${n === 1 ? '' : 's'} with U notch fronts made slab (${slab.name})`);
  if (nd) done.options.push(`${nd} drawer front${nd === 1 ? '' : 's'} dropped to see into the drawer, as the bid says`);
}

/* ----- A hall with nothing in it is not a room ----- */
// A pass-through (hall, passage, vestibule) the bid drew as a room with no cabinets: its doorways join the rooms on each
// side of it and it is left out (no lights, no walls to price).
function bidPassRooms(rooms, done) {
  const key = s => String(s || '').trim().toLowerCase();
  const gone = [];
  rooms.slice().forEach(rm => {
    if (rooms.length < 3 || (rm.cabinets || []).length || (rm.genTops || []).length) return;
    const ways = (rm.fixtures || []).filter(f => (f.kind === 'door' || f.kind === 'opening') && f.bidLeads);
    const other = (rm.fixtures || []).filter(f => !['door', 'opening', 'window', 'light', 'can'].includes(f.kind));
    if (ways.length !== 2 || other.length || !/hall|passage|corridor|vestibule|walkway|connector|joins/i.test(rm.name || '')) return;
    const [a, b] = ways.map(f => rooms.find(r => key(r.name) === key(f.bidLeads)));
    if (!a || !b || a === b) return;
    [[a, b], [b, a]].forEach(([x, y]) => (x.fixtures || []).forEach(f => { if (key(f.bidLeads) === key(rm.name)) f.bidLeads = y.name; }));
    rooms.splice(rooms.indexOf(rm), 1); gone.push(rm.name);
  });
  if (gone.length) done.options.push(`left out ${gone.map(n => `"${n}"`).join(', ')}: no cabinets, its doorways join the rooms on each side`);
}
