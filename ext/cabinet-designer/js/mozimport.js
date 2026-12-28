// Mozaik import: reads a Mozaik job (zipped job folder, .moz room files or Mozaik XML) into a new job.
// Rooms, walls and cabinets with their sizes come across. Each product is matched by its Mozaik name and type (0.61.0);
// one with no match is listed after the import, never swapped for whatever library product is closest in size.
'use strict';

/* ---------- Zip reading (stored or deflated entries) ---------- */
async function unzipTexts(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), out = [];
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('the zip file is damaged');
  let p = v.getUint32(e + 16, true);
  const n = v.getUint16(e + 10, true), dec = new TextDecoder();
  for (let k = 0; k < n && v.getUint32(p, true) === 0x02014b50; k++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (name.endsWith('/')) continue;
    const start = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = u8.subarray(start, start + size);
    let data = null;
    if (method === 0) data = raw;
    else if (method === 8 && typeof DecompressionStream === 'function') {
      try { data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } catch (_) { data = null; }
    }
    if (data) out.push({ name, data });
  }
  return out;
}
const isZip = u8 => u8.length > 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04;
function bytesText(u8) {
  if (u8[0] === 0xff && u8[1] === 0xfe) return new TextDecoder('utf-16le').decode(u8);
  if (u8[0] === 0xfe && u8[1] === 0xff) return new TextDecoder('utf-16be').decode(u8);
  return new TextDecoder().decode(u8);
}
// Every text file in what was picked, unzipping job folders (and zips inside them).
async function mozTexts(files) {
  const out = [];
  const add = async (name, u8, depth) => {
    if (isZip(u8)) { if (depth < 3) for (const f of await unzipTexts(u8.slice().buffer)) await add(f.name, f.data, depth + 1); return; }
    const t = bytesText(u8);
    if (t.indexOf('<') >= 0 && !/\.(png|jpe?g|gif|bmp|pdf|dll|exe|json)$/i.test(name)) out.push({ name, text: t });
  };
  for (const f of files) await add(f.name, new Uint8Array(await f.arrayBuffer()), 0);
  // A Mozaik job folder keeps each room in RoomN.des, with .bak and .sbk backups beside it.
  const rooms = out.filter(f => /\.(des|moz)$/i.test(f.name));
  return rooms.length ? rooms.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) : out.filter(f => !/\.(bak|sbk|dat)$/i.test(f.name));
}

// Product names in Ayden's 2026 Larkul Mozaik library by type (from its Library.ndx), so imported cabinets get the right type.
const MOZ_LIB_CATS = {"Base": ["(J) Left Base End", "(J) Right Base End", "(R)Arched End Panel Wide", "1 Drawer", "2 drawer", "3 Drawer Bank 1-2", "3 Drawer Equal", "4 Drawer Bank 1-3", "4 Drawer Equal", "45 Susan Cabinet", "4Drawer Bank 3-1", "90 Susan Cabinet", "ADA Sink", "ADA Vanity", "AppliedBarPanel", "Apron Sink Base", "Apron Sink Front", "BF 45 Outside Crnr", "BF Corner", "BF3 Return Left", "BF3 Return Right", "Base End Panel", "Base Filler 3 (Left)", "Base Filler 3 (Right)", "Base Panel Back (1_4)", "Base Panel Back (3_4)", "Base trash can", "Bench", "Blind Base W_Unit Left", "Blind Corner Left", "Blind Corner Right", "Blind corner W_unit  Right", "Blind(R)  Corner Sink", "Blink(L) Corner Sink", "Cooktop with Drawers", "Corner Sink", "Desk Drawer", "Drawer Front Sink", "Drawer Sink", "Floating vanity", "Full Height Doors Sink", "Full Heigth Pair door", "Full Heigth Single door", "Inset Vanity", "Island End Panel", "Left Applied Door", "Left BEP", "Left End Panel", "Microwave drawer", "Pair Door - Single Drawer", "Pair Door-Pair Drawer", "Right Applied Door", "Right BEP", "Right End Panel", "Single Door", "Single Door Sink", "Solid Wood (J)Panel Left", "Stove Panel", "Tip out Sink Bace", "ToeValance1", "ToeValance2", "VEP-Left", "VEP-Right", "Van-Applied-Dr-Left", "Van-Applied-Dr-Right", "Vanity Base", "Vanity Combo", "Vanity Combo Left", "Vanity ComboRight", "Vanity Drawer Bank", "Vanity Filler", "Vanity Sink Base", "Wood Box Panel (R)", "Wood Box Panel(L)", "Wood Box Panel(R)", "X_Bar Panel", "big base end", "file drawer", "open base"], "Wall": ["24 Deep Fridge", "Angled", "Angled Soffit", "Arch Front Hood", "Arched", "CNC Front Angle Hood", "CNC Taper Hood", "Countertop Panel(R)", "Hood 3", "Island Upper", "Left Filler Box", "Left Wall Filler", "Microwave Upper", "Microwave Upper Open", "Open Shelves", "Parade Hood", "Range Hood - Compound Curve Step", "Right Filler Box", "Right Wall Filler", "Split Box hood", "Straight", "Tall Wall Double door", "Tall Wall Single Door", "Traditional", "WEP - Left", "WEP - Right", "WF 45 Outside Corner", "WF Corner", "WF2 Return Left", "WF2 Return Right", "Wall 45 Corner", "Wall 90 Corner", "Wall Blind Left", "Wall Blind Right", "Wall End Panel", "Wall Filler", "Wall Pair Door", "Wall Right Applied Dr", "Wall Single Door", "Wall with Bottom Rail", "Wall with Top Rail", "Wall-Left Applied Dr"], "Tall": ["1.25 Left TF", "1.25 Right TF", "TEP Live Edge - Right", "TEP Live Edge- left", "TEP-Left", "TEP-Right", "TWall Pair Door", "TWall Single Door", "Tall -Left Applied Dr", "Tall 12in open", "Tall Blind Left", "Tall Corner 45", "Tall Double Oven", "Tall Pair Doors", "Tall Single Doors", "Tall Single Oven", "Tall-Right Applied Dr"]};

