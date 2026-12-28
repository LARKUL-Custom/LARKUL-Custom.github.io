/* ---------- Baked light for Walk (0.64.635) ----------
   Ayden 2026-12-21: "add a baked light option to walk" (an option; Walk as it was stays the default).
   Walk lights a room with real lamps: every frame each part of the scene adds up the light of every lamp, and every
   time something moves (a door, a drawer) each lamp that casts a shadow draws its shadow picture again (the hitches
   0.64.632 spread out). Baked light works the light of every lamp out ONCE, shadows and all, and keeps it on the
   surfaces themselves (a light picture over each part, three.js's light map), so while walking the lamps are switched
   out of the scene: nothing to add up per lamp, no lamp shadows to draw again, ever. The sun, the sky through the
   windows, the cans' bounce light and the reflections stay live as before (the time of day still works).
   - Every lamp of every room is in it, each with its own soft shadow (live Walk can give only 4 + 4 of them shadows).
   - Each lamp's light is worked out a few times from points across its trim, so shadow edges are soft like a real can.
   - Doors and drawers: worked out shut and open, each surface keeps the brighter, so the inside of a door, a drawer
     box or a roll-out pulled out is lit like it is in the open, and the fronts look the same shut.
   - Light switches, Lights off and ghost options work: Lights off just turns the baked light down to 0; a switch or a
     ghost option bakes again (a second or two behind the loading bar). A rebuilt room bakes again.
   - Lamp light on a shiny surface shows no highlight (the baked light is the soft, even part of it).
   - Hardware, light fixtures and curved models (appliances, faucets) are baked at their corners instead of with a
     light picture (a light picture would need thousands of tiny pieces).
   Walk files carry this file too: the same button bakes on the client's computer. */
const BAKE = { on: false, busy: false, want: null, key: '', P: 2048, K: 4, pages: [], meshes: [], lamps: [], mats: new Map(), src: new WeakMap(), kU: { value: 1 } };
const BAKE_SHEEN = '( 0.25 + 0.45 * metalnessFactor )', BAKE_MIN = 2.5, BAKE_MAX_PAGES = 4, BAKE_PAD = 2, BAKE_S_MAX = 1;   // light picture pages, padding (texels), texels an inch at most
const BAKE_LIT = ['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshToonMaterial'];
// Can this computer bake? Needs a light picture it can add light into (half float, WebGL 2).
function bakeOk(v) {
  const r = v && v.renderer; if (!r || !r.capabilities || !r.capabilities.isWebGL2) return false;
  return !!(r.extensions && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float')));
}
// The user's pick (kept on this computer), on in Walk and walk files alike.
// 0.64.707: the Walk bar has no Baked light button any more (Ayden 2026-12-25, fewer Walk options), so a choice saved
// by an older version is not read back: Walk starts on live light. The fast walk file still turns it on (walkexport.js).
function bakeWanted() { if (BAKE.want === null) BAKE.want = false; return BAKE.want; }
function bakeSetWanted(on) { BAKE.want = !!on; }

/* ---------- What is baked ---------- */
const bakeUp = (o, f) => { for (let p = o; p; p = p.parent) if (f(p.userData || {}, p)) return true; return false; };
// A room lamp (a can, hanging light, wall light, strip): not the sun, the sky through a window or a room's bounce light.
function bakeIsLamp(o) {
  const u = o.userData;
  return (o.isSpotLight || o.isPointLight) && !u.rigPad && !u.winSky && !u.winBounce && !bakeUp(o, x => x.see) && bakeUp(o, x => x.layer === 'lights' || !!x.lg);
}
// A lamp is in the bake when its switch is on (Lights off only turns the baked light down; a room out of sight counts:
// its light shows the moment a door to it opens, at no cost).
function bakeLampOn(o) { const k = typeof walkLgKey === 'function' ? walkLgKey(o) : null; return !(k && WALK.lgOff && WALK.lgOff[k]); }
function bakeLampK(o) { const u = o.userData; return u.lit0 !== undefined ? u.lit0 : o.intensity; }
const bakeMatsOf = o => Array.isArray(o.material) ? o.material : [o.material];
// A part that takes the baked light: drawn by the camera, lit by lamps, solid. Hidden parts count (the insides of a shut
// cabinet, a room out of sight): they show later. Lit glows (a fixture's bulb, a lit shade) keep their own look.
function bakeTakes(o, cam) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry || !o.geometry.attributes.position || !o.layers.test(cam.layers)) return false;
  const u = o.userData; if (u.land || u.mir || u.seal || u.hlEdge || u.shadeGlow || u.litMat) return false;
  if (bakeUp(o, x => x.land)) return false;
  const ms = bakeMatsOf(o); if (!ms.length || ms.some(m => !m || !BAKE_LIT.includes(m.type) || m.transparent || m.colorWrite === false || m.visible === false)) return false;
  const g = o.geometry; if (g.morphAttributes && Object.keys(g.morphAttributes).length) return false;
  return true;
}
// Shown as the room is drawn (Walk hides some parts only for speed: insides of shut cabinets, rooms out of sight).
function bakeShown(o) { for (let p = o; p; p = p.parent) { const u = p.userData || {}; if (p.visible === false && !u.hwHide && !u.walkUnseen) return false; } return true; }
// Moves when a cabinet opens (a door, drawer, roll-out, lid): baked shut and open.
const bakeMover = o => bakeUp(o, x => !!x.open && x.open.kind !== 'soft');
// The way the cabinet a door or drawer is on faces (out of its front), in the scene: what faces it shows shut.
function bakeFront(o) {
  let p = o; while (p && !(p.userData.open && p.userData.open.kind !== 'soft')) p = p.parent;
  const c = p && p.parent; if (!c) return null;
  return new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 2).normalize();
}
// Doors and drawers are baked shut and open. A face that shows with the cabinet shut (the front of a door or drawer,
// facing the room) keeps its shut light; every other face (the back of a door, its edges, a drawer box, a roll-out:
// what shows only open) takes its open light, lit like it is in the room.
const BAKE_SHUT = 0.3;

