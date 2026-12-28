// Build check: virtual assembly of one cabinet (0.64.135, Ayden 2026-12-01: "i want a logic process that actually builds the
// cabinet and understand if it woks or not, we can slowly work on him overtime"). First written as the 2026-11-20 system
// check's test tool; now part of the program, run by the drawing helper (helper.js) on the cabinets in the open room.
// Buyout doors (not cut) still count for the hinge plates: their hinges are where the door's hinge heights put them.
// Places each cut part where it goes in the cabinet (X right from the left outside face, Y back from the front edge of
// the sides, Z up from the floor), then checks: every edge hole meets a face hole on the part it joins (and the other
// way round), hinge cups meet their plates, runner holes match the drawer boxes on both sides, shelf pins match left to
// right and sit under the shelf, nothing overlaps (grooves, notches and tabs cut away), panels fill their openings,
// holes don't run into each other or out of the part, and the CNC file's mirror matches how the part is placed.
// window.asmCab(c) -> { label, placed, unplaced: [names], problems: [text], info: [text], stats }
(function () {
  const IN = 25.4;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], nX = [-1, 0, 0], nY = [0, -1, 0], nZ = [0, 0, -1];
  const f3 = v => (Math.round(v * 1000) / 1000).toString();
  const fp = q => `(${f3(q[0])}, ${f3(q[1])}, ${f3(q[2])})`;
  const mm = v => (Math.round(v * IN * 10) / 10) + ' mm';

  // A placed part: o + u*x + v*y + n*z, z through the thickness. side0/side1: the face names at z = 0 and z = T.
  const P = (pt, o, u, v, n, f0, f1, extra = {}) => ({ pt, o, u, v, n, f0, f1, T: pt.T, L: pt.L, W: pt.W, ...extra });
  const faceSide = (pl, face) => face === pl.f1 || (Array.isArray(pl.f1) && pl.f1.includes(face)) ? 1 : face === pl.f0 || (Array.isArray(pl.f0) && pl.f0.includes(face)) ? 0 : null;
  const at = (pl, x, y, z) => add(add(add(pl.o, mul(pl.u, x)), mul(pl.v, y)), mul(pl.n, z));
  const local = (pl, w) => { const d = sub(w, pl.o); return [dot(d, pl.u), dot(d, pl.v), dot(d, pl.n)]; };

  // Part outline in the designer frame (x along L, y down from L1). p.outline is in the CNC frame (y up from L2).
  // 0.64.569 (Ayden 2026-12-18: "it doesnt startup nice"): the overlap check asks for a part's outline at every 1/32" point
  // it samples (millions on a job), and each ask made the list again. Made once per part (same numbers), kept while the
  // part's outline and width are the same.
  const olKept = new WeakMap();
  const outlineOf = pt => {
    if (!(pt.outline && pt.outline.length >= 3)) return null;
    const k = olKept.get(pt); if (k && k.src === pt.outline && k.W === pt.W && k.n === pt.outline.length) return k.ol;
    const ol = pt.outline.map(q => [q.x, pt.W - q.y]); olKept.set(pt, { src: pt.outline, W: pt.W, n: pt.outline.length, ol }); return ol;
  };
  const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
  const segDist = (x, y, x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; let t = l2 ? ((x - x1) * dx + (y - y1) * dy) / l2 : 0; const inside = t >= -1e-9 && t <= 1 + 1e-9; t = Math.max(0, Math.min(1, t)); return { d: Math.hypot(x - x1 - t * dx, y - y1 - t * dy), inside }; };
  // Whether a local point is solid material of the part (outline, notches, grooves, pockets and rabbets cut away).
  function solidAt(pl, x, y, z, e) {
    const pt = pl.pt;
    if (z < e || z > pl.T - e) return false;
    const ol = outlineOf(pt);
    if (ol) { if (!inPoly(x, y, ol)) return false; } else if (x < e || x > pl.L - e || y < e || y > pl.W - e) return false;
    for (const o of pt.ops) {
      if (o.type === 'notch') { if (x > o.x - e && x < o.x + o.w + e && y > o.y - e && y < o.y + o.h + e) return false; continue; }
      const s = o.face ? faceSide(pl, o.face) : null; if (s === null) continue;
      const dz = s === 0 ? z : pl.T - z;
      if (o.type === 'groove') { if (dz < o.depth + e) { const q = segDist(x, y, o.x1, o.y1, o.x2, o.y2); if (q.inside && q.d < o.width / 2 + e) return false; } continue; }
      if ((o.type === 'pocket' || o.type === 'rabbet' || o.type === 'cutout') && dz < (o.type === 'cutout' ? 99 : o.depth) + e) { if (x > o.x - e && x < o.x + o.w + e && y > o.y - e && y < o.y + o.h + e) { if (o.type !== 'rabbet') return false; const r = o.width; if (x < o.x + r || x > o.x + o.w - r || y < o.y + r || y > o.y + o.h - r) return false; } }
    }
    return true;
  }
  // 0.64.569 (Ayden 2026-12-18: "it doesnt startup nice"): the overlap check below asks solidAt at every 1/32" point two
  // parts share (most of the build check's time). solidTest(pl, e) answers exactly what solidAt(pl, x, y, z, e) does,
  // with the same sums in the same order, but works out once per part what solidAt worked out at every point (the
  // outline, which face each cut is on, the cut boxes and groove lines) and makes no lists or objects per point.
  function solidTest(pl, e) {
    const pt = pl.pt, T = pl.T, ol = outlineOf(pt), Lx = pl.L - e, Wy = pl.W - e, Tz = pl.T - e, cuts = [];
    for (const o of pt.ops) {
      if (o.type === 'notch') { cuts.push({ k: 0, x0: o.x - e, x1: o.x + o.w + e, y0: o.y - e, y1: o.y + o.h + e }); continue; }
      const s = o.face ? faceSide(pl, o.face) : null; if (s === null) continue;
      if (o.type === 'groove') { const dx = o.x2 - o.x1, dy = o.y2 - o.y1; cuts.push({ k: 1, s, dm: o.depth + e, ax: o.x1, ay: o.y1, dx, dy, l2: dx * dx + dy * dy, hw: o.width / 2 + e }); continue; }
      if (o.type === 'pocket' || o.type === 'rabbet' || o.type === 'cutout') {
        const r = o.width;
        cuts.push({ k: 2, s, dm: (o.type === 'cutout' ? 99 : o.depth) + e, x0: o.x - e, x1: o.x + o.w + e, y0: o.y - e, y1: o.y + o.h + e, rab: o.type === 'rabbet', rx0: o.x + r, rx1: o.x + o.w - r, ry0: o.y + r, ry1: o.y + o.h - r });
      }
    }
    const n = cuts.length;
    return (x, y, z) => {
      if (z < e || z > Tz) return false;
      if (ol) { if (!inPoly(x, y, ol)) return false; } else if (x < e || x > Lx || y < e || y > Wy) return false;
      for (let i = 0; i < n; i++) {
        const o = cuts[i];
        if (o.k === 0) { if (x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1) return false; continue; }
        const dz = o.s === 0 ? z : T - z;
        if (o.k === 1) {
          if (dz < o.dm) {
            let t = o.l2 ? ((x - o.ax) * o.dx + (y - o.ay) * o.dy) / o.l2 : 0;
            if (t >= -1e-9 && t <= 1 + 1e-9) { t = Math.max(0, Math.min(1, t)); if (Math.hypot(x - o.ax - t * o.dx, y - o.ay - t * o.dy) < o.hw) return false; }
          }
          continue;
        }
        if (dz < o.dm && x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1) { if (!o.rab) return false; if (x < o.rx0 || x > o.rx1 || y < o.ry0 || y > o.ry1) return false; }
      }
      return true;
    };
  }
  function aabb(pl) {
    const ol = outlineOf(pl.pt), xs = ol ? ol.map(q => q[0]) : [0, pl.L], ys = ol ? ol.map(q => q[1]) : [0, pl.W];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const pts = [[x0, y0, 0], [x1, y0, 0], [x0, y1, 0], [x1, y1, 0], [x0, y0, pl.T], [x1, y0, pl.T], [x0, y1, pl.T], [x1, y1, pl.T]].map(q => at(pl, ...q));
    return [0, 1, 2].map(k => [Math.min(...pts.map(q => q[k])), Math.max(...pts.map(q => q[k]))]);
  }

  window.asmCab = function (c, opts = {}) {
    const out = { label: (LBL[c.id] || c.name) + ' ' + c.name, id: c.id, lib: c.libId, problems: [], info: [], placed: 0, unplaced: [] };
    const prob = s => { if (!out.problems.includes(s)) out.problems.push(s); }, info = s => { if (!out.info.includes(s)) out.info.push(s); };
    if ((c.moz && typeof isMoz === 'function' && isMoz(c)) || (c.made && typeof madeDef === 'function' && madeDef(c))) { out.skip = 'Mozaik/made product'; return out; }
    const b = buildParts(c), parts = b.parts.filter(q => q.cabId === c.id);
    // 0.64.569: the build's own warnings ride along, so the helper doesn't build the cabinet a second time for them.
    Object.defineProperty(out, 'warn', { value: b.warn || [], enumerable: false });
    const p = effParams(c), mt = cabMatTOf(c), cm = mat(mt.carcass) || S.materials[0], t = cm.thick;
    const bm = mat(mt.back) || cm, bt = bm.thick;
    const ffr = faceFrame(c), W = c.w, H = c.h, D = c.d - (ffr ? ffr.thick : 0), tk = hasToe(c) ? p.toeKickHeight : 0;
    const feet = onFeet(c, p), sh = feet ? tk : 0;
    const zIn0 = tk + t, zIn1 = H - t, inW = W - 2 * t, backY = D - p.backInset - bt, iT = insetT(c), inD = backY - iT;
    const gc = Math.max(0, +(p.grooveClear ?? 0.03125) || 0), gReach = Math.max(0, p.dadoDepth - gc);
    const fronts = b.fronts || computeFronts(c, p), rails = caseRails(c, p, fronts, t), dParts = drawerPartitions(c, p, fronts, t, rails);
    const lay = interiorLayout(c, p, fronts), bp = blindPart(c, p, t), corner = isCorner(c), shaped = hasCabShape(c) || !!(cabTopShape(c) || {}).edges;
    const sl = hwPick(cabSet(c, 'slide'), 'slide'), hg = cabHinge(c), pin = hwPick(roomSet('shelfpin'), 'shelfpin');
    out.stats = { W, H, D, t, parts: parts.length, joint: [cabSet(c, 'jointU'), cabSet(c, 'jointF')].join('/'), base: p.baseType, feet };
    if (corner || shaped) info('corner or shaped cabinet: box parts placed as a square box, corner pieces left out');
    const pls = [], used = new Set();
    const put = pl => { pls.push(pl); used.add(pl.pt); return pl; };
    const one = name => parts.find(q => q.name === name && !used.has(q));
    const plain = n => n.replace(/ \(finished inside\)$/, '');
    // Panels between the sides are centred (tabs, or growth into dados, come out evenly on both ends).
    // The sides hold the outside size; a side cut from a thicker or thinner sheet (finished end) moves its inside face.
    const sideT = n => (parts.find(q => plain(q.name) === n) || { T: t }).T, lt = sideT('Left side'), rt = sideT('Right side'), iW = W - lt - rt;
    const between = q => lt + (iW - q.L) / 2;
    // A bottom/top from a thicker sheet keeps the outside flush, so what stands between them starts that much higher.
    const tOf = n => { const q = parts.find(z => plain(z.name).startsWith(n)); return q ? q.T - t : 0; };
    const dBot = tOf('Bottom'), dTop = parts.some(z => plain(z.name) === 'Top') ? tOf('Top') : tOf('Front stretcher'), dRear = parts.some(z => plain(z.name) === 'Rear stretcher') ? tOf('Rear stretcher') : tOf('Top');
    const endD = z => { if (Math.abs(z - zIn0) < 2e-3) return dBot; if (Math.abs(z - zIn1) < 2e-3) return dTop;
      const s = rails.stretchers.find(q => Math.abs(q.z - t / 2 - z) < 2e-3 || Math.abs(q.z + t / 2 - z) < 2e-3); if (s && s.pt) return (s.pt.T - t) / 2;
      const f = rails.shelves.find(q => Math.abs(q.z - t / 2 - z) < 2e-3 || Math.abs(q.z + t / 2 - z) < 2e-3); if (f) return tOf(`Fixed shelf ${f.row + 1}`) / 2; return 0; };
    const midZ = (z0, z1, L) => (z0 + endD(z0) + z1 - endD(z1)) / 2 - L / 2;
    parts.forEach(q => {
      const nm = plain(q.name);
      if (nm === 'Left side') put(P(q, [0, D - q.W, sh], Z, Y, X, 'outside', 'inside'));
      else if (nm === 'Right side') put(P(q, [W, D - q.W, sh], Z, Y, nX, 'outside', 'inside'));
      else if (nm === 'Bottom') put(P(q, [between(q), 0, zIn0 - t], X, Y, Z, 'outside', 'inside'));
      else if (nm === 'Top') put(P(q, [between(q), 0, zIn1 + t - q.T], X, Y, Z, 'inside', 'outside'));
      // 0.64.202: under an apron sink the front stretcher comes down under the sink (build.js apronStretcherZ, its middle).
      else if (nm === 'Front stretcher') { const az = apronStretcherZ(c, p, t); put(P(q, [between(q), az !== null ? iT : 0, az !== null ? az - q.T / 2 : zIn1 + t - q.T], X, Y, Z, 'inside', 'outside')); }
      else if (nm === 'Rear stretcher') { const ra = rearStretcherAt(p, D, backY, bt); put(P(q, [between(q), ra ? ra.y0 : backY - p.stretcherWidth, zIn1 + t - q.T], X, Y, Z, 'inside', 'outside')); }
      else if (/^Drawer stretcher/.test(nm)) { const k = rails.stretchers.find(s => s.pt === q) || rails.stretchers[(+(nm.match(/\d+$/) || [1])[0]) - 1] || rails.stretchers[0]; if (k) put(P(q, [between(q), iT, k.z - q.T / 2], X, Y, Z, ['bottom', 'inside'], 'top')); }
      else if (nm === 'Sink apron') put(P(q, [between(q), iT, H], X, nZ, Y, 'front', 'back'));
      else if (/^Fixed shelf \d+$/.test(nm) && q.jx !== undefined) put(P(q, [bp ? bp.o0 : between(q), iT, q.jx - q.T / 2], X, Y, Z, 'bottom', 'top'));
      // 0.64.713 (other.md C): the partitions and fixed shelves of an opening split inside (intsplit.js) say where they are,
      // as ops3d.js places them (covered-bridge-1216: their holes read as having no part behind them).
      else if (q.inq && q.inq.x !== undefined) put(P(q, [q.inq.x, iT, q.inq.z0], Z, Y, X, 'left', 'right'));
      else if (q.inq) put(P(q, [q.inq.x0, iT, q.inq.z], X, Y, Z, 'bottom', 'top'));
      else if (/nailer$/.test(nm) && q.jz) { const y0 = q.jy - t / 2; put(P(q, [between(q), y0, q.jz[1]], X, nZ, Y, 'front', 'back')); }
      else if (nm === 'Back' && !angledCorner(c)) put(P(q, [lt + (iW - q.W) / 2, backY, backFullHeight(c, p) ? H - grooveClear(p) - q.L : zIn0 + dBot - (q.L - (zIn1 - zIn0 - dBot - dRear)) / 2], Z, X, Y, 'inside', 'outside'));
      else if (/^Blind corner inside panel/.test(nm) && bp) { const pcs = blindPieces(c, p, t, rails), d = /\(upper\)$/.test(nm) ? pcs[pcs.length - 1] : pcs[0]; if (d) put(P(q, [d.x, iT, midZ(d.z0, d.z1, q.L)], Z, Y, X, 'left', 'right')); }
      else if (/^Drawer partition/.test(nm)) { const k = +(nm.match(/(\d+)$/) || [0, 1])[1] - 1, d = dParts[k] || dParts[0]; if (d) put(P(q, [d.x, iT, midZ(d.z0, d.z1, q.L)], Z, Y, X, 'left', 'right')); }
      else if (nm === 'Vertical divider' && lay.divX !== null) put(P(q, [lay.divX - t / 2, iT, midZ(lay.zIn0, lay.zIn1, q.L)], Z, Y, X, 'left', 'right'));
    });
    // Fronts in the order buildParts makes them; drawer boxes follow their drawer front.
    const fq = parts.filter(q => !used.has(q)), frontsOrd = fronts.filter(f => ['door', 'drawer', 'false'].includes(f.type));
    let fi = 0, k = 0;
    const boxes = [], buyHinge = [];
    for (; fi < frontsOrd.length; fi++) {
      const f = frontsOrd[fi]; if (f.face) { info('angled corner fronts not placed'); continue; }
      // 0.64.713 (fronts.md 4): named as buildParts names the front's part. A false front riding on a linked drawer or door is
      // cut as a "Drawer front" or "Door"; looking for "False front" ran past every part after it (11 parts unplaced).
      const lbl = f.type === 'door' ? 'Door' : f.type === 'false' ? (f.fill === 'rail' ? 'Sink rail' : f.fill === 'stile' ? 'Sink stile' : f.ride !== undefined && f.was === 'drawer' ? 'Drawer front' : f.ride !== undefined && f.was === 'door' ? 'Door' : 'False front') : f.was === 'false' ? 'False front' : 'Drawer front';
      // 0.64.202: a bought drawer front isn't cut, but its drawer box is (Covered Bridge vanity: every runner hole read
      // as having no drawer).
      const { ds } = frontStyle(c, f), buy = ds.source === 'buyout';
      if (buy) { info('buyout fronts (not cut)'); if (f.type === 'door') { const hg = cabHinge(c); if (hg) frontHinges(p, f, hg).forEach(h => buyHinge.push(f.z0 + h, f.z0 + h + sh)); } if (f.type !== 'drawer') continue; }
      if (!buy) {
      const k0 = k;
      while (k < fq.length && !(fq[k].name.startsWith(lbl) && ['door', 'drawerFront', 'frame'].includes(fq[k].kind))) k++;
      if (k >= fq.length) { k = k0; continue; } // no part for this front: the fronts after it still have theirs
      // This front's parts: one slab (and the insert panels after it), or a stile (left) and everything up to the next one.
      const isF = q => q && q.name.startsWith(lbl) && ['door', 'drawerFront', 'frame'].includes(q.kind);
      const first = fq[k];
      if (first.kind === 'door' || first.kind === 'drawerFront') {
        put(P(first, [f.x0, -first.T, f.z0], Z, X, Y, 'front', 'back', { front: f })); k++;
        while (isF(fq[k]) && fq[k].kind === 'frame') used.add(fq[k++]);
      } else {
        let n = 0;
        while (isF(fq[k]) && !(n && /stile \(left\)$/.test(fq[k].name))) {
          const q = fq[k++]; n++;
          if (/stile \(left\)$/.test(q.name)) put(P(q, [f.x0, -q.T, f.z0], Z, X, Y, 'front', 'back', { front: f }));
          else if (/stile \(right\)$/.test(q.name)) put(P(q, [f.x1, -q.T, f.z0], Z, nX, Y, 'front', 'back', { front: f }));
          else used.add(q);
        }
      }
      }
      if (f.type === 'drawer' && !f.face && sl) {
        const bx = drawerBoxAt(c, p, f); if (!bx) continue;
        const names = ['Drawer side', 'Drawer side (L)', 'Drawer side (R)', 'Drawer box front', 'Drawer box back', 'Drawer bottom'], got = {};
        for (const n of names) { const i = fq.findIndex((q, j) => j >= k && q.name === n && !used.has(q)); if (i >= 0) got[n] = fq[i]; }
        // A handed pair (build.js drawerSideHanded) is a left and a right part, the right one drawn from its rear end.
        const sdR = got['Drawer side'] ? null : got['Drawer side (R)'];
        if (!got['Drawer side'] && !got['Drawer side (L)']) continue;
        const sd = got['Drawer side'] || got['Drawer side (L)'], st = sd.T, y0 = 0, z = bx.z, ow = bx.x1 - bx.x0;
        const box = { f, bx, pl: [] };
        box.pl.push(put(P(sd, [bx.x0, y0, z], Y, Z, X, 'outside', 'inside', { box })));
        if (sdR) box.pl.push(put(P(sdR, [bx.x1, y0 + sdR.L, z], nY, Z, nX, 'outside', 'inside', { box, handed: 1 })));
        else { box.pl.push(P(sd, [bx.x1, y0 + sd.L, z], nY, Z, nX, 'outside', 'inside', { box, mirror: P(sd, [bx.x1, y0, z], Y, Z, nX, 'outside', 'inside') })); pls.push(box.pl[1]); }
        const fr = got['Drawer box front'], bk = got['Drawer box back'], bo = got['Drawer bottom'];
        // Dovetail boxes (vmore.js V4): front and back run the full box width, interlocking with the sides at the corners.
        const dove = (p.drawerBox || 'butt') === 'dovetail' && !bx.full && !DRAWER_BOX_TYPES.some(t2 => t2.v && t2.v === drawerMatT(cabSet(c, 'drawerMatT')).box), fx0 = dove ? bx.x0 : bx.x0 + st;
        box.dove = dove;
        if (dove && fr && Math.abs(fr.L - ow) > 0.005) prob(`Dovetail drawer box front is ${f3(fr.L)} long for a ${f3(ow)} wide box`);
        if (fr) box.pl.push(put(P(fr, [fx0, y0, z], X, Z, Y, 'front', 'inside', { box })));
        const bdT = bo ? bo.T : bx.bt, full = bx.full;
        if (bk) box.pl.push(put(P(bk, [fx0, y0 + sd.L - st, full ? z : z + bx.rec + bdT], X, Z, Y, 'inside', 'back', { box })));
        if (bo) {
          const gd = (sd.ops.find(o => o.why === 'drawer bottom') || {}).depth || p.drawerBottomDado;
          box.pl.push(put(P(bo, [bx.x0 + st - gd + (ow - 2 * st + 2 * gd - bo.W) / 2, y0 + st - gd, z + bx.rec], Y, X, Z, 'bottom', 'top', { box })));
        }
        // Face frame: spacers on the sides bring the runners out to the frame's opening.
        const sps = fq.filter((q, j) => j >= k && q.name === 'Drawer slide spacer' && !used.has(q));
        if (sps[0] && ffr) { const q = sps[0], zc = bx.z + ((sl.cabHoles || [])[0] || { z: 0 }).z / IN; used.add(q);
          pls.push(P(q, [t, 0, zc - q.W / 2], Y, Z, X, 'outside', 'inside', { box })); pls.push(P(q, [W - t, 0, zc + q.W / 2], Y, nZ, nX, 'outside', 'inside', { box })); }
        boxes.push(box);
      }
    }
    // Drawer box back with a notched outline: its outline's L1 (y = W in CNC) is the box bottom edge; our v runs up from the bottom.
    pls.forEach(pl => { if (pl.nFlipY) { pl.o = add(pl.o, mul(pl.v, pl.W)); pl.v = mul(pl.v, -1); } });
    out.placed = pls.length;
    parts.forEach(q => { if (!used.has(q) && !['toekick', 'applied', 'filler', 'ladder', 'frame', 'spacer', 'shelf'].includes(q.kind) && !/^Roll-out|^Tray divider|^Separator/.test(q.name)) out.unplaced.push(q.name); });

    // ---- 1. Sizes: panels fill their openings ----
    const sizeOf = n => parts.find(q => plain(q.name) === n);
    const L_ = sizeOf('Left side'), R_ = sizeOf('Right side');
    if (!corner && !shaped && !bp) {
      [['Bottom', iW], ['Top', iW], ['Front stretcher', iW], ['Rear stretcher', iW]].forEach(([n, want]) => { const q = sizeOf(n); if (q && q.L < want - 0.005) prob(`${n} is ${f3(want - q.L)}" short of the inside width (${f3(q.L)} vs ${f3(want)})`); });
      const bk = sizeOf('Back'); if (bk && p.dadoDepth > 0) { if (bk.W < iW + 0.01 && gReach > 0) prob(`Back is no wider than the inside (${f3(bk.W)} vs ${f3(iW)}), it can't reach the dados`); if (bk.W > iW + 2 * p.dadoDepth + 1e-3) prob(`Back is wider than the dados allow (${f3(bk.W)} vs ${f3(iW + 2 * p.dadoDepth)})`); }
      if (L_ && Math.abs(L_.L - (H - sh)) > 0.005) prob(`Left side height ${f3(L_.L)} vs cabinet ${f3(H - sh)}`);
    }
    // Outside size: the sides' outside faces are the cabinet's width whatever sheet they're cut from.
    if (!corner && !shaped) ['Bottom', 'Top'].forEach(n => { const q = sizeOf(n); if (q && !q.outline && q.L > iW + 2 * Math.max(p.dadoDepth || 0, 0.25) + 0.005) prob(`${n} is ${f3(q.L)} long, more than the ${f3(iW)} between the sides`); });
    // Fronts: sizes and gaps.
    pls.filter(pl => pl.front && (pl.pt.kind === 'door' || pl.pt.kind === 'drawerFront')).forEach(pl => { const f = pl.front; if (Math.abs(pl.L - (f.z1 - f.z0)) > 0.005 || Math.abs(pl.W - (f.x1 - f.x0)) > 0.005) prob(`${pl.pt.name} is ${f3(pl.W)} x ${f3(pl.L)}, its opening ${f3(f.x1 - f.x0)} x ${f3(f.z1 - f.z0)}`); });
    const fGap = iT ? Math.max(0, +(p.insetReveal ?? 0.09375) || 0) : p.frontGap;   // 0.64.185: inset fronts keep the inset reveal between them
    for (let i = 0; i < fronts.length; i++) for (let j = i + 1; j < fronts.length; j++) {
      // 0.64.413: the wood round an apron sink (apronFill: stiles and the rail under the sink) butts together like a face frame.
      const a = fronts[i], q = fronts[j]; if (a.face || q.face || (a.fill && q.fill)) continue;
      const ox = Math.min(a.x1, q.x1) - Math.max(a.x0, q.x0), oz = Math.min(a.z1, q.z1) - Math.max(a.z0, q.z0);
      if (ox > 0.001 && oz > 0.001) prob(`Fronts ${i + 1} and ${j + 1} overlap`);
      else if (ox > 0.001 && oz > -fGap + 0.001 && oz <= 0.001) prob(`Fronts ${i + 1} and ${j + 1} are ${f3(-oz)}" apart, gap is ${f3(fGap)}"`);
      else if (oz > 0.001 && ox > -fGap + 0.001 && ox <= 0.001) prob(`Fronts ${i + 1} and ${j + 1} are ${f3(-ox)}" apart side to side, gap is ${f3(fGap)}"`);
    }

    // ---- 2. Holes ----
    const holes = [];
    pls.forEach(pl => pl.pt.ops.forEach(o => {
      if (o.type === 'bore') {
        const s = faceSide(pl, o.face); if (s === null) { if (!pl.box || pl === pl.box.pl[0] || true) holes.push({ pl, o, unknownFace: true }); return; }
        const E = at(pl, o.x, o.y, s ? pl.T : 0), dir = s ? mul(pl.n, -1) : pl.n, depth = o.through ? pl.T : o.depth;
        holes.push({ pl, o, E, dir, depth, r: o.dia / 2, edge: false });
      } else if (o.type === 'hbore') {
        const e = pl.pt.outline ? t + 0.02 : 0.02, d = o.x <= e ? pl.u : o.x >= pl.L - e ? mul(pl.u, -1) : o.y <= e ? pl.v : o.y >= pl.W - e ? mul(pl.v, -1) : null;
        if (!d) { prob(`${pl.pt.name}: edge hole at x ${f3(o.x)} y ${f3(o.y)} is not on an edge`); return; }
        holes.push({ pl, o, E: at(pl, o.x, o.y, o.inset), dir: d, depth: o.depth, r: o.dia / 2, edge: true });
      }
    }));
    holes.filter(h => h.unknownFace).forEach(h => prob(`${h.pl.pt.name}: ${h.o.why} hole is on face "${h.o.face}", which this check doesn't know for that part`));
    const H2 = holes.filter(h => !h.unknownFace);
    // Joint holes: edge holes and the side's holes for them (why = the joint name).
    const jointWhy = w => /\((bottom|top|front stretcher|rear stretcher|stretcher|drawer stretcher|sink apron|nailer|top nailer|bottom nailer|shelf nailer|fixed shelf.*|shelf|divider|drawer partition|blind corner inside panel|partition)\)( dowel)?$/i.test(w || '');
    const tol0 = 0.012; // 0.3 mm
    // A part cut from a finish sheet of another thickness puts its holes up to half the difference off centre (Ayden: fine).
    const tolFor = (...hs) => tol0 + Math.max(0, ...hs.map(h => h && h.pl ? Math.abs(h.pl.pt.T - t) : 0));
    const tol = tol0;
    const mates = new Map();
    H2.filter(h => h.edge).forEach(h => {
      if (h.pl.box) return; // drawer box rear hook holes: no mate in the cabinet
      const ends = g => g.o.through ? [g.E, add(g.E, mul(g.dir, g.depth))] : [g.E];
      // A through hole also takes an edge hole anywhere along it (a panel sitting down in a locating rabbet).
      const onAxis = g => { if (!g.o.through) return false; const d = sub(h.E, g.E), a = dot(d, g.dir), tl = tolFor(g, h); return a > -tl && a < g.depth + tl && len(sub(d, mul(g.dir, a))) < tl; };
      const m = H2.find(g => !g.edge && g.pl !== h.pl && Math.abs(dot(g.dir, h.dir)) > 0.999 && (ends(g).some(E => len(sub(E, h.E)) < tolFor(g, h)) || onAxis(g)));
      if (m) { mates.set(h, m); mates.set(m, h); }
      else {
        const near = H2.filter(g => !g.edge && g.pl !== h.pl && dot(g.dir, h.dir) < -0.999 && Math.abs(dot(sub(g.E, h.E), g.dir)) < 0.05).sort((a, q) => len(sub(a.E, h.E)) - len(sub(q.E, h.E)))[0];
        prob(`${h.pl.pt.name}: edge hole (${h.o.why}) at ${fp(h.E)} has no matching hole${near ? `; nearest is ${near.pl.pt.name} ${near.o.why} ${mm(len(sub(near.E, h.E)))} away` : ''}`);
      }
    });
    H2.filter(h => !h.edge && jointWhy(h.o.why) && !mates.has(h)).forEach(h => {
      // A screw or confirmat through the side with no edge pilot (Screws joint without pilot): fine if a part's edge is there.
      const probes = [add(h.E, mul(h.dir, -0.05)), ...(h.o.through ? [add(h.E, mul(h.dir, h.depth + 0.05))] : [])];
      const inPl = (pl, w) => { const q = local(pl, w); return q[0] > -0.01 && q[0] < pl.L + 0.01 && q[1] > -0.01 && q[1] < pl.W + 0.01 && q[2] > -0.01 && q[2] < pl.T + 0.01; };
      let probe = null; const hit = pls.find(pl => pl !== h.pl && probes.some(w => inPl(pl, w) && (probe = w)));
      if (hit) { const q = local(hit, probe); const off = Math.abs(q[2] - hit.T / 2); if (off > hit.T / 2 - h.r - 0.03) prob(`${h.pl.pt.name}: ${h.o.why} hole at ${fp(h.E)} is ${f3(off)}" off the middle of ${hit.pt.name}'s edge`); else if (!h.o.through) prob(`${h.pl.pt.name}: ${h.o.why} blind hole at ${fp(h.E)} has no edge hole in ${hit.pt.name}`); }
      else prob(`${h.pl.pt.name}: ${h.o.why} hole at ${fp(h.E)} has no part behind it`);
    });
    // Edge holes run along the middle of the edge and stay inside the part.
    H2.filter(h => h.edge && !h.pl.box).forEach(h => { const q = local(h.pl, h.E); if (Math.abs(q[2] - h.pl.T / 2) > 0.02) prob(`${h.pl.pt.name}: edge hole ${f3(q[2])}" in from the face, not the middle`); });
    // Holes deeper than the part, or out past its edge.
    H2.forEach(h => {
      if (!h.edge && !h.o.through && h.depth >= h.pl.T - 0.01) prob(`${h.pl.pt.name}: ${h.o.why} hole is ${mm(h.depth)} deep in ${mm(h.pl.T)} material`);
      if (!h.edge) { const q = local(h.pl, h.E), ol = outlineOf(h.pl.pt); const inside = ol ? inPoly(q[0], q[1], ol) : q[0] > 0 && q[0] < h.pl.L && q[1] > 0 && q[1] < h.pl.W;
        if (!inside) prob(`${h.pl.pt.name}: ${h.o.why} hole at ${f3(q[0])}, ${f3(q[1])} is off the part`);
        else if (!ol && Math.min(q[0], h.pl.L - q[0], q[1], h.pl.W - q[1]) < h.r) prob(`${h.pl.pt.name}: ${h.o.why} hole at ${f3(q[0])}, ${f3(q[1])} breaks out of the edge`); }
      if (h.edge && h.depth > (Math.abs(dot(h.dir, h.pl.u)) > 0.5 ? h.pl.L : h.pl.W) - 0.1) prob(`${h.pl.pt.name}: edge hole is deeper than the part is long`);
    });
    // Holes that run into each other in the same part.
    const byPart = new Map(); H2.forEach(h => { if (!byPart.has(h.pl)) byPart.set(h.pl, []); byPart.get(h.pl).push(h); });
    byPart.forEach((hs, pl) => {
      for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
        const a = hs[i], q = hs[j];
        if (!a.edge && !q.edge) {
          const la = local(pl, a.E), lq = local(pl, q.E), d = Math.hypot(la[0] - lq[0], la[1] - lq[1]);
          if (d >= a.r + q.r - 0.002) continue;
          const sameFace = Math.abs(la[2] - lq[2]) < 0.01;
          if (sameFace && d < 0.005 && Math.abs(a.r - q.r) < 0.005) { prob(`${pl.pt.name}: two ${a.o.why}/${q.o.why} holes drilled in the same spot ${f3(la[0])}, ${f3(la[1])}`); continue; }
          if (sameFace || a.depth + q.depth > pl.T - 0.01) prob(`${pl.pt.name}: ${a.o.why} and ${q.o.why} holes run into each other at ${f3(la[0])}, ${f3(la[1])} (${mm(d)} apart)`);
        } else if (a.edge !== q.edge) {
          const e = a.edge ? a : q, fh = a.edge ? q : a, le = local(pl, e.E), lf = local(pl, fh.E);
          const along = Math.abs(dot(e.dir, pl.u)) > 0.5 ? 0 : 1, distAlong = Math.abs(lf[along] - le[along]), across = Math.abs(lf[1 - along] - le[1 - along]);
          const zr = [Math.min(lf[2], lf[2] + (lf[2] < pl.T / 2 ? fh.depth : -fh.depth)), Math.max(lf[2], lf[2] + (lf[2] < pl.T / 2 ? fh.depth : -fh.depth))];
          if (distAlong < e.depth + fh.r && across < e.r + fh.r && zr[1] > le[2] - e.r && zr[0] < le[2] + e.r) prob(`${pl.pt.name}: ${fh.o.why} hole runs into the ${e.o.why} edge hole`);
        }
      }
    });
    // Holes in a groove (a shelf pin in the back dado...).
    H2.filter(h => !h.edge).forEach(h => { const q = local(h.pl, h.E); h.pl.pt.ops.filter(o => o.type === 'groove' && o.face === h.o.face).forEach(o => { const s = segDist(q[0], q[1], o.x1, o.y1, o.x2, o.y2); if (/locating rabbet$/.test(o.why || '') && String(h.o.why).split(' (')[0] === String(o.why).split(' (')[0]) return; if (s.inside && s.d < o.width / 2 + h.r - 0.01) prob(`${h.pl.pt.name}: ${h.o.why} hole at ${f3(q[0])}, ${f3(q[1])} is in the ${o.why} groove`); }); });

    // ---- 3. Hinges: each cup over a plate on the part its door hinges on ----
    const cups = H2.filter(h => h.o.why === 'hinge cup'), plates = H2.filter(h => h.o.why === 'hinge plate');
    // A pocket door's hinges go on the pocket system (pocket.js), not on the cabinet side.
    const pocketed = !!(c.pocket && c.pocket !== 'off');
    if (!ffr && !pocketed) cups.forEach(cu => {
      // 0.64.713 (other.md C): a lift-up door hinged at the top (or bottom) has its plates on the cabinet top by the maker's
      // template (build.js warns so); they are not drilled, so there is nothing to meet here.
      if (cu.pl.front && /^[TB]$/.test(cu.pl.front.hinge || '')) return;
      const z = cu.E[2], near = plates.filter(h => Math.abs(h.E[2] - z) < 30 / IN);
      if (!near.length) { prob(`${cu.pl.pt.name}: hinge cup at height ${f3(z)} has no mounting plate holes beside it`); return; }
      const xs = [...new Set(near.map(h => h.pl))];
      // The plate on the side nearest the cup.
      const pl = xs.sort((a, q) => Math.abs(near.find(h => h.pl === a).E[0] - cu.E[0]) - Math.abs(near.find(h => h.pl === q).E[0] - cu.E[0]))[0];
      const ph = near.filter(h => h.pl === pl), zc = ph.reduce((s, h) => s + h.E[2], 0) / ph.length;
      if (Math.abs(zc - z) > 0.3 / IN) prob(`${cu.pl.pt.name}: hinge cup at ${f3(z)} but its plate is centred at ${f3(zc)} (${mm(zc - z)} off)`);
      const want = hg && hg.plateHoles && hg.plateHoles.length ? hg.plateHoles[0].y / IN + iT : null, py = ph[0].E[1];
      if (want !== null && Math.abs(py - want) > 0.3 / IN && !corner) prob(`${pl.pt.name}: plate holes ${mm(py)} from the front, the hinge wants ${mm(want)}`);
      // Overlay: how far the door edge sits over the face it hinges on.
      const f = cu.pl.front, hinR = f && f.hinge === 'R', edgeX = hinR ? f.x1 : f.x0, faceX = ph[0].E[0];
      const ovl = hinR ? edgeX - (faceX - t) : (faceX + t) - edgeX;
      out.overlays = out.overlays || []; out.overlays.push(Math.round(ovl * IN * 10) / 10);
      if (Math.abs((cu.E[0] - edgeX) * (hinR ? -1 : 1) - (hg.cupEdgeMM + hg.cupDiaMM / 2) / IN) > 0.3 / IN) prob(`${cu.pl.pt.name}: cup is ${mm(Math.abs(cu.E[0] - edgeX))} from the hinge edge`);
    });
    // Every plate hole has a cup in front of it.
    // A corner is placed as a square box with its angled fronts left out, so its plates have no cup to meet here.
    if (!ffr && !corner) plates.forEach(h => { if (!cups.some(cu => Math.abs(cu.E[2] - h.E[2]) < 30 / IN) && !buyHinge.some(z => Math.abs(z - h.E[2]) < 30 / IN)) prob(`${h.pl.pt.name}: hinge plate hole at height ${f3(h.E[2])} with no door hinge there`); });

    // ---- 4. Runners: each drawer box has its runner holes on both sides, at the same spots ----
    boxes.forEach(({ f, bx }) => {
      const runner = H2.filter(h => /runner$/.test(h.o.why || '') && h.E[2] > bx.z - 0.6 && h.E[2] < bx.z + 2.5);
      const left = runner.filter(h => Math.abs(h.E[0] - bx.x0) < 1.2 && h.E[0] < bx.x0 + 0.01 && h.dir[0] < -0.5), right = runner.filter(h => Math.abs(h.E[0] - bx.x1) < 1.2 && h.E[0] > bx.x1 - 0.01 && h.dir[0] > 0.5);
      out.runnerGaps = out.runnerGaps || []; if (left[0] && right[0]) out.runnerGaps.push(Math.round((bx.x0 - left[0].E[0]) * IN * 100) / 100, Math.round((right[0].E[0] - bx.x1) * IN * 100) / 100);
      const need = (sl.cabHoles || []).filter(hh => slideHoleY(sl, nominalFor(sl, inD), hh) !== null).length;
      if (left.length < need || right.length < need) { prob(`Drawer at ${f3(f.z0)}-${f3(f.z1)}: runner holes left ${left.length}, right ${right.length}, need ${need} each`); return; }
      const key = h => f3(h.E[1]) + '/' + f3(h.E[2]);
      const ls = left.map(key).sort().join(' '), rs = right.map(key).sort().join(' ');
      if (ls !== rs) prob(`Drawer at ${f3(f.z0)}: runner holes don't match left (${ls}) to right (${rs})`);
      const zs = (sl.cabHoles || []).map(hh => bx.z + hh.z / IN);
      left.forEach(h => { if (!zs.some(z => Math.abs(z - h.E[2]) < 0.2 / IN)) prob(`Drawer at ${f3(f.z0)}: runner hole at ${f3(h.E[2])}, box bottom ${f3(bx.z)} wants ${zs.map(f3).join('/')}`); if (h.E[1] > backY - h.r) prob(`Drawer at ${f3(f.z0)}: runner hole ${f3(h.E[1])} from the front is behind the back`); });
      // The box clears the opening and the slide fits the depth.
      // 0.64.713: the opening behind the front as buildParts sizes the box (a linked drawer's box runs behind its riders, boxZ0..boxZ1).
      const [z0, z1] = drawerSpan(c, p, f, Math.max(isFinite(f.boxZ0) ? f.boxZ0 : f.z0, zIn0), Math.min(isFinite(f.boxZ1) ? f.boxZ1 : f.z1, zIn1), t, rails);
      if (bx.z + bx.h > z1 - sl.topClearMM / IN + 0.01) prob(`Drawer box at ${f3(f.z0)} is ${f3(bx.z + bx.h - z1)}" too tall for its opening`);
      if (bx.d * 1 + (sl.rearClearMM || 0) / IN > inD + 0.01 && !(sl.minDepthMM && sl.minDepthMM[bx.d] && sl.minDepthMM[bx.d] / IN <= inD + 0.01)) prob(`Drawer slide ${bx.d}" doesn't fit ${f3(inD)}" inside depth`);
    });
    // The two drawer sides are the same cut part: the left one and the right one (turned round) must have their face holes in the same spots.
    boxes.forEach(({ f, pl: bpl }) => { const [a, q] = bpl; if (!a || !q) return;
      const k2 = pl => H2.filter(h => h.pl === pl && !h.edge).map(h => f3(h.E[1]) + '/' + f3(h.E[2]) + '/' + h.o.face).sort().join(' ');
      if (k2(a) !== k2(q) && !opts.cncFile) prob(`Drawer at ${f3(f.z0)}: the two drawer sides are cut the same, but the holes on the left one (${k2(a)}) land in different spots on the right one (${k2(q)})`); });
    // Runner holes with no drawer box in front of them.
    H2.filter(h => /runner$/.test(h.o.why || '') && !/spacer/i.test(h.pl.pt.name)).forEach(h => { if (!boxes.some(({ bx }) => h.E[2] > bx.z - 0.6 && h.E[2] < bx.z + 2.5)) prob(`${h.pl.pt.name}: runner hole at height ${f3(h.E[2])} with no drawer there`); });

    // ---- 5. Shelf pins: same spots left and right, under the shelf ----
    const pins = H2.filter(h => h.o.why === 'shelf pin');
    if (pins.length) {
      const sideL = pins.filter(h => h.pl.pt.name.startsWith('Left side')), sideR = pins.filter(h => h.pl.pt.name.startsWith('Right side'));
      const key = h => f3(h.E[1]) + '/' + f3(h.E[2]);
      if (sideL.length && sideR.length && !bp && !corner) { const a = new Set(sideL.map(key)), q = new Set(sideR.map(key)); const miss = [...a].filter(k => !q.has(k)).concat([...q].filter(k => !a.has(k))); if (miss.length) prob(`Shelf pins: ${miss.length} pin spots on one side with no pin on the other (${miss.slice(0, 4).join(', ')})`); }
      const sh = parts.find(q => /^Adjustable shelf/.test(q.name));
      if (sh) {
        const y0 = inD - sh.W, y1 = inD;
        pins.forEach(h => { if (h.E[1] < y0 + 0.25 || h.E[1] > y1 - 0.25) prob(`Shelf pin at ${f3(h.E[1])} from the front is not under the shelf (${f3(y0)}-${f3(y1)})`); });
        // 0.64.729 (Ayden 2026-12-28, Argyle broom closet #218): an opening split inside (intsplit.js) has its adjustable
        // shelves between a partition and a side, so each is measured against its own part's width, not the whole inside
        // (a 17 11/16 shelf beside a divider read as 13 13/16" short of the 31 1/2 box).
        const inn = lay.inner, spans = inn ? [...inn.zones.filter(zn => zn.k > 0), ...inn.shelves.filter(q => q.adj)].map(q => r3(q.x1 - q.x0)) : [];
        const fits = (L, w) => !(L > w - 0.03 || L < w - 0.2);
        const own = inn ? parts.filter(q => /^Adjustable shelf \(/.test(q.name) && !fits(q.L, iW)) : [];
        if (!bp && lay.divX === null && !own.includes(sh) && !fits(sh.L, iW)) prob(`Adjustable shelf ${f3(sh.L)} for ${f3(iW)} inside (${f3(iW - sh.L)}" play)`);
        if (!bp && lay.divX === null) own.forEach(q => { if (!spans.some(w => fits(q.L, w))) prob(`${q.name} ${f3(q.L)} fits no part of the split opening (${spans.map(f3).join(', ')} inside)`); });
        // Pins in reach of each shelf level: 4 at the same height.
        const lv = {}; pins.forEach(h => { const k = f3(h.E[2]); lv[k] = (lv[k] || 0) + 1; });
        const full = Object.values(lv).filter(n => n >= 4).length; if (full < sh.qty && !bp && lay.divX === null && !corner) prob(`Only ${full} shelf heights have 4 pins, for ${sh.qty} shelves`);
      }
    }

    // ---- 6. Nothing overlaps ----
    const solids = pls.filter(pl => !pl.oFix || true);
    const step = 1 / 32, e = 0.003, hits = [], solidBox = solids.map(aabb), solidIn = solids.map(pl => solidTest(pl, e)); // 0.64.569: once per part, not once per pair or point
    for (let i = 0; i < solids.length; i++) for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i], q = solids[j], A = solidBox[i], B = solidBox[j];
      if (a.box && a.box === q.box && a.box.dove && [a, q].some(z => /^Drawer side( \((L|R)\))?$/.test(z.pt.name)) && [a, q].some(z => /^Drawer box (front|back)$/.test(z.pt.name))) continue;
      const r = [0, 1, 2].map(k => [Math.max(A[k][0], B[k][0]), Math.min(A[k][1], B[k][1])]);
      if (r.some(([lo, hi]) => hi - lo <= e * 2)) continue;
      // A bottom or top cut from a thicker finish sheet takes that much out of the inside height (Ayden: 32nds don't matter).
      const tb = [a, q].find(z => ['topbot', 'stretcher', 'rearStretcher'].includes(z.pt.kind) && Math.abs(z.pt.T - t) > 0.004);
      if (tb && r[2][1] - r[2][0] <= Math.abs(tb.pt.T - t) + e * 2) { info(`${tb.pt.name} is ${f3(tb.pt.T - t)}" thicker than the layout; ${a === tb ? q.pt.name : a.pt.name} sits that much tighter`); continue; }
      const n = r.map(([lo, hi]) => Math.max(1, Math.ceil((hi - lo) / step)));
      if (n[0] * n[1] * n[2] > 4e6) { info(`overlap box ${a.pt.name}/${q.pt.name} too big to sample`); continue; }
      let cnt = 0, first = null;
      // Same points and the same sums as local(a, w) / solidAt, without a list made per point (0.64.569).
      const inA = solidIn[i], inQ = solidIn[j], ao = a.o, au = a.u, av = a.v, an = a.n, qo = q.o, qu = q.u, qv = q.v, qn = q.n;
      for (let ix = 0; ix < n[0]; ix++) { const wx = r[0][0] + (ix + 0.5) * (r[0][1] - r[0][0]) / n[0], ax = wx - ao[0], qx = wx - qo[0];
        for (let iy = 0; iy < n[1]; iy++) { const wy = r[1][0] + (iy + 0.5) * (r[1][1] - r[1][0]) / n[1], ay = wy - ao[1], qy = wy - qo[1];
          for (let iz = 0; iz < n[2]; iz++) {
            const wz = r[2][0] + (iz + 0.5) * (r[2][1] - r[2][0]) / n[2], az = wz - ao[2], qz = wz - qo[2];
            if (inA(ax * au[0] + ay * au[1] + az * au[2], ax * av[0] + ay * av[1] + az * av[2], ax * an[0] + ay * an[1] + az * an[2]) &&
              inQ(qx * qu[0] + qy * qu[1] + qz * qu[2], qx * qv[0] + qy * qv[1] + qz * qv[2], qx * qn[0] + qy * qn[1] + qz * qn[2])) { cnt++; if (!first) first = [wx, wy, wz]; }
          }
        }
      }
      if (cnt) { const vol = cnt * (r[0][1] - r[0][0]) / n[0] * (r[1][1] - r[1][0]) / n[1] * (r[2][1] - r[2][0]) / n[2]; hits.push(`${a.pt.name} and ${q.pt.name} overlap ${f3(vol)} cu in near ${fp(first)}`); }
    }
    hits.forEach(prob);
    // ---- 6b. Face holes over a recess, an opening or a rabbet cut in the same part (asmHolesOverCuts, below) ----
    [...new Set(pls.map(pl => pl.pt))].forEach(q => asmHolesOverCuts(q).forEach(prob));

    // ---- 7. CNC mirror: the file is flipped exactly when the part's drawing is seen from the face that isn't up ----
    if (opts.cnc !== false && !opts.cncFile) {
      pls.forEach(pl => {
        const q = pl.pt; if (pl.box && pl === pl.box.pl[1] && !pl.handed) return; // second drawer side: same cut part as the first
        const cuttable = q.ops.filter(o => o.type === 'bore' || o.type === 'groove' || o.type === 'path');
        const cnt = {}; cuttable.forEach(o => { if (o.face && !o.leg) cnt[o.face] = (cnt[o.face] || 0) + 1; });
        const legFace = (cuttable.find(o => o.leg && o.face) || {}).face;
        const inOut = cuttable.some(o => o.face === 'inside' || o.face === 'outside');
        const top = inOut ? 'inside' : Object.keys(cnt).filter(f => f !== legFace).sort((x, y) => cnt[y] - cnt[x])[0] || (legFace && CNC_OPPOSITE[legFace]);
        if (!top) return;
        const s = faceSide(pl, top); if (s === null) { info(`${q.name}: CNC up face "${top}" unknown to this check`); return; }
        // A part whose CNC cuts look the same turned end for end needs no particular mirror.
        const sym = (() => { const ol = outlineOf(q), oKey = pts => pts.map(([x, y]) => f3(x) + ',' + f3(y)).sort().join(' ');
          if (ol && oKey(ol) !== oKey(ol.map(([x, y]) => [q.L - x, y]))) return false; const cnc = q.ops.filter(o => (o.type === 'bore' || o.type === 'groove') && o.face), key = o => o.type === 'bore' ? `b${o.face}:${f3(o.x)},${f3(o.y)},${f3(o.dia)}` : `g${o.face}:${[[f3(o.x1), f3(o.y1)], [f3(o.x2), f3(o.y2)]].map(String).sort().join(';')},${f3(o.width)}`;
          // Cut mirror image (y -> W - y) it is the same part turned round when its cuts are symmetric end for end, or edge for edge.
          const rx = o => o.type === 'bore' ? { ...o, x: q.L - o.x } : { ...o, x1: q.L - o.x1, x2: q.L - o.x2 }, ry = o => o.type === 'bore' ? { ...o, y: q.W - o.y } : { ...o, y1: q.W - o.y1, y2: q.W - o.y2 };
          const OPP = { left: 'right', right: 'left', inside: 'outside', outside: 'inside', front: 'back', back: 'front', top: 'bottom', bottom: 'top', show: 'hidden', hidden: 'show' }, sw = o => ({ ...o, face: OPP[o.face] || o.face });
          const A = new Set(cnc.map(key)), ok = f => cnc.every(o => A.has(key(f(o))));
          return ol ? ok(rx) : ok(rx) || ok(ry) || ok(sw) || ok(o => sw(rx(ry(o)))); })();
        if (sym) return;
        const upN = s ? pl.n : mul(pl.n, -1), e2 = cross(upN, pl.u), want = dot(e2, pl.v) > 0;
        if (want !== cncFlip(q, top)) prob(`${q.name}: CNC file would cut it mirror image (${top} face up, flip ${cncFlip(q, top)}, should be ${want})`);
      });
    }
    // ---- 8. The CNC file itself: every hole it drills on this part lands where the drawing puts it, in the cabinet ----
    if (opts.cncFile) {
      const lab = LBL[c.id], mine = opts.cncFile.parts.filter(q => q.cabinet === lab);
      const key = w => w.map(v => f3(Math.round(v * 64) / 64)).join(',');
      pls.forEach(pl0 => {
        let pl = pl0; const q = pl.pt; if (!q.ops.some(o => o.type === 'bore' && o.face)) return;
        const isR = pl.box && pl === pl.box.pl[1] && !pl.handed;
        let cp = mine.filter(z => z.name === q.name + (isR ? ' (right)' : ' (left)'));
        // A right drawer side cut as its own (mirror) part is drawn like the left one, seen from its inside.
        if (cp.length && isR) { const pm = pl.mirror; pl = { ...pm, box: pl.box }; H2.filter(h => h.pl.pt === q && h.pl.box === pl.box && h.pl !== pl.box.pl[0]).forEach(h => { const s0 = faceSide(pm, h.o.face); h.plM = pl; h.EM = at(pm, h.o.x, h.o.y, s0 ? pm.T : 0); }); }
        if (!cp.length) cp = mine.filter(z => z.name === q.name);
        if (!cp.length) { if (!/applied|filler/.test(q.kind)) info(`${q.name}: not in the CNC file`); return; }
        const cuttable = q.ops.filter(o => o.type === 'bore' || o.type === 'groove' || o.type === 'path'), cnt = {};
        cuttable.forEach(o => { if (o.face && !o.leg) cnt[o.face] = (cnt[o.face] || 0) + 1; });
        const legFace = (cuttable.find(o => o.leg && o.face) || {}).face, inOut = cuttable.some(o => o.face === 'inside' || o.face === 'outside');
        const top = inOut ? 'inside' : Object.keys(cnt).filter(f => f !== legFace).sort((x, y) => cnt[y] - cnt[x])[0] || (legFace && CNC_OPPOSITE[legFace]);
        const s = faceSide(pl, top); if (s === null) return;
        const upN = s ? pl.n : mul(pl.n, -1), e2 = cross(upN, pl.u), yAt0 = dot(e2, pl.v) > 0 ? 0 : pl.W;
        const A = at(pl, 0, yAt0, s ? pl.T : 0), Ab = at(pl, 0, yAt0, s ? 0 : pl.T);
        const want = new Set(H2.filter(h => (h.plM ? h.plM === pl : h.pl === pl) && !h.edge && h.o.face && (faceSide(pl, h.o.face) !== null)).map(h => key(h.EM || h.E)));
        // Each copy of the part in the file (one, or a left and a right) is checked against this placement; one must match.
        const res = cp.map(z => { const got = new Set(); z.ops.filter(o => o.type === 'drill').forEach(o => o.points.forEach(([Xc, Yc]) => got.add(key(add(add(o.face === 'back' ? Ab : A, mul(pl.u, Xc / IN)), mul(e2, Yc / IN)))))); return { z, got }; });
        const ok = res.find(({ got }) => got.size === want.size && [...want].every(k2 => got.has(k2)));
        if (!ok) { const r0 = res[0], miss = [...want].filter(k2 => !r0.got.has(k2)); prob(`${q.name}: the CNC file's holes don't land where the drawing puts them (${miss.length} of ${want.size} off${miss[0] ? ', e.g. ' + miss[0] : ''})`); }
      });
    }
    return out;
  };
})();