/* ---------- Reading Mozaik room files ---------- */
// A room file is a version line, then <Room Name=...> with <Walls><Wall PosX PosY Ang Len Thickness Height/>
// Which end of a 45° or 90° corner sits in the room's corner: the end whose back is nearest another wall
// (L = its left end as you face it). Null when neither end is near one.
function mozCornerSide(c, walls = S.walls) {
  const w = walls.find(o => o.id === c.wall); if (!w) return null;
  const g = wg(w), f = w.thick / 2;
  const gap = a => { const P = wallPt(w, g, c.side, a, f); return Math.min(Infinity, ...walls.filter(o => o.id !== w.id).map(o => segDist(P, o).d - o.thick / 2)); };
  const lo = gap(c.off), hi = gap(c.off + c.w), near = Math.min(lo, hi);
  if (near > 3 || Math.abs(lo - hi) < 1) return null;
  // On the front side of a wall the cabinet's left is its low end along the wall; on the back side it is the high end.
  return (lo < hi) === (c.side === 1) ? 'L' : 'R';
}
// and <Products><Product ProdName Width Height Depth X Elev Outset Wall="2_1"/>. Everything is in millimetres,
// Y points up, X on a product runs along its wall from the wall's start, and cabinets sit to the right of the
// wall's direction.
const mzNum = (el, k) => { const v = parseFloat(el.getAttribute(k)); return isFinite(v) ? v : NaN; };
function parseMozXml(text) {
  const i = text.indexOf('<'); if (i < 0) return null;
  const doc = new DOMParser().parseFromString(text.slice(i), 'application/xml');
  return doc.getElementsByTagName('parsererror').length ? null : doc;
}
const kids = (el, tag) => el ? [...el.children].filter(x => x.tagName === tag) : [];
function readMozRoom(el, fallbackName) {
  const walls = kids(el.querySelector(':scope > Walls'), 'Wall').map(x => ({
    x: mzNum(x, 'PosX') || 0, y: mzNum(x, 'PosY') || 0, len: mzNum(x, 'Len'), ang: mzNum(x, 'Ang') || 0,
    thick: mzNum(x, 'Thickness'), height: mzNum(x, 'Height'), hidden: x.getAttribute('Invisible') === 'True',
  })).filter(w => w.len > 0);
  const prods = kids(el.querySelector(':scope > Products'), 'Product').map(x => {
    const t = x.querySelector(':scope > ProductType');
    // 0.64.3: the face's sections (FrontFace > Section, by ID). A section's A or C side of type F is a false front (the sink
    // base's top "drawer"), and PullDelA/C = 1 is a pull Mozaik took off. Only read when the product has one front face.
    const ffs = x.getElementsByTagName('FrontFace'), secs = {};
    if (ffs.length === 1) [...ffs[0].getElementsByTagName('Section')].forEach(q => { secs[q.getAttribute('ID')] = q; });
    return {
      el: x,
      name: x.getAttribute('ProdName') || x.getAttribute('Name') || '', desc: x.getAttribute('ProductDesc') || '',
      w: mzNum(x, 'Width'), h: mzNum(x, 'Height'), d: mzNum(x, 'Depth'), x: mzNum(x, 'X') || 0, y: mzNum(x, 'Y'),
      elev: mzNum(x, 'Elev') || 0, outset: mzNum(x, 'Outset') || 0, rot: mzNum(x, 'Rot') || 0,
      // Wall="3_1": wall 3, front side; "_2" is the back of the wall (an island back or the room behind).
      wall: parseInt(x.getAttribute('Wall'), 10) || 0, back: /_2$/.test(x.getAttribute('Wall') || ''),
      // ProductType SubType 1 base, 2 wall, 3 tall; SubSubType 7 filler, 9 end panel or applied door.
      type: t ? +t.getAttribute('SubType') : NaN, sub: t ? +t.getAttribute('SubSubType') : NaN, num: +x.getAttribute('CabNo') || 0,
      // Inserts placed in the cabinet's openings (graphic-only ones like an oven picture are left out).
      // 0.63.19: which ends Mozaik built finished ("Fin End (L)") or unfinished ("UnFin End (R)").
      // 0.63.30: how far a panel product's own end part reaches in front of the product (Mozaik brings a tall end panel
      // out to the door faces, 21.8 mm on Argil). The part stands on edge (A1 -90): A2 0 runs from Y back, A2 180 ends at Y.
      fwd: [...x.getElementsByTagName('CabProdPart')].filter(q => /^(Un)?Fin End \(/i.test(q.getAttribute('Name') || '') && Math.abs(mzNum(q, 'A1') + 90) < 1).reduce((m, q) => { const y = mzNum(q, 'Y'), w = mzNum(q, 'W'); if (!isFinite(y) || !isFinite(w)) return m; const f = Math.abs(mzNum(q, 'A2') - 180) < 1 ? y - w : y; return Math.max(m, -f); }, 0),
      ends: [...x.getElementsByTagName('CabProdPart')].reduce((o, q) => { const m = /^(Un)?Fin End \(([LR])\)/i.exec(q.getAttribute('Name') || ''); if (m) o[m[2].toUpperCase()] = m[1] ? 'unfin' : 'fin'; return o; }, {}),
      // 0.64.357: how many adjustable shelves Mozaik built in it (parts named Shelf; F.Shelf is a fixed one).
      shelves: [...x.getElementsByTagName('CabProdPart')].filter(q => /^shelf$/i.test((q.getAttribute('Name') || '').trim())).length,
      // 0.64.357: Mozaik's finished panels standing on the face (FinExterior, in the front plane), where it drew one leaf of a
      // pair of doors as a panel (mozPairPanel). x from the cabinet's left, z up from its bottom, mm.
      facePanels: [...x.getElementsByTagName('CabProdPart')].filter(q => /^finexterior$/i.test(q.getAttribute('Type') || '') && Math.abs(mzNum(q, 'Y') || 0) < 5 && Math.abs(mzNum(q, 'A1') + 90) < 1 && Math.abs(mzNum(q, 'A2') - 90) < 1)
        .map(q => ({ x: mzNum(q, 'X') - mzNum(q, 'W'), w: mzNum(q, 'W'), z: mzNum(q, 'Z') || 0, h: mzNum(q, 'L') })).filter(q => q.w > 0 && q.h > 0),
      inserts: [...x.getElementsByTagName('*')].filter(e => /^Insert[ABC]$/.test(e.tagName) && e.getAttribute('GraphicOnly') !== 'True').map(e => e.getAttribute('Name') || ''),
      // 0.64.343 (Ayden 2026-12-11, Argil: "it didnt follow the plumbing drawers"): Mozaik's U-shaped drawer boxes
      // ("Ushape 1 563H") with the notch for the drain, read off their parts (mozPlumb).
      plumbs: [...x.getElementsByTagName('ProductDrawer')].filter(d => /u ?shape/i.test(d.getAttribute('DrawerBoxStyle') || '')).map(mozPlumb).filter(Boolean),
      // 0.64.343 (Ayden 2026-12-11, Argil open base #204): roll-out trays (a ProductDrawer that IsTray, no front) and roll-out
      // shelves Mozaik built in the openings, each where Mozaik put it (BottomZ up from the cabinet bottom, mm).
      rollouts: [...[...x.getElementsByTagName('ProductDrawer')].filter(d => d.getAttribute('IsTray') === 'True').map(d => ({ type: 'rotray', z: mzNum(d, 'BottomZ'), h: mzNum(d, 'H') })),
        ...[...x.getElementsByTagName('ProductRolloutShelf')].map(d => ({ type: 'roshelf', z: mzNum(d, 'BottomZ'), h: mzNum(d, 'H') }))].filter(r => isFinite(r.z)),
      // Every door and drawer front with its spot on the cabinet face (Z up from the cabinet bottom).
      fronts: [...x.getElementsByTagName('ProductDoor'), ...x.getElementsByTagName('DrawerFront')].map(f => ({
        type: f.tagName === 'DrawerFront' || f.getAttribute('IsDrawerFront') === 'True' ? 'drawer' : 'door',
        ...(q => { const ac = f.getAttribute('SectAC'); return q && /^[AC]$/.test(ac || '') && q.getAttribute(ac + 'oType') === 'F' ? { fals: true, noPull: q.getAttribute('PullDel' + ac) === '1' } : {}; })(secs[f.getAttribute('SectIdx')]),
        // 0.64.339: a drawer front on "No Guide" has no runners of its own (it rides an insert's frame, a trash pull-out).
        ...(q => { const ac = f.getAttribute('SectAC'); return q && /^[AC]$/.test(ac || '') && /no guide/i.test(q.getAttribute('Guide' + ac) || '') ? { noGuide: true } : {}; })(secs[f.getAttribute('SectIdx')]),
        // 0.64.503: a door with its hinges taken off (HngDel) is Mozaik's trash base front: fastened to the pull-out (mozRide).
        ...(q => { const ac = f.getAttribute('SectAC'); return q && /^[AC]$/.test(ac || '') && q.getAttribute('HngDel' + ac) === '1' ? { noHinge: true } : {}; })(secs[f.getAttribute('SectIdx')]),
        w: mzNum(f, 'W'), h: mzNum(f, 'H'), x: mzNum(f, 'X') || 0, y: mzNum(f, 'Y') || 0, z: mzNum(f, 'Z') || 0, face: f.getAttribute('FaceIdx') || '', hinge: (f.getAttribute('HingeEdge') || '')[0] || '', style: f.getAttribute('DoorStyle') || '',
      })).filter(f => f.w > 0 && f.h > 0),
    };
  }).filter(p => p.w > 0 && p.h > 0 && p.d > 0);
  // Appliances and sinks (Appls, Wall="2_1" like products) and wall openings and windows (Fixts, Wall="1").
  const fx = (x, src) => ({ src, name: x.getAttribute('Name') || '', type: +x.getAttribute('Type') || 0, wall: parseInt(x.getAttribute('Wall'), 10) || 0, back: /_2$/.test(x.getAttribute('Wall') || ''),
    w: mzNum(x, 'Width'), h: mzNum(x, 'Height'), d: mzNum(x, 'Depth') || 0, x: mzNum(x, 'X') || 0, elev: mzNum(x, 'Elev') || 0 });
  const appls = [...kids(el.querySelector(':scope > Appls'), 'Appl').map(x => fx(x, 'appl')), ...kids(el.querySelector(':scope > Fixts'), 'Fixt').map(x => fx(x, 'fixt'))].filter(a => a.w > 0 && a.h > 0);
  const set = el.querySelector(':scope > RoomSet'), hwNames = {}, mats = {};
  if (set) [['slide', 'DrawerGuide'], ['hinge', 'BaseHinges'], ['pull', 'BasePulls']].forEach(([k, a]) => { const v = set.getAttribute(a); if (v) hwNames[k] = v; });
  // 0.61.0: the room's Mozaik materials. Material template by category (1 doors and finished parts, 2 drawer boxes, 3 cabinet,
  // 4 countertop), the top's colour, and the door style (NonColumnBaseDoor, e.g. "Shaker 60 (SP)").
  if (set) {
    [...set.getElementsByTagName('BaseMatTempSel')].forEach(b => {
      const t = b.getElementsByTagName('MaterialTemplateSelection')[0], n = t && t.getAttribute('MissingTemplateName'); if (!n) return;
      const k = { 1: 'finish', 2: 'drawer', 3: 'cabinet', 4: 'top' }[b.getAttribute('CategoryId')]; if (k && !mats[k]) mats[k] = n;
      if (k === 'top') { const tx = [...t.getElementsByTagName('TextureIdOverrideByPartType')].find(x => x.getAttribute('PartType') === 'COUNTERTOP'); if (tx && tx.getAttribute('MissingTextureName')) mats.topColor = tx.getAttribute('MissingTextureName'); }
    });
    const ds = set.getAttribute('NonColumnBaseDoor'); if (ds) mats.door = ds;
  }
  // Room quantity (Mozaik's Quan): the same room built that many times.
  const qty = Math.max(1, Math.round(+el.getAttribute('Quan') || +el.getAttribute('Quantity') || 1));
  // Mozaik's room countertop settings (mm): thickness, front and end overlay, backsplash height.
  const rp = el.querySelector(':scope > RoomParms'), ct = rp ? { thick: mzNum(rp, 'CT_Thick'), front: mzNum(rp, 'CT_FrOLay'), end: mzNum(rp, 'CT_FEOlay'), splash: mzNum(rp, 'CT_Splash') } : null;
  // 0.64.337: Mozaik's molding runs (Type 2 = crown/top molding, Type 5 = baseboard). Elev is the molding's bottom,
  // ShapeW its height, ShapeThick its projection; two at different heights over the same cabinets are tiers.
  const molds = kids(el.querySelector(':scope > Moldings'), 'Molding').map(x => {
    const sh = x.querySelector(':scope > MoldShapeXml'), pts = sh ? kids(sh, 'ShapePoint') : [], name = (sh && sh.getAttribute('Name')) || '';
    return { type: +x.getAttribute('Type') || 0, elev: mzNum(x, 'Elev') || 0, h: mzNum(x, 'ShapeW'), d: mzNum(x, 'ShapeThick'), shape: name, flat: /flat/i.test(name) || (pts.length === 4 && pts.every(q => !+q.getAttribute('PtType'))) };
  }).filter(m => m.h > 0 && m.d > 0);
  return { name: el.getAttribute('Name') || fallbackName, walls, prods, appls, hwNames, mats, qty, ct, molds };
}
function readMozaik(texts) {
  const rooms = []; let jobName = '';
  texts.forEach(({ name, text }) => {
    const doc = parseMozXml(text); if (!doc) return;
    const parts = name.split('/'); if (!jobName && parts.length > 1) jobName = parts[parts.length - 2];
    const roomEls = doc.documentElement.tagName === 'Room' ? [doc.documentElement] : [...doc.getElementsByTagName('Room')];
    roomEls.forEach(el => { const r = readMozRoom(el, parts[parts.length - 1].replace(/\.[^.]+$/, '')); if (r.walls.length || r.prods.length) rooms.push(r); });
  });
  return { rooms, jobName };
}

/* ---------- Turning it into Cabinet Designer rooms ---------- */
// Sizes decide the units: Mozaik files hold millimetres, and no cabinet is over 80" in any size.
function mozScale(rooms) {
  const v = rooms.flatMap(r => r.prods.flatMap(p => [p.w, p.h])).sort((a, b) => a - b);
  const l = rooms.flatMap(r => r.walls.map(w => w.len)).sort((a, b) => a - b);
  if (v.length) return v[v.length >> 1] > 80 ? 1 / 25.4 : 1;
  return l.length && l[l.length >> 1] > 600 ? 1 / 25.4 : 1;
}
const isFiller = p => /filler/i.test(p.name + ' ' + p.desc) || p.sub === 7;
// Mozaik's short names for end panels: TEP (tall), BEP (base), VEP (vanity), WEP (wall), as in "TEP-Left" or "Left BEP".
const EP_SHORT = { T: 'Tall', B: 'Base', V: 'Vanity', W: 'Wall' };
const EP_RE = /^(?:(left|right)[\s_-]*)?([TBVW])EP\b(?:[\s_-]*(live edge))?[\s_-]*(left|right)?\s*$/i;
// "TEP-Left" -> "Tall End Panel Left" (Ayden 2026-11-24: "just call them tall end panel"); other names stay as they are.
function epName(n) {
  const m = EP_RE.exec(String(n || '').trim()); if (!m) return n;
  const side = (m[1] || m[4] || '').toLowerCase();
  return `${EP_SHORT[m[2].toUpperCase()]} End Panel${m[3] ? ' Live Edge' : ''}${side ? ' ' + side[0].toUpperCase() + side.slice(1) : ''}`;
}
// 0.63.30 (Ayden 2026-11-24: Mozaik's panels between the talls and the fridge are "as deep as our doors so like 24.875 so
// they lined up with the doors"): a standalone end panel comes in that much deeper, to the nearest 1/16".
const panelFwd = p => { const f = (p.fwd || 0) * (p.d0 > 0 && p.d > 0 ? p.d / p.d0 : 1); return f > 0.05 && f < 3 ? Math.round(f * 16) / 16 : 0; };
const isEndPanel = p => /end panel/i.test(p.name + ' ' + p.desc) || EP_RE.test(String(p.name || '').trim()) || p.sub === 9;
// How deep a Mozaik end panel stands, front to back: its depth plus the part of its end Mozaik brought out to the
// doors (panelFwd), or its width when it was drawn turned (a panel product laid along the wall).
const mozPanelDepth = p => p.d > 3 ? r3(p.d + panelFwd(p)) : p.w > 3 ? p.w : 0;
// 0.64.333 (Ayden 2026-12-11, Argil laundry: "make that pocket door system work again"): Mozaik has no pocket doors, so
// Ayden draws each pocket as a narrow box with no fronts carrying the door system as an insert ("Hawa Door System").
const POCKET_SYS_RE = /hawa|pocket|revego|concepta|door system/i;
const mozPocketHousing = p => !p.fronts.length && p.type === 3 && p.inserts.some(n => POCKET_SYS_RE.test(n));
// Two pocket housings on the same wall, at the same height, with the opening between them: one pair of Pocket Doors
// (made product, madeprod.js) across the housings and the opening, each door sliding back into its housing. The housings
// themselves are only the space the doors slide into (Mozaik builds no parts for them), so they are not drawn; each
// door's pocket is its housing's width and reaches back to the housing's back. A housing with no partner is listed.
function mozPocketDoors(rm, housings, put, flag) {
  const lib = typeof libItem === 'function' && libItem('made-pocketdoors');
  const left = [...housings].sort((a, b) => a.at.off - b.at.off);
  while (left.length) {
    const A = left.shift(), i = left.findIndex(B => B.at.wall === A.at.wall && B.at.side === A.at.side && Math.abs(B.p.elev - A.p.elev) < 1 && Math.abs(B.p.h - A.p.h) < 1 && B.at.off - (A.at.off + A.p.w) >= 12);
    if (i < 0 || !lib) { flag(A.p, 'pocket door box with no partner; add Pocket Doors by hand'); continue; }
    const B = left.splice(i, 1)[0], at = A.at, off0 = at.off, off1 = B.at.off + B.p.w, h = A.p.h, elev = A.p.elev;
    // The system the housings carry (Hawa, REVEGO...) becomes the doors' system, priced on its own hardware line.
    const sysN = [A, B].flatMap(q => q.p.inserts).find(n => POCKET_SYS_RE.test(n)) || '', sys = /hawa/i.test(sysN) ? 'hawa' : 'revego';
    // The doors stand in front of everything they cover (the panels and shelves between the housings), as pocketDoorsSync does.
    const front = Math.max(0, ...rm.cabinets.filter(k => k.wall === at.wall && k.side === at.side && Math.min(k.off + k.w, off1) - Math.max(k.off, off0) > 0.01 && (k.elev || 0) < elev + h - 0.01 && (k.elev || 0) + k.h > elev + 0.01).map(k => r3((k.outset || 0) + k.d)));
    const back = r3(front - Math.min(A.p.outset || 0, B.p.outset || 0));
    // When the housings stand in front of everything, the doors stand at their front.
    const out = front || r3(Math.max((A.p.outset || 0) + A.p.d, (B.p.outset || 0) + B.p.d));
    put(lib, { name: 'Pocket Doors', w: r3(off1 - off0), h, d: lib.d, elev, outset: out }, at, { outset: out, mp: { ...clone(lib.mp || {}), n: 2, slotL: A.p.w, slotR: B.p.w, sys, back: front ? back : r3(out - Math.min(A.p.outset || 0, B.p.outset || 0)), front: 'auto' } });
  }
}
function mozCat(p) {
  const known = Object.keys(MOZ_LIB_CATS).find(k => MOZ_LIB_CATS[k].includes(p.name.trim()));
  if (known) return known;
  if (p.type === 1 || p.type === 2 || p.type === 3) return ['Base', 'Wall', 'Tall'][p.type - 1];
  const n = (p.name + ' ' + p.desc).toLowerCase();
  if (/\b(upper|wall (single|pair|cab|corner|blind|with|end|filler)|uppers)/.test(n)) return 'Wall';
  if (/\b(tall|pantry|oven|utility|linen|broom)\b/.test(n) || p.h >= 66) return 'Tall';
  if (p.elev >= 40) return 'Wall';
  return 'Base';
}
// 0.61.0 (Ayden 2026-11-23: closet hang units came in as range hoods, a cooktop base as a sink base): the library product for a
// Mozaik cabinet, by name and type only. The same name first; then the shop's standard cabinet for what the Mozaik name
// says (door, drawer, sink, blind, open, oven...). Size never picks the product, and a hood, filler, mantel, shelf or
// shop-made piece only matches its own name. null = no match: the product is listed after the import, not swapped.
const MOZ_STD = { Base: ['b-1d1dr', 'b-2d1dr', 'b-3dr', 'b-sink', 'b-blind', 'b-corner45', 'b-corner90', 'b-open-shelf', 'b-mw-drawer', 'b-vanity-legs', 'b-vanity-legs-sink'],
  Wall: ['w-1d', 'w-2d', 'w-blind', 'w-corner45', 'w-corner90', 'w-open-shelf', 'w-mw-shelf', 'w-mw-upper', 'w-hood'], Tall: ['t-pantry', 't-open-pantry'] };
// Bid Reader rows (codes like B24 and a description) keep the word-and-width pick they always had; their products are
// chosen by Bid Reader's own plan first.
function bidNearLib(p, cat) {
  const cornerOk = /blind|susan|corner/i.test(p.name || '') && !/^(bf|wf)\d*\b/i.test(p.name || '');
  const libs = S.library.filter(l => l.cat === cat && !l.made && (cornerOk || !l.corner)); if (!libs.length) return S.library[0];
  const words = s => new Set(s.toLowerCase().replace(/(\d)\s*(drw|drawers?)\b/g, '$1drawer').replace(/(\d)\s*(dr|doors?)\b/g, '$1door').split(/[^a-z0-9]+/).filter(Boolean));
  const pw = words(p.name + ' ' + (typeof bidNoEndWords === 'function' ? bidNoEndWords(p.desc) : p.desc));
  const score = l => { let s = 0; words(l.name).forEach(x => { if (pw.has(x)) s += /\d/.test(x) ? 3 : 1; }); return s - Math.abs(l.w - p.w) / 100; };
  return libs.reduce((a, b) => score(b) > score(a) ? b : a);
}
function mozPick(p, cat) {
  const n = (p.name + ' ' + p.desc).toLowerCase(), pair = /\bpair\b|\bdouble door|\b2 ?(door|dr)\b/.test(n), door = /\bdoors?\b|\bdr\b/.test(n);
  const drw = /drawer|\bdrw\b/.test(n), corner = /corner|susan/.test(n) && !/filler|^\s*(bf|wf)\d*\b/.test(n);
  if (cat === 'Tall') {
    if (/\bopen\b/.test(n)) return 't-open-pantry';
    if (/oven|pantry|linen|utility|broom|\bdoors?\b/.test(n)) return 't-pantry';
    return null;
  }
  if (cat === 'Wall') {
    if (/hood/.test(n)) return /wall hood|hood cab/.test(n) ? 'w-hood' : null;
    if (/microwave/.test(n)) return /open/.test(n) ? 'w-mw-upper' : 'w-mw-shelf';
    if (/blind/.test(n)) return 'w-blind';
    if (corner) return /45/.test(n) ? 'w-corner45' : 'w-corner90';
    if (/\bopen\b|shelves/.test(n)) return 'w-open-shelf';
    if (pair) return 'w-2d';
    if (door || /^\s*(wall|upper|island upper)\b/.test(n)) return p.w > 24 ? 'w-2d' : 'w-1d';
    return null;
  }
  if (/sink|\blav\b/.test(n)) return 'b-sink';
  if (/cooktop/.test(n)) return 'b-3dr';
  if (/microwave/.test(n)) return 'b-mw-drawer';
  if (/blind/.test(n)) return 'b-blind';
  if (corner) return /45/.test(n) ? 'b-corner45' : 'b-corner90';
  if (/\bopen\b/.test(n)) return 'b-open-shelf';
  if (drw && !door) return 'b-3dr';
  if (pair) return 'b-2d1dr';
  if (door || /\b(base|vanity|bench)\b/.test(n)) return p.w > 24 ? 'b-2d1dr' : 'b-1d1dr';
  return null;
}
function mozLib(p, cat) {
  // 0.63.90: the library product Bid Reader named for the row.
  if (p.fromBid && p.lib) { const l = libItem(p.lib); if (l) return l; }
  const same = mozSameName(p); if (same && (same.cat === cat || /shelf/i.test(p.name))) return same;
  // 0.63.75: a Bid Reader row takes the shop's standard cabinet for what its product and code say (door, pair, drawers,
  // sink...), the same as a Mozaik product; the nearest library name only when nothing says what it is.
  if (p.fromBid) {
    const n = (p.name + ' ' + p.desc).toLowerCase(), id = mozPick(p, cat) || (/\b(v?sb|vs)\d/.test(n) ? 'b-sink' : /\b(v?db|b?\d+-?3d|dr)\d*\b|\bdrawer bank\b/.test(n) && cat === 'Base' ? 'b-3dr' : cat === 'Wall' ? (p.w > 24 ? 'w-2d' : 'w-1d') : cat === 'Tall' ? 't-pantry' : cat === 'Base' ? (p.w > 24 ? 'b-2d1dr' : 'b-1d1dr') : null);
    const l = id && libItem(id);
    return l && l.cat === cat ? l : bidNearLib(p, cat);
  }
  const id = mozPick(p, cat), l = id && libItem(id);
  if (l && l.cat === cat) return l;
  // A library without that product (American Cabinets): its standard cabinet of the same kind, by name words.
  if (id) { const want = id.replace(/^[bwt]-/, ''), alt = S.library.find(x => x.cat === cat && !x.made && !x.moz && (x.id === id || x.id.endsWith(want))); if (alt) return alt; }
  return null;
}
// Mozaik draws a wall from its inside face; here a wall is drawn on its centerline, so each wall moves back half
// its thickness and joined walls meet again where the moved lines cross. a0 is how far the Mozaik start sits along the new wall.
function mozWalls(src, cv, rm) {
  const W = src.map(w => {
    const a = w.ang * Math.PI / 180, u = { x: Math.cos(a), y: -Math.sin(a) }, n = { x: -u.y, y: u.x };
    const t = w.thick > 0 ? cv(w.thick) : w.hidden || w.thick === 0 ? 0 : rm.wallThick, L = cv(w.len), sx = cv(w.x), sy = -cv(w.y);
    const back = { x: -n.x * t / 2, y: -n.y * t / 2 };
    return { u, t, L, ms: { x: sx, y: sy }, me: { x: sx + u.x * L, y: sy + u.y * L }, s: { x: sx + back.x, y: sy + back.y }, e: { x: sx + u.x * L + back.x, y: sy + u.y * L + back.y }, height: w.height > 0 ? cv(w.height) : rm.wallHeight };
  });
  const cross = (A, B) => {
    const den = A.u.x * B.u.y - A.u.y * B.u.x; if (Math.abs(den) < 1e-6) return null;
    const dx = B.s.x - A.s.x, dy = B.s.y - A.s.y, k = (dx * B.u.y - dy * B.u.x) / den;
    return { x: A.s.x + A.u.x * k, y: A.s.y + A.u.y * k };
  };
  W.forEach(A => W.forEach(B => {
    if (A === B || Math.hypot(A.me.x - B.ms.x, A.me.y - B.ms.y) > 0.1) return;
    const p = cross(A, B); if (p) { A.e = { ...p }; B.s = { ...p }; }
  }));
  return W.map((w, i) => ({ id: uid('w'), x1: r3(w.s.x), y1: r3(w.s.y), x2: r3(w.e.x), y2: r3(w.e.y), thick: r3(w.t), height: r3(w.height), ...(src[i].hidden ? { hidden: true } : {}), a0: (w.ms.x - w.s.x) * w.u.x + (w.ms.y - w.s.y) * w.u.y, L: w.L }));
}
// The cabinet face from Mozaik's own doors and drawer fronts, when they stack in clean rows: each row is the fronts
// that share a height band, left to right. Faces Mozaik splits into columns (a drawer bank beside doors) don't fit
// rows, so those keep the face of the closest library product. Heights are in inches; the tallest row stretches.
// 0.64.3 (copy Mozaik exactly): a band of Mozaik false fronts (section type F) comes in as false fronts, not drawers, with
// Mozaik's pull: on unless Mozaik deleted it (Ayden 2026-11-26: the sink top drawer always gets a pull).
const mozFrontType = fs => fs.some(f => f.type === 'door') ? 'door' : fs.length && fs.every(f => f.fals) ? 'false' : 'drawer';
// A Mozaik U-shaped drawer box: the inner back is the back part furthest forward (its length is the notch's clear width),
// the inner sides the short sides (their length the notch depth), the notch centre against the box centre (the outer
// sides' middle), all in mm. Parts lie along X from their X (A2 0) like the box backs. null when the parts don't say.
function mozPlumb(d) {
  const ps = [...d.getElementsByTagName('DrawerProdPart')], of = t => ps.filter(q => q.getAttribute('Type') === t);
  const backs = of('DrawerBack').sort((a, b) => mzNum(a, 'Y') - mzNum(b, 'Y')), sides = of('DrawerSide');
  if (backs.length < 3 || sides.length < 4) return null;
  const maxL = Math.max(...sides.map(q => mzNum(q, 'L'))), outer = sides.filter(q => mzNum(q, 'L') > maxL - 1), inner = sides.filter(q => mzNum(q, 'L') <= maxL - 1);
  if (outer.length !== 2 || !inner.length) return null;
  const ib = backs[0], w = mzNum(ib, 'L'), cx = mzNum(ib, 'X') + w / 2, bc = (mzNum(outer[0], 'X') + mzNum(outer[1], 'X')) / 2;
  return isFinite(w) && w > 0 ? { z: mzNum(d, 'BottomZ'), w, d: mzNum(inner[0], 'L'), x: cx - bc } : null;
}
function mozRows(p, sz) {
  if (!p.fronts.length) return null;
  const bands = [];
  p.fronts.forEach(f => { let b = bands.find(b => Math.abs(b.z - f.z) < 2 && Math.abs(b.h - f.h) < 2); if (!b) bands.push(b = { z: f.z, h: f.h, fs: [] }); b.fs.push(f); });
  bands.sort((a, b) => b.z - a.z);
  for (let i = 1; i < bands.length; i++) if (bands[i].z + bands[i].h > bands[i - 1].z + 2) return null;
  const style = n => { const k = String(n || '').toLowerCase(), d = S.doorStyles.find(x => x.name.toLowerCase() === k) || S.doorStyles.find(x => x.name.toLowerCase() === shapeName(n).toLowerCase()); return d ? d.id : ''; };
  const tall = bands.reduce((a, b) => b.h > a.h ? b : a), out = [];
  // 0.61.0: a space between two rows of fronts (a wall oven's or microwave's opening) is an open row that tall.
  bands.forEach((b, i) => {
    const up = bands[i - 1], gap = up ? up.z - (b.z + b.h) : 0;
    // The open row sits between two front gaps, so it is the space less those (0.63.19: the oven's doors were 1/4" short).
    const fg = (S.job && S.job.params && S.job.params.frontGap) ?? SHOP_PARAMS.frontGap;
    if (sz(gap) > 3) out.push({ type: 'open', h: r3(sz(gap) - 2 * fg) });
    out.push(row(b));
  });
  // 0.63.19 (Jimmy Walker "Tall Double Oven": two doors at the top, the ovens below them): fronts that stop well up the
  // cabinet leave an opening under them down to the toe, as tall as what is left.
  const low = Math.min(...bands.map(b => b.z));
  // An upper with its doors over a microwave space (Ayden's Serv 2615 list: "full-height doors instead of short doors over
  // an 18" open microwave space") has no toe under it, so any space of 3" or more under its fronts is that opening.
  if (p.type === 2 ? sz(low) > 3 : sz(low) > 12 && sz(low) > sz(p.h) / 2) { out.forEach(r => { if (r.h === '*') r.h = sz(tall.h); }); out.push({ type: 'open', h: '*' }); }
  // The opening holds the appliance, so it gets no shelves; shelves set row by row then, about one per 14" of door.
  if (out.some(r => r.type === 'open')) {
    const fixed = out.reduce((t, r) => t + (r.h === '*' ? 0 : +r.h), 0), star = Math.max(0, sz(p.h) - fixed);
    out.forEach(r => { if (r.type === 'open') r.shelves = 0; else if (r.type === 'door') r.shelves = Math.max(0, Math.floor((r.h === '*' ? star : +r.h) / 14)); });
  }
  return out;
  function row(b) {
    const fs = b.fs.sort((x, y) => x.x - y.x), type = mozFrontType(fs);
    const r = { type, h: b === tall ? '*' : sz(b.h), count: fs.length };
    // 0.64.333 (Ayden 2026-12-11, Argil butler's pantry: "the one cabinet did not cross over from mozaik correctly"): a
    // band of fronts that aren't all alike (a 7 3/4" drawer, the 20" false front under the apron sink, a 7 3/4" drawer)
    // comes in as columns, each front its own kind at Mozaik's width, not as three equal drawers. On a sink cabinet a
    // false front with fronts each side of it is where the sink's apron stands (col.apron, computeFronts in build.js).
    const kinds = fs.map(f => mozFrontType([f]));
    if (fs.length > 1 && (new Set(kinds).size > 1 || Math.max(...fs.map(f => f.w)) - Math.min(...fs.map(f => f.w)) > 12.7)) {
      const sink = /sink/i.test(p.name + ' ' + p.desc), fg = (S.job && S.job.params && S.job.params.frontGap) ?? SHOP_PARAMS.frontGap;
      const cols = fs.map((f, i) => {
        const k = kinds[i], q = { w: sz(f.w), type: k, count: 1 };
        if (k === 'false') { q.pull = !f.noPull; if (sink && i > 0 && i < fs.length - 1) q.apron = true; }
        if (k === 'door' && /[LR]/.test(f.hinge)) q.hinge = f.hinge;
        const st = style(f.style); if (st) q.style = st;
        return q;
      });
      cols.reduce((a, q) => (+q.w > +a.w ? q : a)).w = '*';
      const cgs = fs.slice(1).map((f, i) => sz(f.x - (fs[i].x + fs[i].w))), cg = cgs.length ? Math.min(...cgs) : fg;
      return { type: 'door', h: r.h, count: 1, cols, ...(Math.abs(cg - fg) > 0.001 ? { colGap: cg } : {}) };
    }
    if (type === 'false') r.pull = !fs.every(f => f.noPull);
    // A U-shaped drawer box behind these fronts: a plumbing drawer (plumbNotch in build.js) with Mozaik's notch.
    const pl = type === 'drawer' && (p.plumbs || []).find(q => q.z > b.z - 60 && q.z < b.z + b.h);
    if (pl) { r.plumbW = sz(pl.w); r.plumbD = sz(pl.d); if (Math.abs(pl.x) > 1) r.plumbX = sz(pl.x); }
    // Fronts with no runners of their own (No Guide drawers, false fronts): what a trash pull-out's fronts are (mozRide).
    if ((type === 'drawer' && fs.every(f => f.noGuide)) || (type === 'door' && fs.every(f => f.noHinge)) || type === 'false') r._ride = true;
    if (type === 'door' && fs.length === 1 && /[LR]/.test(fs[0].hinge)) r.hinge = fs[0].hinge;
    const st = style(fs[0].style); if (st) r.style = st;
    return r;
  }
}
// 0.63.25 (Ayden 2026-11-24: "100% exact copy"; Ryan Servro vanity: drawer stacks beside pairs of doors): a face Mozaik
// splits into side-by-side sections comes in as one row split into columns (row.cols, like the Face tab's side-by-side
// split), each column its fronts top to bottom, at Mozaik's widths and heights. Null when the fronts don't fall into
// clean columns.
function mozCols(p, sz) {
  const fs = p.fronts.map(f => ({ ...f, x1: f.x + f.w, z1: f.z + f.h })).sort((a, b) => a.x - b.x);
  const cols = [];
  fs.forEach(f => { const c = cols.find(k => f.x < k.x1 - 2 && f.x1 > k.x0 + 2); if (c) { c.fs.push(f); c.x0 = Math.min(c.x0, f.x); c.x1 = Math.max(c.x1, f.x1); } else cols.push({ x0: f.x, x1: f.x1, fs: [f] }); });
  // Columns that grew into each other merge.
  for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) if (cols[j].x0 < cols[i].x1 - 2 && cols[j].x1 > cols[i].x0 + 2) { cols[i].fs.push(...cols[j].fs); cols[i].x0 = Math.min(cols[i].x0, cols[j].x0); cols[i].x1 = Math.max(cols[i].x1, cols[j].x1); cols.splice(j, 1); j = i; }
  if (cols.length < 2) return null;
  cols.sort((a, b) => a.x0 - b.x0);
  const style = n => { const k = String(n || '').toLowerCase(), d = S.doorStyles.find(x => x.name.toLowerCase() === k) || S.doorStyles.find(x => x.name.toLowerCase() === shapeName(n).toLowerCase()); return d ? d.id : ''; };
  const fg = (S.job && S.job.params && S.job.params.frontGap) ?? SHOP_PARAMS.frontGap;
  const out = [];
  for (const col of cols) {
    const bands = [];
    col.fs.forEach(f => { let b = bands.find(b => Math.abs(b.z - f.z) < 2 && Math.abs(b.h - f.h) < 2); if (!b) bands.push(b = { z: f.z, h: f.h, fs: [] }); b.fs.push(f); });
    bands.sort((a, b) => b.z - a.z);
    for (let i = 1; i < bands.length; i++) if (bands[i].z + bands[i].h > bands[i - 1].z + 2) return null;
    const leaves = [];
    const gaps = bands.slice(1).map((b, i) => sz(bands[i].z - (b.z + b.h))).filter(g => g <= 3), vg = gaps.length ? Math.min(...gaps) : fg;
    bands.forEach((b, i) => {
      const up = bands[i - 1], gap = up ? sz(up.z - (b.z + b.h)) : 0;
      if (gap > 3) leaves.push({ type: 'open', h: r3(gap - 2 * vg) });
      const bf = b.fs.sort((x, y) => x.x - y.x), type = mozFrontType(bf);
      const lf = { type, h: sz(b.h), count: bf.length };
      if (type === 'false') lf.pull = !bf.every(f => f.noPull);
      if (type === 'door' && bf.length === 1 && /[LR]/.test(bf[0].hinge)) lf.hinge = bf[0].hinge;
      const st = style(bf[0].style); if (st) lf.style = st;
      leaves.push(lf);
    });
    const tall = leaves.reduce((a, b) => (b.type !== 'open' && +b.h > +a.h ? b : a), leaves[0]); tall.h = '*';
    const one = leaves.length > 1 ? { w: sz(col.x1 - col.x0), rows: leaves } : { w: sz(col.x1 - col.x0), ...leaves[0] };
    delete one.h; if (leaves.length > 1 && Math.abs(vg - fg) > 0.001) one.vgap = vg;
    out.push(one);
  }
  const cgs = cols.slice(1).map((k, i) => sz(k.x0 - cols[i].x1)), colGap = cgs.length ? Math.min(...cgs) : fg;
  // The widest column takes up what rounding leaves.
  out.reduce((a, b) => (+b.w > +a.w ? b : a)).w = '*';
  return [{ type: 'door', h: '*', count: 1, cols: out, ...(Math.abs(colGap - fg) > 0.001 ? { colGap } : {}) }];
}
// 0.64.357 (Ayden 2026-12-11, Argil laundry #213 "Tall Pair Doors": "the doors are supposed to both open from the center,
// the left opens first then the right"): Mozaik draws a pair of doors with one leaf as its finished front panel, the
// doors over one end and the panel over the rest. That panel is the pair's other door: { side, front } (the end it is
// on, and the door in Mozaik's front form, hinged on that end), or null.
function mozPairPanel(p) {
  if (!/pair/i.test(p.name || '') || !p.fronts.length || !p.fronts.every(f => f.type === 'door' && !f.fals)) return null;
  const x0 = Math.min(...p.fronts.map(f => f.x)), x1 = Math.max(...p.fronts.map(f => f.x + f.w));
  const z0 = Math.min(...p.fronts.map(f => f.z)), z1 = Math.max(...p.fronts.map(f => f.z + f.h));
  const pn = (p.facePanels || []).find(q => q.z < z0 + 25 && q.z + q.h > z1 - 25 && (q.x >= x1 - 2 || q.x + q.w <= x0 + 2));
  if (!pn) return null;
  const side = pn.x >= x1 - 2 ? 'R' : 'L', f0 = p.fronts[0];
  return { side, front: { type: 'door', x: pn.x, w: pn.w, z: pn.z, h: pn.h, y: f0.y, face: f0.face, hinge: side, style: f0.style, pairPanel: true } };
}
// The room's Mozaik drawer guide, hinge and pull, when the job has the same product: it must share a model word
// like "563H", "TANDEM" or "CLIP", not just a maker's name.
function mozHardware(rm, src) {
  const words = n => new Set(n.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(blum|salice|hafele|grass|slides?|mat|in|full|ext|for|and|the|with|old|plate|pull|bar|knob|hinges?|drawer|door|\d+)$/.test(w)));
  Object.entries(src.hwNames || {}).forEach(([kind, name]) => {
    const want = words(name), hit = hwOf(kind).find(h => [...words(h.name)].some(w => want.has(w)));
    if (hit) rm.settings[kind] = hit.id;
  });
}
// Mozaik inserts that Cabinet Designer has: trash pull-outs, tray dividers, lazy susans and roll-outs; anything else
// goes on the hardware list as an Other insert with its Mozaik name.
function mozInsert(name) {
  // The same name in the interior library (it came from the same Mozaik library) links the product and its price.
  // 0.64.387 (Argil (2) "Upper Trey Dividers-2@1_4 mat" came in as an Accessory at $60): or the library product whose name
  // words it has, Mozaik's count and material suffix aside (intByName).
  // 0.64.395: the same match the price uses (insLibByName, intlib.js).
  if (typeof ensureInteriorLib === 'function') ensureInteriorLib(S);
  const lib = insLibByName(name);
  if (lib) return insFromLib(lib);
  const n = name.toLowerCase(), def = id => ({ type: id, ...clone((INSERT_TYPES.find(t => t.id === id) || {}).def || {}) });
  if (/trash|waste|recycl/.test(n)) return { ...def('trash'), name };
  if (/tr[ae]y\s*div/.test(n)) return def('traydiv');
  if (/susan/.test(n)) return { ...def('lazy'), name };
  if (/roll ?out|rollout|pull ?out shel/.test(n)) return def('rollout');
  return { ...def('other'), name };
}
// 0.64.339 (Ayden 2026-12-11, Argil: "it didnt copy the trash can cabinet either"): Mozaik puts a trash pull-out in a drawer
// bank behind the bottom fronts, which have no runners of their own (No Guide), or are drawn as false fronts. Those rows
// ride the bin: linked to it (0.64.341, one tag on the rows and the bin, linkFronts in build.js), they pull out with it,
// the biggest on the bin's frame and the rest fastened to it, no drawer boxes. A cabinet with doors
// or no such fronts keeps its bin behind the doors as before.
function mozRide(c) {
  const rows = c.rows || [], rs = rows.map((r, i) => r._ride ? i : -1).filter(i => i >= 0);
  rows.forEach(r => { delete r._ride; });
  const it = (c.inserts || []).find(q => q.type === 'trash' || q.type === 'pullout');
  // 0.64.503: a door with no hinges (Mozaik's "Base trash can") rides too, as a door-look front on the bin (linkFronts).
  if (!it || !rs.length || rows.some((r, i) => (r.type === 'door' && !rs.includes(i)) || r.type === 'open')) return;
  // Only the run of such rows at the bottom of the face: a false front up top (a sink's tip-out) is not on the bin.
  const run = []; for (let i = rows.length - 1; i >= 0 && rs.includes(i); i--) run.unshift(i);
  if (!run.length) return;
  run.forEach(i => { const r = rows[i]; if (r.type === 'false') { r.type = 'drawer'; if (r.pull !== false) delete r.pull; } });
  const tag = 'L' + (1 + rows.reduce((m, r) => Math.max(m, +String(r.link || '').replace(/\D/g, '') || 0), 0));
  run.forEach(i => { rows[i].link = tag; }); it.link = tag;
}
// The library product with the same name as the Mozaik one (e.g. the Sheppard Bracket shelf), if there is one.
const mozSameName = p => S.library.find(l => l.cat !== 'Shape' && (l.name || '').trim().toLowerCase() === (p.name || '').trim().toLowerCase());
// 0.61.0: Mozaik products that aren't cabinets, each made as what it is. Returns true when the product was handled
// (placed, or listed after the import).
const mozPR = p => { const n = (p.name + ' ' + p.desc).toLowerCase(); return p.type !== 2 && (/dish ?washer/.test(n) || /\(pr\)|panel ?ready/.test(n)); };
function mozThing(rm, p, at, put, flag, sz) {
  const n = (p.name + ' ' + p.desc).toLowerCase(), same = mozSameName(p);
  // A panel-ready appliance (fridge or freezer column, dishwasher): the appliance, and its panel fronts in front of it.
  if (mozPR(p)) {
    const kind = /dish/.test(n) ? 'dw' : p.h < 40 ? 'ucfridge' : 'fridge';
    const pre = FIXT_LIB.find(x => x.name.toLowerCase() === p.name.trim().toLowerCase()) || FIXT_LIB.find(x => x.kind === kind && x.pr);
    const f = fixtNew(pre.id);
    Object.assign(f, { name: p.name, w: p.w, h: p.h, d: p.d, wall: at.wall, side: at.side, off: at.off, elev: p.elev || 0, pr: true, panels: true, fromMozaik: true });
    rm.fixtures.push(f);
    const lib = libItem('made-apfront');
    if (lib) {
      const fr = p.fronts.map(q => ({ z: sz(q.z), h: sz(q.h), x: sz(q.x), w: sz(q.w), hinge: q.hinge, type: q.type })).sort((a, b) => b.z - a.z || a.x - b.x);
      put(lib, p, at, { name: p.name + ' panel front', d: 0.75, outset: r3((p.outset || 0) + p.d), mp: { fr: fr.length ? fr : [] }, fixt: f.id });
    }
    return true;
  }
  if (same) return false;
  // A loose countertop (a wood top over a washer and dryer): a flat top piece at its height, cut from the room's top
  // material (butcher block for a wood top).
  if (/\b(wood|butcher|laminate|quartz|stone|counter|solid) ?tops?\b|^\s*tops?\s*$/.test(n) && !/cap|rail/.test(n)) {
    const tp = (typeof countertop === 'function' && countertop(roomSet('countertop', rm))) || {}, wood = /wood|butcher/.test(n) && mat('m-butcher');
    const t = p.h > 0 && p.h <= 3 ? p.h : +tp.thick || 1.5;
    rm.shapes.push({ id: uid('s'), libId: null, name: p.name, plane: 'flat', pts: rect4(p.w, p.d), thick: r3(t), mat: wood ? 'm-butcher' : tp.mat || 'm-butcher', wall: at.wall, side: at.side, off: at.off, outset: p.outset || 0, elev: r3(p.elev + p.h - t), fromMozaik: true });
    return true;
  }
  // A leg or column (an island's 6x6 legs): a solid post cut from the finish.
  if (/column|\blegs?\b|\bpost\b/.test(n)) {
    rm.shapes.push({ id: uid('s'), libId: null, name: p.name, plane: 'upright', pts: rect4(p.w, p.h), thick: r3(p.d), mat: SHAPE_FIN, wall: at.wall, side: at.side, off: at.off, outset: p.outset || 0, elev: p.elev || 0, fromMozaik: true });
    return true;
  }
  // A standing panel (a closet's floor mount panel): a Support Panel at its size.
  if (/\bpanel\b/.test(n) && !p.fronts.length && p.w <= 3 && !/applied|door|back|valance|end panel/.test(n) && !isEndPanel(p) && libItem('made-panel')) {
    // 0.64.160: from a bid, the end panel of its size unless it holds something up.
    const ep = p.fromBid && typeof bidSupportSaid === 'function' && !bidSupportSaid({ code: p.name, product: p.desc, notes: p.notes }) && bidEndPanelLib({ H: p.h, elev: p.elev });
    put(ep || libItem('made-panel'), p, at, { d: p.d });
    return true;
  }
  // Floating shelves: the library's floating shelf product at the Mozaik size.
  if (/shel(f|ves)/.test(n) && !p.fronts.length && !/open|unit|cabinet|microwave/.test(n)) {
    const lib = typeof bidShelfLib === 'function' && bidShelfLib();
    if (lib) put(lib, p, at); else flag(p, 'no floating shelf in the library');
    return true;
  }
  // Ceiling trim: the library's C Mold.
  if (/ceiling trim|c ?mold/.test(n)) {
    const lib = libItem('moz-frost-ceiling-trim');
    if (lib) put(lib, p, at, { h: lib.h, d: lib.d }); else flag(p, 'no ceiling trim in the library');
    return true;
  }
  // Crown and molding are drawn by the molding runs here.
  if (/trim|molding|crown/.test(n) && !p.fronts.length) { (rm._skip = rm._skip || []).push(p.name); return true; }
  return false;
}
// Mozaik's panel backs (the finished back of an island) become an upright panel in the room.
const isPanelBack = p => /panel back|back panel/i.test(p.name);
// The Cabinet Designer appliance or opening for a Mozaik one. Outlets, faucets and other pictures (Type 20) are left out
// quietly; a Mozaik wall stub (TWall) and anything unknown is listed after the import.
function mozFixtPreset(a) {
  const n = a.name.toLowerCase();
  // 0.61.0: a faucet is a picture on the sink, never a second sink (it cut a second hole in the top).
  if (/faucet|tap\b/.test(n)) return 'quiet';
  // 0.64.462: by name, ours or Mozaik's own (moz: its Plumbing & Fixtures product names, e.g. "Vessel 3", "Undermount Oval").
  const same = a.src !== 'fixt' && FIXT_LIB.find(x => x.name.toLowerCase() === n.trim() || (x.moz || []).some(m => m.toLowerCase() === n.trim())); if (same) return same.id;
  if (/cooktop|cook top|hob\b/.test(n)) return (/induc|electric/.test(n) ? 'ck-ind' : 'ck-gas') + (a.w > 33 * 25.4 || (a.w > 33 && a.w < 80) ? '36' : '30');
  if (a.src === 'fixt') return /window/.test(n) || a.type === 6 ? 'wn-1' : /door/.test(n) && !/opening/.test(n) ? 'dr-int-l' : 'op-cased';
  if (a.type === 1 || /fridge|refrig/.test(n)) return 'fr-std';
  if (a.type === 2 || /dish ?washer/.test(n)) return 'dw';
  if (a.type === 5 || /sink/.test(n)) return /farm/.test(n) ? 'sk-farm' : /apron/.test(n) ? 'sk-apron' : /bar/.test(n) ? 'sk-bar' : /bath|vanity|oval/.test(n) ? 'sk-bath'
    : /drop/.test(n) ? (/double/.test(n) ? 'sk-di2' : 'sk-di1') : /triple/.test(n) ? 'sk-um3' : /double/.test(n) ? 'sk-um2' : 'sk-um1';
  // 0.64.255 (Ayden 2026-12-07, Connole: "look at what he did to the oven"): a Mozaik range is drawn with its back guard
  // (45" tall), so one over 40" is a freestanding range; under it, a slide-in. See mozRangeFit for its height.
  if (/range|stove|cooktop/.test(n)) return (+a.h > (a.h > 200 ? 40 * 25.4 : 40)) ? 'rg-free' : 'rg-slide';
  if (/washer/.test(n)) return 'ld-fw';
  if (/dryer/.test(n)) return 'ld-fd';
  return null;
}
// An upright panel standing on one side of a wall, from off along it, like the shapes drawn in the Shapes tool.
// Cut from the room's finish material (Ayden 2026-11-19: not plywood with plastic laminate, cut it out of the finish).
function mozPanel(rm, name, wallId, side, off, w, h, t) {
  const sh = { id: uid('s'), libId: null, name, plane: 'upright', pts: rect4(w, h), thick: t, mat: SHAPE_FIN, wall: wallId, side, off: r3(off), outset: 0, elev: 0, fromMozaik: true };
  rm.shapes.push(sh); return sh;
}
// A product with no wall (an island) gets a thin back wall of its own at its spot in the room.
function mozIsland(rm, p) {
  const a = p.rot * Math.PI / 180, u = { x: Math.cos(a), y: -Math.sin(a) }, x = p.x, y = -(p.y || 0);
  const w = { id: uid('w'), x1: r3(x), y1: r3(y), x2: r3(x + u.x * p.w), y2: r3(y + u.y * p.w), thick: 0.75, height: r3(p.h + p.elev), island: true };
  rm.walls.push(w);
  return { wall: w.id, side: 1, off: 0 };
}
// A range keeps its model's own height: its cooktop sits at the counter (36"), and the model stretched to Mozaik's 45"
// stood 8" proud of the tops. The width and depth stay Mozaik's. A 36" wide standard fridge is the French door one
// (the 30" standard fridge model stretched wide looked warped).
function mozRangeFit(f) {
  if (!f) return f;
  if (f.kind === 'range' && /^rg-(slide|free)$/.test(f.lib || '')) {
    if (f.lib === 'rg-slide' && +f.h > 40) f.lib = 'rg-free';
    const d = typeof fixtPreset === 'function' && fixtPreset(f.lib); if (d && d.h) f.h = d.h;
    if (f.lib === 'rg-free') f.guard = true;
  }
  if (f.kind === 'fridge' && f.lib === 'fr-std' && +f.w >= 35) f.lib = 'fr-fdice';
  return f;
}
function mozRooms(data) {
  // Bid Reader's rooms are always inches; a long wall there must not be read as millimetres.
  const k = data.inches ? 1 : mozScale(data.rooms);
  const sz = v => k === 1 ? r3(v) : Math.round(v * k * 32) / 32, cv = v => r3(v * k);
  return data.rooms.map((src, i) => {
    const rm = newRoom(uid('r'), src.name || 'Room ' + (i + 1), []); rm.block = i + 1;
    const th = src.walls.map(w => w.thick).find(t => t > 0), ht = src.walls.map(w => w.height).find(t => t > 0);
    rm.wallThick = th ? sz(th) : S.job.wallThick; rm.wallHeight = ht ? sz(ht) : S.job.wallHeight;
    mozHardware(rm, src);
    mozMaterials(rm, src, data);
    // 0.63.19: the room's tops as Mozaik makes them (thickness, front and end overhang, backsplash from its room settings).
    if (src.ct && !data.inches) mozTopParms(rm, src.ct, sz);
    const walls = mozWalls(src.walls, sz, rm);
    rm.walls = walls.map(({ a0, L, ...w }) => w);
    // Wall end caps Bid Reader read (bidWalls): Left/Right end caps and custom caps, sticking out on the cabinet side.
    src.walls.forEach((sw, j) => {
      const bc = sw.bidCaps, w = rm.walls[j]; if (!bc || !w || w.hidden) return;
      if (bc.S) w.capS = { on: true, len: bc.S, side: 1 };
      if (bc.E) w.capE = { on: true, len: bc.E, side: 1 };
      if (bc.along.length) w.caps = bc.along.map(c => ({ id: uid('cap'), a: r3(c.a), len: c.len, side: 1 }));
    });
    const ps = src.prods.map(p0 => ({ ...p0, w0: p0.w, h0: p0.h, d0: p0.d, w: sz(p0.w), h: sz(p0.h), d: sz(p0.d), x: cv(p0.x), y: isFinite(p0.y) ? cv(p0.y) : NaN, elev: sz(p0.elev), outset: sz(p0.outset) }));
    const cabs = [], extras = [], housings = [], flag = (p, why) => (data.flagged = data.flagged || []).push(why ? `${p.name} (${why})` : p.name);
    // A library product placed where the Mozaik one is, at its size.
    const put = (lib, p, at, o = {}) => {
      const c = newCab(S, lib, at.wall, at.side, at.off);
      Object.assign(c, { name: p.name || lib.name, w: p.w, h: p.h, d: p.d, elev: p.elev, fromMozaik: true }, o);
      if (p.outset && o.outset === undefined) c.outset = p.outset;
      if (p.num) c.num = p.num;
      if (c.made && typeof madeSync === 'function') madeSync(c);
      rm.cabinets.push(c); return c;
    };
    ps.forEach(p => {
      if (isPanelBack(p) && walls[p.wall - 1]) {
        const wl = walls[p.wall - 1], side = p.back ? -1 : 1, off = p.back ? wl.a0 + wl.L - p.x - p.w : p.x + wl.a0;
        mozPanel(rm, wl.hidden ? 'Island back panel' : p.name, wl.id, side, off, p.w, p.h, p.d > 0 && p.d < 2 ? p.d : 0.75);
        return;
      }
      const wl = walls[p.wall - 1];
      // On the back of a wall Mozaik measures X from the wall's far end, the viewer's left from that side.
      const at = !wl ? mozIsland(rm, p) : p.back ? { wall: wl.id, side: -1, off: r3(wl.a0 + wl.L - p.x - p.w) } : { wall: wl.id, side: 1, off: r3(p.x + wl.a0) };
      // 0.64.333: a pocket door housing (a box carrying a Hawa / pocket door system) becomes Pocket Doors below.
      if (!p.fromBid && wl && mozPocketHousing(p)) { housings.push({ p, at }); return; }
      // Pieces that aren't cabinets: panel-ready appliances, tops, legs, shelves, trim, standing panels (0.61.0).
      if (!p.fromBid && mozThing(rm, p, at, put, flag, sz)) return;
      if (p.fromBid && /shelf|trim|molding|crown/i.test(p.name) && !p.fronts.length && !mozSameName(p)) { (data.skipped = data.skipped || []).push(p.name); return; }
      // 0.63.90: a bid row named for a library filler, Support Panel or appliance panel front is placed as that product, at its
      // spot and size. A named Base/Wall/Tall End Panel still goes on the cabinet beside it below (or stands as itself).
      const named = p.fromBid && p.lib && libItem(p.lib);
      if (named && (libGroup(named) === 'filler' || ['made-panel', 'made-apfront', 'made-pocketdoors'].includes(named.id))) {
        // 0.64.160 (Ayden 2026-12-01: "keeps saying support panel"): a bid row named Support Panel that doesn't hold anything up
        // is the end panel of its size.
        const ep = named.id === 'made-panel' && p.fromBid && typeof bidSupportSaid === 'function' && !bidSupportSaid({ code: p.name, product: p.desc, notes: p.notes }) && bidEndPanelLib({ H: p.h, elev: p.elev });
        put(ep || named, p, at); return;
      }
      if (isFiller(p) || isEndPanel(p)) {
        // A filler the library has by name (BTH, TTH, BTF, TTF, Wall fillers) is placed as itself, as in Mozaik.
        const fl = isFiller(p) && !p.fromBid && mozSameName(p);
        // 0.64.390 (Ayden 2026-12-14, Argil (2) laundry "BTH Left/Right" drawn 1 x 100 x 36: "BTH are base toe height panels,
        // thats a tall panel and its different"): a filler Mozaik drew tall and cabinet deep (fillerTallPanel, pricing.js) is
        // placed as the Tall End Panel it is (one panel to the floor, Tall class), named for its side.
        const tp = fl && typeof fillerTallPanel === 'function' && fillerTallPanel(p) && !/ceiling|corner/i.test(fl.id) && bidEndPanelLib({ H: p.h, elev: p.elev });
        if (tp) { const sd = /right|\(r\)/i.test(p.name) ? ' Right' : /left|\(l\)/i.test(p.name) ? ' Left' : ''; const c = put(tp, { ...p, name: tp.name + sd }, at); if (sd === ' Left') c.off = r3(c.off + Math.max(0, p.w - c.w)); }   // a Left one's panel is at its right edge, as Mozaik drew it
        else if (fl) put(fl, p, at); else extras.push({ p, at });
        return;
      }
      const cat = mozCat(p), lib = mozLib(p, cat);
      if (!lib) { if (!mozOwnProduct(rm, p, at, put)) flag(p, 'no product of that name or kind in the library'); return; }
      const c = newCab(S, lib, at.wall, at.side, at.off);
      Object.assign(c, { name: p.name || lib.name, w: p.w, h: p.h, d: p.d, elev: p.elev, fromMozaik: true });
      // From a Bid Reader row: its notes, and ADA (9" toe) when the row says so.
      if (p.fromBid) { if (p.notes) c.notes = p.notes; if (p.bidMat) c.bidMat = p.bidMat; if (p.ada && c.cat !== 'Wall') c.params = { ...(c.params || {}), ada: 'on' }; if (p.ends && !c.made && !c.moz) Object.assign(c, p.ends); }
      // A base or tall cabinet hung off the floor (a floating vanity drawer) has no toe kick, legs or toe skin.
      if (p.elev > 0.5 && c.cat !== 'Wall' && c.construction && c.construction.toeKick) c.construction.toeKick = false;
      // Corner products keep their own fronts; Mozaik's name says which end goes in the corner.
      if (c.corner) { if (/right|\(r\)/i.test(p.name)) c.corner.side = 'R'; else if (/left|\(l\)/i.test(p.name)) c.corner.side = 'L'; }
      // A 45° or 90° corner ("45 Susan Cabinet") has no side in its name: its full-depth end goes against the other wall.
      if (angledCorner(c)) { const s = mozCornerSide(c, rm.walls); if (s) c.corner.side = s; }
      // 0.61.10 (Ayden 2026-11-23, Argil laundry: "in yours the corner cab is all weird"): a 45° or 90° corner takes its leg
      // depth from Mozaik (how far out its doors stand from the back, 15" on the laundry talls, not the library's 12") and its
      // rows of doors from one face (Mozaik's 90° corner has a tall door with a short one over it on each leg).
      let rows = null;
      const pairP = !angledCorner(c) && !faceFrame(c) && !c.corner && !c.moz ? mozPairPanel(p) : null;
      if (pairP) p.fronts.push(pairP.front);
      if (angledCorner(c)) {
        const ys = p.fronts.map(f => sz(f.y)).filter(y => y > 3 && y < Math.min(p.w, p.d) - 3);
        // A 45° corner's door starts where the angled face leaves the leg, so there the leg is the depth less that y
        // (Jimmy Walker "45 Susan Cabinet": 36" deep, door at 12", 24" legs; 0.63.19).
        if (ys.length) c.corner = { ...c.corner, leg: Math.round((c.corner.type === 'diag' ? c.d - Math.min(...ys) : Math.max(...ys)) * 4) / 4 };
        // 0.62.6 (Ayden 2026-11-24: "its two separate doors"): a Mozaik 90° corner's doors are two doors, each hung on
        // the cabinet, not a bi-fold.
        if (c.corner.type === 'l' && new Set(p.fronts.map(f => f.face)).size > 1) c.corner = { ...c.corner, doors: 'pair' };
        const faces = [...new Set(p.fronts.map(f => f.face))], one = p.fronts.filter(f => f.face === faces[0]);
        if (one.length) { rows = mozRows({ ...p, fronts: one }, sz); if (rows) rows.forEach(r => { if (r.count) r.count = 1; }); }
      } else rows = mozRows(p, sz) || (!faceFrame(c) && !(typeof blindCorner === 'function' && blindCorner(c)) && !c.moz && p.fronts.length > 1 ? mozCols(p, sz) : null);
      if (rows) c.rows = rows;
      // 0.63.19 (Ayden 2026-11-24: "follow the exact drawing 100% exact copy"): the fronts' side reveals as Mozaik drew them.
      // A 45° corner's one door on its angled face: Mozaik's reveals each side of it (wider than a plain cabinet's).
      if (rows && c.corner && c.corner.type === 'diag' && p.fronts.length === 1) {
        const f = p.fronts[0], fl = Math.hypot(c.w - c.corner.leg, c.d - c.corner.leg), l = sz(f.x), fw = sz(f.w);
        if (l >= 0 && l < 2 && fl - l - fw >= 0 && fl - l - fw < 2) { c.revL = l; c.revR = r3(fl - l - fw); }
      }
      if (rows && !angledCorner(c) && !(typeof blindCorner === 'function' && blindCorner(c))) {
        const l = sz(Math.min(...p.fronts.map(f => f.x))), r = sz(p.w0 - Math.max(...p.fronts.map(f => f.x + f.w)));
        if (l >= 0 && l < 0.5) c.revL = l; if (r >= 0 && r < 0.5) c.revR = r;
      }
      // 0.64.357: a pair of doors Mozaik drew with one leaf as its finished panel (mozPairPanel): its doors hinge on the
      // outside ends and meet in the middle, the panel's door opening after the doors beside it (leaf.after), with no
      // partition between them (colPaired in build.js).
      if (pairP && rows && rows.length === 1 && rowCols(c, rows[0])) {
        const cols = rows[0].cols, pj = pairP.side === 'R' ? cols.length - 1 : 0, oj = pairP.side === 'R' ? pj - 1 : 1;
        cols.forEach((col, j) => (Array.isArray(col.rows) && col.rows.length > 1 ? col.rows : [col]).forEach(l => { if ((l.type || 'door') === 'door') l.hinge = j === pj ? pairP.side : pairP.side === 'R' ? 'L' : 'R'; }));
        cols[pj].after = `0.${oj}`;
      } else if (pairP) flag(p, 'pair of doors with a panel leaf not copied');
      // 0.64.357: a Mozaik cabinet built with no adjustable shelves gets none in any opening (the library's own count was used).
      if (rows && p.shelves === 0 && p.fronts.length && !/oven/i.test(p.name)) rows.forEach(q => [q, ...(q.cols || []).flatMap(k => [k, ...(k.rows || [])])].forEach(l => { if (l.type === 'door') l.shelves = 0; }));
      if (rows) {
        const z0 = sz(Math.min(...p.fronts.map(f => f.z))), t = sz(p.h0 - Math.max(...p.fronts.map(f => f.z + f.h)));
        const lowOpen = rows.length && rows[rows.length - 1].type === 'open' && rows[rows.length - 1].h === '*';
        if (z0 >= 0 && z0 < c.h / 2 && !lowOpen) c.frontZ0 = z0; if (t >= 0 && t < 1) c.revT = t;
      }
      if (/oven/i.test(p.name) && !(rows || []).some(r => r.type === 'open')) flag(p, 'check the oven opening');
      // 0.62.6 (Ayden 2026-11-24: "the tall cabinet in the butler pantry is a double oven"): an oven cabinet gets its wall
      // oven (or two, one over the other for a "double") standing in the opening between its fronts, front flush with the
      // cabinet's face.
      if (/oven/i.test(p.name) && (rows || []).some(r => r.type === 'open') && typeof fixtNew === 'function') {
        const fr = p.fronts.map(f => ({ z0: sz(f.z), z1: sz(f.z + f.h) })).sort((a, b) => a.z0 - b.z0);
        let gap = null; for (let i = 1; i < fr.length; i++) { const g0 = Math.max(...fr.slice(0, i).map(q => q.z1)), g1 = fr[i].z0; if (g1 - g0 > 3 && (!gap || g1 - g0 > gap.h)) gap = { z: g0, h: g1 - g0 }; }
        // Fronts only at the top: the ovens stand in the opening under them, from the toe up.
        const tk = c.construction && c.construction.toeKick ? 4 : 0;
        if (!gap && fr.length && fr[0].z0 - tk > 12) gap = { z: tk, h: fr[0].z0 - tk };
        if (gap) {
          const dbl = /double|\b2\b|two/i.test(p.name + ' ' + (p.desc || '')) || gap.h > 40, ow = r3(Math.max(10, c.w - 1.5)), od = Math.min(23.5, c.d - 0.5);
          const f = fixtNew(dbl ? (c.w < 29 ? 'ov-d27' : 'ov-d30') : (c.w < 29 ? 'ov-s27' : 'ov-s30'));
          Object.assign(f, { w: ow, h: r3(gap.h - 0.25), elev: r3((c.elev || 0) + gap.z + 0.125), wall: at.wall, side: at.side, off: r3(at.off + (c.w - ow) / 2), outset: r3((c.outset || 0) + c.d - od), d: od, ovens: dbl ? 2 : 1, fromMozaik: true });
          rm.fixtures.push(f);
        }
      }
      if (p.outset) c.outset = p.outset;
      if (p.num) c.num = p.num;
      // Finished and unfinished ends as Mozaik built them (Mozaik's L/R are the viewer's, as here).
      if (!p.fromBid && p.ends) { if (p.ends.L) c.endL = p.ends.L; if (p.ends.R) c.endR = p.ends.R; }
      if (p.inserts.length) c.inserts = p.inserts.map(mozInsert);
      // Each Mozaik roll-out tray or shelf becomes one roll-out insert at Mozaik's height (it.z); a tray keeps its box
      // height, a shelf the roll-out shelf's own lip. Not where an insert (a Blum inner drawer...) is already the roll-out.
      // A tray Mozaik keeps behind drawer fronts (a trash pull-out's bank) is not a roll-out in an opening: listed, left out.
      const behindDr = r => p.fronts.some(f => f.type === 'drawer' && r.z > f.z - 25 && r.z < f.z + f.h);
      if ((p.rollouts || []).some(behindDr)) flag(p, 'roll-out tray behind drawer fronts left out');
      const ros = (p.rollouts || []).filter(r => !behindDr(r));
      if (ros.length && !(c.inserts || []).some(q => ['rollout', 'rotray', 'roshelf'].includes(q.type)))
        c.inserts = [...(c.inserts || []), ...ros.sort((a, b) => a.z - b.z).map(r => {
          const t = INSERT_TYPES.find(y => y.id === r.type) || {}, o = { type: r.type, ...clone(t.def || {}), n: 1, z: sz(r.z) };
          if (r.type === 'rotray' && r.h > 0) o.h = sz(r.h); return o; })];
      mozRide(c);
      // 0.64.524: a bin from Bid Reader (a trash base) pulls out with its door.
      if (p.fromBid && typeof binRide === 'function') (c.inserts || []).forEach(it => binRide(c, it));
      rm.cabinets.push(c); cabs.push(c);
    });
    if (rm._skip) { (data.skipped = data.skipped || []).push(...rm._skip); delete rm._skip; }
    // End panels belong to the cabinet beside them; a filler with no product of its name too: one that reaches a wall turns
    // that cabinet's filler on, anything else becomes its end panel.
    extras.forEach(({ p, at }) => {
      // 0.63.25 (Ayden's Serv 2615 list: "a 3" filler next to a lazy susan corner turns into an end panel"): a Mozaik filler
      // is placed as the library's filler at its own spot and size, never turned into an end panel.
      // 0.63.75: a filler from a Bid Reader row too (the drawn 1" filler beside an empty corner was turned into an end panel
      // on the cabinet, and the two end panels ran into each other in the corner). bidFlushFillers sets it flush with the
      // doors and butts two that meet in a corner.
      if (isFiller(p)) {
        const cat = mozCat(p), r = /right|\(r\)/i.test(p.name) ? 'right' : 'left', fl = libItem(cat === 'Wall' ? 'moz-frost-wall-' + r : cat === 'Tall' ? 'moz-frost-tth-' + r : 'moz-frost-bth-' + r);
        if (fl) { put(fl, p, at); return; }
      }
      // hi: the piece sits past the cabinet's far end along the wall. Which of those is the viewer's left or right
      // depends on the side of the wall.
      const near = (c, hi) => c.wall === at.wall && c.side === at.side && p.elev < c.elev + c.h - 0.5 && p.elev + p.h > c.elev + 0.5 && Math.abs(hi ? at.off - (c.off + c.w) : c.off - (at.off + p.w)) < 0.2;
      let c = cabs.find(x => near(x, true)) || cabs.find(x => near(x, false));
      // A panel standing well above the cabinet beside it (a 105" panel beside a fridge, next to a base or under an upper) is
      // its own full-height panel, not that cabinet's end (0.60.0 for bids, 0.61.0 for every import).
      if (c && isEndPanel(p) && p.h > c.h + 6) c = null;
      // 0.64.333 (Ayden 2026-12-11, Argil: "im fixing a lot of things mostly end panels"): the cabinet's own end panel is
      // its depth plus the door (flush with the doors) and stands where the cabinet does. A Mozaik panel that is deeper or
      // shallower than that, or stands out or back from it (the laundry's 35 1/8" panels beside 24" pocket boxes, the
      // kitchen island's 49 3/4" panels across both sides), stands on its own at Mozaik's size instead.
      if (c && isEndPanel(p) && !p.fromBid && (Math.abs(mozPanelDepth(p) - (c.d + PANEL_FLUSH)) > 0.5 || Math.abs((p.outset || 0) - (c.outset || 0)) > 0.5)) c = null;
      // 0.64.367 (Covered Bridge island posts, 5" wide and 39 5/8" deep, came in as the base's own 3/4" end panel): a bid
      // panel row that is not just the cabinet's side (thicker than a panel, or 2" or more off the cabinet's flush depth)
      // stands on its own at its own size, like Mozaik's (LARKUL rule 9.2/9.3: the cabinet's side is "finished end" words).
      if (c && isEndPanel(p) && p.fromBid && (p.w > 1.6 || Math.abs((mozPanelDepth(p) || c.d + PANEL_FLUSH) - (c.d + PANEL_FLUSH)) >= 2)) c = null;
      // 0.59.27: an end panel with no cabinet beside it (a fridge panel, a panel at the end of open shelves) stands on its own
      // as a Support Panel instead of being left out.
      // 0.64.55: a bid panel with no library name is the end panel of its size unless it says it holds something up.
      const bidEp = p.fromBid && (!p.lib || p.lib === 'made-panel') && typeof bidSupportSaid === 'function' && !bidSupportSaid({ code: p.name, product: p.desc, notes: p.notes }) && bidEndPanelLib({ H: p.h, elev: p.elev });
      const sp = !c && isEndPanel(p) && typeof libItem === 'function' && ((p.lib && /^made-panel-/.test(p.lib) && libItem(p.lib)) || bidEp || libItem('made-panel'));
      if (sp) {
        // 0.64.367: a bid row is already the right way round (bidNativeData turns a panel sent wide), so its D is kept:
        // a back panel along its wall (110 x 3/4) was turned again here into a panel 110" deep.
        const k = put(sp, p, at, { name: p.name && !/^finished panel$/i.test(p.name) && !bidEp ? epName(p.name) : sp.name, h: p.h > 0 ? p.h : sp.h, d: (p.fromBid && p.d > 0 ? p.d : mozPanelDepth(p)) || sp.d, elev: p.elev || 0, outset: p.outset || 0 });
        return;
      }
      // 0.61.0: a filler with no cabinet beside it (in a washer niche, beside a bench) is placed as the library's filler.
      if (!c && isFiller(p) && !p.fromBid) {
        const cat = mozCat(p), r = /right|\(r\)/i.test(p.name) ? 'right' : 'left', fl = libItem(cat === 'Wall' ? 'moz-frost-wall-' + r : cat === 'Tall' ? 'moz-frost-tth-' + r : 'moz-frost-bth-' + r);
        if (fl) { put(fl, p, at); return; }
      }
      if (!c) { (data.skipped = data.skipped || []).push(p.name); return; }
      const hi = near(c, true), end = (hi === (at.side === 1)) ? 'R' : 'L';
      const wl = rm.walls.find(w => w.id === at.wall), L = wl ? Math.hypot(wl.x2 - wl.x1, wl.y2 - wl.y1) : 0, ref = walls.find(w => w.id === at.wall);
      const toWall = ref && !ref.hidden && (hi ? at.off + p.w > L - 0.5 : at.off < 0.5 + ref.a0) && rm.walls.length > 1;
      if (isFiller(p) && toWall) c['fill' + end] = 'on'; else c['panel' + end] = 'on';
    });
    mozPocketDoors(rm, housings, put, flag);
    // 0.63.19 (Ayden 2026-11-24: "when importing from mozaik i want to follow the exact drawing 100% exact copy"): Mozaik
    // draws every end panel and filler as a product, so the shop's automatic ones stay off on an imported cabinet's ends
    // (set to Never; an end Mozaik panelled or filled stays Always). Cabinets added later still follow the shop's rules.
    if (!data.inches) cabs.forEach(c => ['L', 'R'].forEach(e => { if (c['panel' + e] !== 'on') c['panel' + e] = 'off'; if (c['fill' + e] !== 'on') c['fill' + e] = 'off'; }));
    // A cabinet under a top brought in from Mozaik (a washer pedestal or bench under a wood top) gets no automatic
    // countertop as well.
    rm.shapes.filter(x => x.fromMozaik && x.plane === 'flat').forEach(t => {
      const w = t.pts.reduce((a, q) => Math.max(a, q.x), 0);
      rm.cabinets.forEach(c => { if (c.wall === t.wall && c.side === t.side && Math.min(c.off + c.w, t.off + w) - Math.max(c.off, t.off) > 1 && Math.abs(c.elev + c.h - t.elev) < 1) c.noTop = true; });
    });
    // An island line (Mozaik's see-through wall) with cabinets on one side gets one finished back panel along its
    // whole length on the open side, as tall as the cabinets, unless Mozaik already had one there.
    walls.forEach(wl => {
      if (!wl.hidden) return;
      const on = rm.cabinets.filter(c => c.wall === wl.id && c.elev < 1), sides = new Set(on.map(c => c.side));
      if (sides.size !== 1) return;
      const open = -[...sides][0];
      if (rm.shapes.some(x => x.wall === wl.id && x.side === open)) return;
      mozPanel(rm, 'Island back panel', wl.id, open, wl.a0, wl.L, Math.max(...on.map(c => c.elev + c.h)), 0.75);
    });
    // Appliances, sinks, openings and windows, placed along their wall like the cabinets.
    (src.appls || []).forEach(a => {
      const pid = a.pid || mozFixtPreset(a), wl = walls[a.wall - 1];
      if (pid === 'quiet') return;
      if (!pid || !wl) { if (a.type !== 20) (data.skipped = data.skipped || []).push(a.name); return; }
      const f = fixtNew(pid), w = sz(a.w), x = cv(a.x);
      Object.assign(f, { w, h: sz(a.h), wall: wl.id, side: a.back ? -1 : 1, off: r3(a.back ? wl.a0 + wl.L - x - w : x + wl.a0), fromMozaik: true });
      // 0.64.413 (Ayden 2026-12-14, Argil butler's pantry: "the sink cutout ... is not set right, its too deep in"): every
      // sink keeps Mozaik's own depth, like the cooktops did. A sink took the library's 22" whatever Mozaik drew (the butler's
      // pantry farm sink is 15 7/8"), so its notch in the top and its bowl ran 6" further back than the real sink.
      if (fixtDef(f).top) { f.name = a.name || f.name; f.d = sz(a.d) || f.d; }
      else if (a.src === 'fixt') { f.name = a.name || f.name; f.elev = sz(a.elev); }
      // 0.61.0: an appliance up off the floor (a washer and dryer on a 31 1/2" pedestal) keeps its height.
      else { f.d = sz(a.d) || f.d; if (a.elev > 0) f.elev = sz(a.elev); if (a.name) f.name = a.name; }
      mozRangeFit(f);
      if (a.leads) f.bidLeads = a.leads; // 0.64.153: the room a bid doorway leads to, joined in bidJoinDoors
      if (a.dstyle) f.dstyle = a.dstyle; // 0.64.367: a walk-through door faced like the cabinets (roomdoors.js 'cabinet')
      rm.fixtures.push(f);
    });
    if (!data.inches) mozMoldings(rm, src, sz);
    rm.autoTops = true;
    // 0.63.17 (Ayden 2026-11-24: "in the mozaik drawing the cabinets go to ceiling height, but in this one they dont"):
    // the room's "Cabinets off the ceiling" gap (3" by default) used to cut imported cabinets that Mozaik ran closer to
    // the ceiling. A Mozaik room takes the gap its own drawing has: the least room any cabinet leaves under the ceiling,
    // when that is under the default, and a ceiling raised to the tallest cabinet if one goes past the walls.
    if (!data.inches) {
      const H = Math.max(0, ...rm.walls.filter(w => !w.island).map(w => +w.height || 0)), gap0 = ceilGap(rm);
      const tops = rm.cabinets.map(c => (+c.elev || 0) + (+c.h || 0)).filter(t => H > 0 && t > H - gap0 + 0.001);
      if (tops.length) {
        const top = Math.max(...tops);
        rm.ceiling = { ...(rm.ceiling || {}), gap: r3(Math.max(0, H - top)) };
        if (top > H + 0.001) rm.ceiling.h = r3(top);
      }
    }
    const keepR = S.rooms; S.rooms = [rm];
    try { withRoom(rm, () => mozCornerFit(rm)); } finally { S.rooms = keepR; }
    return rm;
  }).flatMap((rm, i) => {
    // 0.61.0 (Ayden 2026-11-23: "Laundry Room Bath" set to 6 in Mozaik came in once): a room with a quantity counts that
    // many times in the cut list, CNC file and price.
    // 0.64.151 (Ayden 2026-12-01: "have the bid reader understand room amounts so we can have like 14 of room one"): one
    // room with How many = N (repeat rooms, 0.64.138), priced, cut and ordered N times, shown "Unit 1A (13)".
    const n = Math.max(1, Math.round(+data.rooms[i].qty || 1)); if (n > 1) rm.count = Math.min(n, 999);
    return [rm];
  }).map((rm, i) => { rm.block = i + 1; return rm; });
}
/* 0.64.337 (Ayden 2026-12-11, Argil: "there are two moldings one above the other"): Mozaik's crown moldings come in
   on the cabinets they sit on, stacked as tiers. Argil's pantry and laundry have a 5" flat at 100" (the cabinet tops)
   and a TCR 507 crown at 104", lapped 1" down over the flat's face. Mozaik's molding paths don't name the cabinets
   (their wall numbers don't match the products'), so they are matched by height: an upper or tall whose top is at a
   molding's bottom (within 1 1/2") takes it as its molding, then each molding starting at (or up to 2" down from) the
   top of the one under it is the next tier, with its lap. A cabinet with another standing on it (a ceiling trim
   product) is left to the one on top. Each molding is found in the job's Molding library by shape and size, or added. */