/* ---------- Light picture layout (each part unfolded flat into the pages) ---------- */
// Splits a part's faces into flat pieces (charts): faces joined at an edge, turned less than ~25° from the first one,
// laid flat on its plane. A curved model with too many pieces is baked at its corners instead (vertex mode).
function bakeCharts(o) {
  const g = o.geometry, pa = g.attributes.position, n = pa.count, ix = g.index ? g.index.array : null, T = Math.floor((ix ? ix.length : n) / 3);
  if (!T) return null;
  o.updateMatrixWorld(); const M = o.matrixWorld, wp = new Float32Array(n * 3), v3 = new THREE.Vector3();
  for (let i = 0; i < n; i++) { v3.fromBufferAttribute(pa, i).applyMatrix4(M); wp[i * 3] = v3.x; wp[i * 3 + 1] = v3.y; wp[i * 3 + 2] = v3.z; }
  // Corners at the same place are one (faces of a box don't share corners, but they do share edges).
  const weld = new Int32Array(n), seen = new Map();
  for (let i = 0; i < n; i++) { const k = Math.round(wp[i * 3] * 50) + ',' + Math.round(wp[i * 3 + 1] * 50) + ',' + Math.round(wp[i * 3 + 2] * 50); let id = seen.get(k); if (id === undefined) seen.set(k, id = seen.size); weld[i] = id; }
  const vi = t => ix ? ix[t] : t, tn = new Float32Array(T * 3), ta = new Float32Array(T);
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), cr = new THREE.Vector3();
  for (let t = 0; t < T; t++) {
    const a = vi(t * 3) * 3, b = vi(t * 3 + 1) * 3, c = vi(t * 3 + 2) * 3;
    e1.set(wp[b] - wp[a], wp[b + 1] - wp[a + 1], wp[b + 2] - wp[a + 2]); e2.set(wp[c] - wp[a], wp[c + 1] - wp[a + 1], wp[c + 2] - wp[a + 2]);
    cr.crossVectors(e1, e2); const L = cr.length(); ta[t] = L / 2;
    if (L > 1e-12) { tn[t * 3] = cr.x / L; tn[t * 3 + 1] = cr.y / L; tn[t * 3 + 2] = cr.z / L; }
  }
  const edges = new Map(), ek = (a, b) => a < b ? a * 4194304 + b : b * 4194304 + a;
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const a = weld[vi(t * 3 + k)], b = weld[vi(t * 3 + (k + 1) % 3)]; if (a === b) continue;
    const key = ek(a, b), l = edges.get(key); if (l) l.push(t); else edges.set(key, [t]);
  }
  const chart = new Int32Array(T).fill(-1), order = Array.from({ length: T }, (_, i) => i).sort((a, b) => ta[b] - ta[a]), charts = [];
  for (const s of order) {
    if (chart[s] >= 0) continue;
    const id = charts.length, nx = tn[s * 3], ny = tn[s * 3 + 1], nz = tn[s * 3 + 2], ok = Math.hypot(nx, ny, nz) > 0.5;
    const ch = { tris: [s], n: ok ? [nx, ny, nz] : [0, 1, 0] }; charts.push(ch); chart[s] = id;
    if (ok) for (let q = 0; q < ch.tris.length; q++) {
      const t = ch.tris[q];
      for (let k = 0; k < 3; k++) {
        const l = edges.get(ek(weld[vi(t * 3 + k)], weld[vi(t * 3 + (k + 1) % 3)])); if (!l) continue;
        for (const u of l) if (chart[u] < 0 && (ta[u] <= 1e-9 || tn[u * 3] * nx + tn[u * 3 + 1] * ny + tn[u * 3 + 2] * nz > 0.9)) { chart[u] = id; ch.tris.push(u); }
      }
    }
  }
  // Each piece laid flat on its own plane: its size in inches.
  charts.forEach(ch => {
    const N = new THREE.Vector3(...ch.n), U = Math.abs(N.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(N).normalize() : new THREE.Vector3(1, 0, 0).cross(N).normalize(), V = new THREE.Vector3().crossVectors(N, U);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    ch.tris.forEach(t => { for (let k = 0; k < 3; k++) { const p = vi(t * 3 + k) * 3, pu = wp[p] * U.x + wp[p + 1] * U.y + wp[p + 2] * U.z, pv = wp[p] * V.x + wp[p + 1] * V.y + wp[p + 2] * V.z; if (pu < u0) u0 = pu; if (pu > u1) u1 = pu; if (pv < v0) v0 = pv; if (pv > v1) v1 = pv; } });
    Object.assign(ch, { U: [U.x, U.y, U.z], V: [V.x, V.y, V.z], u0, v0, w: Math.max(0, u1 - u0), h: Math.max(0, v1 - v0) });
  });
  return { o, wp, chart, charts, T, vi };
}
// Lays every piece into pages of P x P texels (rows of pieces, tallest first) at s texels an inch.
// 0.64.710 (Ayden 2026-12-25, Argyle Best performance walk file: white streaks on the ceiling, pale blocks and spots on
// the doors): a part reads ONE page (its light picture, bakeAtlasGeo bakePage = its first piece's page), but the pieces
// were packed across pages one by one, so a big part (a joined wall or ceiling, many boards in one) could have pieces
// on the next page and read them from the wrong one: somebody else's light. Only a job big enough to fill more than one
// page showed it. Now every part's pieces go on one page together: a part that doesn't fit what's left of a page starts
// the next one.
function bakePack(list, s, P, maxPages) {
  // A narrow piece (the edge of a board) is stretched across, to at least BAKE_MIN texels, so its light is read from
  // texels it really covers (a piece thinner than a texel would cover none and read the dark gap round it).
  const parts = list.map(m => {
    m.charts.forEach(ch => {
      ch.su = ch.w > 1e-4 ? Math.max(s, BAKE_MIN / ch.w) : s; ch.sv = ch.h > 1e-4 ? Math.max(s, BAKE_MIN / ch.h) : s;
      ch.tw = Math.ceil(ch.w * ch.su) + 2 + 2 * BAKE_PAD; ch.th = Math.ceil(ch.h * ch.sv) + 2 + 2 * BAKE_PAD;
    });
    const cs = m.charts.slice().sort((a, b) => b.th - a.th || b.tw - a.tw);
    return { cs, h: cs.length ? cs[0].th : 0, n: cs.reduce((a, c) => a + c.tw * c.th, 0) };
  });
  if (parts.some(q => q.cs.some(ch => ch.tw > P || ch.th > P))) return null;
  parts.sort((a, b) => b.h - a.h || b.n - a.n);
  // Shelf packing on one page from where it stands (st); false (nothing kept) if the part runs off the page.
  const place = (cs, st, pg) => {
    let { x, y, rowH } = st; const at = [];
    for (const ch of cs) {
      if (x + ch.tw > P) { y += rowH; x = 0; rowH = 0; }
      if (y + ch.th > P) return false;
      at.push([ch, x, y]); x += ch.tw; rowH = Math.max(rowH, ch.th);
    }
    at.forEach(([ch, cx, cy]) => { ch.page = pg; ch.x = cx; ch.y = cy; });
    st.x = x; st.y = y; st.rowH = rowH; return true;
  };
  let pg = 0, st = { x: 0, y: 0, rowH: 0 };
  for (const q of parts) {
    if (!q.cs.length) continue;
    if (place(q.cs, st, pg)) continue;
    pg++; if (pg >= maxPages) return null; st = { x: 0, y: 0, rowH: 0 };
    // A part bigger than a whole page: smaller (the caller packs again at fewer texels an inch).
    if (!place(q.cs, st, pg)) return null;
  }
  return parts.some(q => q.cs.length) ? pg + 1 : 0;
}
// The part's own copy of its shape with its light picture place (uv2) on every corner; corners on two pieces split.
function bakeAtlasGeo(m, s, P, pageBase) {
  const { o, wp, chart, charts, T, vi } = m, g = o.geometry, names = Object.keys(g.attributes).filter(k => k !== 'uv2');
  const map = new Map(), src = [], idx = new Uint32Array(T * 3);
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) {
    const i = vi(t * 3 + k), c = chart[t], key = i * 65536 + c; let j = map.get(key);
    if (j === undefined) { j = src.length / 2; map.set(key, j); src.push(i, c); }
    idx[t * 3 + k] = j;
  }
  const nv = src.length / 2, out = new THREE.BufferGeometry(), uv2 = new Float32Array(nv * 2);
  names.forEach(k => {
    const a = g.attributes[k], sz = a.itemSize, arr = new Float32Array(nv * sz), get = [i => a.getX(i), i => a.getY(i), i => a.getZ(i), i => a.getW(i)];
    // A packed (normalized whole number) attribute comes back as the numbers it stands for (getX does that).
    for (let j = 0; j < nv; j++) for (let c = 0; c < sz; c++) arr[j * sz + c] = get[c](src[j * 2]);
    out.setAttribute(k, new THREE.BufferAttribute(arr, sz, false));
  });
  // A part seen from its back (BackSide) is lit on that side.
  if (out.attributes.normal && bakeMatsOf(o)[0].side === THREE.BackSide) { const a = out.attributes.normal.array; for (let i = 0; i < a.length; i++) a[i] = -a[i]; }
  for (let j = 0; j < nv; j++) {
    const i = src[j * 2], ch = charts[src[j * 2 + 1]], p = i * 3;
    const pu = wp[p] * ch.U[0] + wp[p + 1] * ch.U[1] + wp[p + 2] * ch.U[2], pv = wp[p] * ch.V[0] + wp[p + 1] * ch.V[1] + wp[p + 2] * ch.V[2];
    uv2[j * 2] = (ch.x + BAKE_PAD + 1 + (pu - ch.u0) * ch.su) / P; uv2[j * 2 + 1] = (ch.y + BAKE_PAD + 1 + (pv - ch.v0) * ch.sv) / P;
  }
  out.setAttribute('uv2', new THREE.BufferAttribute(uv2, 2));
  // 1 where the face takes its open light (doors and drawers only, by the way its piece faces).
  const sel = new Float32Array(nv), F = m.mover ? bakeFront(o) : null;
  if (F) for (let j = 0; j < nv; j++) { const n = charts[src[j * 2 + 1]].n; sel[j] = n[0] * F.x + n[1] * F.y + n[2] * F.z > BAKE_SHUT ? 0 : 1; }
  out.setAttribute('bakeSel', new THREE.BufferAttribute(sel, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  (g.groups || []).forEach(gr => out.addGroup(gr.start, gr.count, gr.materialIndex));
  if (!out.attributes.normal) out.computeVertexNormals();
  out.computeBoundingSphere(); out.computeBoundingBox();
  out.userData.bakePage = pageBase + charts[0].page;
  return out;
}

/* ---------- The bake materials ---------- */
// Lambert light from one lamp with its shadow, written where the surface lies in its light picture (uv2), or at its
// corner's texel (vertex mode, drawn as points). Additive: every lamp and every sample adds in.
function bakeMat(kind) {
  const m = new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x000000, shininess: 0, side: THREE.DoubleSide, toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.onBeforeCompile = sh => {
    sh.vertexShader = (kind === 'pt' ? 'attribute vec2 bakeXY;\nuniform vec2 bakeWH;\n' : '#ifndef USE_UV2\nattribute vec2 uv2;\n#endif\n') + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n' + (kind === 'pt' ? 'gl_Position = vec4( ( bakeXY + 0.5 ) / bakeWH * 2.0 - 1.0, 0.0, 1.0 ); gl_PointSize = 1.0;' : 'gl_Position = vec4( uv2 * 2.0 - 1.0, 0.0, 1.0 );'));
    sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;').replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( outgoingLight, 1.0 );');
    if (kind === 'pt') sh.uniforms.bakeWH = BAKE.whU;
  };
  m.customProgramCacheKey = () => 'bake-' + kind;
  return m;
}
const BAKE_VS = 'precision highp float;\nattribute vec3 position;\nattribute vec2 uv2;\nattribute float bakeSel;\nvarying float vSel;\nvoid main(){ vSel = bakeSel; gl_Position = vec4( uv2 * 2.0 - 1.0, 0.0, 1.0 ); }';
const BAKE_QV = 'precision highp float;\nattribute vec3 position;\nvarying vec2 vUv;\nvoid main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
function bakeRaw(vs, fs, uni, blend) {
  const m = new THREE.RawShaderMaterial({ vertexShader: vs, fragmentShader: 'precision highp float;\n' + fs, uniforms: uni || {}, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  if (blend === 'max') Object.assign(m, { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  else m.blending = THREE.NoBlending;
  return m;
}
// Every texel a surface covers gets alpha 1 (lit or not), so filling the edges (bakeGrow) never takes light from the gap.
// Its alpha says which light the texel keeps: 1 shut, 2 open (doors and drawers); the lamps leave alpha as it is.
const bakeCover = () => bakeRaw(BAKE_VS, 'varying float vSel;\nvoid main(){ gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 + step( 0.5, vSel ) ); }');
// The edge of each piece grows into the padding round it, so the light picture has no dark seams where it is read.
const bakeGrowMat = () => bakeRaw(BAKE_QV, 'uniform sampler2D t; uniform vec2 px; varying vec2 vUv;\nvoid main(){ vec4 c = texture2D( t, vUv ); if ( c.a > 0.0 ) { gl_FragColor = c; return; }\n vec4 s = vec4( 0.0 ); for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) { vec4 q = texture2D( t, vUv + vec2( float( i ), float( j ) ) * px ); if ( q.a > 0.0 ) s += vec4( q.rgb, 1.0 ); }\n gl_FragColor = s.a > 0.0 ? vec4( s.rgb / s.a, 1.0 ) : vec4( 0.0 ); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
const bakePickMat = () => bakeRaw(BAKE_QV, 'uniform sampler2D tA; uniform sampler2D tB; varying vec2 vUv;\nvoid main(){ vec4 a = texture2D( tA, vUv ); gl_FragColor = a.a > 1.5 ? vec4( texture2D( tB, vUv ).rgb, 1.0 ) : vec4( a.rgb, a.a > 0.0 ? 1.0 : 0.0 ); }', { tA: { value: null }, tB: { value: null } });

/* ---------- The parts with their light (shown while baked) ---------- */
// The look of a part with its light picture: the same look (shared pictures, clipping planes, its own fixes) plus the
// picture, made once per look and page and kept for the walk.
function bakeLook(m, page) {
  const key = m.uuid + '|' + page; let k = BAKE.mats.get(key);
  if (k && k.userData.bakeV !== m.version) { BAKE.src.delete(k); k.dispose(); k = null; }
  if (!k) {
    k = m.clone(); k.clippingPlanes = m.clippingPlanes; k.userData.bakeV = m.version;
    if (m.hasOwnProperty('onBeforeCompile')) k.onBeforeCompile = m.onBeforeCompile;
    const key0 = m.hasOwnProperty('customProgramCacheKey') ? m.customProgramCacheKey : null;
    // The baked light adds in as soft light from round about (three.js adds a light picture so), and a little of it as
    // a soft sheen (what the lamps' highlights were; most on metal: pulls, hinges, a range show their colour, not black).
    const ob = k.onBeforeCompile, v = page === 'v';
    k.onBeforeCompile = (sh, r) => {
      if (ob && ob !== THREE.Material.prototype.onBeforeCompile) ob.call(k, sh, r);
      if (v) {
        sh.uniforms.bakeK = BAKE.kU;
        sh.vertexShader = 'attribute vec3 bakeIrr;\nvarying vec3 vBakeIrr;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakeIrr = bakeIrr;');
        sh.fragmentShader = 'uniform float bakeK;\nvarying vec3 vBakeIrr;\n' + sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += vBakeIrr * bakeK;\n#ifdef RE_IndirectSpecular\nradiance += vBakeIrr * bakeK * ' + BAKE_SHEEN + ';\n#endif');
      } else sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( USE_LIGHTMAP ) && defined( RE_IndirectSpecular )\nradiance += lightMapTexel.rgb * lightMapIntensity * ' + BAKE_SHEEN + ';\n#endif');
    };
    k.customProgramCacheKey = () => (v ? 'bakeV' : 'bakeA') + (key0 ? key0.call(m) : '');
    if (!v) { k.lightMap = BAKE.pages[page].tex; k.lightMapIntensity = BAKE.kU.value; }   // three.js times it by pi (the lamps' own scale)
    BAKE.mats.set(key, k); BAKE.src.set(k, m);
  }
  return k;
}
const bakeSrcOf = m => (m && BAKE.src.get(m)) || m;
// Puts the baked looks on (on) or the parts' own looks back (off), keeping whatever look the walk gave them meanwhile
// (walkRooms cuts the rooms joined to this one with their own copies of the looks: it calls this round its work).
function bakeMats(v, on) {
  BAKE.meshes.forEach(b => {
    const o = b.o; if (!o.parent) return;
    if (o.userData.mat0) o.userData.mat0 = Array.isArray(o.userData.mat0) ? o.userData.mat0.map(bakeSrcOf) : bakeSrcOf(o.userData.mat0);
    const src = Array.isArray(o.material) ? o.material.map(bakeSrcOf) : bakeSrcOf(o.material);
    o.material = !on ? src : Array.isArray(src) ? src.map(m => bakeLook(m, b.page)) : bakeLook(src, b.page);
  });
}
// Lights off: the baked light goes to 0 (nothing baked again).
function bakeDark(dark) {
  BAKE.kU.value = dark ? 0 : 1;
  BAKE.mats.forEach(k => { if (k.lightMap) k.lightMapIntensity = BAKE.kU.value; });
}

/* ---------- Baking ---------- */
const bakeFrame = () => new Promise(res => requestAnimationFrame(() => res()));
function bakeKey(v) {
  const L = []; v.root.traverse(o => { if (bakeIsLamp(o) && bakeLampOn(o) && bakeLampK(o) > 0) L.push(o.id); });
  const G = WALK.gplOff ? Object.keys(WALK.gplOff).filter(k => WALK.gplOff[k]).sort() : [];
  return v.root.children.length + ':' + (v.root.children[0] && v.root.children[0].id) + '|' + L.join(',') + '|' + G.join(',');
}
// Asks for a bake (or the light back as it was when Baked light is off). Runs after the current frame, behind the
// loading bar; a second ask while baking bakes again after.
function bakeSoon(v) {
  if (!v || !WALK.on) return;
  if (!bakeWanted() || !bakeOk(v)) { if (BAKE.on) bakeOff(v); return; }
  if (BAKE.on && BAKE.key === bakeKey(v)) { bakeLampsHide(v); return; }
  if (BAKE.busy) { BAKE.again = true; return; }
  BAKE.busy = true; BAKE.again = false;
  setTimeout(() => {
    const done = () => { BAKE.busy = false; if (BAKE.again && WALK.on) { BAKE.again = false; bakeSoon(v); } };
    if (WALK.going) { BAKE.busy = false; setTimeout(() => bakeSoon(v), 120); return; }
    BAKE.failed = '';
    bakeRun(v).then(done, e => { console.warn('bake', e); BAKE.failed = String(e && e.message || e); bakeOff(v); if (typeof walkNote === 'function') walkNote('Baked light could not be made here: live light'); done(); });
  }, 0);
}
async function bakeRun(v) {
  const scr = typeof walkLoadScreen === 'function' ? walkLoadScreen('Baking the light…') : { set() {}, off() {} };
  const was = WALK.going; WALK.going = true;
  try {
    await bakeFrame();
    bakeOff(v, true);
    const key = bakeKey(v); await bakeBuild(v, f => scr.set(f));
    if (!WALK.on || WALK.v !== v) { bakeOff(v); return; }
    BAKE.key = key; BAKE.on = true; v.baked = true; BAKE.first = v.root.children[0]; BAKE.n = v.root.children.length;
    bakeMats(v, true); bakeDark(!!WALK.darkOn); bakeLampsHide(v);
    if (typeof walkBakeBtn === 'function') walkBakeBtn();
    v.requestRender();
  } finally { WALK.going = was; scr.off(); }
}
// The lamps go out of the scene while the light is baked (the glow of each fixture stays); back when it is not.
function bakeLampsHide(v) {
  v.root.traverse(o => { if (!bakeIsLamp(o)) return; const u = o.userData; if (!u.bakeHid) { u.bakeHid = { vis: o.visible, sh: o.castShadow }; } o.visible = false; o.castShadow = false; });
}
function bakeLampsShow(v) {
  if (!v || !v.root) return;
  v.root.traverse(o => { const h = o.userData && o.userData.bakeHid; if (!h) return; o.visible = h.vis; o.castShadow = h.sh; delete o.userData.bakeHid; });
}
// Baked light off: every part's own shape and look back, the lamps back, the pictures let go.
// keepWant: only clearing before a new bake.
function bakeOff(v, keepWant) {
  if (BAKE.meshes.length) {
    bakeMats(v, false);
    BAKE.meshes.forEach(b => { const o = b.o; if (o.geometry === b.geo) o.geometry = b.geo0; b.geo.dispose(); if (!o.parent && o.userData.batch && b.geo0) b.geo0.dispose(); });
  }
  BAKE.meshes = [];
  BAKE.mats.forEach(k => k.dispose()); BAKE.mats.clear();
  BAKE.pages.forEach(p => p.rt && p.rt.dispose()); BAKE.pages = [];
  bakeLampsShow(v);
  const had = BAKE.on; BAKE.on = false; BAKE.key = ''; if (v) v.baked = false;
  if (had && v && v.renderer) { v.renderer.shadowMap.needsUpdate = true; v.requestRender(); if (WALK.on && typeof walkLights === 'function' && !keepWant) walkLights(v); }
  if (typeof walkBakeBtn === 'function') walkBakeBtn();
}
// The bake itself: lay out the light pictures, then for every lamp (a few samples each): draw its shadow from the still
// parts, add its light into every surface it reaches, shut and (doors, drawers) open; then fill the edges.
async function bakeBuild(v, prog) {
  const r = v.renderer, P = BAKE.P, cam = v.cam, t0 = performance.now(); let tL = t0;
  v.root.updateMatrixWorld(true);
  // What takes light, what casts shadows, which lamps.
  const takes = [], casters = [], lamps = [];
  v.root.traverse(o => {
    if (o.isLight) { if (bakeIsLamp(o) && bakeLampOn(o) && bakeLampK(o) > 0) lamps.push(o); return; }
    if (!o.isMesh || !o.layers.test(cam.layers)) return;
    const take = bakeTakes(o, cam);
    if (take) takes.push(o);
    if (o.castShadow && bakeShown(o) && !bakeMover(o) && !bakeUp(o, x => x.layer === 'lights' || x.hw || x.see)) casters.push(o);
  });
  prog(0.05); await bakeFrame();
  // Pieces of every part; curved ones (many small pieces) baked at their corners.
  const atlas = { st: [], mv: [] }, verts = [];
  for (let i = 0; i < takes.length; i++) {
    // Hardware and light fixtures (small, curved, many corners) and curved models: at their corners.
    const o = takes[i]; if (bakeUp(o, x => x.hw || x.layer === 'lights')) { verts.push({ o, mover: bakeMover(o) }); continue; }
    const m = bakeCharts(o); if (!m) continue;
    m.mover = bakeMover(o);
    // Many small pieces (a pull, a faucet, a curved model): at its corners too.
    const nc = m.charts.length, mean = m.charts.reduce((a, c) => a + c.w * c.h, 0) / nc;
    if (nc > 48 && nc > m.T * 0.1 && mean < 4) verts.push(m); else (m.mover ? atlas.mv : atlas.st).push(m);
    if (i % 40 === 39) { prog(0.05 + 0.15 * i / takes.length); await bakeFrame(); }
  }
  const tC = performance.now();
  // Texels an inch: as fine as BAKE_S_MAX, coarser if the pages can't hold it.
  const area = l => l.reduce((a, m) => a + m.charts.reduce((b, c) => b + (Math.max(c.w, 3) + 2) * (Math.max(c.h, 3) + 2), 0), 0);
  const aS = area(atlas.st), aM = area(atlas.mv);
  let s = Math.min(BAKE_S_MAX, Math.sqrt(0.55 * P * P * (BAKE_MAX_PAGES - 1) / Math.max(1, aS)), Math.sqrt(0.55 * P * P / Math.max(1, aM)));
  let nS = 0, nM = 0;
  for (let k = 0; k < 30; k++) {
    nS = bakePack(atlas.st, s, P, BAKE_MAX_PAGES - (atlas.mv.length ? 1 : 0)); nM = nS === null ? null : atlas.mv.length ? bakePack(atlas.mv, s, P, BAKE_MAX_PAGES - nS) : 0;
    if (nS !== null && nM !== null) break; s *= 0.88;
  }
  if (nS === null || nM === null) throw new Error('too much to bake');
  const pages = [];
  for (let i = 0; i < nS + nM; i++) {
    const rt = new THREE.WebGLRenderTarget(P, P, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
    pages.push({ rt, tex: rt.texture, mover: i >= nS, cover: [], shut: [], open: [] });
  }
  // The pieces' shapes with their light picture places, one bake copy each (shut, and open for doors and drawers).
  const scR = new THREE.Scene(), scC = new THREE.Scene(), proxies = [];
  const triMat = bakeMat('tri'), ptMat = bakeMat('pt'), covMat = bakeCover();
  const proxy = (geo, mat, M, grp, pts) => { const p = pts ? new THREE.Points(geo, mat) : new THREE.Mesh(geo, mat); p.receiveShadow = true; p.matrixAutoUpdate = false; p.matrix.copy(M); p.matrixWorld.copy(M); p.frustumCulled = false; grp.push(p); proxies.push(p); return p; };
  const meshes = [];
  [...atlas.st.map(m => [m, 0]), ...atlas.mv.map(m => [m, nS])].forEach(([m, base]) => {
    const geo = bakeAtlasGeo(m, s, P, base), pg = pages[geo.userData.bakePage];
    meshes.push({ o: m.o, geo, geo0: m.o.geometry, page: geo.userData.bakePage, mover: m.mover });
    proxy(geo, covMat, m.o.matrixWorld, pg.cover); proxy(geo, triMat, m.o.matrixWorld, pg.shut);
  });
  // Corners: one texel each in a page of their own (read back into the parts).
  let nv = 0; verts.forEach(m => { m.base = nv; nv += m.o.geometry.attributes.position.count; });
  const VW = 2048, VH = Math.max(1, Math.ceil(nv / VW)); BAKE.whU = { value: new THREE.Vector2(VW, VH) };
  const vpg = nv ? { rt: new THREE.WebGLRenderTarget(VW, VH, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }), shut: [], open: [], cover: [] } : null;
  // All of them as one cloud of points where they stand (one draw a lamp, not one a part).
  const ptGeos = [], ptCloud = (list, grp) => {
    let n = 0; list.forEach(m => { n += m.o.geometry.attributes.position.count; }); if (!n) return;
    const P3 = new Float32Array(n * 3), N3 = new Float32Array(n * 3), XY = new Float32Array(n * 2), v3 = new THREE.Vector3(), nm = new THREE.Matrix3();
    let at = 0;
    list.forEach(m => {
      const g = m.o.geometry, pa = g.attributes.position, na = g.attributes.normal, c = pa.count, M = m.o.matrixWorld; nm.getNormalMatrix(M);
      for (let i = 0; i < c; i++, at++) {
        v3.fromBufferAttribute(pa, i).applyMatrix4(M); P3[at * 3] = v3.x; P3[at * 3 + 1] = v3.y; P3[at * 3 + 2] = v3.z;
        if (na) v3.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); else v3.set(0, 1, 0);
        N3[at * 3] = v3.x; N3[at * 3 + 1] = v3.y; N3[at * 3 + 2] = v3.z;
        const k = m.base + i; XY[at * 2] = k % VW; XY[at * 2 + 1] = Math.floor(k / VW);
      }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P3, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N3, 3)); g.setAttribute('bakeXY', new THREE.BufferAttribute(XY, 2));
    g.computeBoundingSphere(); ptGeos.push(g); proxy(g, ptMat, new THREE.Matrix4(), grp, true);
  };
  if (vpg) ptCloud(verts, vpg.shut);
  // Doors and drawers open, for their open bake (put back after).
  const movers = [], kept = [];
  v.root.traverse(o => { const op = o.userData.open; if (op && op.kind !== 'soft') movers.push(o); });
  movers.forEach(o => kept.push([o, o.position.clone(), o.quaternion.clone()]));
  try {
    movers.forEach(o => bakePoseOpen(o));
    v.root.updateMatrixWorld(true);
    meshes.forEach(b => { if (b.mover) proxy(b.geo, triMat, b.o.matrixWorld, pages[b.page].open); });
    if (vpg) ptCloud(verts.filter(m => m.mover), vpg.open);
  } finally {
    kept.forEach(([o, p, q]) => { o.position.copy(p); o.quaternion.copy(q); });
    v.root.updateMatrixWorld(true);
  }
  // What casts shadows: the still parts as they stand, with their own looks (for cut-outs and sides).
  casters.forEach(o => { const p = new THREE.Mesh(o.geometry, o.material); p.matrixAutoUpdate = false; p.matrix.copy(o.matrixWorld); p.matrixWorld.copy(o.matrixWorld); p.castShadow = true; p.receiveShadow = false; scC.add(p); });
  const all = [...pages, ...(vpg ? [vpg] : [])];
  all.forEach(pg => [...pg.cover, ...pg.shut, ...pg.open].forEach(p => { p.visible = false; scR.add(p); }));
  // Where each proxy is, to skip lamps that can't reach it.
  const sph = new Map(), sp = p => { let q = sph.get(p); if (!q) { const g = p.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); q = g.boundingSphere.clone().applyMatrix4(p.matrixWorld); sph.set(p, q); } return q; };
  // The renderer as the walk had it, put back after.
  const keep = { rt: r.getRenderTarget(), ac: r.autoClear, cc: r.getClearColor(new THREE.Color()), ca: r.getClearAlpha(), au: r.shadowMap.autoUpdate, nu: r.shadowMap.needsUpdate, cl: r.localClippingEnabled };
  const bcam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1), far = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1); far.position.set(0, 1e7, 0); far.lookAt(0, 2e7, 0); far.updateMatrixWorld();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), scQ = new THREE.Scene(); quad.frustumCulled = false; scQ.add(quad);
  const spot = new THREE.SpotLight(), point = new THREE.PointLight(), tgt = new THREE.Object3D();
  spot.target = tgt; spot.castShadow = point.castShadow = true;
  spot.shadow.mapSize.set(2048, 2048); point.shadow.mapSize.set(1024, 1024);
  const tmps = [];
  try {
    r.autoClear = false; r.localClippingEnabled = true;
    // Every texel a piece covers, before any light.
    all.forEach(pg => { r.setRenderTarget(pg.rt); r.setClearColor(0x000000, 0); r.clear(true, false, false); if (!pg.cover.length) return; pg.cover.forEach(p => { p.visible = true; }); r.render(scR, bcam); pg.cover.forEach(p => { p.visible = false; }); });
    // B: the open light of the pages with doors and drawers.
    all.forEach(pg => { if (!pg.open.length) return; pg.rtB = new THREE.WebGLRenderTarget(pg.rt.width, pg.rt.height, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }); tmps.push(pg.rtB); r.setRenderTarget(pg.rtB); r.clear(true, false, false); });
    tL = performance.now(); const K = BAKE.K, wp = new THREE.Vector3(), tp = new THREE.Vector3(), lp = new THREE.Vector3(), ax = new THREE.Vector3(), bx = new THREE.Vector3();
    for (let li = 0; li < lamps.length; li++) {
      const L = lamps[li], isS = L.isSpotLight, B = isS ? spot : point, k0 = bakeLampK(L);
      L.getWorldPosition(wp);
      B.color.copy(L.color); B.distance = L.distance; B.decay = L.decay;
      if (isS) { B.angle = L.angle; B.penumbra = L.penumbra; L.target.getWorldPosition(tp); B.shadow.focus = L.shadow.focus || 1; }
      const sh = L.shadow; B.shadow.bias = sh.bias; B.shadow.normalBias = sh.normalBias; B.shadow.radius = sh.radius || 1;
      B.shadow.camera.near = Math.max(0.3, sh.camera.near || 1); if (!isS) B.shadow.camera.far = L.distance || 400; B.shadow.camera.updateProjectionMatrix();
      // Only the parts in the lamp's reach.
      const reach = L.distance > 0 ? L.distance : Infinity;
      scC.children.forEach(p => { const q = sp(p); p.visible = q.center.distanceTo(wp) - q.radius < reach; });
      const near = p => { const q = sp(p); return q.center.distanceTo(wp) - q.radius < reach; };
      // Samples across the lamp's trim (a disc facing the way it shines; a ball for a bulb).
      const R = L.userData.puck ? (typeof CAN_BEAM === 'object' ? CAN_BEAM.r : 2.2) : 1.2;
      const dir = isS ? tp.clone().sub(wp).normalize() : new THREE.Vector3(0, -1, 0);
      ax.set(Math.abs(dir.y) < 0.9 ? 0 : 1, Math.abs(dir.y) < 0.9 ? 1 : 0, 0).cross(dir).normalize(); bx.crossVectors(dir, ax);
      for (let k = 0; k < K; k++) {
        const a = (k + 0.5) / K * Math.PI * 2 + li * 0.7, rr = R * Math.sqrt((k + 0.5) / K);
        lp.copy(wp).addScaledVector(ax, Math.cos(a) * rr).addScaledVector(bx, Math.sin(a) * rr);
        if (!isS) lp.y += (k % 2 ? 0.5 : -0.5) * R;
        B.intensity = k0 / K; B.position.copy(lp); if (isS) { tgt.position.copy(tp).add(lp).sub(wp); tgt.updateMatrixWorld(); }
        B.updateMatrixWorld();
        // Its shadow from the still parts (drawn while nothing is in view of the far camera), then its light.
        scC.add(B); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = true; r.setRenderTarget(null); r.render(scC, far);
        scR.add(B); r.shadowMap.needsUpdate = false;
        all.forEach(pg => {
          // Corners: the first sample only, at the lamp's whole strength (small parts need no soft shadow edges).
          if (pg === vpg) { if (k) return; B.intensity = k0; }
          [['shut', pg.rt], ['open', pg.rtB]].forEach(([w, rt]) => {
            const L2 = pg[w]; if (!L2.length || !rt) return; let any = false;
            L2.forEach(p => { p.visible = near(p); if (p.visible) any = true; });
            if (any) { r.setRenderTarget(rt); r.render(scR, bcam); }
            L2.forEach(p => { p.visible = false; });
          });
          B.intensity = k0 / K;
        });
      }
      if (li % 2 === 1 || li === lamps.length - 1) { prog(0.2 + 0.7 * (li + 1) / lamps.length); await bakeFrame(); }
    }
    scR.remove(spot); scR.remove(point); scC.remove(spot); scC.remove(point);
    // Doors and drawers: each texel its shut or open light (bakeFront).
    const cp = bakePickMat(); quad.material = cp;
    pages.forEach(pg => {
      if (!pg.rtB) return;
      const c = new THREE.WebGLRenderTarget(P, P, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
      cp.uniforms.tA.value = pg.rt.texture; cp.uniforms.tB.value = pg.rtB.texture; r.setRenderTarget(c); r.render(scQ, bcam);
      pg.rt.dispose(); pg.rt = c; pg.tex = c.texture;
    });
    // Edges grow into the padding (three times).
    const gm = bakeGrowMat(); quad.material = gm;
    pages.forEach(pg => {
      let a = pg.rt, b = new THREE.WebGLRenderTarget(P, P, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false });
      gm.uniforms.px.value.set(1 / P, 1 / P);
      for (let i = 0; i < 3; i++) { gm.uniforms.t.value = a.texture; r.setRenderTarget(b); r.render(scQ, bcam); const c = a; a = b; b = c; }
      b.dispose(); pg.rt = a; pg.tex = a.texture;
    });
    // Corners read back into their parts.
    if (vpg) {
      // Copied into a full float picture first: every WebGL 2 card can read that one back.
      const fl = new THREE.WebGLRenderTarget(VW, VH, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthBuffer: false }); tmps.push(fl);
      const cm = bakeRaw(BAKE_QV, 'uniform sampler2D t; varying vec2 vUv;\nvoid main(){ gl_FragColor = texture2D( t, vUv ); }', { t: { value: null } }); quad.material = cm;
      const read = rt => { cm.uniforms.t.value = rt.texture; r.setRenderTarget(fl); r.render(scQ, bcam); const b = new Float32Array(VW * VH * 4); r.readRenderTargetPixels(fl, 0, 0, VW, VH, b); return b; };
      const buf = read(vpg.rt), bufB = vpg.rtB ? read(vpg.rtB) : null; cm.dispose();
      const nm = new THREE.Matrix3(), nv3 = new THREE.Vector3();
            verts.forEach(m => {
        const g0 = m.o.geometry, n = g0.attributes.position.count, irr = new Float32Array(n * 3), out = new THREE.BufferGeometry();
        // A door's or drawer's corner: shut light where it faces out of the cabinet, else its open light (bakeFront).
        const F = m.mover && bufB ? bakeFront(m.o) : null, na = g0.attributes.normal; if (F) nm.getNormalMatrix(m.o.matrixWorld);
        for (let i = 0; i < n; i++) {
          const src = F && na && nv3.fromBufferAttribute(na, i).applyMatrix3(nm).normalize().dot(F) <= BAKE_SHUT ? bufB : buf;
          for (let c = 0; c < 3; c++) irr[i * 3 + c] = src[(m.base + i) * 4 + c] * Math.PI;
        }
        Object.keys(g0.attributes).forEach(k => out.setAttribute(k, g0.attributes[k]));
        if (g0.index) out.setIndex(g0.index); (g0.groups || []).forEach(gr => out.addGroup(gr.start, gr.count, gr.materialIndex));
        out.setAttribute('bakeIrr', new THREE.BufferAttribute(irr, 3));
        out.boundingSphere = g0.boundingSphere; out.boundingBox = g0.boundingBox;
        meshes.push({ o: m.o, geo: out, geo0: g0, page: 'v', mover: m.mover });
      });
      vpg.rt.dispose();
    }
    cp.dispose(); gm.dispose();
  } finally {
    r.setRenderTarget(keep.rt); r.autoClear = keep.ac; r.setClearColor(keep.cc, keep.ca); r.shadowMap.autoUpdate = keep.au; r.shadowMap.needsUpdate = true; r.localClippingEnabled = keep.cl;
    tmps.forEach(t => t.dispose());
    if (spot.shadow.map) spot.shadow.map.dispose(); if (point.shadow.map) point.shadow.map.dispose();
    triMat.dispose(); ptMat.dispose(); covMat.dispose(); quad.geometry.dispose();
    ptGeos.forEach(g => g.dispose());
    pages.forEach(pg => { pg.cover = pg.shut = pg.open = null; });
  }
  BAKE.pages = pages.map(pg => ({ rt: pg.rt, tex: pg.tex }));
  // The parts take their copies with the light picture places.
  meshes.forEach(b => { b.o.geometry = b.geo; });
  BAKE.meshes = meshes; BAKE.lamps = lamps;
  BAKE.stat = { ms: Math.round(performance.now() - t0), charts: Math.round(tC - t0), light: Math.round(performance.now() - tL), lamps: lamps.length, parts: meshes.length, corners: verts.length, pages: pages.length, s: Math.round(s * 100) / 100, casters: casters.length };
  prog(1);
}
// A door, drawer, roll-out or lid as far open as it opens (for the open bake).
function bakePoseOpen(o) {
  const op = o.userData.open;
  if (op.kind === 'pocket' && typeof pocketMove === 'function') { const m = pocketMove(o, 1); o.rotation.y = op.sign * m.a; o.position.set(op.base.x + m.dx, 0, op.base.z + m.dz); }
  else if (op.kind === 'lid') o.rotation.x = -(op.max || 1.4);
  else if (op.kind === 'rollout') o.position.z = op.out || 18;
  else if (op.kind === 'drop' && typeof dropY === 'function') o.position.y = dropY(1, op.down);
  else if (op.kind === 'door') { const sw = op.swing !== undefined ? op.swing : typeof doorSwing === 'function' ? doorSwing(o) : 1.6; o.rotation.y = op.sign * Math.min(1.75, sw || 1.6); }
  else if (op.kind === 'drawer') o.position.z = op.travel !== undefined ? op.travel : typeof drawerOut === 'function' ? drawerOut(o) : 16;
}
// The parts the bake was made for are gone (the room was drawn again): live light until it is baked again.
function bakeStale(v) { return !v || !v.root || v.root.children[0] !== BAKE.first || v.root.children.length !== BAKE.n; }
// After Walk sets its lights (walk3d.js walkLights): Lights off turns the baked light down, a switch or a rebuilt room
// bakes again, and the lamps stay out of the scene while it is baked.
function bakeSync(v, dark) {
  if (!v || !WALK.on || WALK.v !== v) return;
  if (BAKE.on && bakeStale(v)) bakeOff(v, true);
  if (!bakeWanted() || !bakeOk(v)) { if (BAKE.on) bakeOff(v, true); return; }
  if (BAKE.on) { bakeDark(dark); if (BAKE.key === bakeKey(v)) { bakeLampsHide(v); return; } }
  bakeSoon(v);
}
// The Walk bar's Baked light button (K).
function walkBakeBtn() {
  const b = WALK.ui && WALK.ui.querySelector('[data-walk=bake]'); if (!b) return;
  const on = bakeWanted();
  b.innerHTML = `${icon(on ? 'check' : 'sparkle')}${wkLabel('Baked light', 'bake')}`; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
}
function walkBakeToggle(v) {
  if (!bakeOk(v)) { walkNote('Baked light needs WebGL 2 on this computer'); return; }
  bakeSetWanted(!bakeWanted()); walkBakeBtn();
  if (bakeWanted()) bakeSoon(v); else bakeOff(v);
  walkNote(bakeWanted() ? 'Baked light' : 'Live light');
}