// Buildable audit 2026-12-27 (a #5BS picture frame door's hinge cups sat over its 1/4" recess and broke
// through the face; a routed glass door's cup sat half in the glass hole). A face hole on one part checked against the
// part's own pockets, openings (cutouts and through paths) and rabbets: where it reaches one, the wood left there is the
// thickness less that cut's depth on the other face (none in an opening), and a hole deeper than that breaks through.
// A hole drilled from the face a cut is on, inside an opening, drills air. Returns the problems as text.
function asmHolesOverCuts(q) {
  const ops = q.ops || [], T = q.T, out = [], f3 = v => (Math.round(v * 1000) / 1000).toString();
  const holes = ops.filter(o => o.type === 'bore' && o.face && !o.through && isFinite(o.x) && isFinite(o.y) && o.dia > 0);
  if (!holes.length) return out;
  const segD = (x, y, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a.x - dx * k, y - a.y - dy * k); };
  const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
  const rectD = (x, y, x0, y0, x1, y1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
  // Each cut: whether a circle (x, y, r) reaches it, its depth (Infinity through) and face.
  const cuts = [];
  ops.forEach(o => {
    if (o.type === 'pocket' && isFinite(o.w)) cuts.push({ o, depth: o.through ? Infinity : +o.depth || 0, reach: (x, y, r) => rectD(x, y, o.x, o.y, o.x + o.w, o.y + o.h) < r });
    else if (o.type === 'cutout' && isFinite(o.w)) cuts.push({ o, depth: Infinity, reach: (x, y, r) => rectD(x, y, o.x, o.y, o.x + o.w, o.y + o.h) < r });
    else if (o.type === 'rabbet' && isFinite(o.w)) { const g = +o.width || 0; cuts.push({ o, depth: +o.depth || 0, reach: (x, y, r) => rectD(x, y, o.x - g, o.y - g, o.x + o.w + g, o.y + o.h + g) < r }); }
    else if (o.type === 'path' && Array.isArray(o.pts) && o.pts.length > 1 && !o.cleanout) {
      const P = o.pts, closed = o.closed !== false, dia = +o.dia > 0 ? +o.dia : 0.25, band = o.side === 'center' || !o.side ? dia / 2 : dia;
      const near = (x, y, r) => P.some((a, i) => (i < P.length - 1 || closed) && segD(x, y, a, P[(i + 1) % P.length]) < r + band);
      cuts.push({ o, depth: o.through ? Infinity : +o.depth || 0, reach: (x, y, r) => near(x, y, r) || ((o.through || o.pocket) && closed && P.length > 2 && inPoly(x, y, P)) });
    }
  });
  const seen = new Set();
  holes.forEach(h => cuts.forEach(({ o, depth, reach }) => {
    if (!(depth > 0) || !reach(h.x, h.y, h.dia / 2)) return;
    const same = o.face === h.face, left = depth === Infinity ? 0 : Math.max(0, T - depth);
    let m = null;
    if (depth === Infinity) m = same ? 'is drilled where the part is cut away' : 'breaks out into the opening';
    else if (!same && h.depth > left - 1 / 32) m = `is ${f3(h.depth)}" deep where only ${f3(left)}" of wood is left, so it breaks through the face`;
    if (!m) return;
    const k = `${h.why || 'hole'}|${o.why || o.type}`; if (seen.has(k)) return; seen.add(k);
    out.push(`${q.name}: ${h.why || 'hole'} at (${f3(h.x)}, ${f3(h.y)}) over the ${o.why || o.type} ${m}`);
  }));
  return out;
}
