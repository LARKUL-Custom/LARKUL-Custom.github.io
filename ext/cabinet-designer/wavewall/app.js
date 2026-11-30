/* Wave Wall screen: shape, size and slats on the left, the views in the middle, files on the right. */
(function () {
  'use strict';
  const WW = window.WaveWall, CV = window.Carve, fmt = WW.fmt, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const inHub = () => typeof window.Hub !== 'undefined' && window.parent !== window;
  const ICONS = {
    wave: '<path d="M2 12c2-4 4-4 6 0s4 4 6 0 4-4 6 0"/><path d="M2 18c2-4 4-4 6 0s4 4 6 0 4-4 6 0" opacity=".5"/>',
    ruler: '<rect x="2" y="8" width="20" height="8" rx="1"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/>',
    slats: '<path d="M5 3v18M9 3v18M13 3v18M17 3v18"/><path d="M3 21h18"/>',
    shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
    cube: '<path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
    front: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M8 3c-2 6 2 12 0 18M14 3c-2 6 2 12 0 18"/>',
    sheet: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M8 4v16M3 12h5"/>',
    send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
    print: '<path d="M6 9V2h12v7"/><rect x="2" y="9" width="20" height="9" rx="2"/><path d="M6 14h12v8H6z"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>', panel: '<rect x="3" y="3" width="8" height="18"/><rect x="13" y="3" width="8" height="18"/>',
    rail: '<path d="M2 8h20M2 16h20"/><path d="M6 5v6M12 5v6M18 5v6M6 13v6M12 13v6M18 13v6"/>', curve: '<path d="M3 20C3 10 14 4 21 4"/><circle cx="3" cy="20" r="1.5"/>',
  };
  const icon = n => `<svg class="ic" viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;
  const paintIcons = (root = document) => root.querySelectorAll('i[data-i]').forEach(i => { i.outerHTML = icon(i.dataset.i); });
  const FIN = { oak: [200, 149, 90], walnut: [107, 68, 40], white: [238, 234, 226], black: [52, 52, 56] };

  /* ---------- State ---------- */
  let st = { designs: [], cur: null, view: '3d', finish: 'oak' };
  let B = null, N = null, slatSel = 0, cam = { yaw: 0.8, pitch: 0.1, zoom: 1 }, bumpSel = -1;
  const uid = () => Math.random().toString(36).slice(2, 9);
  // Cabinet Designer's Carve tab opens Wave Wall with ?only=slats or ?only=carved: just that kind, no Slats/Carved switch.
  const ONLY = (() => { try { const v = new URLSearchParams(location.search).get('only'); return v === 'slats' || v === 'carved' ? v : ''; } catch (e) { return ''; } })();
  const kindOf = d => (d && d.kind === 'carved' ? 'carved' : 'slats');
  const mine = () => (ONLY ? st.designs.filter(d => kindOf(d) === ONLY) : st.designs);
  const cur = () => { const m = mine(); return m.find(d => d.id === st.cur) || m[0] || st.designs[0]; };
  const fresh = () => (ONLY === 'carved' ? { ...WW.normalize({ name: 'New carved wall', kind: 'carved', W: 96, H: 96, carve: { ...CV.DEFAULT, seed: (Math.random() * 1e6) | 0 } }), id: uid() } : { ...WW.normalize({ name: 'New wave wall', seed: (Math.random() * 1e6) | 0 }), id: uid() });
  const store = {
    async load() {
      // Part of Cabinet Designer since 0.64.44 (Ayden 2026-11-30: "stop making wave wall its own extension"): saved in
      // Cabinet Designer's storage as 'waveWall'. Designs saved by the old Wave Wall extension are copied there by
      // Cabinet Designer (vcRetireWaveWall in js/vcarve.js).
      try {
        if (window.Hub && Hub.storage) {
          const v = await Hub.storage.get('waveWall'); if (v) return v;
        }
      } catch (e) { /* not in the hub */ }
      try { return JSON.parse(localStorage.getItem('wave-wall-state') || 'null'); } catch (e) { return null; }
    },
    save() {
      clearTimeout(store.t);
      store.t = setTimeout(() => {
        st.savedAt = Date.now();
        try { if (window.Hub && Hub.storage) Hub.storage.set('waveWall', st).catch(() => {}); } catch (e) { /* ignore */ }
        try { localStorage.setItem('wave-wall-state', JSON.stringify(st)); } catch (e) { /* ignore */ }
      }, 350);
    },
  };
  function starter() {
    return [
      { ...WW.normalize({ name: 'Ripple wall', style: 'ripple', seed: 7 }), id: uid() },
      { ...WW.normalize({ name: 'Columns hallway', style: 'columns', W: 144, H: 96, gap: 0.75, dMin: 2.5, dMax: 7, seed: 3 }), id: uid() },
      { ...WW.normalize({ name: 'Framed living room', style: 'dunes', W: 108, H: 96, frame: true, waves: 1.1, seed: 11 }), id: uid() },
      { ...WW.normalize({ name: 'Carved swirl', kind: 'carved', W: 120, H: 96, carve: { design: 'swirl', spacing: 2.5 } }), id: uid() },
    ];
  }

  /* ---------- Build ---------- */
  let buildT = 0, lastSig = null;
  // Start the 3D view looking into the corners: the camera faces the average way the walls face.
  function homeYaw() {
    if (!B || B.walls.length < 2) return 0.8;
    const n = wallFrames().reduce((a, f) => [a[0] + f.N[0], a[1] + f.N[1]], [0, 0]);
    return Math.max(-1.1, Math.min(1.1, Math.atan2(-n[0], n[1])));
  }
  function rebuild(now) {
    cancelAnimationFrame(buildT);
    // While brushing or moving the middle, only redraw the wall; the tiles and design pictures catch up when you let go.
    if (brushing && isCarved()) { CP = null; buildT = requestAnimationFrame(() => { draw(); store.save(); }); return; }
    const go = () => { if (!isCarved() || !B) B = WW.build(cur()); N = null; CP = null; const sig = B.walls.map(w => w.corner).join(); if (sig !== lastSig) { lastSig = sig; cam.yaw = homeYaw(); } slatSel = Math.min(slatSel, B.slats.length - 1); refreshFacts(); draw(); store.save(); renderDesigns(); };
    if (now) go(); else buildT = requestAnimationFrame(go);
  }
  const nest = () => (N || (N = WW.nest(B)));
  let lastChange = 0, brushing = false;
  function change(fn) { fn(cur()); Object.assign(cur(), WW.normalize(cur())); lastChange = performance.now(); rebuild(); }
  const isCarved = (d = cur()) => d && d.kind === 'carved';
  const cset = (d = cur()) => CV.normalizeCarve(d.carve);
  let CP = null;   // the carved plan for the current design
  // The carving's settings plus, when a picture is on, its depth over the wall (0 deepest .. 1 the face). The slat
  // walls' picture code makes the depth (Rounded, Light only, AI depth, depth files), so both work the same way.
  const fieldCache = { key: '', f: null };
  const picSig = d => (d.pic && d.pic.b64 ? `${d.pic.w}x${d.pic.h}|${d.pic.b64.length}|${d.pic.b64.slice(0, 48)}|${d.picDepth}|${d.picDetail}` : '');
  function picField(d) {
    if (!d.pic || cset(d).pic === 'none') return null;
    const key = picSig(d) + '|' + d.W + 'x' + d.H;
    if (fieldCache.key !== key) { const f = WW.makeField({ ...d, style: 'picture', frame: false, bumps: [], invert: false }); fieldCache.key = key; fieldCache.f = (x, y) => Math.max(0, Math.min(1, (f(x, y) - 0.1) / 0.8)); }
    return fieldCache.f;
  }
  const ccarve = (d = cur()) => ({ ...cset(d), _field: picField(d) });
  const cplan = () => (CP || (CP = CV.plan(cur().W, cur().H, ccarve())));

  /* ---------- Left column ---------- */
  function renderStyles() {
    const d = cur();
    $('#styles').innerHTML = WW.STYLES.map(s => `<button class="sty${d.style === s.id ? ' on' : ''}" data-s="${s.id}" title="${s.note}"><canvas width="56" height="56"></canvas>${s.name}</button>`).join('');
    $$('#styles .sty').forEach(b => thumb(b.querySelector('canvas'), { ...d, style: b.dataset.s, bumps: b.dataset.s === d.style ? d.bumps : [] }));
  }
  // A small front picture of a design: stripes for slats, shaded by the wave.
  function thumb(cv, d) {
    d = WW.normalize(d);
    if (isCarved(d)) return carveThumb(cv, d.W, d.H, ccarve(d));
    const f = WW.makeField(d), ctx = cv.getContext('2d'), w = cv.width, h = cv.height, c = FIN[st.finish] || FIN.oak;
    ctx.clearRect(0, 0, w, h); ctx.fillStyle = '#d9dde4'; ctx.fillRect(0, 0, w, h);
    const Wa = Math.max(4, d.W - (d.frame ? 2 * d.t : 0)), cols = Math.min(24, Math.round(w / 2.4)), cw = w / cols;
    for (let i = 0; i < cols; i++) for (let j = 0; j < h; j++) {
      const x = (i + 0.5) / cols * Wa, y = (1 - j / h) * d.H, e = d.H / h;
      const z = f(x, y), z2 = f(x, Math.min(d.H, y + e)), sl = (z2 - z) * (d.dMax - d.dMin) / e;
      const g = sl * 2.5, b = Math.max(0.2, Math.min(1.2, 0.2 + 0.9 * Math.max(0, (0.53 - 0.85 * g) / Math.sqrt(1 + g * g)) * (0.7 + 0.3 * z)));
      ctx.fillStyle = `rgb(${c.map(v => Math.min(255, v * b) | 0)})`; ctx.fillRect(i * cw, j, cw * 0.72, 1);
    }
  }
  // A small lit picture of a carving: a square from the middle of the wall, the grooves drawn wider so they show.
  function carveThumb(cv, W, H, c) {
    const w = cv.width, h = cv.height, a = Math.min(W, H), k = Math.max(1, 6 * a / 48 / CV.normalizeCarve(c).spacing);
    const C = CV.makeCarve(W, H, { ...c, spacing: CV.normalizeCarve(c).spacing * k, res: 0.5 });
    const px = CV.shade(C, w, h, { x0: (W - a) / 2, y0: (H - a) / 2, aw: a, ah: a, light: 150, elev: 30 });
    cv.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
  }
  function renderCarve() {
    const d = cur(), c = cset(d);
    $('#c-designs').innerHTML = CV.DESIGNS.map(q => `<button class="sty${c.design === q.id ? ' on' : ''}" data-s="${q.id}" title="${q.note}"><canvas width="64" height="64"></canvas>${q.name}</button>`).join('');
    $$('#c-designs .sty').forEach(b => carveThumb(b.querySelector('canvas'), 48, 48, { ...c, design: b.dataset.s, cx: 0.5, cy: 0.55 }));
    const sl = (id, v, txt) => { $('#' + id).value = v; $('#' + id + '-v').textContent = txt; };
    sl('c-warp', c.warp, c.warp.toFixed(1)); sl('c-brush', brushR, fmt(brushR)); sl('c-press', brushP(), brushP() + '%'); $('#c-bdepth').max = Math.max(0.25, c.T - 0.5); sl('c-bdepth', c.bdepth, fmt(c.bdepth));
    $$('#c-tool button').forEach(b => b.classList.toggle('on', b.dataset.v === tool));
    const R = rates(); $$('input[data-p]').forEach(i => { if (document.activeElement !== i) i.value = i.dataset.p === 'woodRate' ? R.wood[c.wood] : R[i.dataset.p]; });
    $('#c-price-note').textContent = `Wood is ${(CV.WOODS.find(q => q.id === c.wood) || CV.WOODS[0]).name.toLowerCase()}, bought rough 1/2" thicker than the panel. Labor: 2 1/2 h a panel (glue-up, flatten, profile), 6 min a sq ft (sand, finish), 1/2 h a panel to hang.`;
    sl('c-spacing', c.spacing, fmt(c.spacing)); sl('c-relief', c.relief, fmt(c.relief)); sl('c-flow', c.flow, c.flow.toFixed(1)); sl('c-angle', c.angle, Math.round(c.angle) + '°');
    $$('#c-profile button').forEach(b => b.classList.toggle('on', b.dataset.v === c.profile));
    $('#c-wood').innerHTML = CV.WOODS.map(q => `<button data-v="${q.id}" title="${q.name}" style="--sw:rgb(${q.rgb})"${q.id === c.wood ? ' class="on"' : ''}></button>`).join('');
    $$('input.len[data-c]').forEach(i => { if (document.activeElement !== i) i.value = fmt(c[i.dataset.c]).replace(/"$/, '') + '"'; i.classList.remove('bad'); });
    if (document.activeElement !== $('#c-feed')) $('#c-feed').value = c.feed;
    $$('#c-pic button').forEach(b => b.classList.toggle('on', b.dataset.v === c.pic));
    $$('#c-picinv button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === c.picInvert));
    $('#c-picRelief').value = c.picRelief; $('#c-picRelief-v').textContent = fmt(c.picRelief);
    $$('.c-pic-on').forEach(e => { e.hidden = c.pic === 'none' || (c.pic === 'grooves' && e.classList.contains('c-pic-rel')); });
  }
  function renderInputs() {
    const d = cur();
    document.body.classList.toggle('carved', isCarved(d));
    $$('#kind button').forEach(b => b.classList.toggle('on', b.dataset.v === d.kind));
    const okView = isCarved(d) ? ['look', 'sculpt', 'room', 'panels'] : ['3d', 'room', 'front', 'slat', 'sheets'];
    if (!okView.includes(st.view)) st.view = okView[0];
    const pc = $('#pic-ctl');
    if (isCarved(d)) { if (pc.parentNode !== $('#c-pic-host')) $('#c-pic-host').appendChild(pc); pc.hidden = false; renderCarve(); }
    else if (pc.parentNode !== $('#pat-ctl').parentNode) $('#pat-ctl').after(pc);
    $('#name').value = d.name;
    $$('input.len[data-k]').forEach(i => { if (document.activeElement !== i) i.value = fmt(d[i.dataset.k]).replace(/"$/, '') + '"'; i.classList.remove('bad'); });
    $$('input.len[data-m]').forEach(i => { if (document.activeElement !== i) i.value = fmt(d.mat[i.dataset.m]).replace(/"$/, '') + '"'; });
    $('#mat-name').value = d.mat.name;
    const rl = d.rail || WW.DEFAULT.rail;
    $$('input.len[data-r]').forEach(i => { if (document.activeElement !== i) i.value = fmt(rl[i.dataset.r]).replace(/"$/, '') + '"'; i.classList.remove('bad'); });
    $('#rail-name').value = rl.name;
    const bm = d.backMat || WW.DEFAULT.backMat, sb = d.back === 'sheet';
    $$('input.len[data-b]').forEach(i => { if (document.activeElement !== i) i.value = fmt(bm[i.dataset.b]).replace(/"$/, '') + '"'; i.classList.remove('bad'); });
    $('#back-name').value = bm.name;
    $$('#back button').forEach(b => b.classList.toggle('on', b.dataset.v === (sb ? 'sheet' : 'rails')));
    $$('.rails-only').forEach(e => { e.hidden = sb; }); $$('.sheet-only').forEach(e => { e.hidden = !sb; });
    $('#waves').value = d.waves; $('#waves-v').textContent = (+d.waves).toFixed(1);
    const pic = d.style === 'picture'; $('#pat-ctl').hidden = pic; $('#pic-ctl').hidden = !pic && !isCarved(d);
    $$('#dir button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!d.invert));
    $('#pic-btn').textContent = d.pic ? 'Change picture' : 'Choose a picture';
    $$('#pic-depth button').forEach(b => b.classList.toggle('on', b.dataset.v === d.picDepth));
    $('#pic-detail-row').hidden = d.picDepth === 'light'; $('#pic-detail').value = d.picDetail; $('#pic-detail-v').textContent = Math.round(d.picDetail * 100) + '%';
    drawPicPreview(d);
    $$('#frame button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === !!d.frame));
    $$('#joint button').forEach(b => b.classList.toggle('on', b.dataset.v === d.joint));
    $$('#top button').forEach(b => b.classList.toggle('on', b.dataset.v === d.top));
    $$('#high button').forEach(b => b.classList.toggle('on', b.dataset.v === d.highAt));
    $('#low-row').hidden = d.top === 'flat'; $('#high-row').hidden = d.top !== 'slope';
    $('#w-lab').textContent = d.walls.length ? 'Wall 1' : 'Wide'; $('#h-lab').textContent = d.top === 'flat' ? 'Tall' : 'High point';
    if (!$('#walls').contains(document.activeElement)) $('#walls').innerHTML = d.walls.map((w, k) => `<div class="wall-row" data-w="${k}"><label>Wall ${k + 2}</label><div class="seg small"><button data-c="inside"${w.corner === 'inside' ? ' class="on"' : ''}>Inside</button><button data-c="outside"${w.corner === 'outside' ? ' class="on"' : ''}>Outside</button></div><input value="${fmt(w.w)}"><button class="x" title="Remove this wall">×</button></div>`).join('');
    $('#add-wall').hidden = d.walls.length >= 3;
    const ops = d.openings || [];
    if (!$('#openings').contains(document.activeElement)) $('#openings').innerHTML = ops.map((o, k) => `<div class="open-row" data-o="${k}"><label>Opening ${k + 1}</label><button class="x" title="Remove this opening">×</button>
      <span><small>Wide</small><input data-f="w" value="${fmt(o.w)}"></span><span><small>Tall</small><input data-f="h" value="${fmt(o.h)}"></span><span><small>From left</small><input data-f="x" value="${fmt(o.x)}"></span><span><small>Up</small><input data-f="y" value="${fmt(o.y)}"></span></div>`).join('');
    $('#add-open').hidden = ops.length >= 8;
    $$('#views button').forEach(b => b.classList.toggle('on', b.dataset.v === st.view));
    $$('#finish button').forEach(b => b.classList.toggle('on', b.dataset.v === st.finish));
    renderStyles();
  }
  const LIMITS = { W: [6, 600], H: [6, 190], low: [6, 190], t: [0.125, 2], gap: [0, 6], dMin: [0.5, 24], dMax: [0.75, 30], panelMax: [6, 120], bit: [0.0625, 1], clearance: [0, 0.125] };
  function bindCarve() {
    const setC = (k, v) => change(d => { d.carve = { ...cset(d), [k]: v }; });
    $('#kind').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.dataset.v === cur().kind) return;
      change(d => { d.kind = b.dataset.v; if (b.dataset.v === 'carved' && !Object.keys(d.carve).length) d.carve = { ...CV.DEFAULT }; });
      st.view = b.dataset.v === 'carved' ? 'look' : '3d'; renderInputs(); draw(); renderDesigns();
    });
    $('#c-designs').addEventListener('click', e => { const b = e.target.closest('.sty'); if (!b) return; setC('design', b.dataset.s); if (b.dataset.s === 'blank' && st.view !== 'sculpt') { st.view = 'sculpt'; renderInputs(); toast('Blank: drag on the wall to shape it. Raise, Lower, Shift for the opposite, scroll for the brush size. Or add a picture.'); } renderCarve(); renderDesigns(); draw(); });
    [['c-warp', 'warp', v => v.toFixed(1)], ['c-bdepth', 'bdepth', v => fmt(v)], ['c-spacing', 'spacing', v => fmt(v)], ['c-relief', 'relief', v => fmt(v)], ['c-flow', 'flow', v => v.toFixed(1)], ['c-angle', 'angle', v => Math.round(v) + '°']].forEach(([id, k, f]) => {
      $('#' + id).addEventListener('input', e => { const v = +e.target.value; setC(k, v); $('#' + id + '-v').textContent = f(v); });
      $('#' + id).addEventListener('change', () => { renderCarve(); renderDesigns(); });
    });
    $('#c-tool').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; tool = b.dataset.v; if (tool === 'middle' && st.view === 'look') { st.view = 'panels'; renderInputs(); } else if (tool !== 'middle' && st.view !== 'sculpt') { st.view = 'sculpt'; renderInputs(); } renderCarve(); draw(); });
    $('#c-press').addEventListener('input', e => { st.brushP = +e.target.value; $('#c-press-v').textContent = st.brushP + '%'; });
    $('#c-press').addEventListener('change', () => store.save());
    $('#c-brush').addEventListener('input', e => { brushR = +e.target.value; $('#c-brush-v').textContent = fmt(brushR); draw(); });
    $('#c-undo').addEventListener('click', () => { const sc = cset().sculpt; if (!sc.length) return; setC('sculpt', sc.slice(0, -1)); renderDesigns(); });
    $('#c-clear').addEventListener('click', () => { if (!cset().sculpt.length) return; setC('sculpt', []); renderDesigns(); toast('Brush cleared.'); });
    $$('input[data-p]').forEach(i => i.addEventListener('change', () => {
      const v = +i.value, k = i.dataset.p; if (!(v >= 0 && v <= 10000)) { toast('Use a number.', true); return; }
      st.rates = st.rates || {}; if (k === 'woodRate') st.rates.wood = { ...(st.rates.wood || {}), [cset().wood]: v }; else st.rates[k] = v;
      store.save(); refreshFacts();
    }));
    $('#c-pic').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setC('pic', b.dataset.v); renderCarve(); renderDesigns(); if (b.dataset.v !== 'none' && !cur().pic) toast('Now choose a picture, use AI depth from a photo, or import a depth file.'); });
    $('#c-picinv').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setC('picInvert', b.dataset.v === '1'); renderCarve(); renderDesigns(); });
    $('#c-picRelief').addEventListener('input', e => { setC('picRelief', +e.target.value); $('#c-picRelief-v').textContent = fmt(+e.target.value); });
    $('#c-picRelief').addEventListener('change', () => { renderCarve(); renderDesigns(); });
    $('#c-profile').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setC('profile', b.dataset.v); renderCarve(); });
    $('#c-wood').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setC('wood', b.dataset.v); renderCarve(); renderDesigns(); });
    $('#c-shuffle').addEventListener('click', () => { setC('seed', (Math.random() * 1e6) | 0); renderCarve(); renderDesigns(); });
    const CL = { T: [0.75, 4], panelW: [6, 120], panelH: [6, 144], board: [1, 24], bit: [0.0625, 1], res: [0.05, 0.5] };
    $$('input.len[data-c]').forEach(i => i.addEventListener('change', () => {
      const v = WW.parseLen(i.value), [a, b] = CL[i.dataset.c];
      if (!(v >= a && v <= b)) { i.classList.add('bad'); toast(`Use ${fmt(a)} to ${fmt(b)}.`, true); return; }
      setC(i.dataset.c, v); renderCarve();
    }));
    $('#c-feed').addEventListener('change', e => { const v = +e.target.value; if (!(v >= 20 && v <= 1000)) { toast('Use 20 to 1000 inches a minute.', true); return; } setC('feed', v); });
    $('#c-code').addEventListener('click', async () => {
      const d = cur(), code = CV.shortCode({ W: d.W, H: d.H, carve: cset(d) });
      try { await navigator.clipboard.writeText(code); toast('Design code copied. Send it to the client; they paste it into the sample designer.'); }
      catch (e) { prompt('Copy this design code:', code); }
    });
    $('#c-import').addEventListener('click', () => {
      const got = prompt('Paste the code or the link the client sent from the sample designer:'); if (!got) return;
      const o = CV.decodeDesign(got);
      if (!o || !o.carve) { toast('That is not a design code. Ask the client to press Send to the shop and copy the code.', true); return; }
      const who = o.client && o.client.name ? o.client.name : '';
      const d = { ...WW.normalize({ name: (who ? who + ' ' : 'Client ') + (o.name || 'carved wall'), kind: 'carved', W: +o.W || 96, H: +o.H || 96, carve: o.carve }), id: uid() };
      if (o.client) d.client = { name: String(o.client.name || ''), contact: String(o.client.contact || ''), note: String(o.client.note || '') };
      st.designs.push(d); st.cur = d.id; st.view = 'look'; renderInputs(); rebuild(true);
      toast(`Brought in ${who ? who + "'s" : 'the client'} design.${d.client && d.client.note ? ' Note: ' + d.client.note : ''}`);
    });
  }
  function bindInputs() {
    bindCarve();
    $$('input.len[data-k]').forEach(i => i.addEventListener('change', () => {
      const v = WW.parseLen(i.value), [a, b] = LIMITS[i.dataset.k] || [0, 1e9];
      if (!(v >= a && v <= b)) { i.classList.add('bad'); toast(`Use ${fmt(a)} to ${fmt(b)}.`, true); return; }
      change(d => { d[i.dataset.k] = v; }); renderInputs();
    }));
    $$('input.len[data-m]').forEach(i => i.addEventListener('change', () => {
      const v = WW.parseLen(i.value); if (!(v >= 12 && v <= 240)) { i.classList.add('bad'); return; }
      change(d => { d.mat[i.dataset.m] = v; }); renderInputs();
    }));
    const RL = { T: [1.125, 3], H: [2.75, 8], boardL: [24, 192], boardW: [3, 24] };
    $$('input.len[data-r]').forEach(i => i.addEventListener('change', () => {
      const v = WW.parseLen(i.value), [a, b] = RL[i.dataset.r];
      if (!(v >= a && v <= b)) { i.classList.add('bad'); toast(`Use ${fmt(a)} to ${fmt(b)}.`, true); return; }
      change(d => { d.rail = { ...(d.rail || WW.DEFAULT.rail), [i.dataset.r]: v }; }); renderInputs();
    }));
    const BL = { T: [0.125, 1], sheetL: [12, 240], sheetW: [12, 240] };
    $$('input.len[data-b]').forEach(i => i.addEventListener('change', () => {
      const v = WW.parseLen(i.value), [a, b] = BL[i.dataset.b];
      if (!(v >= a && v <= b)) { i.classList.add('bad'); toast(`Use ${fmt(a)} to ${fmt(b)}.`, true); return; }
      change(d => { d.backMat = { ...(d.backMat || WW.DEFAULT.backMat), [i.dataset.b]: v }; }); renderInputs();
    }));
    $('#back-name').addEventListener('change', e => change(d => { d.backMat = { ...(d.backMat || WW.DEFAULT.backMat), name: e.target.value.trim() || '1/4 HDF' }; }));
    $('#back').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; change(d => { d.back = b.dataset.v; }); renderInputs(); });
    $('#rail-name').addEventListener('change', e => change(d => { d.rail = { ...(d.rail || WW.DEFAULT.rail), name: e.target.value.trim() || 'Hardwood S4S' }; }));
    $('#mat-name').addEventListener('change', e => change(d => { d.mat.name = e.target.value.trim() || '3/4 MDF'; }));
    $('#name').addEventListener('change', e => { change(d => { d.name = e.target.value.trim() || 'Wave wall'; }); });
    $('#waves').addEventListener('input', e => { change(d => { d.waves = +e.target.value; }); $('#waves-v').textContent = (+e.target.value).toFixed(1); });
    $('#waves').addEventListener('change', renderStyles);
    $('#shuffle').addEventListener('click', () => { change(d => { d.seed = (Math.random() * 1e6) | 0; }); renderStyles(); });
    $('#styles').addEventListener('click', e => { const b = e.target.closest('.sty'); if (!b) return; change(d => { d.style = b.dataset.s; }); renderStyles(); });
    $('#frame').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; change(d => { d.frame = b.dataset.v === '1'; }); renderInputs(); });
    $('#lights').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.light = b.dataset.v; store.save(); draw(); });
    let todF = 0;
    $('#lights').addEventListener('input', e => { if (e.target.id !== 'tod-r') return; st.hour = +e.target.value; $('#tod-v').textContent = clock(st.hour); cancelAnimationFrame(todF); todF = requestAnimationFrame(() => draw()); });
    $('#lights').addEventListener('change', e => { if (e.target.id === 'tod-r') store.save(); });
    $('#views').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.view = b.dataset.v; store.save(); renderInputs(); draw(); });
    $('#finish').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.finish = b.dataset.v; store.save(); renderInputs(); renderDesigns(); draw(); });
    $('#pic-pick').addEventListener('click', () => $('#pic-file').click());
    $('#ai-pick').addEventListener('click', () => $('#ai-file').click());
    $('#ai-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) aiDepth(f); });
    $('#depth-pick').addEventListener('click', () => $('#depth-file').click());
    $('#depth-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadDepthFile(f); });
    $('#pic-file').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadPicture(f); });
    $('#pic-depth').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; change(d => { d.picDepth = b.dataset.v; }); renderInputs(); });
    $('#pic-detail').addEventListener('input', e => { change(d => { d.picDetail = +e.target.value; }); $('#pic-detail-v').textContent = Math.round(e.target.value * 100) + '%'; });
    $('#pic-detail').addEventListener('change', () => renderInputs());
    $('#dir').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; change(d => { d.invert = b.dataset.v === '1'; }); renderInputs(); });
    $('#joint').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; change(d => { d.joint = b.dataset.v; }); renderInputs(); });
    $('#top').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; change(d => { d.top = b.dataset.v; }); renderInputs(); });
    $('#high').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; change(d => { d.highAt = b.dataset.v; }); renderInputs(); });
    $('#add-wall').addEventListener('click', () => { change(d => { d.walls.push({ w: 48, corner: 'inside' }); }); renderInputs(); });
    $('#walls').addEventListener('click', e => {
      const row = e.target.closest('.wall-row'); if (!row) return; const k = +row.dataset.w;
      if (e.target.closest('.x')) { change(d => { d.walls.splice(k, 1); }); renderInputs(); return; }
      const b = e.target.closest('[data-c]'); if (b) { change(d => { d.walls[k].corner = b.dataset.c; }); renderInputs(); }
    });
    $('#walls').addEventListener('change', e => {
      const row = e.target.closest('.wall-row'); if (!row || !e.target.matches('input')) return;
      const v = WW.parseLen(e.target.value); if (!(v >= 12 && v <= 600)) { e.target.classList.add('bad'); toast('Use 12" to 600".', true); return; }
      change(d => { d.walls[+row.dataset.w].w = v; }); e.target.blur(); renderInputs();
    });
    $('#add-open').addEventListener('click', () => {
      change(d => { const W = B.Wt, o = { w: Math.min(30, W / 3), h: Math.min(18, d.H / 3) }; o.x = Math.round((W - o.w) / 2); o.y = Math.round((d.H - o.h) / 2); d.openings = [...(d.openings || []), o]; });
      renderInputs(); if (st.view !== 'front') { st.view = 'front'; renderInputs(); draw(); } toast('Opening added. Drag it on the Front view, or type its size and place.');
    });
    $('#openings').addEventListener('click', e => { const row = e.target.closest('.open-row'); if (!row || !e.target.closest('.x')) return; change(d => { d.openings.splice(+row.dataset.o, 1); }); renderInputs(); });
    $('#openings').addEventListener('change', e => {
      const row = e.target.closest('.open-row'); if (!row || !e.target.matches('input')) return;
      const v = WW.parseLen(e.target.value), f = e.target.dataset.f; if (!(v >= (f === 'w' || f === 'h' ? 2 : 0) && v <= 600)) { e.target.classList.add('bad'); toast('That size does not fit.', true); return; }
      change(d => { d.openings[+row.dataset.o][f] = v; }); e.target.blur(); renderInputs();
    });
    $('#explode').addEventListener('input', e => { explode = +e.target.value; requestAnimationFrame(draw); });
    $$('[data-help]').forEach(b => b.addEventListener('click', () => document.body.classList.toggle('show-help')));
  }

  /* ---------- Picture style ---------- */
  // The photo is shrunk to about 200 px, turned grey and stretched so its darkest part is black and lightest white.
  function loadPicture(file) {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const sc = Math.min(1, 200 / Math.max(img.width, img.height)), w = Math.max(8, Math.round(img.width * sc)), h = Math.max(8, Math.round(img.height * sc));
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
      x.filter = 'blur(0.6px)'; x.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      const px = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) g[i] = Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]);
      const sorted = Array.from(g).sort((a, b) => a - b), lo = sorted[Math.floor(g.length * 0.02)], hi = sorted[Math.floor(g.length * 0.98)], span = Math.max(1, hi - lo);
      let bin = ''; for (let i = 0; i < g.length; i++) bin += String.fromCharCode(Math.max(0, Math.min(255, Math.round((g[i] - lo) / span * 255))));
      change(d => { d.pic = { w, h, b64: btoa(bin) }; picOn(d); d.picDepth = 'shape'; if (!d.name || /^New wave wall/.test(d.name)) d.name = file.name.replace(/\.[^.]+$/, '') + ' wall'; });
      renderInputs(); toast('Picture loaded. The subject swells out as a rounded form; Detail adds its shading.');
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('That file is not a picture this can read.', true); };
    img.src = url;
  }
  // The preview shows the depth the wall will get: white is closest to you.
  function drawPicPreview(d) {
    const cv2 = $('#pic-prev'), x = cv2.getContext('2d'); x.clearRect(0, 0, 64, 64);
    const M = WW.picMap(WW.normalize(d)); if (!M) return;
    const w = M.w, h = M.h, im = x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = Math.round(255 * (d.invert ? 1 - M.v[i] : M.v[i])); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    const t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').putImageData(im, 0, 0);
    const sc = Math.min(64 / w, 64 / h); x.drawImage(t, (64 - w * sc) / 2, (64 - h * sc) / 2, w * sc, h * sc);
  }

  /* ---------- Depth files ---------- */
  // A depth file already has its depth, so it's used as is: a 3D model (STL or OBJ, the relief facing you along +Z
  // with Y up, the way relief files and most busts come) is looked at from the front and its nearest surface becomes
  // the wall; a depth map picture (white = closest) goes straight in.
  function parseSTL(buf) {
    const dv = new DataView(buf), n = buf.byteLength >= 84 ? dv.getUint32(80, true) : 0;
    if (buf.byteLength === 84 + n * 50 && n > 0) {
      const tri = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) tri[i * 9 + k] = dv.getFloat32(84 + i * 50 + 12 + k * 4, true);
      return tri;
    }
    const txt = new TextDecoder().decode(buf), v = [];
    const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g; let m;
    while ((m = re.exec(txt))) v.push(+m[1], +m[2], +m[3]);
    return new Float32Array(v.slice(0, Math.floor(v.length / 9) * 9));
  }
  function parseOBJ(txt) {
    const vs = [], out = [];
    txt.split('\n').forEach(l => {
      const p = l.trim().split(/\s+/);
      if (p[0] === 'v') vs.push([+p[1], +p[2], +p[3]]);
      else if (p[0] === 'f') {
        const ix = p.slice(1).map(q => { const k = parseInt(q, 10); return k < 0 ? vs.length + k : k - 1; });
        for (let k = 1; k + 1 < ix.length; k++) [ix[0], ix[k], ix[k + 1]].forEach(j => { const q = vs[j] || [0, 0, 0]; out.push(q[0], q[1], q[2]); });
      }
    });
    return new Float32Array(out);
  }
  // Look at the model from the front and keep the nearest surface: a small depth picture, 0 = farthest back.
  function heightFromMesh(tri) {
    const n = tri.length / 9; if (!n) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < tri.length; i += 3) { x0 = Math.min(x0, tri[i]); x1 = Math.max(x1, tri[i]); y0 = Math.min(y0, tri[i + 1]); y1 = Math.max(y1, tri[i + 1]); z0 = Math.min(z0, tri[i + 2]); z1 = Math.max(z1, tri[i + 2]); }
    const sx = x1 - x0, sy = y1 - y0; if (!(sx > 0 && sy > 0 && z1 > z0)) return null;
    const S = 220, w = Math.max(8, Math.round(sx >= sy ? S : S * sx / sy)), h = Math.max(8, Math.round(sy >= sx ? S : S * sy / sx));
    const zb = new Float32Array(w * h).fill(-Infinity), X = x => (x - x0) / sx * (w - 1), Y = y => (y1 - y) / sy * (h - 1);
    for (let t = 0; t < n; t++) {
      const o = t * 9, ax = X(tri[o]), ay = Y(tri[o + 1]), az = tri[o + 2], bx = X(tri[o + 3]), by = Y(tri[o + 4]), bz = tri[o + 5], cx = X(tri[o + 6]), cy = Y(tri[o + 7]), cz = tri[o + 8];
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (Math.abs(den) < 1e-12) continue;
      const ia = Math.max(0, Math.floor(Math.min(ax, bx, cx))), ib = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx))), ja = Math.max(0, Math.floor(Math.min(ay, by, cy))), jb = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let j = ja; j <= jb; j++) for (let i = ia; i <= ib; i++) {
        const l1 = ((by - cy) * (i - cx) + (cx - bx) * (j - cy)) / den, l2 = ((cy - ay) * (i - cx) + (ax - cx) * (j - cy)) / den, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
        const z = l1 * az + l2 * bz + l3 * cz, k = j * w + i; if (z > zb[k]) zb[k] = z;
      }
    }
    // The back of the model (or nothing at all) is the wall; the nearest point is full depth.
    let lo = Infinity, hi = -Infinity; for (let k = 0; k < w * h; k++) if (zb[k] > -Infinity) { lo = Math.min(lo, zb[k]); hi = Math.max(hi, zb[k]); }
    if (!(hi > lo)) return null;
    let bin = ''; for (let k = 0; k < w * h; k++) bin += String.fromCharCode(zb[k] > -Infinity ? Math.round((zb[k] - lo) / (hi - lo) * 255) : 0);
    return { w, h, b64: btoa(bin), kind: 'depth' };
  }
  // A new picture: slat walls switch to the Picture style; carved walls turn the picture on (relief + grooves).
  function picOn(d) { if (isCarved(d)) { if (cset(d).pic === 'none') d.carve = { ...cset(d), pic: 'blend' }; } else d.style = 'picture'; }
  function useDepth(pic, name) {
    change(d => { d.pic = pic; picOn(d); d.picDepth = 'light'; d.invert = false; if (!d.name || /^New wave wall/.test(d.name)) d.name = name.replace(/\.[^.]+$/, '') + ' wall'; });
    renderInputs(); toast('Depth file loaded. Its depth is used as is, nearest point at the most depth.');
  }
  function loadDepthFile(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext === 'stl' || ext === 'obj') {
      file.arrayBuffer().then(buf => {
        const tri = ext === 'stl' ? parseSTL(buf) : parseOBJ(new TextDecoder().decode(buf)), pic = heightFromMesh(tri);
        if (!pic) { toast('Could not read a surface from that model.', true); return; }
        useDepth(pic, file.name);
      }).catch(() => toast('Could not read that file.', true));
      return;
    }
    // A depth map picture: grey, white closest. Kept as is, only shrunk.
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const sc = Math.min(1, 220 / Math.max(img.width, img.height)), w = Math.max(8, Math.round(img.width * sc)), h = Math.max(8, Math.round(img.height * sc));
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url);
      const px = x.getImageData(0, 0, w, h).data; let bin = '';
      for (let i = 0; i < w * h; i++) bin += String.fromCharCode(Math.round(0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]));
      useDepth({ w, h, b64: btoa(bin), kind: 'depth' }, file.name);
    };
    img.onerror = () => { URL.revokeObjectURL(url); toast('Use an STL or OBJ model, or a grey depth map picture.', true); };
    img.src = url;
  }

  // AI depth: Depth Anything V2 (free, open licence) works out how far each part of a normal photo is from the
  // camera. The program and the model download by themselves the first time (about 25 MB) and the browser keeps
  // them, so after that it works without asking. It runs on this computer; the photo isn't sent anywhere.
  const TJS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1', DEPTH_MODEL = 'onnx-community/depth-anything-v2-small';
  let depthPipe = null, aiBusy = false;
  async function aiDepth(file) {
    if (aiBusy) return; aiBusy = true; const btn = $('#ai-pick'); btn.disabled = true;
    try {
      if (!depthPipe) {
        toast('Getting the AI depth model. The first time it downloads about 25 MB; after that it is kept.');
        const T = await import(TJS);
        depthPipe = await T.pipeline('depth-estimation', DEPTH_MODEL);
      }
      toast('Working out the depth…');
      const url = URL.createObjectURL(file), out = await depthPipe(url); URL.revokeObjectURL(url);
      const im = out && (out.depth || (Array.isArray(out) && out[0] && out[0].depth));
      if (!im || !im.data) throw new Error('no depth came back');
      // Shrink to about 220 px, averaging; white is closest, the way the model gives it.
      const sc = Math.min(1, 220 / Math.max(im.width, im.height)), w = Math.max(8, Math.round(im.width * sc)), h = Math.max(8, Math.round(im.height * sc)), ch = im.channels || Math.round(im.data.length / (im.width * im.height));
      const v = new Float32Array(w * h);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const xa = Math.floor(i / sc), xb = Math.max(xa + 1, Math.floor((i + 1) / sc)), ya = Math.floor(j / sc), yb = Math.max(ya + 1, Math.floor((j + 1) / sc)); let t = 0, c = 0;
        for (let y = ya; y < Math.min(yb, im.height); y++) for (let x = xa; x < Math.min(xb, im.width); x++) { t += im.data[(y * im.width + x) * ch]; c++; }
        v[j * w + i] = c ? t / c : 0;
      }
      let lo = Infinity, hi = -Infinity; v.forEach(q => { lo = Math.min(lo, q); hi = Math.max(hi, q); });
      let bin = ''; for (let k = 0; k < w * h; k++) bin += String.fromCharCode(Math.round((v[k] - lo) / Math.max(1e-6, hi - lo) * 255));
      useDepth({ w, h, b64: btoa(bin), kind: 'ai' }, file.name);
      toast('AI depth done. Raise the most depth for more shape; Goes in carves it in instead.');
    } catch (e) {
      depthPipe = null;
      toast('AI depth did not work here (' + (e && e.message ? e.message : 'no internet?') + '). The first run needs the internet.', true);
    } finally { aiBusy = false; btn.disabled = false; }
  }

  /* ---------- Facts ---------- */
  function refreshFacts() {
    if (isCarved()) return carveFacts();
    const d = B.d, pieces = WW.allParts(B).length, sheets = nest().sheets.length;
    $('#g-num').textContent = B.slats.length;
    $('#g-lab').textContent = 'slats';
    $('#g-sub').textContent = `${fmt(B.Wt)} wide${B.walls.length > 1 ? ` on ${B.walls.length} walls` : ''} × ${fmt(d.H)} tall · ${pieces} parts on ${sheets} sheets`;
    const ok = B.tightest >= d.bit / 2 + 0.02;
    const tile = (tone, ic, val, lab) => `<div class="tile${tone === 'rose' ? ' bad' : ''}">${icon(ic)}<div><b>${val}</b><small>${lab}</small></div></div>`;
    $('#tiles').innerHTML = [
      tile('amber', 'slats', B.slats.length, `${fmt(d.t)} slats, ${fmt(d.gap)} apart`),
      tile('violet', 'panel', B.panels.length, `panels up to ${fmt(Math.min(d.panelMax, B.ML))} wide`),
      d.back === 'sheet' ? tile('teal', 'rail', B.backParts.length, `one-piece backs, ${esc(d.backMat.name)}, ${nest().backs.length} sheets`) : tile('teal', 'rail', B.railParts.length, `hook rails, ${fmt(B.G.T)} × ${fmt(B.G.Hr)} ${esc(d.rail.name)}, ${nest().boards.length} boards`),
      tile('blue', 'sheet', sheets, `sheets of ${d.mat.name}`),
      WW.isSharp(d) ? tile('green', 'curve', 'Sharp', `inside points get the ${fmt(d.bit / 2)} bit round`) : tile(ok ? 'green' : 'rose', 'curve', isFinite(B.tightest) ? fmt(B.tightest) : 'None', ok ? `tightest curve, ${fmt(d.bit)} bit fits` : `tightest curve, too tight for ${fmt(d.bit)} bit`),
    ].join('');
    const w = [...B.warn], tb = nest().tooBig; if (tb.length) w.push(`Too big for the sheet: ${tb.slice(0, 4).join(', ')}${tb.length > 4 ? '…' : ''}.`);
    $('#warn').hidden = !w.length; $('#warn').innerHTML = w.map(x => `<div>${x}</div>`).join('');
  }

  /* Cut check: a little after the design stops changing, the bit is run over the whole wall (CV.cutCheckGen, a bit
     at a time so the page never freezes) to see where it can't follow the design. Those spots show in red on Look;
     the files for VCarve are always made from what the bit really cuts, so nothing in them is impossible. */
  let cutRes = { sig: '', r: null, busy: '' }, cutT = 0;
  function cutTile(d, c) {
    const sig = carveSig(d, c, 0, 0), r = cutRes.sig === sig ? cutRes.r : null;
    if (!r) { clearTimeout(cutT); cutT = setTimeout(() => runCut(d.id, sig), 1200); return `<div class="tile" id="cut-tile">${icon('ruler')}<div><b>Checking</b><small>running the ${fmt(c.bit)} ball over the wall</small></div></div>`; }
    const ok = r.left <= 1 / 16, sq = r.area < 1 ? 'Under 1 sq in' : `${Math.round(r.area)} sq in`;   // 1/16" or less sands away
    return `<div class="tile${r.left > 0.125 ? ' bad' : ''}" id="cut-tile" title="Click to ${st.cutShow === true ? 'hide' : 'show'} the spots on Look">${icon('ruler')}<div><b>${ok ? 'Cuts clean' : sq + ' rounded'}</b><small>${ok ? `the ${fmt(c.bit)} ball reaches every spot` : `the ${fmt(c.bit)} ball leaves up to ${fmt(r.left)}; click to see where`}</small></div></div>`;
  }
  async function runCut(id, sig) {
    const d = cur(); if (!d || d.id !== id || !isCarved() || brushing || cutRes.busy === sig) return;
    const c = ccarve(d); if (carveSig(d, c, 0, 0) !== sig) return;
    cutRes.busy = sig; const g = CV.cutCheckGen(d.W, d.H, c, { map: 240 }); let x, t = performance.now();
    do { x = g.next(); if (performance.now() - t > 12) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); if (cutRes.busy !== sig) return; const dd = cur(); if (!dd || dd.id !== id || brushing || carveSig(dd, ccarve(dd), 0, 0) !== sig) { cutRes.busy = ''; return; } } } while (!x.done);
    cutRes = { sig, r: x.value, busy: '' }; if (isCarved()) { refreshFacts(); if (st.view === 'look') requestAnimationFrame(draw); }
  }
  $('#tiles').addEventListener('click', e => { if (!e.target.closest('#cut-tile') || !cutRes.r) return; st.cutShow = st.cutShow !== true; store.save(); refreshFacts(); draw(); });
  function carveFacts() {
    const d = cur(), P = cplan(), c = P.c, p0 = P.panels[0], des = CV.DESIGNS.find(q => q.id === c.design), wood = CV.WOODS.find(q => q.id === c.wood);
    $('#g-num').textContent = P.panels.length; $('#g-lab').textContent = P.panels.length === 1 ? 'carved panel' : 'carved panels';
    $('#g-sub').textContent = `${fmt(d.W)} wide × ${fmt(d.H)} tall · ${des.name} in ${wood.name.toLowerCase()} · ${fmt(c.T)} thick`;
    const tile = (bad, ic, val, lab) => `<div class="tile${bad ? ' bad' : ''}">${icon(ic)}<div><b>${val}</b><small>${lab}</small></div></div>`;
    const crowd = P.warn.some(w => /packed/.test(w)), left = c.T - P.deep;
    $('#tiles').innerHTML = [
      tile(false, 'panel', P.panels.length, `panels, ${fmt(p0.w)} × ${fmt(p0.h)}`),
      tile(false, 'slats', P.boards, `boards to glue up, ${fmt(c.board)} wide`),
      tile(left < 0.5, 'ruler', fmt(P.deep), `deepest groove, ${fmt(left)} of wood left`),
      tile(crowd, 'curve', `${P.hours.toFixed(1)} h`, `on the CNC, ${fmt(c.bit)} ball, ${fmt(P.step)} stepover`),
      cutTile(d, c),
      (pr => tile(false, 'wave', money(pr.total), `about ${money(pr.perSqft)} a sq ft, ${money(pr.low)} to ${money(pr.high)}`))(CV.price(P, d.W, d.H, rates())),
    ].join('');
    $('#warn').hidden = !P.warn.length; $('#warn').innerHTML = P.warn.map(x => `<div>${x}</div>`).join('');
  }

  /* ---------- Views ---------- */
  const cv = $('#cv'), stage = $('#stage');
  function sizeCanvas() {
    const r = stage.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(10, r.width * dpr) | 0; cv.height = Math.max(10, r.height * dpr) | 0;
    return { w: r.width, h: r.height, dpr };
  }
  function draw() {
    if (!B) return;
    const v = st.view;
    $('#sheets').hidden = v !== 'sheets'; cv.style.display = v === 'sheets' ? 'none' : '';
    $('#slat-pick').hidden = v !== 'slat'; $('#explode-box').hidden = v !== '3d';
    const inRoom = v === 'room'; $('#lights').hidden = !inRoom; if (room) room.canvas.style.display = inRoom ? '' : 'none';
    const inSculpt = isCarved() && v === 'sculpt'; if (sculpt) sculpt.canvas.style.display = inSculpt ? '' : 'none';
    if (inRoom) return drawRoom();
    if (inSculpt) return drawSculpt();
    if (isCarved()) return drawCarved();
    const notes = { '3d': 'Drag to turn · scroll to zoom · double-click to reset', front: 'Click: bump out · Shift-click: push in · drag a bump or an opening to move it · scroll over a bump to size it · right-click to remove', slat: B.d.back === 'sheet' ? 'The tabs glue into the slots in the back' : 'Flat edge goes on the wall; lift, push on and drop: the hooks fall into the rail pockets', sheets: '' };
    $('#stage-note').textContent = notes[v]; $('#stage-note').hidden = !notes[v];
    if (v === 'sheets') return drawSheets();
    const { w, h, dpr } = sizeCanvas(), ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    if (v === '3d') draw3D(ctx, w, h);
    else if (v === 'front') drawFront(ctx, w, h);
    else drawSlat(ctx, w, h);
  }
  // Carved: Look is the wall straight on in raking light; Panels shows where the panels split and the design's middle.
  let carveImg = { sig: '', can: null }, carveT = 0, carveMap = null;
  const hasMiddle = c => CV.MIDDLE.includes(c.design);
  let tool = 'h+', brushR = 8, hover = null;
  const rates = () => ({ ...CV.RATES, ...(st.rates || {}), wood: { ...CV.RATES.wood, ...((st.rates || {}).wood || {}) } });
  const money = v => '$' + Math.round(v).toLocaleString('en-US');
  // 3D: the wall hung in a room under daylight, evening sun, ceiling lights or a grazer (room3d.js, three.js on demand).
  let room = null, threeP = null, roomT = 0;
  const loadThree = () => window.THREE ? Promise.resolve() : (threeP = threeP || new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = '../vendor/three.min.js'; s.onload = ok; s.onerror = () => { threeP = null; no(new Error('The 3D view could not load.')); }; document.head.appendChild(s); }));
  function drawRoom() {
    cv.style.display = 'none'; $('#sheets').hidden = true; $('#slat-pick').hidden = true; $('#explode-box').hidden = true;
    // Old saves: Daylight and Evening are Sunlight at 1 PM and 6:30 PM now.
    if (st.light === 'day' || st.light === 'evening' || !st.light) { st.hour = st.light === 'evening' ? 18.5 : (st.hour || 13); st.light = 'sun'; }
    const lb = $('#lights'); if (!lb.children.length) lb.innerHTML = WWRoom.LIGHTS.map(l => `<button data-v="${l.id}" title="${l.note}">${l.name}</button>`).join('')
      + '<span class="tod" id="tod"><input type="range" id="tod-r" min="5" max="21" step="0.25" aria-label="Time of day"><b id="tod-v"></b></span>';
    $$('#lights button').forEach(b => b.classList.toggle('on', b.dataset.v === st.light));
    $('#tod').hidden = st.light !== 'sun'; if (document.activeElement !== $('#tod-r')) $('#tod-r').value = st.hour || 13; $('#tod-v').textContent = clock(st.hour || 13);
    $('#stage-note').textContent = 'Drag to look around · scroll to zoom · double-click to reset'; $('#stage-note').hidden = false;
    loadThree().then(() => {
      if (st.view !== 'room') return;
      if (!room) room = WWRoom.create(stage);
      room.canvas.style.display = '';
      const go = () => { if (st.view !== 'room') return; const d = cur();
        if (!isCarved()) { room.set({ B, finish: st.finish, light: st.light, hour: st.hour, sig: JSON.stringify(d) }); return; }
        const c = ccarve(d), P = cplan();
        room.set({ C: P.C, W: d.W, H: d.H, panels: P.panels, woods: CV.WOODS, light: st.light, hour: st.hour, sig: JSON.stringify([cset(d), c._field ? picSig(d) : '']) }); };
      clearTimeout(roomT); if (performance.now() - lastChange < 300) roomT = setTimeout(go, 320); else go();
    }).catch(e => toast(e.message, true));
  }
  const clock = h => { const m = Math.round(h * 60), hh = Math.floor(m / 60) % 24, mm = m % 60; return `${(hh + 11) % 12 + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; };
  const carveSig = (d, c, w, h) => JSON.stringify([c, d.W, d.H, w, h, c._field ? picSig(d) : '']);
  // While brushing on Look, only the patch of the wall under the brush is shaded again, straight into the full-size
  // picture, so the wood changes under the cursor at full sharpness. bb is a box in inches.
  function patchRect(C, bb) {
    const d = cur(), c = C.c, can = carveImg.can; if (!can || !bb) return;
    const W = d.W, H = d.H, w = can.width, h = can.height, px = W / w, m = c.relief / Math.tan(Math.PI / 6) + 1;
    const i0 = Math.max(0, Math.floor((bb[0] - m) / px)), i1 = Math.min(w, Math.ceil((bb[2] + m) / px)), j0 = Math.max(0, Math.floor((H - bb[3] - m) / px)), j1 = Math.min(h, Math.ceil((H - bb[1] + m) / px));
    const pw = i1 - i0, ph = j1 - j0; if (pw <= 0 || ph <= 0) return;
    const img = CV.shade(C, pw, ph, { light: 150, elev: 30, x0: i0 * px, aw: pw * px, ah: ph * px, y0: H - j0 * px - ph * px });
    can.getContext('2d').putImageData(new ImageData(img, pw, ph), i0, j0);
  }
  // Sculpt: the wall up close in 3D under a raking light (sculpt3d.js), where the brush shapes it live.
  let sculpt = null, sculptT = 0, sculptHover = null;
  function drawSculpt() {
    cv.style.display = 'none'; $('#sheets').hidden = true; $('#slat-pick').hidden = true; $('#explode-box').hidden = true;
    $('#stage-note').textContent = tool === 'middle' ? 'Drag to turn · scroll to zoom · double-click to reset · pick Raise or Lower to shape it' : 'Drag to shape · hold still to go further · Shift: the opposite · scroll: brush size · right-drag to turn'; $('#stage-note').hidden = false;
    loadThree().then(() => {
      if (st.view !== 'sculpt' || !isCarved()) return;
      if (!sculpt) {
        sculpt = WWSculpt.create(stage, { brushing: () => tool !== 'middle', start: (p, e) => strokeStart(p, e, 'sculpt'), move: (p, e) => { live.at = p; live.pr = penPr(e); }, end: () => strokeEnd(), hover: p => { sculptHover = p; if (!live.on) sculpt.cursor(p, brushR); } });
        sculpt.canvas.addEventListener('wheel', e => { if (tool === 'middle' || e.ctrlKey) return; e.preventDefault(); brushR = Math.max(2, Math.min(35, brushR + (e.deltaY < 0 ? 1 : -1))); $('#c-brush').value = brushR; $('#c-brush-v').textContent = fmt(brushR); sculpt.cursor(sculptHover, brushR); }, { passive: false });
      }
      sculpt.canvas.style.display = ''; if (tool === 'middle') sculpt.cursor(null);
      if (live.on) return;
      const go = () => { if (st.view !== 'sculpt' || !isCarved() || live.on) return; const d = cur(), c = ccarve(d);
        sculpt.set({ C: CV.makeCarve(d.W, d.H, c), W: d.W, H: d.H, wood: CV.WOODS.find(q => q.id === c.wood), sig: carveSig(d, c, 0, 0) }); };
      clearTimeout(sculptT); if (performance.now() - lastChange < 300) sculptT = setTimeout(go, 320); else go();
    }).catch(e => toast(e.message, true));
  }
  function carveRender(maxW, maxH, fast) {
    const d = cur(), c = ccarve(d), W = d.W, H = d.H, k = Math.min(maxW / W, maxH / H, fast ? 3.2 : 9);
    const w = Math.max(20, Math.round(W * k)), h = Math.max(20, Math.round(H * k)), sig = carveSig(d, c, w, h);
    if (carveImg.sig === sig) return carveImg.can;
    const C = CV.makeCarve(W, H, c), px = CV.shade(C, w, h, { light: 150, elev: 30 }), can = document.createElement('canvas');
    can.width = w; can.height = h; can.getContext('2d').putImageData(new ImageData(px, w, h), 0, 0);
    carveImg = { sig, can }; if (!fast) refineLook(sig, C, W, H, Math.min(maxW / W, maxH / H, 20), k);
    return can;
  }
  /* Then, while nothing changes, the same picture again at the screen's full sharpness (up to 20 dots an inch), a row
     at a time between frames, and swapped in when it's done, so the grain and edges are crisp on big screens. */
  let refineJob = 0;
  async function refineLook(sig, C, W, H, kh, k) {
    const job = ++refineJob; if (kh < k * 1.2) return;
    const w = Math.round(W * kh), h = Math.round(H * kh), g = CV.shadeGen(C, w, h, { light: 150, elev: 30 }); let x, t = performance.now();
    await new Promise(r => setTimeout(r, 150));
    do {
      x = g.next();
      if (performance.now() - t > 12) { await new Promise(r => setTimeout(r, 0)); t = performance.now(); if (job !== refineJob || carveImg.sig !== sig || live.on) return; }
    } while (!x.done);
    if (job !== refineJob || carveImg.sig !== sig) return;
    const can = document.createElement('canvas'); can.width = w; can.height = h; can.getContext('2d').putImageData(new ImageData(x.value, w, h), 0, 0);
    carveImg.can = can; requestAnimationFrame(draw);
  }
  function drawCarved() {
    const v = st.view, d = cur(), c = cset(d), P = cplan();
    $('#sheets').hidden = true; cv.style.display = ''; $('#slat-pick').hidden = true; $('#explode-box').hidden = true;
    const note = tool !== 'middle' ? 'Drag to brush · Shift: the opposite · scroll: size' : v === 'look' ? 'Lit from the upper left, the way grooves read on a wall' : hasMiddle(c) ? 'Click or drag to move the middle of the design' : 'Panels are cut from one design, so the grooves run on across the seams';
    $('#stage-note').textContent = note; $('#stage-note').hidden = false;
    const { w, h, dpr } = sizeCanvas(), ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const pad = 44, s = Math.max(0.01, Math.min((w - 2 * pad) / d.W, (h - 2 * pad - 20) / d.H)), aw = d.W * s, ah = d.H * s, ox = (w - aw) / 2, oy = (h - ah) / 2 - 8;
    const fast = performance.now() - lastChange < 220;
    clearTimeout(carveT); if (fast) carveT = setTimeout(draw, 240);
    const img = carveRender(aw * dpr, ah * dpr, fast);
    carveMap = { ox, oy, s };
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6; ctx.fillStyle = '#000'; ctx.fillRect(ox, oy, aw, ah); ctx.restore();
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, ox, oy, aw, ah);
    // Where the bit can't reach (from the cut check), in red.
    if (v === 'look' && st.cutShow === true && cutRes.r && cutRes.r.map && cutRes.sig === carveSig(d, ccarve(d), 0, 0)) {
      const m = cutRes.r.map, cw = aw / m.w, ch = ah / m.h; ctx.fillStyle = 'rgba(220,38,38,.75)';
      for (let j = 0; j < m.h; j++) for (let i = 0; i < m.w; i++) if (m.M[j * m.w + i] > 1 / 16) ctx.fillRect(ox + i * cw, oy + ah - (j + 1) * ch, Math.max(2, cw), Math.max(2, ch));
    }
    ctx.fillStyle = getComputedStyle(document.body).getPropertyValue('--muted') || '#555'; ctx.font = '13px IBM Plex Sans, system-ui'; ctx.textAlign = 'center';
    ctx.fillText(`${fmt(d.W)} wide × ${fmt(d.H)} tall`, w / 2, oy + ah + 24);
    if (hover && tool !== 'middle') { ctx.beginPath(); ctx.arc(hover.x, hover.y, brushR * s, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.strokeStyle = accent(); ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = accent(); ctx.font = '600 12px IBM Plex Sans, system-ui'; ctx.textAlign = 'left'; ctx.fillText(brushLabel(hover.ev), hover.x + brushR * s + 6, hover.y + 4); }
    if (v !== 'panels') return;
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(ox, oy, aw, ah);
    ctx.strokeStyle = accent(); ctx.lineWidth = 2; ctx.fillStyle = accent(); ctx.font = '600 13px IBM Plex Sans, system-ui';
    P.panels.forEach(p => {
      const x = ox + p.x0 * s, y = oy + (d.H - p.y0 - p.h) * s;
      ctx.strokeRect(x, y, p.w * s, p.h * s);
      const mx = x + p.w * s / 2, my = y + p.h * s / 2, sub = `${fmt(p.w)} × ${fmt(p.h)} · ${p.boards} boards`;
      ctx.font = '12px IBM Plex Sans, system-ui'; const tw = Math.max(ctx.measureText(sub).width, 50) + 18;
      ctx.fillStyle = dark() ? 'rgba(23,30,44,.92)' : 'rgba(255,255,255,.94)'; ctx.beginPath(); ctx.roundRect(mx - tw / 2, my - 20, tw, 40, 6); ctx.fill();
      ctx.fillStyle = accent(); ctx.font = '600 13px IBM Plex Sans, system-ui'; ctx.fillText(p.name, mx, my - 3);
      ctx.fillStyle = dark() ? '#e7ecf5' : '#152033'; ctx.font = '12px IBM Plex Sans, system-ui'; ctx.fillText(sub, mx, my + 13); ctx.font = '600 13px IBM Plex Sans, system-ui';
    });
    if (hasMiddle(c) && tool === 'middle') {
      const x = ox + c.cx * aw, y = oy + (1 - c.cy) * ah;
      ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = accent(); ctx.stroke();
    }
  }
  const rgb = (c, b) => `rgb(${Math.min(255, c[0] * b) | 0},${Math.min(255, c[1] * b) | 0},${Math.min(255, c[2] * b) | 0})`;
  const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const accent = () => (dark() ? '#6b9bff' : '#2563eb');

  // Where each wall sits in the room, seen from above: origin, the way the wall runs (D) and the way it faces (N).
  // An inside corner turns toward the room, an outside corner turns away.
  function wallFrames() {
    let O = [0, 0], D = [1, 0], N = [0, 1];
    return B.walls.map((w, k) => {
      if (k) {
        const pw = B.walls[k - 1].w; O = [O[0] + D[0] * pw, O[1] + D[1] * pw];
        if (w.corner === 'inside') { const nD = N, nN = [-D[0], -D[1]]; D = nD; N = nN; } else { const nD = [-N[0], -N[1]], nN = D; D = nD; N = nN; }
      }
      return { O, D, N, w: w.w };
    });
  }
  let explode = 0;

  // 3D: painter's order, farthest slat first. Each slat shows the side facing us (with its notches) and its wavy
  // front edge. The Take apart slider pulls the slats off the rails and lifts the top piece of a joined slat.
  function draw3D(ctx, w, h) {
    const d = B.d, c = FIN[st.finish], cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const F = wallFrames(), H = d.H;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    F.forEach(f => [[f.O[0], f.O[1]], [f.O[0] + f.D[0] * f.w, f.O[1] + f.D[1] * f.w]].forEach(([x, z]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }));
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2 + B.dMax / 2, span = Math.max(x1 - x0, z1 - z0, 12), big = Math.max(span, H);
    const s = Math.min(w / (span * 1.2 + 20), h / (H * 1.25 + 20)) * cam.zoom, Dp = big * 3.2;
    const P = (x, y, z) => { x -= cx; z -= cz; y -= H / 2; const xa = x * cy + z * sy, za = -x * sy + z * cy, y2 = y * cp - za * sp, z2 = y * sp + za * cp, k = Dp / (Dp - z2); return [w / 2 + xa * s * k, h / 2 - y2 * s * k, z2]; };
    const toward = (vx, vy, vz) => vy * sp + (-vx * sy + vz * cy) * cp;    // > 0 when a face pointing this way faces us
    const Wp = (f, lx, y, z) => P(f.O[0] + f.D[0] * lx + f.N[0] * z, y, f.O[1] + f.D[1] * lx + f.N[1] * z);
    const poly = (pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = fill; ctx.lineWidth = 0.6; ctx.stroke(); };
    const Lw = [0.45, 0.72, 0.55], ln = Math.hypot(...Lw); Lw.forEach((v, i) => { Lw[i] = v / ln; });
    const lit = (f, ny, nz, nd = 0) => ny * Lw[1] + nz * (f.N[0] * Lw[0] + f.N[1] * Lw[2]) + nd * (f.D[0] * Lw[0] + f.D[1] * Lw[2]);
    // Side-to-side slope of the surface at a slat, from its neighbours on the same wall, so round forms read as round.
    const zAt = (q, y) => { if (!q) return null; const j = Math.max(0, Math.min(q.z.length - 1, Math.round(y / q.step))); return q.z[j]; };
    const across = (sl, y) => { const a = B.slats[sl.i - 1], b = B.slats[sl.i + 1], za = a && a.wall === sl.wall ? zAt(a, y) : null, zb = b && b.wall === sl.wall ? zAt(b, y) : null, z0 = zAt(sl, y);
      if (za === null && zb === null) return 0; return ((zb === null ? z0 : zb) - (za === null ? z0 : za)) / (B.pitch * ((za === null || zb === null) ? 1 : 2)); };
    const seen = F.map(f => toward(f.N[0], 0, f.N[1]) > -0.02);
    // Walls, farthest first.
    const wl = dark() ? [60, 66, 80] : [222, 225, 230], m = Math.max(10, big * 0.12), last = F.length - 1;
    F.map((f, k) => ({ f, k, key: Wp(f, f.w / 2, H / 2, 0)[2] })).sort((a, b) => a.key - b.key).forEach(({ f, k }) => {
      const a = k === 0 ? -m : 0, b = k === last ? f.w + m : f.w;
      poly([Wp(f, a, -m * 0.4, 0), Wp(f, b, -m * 0.4, 0), Wp(f, b, H + m, 0), Wp(f, a, H + m, 0)], rgb(wl, 0.93 + 0.1 * lit(f, 0, 1)));
    });
    const Y0 = B.y0, out = explode * (B.dMax * 0.8 + 8), lift = explode * 7;
    // Openings: a darker patch on the wall where the shelf or cabinet goes.
    (B.openings || []).forEach(o => { const k = B.walls.findIndex((w, i) => o.x + o.w / 2 >= w.u0 && (i === B.walls.length - 1 || o.x + o.w / 2 < B.walls[i + 1].u0)), f = F[Math.max(0, k)]; if (!f || !seen[Math.max(0, k)]) return; const lx = o.x - B.walls[Math.max(0, k)].u0;
      poly([Wp(f, lx, Y0 + o.y, 0.05), Wp(f, lx + o.w, Y0 + o.y, 0.05), Wp(f, lx + o.w, Y0 + o.y + o.h, 0.05), Wp(f, lx, Y0 + o.y + o.h, 0.05)], rgb(wl, 0.8)); });
    // Rails and ladder sides sit flat on the wall and show through the gaps, so they go on first: the ladder sides,
    // then each rail as its front face (with the slots) and its top edge.
    const hw = [205, 170, 125], T = B.G.T, zo = explode * 1.5;
    (B.backParts || []).forEach(bp => {
      const f = F[bp.wall]; if (!seen[bp.wall]) return;
      poly(bp.outline.map(([x, y]) => Wp(f, bp.xl + x, Y0 + bp.y0 + y, bp.T + zo)), rgb(c, 0.55));
    });
    B.stiles.forEach(q => {
      const f = F[q.wall]; if (!seen[q.wall]) return; const a = q.x - q.Wd / 2, b = q.x + q.Wd / 2;
      poly([Wp(f, a, Y0 + q.y0, T + zo), Wp(f, b, Y0 + q.y0, T + zo), Wp(f, b, Y0 + q.y1, T + zo), Wp(f, a, Y0 + q.y1, T + zo)], rgb(hw, 0.62));
    });
    B.railParts.forEach(rp => {
      const f = F[rp.wall]; if (!seen[rp.wall]) return;
      const yt = Y0 + rp.y + rp.Wd;
      // 0.5.12 (Ayden: the rail "has no true depth"): its end and its bottom edge too, so it reads as a solid block.
      const yb = Y0 + rp.y, xe = toward(-f.D[0], 0, -f.D[1]) > 0 ? rp.xl : rp.xr;
      poly([Wp(f, xe, yb, 0), Wp(f, xe, yt, 0), Wp(f, xe, yt, T + zo), Wp(f, xe, yb, T + zo)], rgb(hw, 0.58));
      if (sp < 0) poly([Wp(f, rp.xl, yb, 0), Wp(f, rp.xr, yb, 0), Wp(f, rp.xr, yb, T + zo), Wp(f, rp.xl, yb, T + zo)], rgb(hw, 0.5));
      if (sp > 0) poly([Wp(f, rp.xl, yt, 0), Wp(f, rp.xr, yt, 0), Wp(f, rp.xr, yt, T + zo), Wp(f, rp.xl, yt, T + zo)], rgb(hw, 0.9));
      poly(rp.outline.map(([x, y]) => Wp(f, rp.xl + x, Y0 + rp.y + y, T + zo)), rgb(hw, 0.75));
    });
    const box = (x0, x1, y0, y1, zz) => {
      const f = F[0], fr = rgb(c, 0.95), sd = rgb(c, 0.72), tp = rgb(c, 1.08), xs = toward(-1, 0, 0) > 0 ? x0 : x1;
      poly([Wp(f, xs, y0, 0), Wp(f, xs, y1, 0), Wp(f, xs, y1, zz), Wp(f, xs, y0, zz)], sd);
      const ye = sp > 0 ? y1 : y0; poly([Wp(f, x0, ye, 0), Wp(f, x1, ye, 0), Wp(f, x1, ye, zz), Wp(f, x0, ye, zz)], tp);
      poly([Wp(f, x0, y0, zz), Wp(f, x1, y0, zz), Wp(f, x1, y1, zz), Wp(f, x0, y1, zz)], fr);
    };
    const items = B.slats.filter(sl => seen[sl.wall]).map(sl => ({ sl, k: Wp(F[sl.wall], sl.lx + d.t / 2, Y0 + sl.h / 2, out)[2] }));
    let frames = [];
    if (B.frameOn) { const D2 = B.dMax + 0.25, t = d.t, W = d.W; frames = [[0, t, 0, H], [W - t, W, 0, H], [t, W - t, H - t, H], [t, W - t, 0, t]].map(fb => ({ fb, k: Wp(F[0], (fb[0] + fb[1]) / 2, (fb[2] + fb[3]) / 2, 0)[2] - (fb[1] - fb[0] > 20 ? 1e6 : 0), D2 })); }
    [...items, ...frames.filter(q => q.fb[1] - q.fb[0] <= 20)].sort((a, b) => a.k - b.k).forEach(it => {
      if (it.fb) return box(it.fb[0], it.fb[1], it.fb[2], it.fb[3], it.D2);
      const sl = it.sl, f = F[sl.wall], xa = sl.lx, xb = sl.lx + d.t, leftSeen = toward(-f.D[0], 0, -f.D[1]) > 0, xs = leftSeen ? xa : xb;
      const sideB = 0.6 + 0.12 * (leftSeen ? -1 : 1) * (f.D[0] * Lw[0] + f.D[1] * Lw[2]);
      const order = sp > 0 ? sl.pieces : [...sl.pieces].reverse();
      order.forEach(pc => {
        const dy = pc.which === 'top' ? lift : 0, yb = Y0 + pc.y0 + dy;
        poly(pc.outline.map(([px, py]) => Wp(f, xs, yb + px, py + out)), rgb(c, sideB));
        const fr = pc.front, idx = []; for (let j = 0; j < fr.length - 1; j++) idx.push(j);
        if (sp < 0) idx.reverse();
        idx.forEach(j => {
          const [ya, za] = fr[j], [yc, zc] = fr[j + 1], dz = zc - za, dyy = yc - ya, len = Math.hypot(dz, dyy) || 1;
          const gx = across(sl, pc.y0 + (ya + yc) / 2), nl = Math.hypot(1, gx);
          const b = 0.3 + 0.85 * Math.max(0, lit(f, -dz / len / nl, dyy / len / nl, -gx / nl));
          poly([Wp(f, xa, yb + ya, za + out), Wp(f, xb, yb + ya, za + out), Wp(f, xb, yb + yc, zc + out), Wp(f, xa, yb + yc, zc + out)], rgb(c, b));
        });
        const e = sp > 0 ? fr[fr.length - 1] : fr[0], ye = yb + e[0];
        poly([Wp(f, xa, ye, out), Wp(f, xb, ye, out), Wp(f, xb, ye, e[1] + out), Wp(f, xa, ye, e[1] + out)], rgb(c, 0.95));
      });
    });
    frames.filter(q => q.fb[1] - q.fb[0] > 20).forEach(q => box(q.fb[0], q.fb[1], q.fb[2], q.fb[3], q.D2));
  }

  // Front: the wall seen straight on (corners unfolded flat), each slat shaded by its slope, rails dashed, bumps as handles.
  let frontMap = null;
  const rowLetter = y => { const k = B.rows.findIndex(r => Math.abs(r - y) < 1e-3); return k < 0 ? '' : String.fromCharCode(65 + k); };
  function drawFront(ctx, w, h) {
    const d = B.d, c = FIN[st.finish], W = B.Wt, H = d.H, pad = 44, s = Math.max(0.01, Math.min((w - 2 * pad - 30) / W, (h - 2 * pad) / H)), ox = (w - W * s) / 2 + 14, oy = (h - H * s) / 2;
    const X = x => ox + x * s, Y = y => oy + (H - y) * s;
    frontMap = { s, ox, oy, X, Y };
    // Wall, cut off along the ceiling line.
    ctx.fillStyle = dark() ? '#232b3a' : '#e3e7ee'; ctx.beginPath(); ctx.moveTo(X(0), Y(0));
    for (let u = 0; u <= W; u += Math.max(0.5, W / 200)) ctx.lineTo(X(u), Y(B.y0 + B.topAt(Math.min(B.Wt, u))));
    ctx.lineTo(X(W), Y(B.y0 + B.topAt(W))); ctx.lineTo(X(W), Y(0)); ctx.closePath(); ctx.fill();
    if (B.frameOn) { ctx.fillStyle = rgb(c, 0.85); [[0, 0, d.t, H], [W - d.t, 0, d.t, H], [0, H - d.t, W, d.t], [0, 0, W, d.t]].forEach(([x, y, ww, hh]) => ctx.fillRect(X(x), Y(y + hh), ww * s, hh * s)); }
    B.slats.forEach(sl => {
      const z = sl.z, n = z.length, x = X(sl.x), ww = Math.max(1, d.t * s);
      for (let j = 0; j < n - 1; j++) {
        const dz = (z[j + 1] - z[j]) * 2.5, dy = sl.step, len = Math.hypot(dz, dy), b = 0.25 + 0.9 * Math.max(0, (-dz / len) * 0.85 + (dy / len) * 0.53) * (0.7 + 0.3 * (z[j] - B.dMin) / Math.max(0.1, B.dMax - B.dMin));
        const ym = (j + 0.5) * sl.step; if (!sl.segs.some(([a, bb]) => ym >= a && ym <= bb)) continue;
        ctx.fillStyle = rgb(c, b); ctx.fillRect(x, Y(B.y0 + Math.min(sl.h, (j + 1) * sl.step)), ww, sl.step * s + 0.6);
      }
      ctx.fillStyle = dark() ? '#ff8a8a' : '#c62828';
      sl.pieces.forEach(p => { if (p.which === 'bottom') ctx.fillRect(x, Y(B.y0 + p.y1) - 1, ww, 2); });
    });
    (B.openings || []).forEach((o, k) => {
      ctx.strokeStyle = accent(); ctx.lineWidth = k === openSel ? 2.5 : 1.5; ctx.strokeRect(X(o.x), Y(B.y0 + o.y + o.h), o.w * s, o.h * s);
      ctx.fillStyle = accent(); ctx.font = '600 12px IBM Plex Sans, system-ui'; ctx.textAlign = 'center'; ctx.fillText(`Opening ${k + 1}`, X(o.x + o.w / 2), Y(B.y0 + o.y + o.h / 2) - 2);
      ctx.font = '12px IBM Plex Sans, system-ui'; ctx.fillText(`${fmt(o.w)} × ${fmt(o.h)}`, X(o.x + o.w / 2), Y(B.y0 + o.y + o.h / 2) + 14);
    });
    // Corners: dashed lines where the wall folds.
    ctx.font = '12px IBM Plex Sans, system-ui';
    B.walls.forEach((wl, k) => {
      if (!k) return;
      ctx.strokeStyle = dark() ? '#9aa8bf' : '#52637d'; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(wl.u0), Y(H) - 4); ctx.lineTo(X(wl.u0), Y(0) + 20); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = ctx.strokeStyle; ctx.textAlign = 'center'; ctx.fillText(`${wl.corner === 'inside' ? 'Inside' : 'Outside'} corner`, X(wl.u0), Y(0) + 32);
    });
    // Rails (outlined, behind the slats) and ladder sides; rows lettered at the left with the rail's bottom edge.
    ctx.setLineDash([6, 4]); ctx.strokeStyle = dark() ? '#9aa8bf' : '#52637d'; ctx.lineWidth = 1; ctx.fillStyle = ctx.strokeStyle;
    B.railParts.forEach(rp => ctx.strokeRect(X(rp.uL), Y(B.y0 + rp.y + rp.Wd), (rp.uR - rp.uL) * s, rp.Wd * s));
    (B.backParts || []).forEach(bp => { ctx.beginPath(); bp.outline.forEach(([x, y], i) => { const px = X(bp.u0 + bp.xl + x), py = Y(B.y0 + bp.y0 + y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath(); ctx.stroke(); });
    B.stiles.forEach(q => { const u = q.u0 + q.x; ctx.strokeRect(X(u - q.Wd / 2), Y(B.y0 + q.y1), Math.max(1, q.Wd * s), (q.y1 - q.y0) * s); });
    ctx.setLineDash([]); ctx.textAlign = 'right';
    B.rows.forEach((y, k) => { if (B.railParts.some(r => Math.abs(r.y - y) < 1e-3)) ctx.fillText(`${String.fromCharCode(65 + k)}  ${fmt(y + B.y0)}`, X(0) - 8, Y(y + B.y0) + 4); });
    B.panels.forEach((p, i) => {
      const yTop = Y(B.y0 + Math.max(...B.slats.slice(p.from, p.to + 1).map(q => q.h)));
      if (i && B.panels[i - 1].wall === p.wall) { ctx.strokeStyle = accent(); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(p.uL), yTop - 14); ctx.lineTo(X(p.uL), Y(0) + 14); ctx.stroke(); }
      ctx.fillStyle = accent(); ctx.textAlign = 'center'; ctx.fillText(`Panel ${p.num}`, X((p.uL + p.uR) / 2), yTop - 8);
    });
    d.bumps.forEach((b, i) => {
      const cx = X(B.x0 + b.x * B.Wa), cyy = Y(B.y0 + b.y * B.Hi), R = Math.max(2, b.r * B.Hi * s), col = accent();
      ctx.strokeStyle = col; ctx.lineWidth = i === bumpSel ? 2.5 : 1.5; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(cx, cyy, R, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cyy, 7, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 11px system-ui'; ctx.fillText(b.h > 0 ? '+' : '−', cx, cyy + 4.5);
    });
  }
  function bumpAt(mx, my) {
    const d = B.d, m = frontMap; if (!m) return -1;
    return d.bumps.findIndex(b => Math.hypot(m.X(B.x0 + b.x * B.Wa) - mx, m.Y(B.y0 + b.y * B.Hi) - my) < 12);
  }
  let openSel = -1;
  const toIn = (mx, my) => { const m = frontMap; return { x: (mx - m.ox) / m.s, y: B.d.H - (my - m.oy) / m.s - B.y0 }; };
  const openAt = (mx, my) => { if (!frontMap) return -1; const p = toIn(mx, my); return (B.openings || []).findIndex(o => p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h); };
  function toArt(mx, my) { const d = B.d, m = frontMap; return { x: ((mx - m.ox) / m.s - B.x0) / B.Wa, y: (d.H - (my - m.oy) / m.s - B.y0) / B.Hi }; }

  // Slat: the picked slat's pieces to scale, with its rail below.
  function drawSlat(ctx, w, h) {
    const d = B.d, sl = B.slats[slatSel], pieces = sl.pieces, mine = B.railParts.filter(r => r.panel === sl.panel && r.run.includes(sl.i));
    const rails = [mine[0], B.stiles.find(q => q.panel === sl.panel)].filter(Boolean);
    $('#slat-lab').textContent = `Slat ${sl.num} of ${B.slats.length} · Panel ${sl.panel}`;
    const totalL = Math.max(...pieces.map(p => p.L), ...rails.map(r => r.L)), rowsH = pieces.reduce((t, p) => t + p.Wd + 3, 0) + rails.reduce((t, r) => t + r.Wd + 6, 0);
    const s = Math.min((w - 200) / totalL, (h - 150) / rowsH), ox = 60; let oy = 100;
    const ink = dark() ? '#e7ecf5' : '#152033', mut = dark() ? '#9aa8bf' : '#4d5b70', c = FIN[st.finish];
    ctx.font = '12px IBM Plex Sans, system-ui'; ctx.lineWidth = 1.5;
    const part = (p, label, tone) => {
      const top = oy + p.Wd * s;
      ctx.beginPath(); p.outline.forEach(([x, y], i) => { const X = ox + x * s, Y = top - y * s; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.closePath();
      ctx.fillStyle = p.kind ? 'rgb(205,170,125)' : rgb(c, 1.05); ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = tone; ctx.stroke();
      // Pockets and laps, cut from one face, dashed.
      const pk = p.kind === 'rail' ? WW.railPockets(B, p) : p.kind === 'stile' ? p.pockets : [];
      ctx.setLineDash([4, 3]); ctx.lineWidth = 1; pk.forEach(q => ctx.strokeRect(ox + q.x * s, top - (q.y + q.h) * s, q.w * s, q.h * s)); ctx.setLineDash([]); ctx.lineWidth = 1.5;
      ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.font = '600 13px IBM Plex Sans, system-ui'; ctx.fillText(label, ox, oy - 26); ctx.font = '12px IBM Plex Sans, system-ui';
      // Length dimension.
      ctx.strokeStyle = mut; ctx.fillStyle = mut; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ox, oy - 12); ctx.lineTo(ox + p.L * s, oy - 12); ctx.stroke();
      [ox, ox + p.L * s].forEach(X => { ctx.beginPath(); ctx.moveTo(X, oy - 16); ctx.lineTo(X, oy - 8); ctx.stroke(); });
      ctx.textAlign = 'center'; ctx.fillText(fmt(p.L), ox + p.L * s / 2, oy - 15);
      ctx.textAlign = 'left'; ctx.fillText(fmt(p.Wd) + ' deep', ox + p.L * s + 8, top - p.Wd * s / 2 + 4); ctx.lineWidth = 1.5;
      oy = top + 3 * s + 36;
    };
    pieces.forEach(p => part(p, p.name + ' — wall edge at the bottom', ink));
    rails.forEach(r => part({ ...r, kind: r.rail ? 'rail' : 'stile' }, r.rail ? `${r.name}: hardwood rail seen from the front, ${fmt(r.T)} thick. Slots through from the top, hook pockets (dashed) cut ${fmt(B.G.pk)} into its back` : `${r.name}: ladder side, ${fmt(r.T)} thick. Its laps (dashed) take rails ${r.rails.join(', ')}`, mut));
  }

  function drawSheets() {
    const d = B.d, n = nest(), ink = dark() ? '#e7ecf5' : '#152033';
    const one = (sh, title) => {
      const parts = sh.placed.map(p => `<path d="M${p.pts.map(q => `${q[0].toFixed(2)},${(sh.W - q[1]).toFixed(2)}`).join('L')}Z" fill="${/^Rail|^Side|^Frame|^Back/.test(p.name) ? '#cdaa7d' : '#e8d3b0'}" fill-opacity=".8" stroke="${ink}" stroke-width=".18"/><text x="${p.cx.toFixed(2)}" y="${(sh.W - p.cy).toFixed(2)}" font-size="1.6" text-anchor="middle" fill="${ink}">${p.name.replace('Slat ', '').replace('Rail ', 'R')}</text>`).join('');
      return `<div class="sh"><header>${title} ${sh.num}<span>${sh.placed.length} parts · ${Math.round(sh.yield * 100)}% used</span></header><svg viewBox="-0.5 -0.5 ${sh.L + 1} ${sh.W + 1}"><rect width="${sh.L}" height="${sh.W}" fill="none" stroke="${ink}" stroke-width=".3"/>${parts}</svg></div>`;
    };
    $('#sheets').innerHTML = n.sheets.map(sh => one(sh, 'Sheet')).join('') + n.boards.map(sh => one(sh, `${esc(d.rail.name)} ${fmt(d.rail.T)} board`)).join('') + n.backs.map(sh => one(sh, `${esc(d.backMat.name)} back sheet`)).join('');
  }

  /* ---------- Pointer ---------- */
  let drag = null;
  cv.addEventListener('pointerdown', e => {
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (isCarved()) {
      if (!carveMap) return;
      if (tool !== 'middle') { const p = brushPt(mx, my); if (!p) return; strokeStart(p, e, 'look'); drag = { kind: 'brush' }; cv.setPointerCapture(e.pointerId); return; }
      if (st.view !== 'panels' || !hasMiddle(cset())) return;
      drag = { kind: 'middle' }; cv.setPointerCapture(e.pointerId); moveMiddle(mx, my); return;
    }
    if (st.view === '3d') { drag = { kind: 'orbit', x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch }; cv.setPointerCapture(e.pointerId); return; }
    if (st.view !== 'front' || e.button === 2) return;
    let i = bumpAt(mx, my);
    const oi = i < 0 ? openAt(mx, my) : -1;
    if (oi >= 0) { const o = cur().openings[oi], p = toIn(mx, my); openSel = oi; drag = { kind: 'open', i: oi, dx: p.x - o.x, dy: p.y - o.y }; cv.setPointerCapture(e.pointerId); draw(); return; }
    if (i < 0) {
      const a = toArt(mx, my); if (a.x < 0 || a.x > 1 || a.y < 0 || a.y > 1) return;
      change(d => { d.bumps.push({ x: a.x, y: a.y, r: 0.16, h: e.shiftKey ? -0.55 : 0.55 }); }); i = cur().bumps.length - 1;
    }
    bumpSel = i; drag = { kind: 'bump', i }; cv.setPointerCapture(e.pointerId); draw();
  });
  // Which way the brush works right now: Shift flips raise and lower.
  function brushKind(e) { let k = tool[0], sgn = tool[1] === '+' ? 1 : -1; if (k === 'm') return { k, s: 1 }; if (e && e.shiftKey) sgn = -sgn; return { k, s: sgn }; }
  const brushLabel = e => { const b = brushKind(e); return b.k === 'm' ? 'Push grooves' : b.k === 'h' ? (b.s > 0 ? 'Raise' : 'Lower') : (b.s > 0 ? 'Bolder grooves' : 'Fainter grooves'); };
  // A stroke is one path: points are added as the cursor moves (every move the browser saw, not just one per frame).
  function brushPt(mx, my) {
    const d = cur(), m = carveMap; if (!m) return null; const x = (mx - m.ox) / (m.s * d.W), y = 1 - (my - m.oy) / (m.s * d.H);
    return x < -0.1 || x > 1.1 || y < -0.1 || y > 1.1 ? null : [Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000];
  }
  /* Brush pressure is steady: every pass along the wall raises or lowers it by the same amount however fast the hand
     moves (Gentle, Medium, Strong), and going over a spot again adds another pass. Holding still builds up slowly.
     A pen's pressure scales it. Dabs are laid every fifth of the brush; seven overlapping dabs make one pass.
     Shared by the Look and Sculpt views. */
  // Pressure 1-100%: 50% is about 3/8" a pass in the middle of the brush (two passes reach the default Highest / Deepest), 100% over an inch, 10% a few hundredths.
  function brushP() { return st.brushP || ({ 1: 30, 2: 50, 3: 80 })[st.brushA || 2]; }
  const passOf = (pr, c) => c.bdepth / 2 * 0.75 * Math.pow(pr / 50, 1.6);   // 50%: three quarters of the way up (or down) in one pass
  const live = { on: false };
  // A pen's own pressure scales the slider (a mouse reads as half way, so it changes nothing).
  const penPr = e => e && e.pointerType === 'pen' && e.pressure > 0 ? Math.max(0.2, Math.min(2, e.pressure * 2)) : 1;
  function strokeStart(p, e, where) {
    const d = cur(), c = cset(d), b = brushKind(e);
    if (where === 'look' && carveImg.sig !== carveSig(d, ccarve(d), carveImg.can ? carveImg.can.width : 0, carveImg.can ? carveImg.can.height : 0)) { lastChange = 0; draw(); }
    const G = c.sculpt.length ? CV.makeCarve(d.W, d.H, ccarve(d)).sg : CV.newGrid(d.W, d.H, c.T, c.bdepth), q = { p: [], r: brushR, k: b.k, s: b.s };
    if (b.k === 'h') q.to = c.bdepth / 2;      // Raise flattens out at the face, Lower at the bottom of Shape depth
    d.carve = { ...c, sculpt: [...c.sculpt, q] };
    G.hit = false; Object.assign(live, { on: true, G, q, where, at: p, pr: penPr(e), last: null, t: performance.now() - 16, warned: false }); brushing = true;
    liveTick();
  }
  /* Push: each new point drags the grooves by the step from the point before, times the stored amount (the same sum
     the saved stroke replays). Pressure 50% moves them about a fifth of the way the brush goes, 100% at most 0.4 of it: harder pushes pile the grooves into bends tighter than the bit. */
  const pushF = pr => Math.max(1, Math.min(32, Math.round(Math.min(0.4, 0.22 * Math.pow(brushP() / 50, 0.8) * pr) * 35))) / 35;
  function pushLast(G, q, W, H) { const a = q.p[q.p.length - 1], b = q.p[q.p.length - 2]; return b ? G.push(a[0] * W, a[1] * H, q.r, (a[0] - b[0]) * W * a[2], (a[1] - b[1]) * H * a[2]) : null; }
  function liveTick() {
    if (!live.on) return;
    const now = performance.now(), dt = Math.min(0.1, Math.max(0.004, (now - live.t) / 1000)); live.t = now;
    const d = cur(), q = live.q, W = d.W, H = d.H, R = q.r, step = R / 5, pass = passOf(brushP(), ccarve(d)) * (q.k === 'd' ? 1.3 : 1) * live.pr, P = [live.at[0] * W, live.at[1] * H], L = live.last;
    let bb = null; const add = (x, y, m) => { const r = q.k === 'm' ? pushLast(live.G, q, W, H) : live.G.dab(x, y, R, q.k, q.s, m, q.to); if (!r) return; bb = bb ? [Math.min(bb[0], r[0]), Math.min(bb[1], r[1]), Math.max(bb[2], r[2]), Math.max(bb[3], r[3])] : r; };
    const r4 = v => Math.round(v * 10000) / 10000, dist = L ? Math.hypot(P[0] - L[0], P[1] - L[1]) : 0, per = q.k === 'm' ? pushF(live.pr) : pass / 7, hold = pass * 0.6 * dt;
    if (!L) { q.p.push([r4(P[0] / W), r4(P[1] / H), per]); add(P[0], P[1], per); live.last = P; }
    else if (dist >= step) {
      const n = Math.floor(dist / step);
      for (let k = 1; k <= n; k++) { const x = L[0] + (P[0] - L[0]) * k * step / dist, y = L[1] + (P[1] - L[1]) * k * step / dist; q.p.push([r4(x / W), r4(y / H), per]); add(x, y, per); live.last = [x, y]; }
    } else if (q.k !== 'm') { const v = q.p[q.p.length - 1]; v[2] = Math.round((v[2] + hold) * 10000) / 10000; add(v[0] * W, v[1] * H, hold); }
    if (!bb) return requestAnimationFrame(liveTick);
    const C = CV.makeCarve(W, H, { ...ccarve(d), _sg: live.G });
    if (live.where === 'sculpt' && sculpt) { sculpt.update(C, bb, true, q.k === 'm'); sculpt.cursor(live.at, R, true); sculpt.now(); }
    else { patchRect(C, bb); draw(); }
    if (live.G.hit && !live.warned) { live.warned = true; const c = cset(d); toast(`That's as far as the wood goes: the high and low spots can be ${fmt(c.T - 0.5)} apart in ${fmt(c.T)} wood (1/2" stays behind). Thicker wood is under Wood and machine.`); }
    requestAnimationFrame(liveTick);
  }
  function strokeEnd() {
    if (!live.on) return; live.on = false; brushing = false;
    const d = cur(); d.carve = cset(d); CP = null; store.save(); refreshFacts(); renderDesigns();
    if (live.where === 'sculpt' && sculpt) sculpt.mark(carveSig(d, ccarve(d), 0, 0)); else { carveImg.sig = ''; lastChange = 0; requestAnimationFrame(draw); }
  }
  function moveMiddle(mx, my) {
    const d = cur(), m = carveMap, x = (mx - m.ox) / (m.s * d.W), y = 1 - (my - m.oy) / (m.s * d.H);
    change(q => { q.carve = { ...cset(q), cx: Math.round(Math.max(-0.2, Math.min(1.2, x)) * 1000) / 1000, cy: Math.round(Math.max(-0.2, Math.min(1.2, y)) * 1000) / 1000 }; });
  }
  cv.addEventListener('pointermove', e => {
    if (isCarved() && tool !== 'middle' && !drag) { const r = cv.getBoundingClientRect(); hover = { x: e.clientX - r.left, y: e.clientY - r.top, ev: { shiftKey: e.shiftKey, altKey: e.altKey } }; requestAnimationFrame(draw); }
    if (!drag) return;
    if (drag.kind === 'middle') { const r = cv.getBoundingClientRect(); moveMiddle(e.clientX - r.left, e.clientY - r.top); return; }
    if (drag.kind === 'brush') { const r = cv.getBoundingClientRect(); hover = { x: e.clientX - r.left, y: e.clientY - r.top, ev: e }; const p = brushPt(hover.x, hover.y); if (p) live.at = p; live.pr = penPr(e); return; }
    if (drag.kind === 'orbit') { cam.yaw = Math.max(-1.3, Math.min(1.3, drag.yaw + (e.clientX - drag.x) * 0.006)); cam.pitch = Math.max(-0.6, Math.min(0.9, drag.pitch + (e.clientY - drag.y) * 0.005)); requestAnimationFrame(draw); return; }
    const r = cv.getBoundingClientRect();
    if (drag.kind === 'open') { const p = toIn(e.clientX - r.left, e.clientY - r.top); change(d => { const o = d.openings[drag.i]; if (o) { o.x = Math.max(0, Math.round((p.x - drag.dx) * 4) / 4); o.y = Math.max(0, Math.round((p.y - drag.dy) * 4) / 4); } }); return; }
    const a = toArt(e.clientX - r.left, e.clientY - r.top);
    change(d => { const b = d.bumps[drag.i]; if (b) { b.x = Math.max(-0.1, Math.min(1.1, a.x)); b.y = Math.max(-0.1, Math.min(1.1, a.y)); } });
  });
  cv.addEventListener('pointerleave', () => { if (hover) { hover = null; draw(); } });
  const end = () => { if (drag && drag.kind === 'brush') strokeEnd(); if (drag && drag.kind === 'middle') { refreshFacts(); renderDesigns(); } if (drag && drag.kind === 'bump') renderStyles(); if (drag && drag.kind === 'open') renderInputs(); drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('dblclick', () => { if (st.view === '3d') { cam = { yaw: homeYaw(), pitch: 0.1, zoom: 1 }; draw(); } });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    if (isCarved()) { if (tool !== 'middle') { brushR = Math.max(2, Math.min(35, brushR + (e.deltaY < 0 ? 1 : -1))); $('#c-brush').value = brushR; $('#c-brush-v').textContent = fmt(brushR); draw(); } return; }
    if (st.view === '3d') { cam.zoom = Math.max(0.4, Math.min(4, cam.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); draw(); return; }
    if (st.view !== 'front') return;
    const r = cv.getBoundingClientRect(), i = bumpAt(e.clientX - r.left, e.clientY - r.top) >= 0 ? bumpAt(e.clientX - r.left, e.clientY - r.top) : bumpSel;
    if (i < 0 || !cur().bumps[i]) return;
    change(d => { const b = d.bumps[i]; if (e.altKey) b.h = Math.max(-1, Math.min(1, b.h + (e.deltaY < 0 ? 0.1 : -0.1))); else b.r = Math.max(0.04, Math.min(0.8, b.r * (e.deltaY < 0 ? 1.1 : 0.9))); });
  }, { passive: false });
  cv.addEventListener('contextmenu', e => {
    if (st.view !== 'front') return; e.preventDefault();
    const r = cv.getBoundingClientRect(), i = bumpAt(e.clientX - r.left, e.clientY - r.top);
    if (i >= 0) { change(d => { d.bumps.splice(i, 1); }); bumpSel = -1; renderStyles(); }
  });
  document.addEventListener('keydown', e => {
    if (e.target.matches('input')) return;
    if (isCarved() && (e.key === '[' || e.key === ']')) { brushR = Math.max(2, Math.min(35, brushR + (e.key === ']' ? 2 : -2))); renderCarve(); draw(); return; }
    if (isCarved() && (e.key === 'Shift' || e.key === 'Alt') && hover) { hover.ev = { shiftKey: e.shiftKey, altKey: e.altKey }; draw(); }
    if (st.view === 'front' && (e.key === 'Delete' || e.key === 'Backspace') && openSel >= 0 && cur().openings[openSel]) { change(d => { d.openings.splice(openSel, 1); }); openSel = -1; renderInputs(); return; }
    if (st.view === 'front' && (e.key === 'Delete' || e.key === 'Backspace') && bumpSel >= 0) { change(d => { d.bumps.splice(bumpSel, 1); }); bumpSel = -1; renderStyles(); }
    if (st.view === 'slat' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { slatSel = (slatSel + (e.key === 'ArrowRight' ? 1 : -1) + B.slats.length) % B.slats.length; draw(); }
  });
  $('#slat-prev').addEventListener('click', () => { slatSel = (slatSel - 1 + B.slats.length) % B.slats.length; draw(); });
  $('#slat-next').addEventListener('click', () => { slatSel = (slatSel + 1) % B.slats.length; draw(); });
  document.addEventListener('keyup', e => { if (isCarved() && (e.key === 'Shift' || e.key === 'Alt') && hover) { hover.ev = { shiftKey: e.shiftKey, altKey: e.altKey }; draw(); } });
  new ResizeObserver(() => draw()).observe(stage);

  /* ---------- Designs ---------- */
  function renderDesigns() {
    $('#designs').innerHTML = mine().map(d => `<div class="dz${d.id === cur().id ? ' on' : ''}" data-id="${d.id}"><canvas width="34" height="34"></canvas><div><b>${esc(d.name)}</b><small>${isCarved(d) ? 'Carved · ' : ''}${fmt(d.W)} × ${fmt(d.H)}</small></div></div>`).join('');
    $$('#designs .dz').forEach(el => thumb(el.querySelector('canvas'), st.designs.find(d => d.id === el.dataset.id)));
  }
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  $('#designs').addEventListener('click', e => { const el = e.target.closest('.dz'); if (!el) return; st.cur = el.dataset.id; bumpSel = -1; slatSel = 0; renderInputs(); rebuild(true); });
  $('#new').addEventListener('click', () => { const d = ONLY ? fresh() : { ...WW.normalize({ name: 'New wave wall', seed: (Math.random() * 1e6) | 0 }), id: uid() }; st.designs.push(d); st.cur = d.id; renderInputs(); rebuild(true); });
  // Inside Cabinet Designer (Carve tab): hang this slat design on a wall of the open job. Cabinet Designer asks which
  // room and wall and keeps its own copy of the design.
  const inCD = ONLY && window.parent !== window;
  if (inCD) $('#to-job').hidden = false;
  $('#to-job').addEventListener('click', () => {
    if (!inCD) return;
    const d = cur(); if (isCarved(d)) { toast('Carved walls go to VCarve. Slat walls can be added to the job.', true); return; }
    window.parent.postMessage({ wwAdd: { name: d.name || 'Wave Wall', design: JSON.parse(JSON.stringify(d)), finish: st.finish || 'oak' } }, '*');
    toast('Pick the room and wall in Cabinet Designer.');
  });
  $('#copy').addEventListener('click', () => { const d = { ...JSON.parse(JSON.stringify(cur())), id: uid() }; d.name += ' copy'; st.designs.push(d); st.cur = d.id; renderInputs(); rebuild(true); });
  $('#del').addEventListener('click', () => {
    if (mine().length < 2) { toast('Keep at least one design.', true); return; }
    if (!confirm(`Delete "${cur().name}"?`)) return;
    st.designs = st.designs.filter(d => d.id !== cur().id); st.cur = mine()[0].id; renderInputs(); rebuild(true);
  });

  /* ---------- Files ---------- */
  function toast(msg, err) { const t = $('#toast'); t.textContent = msg; t.classList.toggle('err', !!err); clearTimeout(toast.t); toast.t = setTimeout(() => { t.textContent = ''; }, 6000); }
  const safe = () => (cur().name.replace(/[^\w &-]/g, '').trim() || 'Wave wall');
  async function saveOver(file, folder) {
    try { await Hub.files.mkdir(folder); } catch (e) { /* already there */ }
    const got = await Hub.files.upload([file], folder), up = Array.isArray(got) ? got[0] : (got && got.files ? got.files[0] : got);
    if (!up || !up.path || !up.name || up.name === file.name) return;
    const want = up.path.slice(0, up.path.length - up.name.length) + file.name;
    await Hub.files.delete(want).catch(() => {}); await Hub.files.rename(up.path, want);
  }
  function download(name, blob) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 3000); }
  $('#send-cnc').addEventListener('click', async () => {
    const file = WW.cncPartFile(B), name = `${safe()} parts.json`, text = JSON.stringify(file, null, 1);
    if (!inHub()) { download(name, new Blob([text], { type: 'application/json' })); toast('Part file downloaded. Open it in CNC Cutlist.'); return; }
    try { await Hub.files.mkdir('CNC').catch(() => {}); await saveOver(new File([text], name, { type: 'application/json' }), `CNC/${safe()}`); toast(`Saved ${file.parts.length} parts to Files › CNC › ${safe()}. Open CNC Cutlist to nest and cut.`); }
    catch (e) { toast('Could not save: ' + e.message, true); }
  });
  $('#save-stl').addEventListener('click', async () => {
    const d = cur(), c = ccarve(d), P = cplan(), btn = $('#save-stl');
    btn.disabled = true; toast(`Making ${P.panels.length} 3D model${P.panels.length > 1 ? 's' : ''}…`);
    await new Promise(r => setTimeout(r, 40));
    try {
      const files = P.panels.map(p => ({ name: `${safe()} ${p.name}.stl`, data: new Uint8Array(CV.stlPanel(d.W, d.H, c, p)) }));
      const info = { name: d.name, W: d.W, H: d.H, carve: c, code: CV.encodeDesign({ v: 1, name: d.name, W: d.W, H: d.H, carve: c }), panels: P.panels, units: 'inches' };
      files.push({ name: `${safe()} design.json`, data: new TextEncoder().encode(JSON.stringify(info, null, 1)) });
      if (!inHub()) { download(`${safe()} VCarve.zip`, new Blob([CV.zip(files)], { type: 'application/zip' })); toast('Downloaded the panels as one zip. Open each STL in VCarve (see the build sheet).'); return; }
      await Hub.files.mkdir('Wave Wall').catch(() => {});
      for (const f of files) await saveOver(new File([f.data], f.name, { type: f.name.endsWith('.stl') ? 'model/stl' : 'application/json' }), `Wave Wall/${safe()}`);
      toast(`Saved ${P.panels.length} panel model${P.panels.length > 1 ? 's' : ''} to Files › Wave Wall › ${safe()}. Open them in VCarve.`);
    } catch (e) { toast('Could not save: ' + e.message, true); }
    finally { btn.disabled = false; }
  });
  $('#picture').addEventListener('click', () => {
    if ((st.view === 'room' && room) || (isCarved() && st.view === 'sculpt' && sculpt)) {
      fetch((st.view === 'room' ? room : sculpt).snapshot()).then(r => r.blob()).then(async blob => { const name = `${safe()} 3D.png`; if (!inHub()) { download(name, blob); return; }
        try { await saveOver(new File([blob], name, { type: 'image/png' }), 'Wave Wall'); toast('Picture saved to Files › Wave Wall.'); } catch (e) { toast('Could not save: ' + e.message, true); } });
      return;
    }
    const pv = isCarved() ? 'look' : '3d', was = st.view; if (was !== pv) { st.view = pv; lastChange = 0; draw(); }
    cv.toBlob(async blob => {
      if (was !== pv) { st.view = was; draw(); }
      const name = `${safe()}.png`;
      if (!inHub()) { download(name, blob); return; }
      try { await saveOver(new File([blob], name, { type: 'image/png' }), 'Wave Wall'); toast('Picture saved to Files › Wave Wall.'); } catch (e) { toast('Could not save: ' + e.message, true); }
    });
  });

  /* ---------- Build sheet (print) ---------- */
  $('#print').addEventListener('click', () => { $('#print-page').innerHTML = isCarved() ? carvedSheet() : buildSheet(); setTimeout(() => window.print(), 60); });
  function buildSheet() {
    const d = B.d, n = nest(), W = B.Wt, H = d.H, m = 6, sw = W + 2 * m + 10, sh = H + 2 * m + 12;
    const X = x => x + m + 10, Y = y => H - y + m + 4;
    let svg = `<svg viewBox="0 0 ${sw} ${sh}" font-family="IBM Plex Sans, Arial">`;
    if (B.frameOn) svg += `<rect x="${X(0)}" y="${Y(H)}" width="${W}" height="${H}" fill="#eee" stroke="#000" stroke-width=".25"/>`;
    const fs = Math.max(0.55, Math.min(1.4, B.pitch * 0.9));
    B.slats.forEach(sl => {
      sl.segs.forEach(([a, b]) => { svg += `<rect x="${X(sl.x)}" y="${Y(B.y0 + b)}" width="${d.t}" height="${b - a}" fill="#e9cfa6" stroke="#8a6a3c" stroke-width=".03"/>`; });
      sl.pieces.forEach(p => { if (p.which === 'bottom') svg += `<line x1="${X(sl.x)}" x2="${X(sl.x + d.t)}" y1="${Y(B.y0 + p.y1)}" y2="${Y(B.y0 + p.y1)}" stroke="#c00" stroke-width=".25"/>`; });
      svg += `<text x="${X(sl.x + d.t / 2)}" y="${Y(0) + 1.4 + fs}" font-size="${fs}" text-anchor="middle">${sl.num}</text>`;
    });
    B.railParts.forEach(rp => { svg += `<rect x="${X(rp.uL)}" y="${Y(B.y0 + rp.y + rp.Wd)}" width="${rp.uR - rp.uL}" height="${rp.Wd}" fill="none" stroke="#555" stroke-width=".3" stroke-dasharray="1.2 .8"/>`; });
    B.stiles.forEach(q => { svg += `<rect x="${X(q.u0 + q.x - q.Wd / 2)}" y="${Y(B.y0 + q.y1)}" width="${q.Wd}" height="${q.y1 - q.y0}" fill="none" stroke="#555" stroke-width=".2" stroke-dasharray=".8 .6"/>`; });
    B.rows.forEach((y, k) => { if (B.railParts.some(r => Math.abs(r.y - y) < 1e-3)) svg += `<text x="${X(0) - 3}" y="${Y(y + B.y0) + 0.6}" font-size="1.8" text-anchor="end" fill="#333">${String.fromCharCode(65 + k)}</text>`; });
    (B.openings || []).forEach((o, k) => { svg += `<rect x="${X(o.x)}" y="${Y(B.y0 + o.y + o.h)}" width="${o.w}" height="${o.h}" fill="#fff" stroke="#000" stroke-width=".4"/><text x="${X(o.x + o.w / 2)}" y="${Y(B.y0 + o.y + o.h / 2)}" font-size="2" text-anchor="middle">Opening ${k + 1}: ${fmt(o.w)} × ${fmt(o.h)}, ${fmt(o.x)} from left, ${fmt(o.y + B.y0)} up</text>`; });
    B.walls.forEach((wl, k) => { if (k) svg += `<line x1="${X(wl.u0)}" x2="${X(wl.u0)}" y1="${Y(H) - 1}" y2="${Y(0) + 4.5}" stroke="#000" stroke-width=".3" stroke-dasharray=".6 .6"/><text x="${X(wl.u0)}" y="${Y(0) + 6.5}" font-size="1.6" text-anchor="middle">${wl.corner === 'inside' ? 'Inside' : 'Outside'} corner</text>`; });
    B.panels.forEach(p => { const top = Math.max(...B.slats.slice(p.from, p.to + 1).map(q => q.h)) + B.y0; svg += `<rect x="${X(p.uL)}" y="${Y(top) - 0.4}" width="${p.uR - p.uL}" height="${top + 0.8}" fill="none" stroke="#000" stroke-width=".4"/><text x="${X((p.uL + p.uR) / 2)}" y="${Y(top) - 1.5}" font-size="2.2" text-anchor="middle" fill="#000" font-weight="700">Panel ${p.num}</text>`; });
    svg += '</svg>';
    const split = B.slats.some(s => s.seam === 'puzzle' || s.seam === 'butt'), stack = B.slats.some(s => s.seam === 'stack'), multi = B.walls.length > 1, G = B.G, ladder = B.stiles.length > 0, SB = d.back === 'sheet';
    (B.backParts || []).forEach(bp => { svg = svg.replace('</svg>', `<path d="M${bp.outline.map(([x, y]) => `${X(bp.u0 + bp.xl + x).toFixed(2)},${Y(B.y0 + bp.y0 + y).toFixed(2)}`).join('L')}Z" fill="none" stroke="#555" stroke-width=".3" stroke-dasharray="1.2 .8"/></svg>`); });
    const railRows = B.railParts.map(rp => `<tr><td>${rp.name}</td><td>${fmt(rp.y + B.y0)}</td><td>${fmt(rp.L)}</td><td>${multi ? `Wall ${rp.wall + 1}, ` : ''}${fmt(rp.xl)} from the left${multi ? " end of that wall" : ""}</td></tr>`).join('');
    const panelRows = B.panels.map(p => `<tr><td>Panel ${p.num}</td><td>Slats ${p.from + 1} to ${p.to + 1}</td><td>${multi ? `Wall ${p.wall + 1}, ` : ''}${fmt(p.left)} to ${fmt(p.right)} from its left end</td></tr>`).join('');
    const size = multi ? `${B.walls.map(w => fmt(w.w)).join(' + ')} wide on ${B.walls.length} walls` : `${fmt(d.W)} wide`;
    return `<div class="pp"><h1>${esc(d.name)} — build sheet</h1><div class="sub">${size} × ${fmt(H)} tall${d.top !== 'flat' ? ` (${{ peak: 'peaked', curve: 'curved', slope: 'sloped' }[d.top]} top, low end ${fmt(B.Hlow + B.y0)})` : ''} · ${B.slats.length} slats ${fmt(d.t)} thick · ${fmt(B.dMin)} to ${fmt(B.dMax)} deep · ${B.panels.length} panels · ${n.sheets.length} sheets of ${esc(d.mat.name)}</div>${svg}<div class="sub">Seen from the front${multi ? ', walls unfolded flat' : ''}. Slat numbers along the bottom, ${SB ? 'backs dashed' : 'rails and ladder sides dashed, rails lettered'}${(B.openings || []).length ? ', openings boxed' : ''}, panels outlined${split || stack ? ', red marks where a tall slat is joined' : ''}.</div></div>
    <div class="pp"><h1>How to put it up</h1><div class="cols"><div><ol>
      ${SB ? `<li>Cut everything from the part file in CNC Cutlist. Slats come from ${esc(d.mat.name)} sheets, each panel's back from ${esc(d.backMat.name)} (front face up; the tab slots and any openings cut through). Slats are numbered from the left; backs are named by panel (Back 2, or Back 2a and 2b when a back is cut in bands).</li>
      <li><b>Build each panel flat on the bench.</b> Lay its back face up. Put glue in the slots, then press each slat's tabs into its slots in number order, flat edge down. ${stack ? 'Tall slats come in two pieces: set the bottom piece, then the top piece right against it. ' : ''}Let the glue set.</li>
      <li>Hang each panel: screw through the back into the studs, in the gaps between slats (pre-drill, washer-head screws), or hang it on a French cleat. Panels butt end to end, panel 1 on the left.</li>
      ${multi ? '<li>At an inside corner the next wall\'s first slat sits a slat depth out from the corner so the two sets clear each other. At an outside corner both walls run right to the corner.</li>' : ''}` : `      <li>Cut everything from the part file in CNC Cutlist. Slats come from ${esc(d.mat.name)} sheets; rails and ladder sides from ${fmt(G.T)} ${esc(d.rail.name)} boards. <b>Rails are cut back face up</b> (the face that goes on the wall, where the hook pockets are); ladder sides front face up. Each label has the part's name: slats are numbered from the left, rails lettered from the bottom with their panel number (B2 is the second rail up in panel 2), ladder sides named by panel (Side 2a).</li>
      ${ladder ? `<li><b>Build each panel's ladder on the floor.</b> Lay its rails face down in letter order, A at the bottom, pockets up. Drop the ladder sides into the laps across their backs; each lap only fits its own rail, so every rail ends up at its right height. Glue and pin each crossing.</li>` : ''}
      ${B.frameOn ? '<li>Put up the frame: sides plumb, top and bottom level. The rails fit between the sides.</li>' : ''}
      <li>${ladder ? 'Stand panel 1\'s ladder on the wall where the art goes, level rail A, and screw every rail into every stud' : 'Snap a level line for the bottom of the art' + (multi ? ' on every wall, at the same height' : '') + '. Measure each rail\'s bottom edge up from it (table below) and screw it into every stud'}, about ${fmt(0.75)} up from the rail's bottom edge, under the pockets, with 3" screws, drill straight on. The next panel butts against it, rail ends lined up.</li>
      ${multi ? '<li>At an inside corner the next wall\'s first slat sits a slat depth out from the corner so the two sets clear each other. At an outside corner both walls run right to the corner.</li>' : ''}
      <li><b>Hang the slats in number order: lift, push, drop.</b> Hold the slat about ${fmt(G.lift)} high, push its back edge to the wall so the hooks go through the slots in the rails, and let go. It drops into the pockets behind the rails and is locked: pulled straight out, the hooks catch. It only comes off lifted first. For homes with kids and commercial jobs, put a bead of construction adhesive in each pocket before hanging and it can't be lifted either.</li>
      ${stack ? '<li><b>Tall slats come in two pieces.</b> Hang the bottom piece first, then hang the top piece right above it the same way; it comes down onto the bottom piece. The seams take turns so they don\'t line up.</li>' : ''}
`}
      ${split ? '<li><b>Join the tall slats on the bench first.</b> Each comes in a bottom and a top piece. Lay both flat on the bench, put glue in the socket, and press the round knob of the bottom piece down into the socket of the top piece. They line up by themselves. Let the glue set, then hang it as one slat.</li>' : ''}
      <li>Nothing needs edge drilling: every slot and pocket is cut from the face that is up on the CNC.</li>
    </ol></div><div>
      ${SB ? '' : '<h2>Rails</h2>'}<table${SB ? ' hidden' : ''}><tr><th>Rail</th><th>Bottom edge from bottom of art</th><th>Length</th><th>Starts</th></tr>${railRows}</table>
      <h2>Panels</h2><table><tr><th>Panel</th><th>Slats</th><th>Where</th></tr>${panelRows}</table>
      <h2>Cut</h2><table><tr><td>Slat parts</td><td>${B.slats.reduce((t, s) => t + s.pieces.length, 0)}</td></tr>${SB ? `<tr><td>Backs</td><td>${B.backParts.length} from ${n.backs.length} × ${esc(d.backMat.name)} (${fmt(d.backMat.sheetL)} × ${fmt(d.backMat.sheetW)})</td></tr>` : `<tr><td>Rails</td><td>${B.railParts.length}, ${fmt(G.T)} × ${fmt(G.Hr)}</td></tr><tr><td>Ladder sides</td><td>${B.stiles.length}</td></tr><tr><td>Boards</td><td>${n.boards.length} × ${esc(d.rail.name)} ${fmt(G.T)} (${fmt(d.rail.boardL)} × ${fmt(d.rail.boardW)})</td></tr>`}${B.frameOn ? `<tr><td>Frame</td><td>${B.frameParts.length}</td></tr>` : ''}<tr><td>Sheets</td><td>${n.sheets.length} × ${esc(d.mat.name)} (${fmt(d.mat.sheetL)} × ${fmt(d.mat.sheetW)})</td></tr></table>
    </div></div></div>`;
  }

  // Carved build sheet: the wall with its panels, then gluing up, VCarve and hanging.
  function carvedSheet() {
    const d = cur(), P = cplan(), c = P.c, des = CV.DESIGNS.find(q => q.id === c.design), wood = CV.WOODS.find(q => q.id === c.wood);
    const k = Math.min(1400 / d.W, 1000 / d.H), w = Math.round(d.W * k), h = Math.round(d.H * k);
    const can = document.createElement('canvas'); can.width = w; can.height = h;
    const ctx = can.getContext('2d'); ctx.putImageData(new ImageData(CV.shade(CV.makeCarve(d.W, d.H, ccarve(d)), w, h, { light: 150, elev: 30 }), w, h), 0, 0);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.font = `700 ${Math.round(h / 22)}px IBM Plex Sans, Arial`;
    P.panels.forEach(p => { const x = p.x0 * k, y = (d.H - p.y0 - p.h) * k; ctx.strokeRect(x + 1.5, y + 1.5, p.w * k - 3, p.h * k - 3); ctx.fillStyle = 'rgba(255,255,255,.85)'; const tw = ctx.measureText(p.name).width; ctx.fillRect(x + p.w * k / 2 - tw / 2 - 8, y + p.h * k / 2 - h / 22, tw + 16, h / 22 * 1.4); ctx.fillStyle = '#000'; ctx.fillText(p.name, x + p.w * k / 2, y + p.h * k / 2); });
    const blank = p => `${fmt(p.w + 1)} × ${fmt(p.h + 1)}`;
    const rows = P.panels.map(p => `<tr><td>${p.name}</td><td>${fmt(p.w)} × ${fmt(p.h)}</td><td>${blank(p)}</td><td>${p.boards} × ${fmt(c.board)}</td><td>${fmt(p.x0)} from left, ${fmt(p.y0)} up</td></tr>`).join('');
    return `<div class="pp"><h1>${esc(d.name)} — carved wall</h1><div class="sub">${fmt(d.W)} wide × ${fmt(d.H)} tall · ${des.name}, grooves ${fmt(c.spacing)} apart, up to ${fmt(P.deep)} deep · ${wood.name}, ${fmt(c.T)} thick · ${P.panels.length} panel${P.panels.length > 1 ? 's' : ''} · about ${P.hours.toFixed(1)} hours on the CNC</div>
      <img class="carve-pic" src="${can.toDataURL('image/jpeg', 0.85)}"><div class="sub">Seen from the front, panels outlined. Panel 1 is bottom left${P.panels.some(p => p.row) ? '; rows go A (bottom), B…' : ''}.</div>
      ${d.client ? `<div class="sub">Client: ${esc(d.client.name)}${d.client.contact ? ' · ' + esc(d.client.contact) : ''}${d.client.note ? ' · “' + esc(d.client.note) + '”' : ''}</div>` : ''}</div>
    <div class="pp"><h1>How to make it</h1><div class="cols"><div><ol>
      <li><b>Glue up a blank for each panel</b> from ${esc(wood.name.toLowerCase())} boards about ${fmt(c.board)} wide, running up and down the panel, 1/2" oversize all round (the blank sizes are in the table). Alternate the growth rings. Plane or surface it flat to ${fmt(c.T)}.</li>
      <li>In Wave Wall press <b>Save for VCarve</b>: every panel gets its own STL (a 3D model in inches, the panel's exact size, carved face up), plus the design code.</li>
      <li><b>In VCarve:</b> make a new single-sided job the size of the blank, ${fmt(c.T)} thick, Z zero on the top of the material, XY origin bottom left. Draw the panel's rectangle (${fmt(P.panels[0].w)} × ${fmt(P.panels[0].h)}) 1/2" in from each edge.</li>
      <li>Modeling › <b>Import a Component or 3D Model</b>, pick the panel's STL. Leave it the size it comes in (inches), Top view, and set "Zero plane position in model" so the model's top sits on the material's top. Line it up on the panel rectangle.</li>
      <li><b>Roughing toolpath</b> with a 1/4" or 1/2" end mill: 1/4" down per pass, leave 0.02" allowance.</li>
      <li><b>3D finishing toolpath</b> with the ${fmt(c.bit)} ball nose: ${fmt(P.step)} stepover, raster at the angle that runs most along the grooves, ${c.feed} in/min. About ${Math.round(P.finishMin / P.panels.length)} minutes a panel.</li>
      <li><b>Profile</b> the panel rectangle out (outside, through, with tabs).</li>
      <li>Light sand with a soft pad (the ball bit leaves fine ridges), then finish. Every panel is cut from the same design, so the grooves meet at the seams.</li>
      <li><b>Hang:</b> a French cleat across the back of each panel near the top, screwed into the studs, plus a spacer strip at the bottom. Hang panel 1 first, then butt the next against it.</li>
    </ol></div><div>
      <h2>Panels</h2><table><tr><th>Panel</th><th>Size</th><th>Blank</th><th>Boards</th><th>Where</th></tr>${rows}</table>
      ${(pr => `<h2>Price</h2><table><tr><td>Wood</td><td>${money(pr.wood)} (${Math.round(pr.bf)} bd ft of ${pr.stock * 4}/4, ${pr.rates.waste}% waste, ${money(pr.rates.wood[c.wood] || 8)}/bd ft)</td></tr><tr><td>Finish</td><td>${money(pr.finish)}</td></tr><tr><td>CNC time</td><td>${money(pr.machine)} (${pr.hours.toFixed(1)} h at ${money(pr.rates.cnc)}/h)</td></tr><tr><td>Labor</td><td>${money(pr.labor)} (${pr.laborH.toFixed(1)} h at ${money(pr.rates.labor)}/h)</td></tr><tr><td>Cost</td><td>${money(pr.cost)}</td></tr><tr><td><b>Price</b></td><td><b>${money(pr.total)}</b> with ${pr.rates.markup}% markup, about ${money(pr.perSqft)} a sq ft</td></tr></table>`)(CV.price(P, d.W, d.H, rates()))}
      <h2>Machine</h2><table><tr><td>Roughing</td><td>about ${Math.round(P.roughMin)} min</td></tr><tr><td>Finishing</td><td>about ${Math.round(P.finishMin)} min, ${fmt(c.bit)} ball, ${fmt(P.step)} stepover</td></tr><tr><td>Deepest groove</td><td>${fmt(P.deep)} (${fmt(c.T - P.deep)} of wood left)</td></tr></table>
      ${P.warn.length ? `<h2>Check</h2><ul>${P.warn.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
    </div></div></div>`;
  }

  /* ---------- Start ---------- */
  async function start() {
    paintIcons();
    const saved = await store.load();
    if (saved && Array.isArray(saved.designs) && saved.designs.length) st = { ...st, ...saved, designs: saved.designs.map(d => ({ ...WW.normalize(d), id: d.id || uid() })) };
    else st.designs = starter();
    if (ONLY) { document.body.classList.add('only'); if (!mine().length) { const s0 = starter().find(d => kindOf(d) === ONLY); st.designs.push(s0 || fresh()); } }
    if (!mine().some(d => d.id === st.cur)) st.cur = mine()[0].id;
    bindInputs(); renderInputs(); rebuild(true);
    // Wave Wall can be open twice (its own tab and Cabinet Designer's Carve tab). Coming back to one picks up
    // what was saved in the other, so neither saves over the other's work.
    window.addEventListener('focus', async () => {
      if (store.t && performance.now() - lastChange < 1000) return;
      const v = await store.load();
      if (!v || !Array.isArray(v.designs) || !v.designs.length || !(+v.savedAt > (+st.savedAt || 0))) return;
      const keep = st.cur;
      st = { ...st, ...v, designs: v.designs.map(d => ({ ...WW.normalize(d), id: d.id || uid() })) };
      st.cur = keep; if (!mine().some(d => d.id === st.cur)) st.cur = (mine()[0] || st.designs[0]).id;
      renderInputs(); rebuild(true);
    });
  }
  start();
})();