function mozMoldings(rm, src, sz) {
  const list = [];
  (src.molds || []).filter(m => m.type === 2).forEach(m => {
    const x = { elev: sz(m.elev), h: sz(m.h), d: sz(m.d), name: m.shape, flat: m.flat };
    if (!list.some(q => Math.abs(q.elev - x.elev) < 0.1 && Math.abs(q.h - x.h) < 0.05 && Math.abs(q.d - x.d) < 0.05)) list.push(x);
  });
  if (!list.length) return;
  list.sort((a, b) => a.elev - b.elev);
  const ids = new Map(), idOf = x => {
    if (ids.has(x)) return ids.get(x);
    const prof = x.flat ? 'flat' : 'crown', near = (a, b) => Math.abs(a - b) < 1 / 16;
    let m = S.moldings.find(q => !q.base && !q.bottom && !q.fill && q.profile === prof && near(q.h, x.h) && near(q.d, x.d));
    if (!m) {
      m = { id: uid('mo'), name: x.flat ? `${fmtLen(x.h)}" flat` : x.name && !/^(new molding|crown)?$/i.test(x.name.trim()) ? `${x.name.trim()} crown` : `${fmtLen(x.h)}" crown`, profile: prof, h: x.h, d: x.d, fill: false, mat: (S.moldings.find(q => !q.base) || {}).mat || 'm-mdf' };
      S.moldings.push(m);
    }
    ids.set(x, m.id); return m.id;
  };
  const onTop = c => rm.cabinets.some(k => k !== c && !k.autoOf && k.wall === c.wall && (k.side || 1) === (c.side || 1) && Math.abs(k.elev - (c.elev + c.h)) <= 0.5 && Math.min(k.off + k.w, c.off + c.w) - Math.max(k.off, c.off) > 1);
  rm.cabinets.forEach(c => {
    if (c.autoOf || c.cat === 'Base' || onTop(c)) return;
    const top = c.elev + c.h, t0 = list.filter(x => x.elev >= top - 1.5 && x.elev <= top + 0.5).sort((a, b) => Math.abs(a.elev - top) - Math.abs(b.elev - top))[0];
    if (!t0) return;
    const chain = [t0];
    for (let i = 0; i < 4; i++) {
      const p = chain[chain.length - 1], pt = p.elev + p.h;
      const nx = list.filter(x => !chain.includes(x) && x.elev > p.elev + 0.25 && x.elev >= pt - 2 && x.elev <= pt + 0.5).sort((a, b) => a.elev - b.elev)[0];
      if (!nx) break; chain.push(nx);
    }
    c.molding = idOf(t0); c.moldPick = true;
    if (chain.length > 1) c.moldTiers = chain.slice(1).map((x, i) => { const lap = r3(Math.max(0, chain[i].elev + chain[i].h - x.elev)); return lap ? { mold: idOf(x), lap } : { mold: idOf(x) }; });
  });
}
// 0.61.0 (Ayden 2026-11-23: the laundry Wall 90 Corner ran 3/4" into the tall beside it on the next wall): Mozaik
// butts the cabinet on the next wall against the corner's return a little inside the corner's depth, so the corner's
// return leg is cut back to meet it (up to 2"; more than that is a real overlap and is left to see).
function mozTopParms(rm, ct, sz) {
  const base = countertop(rm.settings.countertop || roomSet('countertop')); if (!base || !base.id) return;
  const want = { thick: sz(ct.thick), frontOverhang: sz(ct.front), endOverhang: sz(ct.end), backsplash: sz(ct.splash) };
  Object.keys(want).forEach(k => { if (!isFinite(want[k]) || want[k] < 0) delete want[k]; });
  if (Object.keys(want).every(k => Math.abs((+base[k] || 0) - want[k]) < 0.01)) return;
  const name = `${base.name} (Mozaik)`, same = t => Object.keys(want).every(k => Math.abs((+t[k] || 0) - want[k]) < 0.01);
  let t = (S.countertops || []).find(x => x.name === name && same(x));
  if (!t) { t = { ...clone(base), id: uid('top'), name, ...want }; S.countertops.push(t); }
  rm.settings.countertop = t.id;
}
// 0.63.25 (Ayden 2026-11-24, Argil master closet: "WM Double Hang" and "Top Cap" weren't drawn): a Mozaik product with
// nothing like it in the library is brought in part for part from the job's own copy of it (its parts, outlines,
// holes and formulas), like the Mozaik library products (mozprod.js). The product is kept in the job (S.mozJob).
let mozImportPtWarn = []; // this import's Mozaik products with a path point saved as a number (mozPlainPts)
function mozOwnProduct(rm, p, at, put) {
  if (!p.el || typeof mozParseProduct !== 'function' || typeof XMLSerializer === 'undefined') return false;
  let d; try { d = mozParseProduct(new XMLSerializer().serializeToString(p.el)); } catch (e) { d = null; }
  if (!d || !d.parts || !d.parts.length) return false;
  // 0.64.352 (Ayden 2026-12-11, Argil island die walls: "i cant edit the island back panel part of the die wall like a regular
  // face, it needs to be an applied door"): a Mozaik product with a door planted on its front (door frame and panel parts in
  // front of the box, and no doors or drawers that open) comes in as its box plus an Applied Door panel on that face, with
  // Mozaik's mid stiles and stile/rail widths, so the Face tab edits it like any applied door.
  const plant = mozPlantOn(d);
  if (plant) d.parts = d.parts.filter(q => !plant.parts.includes(q));
  const sig = JSON.stringify([d.n, d.lib, d.parts.length, d.parts.map(q => q.n).join(',')]);
  S.mozJob = S.mozJob || [];
  let def = S.mozJob.find(x => x.sig === sig);
  if (!def) {
    def = { ...d, key: uid('mzj'), name: d.n, sig }; S.mozJob.push(def);
    // 0.64.713 (buildable audit 2026-12-27): a point saved as a plain number beside formulas won't follow the size.
    if (typeof mozPlainPts === 'function') mozImportPtWarn.push(...mozPlainPts(def));
  }
  const cat = d.sub === 3 ? 'Tall' : d.sub === 2 ? 'Wall' : 'Base';
  const lib = { id: def.key, name: d.n, cat, w: p.w, h: p.h, d: p.d, elev: p.elev, moz: def.key, rows: [], params: {}, construction: { toeKick: false, top: 'full' } };
  put(lib, p, at, { moz: def.key, cat, rows: [] });
  const pl = plant && typeof libItem === 'function' && libItem('made-panel');
  if (pl) {
    const k = put(pl, { ...p, num: null }, at, { name: 'Applied Door', w: p.w, h: p.h, d: plant.t, elev: p.elev, outset: r3((+p.outset || 0) + p.d) });
    k.pSplit = plant.split; k.panelDoor = 'same'; k.plantOf = p.num != null ? p.num : null;
  }
  return true;
}
// The door planted on a Mozaik product's front: its frame and panel parts (in front of the box, Y below 0), as long as
// the product has no door or drawer that opens. { parts, t (thickness, in), split (mid stiles and frame widths, in) } or null.
function mozPlantOn(d) {
  const v = x => Array.isArray(x) ? +x[0] : +x;
  if (d.parts.some(q => /^(DOOR|DRAWER\w*)$/.test(q.t))) return null;
  const parts = d.parts.filter(q => /^(DOORFRAME|DOORPANEL)$/.test(q.t) && v(q.y) < 0);
  if (!parts.some(q => q.t === 'DOORFRAME') || !parts.some(q => q.t === 'DOORPANEL')) return null;
  const nm = re => parts.filter(q => q.t === 'DOORFRAME' && re.test(q.n || '')), wOf = re => { const q = nm(re)[0]; return q ? r3(v(q.w) / 25.4) : ''; };
  const split = { S: nm(/\bCS\b|center stile|mid stile/i).length, R: nm(/\bCR\b|center rail|mid rail/i).length };
  [['sL', /L Stile|left stile/i], ['sR', /R Stile|right stile/i], ['rT', /\bTR\b|top rail/i], ['rB', /\bBR\b|bottom rail/i]].forEach(([k, re]) => { const x = wOf(re); if (x > 0) split[k] = String(x); });
  const t = r3(Math.max(...parts.map(q => MOZ_TYPE_THICK[q.t] || 19.05)) / 25.4) || 0.75;
  return { parts, t, split };
}
function mozCornerFit(rm) {
  rm.cabinets.filter(c => c.corner && c.corner.type === 'l' && angledCorner(c)).forEach(c => {
    rm.cabinets.forEach(k => {
      if (k === c || k.wall === c.wall || angledCorner(k) || !vOverlap(c, k)) return;
      const o = obstacles(k.wall, k.side, k, k.id).find(x => x.id === c.id); if (!o) return;
      const ov = Math.min(o.a1, k.off + k.w) - Math.max(o.a0, k.off);
      if (ov > 0.01 && ov <= 2 && c.d - ov > 6) c.d = r3(c.d - ov);
    });
  });
}
// 0.61.0 (Ayden 2026-11-23: the white oak shaker, white melamine and Caldera tops came in as the default paint-grade shaker
// on MDF): the room's Mozaik materials picked by name. A name with nothing like it here is listed in the job notes.
function mozMaterials(rm, src, data) {
  const m = src.mats || {}, miss = [], words = t => String(t || '').toLowerCase();
  // 0.64.375 (Ayden 2026-12-12, Argil (2): "everything should already be rustic white oak"): several picks can be the same
  // wood (Rift White Oak, Rustic White Oak). The first one listed used to win, so every room came in as Rift over the job's
  // Rustic. Now: the one whose cut the Mozaik name says (rift, rustic...), else the job's own pick when it is one of them.
  const CUT = /rustic|rift|quarter ?sawn|plain ?sawn|flat ?sawn|character|knotty|select/g;
  const pick = (k, list, name, test, alt) => {
    const n = words(name), hits = list.filter(x => test(n, words(x.name), x)), cut = n.match(CUT) || [], jd = ((S.job || {}).defaults || {})[k];
    const hit = hits.find(x => cut.some(w => words(x.name).includes(w))) || hits.find(x => x.id === jd) || hits[0] || (alt && list.find(x => alt(n, words(x.name))));
    if (hit) rm.settings[k] = hit.id; else miss.push(name);
  };
  const wood = n => /white ?oak|rift/.test(n) ? 'oak' : /alder/.test(n) ? 'alder' : /maple|\bply\b|rubberwood/.test(n) ? 'maple' : /walnut/.test(n) ? 'walnut' : /cherry/.test(n) ? 'cherry'
    : /melamine|\bmel\b|thermofoil|laminate/.test(n) ? 'melamine' : /mdf|hdm|paint/.test(n) ? 'paint' : '';
  const same = (a, b) => { const x = wood(a); return !!x && (x === wood(b) || (x === 'paint' && /mdf|paint/.test(b)) || (x === 'melamine' && /melamine|laminate/.test(b))); };
  // "White Oak/ White Melamine" is the outside / the inside: the cabinet material is the inside (the finished outside comes
  // from the Finish). A drawer template "15mm Rubberwood/White Mel" is sides / bottom: the box is picked by its sides.
  const part = (n, i) => { const a = String(n).split('/').map(x => x.trim()).filter(Boolean); return a.length > 1 ? a[i < 0 ? a.length - 1 : i] : n; };
  if (m.cabinet) pick('cabMatT', (S.matTemplates || {}).cabinet || [], part(m.cabinet, -1), (n, l) => same(n, l));
  if (m.drawer) {
    const dl = (S.matTemplates || {}).drawer || [], dn = part(m.drawer, 0);
    const hit = dl.find(x => same(words(dn), words(x.name))) || (/baltic|birch|ply/.test(words(dn)) && dl.find(x => /birch/.test(words(x.name)))) || dl.find(x => words(x.name) === words(dn));
    if (hit) rm.settings.drawerMatT = hit.id;
    else {
      // 0.64.343 (Ayden 2026-12-11: "you made your own materials" / "we use solid wood boxes then choose the material"):
      // a Mozaik drawer box with no template like it here ("Dovetail_White Oak", "15mm Rubberwood") never adds a material or
      // a template (0.63.25 did). It goes on the job's Solid wood boxes template, with the Drawer wood set to the job's own
      // solid wood of that species when it has one; else the room keeps the job's wood pick and the name is listed.
      const wt = dl.find(woodTpl), sp = words(dn).replace(/\d+(?:\.\d+)?\s*mm|\d+\s*\/\s*\d+\s*"?|dovetail(?:ed)?|drawers?|box(?:es)?|solid|[_\-]/g, ' ').replace(/\s+/g, ' ').trim();
      const wm = sp && S.materials.filter(x => x.kind === 'solid' && (words(x.wood) === sp || words(x.name).includes(sp)))
        .sort((x, y) => Math.abs(+x.thick - ((wt && wt.woodT) || 0.625)) - Math.abs(+y.thick - ((wt && wt.woodT) || 0.625)))[0];
      if (wt) { rm.settings.drawerMatT = wt.id; if (wm) rm.settings.drawerWood = wm.id; }
      if (!wt || !wm) miss.push(m.drawer);
    }
  }
  // Doors and finished parts: the finish by wood, the door template by shape (style = shape only; the finish decides material).
  const fin = m.finish || m.door, fw = wood(words(fin));
  if (fin && fw && fw !== 'melamine') pick('finish', S.finishes || [], fin, (n, l) => same(n, l));
  else if (fin && fw === 'melamine') pick('finish', S.finishes || [], fin, (n, l) => /laminate|melamine/.test(l));
  // 0.64.255 (Ayden 2026-12-07): a paint color or stain named on the finish ("SW 0032 Needlepoint Navy") is a look on the
  // shop finish picked above, never a finish of its own.
  if (fin && rm.settings.finish && typeof bidFinishPick === 'function') { const p = bidFinishPick(fin); if (p) rm.tex = { ...(rm.tex || {}), doors: p, drawers: p, finished: p }; }
  const shape = words(m.door || m.finish);
  if (shape) {
    const want = /shaker/.test(shape) ? /shaker/ : /slab|flat/.test(shape) ? /^slab/ : /5 ?piece|raised/.test(shape) ? /5-piece|raised/ : null;
    const t = want && (S.doorTemplates || []).find(x => want.test(words(x.name)));
    if (t) rm.settings.doorT = t.id; else if (m.door) miss.push(m.door);
  }
  if (m.top) {
    const n = words(m.top + ' ' + (m.topColor || ''));
    const t = (S.countertops || []).find(x => /butcher|wood/.test(n) ? /butcher/.test(words(x.name)) : /laminate|formica|wilsonart/.test(n) ? /laminate/.test(words(x.name)) : /quartz|stone|granite|thinscape|caesar|silestone|cambria|corian|solid|caldera/.test(n) ? /quartz/.test(words(x.name)) : false);
    if (t) rm.settings.countertop = t.id; else miss.push(m.top);
    if (m.topColor) (data.matNotes = data.matNotes || []).push(`${rm.name}: tops ${m.top}, ${m.topColor}`);
  }
  if (miss.length) (data.matNotes = data.matNotes || []).push(`${rm.name}: no match here for ${[...new Set(miss)].join(', ')}`);
}
// Builds a new job from the Mozaik files and saves it next to the other jobs.
// opts.folder: the Jobs folder to save it in; opts.from: where it came from, for the job notes. Resolves to the
// new job's path, or null when nothing was imported.
/* 0.64.380 (Ayden 2026-12-13: "there must be an easier way to have it understand that we want just the textures and to not
   add any doors"). Every import (Mozaik, Bid Reader, a chat Claude's takeoff) comes through importMozaik, and none of them
   may add a door style, door template or finish: they pick from the shop's, and a color or stain is a Textures pick. This
   is the one place that holds them to it: anything new is replaced by the shop's own (a color copy of a shop finish by
   that finish wearing the color, a door style by the shop's style of the same kind, a template by the shop's with the same
   styles, else the job's), every pick moves with it, and the job notes say so. It replaces the folds that ran on every
   open (0.64.230 door styles, 0.64.255 finishes). shop = the ids the new job started with. Returns lines for the notes. */
function importShopOnly(s, shop) {
  const out = [], remap = {}, d = s.job.defaults = s.job.defaults || {};
  const walk = o => { if (!o || typeof o !== 'object') return; Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'string' && remap[v]) o[k] = remap[v]; else walk(v); }); };
  const swap = (list, keep) => { const gone = s[list].filter(x => !keep(x)); s[list] = s[list].filter(keep); if (gone.length) Object.keys(s).forEach(k => { if (k !== list) walk(s[k]); }); };
  // Finishes: a color copy of a shop finish folds into it with the color on the Textures picks (ensureFinishFold), the rest
  // become the shop finish cut from the same sheet, else the job's finish.
  const fin0 = (s.finishes || []).filter(f => !shop.fin.has(f.id)).map(f => f.name);
  if (fin0.length && typeof ensureFinishFold === 'function') ensureFinishFold(s);
  const finTo = shop.fin.has(d.finish) ? d.finish : [...shop.fin][0];
  (s.finishes || []).forEach(f => { if (shop.fin.has(f.id)) return; const same = s.finishes.find(g => shop.fin.has(g.id) && g.front === f.front); if (same || finTo) remap[f.id] = same ? same.id : finTo; });
  if (Object.keys(remap).length) swap('finishes', f => !remap[f.id]);
  fin0.forEach(n => out.push(`Finish "${n}": the shop's finish`));
  Object.keys(remap).forEach(k => delete remap[k]);
  // Door styles: the shop's of the same kind (slab, routed, five piece...) and design, else of the same kind.
  const shopDs = s.doorStyles.filter(x => shop.ds.has(x.id));
  s.doorStyles.forEach(x => { if (shop.ds.has(x.id)) return;
    const to = shopDs.find(y => y.type === x.type && (y.design || 'none') === (x.design || 'none')) || shopDs.find(y => y.type === x.type) || shopDs[0];
    if (to) { remap[x.id] = to.id; out.push(`Door style "${x.name}": ${to.name}`); } });
  if (Object.keys(remap).length) swap('doorStyles', x => !remap[x.id]);
  Object.keys(remap).forEach(k => delete remap[k]);
  // Door templates: the shop's with the same door, drawer and false front styles, else the job's.
  const key = t => ['door', 'drawer', 'falseFront'].map(k => t[k] || '').join('|');
  const shopDt = s.doorTemplates.filter(t => shop.dt.has(t.id)), dtJob = shop.dt.has(d.doorT) ? d.doorT : (shopDt[0] || {}).id;
  s.doorTemplates.forEach(t => { if (shop.dt.has(t.id)) return;
    const to = shopDt.find(y => key(y) === key(t)) || shopDt.find(y => y.id === dtJob);
    if (to) { remap[t.id] = to.id; out.push(`Door template "${t.name}": ${to.name}`); } });
  if (Object.keys(remap).length) swap('doorTemplates', t => !remap[t.id]);
  return out;
}
async function importMozaik(files, opts = {}) {
  let data = readMozaik(await mozTexts(files));
  // A job sent from Bid Reader carries its takeoff (bid-reader-takeoff.json) for what a Mozaik job can't hold.
  const tk = typeof bidTakeoffOf === 'function' ? await bidTakeoffOf(files) : null;
  // A native takeoff (no Mozaik files at all): the rooms, walls and cabinets are built straight from it.
  if (!data.rooms.length && tk && (tk.native || (Array.isArray(tk.rooms) && tk.rooms.length)) && typeof bidNativeData === 'function') data = bidNativeData(tk);
  // DXF part files sent from Bid Reader 0.66.0 (takeoff dxfParts) are a job on their own (js/dxfparts.js).
  const dxfIn = tk && Array.isArray(tk.dxfParts) ? tk.dxfParts.filter(x => x && typeof x.text === 'string' && /\.dxf$/i.test(x.file || '')) : [];
  if (!data.rooms.length && !(tk && bidTakeoffItems(tk).length) && !dxfIn.length) { flash('No rooms, walls or cabinets found in that Mozaik file. Send it to Claude so the import can learn it.'); return null; }
  await flushJob();
  const first = files[0].name.replace(/\.[^.]+$/, '').replace(/ - Cabinet Designer$/, '');
  const s = blankJob(safeName(data.jobName || (tk && tk.job) || first) || 'Mozaik job', '');
  if (tk && typeof bidJobStart === 'function') bidJobStart(s);
  // 0.59.34 (Ayden 2026-11-20: "unless we import a bid, i want him to follow the bid exactly"): Bid Reader says how to
  // draw it (takeoff "draw"). 'exact' = only what the bid shows: no automatic end panels, fillers, fridge panels or shelf
  // supports (the switches stay in the item bar to turn on). 'larkul' (and older Bid Reader) = the shop's rules.
  if (tk) {
    s.job.bidDraw = tk.draw === 'exact' ? 'exact' : 'larkul';
    // 0.64.214: which Bid Reader bid it is, so its bid result and marked misses go back to that bid.
    if (tk.bid) { s.job.bidId = String(tk.bid); s.job.bidName = String(tk.bidName || tk.job || ''); }
    if (s.job.bidDraw === 'exact') s.job.layout = { ...(s.job.layout || {}), autoPanels: false, autoFillers: false, fridgePanels: false };
    s.bidSupp = 1; s.fridgeP = 1;
    // 0.64.212: the plan sheets Bid Reader saved for each room, for the Plan sheet button (js/plansheet.js).
    if (Array.isArray(tk.sheets)) s.job.bidSheets = tk.sheets.filter(x => x && typeof x.path === 'string' && x.path).slice(0, 60)
      .map(x => ({ label: String(x.label || '').slice(0, 80), path: x.path, rooms: Array.isArray(x.rooms) ? x.rooms.map(String) : [], w: +x.w || 0, h: +x.h || 0 }));
  }
  // The texture list, for showing the bid's finish (bidFinishLook).
  if (tk && typeof loadTexLib === 'function') await loadTexLib().catch(() => {});
  if (typeof loadPaints === 'function') await loadPaints().catch(() => {});
  const shop = { ds: new Set(s.doorStyles.map(d => d.id)), dt: new Set(s.doorTemplates.map(t => t.id)), fin: new Set((s.finishes || []).map(f => f.id)) };
  const prev = S; S = s; attachRoom(S);
  let rooms, added = null;
  mozImportPtWarn = [];
  try {
    rooms = mozRooms(data);
    // 0.63.75 (Ayden 2026-11-25: "when we import into cabinet designer it will just be correct"): every cabinet row of a
    // native bid comes in as a cabinet. Any that didn't are named in the import message and the job notes.
    if (tk && tk.native) data.rows = rooms.map((rm, i) => {
      const want = ((data.rooms[i] || {}).prods || []).filter(p => p.type > 0 && !(p.sub > 0)), got = rm.cabinets.filter(c => c.fromMozaik && !c.made).length;
      return want.length > got ? `${rm.name}: ${want.length} cabinet rows, ${got} placed` : '';
    }).filter(Boolean);
    if (tk) added = bidTakeoffAdd(rooms, tk);
    // 0.60.0: and the way the chat takeoffs draw bids (tops by others at $0, finish look, corner panels, overlap check).
    if (tk && typeof bidRules === 'function') added = bidRules(rooms, tk, added);
  } finally { S = prev; }
  if (!rooms.length && dxfIn.length) rooms = s.rooms; // DXF parts only: the new job's empty room
  if (!rooms.length) { flash('Nothing in that job to bring in.'); return null; }
  s.rooms = rooms; s.roomId = rooms[0].id; s.job.notes = `Imported from ${opts.from || 'Mozaik'} ${new Date().toLocaleDateString()}`;
  if (dxfIn.length && typeof dxfFromTakeoff === 'function') s.job.notes += '\n' + dxfFromTakeoff(dxfIn, s);
  const kept = importShopOnly(s, shop); if (kept.length) s.job.notes += '\nUsed the shop\'s own in place of ones the import would have added:\n' + kept.join('\n');
  if (added && added.overlaps && typeof bidOverlapNote === 'function') s.job.notes += '\n' + bidOverlapNote(added.overlaps);
  if (added && added.fitNotes && added.fitNotes.length) s.job.notes += '\nSize priority on import (rule 3.14):\n' + added.fitNotes.join('\n');
  if (added && added.blindNotes && added.blindNotes.length) s.job.notes += '\nBlind corners in dead corners:\n' + added.blindNotes.join('\n');
  if (added && added.cornerChecks && added.cornerChecks.length) s.job.notes += '\nCorners to check:\n' + added.cornerChecks.join('\n');
  if (added && added.brief && typeof bidBriefNote === 'function') s.job.notes += '\n' + bidBriefNote(added.brief);
  if (data.rows && data.rows.length) s.job.notes += '\nCabinet rows from the bid that did not come in as cabinets (check these rooms against the bid):\n' + data.rows.join('\n');
  // 0.61.0: Mozaik products with no match here, and the Mozaik materials (tops colour, names with no match).
  const tally = list => { const k = {}; (list || []).forEach(n => { k[n] = (k[n] || 0) + 1; }); return Object.entries(k).map(([n, q]) => q > 1 ? `${q} × ${n}` : n); };
  const flagged = tally(data.flagged);
  if (flagged.length) s.job.notes += '\nNot matched, check these (not drawn):\n' + flagged.join('\n');
  if (data.matNotes && data.matNotes.length) s.job.notes += '\nMozaik materials:\n' + data.matNotes.join('\n');
  const ptWarn = [...new Set(mozImportPtWarn)];
  if (ptWarn.length) s.job.notes += '\nMozaik products with points saved without a formula (check them at other sizes):\n' + ptWarn.join('\n');
  const folder = opts.folder || viewFolder(jobs.view), p = freePath(folder, s.job.name);
  s.job.name = jobNameOf(p);
  ['status', 'stageAt', 'was', 'tag'].forEach(k => delete s.job[k]);
  await jobStore().mkdir(folder).catch(() => {}); await jobStore().write(p, JSON.stringify(s));
  // 0.64.323: Bid Reader 0.58.0's review PDF (every sheet it used, with its suspected issues) goes into the job's
  // Plans & Job folder, and the Plan sheet bar links it (js/plansheet.js).
  if (tk && tk.review && typeof tk.review.path === 'string' && typeof bidReviewCopy === 'function' && await bidReviewCopy(s, p, tk.review))
    await jobStore().write(p, JSON.stringify(s)).catch(() => {});
  await refreshJobs();
  loadJobState(attachRoom(s), p);
  const nc = rooms.reduce((t, r) => t + r.cabinets.length, 0), nw = rooms.reduce((t, r) => t + r.walls.filter(w => !w.island && !w.hidden).length, 0);
  const sk = {}; (data.skipped || []).forEach(n => { sk[n] = (sk[n] || 0) + 1; });
  const left = Object.entries(sk).map(([n, k]) => k > 1 ? `${k} ${n}` : n).join(', ');
  flash(`Imported ${s.job.name} from ${opts.from || 'Mozaik'}: ${rooms.length} room${rooms.length > 1 ? 's' : ''}, ${nw} walls, ${nc} cabinets.${data.rows && data.rows.length ? ` ${data.rows.length} room${data.rows.length > 1 ? 's are' : ' is'} missing cabinet rows from the bid, listed in the job notes.` : ''}${flagged.length ? ` No match for ${flagged.length} product${flagged.length > 1 ? 's' : ''}, listed in the job notes.` : ''}${ptWarn.length ? ` ${ptWarn.length} Mozaik product point${ptWarn.length > 1 ? 's are' : ' is'} saved without a formula and won't follow the size, listed in the job notes.` : ''}${left ? ' Not brought in: ' + left + '.' : ''}${typeof bidTakeoffNote === 'function' ? bidTakeoffNote(added) : ''}`);
  return p;
}
// Anything that is not a Cabinet Designer job file is read as Mozaik.
const isMozaikPick = files => files.length > 1 || !/\.json$/i.test(files[0].name);
// Copies Bid Reader's review PDF (hub Files › Bids/<job>/Takeoff/...) into the new job's Plans & Job folder and notes it
// on the job (s.job.bidReview). True when it was copied.
async function bidReviewCopy(s, p, review) {
  try {
    if (!inHub() || !isJobDirPath(p) || /(^|\/)\.\.(\/|$)/.test(review.path)) return false;
    const dir = jobSubDir(p, 'plans');
    const res = await fetch(Hub.files.url(review.path), { cache: 'no-store' });
    if (!res.ok) return false;
    const name = safeName(String(review.name || 'Bid review').replace(/\.pdf$/i, '')) + '.pdf';
    await cdFiles.mkdir(dir).catch(() => {});
    await hubSaveOver(new File([await res.blob()], name, { type: 'application/pdf' }), dir, cdFiles);
    s.job.bidReview = { name, path: dir + '/' + name };
    s.job.notes += `\nBid Reader review PDF (every sheet it used, with its suspected issues): Plans & Job › ${name}`;
    return true;
  } catch (e) { console.warn('cabinet-designer: bid review PDF', e); return false; }
}
