// 0.64.688: grills and screens on doors (Ayden 2026-12-23, Argyle laundry: the client's A29 hand forged speakeasy grill with
// its viewing door, rust, as a vent: "make a system for actually putting it on the door, so inside the interior on a door you
// can add that onto the door and give it set distances from the rails, and rotation of that screen then save that style into
// the job not the whole cabinet designer, that way i can easily right click and apply to those doors"; "i do want to save the
// screens in the hardware library, i want to save all hardware in our personal hardware library").
//
// Two halves, like pulls and door templates:
// - The grill or screen itself is hardware: Libraries › Hardware › Door grills and screens (kind 'grill'). Its shape
//   (speakeasy grill with a viewing door, grill, screen), size, how far it stands out, the hole cut for it, the viewing
//   door on the inside, its finish color, what it costs and what installing one costs. Every job shares it.
// - Where it goes is the job's: a Door grill style (S.job.doorIns) names the hardware, which opening of the door it sits
//   in (the top, middle or bottom panel field), how far from the rail above or below, centered or how far from a stile
//   (left, right, the hinge side or the pull side), its turn, whether the hole is cut through the door, whether the client
//   buys it, and which doors of a cabinet take it (all, the top, middle or bottom row). Right-click › More › Door grills…
//   puts a style on the picked cabinets (c.dins, c.dinsOn), or makes and edits styles.
// Distances are from the inside edge of the frame (the rail or stile) on a framed door, from the door's edge on a slab.
// What it draws and makes: the grill in 3D on the door's face (it swings with the door) with the viewing door on the back,
// Walk, walk files, AR and Blender like any front, the elevations, the hole as a through cut in the door's (or its panel's)
// CNC part, and the price: the hardware's cost (none when the client buys it) and its install price each, in the room's
// Installation. Nothing changes on a cabinet with no style on it.
'use strict';

const DINS_SHAPES = [['speakeasy', 'Speakeasy grill with a viewing door'], ['grill', 'Grill (vent, no door)'], ['screen', 'Screen (fine mesh)']];
const DINS_AT = [['top', 'From the top rail'], ['mid', 'Centered up and down'], ['bot', 'From the bottom rail']];
const DINS_ACROSS = [['mid', 'Centered across'], ['left', 'From the left stile'], ['right', 'From the right stile'], ['hinge', 'From the hinge side stile'], ['pull', 'From the pull side stile']];
const DINS_ON = [['all', 'Every door'], ['top', 'Top doors'], ['mid', 'Middle doors'], ['bot', 'Bottom doors']];
const DINS_RUST = '#7a3f22';

/* ---------- The hardware ---------- */
const dinsIsHw = h => !!h && (h.kind === 'grill' || (h.kind === 'other' && /speak ?easy|grill|grille|door screen/i.test(h.name || '')));
const dinsHws = () => (S.hardware || []).filter(dinsIsHw);
const dinsHw = id => (S.hardware || []).find(h => h.id === id && dinsIsHw(h)) || null;
const dinsShapeOf = h => DINS_SHAPES.some(s => s[0] === (h && h.shape)) ? h.shape : 'speakeasy';
// Its sizes filled in (inches). 0.64.688 (Ayden 2026-12-23: "its not close enough look wise", his photos of the A29 grill
// straight on and from two angles): the grill is drawn as that casting, traced from the straight-on photo and scaled to its
// w x h (which takes in the corner finials, like A29's 5 3/4 x 7): a flat plate with a wide plain border, a thin raised lip
// round the opening, a basket of rounded bars that bows out of the lip and runs level across the front (the up and down bars
// over the sideways ones; d = from the back of the plate to the front of the bars), and a fleur-de-lis finial with a screw
// hole growing out of each corner. In photo pixels (the whole grill 765 x 905, its middle at 0, y down): plate 535 x 650,
// lip 445 x 550 outside, opening 429 x 534; bars about 34 wide; A29's medium has 5 openings across, 6 up, the end ones narrower.
const DINS_PX = { W: 770, H: 907, plate: [267.5, 325], lip: [232, 284], open: [214.5, 267], bar: 24,
  xs: [0.183, 0.383, 0.589, 0.793], ys: [0.17, 0.343, 0.507, 0.684, 0.854],
  // the plate and its four finials as ONE outline, traced from the photo's edge (x right, y up, counterclockwise), and the
  // finials' screw holes (x, y; about 11 across)
  outline: [-379,450,-384,444,-385,434,-383,426,-379,420,-364,404,-360,396,-354,356,-350,348,-339,334,-353,310,-353,292,-349,282,-335,266,-321,258,-313,258,-311,260,-311,264,-317,274,-317,284,-315,290,-306,300,-288,300,-280,296,-269,286,-267,-204,-265,-272,-267,-280,-275,-290,-284,-296,-296,-298,-308,-296,-315,-288,-318,-276,-312,-262,-313,-258,-320,-258,-328,-262,-343,-276,-348,-290,-348,-300,-341,-318,-330,-328,-330,-332,-345,-354,-349,-370,-349,-384,-352,-398,-359,-414,-368,-422,-370,-428,-369,-442,-364,-448,-359,-452,-346,-452,-336,-442,-328,-430,-321,-424,-311,-420,-282,-412,-268,-402,-255,-388,-252,-388,-246,-394,-235,-398,-217,-398,-201,-390,-188,-370,-186,-366,-186,-358,-192,-356,-205,-364,-215,-366,-224,-360,-229,-356,-232,-348,-232,-338,-230,-332,-221,-322,-212,-320,-176,-322,216,-324,224,-332,228,-342,227,-354,223,-362,216,-366,207,-368,194,-362,187,-356,183,-356,182,-358,183,-368,188,-380,199,-394,211,-400,227,-402,239,-398,252,-388,255,-388,276,-406,301,-416,310,-416,326,-422,344,-438,362,-438,368,-430,369,-414,366,-406,348,-386,345,-354,340,-344,328,-326,329,-320,336,-310,339,-300,338,-284,332,-272,320,-258,310,-252,303,-250,300,-252,300,-258,306,-268,307,-278,303,-286,298,-290,281,-290,260,-276,264,280,265,286,279,296,290,300,296,300,304,296,312,288,314,280,312,270,306,262,306,258,309,254,316,256,328,262,342,274,347,286,347,298,344,308,339,318,330,328,330,332,350,350,356,364,362,394,369,408,383,422,384,432,381,444,374,448,356,448,350,446,333,428,324,424,309,424,294,422,283,416,264,398,255,406,241,412,225,412,209,404,192,384,191,374,197,372,211,378,226,378,236,368,238,352,234,342,220,328,215,326,-224,330,-231,338,-235,350,-234,366,-229,372,-219,376,-214,376,-200,370,-195,370,-194,374,-199,390,-210,404,-222,410,-240,410,-258,404,-266,404,-273,406,-282,416,-294,422,-316,428,-336,436,-350,448,-357,452,-368,454],
  screws: [-289,-355,288,-350,-298,358,292,360], screwR: 11 };
const r8 = v => Math.round(v * 8) / 8;
function dinsDims(h) {
  const sh = dinsShapeOf(h), w = +h.w > 0 ? +h.w : 5.75, hh = +h.h > 0 ? +h.h : 7, d = +h.d > 0 ? +h.d : 0.75;
  const fin = sh !== 'screen' && h.ears !== false && h.ears !== 'no', P = DINS_PX;
  // with finials the plate is part of w x h as in the photo (traced 770 x 907), without them the plate is all of it
  const sx = fin ? w / P.W : w / (2 * P.plate[0]), sy = fin ? hh / P.H : hh / (2 * P.plate[1]);
  const pw = P.plate[0] * sx, ph = P.plate[1] * sy, lw = P.lip[0] * sx, lh = P.lip[1] * sy, ow = P.open[0] * sx, oh = P.open[1] * sy;
  const nx = Math.max(1, Math.round(+h.bars || 5)), ny = Math.max(1, Math.round(+h.barsUp || (+h.bars ? +h.bars + 1 : 6)));
  // where the bars cross the opening (0..1 across, 0..1 down): A29's for 5 x 6, else even with the end openings 0.85 of the rest
  const even = n => { const k = 0.85, u = 1 / (n - 2 + 2 * k); return Array.from({ length: n - 1 }, (_, i) => k * u + i * u); };
  const xs = nx === 5 ? P.xs : even(nx), ys = ny === 6 ? P.ys : even(ny);
  // the hole: the opening, to the nearest 1/8 (the plate's border, about 3/8, covers its edge)
  const holeW = +h.holeW > 0 ? +h.holeW : r8(2 * ow), holeH = +h.holeH > 0 ? +h.holeH : r8(2 * oh);
  const door = sh === 'speakeasy' && h.door !== false && h.door !== 'no';
  // the viewing door: its frame screwed to the inside (vdW x vdH), the little door in it (vdDoorW x vdDoorH) and how far
  // it all stands into the cabinet with its latch (vdProj). A29's medium: frame 4 x 5, door 3 x 4 1/8, 1 1/2 with the latch.
  const vdW = +h.vdW > 0 ? +h.vdW : r3(holeW + 0.75), vdH = +h.vdH > 0 ? +h.vdH : r3(holeH + 0.875);
  return { sh, w, h: hh, d, fin, sx, sy, pw, ph, lw, lh, ow, oh, xs, ys, nx, ny, bw: Math.max(0.12, P.bar * sx), t: Math.min(0.16, d * 0.25), holeW, holeH, door, vdW, vdH,
    vdDoorW: +h.vdDoorW > 0 ? +h.vdDoorW : r3(vdW - 1), vdDoorH: +h.vdDoorH > 0 ? +h.vdDoorH : r3(vdH - 0.875), vdProj: +h.vdProj > 0 ? +h.vdProj : 1.5,
    pitch: +h.pitch > 0 ? +h.pitch : 0.25, color: h.finish || DINS_RUST };
}
// The plate's outline in grill inches (x right, y up): the traced plate with its finials, or a plain rectangle; and its
// screw holes [x, y, r].
function dinsOutline(D) {
  if (!D.fin) return { pts: [[-D.pw, -D.ph], [D.pw, -D.ph], [D.pw, D.ph], [-D.pw, D.ph]], screws: [] };
  const P = DINS_PX, o = P.outline, pts = [], screws = [];
  for (let i = 0; i < o.length; i += 2) pts.push([o[i] * D.sx, o[i + 1] * D.sy]);
  for (let i = 0; i < P.screws.length; i += 2) screws.push([P.screws[i] * D.sx, P.screws[i + 1] * D.sy, P.screwR * D.sx]);
  return { pts, screws };
}
/* ---------- The job's styles ---------- */
const dinsStyles = () => (S.job && Array.isArray(S.job.doorIns) ? S.job.doorIns : []);
const dinsStyle = id => dinsStyles().find(s => s.id === id) || null;
const dinsAtOf = st => DINS_AT.some(a => a[0] === st.at) ? st.at : 'top';
const dinsAcrossOf = st => DINS_ACROSS.some(a => a[0] === st.across) ? st.across : 'mid';
const dinsOnOf = (c, st) => [c.dinsOn, st.on].find(v => DINS_ON.some(a => a[0] === v)) || 'all';
// 0.64.697 (Ayden 2026-12-23: "i know the hardware comes with the back door but are we able to leave that off if she wants?"):
// a grill's inside frame and viewing door can be left off. The style says it for every door it is on (st.back false = front
// grill only), a cabinet's own pick (c.dinsBack 'on' | 'off', right-click › Door grills…) wins, so a ghost option can show it
// on some cabinets. Styles saved before have the back door.
const dinsBackOf = (c, st) => c && (c.dinsBack === 'on' || c.dinsBack === 'off') ? c.dinsBack === 'on' : !(st && st.back === false);
const dinsNew = hw => ({ id: uid('dins'), name: hw ? hw.name : 'Door grill', hw: hw ? hw.id : '', at: 'top', from: 3, across: 'mid', side: 2, rot: 0, cut: true, back: true, vdOpen: true, client: false, inst: '', on: 'all' });

// The doors of a cabinet a style goes on: 'all', or the top, middle or bottom row of doors (a row = doors at the same
// height). With fewer than three rows the middle row is the doors between the outside ones across a single row.
function dinsPicks(fronts, on) {
  const all = (fronts || []).filter(f => f.type !== 'open' && !f.face && f.ride === undefined), ds = all.filter(f => f.type === 'door');
  if (on === 'all' || !ds.length) return ds;
  // rows by height: the doors' own rows for top and bottom; every front's rows (drawers too) for the middle, so a tall
  // with a door, a door and a drawer has its lower door in the middle (Ayden 2026-12-23, Argyle laundry: "only the middle door")
  const rk = f => Math.round((f.z0 + f.z1) * 5), rowsOf = l => [...new Set(l.map(rk))].sort((a, b) => b - a), dr = rowsOf(ds), ar = rowsOf(all);
  if (on === 'top') return ds.filter(f => rk(f) === dr[0]);
  if (on === 'bot') return ds.filter(f => rk(f) === dr[dr.length - 1]);
  if (ar.length >= 3) return ds.filter(f => rk(f) !== ar[0] && rk(f) !== ar[ar.length - 1]);
  if (ar.length === 1) { const xs = ds.map(f => f.x0), lo = Math.min(...xs), hi = Math.max(...xs); return ds.length >= 3 ? ds.filter(f => f.x0 > lo + 0.01 && f.x0 < hi - 0.01) : []; }
  return [];
}
// What goes on front f of cabinet c: { st, hw, D (its sizes) } or null.
function dinsOnFront(c, f, fronts) {
  if (!c || !c.dins || !f || f.type !== 'door' || f.face) return null;
  const st = dinsStyle(c.dins), hw = st && dinsHw(st.hw); if (!hw) return null;
  return dinsPicks(fronts || computeFronts(c), dinsOnOf(c, st)).some(q => q.x0 === f.x0 && q.z0 === f.z0 && q.x1 === f.x1 && q.z1 === f.z1) ? { st, hw, D: dinsDims(hw) } : null;
}
// Where it sits on the front, in front-local inches (x from the left edge as seen from the front, z up from the bottom):
// its middle (cx, cz), its turn (rot, degrees, counterclockwise as seen from the front), the box it takes once turned (W, H)
// and whether that box is inside the panel field (inField: it sits on the panel, else on the door's face).
function dinsSpot(q, f, ds, framed) {
  const fw = f.x1 - f.x0, fh = f.z1 - f.z0, { st, D } = q;
  let fls = [];
  try { fls = doorLayout(ds, fw, fh, framed).fields.filter(fl => fl.x1 - fl.x0 > 1 && fl.z1 - fl.z0 > 1); } catch (_) {}
  if (!fls.length) fls = [{ x0: 0, x1: fw, z0: 0, z1: fh }];
  const at = dinsAtOf(st), area = fl => (fl.x1 - fl.x0) * (fl.z1 - fl.z0);
  const fl = at === 'top' ? fls.slice().sort((a, b) => b.z1 - a.z1 || a.x0 - b.x0)[0] : at === 'bot' ? fls.slice().sort((a, b) => a.z0 - b.z0 || a.x0 - b.x0)[0] : fls.slice().sort((a, b) => area(b) - area(a))[0];
  const rot = +st.rot || 0, a = rot * Math.PI / 180, W = Math.abs(D.w * Math.cos(a)) + Math.abs(D.h * Math.sin(a)), H = Math.abs(D.w * Math.sin(a)) + Math.abs(D.h * Math.cos(a));
  const from = +st.from >= 0 ? +st.from : 0, side = +st.side >= 0 ? +st.side : 0;
  const cz = at === 'top' ? fl.z1 - from - H / 2 : at === 'bot' ? fl.z0 + from + H / 2 : (fl.z0 + fl.z1) / 2;
  let ac = dinsAcrossOf(st);
  if (ac === 'hinge') ac = f.hinge === 'R' ? 'right' : 'left'; else if (ac === 'pull') ac = f.hinge === 'R' ? 'left' : 'right';
  const cx = ac === 'left' ? fl.x0 + side + W / 2 : ac === 'right' ? fl.x1 - side - W / 2 : (fl.x0 + fl.x1) / 2;
  const inField = framed && cx - W / 2 >= fl.x0 - 0.01 && cx + W / 2 <= fl.x1 + 0.01 && cz - H / 2 >= fl.z0 - 0.01 && cz + H / 2 <= fl.z1 + 0.01;
  return { cx: r3(cx), cz: r3(cz), rot, W, H, fl, inField };
}
// A w x h box turned rot about (cx, cz): its corners counterclockwise, [x, z].
function dinsRect(cx, cz, w, h, rot) {
  const a = rot * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, z]) => [r3(cx + x * co - z * si), r3(cz + x * si + z * co)]);
}

/* ---------- The hole (CNC) ---------- */
// The hole through front f, as a path in its part (part x = front z, part y = front x), bit inside it; [] for none.
function dinsCutOps(c, f, fronts, ds, framed) {
  const q = dinsOnFront(c, f, fronts); if (!q || q.st.cut === false || !(q.D.holeW > 0 && q.D.holeH > 0)) return [];
  const sp = dinsSpot(q, f, ds, framed), pts = dinsRect(sp.cx, sp.cz, q.D.holeW, q.D.holeH, sp.rot).map(([x, z]) => ({ x: r3(z), y: r3(x) })).reverse();
  return [{ type: 'path', pts, closed: true, pocket: false, side: 'right', through: true, depth: 0, face: 'front', why: `${q.D.sh === 'screen' ? 'screen' : 'grill'} hole (${q.hw.name})` }];
}

/* ---------- 3D ---------- */
// The rust: patches of A29's own rust finish from Ayden's photo, quilted into a 96 x 96 tile that repeats (tools: made from
// the straight-on photo's border, 0.64.688). Raw RGB, so it is ready at once (no picture to wait for).
const DINS_RUST_TILE = 'hU4vilQ2iFI0gk4vgkwtgk4uhVAwgU8te0knglEwiVY2gk0vgU0wf0stfEYqekMlgEgpfkQmfEMmeEAjcj0fc0Eif0suglAze0otcUEkbz4ic0Emd0MoeUUreEgreEgreUosdkcpeEYpe0crfUgsfkkre0ImhUwxgkouekQoeUQqcT8lcD8mcUAnaTkhZzcgZzkiZDchYTQeYDMfZTgkaT0oZjolZzolZzolZzgkaTolajsmazslbT8mcUQqdEUsdUcrf0wvhE4viFExjlU0kVg2ll47lV04mGI8mWM+l2A9lmA9nGNCnWRCnGE+mFw4mlw4nmA9nF87ml06l1o3k1c1lVs5mmA/lVw9jlU2jVQ1jlU2jlU3jFI0h0wuhEstgksuhk4xh1EzhU4wgUwugk4ug04uf0sqeEclg1IxiFY1gk0ugk0ugUstf0osf0cpgEcpfUIlej8jdj4hcjwecj8geEYmeUcpdEIlcUAickEldUImdkEme0QqfEkrekorfE0vd0gqdUUneUcqgEsvg00wgEgsgEgsf0crekQodUInbTogbz0jcUEobj4mbT4naDkjYzUfXjEcWy4ZXC8bYDQfZDcjaDsmaT0nYTQfYTMeaDolbD0nbD4mbkEnckMpdUYpfkotg0wti1Iyj1U0jVQxllw3kVYxllo0mFs2lls2lFo1lVw2mGE7nGI8ml46n2I8o2Q/oWM+oGI9mFs3j1MxlFk3mV8+lFo6jlU2kFg5klk6jVQ2i1Izh04whU0ugksuhE0whk8yhk8xgk4vhVExh1Myf0oqfEgoiFQ1iVQ0gk0uf0orfkgqgUotgUkrgkcpfUAkeT4hdT0gdT8gd0EjeEUldkMkc0AjdEIld0MoeEIneUEnfkUqf0sufUsufk0ud0cpdEMneEYogEwuhlEzgkwwf0csfUYqe0Upcz8kbDofcT8ldUUsdUUsc0QsZTcgXzIcXTEbWS4YWCwYXDEbYTUgYzYhZTkjYjYgYTQeZTchaTskaTskbDwkc0IodkUpfUkshlAvj1g2klg2klk1mF05l1k1mls3m144m146lV03lFw2lV84ll43mF43n2M8oWM9nmA6nF46mFs3k1Yzllw6mV8+klg4jlY2lFw8k1s8jVU3jFQ1iVEzhU0vgUsugksugkwvhE0whE0viFM0jFc3g08vgk4uilc3iFM0gkssfkcpfUUngUgrg0osgkcsfD8keT0ieD8jekMlfEYofUgpe0coeUYne0cpfEYqfUYrgkYshEgthE4wg00vfkwudUQndUQodkQpekctf0owf0kvfUYtfkctfUctd0Mpcj8leEYseUgvdUQscUEqZjggYTMdYzYgXzMeWy8bYTUgaTwnZDciYjYgYzchYTQeYzUfaTokaToibDsjckEneEYpf0osiVMykFc2kFc1l147mWA8nl47oGA8oWM+n2Q/mmA9ll87l2E6lF42ll83nWM7m185mFs1mlw4l1s2lVk2mF47mWA+kVg3jVU1kVk5klk7jVU2jFQ2iVIzhE4vgk0xf0sufUgsgEougEksgU0th1MzhE8vgk8whlMziVIzg0wufkcpfEQmgEUohUoug0ktfEEmeD0iej8kfEQnfUYofkcpfUgpfkgrfEYpfEUpg0kuiUsxiUgvik4xiE4xgkwudUIlbDsfdEQpfU0zdUQpbDofcjwifUgufkoveUQqdkMpekgueEcuckIpcEApaDojYDMdZDgiYDQfWCsYYjYhdko1cUUwYDQeWC0WWy4ZZTgib0Apbj8nbj0kdEEoe0ksg04wi1Q0jVU0jFQxklo3lVw4mFk5nV48nWE+ml89k1w4kls4lWE8lV85mGA6mmI6mF03l1s1m2A7mFw4lVk2lVs5lVw7kVg4j1Y2jFU1jVY3jFU3jFU2ilM1hlAxhFAzgk0wfUcrf0gsf0crf0crg00xhFAwgE0uglAwiFIzhUwvgEcqfEIlfEImgUgrg0ovfUMoeD4keD8kfEInfUUne0Qne0UmgEosgEgrfEImg0criksxiEcsjFE0iE4wgUstd0UodkUpd0kteUowdUUsdUYqf00yhlE3gU0ye0cteUYte0kwdUQsdEQrdUUtaDghXjEaYjUfYTQfVCgUYDQfc0cycEQvXTIcVywWWi4YaTskdEYudEUscUAnc0Amfkouh1I0iFEwh08uiVEuj1c0lFs4lls5ml49m2E/l2E+k106kVw3lF46k104lV45l144lVo1l1w4nWI+l1w4k1g2kVg1kFg3j1g3jVc2ilQ0iVIziVM0ilM1iVM1h1EziVM3iFE1hE0xhk4yhk4xhk4yilI1h1M2gE0wfk0ugU4vgE0ufkoseUQmeUEkgEgtgUgtfUMpekEnfEMpf0gsgEksfEUoe0Umg00uhEwvgUcqhkotiUowg0Ini1EzhUotfEYpd0QnfEwwfE4zekwydUYsdkgsgVA1h1E4gEsxekYsekYte0gwd0YtdkUtckEqZjYgYjUeaDslaj4pYjYiZjsma0AqYjYhYTYgaT0nZTkiZzsjc0UtdUYtdUMpcz8le0Yqhk8yhU4uhU0ri1IwkFc1llw6mWA+m2E/mGA9mGA8lmA8lV06klk3kFYyk1o2ll04mF86m2A8nGI+lls4k1g2j1c1jFU0ilQyh1MxhlIxhlExh1Iyh1Azh1EzilM2ilI4ilI2iFAzilAzjFM1jlU3jVY3jVY4iFQzgVEvf1AtgVEwg1AyfEgqekQogksvgUkvfUUsfkUrgEkugEktfEUofEUnfEcoh1I0ilM2hEouhUkthkktgEAlhUwugEgqeUYldUUmcUQmd0kueUwycEMmaTwgc0Ene0kvfkkvekUseUUsekYuekcvdkMsajojZzcgYjQebD8pcEMubkEubkMubEArYzciZzsmb0IsZzojaj0kckMqdEMqeEQqdD4kd0IlgUsshU4uiFAvkFc1klk4lVs5mmA+ml8+lVw4lFw4ll87l147klc0kFQxlFo2llw3mF04mF05lVo3klc0k1k3kFc1ilQziFMxh1Qyh1U0iFQ0h1IziVI0iVE0jVQ3ilE2iVA0hUwwhEstiVAyjFQ0jlU2jFU0iVQyhVItgVEtg1MxhFMygE0ugUwthlA0gkswfkcsf0gtg0svfkYrdD0heUIkfkgqiVQ3i1U3gkougkgrhUktfz8lfEUmfUYneUUldEUkbD0hcUMndkotb0Imaz0hdkQqfEktfkkte0YreEMpd0IpekYtdUIraDghYzUgXTEcZDgkaj8rZjsnZzwoa0Araj4paDwmZTghYjQbbkAlc0Moc0ImeUUodD4idT4ggUgqiVAwjVQzlVs5lFo3k1k2l105mV47lFw3lFw2l145mV86lVk2lFg0lVk1k1kzk1c0lFc1j1MxjlQxk1k3kVk3jFU1iVQziFUzh1U0iVU1iVQ1iVE0iU8yjFI2h04zi1Q3ilQ2hlExhE8vhVAwi1IyjFMzh1EthE8sgVErglMtg1EvgE4tg04uhVAyg0wvgEotgksvg00wfkcqdT4heUMlfUgqhVE0hU8yf0crhEouiU4xgUInekMlfEQmekQldkMjcUImdEcqdkcsckUpeEougVI0f00xdUEmdD8ld0EoekQre0Ytd0Qsbz8oaT0oaT4raD4sZz8rZj0qXjQhVywYWS0YZTchazwlazsjcEAlcD8jd0Uoh1I1hE0wf0coh04vilAwjVIxlls6mF07nGE+n2M/ml88lFs1k1o0lVw3llo2lFc0klcykFQxj1UwklczlFg1kFUzkFc1mF49ll8+jVg4hlExhlIyh1Q0hlEzilM2jFQ3ilA0iE0yhE4yh1I1hFExgU4tgk4thk8viE8wi1Ezhk8uhVAuhlMxiFc0iFY0g1Aug08thE8ug00thUwtiVAxilAzgUkreEEjfEUne0Yoe0Ype0Yof0grjFM2jlQ4gUIngkstgEkrfUcpekgoekkpekssd0srd0oqfU8wglM1dkYpaDYabTgeeUIpfkcufEYtdkMrbj4naj4qaD4sZT0rYjopYjknYDckXjMgWy8aZTYgbj4mcUAncUEkdUUng1AyilU2hE0uiVAwjVQ0jVMykFU0lFg2ml87mV46ml46l105ll04ll04k1s2klc0kVUykFUxjFIujlQvk1k0lVs3lFk2lVs4mmA+mGA+kFk5iVQzilY1ilY2hlIziVI0ilA0iU4yhkwwg00xg08yfk0tfUoqf0srhE0thkwvh08xhE0ugE0sgE8tgVAvg1Ewg1EvhVEvhU8thE8sg04shU8tiFExhE4tfUcnfkgoekQmeUQme0UngEkrjFM2i1Azf0Emi1Q2iVI1gk0ufEkqeUkqfU4vgFMzflAwe0wueUksbjwgZTIXbzogf0cugUkwfUYtdUEpbz0ob0AtbkIwaUAuZzwsZTsqZDknYjckYzYhaTojcEAnc0MocUAjd0cohVIyhU8vf0cohU0tilEwjFEwkVY0kVUzl1w5lls4l1w4mF46mWA7mWA9k1k3klg1k1g1klgzjlYykFcyklk1lVs3lls4llw5mF48lFs6j1c2jFU0jVc2i1Y1hU8whk0wik8zik8zh04xgU0wgU0wfEoqe0kpfkkrgkkshk0xhU0vgk0vgE4vf00vekoreUgne0knfksqgU0qg08rgk0pgk8rhlIvhFAvgk0shlExhE4vgkwufkcpf0gqiFAyh00wfEAliFM2iFM3gU8xeEkqekoqgVEyh1k5glQ0fEwuekksdUQocz4jfUcsiFA1hk40fUgud0Msbz0nbj8qbkIvaj8uZz0saT8uaT4rZDklZjkkaDkhbDshcEAkdEMlfEsrglAwgkwsgEgogkkph00sjFIxkVY1kVUzklc0lFk2mV47nGE9nGI9l107klg2k1k2lls3lFo3kVk1jlYxjlUxkFc0k1k2lFk3k1k4jlU0i1IyjVU2jlc3ilQ0hEwuhkouik4zi1A1h08ygUwxgU0wfEgqe0UnfUYogEcqhU0whU8yg08xg1EygVExfUwtekgpekYmfEgngEsogEspf0wof0wogE0qgE0rgk0shU8wiVM1h1EzgEgrf0cqhUwvhkwwhUovhU8zg08yfEwtd0sqeEsqf1EuhVUyfk8vekkofkwsgU0vfkksg00wilE1gUoseUQneUYrc0EobT4mb0IrcEQvbkItaT8paD0naj0oYjMdZzgfazogcD8idkQmf00thFIxhE8uhU4tg0wrhkwrjFIxjVMyj1Uzj1UxkVc0l105mmA8m2A+llo4kVQzlFc1mF46ll06kFk1i1Qwi1MvjlUykFc0kFc0jVMyiU8uiE4wjFI0jVQ1ilEyhUwuhkgtiU0yik80hk4yhU82h1A3g0wxgkkshEkshEkth04xiVQ1h1M0glAxgVAwgE4vgEwugU0tg04ug08tgEsqfkongEwqgU0rf0sqgUsrgk4uhlAxhU8wgUoshEwuiFAyiE8yhUsxiVE2hVA0eEgqdkgrdksqeksofEspeEYkeUYlg08uhVAxgUssgksshEstekIjdT8geEUndUImbj0jckMpcUQsbD8paT0naT0maTwlajwjbTwibTsgbz0gcT8geEcngE4tg04uhU4tg0wshEwriVEwiVAujVQxkVc0kFc0klg1lFs4l1w7llo5kFMxkVQzmV07l105kFg2jFUzjlc0j1c1j1c0jVUzilEwiE8viU4xiU8yiE0whkwvhkwvhUwwh00yh00zhk40gEszg001gkwxg0ouhksvhksuilAzjFQ2hVAyfkosfkstgU4vg08whk8yiFIzh1AwgUsrfkopg08ug08tf0sqgU0shE8whlAyhk8xhEwuhU0viE8xh04xhEovh082hE81d0creEoteU4teEkndkUgdkMffkonh1IwiVMxhE4shEwqhEsqe0QjekQkgEsseUYpcD0idEInc0IqbD0laDoiaTsjaj0kb0AnckIodEIoc0IlckAid0Umgk8vhVExg08vg04vhU8wilQ0iFExi1MxkVg2kFczjlYzj1czlVk4mFs6k1U0kFIwllo3lFo3jlY0jFUzjlc1jVY0iVIwhk8uiFAwi1I1jFI2h00xgkksg0ksh04zh080hEwyg0sygkszfEcwfEgvfUUsgEYshkswhkwwhk0wgUkreUAkfUUoiU8zilE0iE4xiE4yiE8xhk8wgkwtgEsrhE8ugk8tgEsrg04uhVAxhU8xg00ug0wuhk0vh08xhkwxh040gkoyf0kxfkwygFE1e08ueUkneEYifEYihE0qilMvi1QxilIviFAtiVAuhU0rhU8thlIxfUgpcj4hdUAldkMocUAnbz8mcEEob0AmbT4kdEMpeEUqeEYod0QndkQmfkwthlI0gE0ufUkrgU0uiVU1iFIyilMyj1c1kFg1j1Y0jVUxklY1lVk3lFY1k1Uzk1g1kFc0ilMxilMyjFU0iVIwgkwqgUsphU4ujVQ4jFM3h04ygEcrgkotiE80h1E2gkwyfUkufkgweUcveUUteEYtekYsf0kug0wwg00xgEstfUYqf0gshEwvhk0xhkwvhUsuhEsuhEwvgkstgEsrgk4ugUwtgUwshE8vhFAwgkwugEkrgkoth04yiE4yhUwyiVA2hU42gkw0gE41f1A1e00ue0koekglfUgkgU0phVAriVItjFQwiVIsilIuh1Eth1IuhFAtfEYmdkEheEIlekYpeUYsd0crdEQpckImcEAkc0Ind0QpeEUpeEQod0MneUcqgU8xf00wfUsvfkwvg08yhU8wiFExjVY0jlc0jlg1j1g0kVc1k1U0lFc1lVg2kVc0jFQyi1QyjFU1iVIxhE8tgk0rf0sqgUwtiVMziVM0g04vf0ssfkgqfUcqe0crfEctfkovfkoxeUkweUgvekgufEkuf0ougk0wgEsvfUotfUoufkouf0oug0wwhEwvg0sugUotgEksfkgqfkkrgkwugUssgUwshU8whlAxhU8xg0wvhUwwiE4yiE4xhEowiE81iFA3hU42gk81gE80e0ktgU0ugEsqgU0qhVAshVAsiVIti1QviVEth08shE4rg1Asg1AtfkkofUgofkgqfUgrfEkteUgrdUQockEldUMndEEmd0InekQpfEUqeEImd0IngE0yhFM2hFI2glA0gU0whE8xiVIyjFU0jFYzjVczkFk1klk2klY1lFg2lFg2kVc1jFUyjFY0jFY2h1MxhE8ugU0rgEwrgEwthU8xhlAyg04vf0krfEYoekQnekUpfEcsfUovfEoweUovd0gte0gtfUstfkotfUosd0UndkUpe0ktfEoufUkugU0wgkwvgksugEktfUcqfUcqgEstg04vgkwug04vhVAxhU8whU8vhEwvhU0viVAyh00whEovhk0yhU0zg0wygEowgEsxf0kuiVE0i1M0iFExh1IviVIwiU8tiE4thU0rgUonfksngE8rgE4sfksqgEstfUgqeEMnd0Mod0YpdkUpdEMnd0UpdkMneUQpfUgsgUsvgEsve0csgk81hVM6hVM5g1I3gk4zh1AzilI0jFQzilQyjFYyj1k1kFg1kFUzklc1klg1kFc1jFUyilQzjlg4i1c2iFQzgk4sf0oqgEwtg00vhE4whVAxgkwtfEUmeUIle0Unf0ktgU0xgU80fU0xekkudkYodkMmeUYoekkqdEQmdEQoeUktekkuekcsfUktf0otgEotf0ktfkcrf0ktg08xg1Aygk8xhVIzilU3hlAygkosgUkqhU0th08wg0wtg0svhU0xhEwxhEwyhEwzhU0zhkwxik8zjFI0ilIziVAxilExh08uh00thk4tgkwqgE0rglMwf04tfUkqgE0ue0Yocj4icj4jd0UoeEcqd0UoeEUpeEQne0UpfkgsgkwwhVA0gEwwgU40g1E4hFI4g1M3gU8zhlAziFAyilIyi1Qxj1c0kVk1j1YzjFIwjlQzj1c1jVc2hlEwhFAwjFg4kV09jls6gk4uekYlgEwtgksuhE4vhU8wgkosfEQme0IlfkYpgEosgk0vgk8zfkwwe0ktdEMlcT8id0QmeUcqdkUodkYqekkueUgteEYqe0csfUgsgEkugEouf0ktgUwvhE8zhVEzgk8xhVI0iVQ3hlAzhE0thEwthU0shk8vhE0thU0wiFA0iVE2ilI3jFQ5jVQ6ilA1hUouh0wviU8yiFAyiVEyh04vhU4vhlIyhVIyg1MzhVY3fk0ve0ksgk4ye0crcDwhbzwhd0UoekgsdkMmeEQoeUQnekMnfEYqgEotg00yfkotfEctfkowgk40hVQ5hFI1h080iE8yjVIzjlUzkFY0kVg1jlYzkVY1lFs7ilIxilQziVQzhVExhlIzgU4ug1EwhlIygUwugEssgUothU0vhk8yhEwugEgrfkYogEgqgEkrgEosgU0wfUsuekcrdEMkdEIkeEYpeUgrdkUpdkYqeEgseEYreUYrfUkufkkufkktfUcrf0otgUwvg00xhlAyhlEzhVAyhVAyhE4whlAvh1Awhk8th08vhk8uhEwuh08yi1M3jFU6jVQ7jVU7jFI3iU8yilAyh04whksuhksuiVEziFE1e0crekksg1M2fU4yc0MnekkvhlU4f0wwcj8kbzwheEYpfEkudUEldUAleUMofEUqgUkuf0ktf0gsfEYrdT8kdD4kfUgthUwxiE4zjFQ3iVAxiVAwjFIwjlMxjVMxilEuiVAwj1Y3iVMziFM0hVEyg1AwhFAxfUorgk8wiVY3iFQ1fkgpf0grgkwuhE0vhEstgkkrfkUnfUYnfUUnfkgqgEwvfksueUcqdkUnd0YoekgseUgrdkUpdkUqd0YreEUreUYrfEgtfkouf0otf0ougEsvgUwvhU8yh1Azhk8xg00vhE4whE4uhk8uhU8thk8ti1QziFIwg0suhEwviVI1ilI2h040iE80ilA0hUsugkksgEcqgEcqgEcrhE0whE4zeEUqdkUqgVE1f080eEYsfEoxhFI3gU40d0UpcT8kekcrf0wwdEAkcTofeUElfkUqf0gsfUgre0Ype0UpeUMnekQog0owh00yhUovh04wh08vi1MyjVQyjlYzilMwhk8sgEgoiFAxilQ0h1IzgEwtgk4whVEzgE0uhFEyi1c5ilM2fEUnf0grgEssfEcofEYnfUYoeUEkdT8feUQlgk0uhVAyfEkqc0EjdEEkdkUneUgreUgsd0YrdkUqeEYrekYse0Yre0YrfUktgUwvgkwwgUwwgk0wh1AziFAziFAyhU0vg0suhU4tiFEwhlAuhU8tjVc1i1Qzg0stg0suiVE0iVE1hU0yhk0yiVA0hUwvgEcqfUQof0YqgEcrg0suhU0xeUQpd0Qof0wygE0zfUkvfkkwgU0zgU0ze0gtdEEmfEksg08yd0IlbzgbeUEkgkksgEgrfkgqfEUofUYpgEkrhU0vi1I2iU8yhUothk0tiFAwjFU0j1g1kFk2jFYyhU4sf0gnh1Exjlg5iFQ0fkssgU0vhlM1hVEzhlE0h1I1gkwvfEcpfkkrfkosekcpekYofEgpd0IkdkEhekQmhlAxh1M0eEUmbz0fcT4hdUMmd0QoeEYreEYrekcsfEkufUgue0cse0YrfEgsgk0xgk0wgEsuhE8xilM2h04yh00whk0vhUwuh08vilQyiVMxiFIvjFY0ilMyhEwth04wjFM1i1I1ilE1iU80jVM2i1E0h04xhEouhUsvhkwwh04yhU0xfUYqfUcshE40hU82hk82g0szgUowgkwxfkoueEQpf0ouhVAzfUcpdj4hgEcpik8yhU4vfUcpfEUnf0gphk8vjFQ2jFQ1iVAwh0wuiE8viFAvilIxjFUzkFk3jVY0hE4shk8viVMzj1o7i1Y4g08wgk4whFAzhE8xg04xhVAzg04xfUgpfUgqfUssfEosfUstfkwud0QldUEifEYog04vhU8xekUndkIjeEUmekYqeUUpeUYre0ctfEkvf0wxgEsxgU0yfEgtfUkugU0wgEsufkothU8yiVE1gkothUsuiU4xiE8wiVAxjVU0i1UzilQxilQzilIyh04viE8wi1I0jFI1ilAzhk0viVAzi1I0jFM1iE8yh08xh04wiE4xhEwwfkcrg0sxiFA3iU83ilA4h0w0g0kxhU40hE80f0wwgk8yiFI2hE0vfkYog0kri1Ezhk8vfkcpfUYngEgphk4uilMyilEyiE8uh0wuh00shkwthEwrilEvkFg2jVY0hE0shk8vhlAwi1Y3iFQ1gU0ugU0vgkwwgkwvfkotgEsuhlAzg04wgEstfkkseUcrfEgtf0sveEQndkAjgksvgksuf0gre0UnekUmekYogEsve0creUUrfEgtfUkvfEctfUguhE80fkoufEgtgEwvf0oufUksgk4xhU4xfkYpg0otilAzi1IzilEyiVIxiFExhlEvh1Exhk8vg0oshUwtiE8wilEziE4xhEsthk4wiVE0ilI1iFEzh1Ayh1AyiFEzh08xgkwvhE0yh081hkw0hEsygkkwg0oyi1U7j1k/hlM4glAzh1I1hU4wfEQmfEQmgkkrgksrgUoqf0kof0gog0srhk8ti1MyjFIxiU8whksshEkqhEkpi1Avklc3jVMzgUkpf0gogkwtiFM0hE8we0cpfEgqgUsug04xfkksfEgrg00xhU8xgEotfEUqdkAmekMpgEswfUcrfEQphEwwf0cpfEUnfEMmdD4gcz0gfkgsekUqekUrfkowfEkudkIneUUpgU0xgEwxe0gtf0wwfksufUstgU0wf0oteUQmgUstilM1jFQ1iFAxgkssgEsrgk0sg04ugUorfkYohE0tiFAwilMziFEzhk8xh1AyiFAzilM1ilQ1iVI0iFEziVIzhlAygUwtgEovf0kufEcufUYtfEUtgEkvilU6jVk9glAzekYpf0otgUotekImeUAjfkYohEwtgksrgUwrgkwrhE4tiVIwj1Y1jlc1jFMziFAwhU0th1Avi1Qyj1g3jFY1g0sqiFAxhE0thU8whlAyg00vgEwugksvhE4ygUwvfkktgkwwgksvfkYre0MqeD8nekEogUgvgUcvgUcsfUMoeUEjfUQngkcqgEcqekQnekQpekUqfUguf0sxfkswfUoufkovgUwxgEsvekcrfksugU0wfkstfUkrfEgrekcofkorg00uhE4uhU8vgUsrfUkogU0thVAyg04vfkgqgkwth1IxiFMyhlAwhlExiFIziVIzjFQ1ilU1h1IyhlEyhlEyhE8wfUkre0gsekcseEUreUUtekYse0YshFA0hVI2fEgscj4hdkAje0UnfUMofkUphU0whlAxgEksgEsthE8viFMxilUzi1QyjFU1i1MzilMzhk4wiFExi1QzkFo5j1k4hU4thU0thU4tiVIyi1Q1h1EyhE0wgUsug04wg04xgUwvgkwwf0ktfEYrfUYue0cuekUsfUcuf0gvgkcshEgvdzsfeT0hiE8xhk4wgk0vfUgsgEovhVA1hVE2gU4zgk80gU0xf0swgU0xfEgsf0svgU4wgU8xg1EzhFM0e0oqekoqfEoqgE0tiFIyhVAwgUwtgU0vgk4wgk0vgUwtgEsrhlAwhVEwgUwsg1AwhVEyhlEziVM1hlMzhE8whE8wh1IzhE8wfEore0ote0sveUkvekowfUoweUUqfUwvhVM2f00vdkMldUAkfEYqfkcqfkUqhEwyg0wyfUcrfEgqgk0uhFAwiFIzh1EwiFEwjFMzilM0hk8xiFEyjVY2kVs7kVs7iVIyhk8vhk8uiFExiVIzh1EyhU4wgkwvhE8xhVAyg08xgEsvekUpeEMoeUUse0cue0ctf0wygUsygUYsf0Ipej0gg0cqhk4wg00uhlEzg1Azh1M3ilY7hVE3fkwwgE0xfUsufUouf0oue0cre0crfEgrfUstgk8yhFI0fEwseEgod0YmfUgohE4vgUwtfEkqfUosfkstfkotfkosfUgpg00uhU0vg0wtg1Axg1Axg04wg00vgk4ug00vh1AyiFEzhU8ygk4xgU8zfk0ye0syfEwzgE0zeUYsfksuhVI1hVQ2fUsvf0kth1E0hE0ye0MpfUctfUkueUYqeUYqfUosgU0thU8whk8viE8xh1AxiVE1hk4yhk8yiVIzi1U2jFc3iVMyjVc3i1Qzh1Ewhk8whE4vhE0wg00wg04whVAyhE8ygEsvekUqd0ModkMqekcvfUsxg1A2g041f0YsfEEngEQnh08xeUUlekcogk8wgU8yhlM3hVI3gE4zekkufEoufEouf0wweEMnd0QneEQnd0MmeEUoekgre0otfEste0kqd0UmeUUlfUgpekQmeEQlfEgqfUssfEkseEQnekUmgUorg0wthU0vhVIzhFAygk4wgUstgU0thE0vh08yh04yhU0xhE4ygU4zfkwxe0syfEwzgU0zf0sxf00xg1I1hFM1gE4whFA0i1U6hE8ze0crekcreUgseEYpeEUoe0gqfkorf0srgkwuhU0whUwxh04zh040h04zh080hlAyiFI0iFMzjlg6jVc3i1U1ilQ1hE4wg0wvgkwvf0osgEstgU0wgEwvfEktdkQpdkQreUcvekkvf04zfUoxdkAlekIngUgrgUssc0Ehd0Yleksqfk4wglEzhlU4ilg7gVM1fk0wfkwuekgseUYpfEgrfUgrekYpeEQoekUqekgsgE4vf00ufEkqekYnfkkrfkkrf0stfksteUYoekcpfEgreUUlgUwtg08vhE8whFMzhVM0g1AxgU4vgk4vg04whU4xhk4xhE0wgkwwgEwyfEovekkxekkxfkkwgk00gU4xf08zgFAyf08xglAzgk8yfksue0ktfUsve0otdUUndkMle0cofEcnfEYngEkqgkotgUgtgkkwhUw0iE80hlA0hE4xhlE1iVU3h1M2iVU3i1c4jlg7g00vgUsug00wfkgrfUgrf0sugEwwfUsveEUqeEcueEgvdUQqd0Ysd0YsbzwhdD4jfEYoeUcnekopeEkoeUopekssfEstfEstfk4xfU8xfk0wfUsueUUpfkotfkosfkkre0gqekYpeUUqekcsfEstfkwuekgpeUQme0cpfEgpfkstfkwueEYodkMmdkQmeUYngU8wg1Axg08wgk8wg1EyhFEyhFIyhVEyhE8xg00vg00vgksvgUwvgU0yfkswfEoyekYvfEYugkw0f0wwf04zgVI1gE8zf00yekYre0Yqfksvfk0wfEsudkYndkIkekUnfEcofkcohEwvhUwvgUgvgUcvhEsyh082hU8zg00xhlE2iFQ4gk4zf0wxhlQ3hVE1e0cqe0YqgUwwgU0vgEwugU0wgE0wf00xe0sufEsxeEkvcEInc0Mod0Urc0Elc0EkekkpfUwsg1Iyfk4tfk0ue0ose0krd0YpekktfU4wgE0xfEktd0QngEwvf0stfEgqekYpekYqeEQqeEUreUcqe0gsd0QmdUIkeEUneUYnekkqe0sseEgpeEcpeEcpe0orgE8wf0wugE0ufkstfkstgk4vhVAyhlExgk4vgEosf0orgEotgU0vgE0xfEkufEovfUgvf0gwhlA3gE4xfk8yglQ2fk4xf0wwekYofkgrgk8yfkwufEwsfEkrekUmfEUmfkgohEoti1AzjlI2hkoxhkoxilI5jFQ7iVI3hlA1iVQ4i1Y7gUwze0cuiFU6h1I4gEwxf0wwgk8ygU4wgk4vgEsufkstfkwve0wue0wwd0kucUMndUUqeUoveEcqd0YpfUwtg1MzglAwfkwsfkstf00vgE0ve0osfEwuf08yf00xekkseEQogEwwf0sufEkse0grekcreEYreUYseEYqd0Ypc0Akc0AjdEElbjwhcT4kd0Qqd0YrfEowe0ovdkUpeEcreEYqfkwvfEgrfEYpf0krg00vhE8wgUwtf0orgEosgEstgE0vgEwve0gse0kufkkwgUwyjVs/g1IzfEwugFEzfEwugEwwfUgqgUswhlE2f0ktgEsuhk4yg0wuh08xjFM2iVAyh00wiU4yhUktiEswkVE5k1U8kFM5iVA2ilE4i1U7gUsze0UujFc+iFM6hlM4hVM3hVM2g1EzgU0ufEkqe0YpekcqeEkreEksdkcsc0QpdkcsfEswekkteEgre0ssgVAxfEgrekYoekUng1AxgU8wfUste0osf04wfEoseUgrd0UofEgsfksufksufksue0gteUcteUYsdkMndEIlcz8jdUEld0IodEAldkIoeEQqd0QoekgtekgtdEMmd0UpekgsfUktf0ktf0gsgEgrgkotgkstgEorf0orf0orfUkrfkosfkosfEktfUouf0ovfkovhVM1fk4vg1Q1ilw6gE0ue0ksfUYrgEgthU4yfkUrekEmgksviE8zhk0vhU0uhEsthUwuh0wvhEgshksvi1A1jFA2i1E2iE81h040h082f0cue0QrhU41g041gE0ygk8zg1EzhFIzgEwue0gpekYoeUYod0YodUYndUcqckMndkYreUktdkUqd0UpeUgre0krfkosfkkrgEstgU4xgU4ye0oteUcrekgseUcreUcreUcre0csf0svf0wwfksveEcqd0UrdUQqc0IldEAleEMoekUpekQpeEIneUQpekUreUUpe0gseUYrdUMneUYrfEgtfUgsgEgtgUktg0gsg0osgUorgEkqgEorgEssfkkqe0cofUkrg08xh1I2gUwwe0grf04ve0opgVEvi1g3g00ufkktfUcqfUYsgEgue0MqfEMqg0wxhE0xgUksgkoshUwuhUstg0grg0gshEouhk0xh04yh08zhU4zg0wxgUkvekModz8lekIphVA2gE4zgE4xgU8xgVAwgEwuf0ssfUgqeUUndUUmdEQldEYpdkUpd0Ysd0Yrc0IndkQpfEkvfUkvgk4ygk4whFEzf00vfEwveEksd0creEcseEgseUgte0gte0cse0csfEkte0gsdEImckAmckIobz8kckEleEUqfEcre0QpeUImekQoekUqfEcsfUkue0gteEUpe0gsfUkugEovg0wwg0otg0gqhEoshUsrgUopgksqfUkoeUUkfkkogU0thE8wi1c4iFM2fUkrfEorfEspgVAuiVY1gkwsfkgrfkcqfUUrf0YrfkYtfkYsfkkufkgsfkgpgEorg0wtg0osgkkrg0wug0svgkwvg00xg04whE0whU0wgksugksvgUgte0UpfkovhFI0hlM1hVM0iFc2hlM0g1AwgUwuekYodkMldEQldUYpdUQodkQqdUMocD4kdkQpfUoxf0wxgU0xgkwwgE0we0gqdkUpdUUpd0cse0sweUkteEcseEYrdkIpdUEneEUqeUcrc0ImcEAlckIocEAldUQpeUcrekYrfEYrfUYqfkkufkkue0creUYqeUcrfEgsekYreUQpfkgthU0xg0otgUgqiE0vilIxhk0sg04sg00sgkwrg04tgkwsf0kphE8vhE8wgEssgE0ugk8uh1IxilU0hEwsgEksgkktf0ctf0YrgEgugUovfkktgUwug08wgkwsgkssgUoqgkssiFE0hU4xfkgre0krfUssgk0uhk8wgUkrgUkrhUwugUosfUcqhlI2h1Q3g1EzhlEyhlI0hFAxf00tekgpeEgoeUkpdkcpckElcj8lcT8lcD4jd0QpfEkvfUkwgk4zgk0wfkoudUImcT8kckAmd0gsfE0xeEgtdEIoc0Emcj0lc0AmeUYqeUcsc0MnckMpckUrb0Emd0cteEYseEUqe0csgEsvgk4yf0svekUqeEQpfUkugEswekUrdkAlfEUqg0swg0stg0osiFAxi1MyhlAuhE8thVEvhlAviVQyh1Ewf0kpe0Ulfkgpfkkqg04vhFAvh1ExjVU2hk4ugkktgkougUkvf0cugEkvhE0yhlE1iFM3iFI0hk8vhk4uhU8ug00uiFM1hlU2fU8vfUwuglAxilY3h1Ewg0ssg0sqhEsshEwueUMmgk0xiVQ4h1E0g04xgk4vf0wsfEkpekcofEsrfEsrd0cpckAkcD0kcj4kdEEne0gtfUkwfEgvhVA3hlA1f0wvd0ImdEAldkQnfEoufkwxdkUqckEmckAmdEEmeEQrfEouekgtc0MndEUqcUUraj0icUEockIodEMpeEYrekgsfkovfUkuekUreEMpfUgugkwyfkgve0UqeUMog0wwhk4whU4vhlAwhU8thVAuhVEvg08tg04siVMyjVc2i1Q0iFEyg00teUMjfEYng04uiFIyj1c3iVEyg0sug0ktgkoufkYsfUcrgEouhlE0h1E0hlAyhU4uiFAviVIxh1Eyh1M0hFM1gFEyglI0hlU2jFg5jFY1iVExiE8uiE4viE4xekQnfkkth1M3iFI1hE8wgEwsfEgoekcne0gofkwsfUwsekcrdkMnd0Mpd0QpeEQqfksxf0syfkkxhlE3hlA2fEksfEcrf0ouf0otfUktfEote0gtd0Urd0UqeUYsfEgwfkwyeUcsckImdEUqcUQqajwjbj4mcUApdkUtekkweUgud0YseUctfUkwfkkwfkgvf0kwgUoxgEovgEothE4xh08xhEwtf0cogEopg04sgk4rgEspgUophU4uiVMyi1Q0ilQ0iVEye0UlekQlgUsriFExjlU2iVExhEouhEougEkse0QoeEIlekQofkkrgEotg0wtg0wrg0wrh08vjlc3iVQ2g1AzgFAyg1I1h1U3h1Q1h1Awh1Awi1IxjVU0i1MzfUYoeUMkfUcphlAxilQ1g08vf0sqfUkpfEkpfkssfEoqekgre0ksfEgufEUsekQqfkswfkoxfUgwhlA2hVA1fEYrfkgqhEwuhUwvfEcpd0Mnd0QoeEYqd0cqd0Uqd0YseUgudkQpcUEldEUrdEUscEAocT0ndUIseEgwd0Yuc0MqdEQqeEYte0gvfEgvfEYuf0gvgksygkwxgEougksuhU0whEwuf0gpgUopgUsqgUwqgUsqg00thU4uhk8wg0wugUkrhk8wilM0gkste0UmgUorjFQ1hE0ugUgsg0wvgEotd0Ikd0IlfUcsfkgtfkcshE0vg0wtgksrhU0ujFY2iFI0gk8xgU8yhFI0hlM1h1EzhU8uhk8vjFQzjVU0h08vf0gqekUmgEori1U1jlg4iFQzg08ugEwrf0srfkoqfksufEosfUgseUQqeEIoeEMpe0UrekMqfEUsh1E3h1I3f0gufUYqhEsuh04xfUgsdUAkdEIleEYqeEcsdkUqdUUqdkUrdUQoc0MndUQqd0YtdkUtdT0odUIseEgwc0Msb0AockMqdEMqdkMpd0MqeEMqe0Ysf0owgEove0YqfkgrhU4xh08xg0wthU0uhE4tg0wshE4uh08xhk8wiVE0i1Q2g0suhEwujFQ3hU4vfUYohE0ujFQ1hEwugEkrgkwvf0ksdUAiekUnf0otfUcrfkgsh1AziFIyhk8vhU4uhU8vhU8wgk4wgk8xg1AyhFAxhlExhU4uhk8vjFUzj1Y1iVAwhU8vgEoriFIzkFk6kFk6jVY3ilU3hVEzg04xf0oqfEcqfUgrfkktfkkvfUcsfEYrfEYsfEYsfkguhlI4h1Y6gUwyf0YrhEoviFA0hlA0fksuekgrekktekouekoueUkvdkYrd0crd0UpdkQpd0Urd0UtcUEpckErdUYweEkzdUcvdEUsdUQreEcte0guekcsekcsfEgtfUoufEYqfkgrhEwwh08xhk4wh08whk8wg0wthk8xhE0wfUYohU0wmGFElF0/gkose0IlfUUmiFAyj1g5i1Q1hk8xhU4xgE0uekUndUAieUQmeEQmdkAjfUcriFE0hU4ugUkqf0kphE4uh1Eyh1IzhFAxgk4vgk0uhE4vgkoqgksqhk8tilIwi1Iyhk8vgksriFExjlg4jVY2jFQ0i1Y3ilY3hlEzf0otfEcqgEstg04xhE8yf0swfEgtfUgufEYsfUcuhFI3iFc7gkwyfUUrgkouiVI2iFI2gU4wfE0vfEwwe0wweUoveUgud0cseUgseUcqeEUpeEUqeEUtdEMsckEsdEUvd0gzdEUvcUEqcEAmd0Yrfkwwfksve0gsekcqfUktf0ougUougUoug0svhUwviE8xhUwuhEwuiVE0hU8yd0AjgEkrlV5Ak10/fkYpeUAifEQmi1Q1kFk6i1U2iFI0glAxeUcocUAhdUIkfUoseEUocj4hekUpgU0ve0YoeEIjeUIjhE0uhlAxh1MziFM0hVAwgUwsgEkof0cngEkng0sph08ti1Myh1AvgksqiVMykls7j1g4iVM0iVM1ilU3h1I0gUwugEstgk0whFEzg1AygU0xf0ovf0swfUctfEcthVA1iVU5gkwxekQpg0sviFE0gEsudkImdUUoe0wvfU0xdkYqcEAkdUQne0gre0gqeEQneEUpeEUsd0YtdkYvdEUudEQucEErbj8nbT0ic0ImekgrfEksekYpeUYpfUotf0ktgksvfkcrgUkthUwviU8zilI0h1Ayh1AziFM1g00viFI0jFc5hU8xhU4wilI0iVEygkssiFEyjVc5iVM1f00ud0UmcEAhcUIjfkwugk4yfEgsfUgtfUgsekUnf0org04uhU8vhlAxhlAwiFIyilM0hU4uf0cnf0cmhUwrhk8rhEwoilIwiFEvhU8tjVc1k108kFk5iFI0hVAxh1IzhlEzhE4whVAyh1I0gk8xf0wugEsvgk8yhFE0f0ovfUgtgEsvf0swgEswgksxi1I4jFM5g0sxf0ougk4yf00wekgreEcqekgrfUsshFEyf0steEUneEUod0UrdEQqdUQtd0cvdUcwc0QucUEpbz4kcUAkdkQneEUneUYpfEgrgEwvfEcrgEovfEYqf0ktg0wwhU0wh1Azh08yiVI1ilc5i1c5jVg5ilY3hE8whlAwilMziFEygkwshU8vi1U1hlIygE4ue0oqdkYmeEUnf0wvgE0wfkouf0ovf0svfkosgUwuhE4vhlAxhE4uf0kpg0wsi1Q0jFQ0h08uhU0si1IyjVQyiVAujFQxjFUyjFYzjVc1jlg3i1U0h1EyhU8xhE0vg00vhE4wh1EzhU8xfkote0cpf0stg08zhlM2hE80gU0yfUgqe0YofEYpgUosiFE0ilM2hE4xgk4wgU4vhFIyglAwgk8wgE0uhFExhVEyf0steUcpekgreUYscUEmc0IqdkYueUkydkcvc0Qrc0Inc0EldUIld0MmfEcqgU0wgkwwgUsvfEcqfEYqgkwvhk8yhE4xhU8xgkwvg04xiFQ2iFQ1ilc4i1c4i1Y2h1AwfEYmgEkph1Ixh1Ixh1Awh1AxhFAwgU8vfUwse0kqfkwuf0wufkosfkougUsvgUsugk0vg04viFEyhk8wgEkpg0wsjFU1kFg4jFU0ilIxjVQ0j1g1jlY0j1c2j1g1j1k2jVc1i1U0iFExhk8xjFY4hlEzgUwuf0sthE0wg0wvgEksfUkqgEwvg1AzhFAzg04xgUwvf0osfkkrfkgqgksuiFE0iVQ3hE8yhE8yglAvglAwglAvg04wg08xfkkrd0IldkIkeEgpeUgreUctckMoc0IpdEQsdkYuc0Qsc0MqdUMpdEMneEUoeEUnekYpgEwvhE8yf0oufEYqgEothU4xh1Azhk8xiVEzilQ1ilQ1iFM0ilY2h1MzfkgogEkph08whlAviVIyhFAvgk0sh1ExiFEyhk8whFAwgU0ufkorgEwtg04wgEstfkgsfUgrfUgqhE4wh1EziFIzh1AxhE0th1AwilMziFExh1Awh1AvilIzjFQzjFUzjFQzilMyiVMxjFU1jlc3ilM0jFQ3lF5Bj1k8h1E0g00whU0wh1AziVI1iVM1fUothFE0hlI0hVI0g04xg04uhE8vhE8vilQ1kFo9ilU5fkotfUkrhFIxfkwrfEopgUwuh1I0fkoreEMmekcpfEsufEsufEsweEktdEQqc0MqckIpcUEmc0Moc0MmdEIleEYoekcpekYof0othU8ygkwwfkcrg00vhk8yhk4yg00vh1AxiFEyh1EzhVAxhFAvhE8uf0gpgEkpg0wsgUwrh1ExhVEwg04tiVIyi1Izhk8wg04ug04wgk0vgUwuhU8xhE4wgEktfEQofEUngkothU0whk4whU4vhE0uiFAxiE8xhU0tg0ssg0wtiFAzi1U1iVMzhlAwhU8vhE4uiVIzjVY3jlY5kFg7kVk9k1w/kls/jlY6jlY6kVk9kls+kVw+i1g7jlw+i1k7hlM1gk0viVIvjFQyiVEyjlg4kls/gEwveEQnhlI1h1U0gU8tgU4th1I0hlEzgUwtf0osgEwufk0wgFA0g1I3f1A1eEcudEQpckInc0IndUUpdUUodEImeEUnekcqeEQne0cqgEsugEovfkgsgkwvhk4yhk8xhk4wiE8xhU4vhE0vgk4vgU0sg08ug0wsg0sqhEwsgEsqg04ugE0rgEsqhk8viVMziE8xgkwtg04vhE4wgkwuhE0vhU4xgkoufkYpfUUofkcpfkYpgEkrg0wuhE0uhlAwh04viE8whk4wgk0uhE8yiFQ1ilQ2iFIzh1EyiVM0i1Q2kFg7i1Y4fEYphlAzkFs9klk+iVE1ilE1kFg8l15BlV9BnmhJlmNCjlo6h1IxhE0sjlczj1c0h08vilQ0kVs+e0cqeUUokV1AiFc1iFY0h1QziFI0fEYoe0Yne0YpekYpd0Upe0svf040fk0yekgveEYsdUMpdEMod0UqeEYqd0UpdkQneEQoekYqe0csfkkvf0ovfUgsgUwuhlAziVI0i1Q1iVIzgkwtf0orgEssf0sqhFAvhlEwhE0sgksrg1AvgU0tf0opf0kohU4uiVEyh08wgEorgEoshE0vhE4vhU4wgkstgUksgUktgUksgEkrfkcqgEoshU8whlAyhlAyiE8wilEzh1Ayg00xgk4xgU4whVEzh1E0hlAyi1Q3kFs9mmVKhlQ5WScNgU81h1U7iVQ6eUQmeD8jhk0ul18/nGNDll08jlg2i1Y0iVQyiFEuilMvi1QwilIyj1k5klw+g08wfUgriVU4g1IwhlQzhVIwg04vfUcpfEYoeEMmdUEkd0YqfUwxe0owekgufEsxfUsxeUcsdkQpd0UpekgreEYreEYpe0gsgE0xfkswfEgtfEktfUktfkotgUwuhE0vilM0ilM0g00tgk0ufkwse0kng08uiFIxhk8uhE0uhVQyhFAwf0opgUkph1AwilEzh08xgEorfkcogEoshE0vhUwvgEcqgUcrhEwvhE0vg0sugEksgUothU8yiVI1iVI1jFI0ilAyhk0wh1AziFI2gU0wfEgrgksuhU4weUMmeEMmg1A2fE01aDkhZDYddEUtg1E3i1Y4hE8xgUgpjVMynGVDomdDkVk2iFEvhE4shU8sgEomilIvi1MzilEyiVEziVU3gEsvgk4xhFIxgU8ufEkofkgqgEssgkwufEcrdUEmeUcrgVA1fUsyeUcufEowe0kvd0YqdUQodkUpeEYqeEYreUcrekgtf0wxe0kudUIoeUUrfksvfEgrekYnekYnhU4viFIyg00thVAygE8veEYlgEsrhlAwhk4uhU4vhlQyhk8wf0kogEkphlAwilEzh08xgUssf0gqgUsshU4vhUwugUcqgUcrhEwvh04yhk4xhEwvhU0wiFE0i1M3iFA0h00whksvhk0wiE80h1A1h1E1hlE0h1AzhlAwekUldkUnhVc7il9HgFU9dUkxcUYueEougVAxhlEwiFEuj1UxlFo2lFUwllw4jVc0gkwpgkwpfEQlh08wjFQ1i1IzilI1iFI0fUgqfEcqh1U0gU4tekcmgEosgUsthFAyhFA1ekcseUcsgE4zfkwyeUguekgvdkUqc0ImdEMndEQndEMnd0UqekkteUgsfEsveEcrdUMofEswglAzfUsteEYnekYng00uhU8vgEoqhVAxglAwe0kngk0shU8ugksrg0wuhlIyhU8xf0oqgkwshVAwh1AxhU4wg04vg00uhE4vhU4vhEstgUkrgUgsgkktgkotg0svhE0xhE0xhU4yhk8zhUwxhEovg0guhEkvh04ziFA2h1A2hlA0hEwwg0sugkwtfk4vgVM3i2BIjWJKg1hAd0w0dEYreUkrgUsriE4tj1UylVk0lFMvmV08jVQ1gEkqfUYnf0cogkoriFAxjFQ1h08yhE4wfEcqfEgqiVc2g1AvgEwrhE4wg04wfkosfkovekgtdEQoc0MndUQpdkYqd0crdkYqdkYpdkYqdEMncUAkdkYpfEwweEcseUcreEcreUgshFI2g1I0fk0uf0ssgEsshE4vhE4uf0gogkwthlExhE8uhlExhlAwhEwthU4vi1U2hlAxg04vhE8whFAxhE8wg08whVAyhVAyhFAxgk0wgUougEgsgEgtgEgtgUkugUsugkwwgkwwgUovgEkug0owiE4zhkwxhksxhk0yhk4zg00yf0kte0Unfkcoi1U0h1IyeUkqeUsvfU80fU80e00yekosfUgofUclgEckj1Muk1czlFMwk1U2iVEyhk8xhk8whE0uhE0uh08xjFU3gkotgk0wgUwvhVEzgE8uf00sgEsrgUstgEstd0MmckAldkQpekktekkueEcrd0Yrd0crdEQoc0ImdkUpdkQpc0IneUgsf00xekgse0ktfkwvgE0wilY6h1U2hFAxh1MzhVAwhk8whU0ugUkqhEsuhk0wilIzjVY2jFU1ilIyhE0uh1AyiVM0hlExhE8wg04wgk4wg08xgk4xf0wufkotf0otfkcrfEUqfEUrfUYsfUYsfkgsf0kugUsvgEkufkcsgkovi1A2iE00hkwyhEwygkowfkkufUgsfEYpf0cniVEvg04sdUEhdkIidUUndEQnfEcogEwthU8uhk0ri08qkVYyj1IwjEwsi08wiU8xilI0i1Q1h1AxiVI0h1AyilM1j1g8ilU4hFAzh1M2fUwre0kofkgpgEksf0grdkIlcD4id0UqfUwwfUswekkte0oueEcsdkQpdkMoekktf0wwfUsuf00whVI1gU0wgUwugk0ugUwsiFI0jVk4ilQ0iVMzhU4uhEssilAxh00viE8yiVAzjFU3jVU4j1Y5ilI0iE8xh08xhlEygUwtf0wtgE0wfkstfkstf0wveUgreEYpekcreUUpd0IoeEIqekUsekUsekYre0YrfkktfEcsfEYrgEgthk40g0owhEoxhE0zgUwxe0YrekYqe0YpfkgohEwqfUUjeEMigk0rhE8ugUsrgUwsgk0tiFAvj1Q0klc0klY0i1Eth0gphksshU0uhk8xiVI0hE0vhU4wfUYpfUYpi1U5hE8zfUotgk8zgVAwfUorfkkqgUosgUsufEgreEUpfUwwfUwwekgsfEovf00yekgtd0Uqe0gtf0swgU0ygU0whU8yh1EzhE0vg0ssilEyj1c3j1Y1j1g2klk7jVQ1h04vhkwtik8yjlM0kVc5j1Y4klk7jVY4jVY4i1Qzi1I0iFAygkwte0cpe0krf00xfEsveUkre0oue0ouekkteEYrd0QpdUMpdUIpd0MreUQsekYsfEgtfEgteUUrekUrfUcsfkktfEUqf0kthE8zgE0weEUndUIkeUUlgUsqhk8rfkYifUYkiVIwi1QziVIxiFExgksrgUgmhk0silEwilAuhEspf0QmgkkrgUosgEksgUotfUgqf0otfkgrfkgsgUswfEcsd0MnfkwvhVU1gE0ue0UoekIleUEleUUoeUYpfEotgE4xgE4ygk8zf00xeEYqekYqgUwxg04ygkwxf0ksf0grhk4xiU8yh00ujFAxklU1jlMylFg2k1k4i1Exi08vkFU1kFQ2llo7lVk8jFQ1jVQ3ilI1jFQ2jFQ1i1M2iE8zg0wve0crekgsfk0xekgud0YrekkufUsxfEkweUYseUcteEctdkMrdkQrd0UreEYse0kufUove0gue0gueUYrekYrd0MoekcrfUwve0otdkUnd0YofEkphlIxjVc0gkspf0clg0wqg0wrhU4uhk8vf0goekMlfUYnf0gpfkgqfEUoekQnh1Azh1E0gEotf0osekUpgUwvg04yhVEzgk0wgk4ye0ksfkovhlU3f0wufEYpekEkekMlfUgqeUUofksug1E0gk4yfkktfkougEsxgEwxgUsxg0wxhk40iFA1iFI1iFI0gk0ugUwrhVAuilIviFEsk1g2kVg2ilEujlMxlVk5jFAwlls7llw9j1Q2jVQ2i1M1iFIzjlc5iVM0hk8xhEwwfUouekgre0kueEctdkUreUYteEUtd0MrdEAodUEpeEYueEYudkUsdkQrdUQqeEcsekgue0owfkwyeUcsekgteEcreEYqeEcrd0cqeEgrfEstgEwuh1Izjlg3hE0sfEYlfUcnfkgogEstgUwue0YqekUpfUgre0YqeUUpeEUoe0YrhVI1gk4yd0MndkIlfEgsfkkve0csekYqfUkshVI2ekYqcD4iekcrfkosgUktfUYpfUgsfkwueEYpeUgrgU4yf0ovekUqfEcsf0swgUwxgEgugEcuhU0zilM3jVU4i1U2h1IyhVAtiFEvi1Mwi1Mvklc1lFs3lFk2lFc0mFo5ik4tlFc4l1s8l1s8lVs8j1Y3i1MzilM0h1EyhlAxf0kreEYodUImdUMpdEQpdkYseUctdEIpcj4mcDwkcT4mdkQsdkYsdkUsdkUsc0Ipc0ModEQqeEguekowdkYrdkUrdkUqd0crd0grdkYqdUYpeUksfUosgk0wh1ExfkgoeUMjfEYogEsug04ygEwwekctekctfUoveEYrdUIpdEIpdUQqfEovd0UqcT4jdEElf00yfksxekcte0gtgU0zfksvcT8jckAkekgre0YpfkktfEQpeUMnfEksdkMobjofekcrhlE2gEsxeUMoekMpgEgugkovf0Ysgkkvhk0ziFAzi1M1ilQ0iFIxi1Qyj1czkVgzk1c1mV46nmM+ml05lFczjU8ukVMxkVMylVg3l1w7lFo5jVYzi1UzhVEwgEwtfksqfUgrdkMnckIldUUqe0owfEsydUQrcj4ncD0mcz8odUMrdEMqdkUseUgvdEQrckInc0MqdkYtdUUtckMpb0Ambj8lcEEmc0Qpc0Upb0AlcUEleUcqfUgsfkkqeUMldj8he0Yqf0ovf0wyfksxeEYud0Urd0UsdUMrc0EpckEoc0IpeUgueEYseEYre0kueUctd0UrdUIqekkufk0ze0gwbzwjc0IoeEUqd0MnekUqeEUpdUEmekcsdkMpcT0ifkovjVk+hlE2e0UqekMpf0ctgUgufkQrgUYuhUswiVA0jFQ2jVU2iVIxjVQxklczk1k1lVk2ml87omZBnmA8lFYxllc0llc1klQylFc0mV47l106j1c0kls5ilU0gk4thVExg08wd0YncUEjd0Yrf04ye0ovbjwjazgfbzwkcT4mcT8ncD8lc0Ipd0cudkQsckEoc0IqdEQsckQqc0QqcEIob0Amb0EndUcsdUctbT8kbT0idkQoeUQpeEIldkAjdkAje0UreEQrdEEpdUQrdEMrbz8mbz4lcT8ockApckEpdEQreEgueEguekkuekgueEUsc0EoazoibD0mcUMseEQvcz8peUkxd0YsdUIndkIncz4jcT0jd0MpeUUrd0Mof0sxiFM4gUswf0gtgUkugUgsgEUrf0IphEcuiU0zi1A0jFI0jFIzh04ti1Euklczl1s3lVk0llo1nmA7nF45lVUxnl86oWA9nl46nF06m146l1s3kFYzl148kFo4hlAviVQ1hlIyfEgqc0Ejd0UogE8yeEcsaTgdZTUabDshbTsjbjwkbTwjcD4mc0EqckAocT4ndEIqc0Mqbj8mbD0jazwjbT4lb0AncUIpckMqbT4lbj0ldEEndEAmcTsfcjwgdUAkd0Eobzwkazkhbz4mbz8nazsjbDskcD8oc0IrckIqdEMqdkYrdUQpdkUrdkUrekgvc0MpbT8ocEMtcEcycE42a0gvaz4obT8ndEIpe0cvcz8lbTkfcDwhd0MpekYsfEgtgU0xgEsvgUovgkougUYrg0cthUgujE81kFI5jlE2kFU4kFY3iVEuilEukVcyl1k2k1g0llg0llkzl1kzmFcyoV87p2NApGI+n187mls3klUykFQyklk3j1Y2hU4uhlAwhE4vgU0veUYpeUYpf00xeUgtbDwhZzgebD0kbDskazsjbDojbjskcT0nbTkjbDkjbz4obj4nZTcgYTQcZTghb0Erb0IsaT0naj0nbT8ocEAqcUAocDwkbDgcbjoecz8kcDwkazkiaTghbTwmbDwlaToiazsjbz8nc0IqcD8nb0Amc0IocD8lcT8ld0QreUYtdEMqbkIrb0YycEo3a0k2Yj8rYTklZjkkcEAoeEYud0IobjkgazYddUEnfkovgEwxhE8zhU4zhEwwfUQpgUUpikwzkFI4k1Y7klU6jVI0j1U3kVg4jVY1jlYzlFw3mVw4lVo3llg1lFYxlVYwm1s1oF85p2Q/p2RApGI+nl46mFo2k1c0lFk2kVg3iVIxgkwsgkwuh1M1gU4xekYqeUcrdUUpbkAlbD8kajwiaTohajkiazkjazYibDcjbTgjaTcjaTcjZzcjZjcjaTwobUAsbD8raz0pbUAscEIvbj8razsncD0ncz4ocDshbzwicD0lbTsibDwjbDwkbT0maToiZTYeaDcgbj0lcUAobj0kbz4kckAmbj0ibz0idkQpdkUrcUIpa0Isa0Qxbks5bUw8ZUExZDwqbEEtdkYvfEozfkcvdUAnbDcecz8lgk0zhlE2hE4yhEwxgkotfkMngkcrjlA2klY6klc7jlM2ilEzjVU4kFc5kVc4lVo4mV47ml46mVw6l1o2llgymVozoWE7oWA6o187pWM+pWM/omE9nmA8l1o4kVY0jlU0iVExgUssgUwuiFM2gU4ydkQodEIncEAmbD4jbT8lZzshZzkgazwkbj0mazcjaDQgajYiazgkbTwobDwoaz0pbEAsbkIvbEAtbEAubD8tbD8tajsqYzQgZjUfbjsmbzsjbjwibjojbTwjbj4mbT0lbD0majskZjcfZzcfbz4mcEAnbjwjcUAmdEEnbTogcD0keEUqbz8laj0kZz0maUMtbUw3bUo5ZUIwZT8tbkQwdEgxe0kyfkoxekUscj0kdUEngEswgEswe0Upe0MngEYqg0criEwwjlI2jlM4jlQ4iFIziVEzjlU5kVc6kVU4lVk4ml07m147ml05mVw5mVs3nl85pGY/omE8omA7o2I+oWA9ml05mVw5klY0ilEviVEwhk8vf0krf0stgk4xfUsudkUodUUpdEUqbD8kaDshaDwiZTgfaToibz4oazklZjUfZTQfaDciazomZzklajspbkAtbkEuaj4rbUAuaTwqZDckYzMiXy8cYjAbbDkkbjwjbDkiazkhbj0kbz8mazwkazwlbD4maToiajohbj4mbT0lazohckEndUQpckAmdkQqd0Urb0AmbD8mZz0lZT8oaUUwZkQuY0EsaUMubkUwbUIrdEMsfEgvekcud0MpekUrfkkufUcsfkcrhUwwh0wwhUktiEwwjlQ3jVQ3iFI0hE8viVIzklY4klM5klI0lVU1mlk5oF8+n2I/nV49nF86n2I7omQ+oWE8n2E8oWM/nV88llo3lFk3jlUzi1Myh1ExgU0tfEgqfUotfUsuekktdEQodUUqe0wxdkkvajwjaDsiYzYdZTYeajolajolZjciZTYgZjgiaDkkYzYhZjclbD0rbkAtaz4rbT8sZzknYTMiYjMhYTIfZDQfbDskcD0mbDkjazkhbTwlbj4lbDwlbDwkazwkaTohazwjbz4mbDwjaTkgbz8ldkUqd0YsdkYsdEMqcUMnckQoaj8kZj8ka0Qra0QsbEYucEYvbkQtaz8nb0AoeUcue0cueUUqe0YsfUgtg0wxjFU5lFo+jFE2gEYphEsujFU3jVg6iFY2hVAwilM0lFc5k1M5k0wxlE0xmlM2pWFCp2VEn2E+m2A7m2A6nWE8m185m105nF88mV06lFo3k1o3kFc2jVc2iFMzf0wuekcpe0ksekgsdkUqbj4icUEmfk00fEwzbT4laTwhZDceZDYdaDkjbDwnbD0oaTslaTsmbD4paTsoZzkmazwqcUIvcUQwcUMuaz0pZzklaDklaTkkazokbjwmbz0nazkiajghazojbTwkbT0lbDwkaToiaTkhaz0kcEEobj8maz0jbD0ickIodUUrc0UqcEEmdUYpdEYpaz4ga0AidkstelA0dksyckYub0EpcEAmckAneUcsekYseUQpe0Yrf0kthE0xiVE2ilE1gkktekEmgEotiVY5ilo7hlU4gk4wi1AzlFQ4lE80lUswlUovl1A0o1w/pWNCnF89m187mmA7nmM9nmI9ml45ml46mV06lFo3klk2kFc2jVc2iFIzgE0vekgqdkUoc0MmcUElbz4idEMpfEsxeUgvbj4laTogZDYdZDUcaTojckIscUMtaDskZDcgaz0oaz8raDolZzgkbT4qckQvckQubkAqcEAsckItcEAqbz4obz4nbj4majoiaTgfajkhbDsibT0lbj4mbD0kajsiaTwibT8lbkAmbT8lajwhaz0ib0EnckQpckIofEsue0orbz8gcUAhfk4vhVM1ekosdEEldUIodUIndUIneUMpe0YqfEYqfUgsgEoufkgseEMmd0IldUAkcUAkekwxg1c8glg8flE1fEsuhU8xkFI1k1E1lk4zl04ymlA0oFk9oF0+mlw7mF06ll04mF85nmE+nmM/nGE+nWFAll07klk4lVw8mGBCi1Y5gk8yekkre0oteUktckQocUEmekoufEsxd0YsdEMpbD0jZDYcZjYebz4ndUQtcUIraTsjYzUcazwlbD8pajwmbD0odEQtckMubT8oajslajslazolbj0oc0Isc0IrcEAoajoiaTsfbz8lckIpcUEocEEocEEobD4laTwhaTsiaz0kbT8laj0jajwjb0EmdUgteEkteUcpfkstd0QleEMjhE8vgk0ueUMlfkcpf0kreUEkeUIme0Upfkkrf0ksf0ksgEoueUUockAjdUcrdkwwb0ctc040eVY9d1M5c00ydUkshVAzi1A0klM2mlU5nFQ4nVY5n1g8nVs7mVs5l106l146l145nWI+n2VBnWI/m2A/mF49mF49m2FCnGRFk10/hFE0fUsug1I1hFQ3ekwudUUpfEswf00yekctdkQpcUAnbT0jbj0kbz0lcT8nc0EqbTwjazsicEMqbUIpaDwibD4lc0MrckQtbEAmaz0kbD4lbTwjcUAndUQrdEQqb0EmZzogaDshbj8lcUIncEEncEEncUIocEIobT8lbT4lbT4kbT4kbUAmb0EnckQrdEYrc0Mncz8hfkorf0oqgEophU8uf0cod0AggEgpgUkreEEheUAjfkcqgUstf0osfkore0osd0krc0wvelY6elk+b1E4aE0xakwzakwxb00zeFA1gVQ1hk8yjlM1mFg7nFg8nFk9nVo8m1g5l1o4lls3lVw3lFw3mF46mGA7mGA7nGM/n2ZDn2ZEmmFAlV49kVw9iVY4glAyiFc6ilo9glM2ekktfEswgE0zekcuckAldEIpdEMpdUQqdkIqeEQseUYudEAnc0AnckQqbUAnaj4jckMpdUYsd0gwb0MpbkEmb0EmcT8ldEIod0UrdEQqbT8kZzwhaj4jbT8kb0Alb0Alb0AmcUModUYrdEQqdUQrc0Eobz4lcUMoc0QrdUUsckInbTwheEQlfUkpfkkpfEcmhE4tgEoofEUjf0kofkgneUEkfEMmf0kqg0wtgU0ugU4ugE8xe1Eye1Y5eVk7clU3blE2Z0svY0YsZ0kuc1I3fVc7gFQ2g1AyiVIzkVY4lVY6mlg8mlk8mFg5lFc1klc0k1o1lF04lls3lFs3mV87mmE9oGZDn2ZElVw6kFk3kVw8jls8h1U3h1U4h1Y4gVE0ekktfEovf0syeEUrcj8ldkQqc0IockAneUYugk41gEwzeEUsdEMpckMpaTshaz0hdEUpc0Qod0gvckYrc0UqdEQpc0AmdEEndEMockEobUAlaj4kbEAlbUAmcEEmcUIncUMoc0UqdkgtdkUreUUteEQrdkEpd0YtdEMqc0EocEAmcT8kd0MkeUUmekUleUMjgEsrhU8vg00tfkgpfUcpf0krgEosf0krgU0uh1I0hlQ0gFIweE4weVM0dVQ2b00wdVI0dFQ3bk0vck8xeFQ2eVM1fVI0gE8xhlI0jVQ3kFQ3l1g8m1s+mFo7k1Y2j1Qyk1g2mWA8lls4lFk2nmM/m2A8n2M/nmI/lVo2j1Y0kFg3jVg5h1M0g1AygE4wf00we0gse0gtf0swfUkvd0Mpd0UrekgueUcteUcteUYsd0QqekYsfUsxdEUqcEEmdEcqeEotc0UndUcscEUockYpdkUpdkIndEElc0EmckIncEMnbkQpbkMnbkEmb0ImcEMmckUodEcqeEkteEcseUYsfEcud0IpdEMpcD8mcT8mbz0jcj8kdkAieEIjfEYmgEopfUknhlAwhE4ue0YmfEcnhU8xhE4vfkcpgU0rh1U1h1c2g1M1fVEyglY2flI1dEgreVIygFk5fVU1flQ4fFM3dkote0wufkwvhU8yilI2j1Q4lFg8l1o9lVk7lFg5k1c3lVo3ml48lVk3k1c0nWA+nWA9nWA+nF89lFg1jlUzj1Y1i1Y1hlEyg08wgEwugU4wgU4wf0sug04yhVA0gk0xfksvfUoveEUqdkIod0MpeEQqekcrfEkuc0IncUEme0otfkwvdkYodkYqckMnc0YpeEYpd0ImdkImdUMndUUqdUcrckYrcEMob0Amb0EkcUIldEUodkgreUoueEcreUYrgEsxe0UsdUMndUMpeEUsdUMockAjeUMld0EgekMjf0gnf0gmg00sgUsqfEQlfUYmhE4whk8xf0osf0spg1AxhFQzh1U4iVk6jlw9jFo7gU8wf00ugE8vglExhFMzhlY2gU8wfEotfkoug0swiVE1kFc7lFk9kVQ4j1M2k1g6l108mF07l105klc1kVY0mVs6m148ml07l1s5kVY0jFMxkFg2jlk3jFc3ilY2iFQ1h1I0hVAyhU8yiVM2iVM3hE8zgEsvfkoteUUpdkEmd0MofEYse0greUYqc0Elc0Inf00vg1AyfUwueEcsd0YqeEcre0cqfEYpe0Ype0crekgseUotdUcrcUInc0IldUUodEQneUgrfEwvfk0weUcqeUUpf0ovfEYseEYpfkswgEwxekYrd0QnfEYoeEIid0EhfUcmh08vhk8vgEkpfkYlf0cog0wuhU0vg08tf0wpf0wshFMxhlU3ilc3jlQ0kFU1kVY3iE4ugkgoh04uiVIyjFU1jVU4hEwvhUwxgUkugEotiVI1kVc4klY3llc2mVo4nF48ml87klg1j1MzkVY1k1c3k1Y2lVg3lFg3kVc2jlU0iVMwiFMxiFMyiVQzh1Ixh1ExhU4uiFIyjFU1i1Q0hE4vgEssgEwtfkoseUQneUUofEksfUksdkQmcD8idUMmfUstg1AxglAyeUcseEcrd0YqeUUqekQqfEcqf0svg1A0glE2ekoucUAlcD4ieEYqe0gsfEgtglAzhFA2ekcreUMofkctfEQrfUcrhlE1gk0xeEMmeUUog00te0Qjfkcmj1c3l14+lFk6hEwrfkUjf0QmgEgnhUwrg08sgk0qgE0thVMxiFI1iVAxg0Yni00ul1k7kFQzi0wtkFMzj1IzjlIzllk8jVI2jFE3iE4zh08zjlk7lFw9klg5lFc3l1k4m148mF06jVUxilAvkFM0kFM0jlIxkFU0kVc2kFg3k1w7j1k2jVc0jFYzjVc0i1Uzi1QxiFIvi1Qxjlc0jlc0iVMxhE8tg08tg08ufkoqfEgpf0stgU4ve0cqc0Ekd0QnfEkrgU0whFI0e0ctdUIpdEEpdEAmdkEnekUrfUgsfkovfUsweUcsdkMocj4jeEQpfEgtfEctgEsxhVA1fUgteUMmgEgufEQpfUUohE4wgkwtgEsshFAyiFEwhlAuh1AukFc3lFo6j1Mzf0YlekEefEEhgUUmhkwrhlEuhlEtg04ug00th1E0kFg6kFo6iFQzgVAugVEthVUyiVg0i1gzjVQyjVQ2hlAwiFM1hlIzhFAyh1M0iVI0jFI0kVU4k1Y3lFk5mF08k1o5kFY1klU2j1EzkFIzk1c3lFs5klo5k1w6iFEuiVIvjVUyjFUxjFQxjFQxjFMwjVQxj1YzkFc0jVUyiFEuhU8thU8thE4uhE8vhlEyiVU1g08yfUosgU0wg08xhlE0iVc6fksxeEUsdkMrd0IreUQse0cvfkswfEkueUYqc0AldUInekYqfUkuf0svfkgugkwxhE4ye0UpfEQogkksgUgsfkYogEgpfUYnfUcng00ujVYzjVY0jVUyjlUzk1g2jlEwhEYlgEUif0MjhEcmiUsrjlMxjFYziVEyg00thE8whU8vhlAwiVQzh1U0hlQxhFQyhlQyiFMyiVExjFIzj1I2j1M5iE4zgEgsfEYqfkgriE40klU8kFM4ik4yjlIzkVc4k1g6k1Y3j1EzjlMyk1k4lV06kFc2jFQygEklhE0pjFMwjlYyj1YyjVQxjVQxkVg0k1k2klk1jlYyiVEuhU4shlAtiFIwiVMyiFMziVQ0hlIzgk4whVAzhFAyg08yiVU6fk40eEgvdEQsdEMrd0YueUgue0owe0kvd0Upcj8jeEUpfkotgk4xgUsvf0krgUsug0svfUYpgUgrhEothUotgkgpgUcogkopgEkohk8ui1Mvi1MvjFQwj1Uyllo3lFc1j1Evi08rh0oqhUcmh0kojlMxkVY0iVEyhU4vhU4wg0wtgUsrhFAug1AxgEwtfkwsgU4thE4vik4wjU8yk1Q4j1I2hkovfUMoekMme0QphU0xkVY9j1I4gUYpfEQlhUssjVEzj1IzjE8wjVExj1c1ll07kFg3jFQyiE8si1IvkVc0k1k1lFo1kFYxkFYwklgzk1kzklkzjlYwiFArhk8qiFEtiFMviFMwhlEvhFAuhE8wgk4vgk0vfEgqeUQoe0kvd0QvcEAqbDwnbT0ockIqdEMrdUMrdkQqd0Uqd0QpfUktgU0wg00xf0gsf0gqhU0whk4xgkkshkwvhkwuhUoshksth00uhkwtgUgohU0siVEth1AsilMvkFczlFk1llk3k1Uyjk4uiEcngUMihkgnjlMxkFU0iE4vhE0uhEwug0wthE4uhE8ugEosfUcpfkopgEsshEsviE0wj1A0lFE3jUwyg0Yqf0YpgUougUsuiE4zkFU7jVE2gEUpgEYoiE0vjlM1kFM0j1IzjVExilMwk1w5k1s5jlY0jlUzkVg3lFo4kFUzk1k1kVcyjFIui1EtkFYxk1o1jlUwh08qhk4qiVEtiFIuiFIvhVAugUwrgU4ug04wgk4wf0kteUMpdkMscz8qbTwnbj0nc0IteUgweUcvdUMqdkQpeEYqfUktgU0vg04vhE4vgEgqg0srilIyilEyhEsshUssh00uiE4uik8wi1ExiVAvhUsrhk4tjFQwiVIui1QwjVcykFUzklYzj1EvikoqgEQif0Igh0koj1MxjlIyhksshEkrhk0uhk4viFExh08vf0gqf0YpgUssg0wug0sthk0uiE8wik4zhUovf0Qpf0YqiE8zilI1h0wwh0wwhUougUcpiFExkVo5kVg5kVY4lFo8kVc3hU0si1YzjVY0iVMwjFUzjVU0jVUyi1MwkVk1klo1jlUxjFQvklo1ll45kFcyjFQwjVUxjVUxiFEug04rg04rgEsqf08tgk4whE4xhU4zgksygks1e0MvdkMreUUtgU01iFQ8hVI5fkoxfEctfUgtgEsugUwtgkwtg00tgksrhk4tilIxiVEwhEsrgkkphUssiU8xilAwiE0ui1Eyi1IyjFQzjFQwilMvjFYxjFYyjVYzjVQxi1EviU4shEkmhEgoiEosjVIwjVI0hUoshkotilAxi1EyiU8whEsrgEgqgkoshk4viVAyiE8xh04whk4uh0wvg0ktfUQnf0cqh08wilEyhkorh0ksiEwthUwri1QykVk4jlc4kVg6mF5Aklo6g0wsiFMyiVMzilQzi1U0iFExhU4shk8sjlYyj1czjFUwjFQwkFk0kFg0j1Yyk1o3klk3jFMxiVIxjVY1iVMzfkorf04vhFEzhU8zhlE2fUkvczwid0Ene0Usgkszg0szgU00hVA3iVQ6hlE2hU0ygUosgEorgkwshk4vhU8vhk4shU0sh08uiVAvhUwshkwsilEyiU8wg0gqhkwsi1IyjFQzjFQxjFYyjVczjFc1jVc0jVUzjFMxjlQzi1ExiE0tilAwkVY3kFY4h0suhkotilAxjVM1iE4wg0orgkoshk4wiFAzh1AyiFAyhk8wiFIyjFM0hU0wf0gqhU4vjVU2jFMxhUkohEYliUophksqi1MwkVo4klw8k1w9kFc6ilQ1g04uh1MzhVEwi1Y1jlg4jVc3iFIxiFIxjFUzilQyiVMwiVQxjFYzilQyjFMyklk5k1o6jlU1iFAwhU8vgk0tfEgpgFExiFQ3iFI1g00xfkgtfUUpfkYqe0Ure0QsgEsuhU40h1M4iFM4iVE0iFAyhEsugUkqgksshU4uh1Exh1Aug0wqiVEwjlY0iFEwh08vjFMzi1ExhUsshkwti1Izi1Qzi1QyjVY0i1Y0iVQyi1Qzjlc1jlc1kFg2kFg2iFAuiVAwlV0/l15BjVI3iEwwik0yjVQ1jFI0iU8xhU0whU8xhU4ygkwvf0osg00viVI1jVc4hk8xgEkrhk8vilQyjVMxik4rhkgmhEgmgUcljFQxlV89k1w9jVY5hU0whFAxhVAxh1Mzh1Iyjlo5kFs7jlk5i1Y2i1Y1iFMyg08ug08viFQzhE8ugUsriVIyilM0jVQ1jFM1hk8wgkwtfUoqfUosfk8vh1U3iVM1gkwvgEosg04vh1Azgk8yfUotgU4whVA1hlI3hlE2hU4xhU0whUwvhEwth1ExiVIyiVQziFIxhk8tiVMxjFY0h1ExhlAvi1MzjlQ1ilAzilAyi1IyiVIxjFQzjlg2jFY0iVMyjFY1kls6kFo3j1k2jVg1hk8thE0tkVk7klw+jFI3h00xhkswhEsuiE8wiFAzhE4xhE0yg00xfUkse0cqgkwviFM1h1I1gksvf0osgUsrhEwsik8tjFIviUoqgkcmfEMhj1c1m2RDjlg3hEwsgEcoiFIxiFAzhE8wiFIzj1o6jFc3h1IyhlIyfUoqf0wsf0wtfEkqfkssfUkqfEcphE4xhU0whU0xh04xhE4whE4wgk8wgU4weUoqgU4wiFI0hU4wg00thVAvjlk6h1k5hVY2gVEzglAzhFM1hlI1g00vg0wthk4wiVIzjVc3i1U2iVQ0hlExhlEwhlEwiVQzilU0h1Ixh1EyjFQ3kVc6kFY4jFQ0iVIxi1Mxi1MziVQzjFY1jlc2kVo5jlg1iVUzilY0hlEvg04uilQ2ilM2hlAyh04yhkwvfkUpgkkthEwwgUstgEougUwve0cqeUUogEsug04wgEsvgUsvhE4xhk8xhU8wg0wsh04tiU8uhEsoekEfiFEunGFAkVU3jlY3jFQ2hk4vjFM1hlAwg00vh1IzhE8wg00vhE8we0cofUorfkste0gqfUssgEwugEwvgkwvgUotg0svhU4xg04wgUwuf00ugk8yd0gogE0whlAyhE8vhU8vhlIxjFo5i109iV49hFg3f1IyhFQ2iVg4h1Q0iFEyilQ0jVg4jFc3iFMzhlExh1ExhlAwg04uhE8ug08vhFAwh1IziFI0iFAyj1Y4jFQ0iVIxilIxi1Q0ilQ0jFY1i1U1ilU0h1EviFMviFQxiFUzh1QziVQ1hlAzg00uhE4whk0vg0suhUwvhEwwf0krfkYrf0ksfUgqekcpe0cpd0QmdkMkfUkrg04yhE8xhE8wg04uhlEwh1ExhE0tf0cmh1AvlFk5iU4uj1MzjlIygkcoh0wvgUksfUYpf0ktfUcrf0ktgk0xf0ovfkovfksvf0swgU8zgU0zfkoufEgsf0ouhE0yhU4yf0stekYpeUcpf00veEkqgE0whE4whU8vi1U1kVw7i1k3iVs5iF07glY2ckYoeEgtiFU6ilU7jlU7i1M3hk0xiFIzh1IzhlEziFAxh1AxhE8vhU8vg04ug00uhlEyiFEzh04xjlQ2i1M1iVExi1IyjlY3jFQ1iFMyhlAwiFIyh1MwiFQwhFEuiFUzjFk4hlIzgk4vf0kqf0gqgkstiE8whksug0otf0gqfUcofkkrgU4vg04wfkosdkIldUEle0cqf0kuf0ksfkssf0wtg1Axgk4ugk0ugUorhU4viFAwgkcokFQ2jVIzgUcohUsugEkrfEYqfkgseEMneUQofEgsfEgtekYse0ctf0wzgU81fEkvd0UpeEUqfkovg00ygEswe0cqeEUoekkrfUwve0wugk8yhlAxiFExjVY2kVs7i1c1jFo4jV48ils7gFIyg1M1kFo/j1g6j1Y4jFE0iVAxjlU2jFQ0iFAwiE8vilIyjFU1jlc3ilU1hU8xhU8xiVI0iVE0ilI0h04whk4u';
function dinsRustTex() {
  if (dinsRustTex.t) return dinsRustTex.t;
  const n = 96, raw = atob(DINS_RUST_TILE), cv = document.createElement('canvas'); cv.width = cv.height = n;
  const cx = cv.getContext('2d'), im = cx.createImageData(n, n);
  for (let i = 0, j = 0; i < n * n; i++) { im.data[j++] = raw.charCodeAt(i * 3); im.data[j++] = raw.charCodeAt(i * 3 + 1); im.data[j++] = raw.charCodeAt(i * 3 + 2); im.data[j++] = 255; }
  cx.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; if ('encoding' in t && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
  return (dinsRustTex.t = t);
}
const dinsMats = {};
function dinsMat3(color) {
  const rust = String(color).toLowerCase() === DINS_RUST, k = (R3 ? 'r' : 'p') + color;
  return dinsMats[k] || (dinsMats[k] = new THREE.MeshStandardMaterial({ color: rust ? new THREE.Color(1.9, 2.6, 3.6) : new THREE.Color(color), map: rust ? dinsRustTex() : null, roughness: R3 ? 0.88 : 0.75, metalness: R3 ? 0.05 : 0.05, side: THREE.DoubleSide }));
}
// Geometries merged into one, with the rust laid on by where each point is (x, y across the face; z on the sides).
function dinsMerge(list) {
  const pos = [], nor = [], uv = [];
  list.forEach(({ g, m }) => {
    const q = (g.index ? g.toNonIndexed() : g.clone()); if (m) q.applyMatrix4(m); if (!q.attributes.normal) q.computeVertexNormals();
    const P = q.attributes.position.array, N = q.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); const side = Math.abs(N[i + 2]) < 0.5; uv.push((P[i] + (side ? P[i + 2] : 0)) / 1.6, (P[i + 1] + (side ? P[i + 2] * 0.7 : 0)) / 1.6); }
    q.dispose(); if (g !== q && g.userData && g.userData.tmp) g.dispose();
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const dinsV2 = (x, y) => new THREE.Vector2(x, y);
const dinsRect2 = (x0, y0, x1, y1) => [dinsV2(x0, y0), dinsV2(x1, y0), dinsV2(x1, y1), dinsV2(x0, y1)];
const dinsExt = (shape, depth, z0) => { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, z0 || 0); return { g }; };
// A bar of the basket: from the lip at one end, round out to the front, level across, round back in. Along y (up) or x.
function dinsBar(D, along, at, half, zf, r) {
  const z0 = D.t + 0.04, P = (a, z) => along === 'y' ? new THREE.Vector3(at, a, z) : new THREE.Vector3(a, at, z);
  const cp = new THREE.CurvePath();
  cp.add(new THREE.QuadraticBezierCurve3(P(-half, z0), P(-half, zf), P(-half + r, zf)));
  cp.add(new THREE.LineCurve3(P(-half + r, zf), P(half - r, zf)));
  cp.add(new THREE.QuadraticBezierCurve3(P(half - r, zf), P(half, zf), P(half, z0)));
  const b = (along === 'y' ? 1 : 0.92) * D.bw / 2, k = b * 0.75, prof = new THREE.Shape();
  prof.moveTo(-b + k, -b); prof.lineTo(b - k, -b); prof.quadraticCurveTo(b, -b, b, -b + k); prof.lineTo(b, b - k); prof.quadraticCurveTo(b, b, b - k, b); prof.lineTo(-b + k, b); prof.quadraticCurveTo(-b, b, -b, b - k); prof.lineTo(-b, -b + k); prof.quadraticCurveTo(-b, -b, -b + k, -b);
  return { g: new THREE.ExtrudeGeometry(prof, { steps: 28, bevelEnabled: false, extrudePath: cp }) };
}
// The grill or screen as one geometry, about its middle on the face it is screwed to (x across, y up, z out). Kept by size.
const DINS_GEO = new Map();
function dinsGeo(D) {
  const key = JSON.stringify(D); if (DINS_GEO.has(key)) return DINS_GEO.get(key);
  const out = [], t = D.t;
  // the plate with its finials (one outline, as cast), the lip's opening through it and the screw holes
  const ol = dinsOutline(D), plate = new THREE.Shape(ol.pts.map(([x, y]) => dinsV2(x, y)));
  plate.holes.push(new THREE.Path(dinsRect2(-D.lw, -D.lh, D.lw, D.lh).reverse()));
  ol.screws.forEach(([x, y, r]) => { const hp = new THREE.Path(); hp.absarc(x, y, r, 0, Math.PI * 2, true); plate.holes.push(hp); });
  out.push(dinsExt(plate, t));
  // the lip: a raised frame with rounded edges round the opening
  const lip = new THREE.Shape(dinsRect2(-D.lw, -D.lh, D.lw, D.lh)); lip.holes.push(new THREE.Path(dinsRect2(-D.ow, -D.oh, D.ow, D.oh).reverse()));
  const lb = Math.min(0.04, (D.lw - D.ow) * 0.3), lg = new THREE.ExtrudeGeometry(lip, { depth: 0.1 - lb, bevelEnabled: true, bevelThickness: lb, bevelSize: 0, bevelSegments: 3, curveSegments: 4 });
  lg.translate(0, 0, t - 0.02); out.push({ g: lg });
  if (D.sh === 'screen') {
    const iw = D.ow, ih = D.oh, nx = Math.max(1, Math.floor(2 * iw / D.pitch)), ny = Math.max(1, Math.floor(2 * ih / D.pitch));
    for (let i = 1; i < nx; i++) out.push({ g: new THREE.BoxGeometry(0.035, 2 * ih, 0.035), m: new THREE.Matrix4().makeTranslation(-iw + 2 * iw * i / nx, 0, t * 0.6) });
    for (let j = 1; j < ny; j++) out.push({ g: new THREE.BoxGeometry(2 * iw, 0.035, 0.035), m: new THREE.Matrix4().makeTranslation(0, -ih + 2 * ih * j / ny, t * 0.6 + 0.035) });
  } else {
    // the basket: up and down bars in front (their front at d), the sideways ones just behind them
    const zf = D.d - D.bw / 2, zs = zf - D.bw * 0.85, r = Math.min(0.45, D.d * 0.6);
    D.xs.forEach(f => out.push(dinsBar(D, 'y', -D.ow + 2 * D.ow * f, D.oh + 0.03, zf, r)));
    D.ys.forEach(f => out.push(dinsBar(D, 'x', D.oh - 2 * D.oh * f, D.ow + 0.03, zs, r * 0.85)));
  }
  const g = dinsMerge(out); out.forEach(o => o.g.dispose());
  DINS_GEO.set(key, g); return g;
}
// The viewing door on the inside of the door, about the hole's middle on the door's back (into the cabinet is -z): a flat
// frame with a screw hole in each corner, the little door hinged on its left (as seen from the front) on two barrel hinges
// with straps, an oval turn latch on its right and the catch on the frame. Shut, or swung open into the cabinet (open,
// 0.64.688: Ayden "i want the black squares to actually show the inside").
function dinsBackGeo(D, open) {
  const key = JSON.stringify(D) + open; if (DINS_GEO.has(key)) return DINS_GEO.get(key);
  const out = [], w = D.vdW, h = D.vdH, dw = Math.min(D.vdDoorW, w - 0.25), dh = Math.min(D.vdDoorH, h - 0.25), t = 0.12, M = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
  const fr = new THREE.Shape(dinsRect2(-w / 2, -h / 2, w / 2, h / 2)); fr.holes.push(new THREE.Path(dinsRect2(-dw / 2 - 0.03, -dh / 2 - 0.03, dw / 2 + 0.03, dh / 2 + 0.03).reverse()));
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { const p = new THREE.Path(); p.absarc(a * (w / 2 - 0.22), b * (h / 2 - 0.22), 0.06, 0, Math.PI * 2, true); fr.holes.push(p); });
  out.push(dinsExt(fr, t, -t));
  // the hinges' barrels on the frame at the door's left edge
  const cyl = (r, l) => new THREE.CylinderGeometry(r, r, l, 14);
  [dh * 0.28, -dh * 0.28].forEach(y => out.push({ g: cyl(0.11, dh * 0.24), m: M(-dw / 2 - 0.02, y, -t - 0.08) }));
  // the catch on the frame's right
  out.push({ g: new THREE.BoxGeometry(0.22, 0.42, 0.2), m: M(dw / 2 + 0.16, 0, -t - 0.1) });
  // the little door and what is on it, about its hinge
  const dr = [], hinge = new THREE.Matrix4().compose(new THREE.Vector3(-dw / 2, 0, -t / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), open ? 100 * Math.PI / 180 : 0), new THREE.Vector3(1, 1, 1));
  dr.push({ g: new THREE.BoxGeometry(dw, dh, t), m: M(dw / 2, 0, 0) });
  [dh * 0.28, -dh * 0.28].forEach(y => dr.push({ g: new THREE.BoxGeometry(dw * 0.42, 0.32, 0.05), m: M(dw * 0.21, y, -t / 2 - 0.025) }));
  const kl = Math.max(0.3, D.vdProj - t - 0.25), qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  dr.push({ g: cyl(0.13, kl), m: new THREE.Matrix4().compose(new THREE.Vector3(dw - 0.42, 0, -t / 2 - kl / 2), qx, new THREE.Vector3(1, 1, 1)) });
  dr.push({ g: cyl(0.3, 0.16), m: new THREE.Matrix4().compose(new THREE.Vector3(dw - 0.42, 0, -t / 2 - kl), qx, new THREE.Vector3(1, 0.55, 1.7)) });
  dr.forEach(p => out.push({ g: p.g, m: hinge.clone().multiply(p.m) }));
  const g = dinsMerge(out); out.forEach(o => o.g.dispose());
  DINS_GEO.set(key, g); return g;
}
// The hole(s) through front f for the drawn door (view3d doorMeshes): outlines in front-local [x, z], or null.
function dinsHoles(c, f, fronts, ds, framed) {
  const q = dinsOnFront(c, f, fronts); if (!q || q.st.cut === false || !(q.D.holeW > 0 && q.D.holeH > 0)) return null;
  const sp = dinsSpot(q, f, ds, framed); return [dinsRect(sp.cx, sp.cz, q.D.holeW, q.D.holeH, sp.rot)];
}
// Draws what goes on front f (view3d fronts loop): add(o, layer) puts it in the front's own group, so it swings with the door.
function dins3dFront(c, f, fronts, ds, framed, ft, D0, add) {
  const q = dinsOnFront(c, f, fronts); if (!q) return;
  const sp = dinsSpot(q, f, ds, framed), D = q.D, routed = typeof cncFramed === 'function' && cncFramed(ds), raised = ds.panelType === 'raised';
  // on the panel's face where it sits inside the frame (the face doorMeshes draws the panel at), else on the door's face
  const zFace = !sp.inField ? D0 + ft : routed ? D0 + (raised ? ft - 0.05 : ft - Math.min(+ds.pocketDepth || 0.25, ft * 0.6)) : D0 + ft * 0.35 + (raised ? ft * 0.375 : 0.125);
  const base = z => new THREE.Matrix4().compose(new THREE.Vector3(f.x0 + sp.cx, f.z0 + sp.cz, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sp.rot * Math.PI / 180), new THREE.Vector3(1, 1, 1));
  const put = (g, z) => { const m = new THREE.Mesh(g, dinsMat3(D.color)); m.applyMatrix4(base(z)); m.castShadow = false; m.receiveShadow = true; m.userData.noBounds = true; m.userData.dins = z === D0 ? 'back' : 'grill'; add(m, 'pulls'); };
  put(dinsGeo(D), zFace);
  // the hole itself is cut through the drawn door (dinsHoles), so you see into the cabinet through the basket
  // without its back door (dinsBackOf) the hole's cut edge shows inside the door, in the door's own wood (drawn by doorMeshes)
  if (D.door && dinsBackOf(c, q.st)) put(dinsBackGeo(D, q.st.vdOpen !== false), D0);
}

/* ---------- Elevations and pictures ---------- */
// The grill or screen drawn flat (SVG) about (px, py), turned rot (counterclockwise as seen), 1 unit = 1".
function dinsArtSVG(D, px, py, rot, hole) {
  const col = String(D.color).toLowerCase() === DINS_RUST ? '#8a4b2a' : D.color, dk = '#141110', ln = `stroke:#3b2416;stroke-width:1;vector-effect:non-scaling-stroke`;
  const P = pts => pts.map(([x, y]) => `${r3(x)},${r3(-y)}`).join(' '), R = (x0, y0, x1, y1, st) => `<rect x="${r3(x0)}" y="${r3(-y1)}" width="${r3(x1 - x0)}" height="${r3(y1 - y0)}" style="${st}"/>`;
  let s = `<g transform="translate(${r3(px)} ${r3(py)}) rotate(${r3(-rot)})">`;
  const ol = dinsOutline(D);
  s += `<polygon points="${P(ol.pts)}" style="fill:${col};${ln}"/>` + ol.screws.map(([x, y, r]) => `<circle cx="${r3(x)}" cy="${r3(-y)}" r="${r3(r)}" style="fill:#fff"/>`).join('') + R(-D.lw, -D.lh, D.lw, D.lh, `fill:${col};${ln}`) + R(-D.ow, -D.oh, D.ow, D.oh, `fill:${hole ? dk : '#5a3a26'}`);
  if (D.sh === 'screen') {
    const nx = Math.max(1, Math.floor(D.ow / D.pitch)), ny = Math.max(1, Math.floor(D.oh / D.pitch));
    for (let i = 1; i < nx; i++) s += R(-D.ow + 2 * D.ow * i / nx - 0.02, -D.oh, -D.ow + 2 * D.ow * i / nx + 0.02, D.oh, `fill:${col}`);
    for (let j = 1; j < ny; j++) s += R(-D.ow, -D.oh + 2 * D.oh * j / ny - 0.02, D.ow, -D.oh + 2 * D.oh * j / ny + 0.02, `fill:${col}`);
  } else {
    const b = D.bw / 2;
    D.ys.forEach(f => { const y = D.oh - 2 * D.oh * f; s += `<rect x="${r3(-D.ow)}" y="${r3(-y - b)}" width="${r3(2 * D.ow)}" height="${r3(2 * b)}" rx="${r3(b * 0.6)}" style="fill:${col};${ln}"/>`; });
    D.xs.forEach(f => { const x = -D.ow + 2 * D.ow * f; s += `<rect x="${r3(x - b)}" y="${r3(-D.oh)}" width="${r3(2 * b)}" height="${r3(2 * D.oh)}" rx="${r3(b * 0.6)}" style="fill:${col};${ln}"/>`; });
  }
  return s + '</g>';
}
// On an elevation front drawn at x, y (its top left) w x h (views2d frontsSVG).
function dinsSVG(c, f, fronts, ds, framed, x, y, w, h) {
  const q = dinsOnFront(c, f, fronts); if (!q) return '';
  const sp = dinsSpot(q, f, ds, framed), k = w / ((f.x1 - f.x0) || 1);
  return dinsArtSVG(q.D, x + sp.cx * k, y + h - sp.cz, sp.rot, q.st.cut !== false);
}
// A door with the style on it, for the style editor and the hardware page: a 15 x 30 Shaker-like door (3" rails, 2 1/2"
// stiles) unless a front is given ({ f, ds, framed }).
function dinsDoorSVG(st, hw, size, on) {
  const D = dinsDims(hw), f = on ? on.f : { x0: 0, x1: 15, z0: 0, z1: 30, hinge: 'L' }, fw = f.x1 - f.x0, fh = f.z1 - f.z0;
  const ds = on ? on.ds : { type: 'routed', stile: 2.5, rail: 3 }, framed = on ? on.framed : true;
  let fls = [];
  try { fls = on ? doorLayout(ds, fw, fh, framed).fields : [{ x0: 2.5, x1: fw - 2.5, z0: 3, z1: fh - 3 }]; } catch (_) { fls = []; }
  const sp2 = on ? dinsSpot({ st, hw, D }, f, ds, framed) : dinsSpotIn({ st, hw, D }, f, fls[0]);
  const pad = 1.5, vb = `${-pad} ${-pad} ${fw + 2 * pad} ${fh + 2 * pad}`;
  let s = `<svg viewBox="${vb}" width="${size}" height="${r3(size * (fh + 2 * pad) / (fw + 2 * pad))}" role="img" aria-label="Door with ${esc(hw.name)}"><rect x="0" y="0" width="${fw}" height="${fh}" style="fill:#efe9df;stroke:#8a8378;stroke-width:1;vector-effect:non-scaling-stroke"/>`;
  fls.forEach(fl => { s += `<rect x="${r3(fl.x0)}" y="${r3(fh - fl.z1)}" width="${r3(fl.x1 - fl.x0)}" height="${r3(fl.z1 - fl.z0)}" style="fill:#e6dfd2;stroke:#8a8378;stroke-width:1;vector-effect:non-scaling-stroke"/>`; });
  s += dinsArtSVG(D, sp2.cx, fh - sp2.cz, sp2.rot, st.cut !== false);
  return s + '</svg>';
}
// dinsSpot on a given field (the sample door in the editor has no style to lay out).
function dinsSpotIn(q, f, fl) {
  const { st, D } = q, rot = +st.rot || 0, a = rot * Math.PI / 180, W = Math.abs(D.w * Math.cos(a)) + Math.abs(D.h * Math.sin(a)), H = Math.abs(D.w * Math.sin(a)) + Math.abs(D.h * Math.cos(a));
  const at = dinsAtOf(st), from = +st.from >= 0 ? +st.from : 0, side = +st.side >= 0 ? +st.side : 0;
  let ac = dinsAcrossOf(st); if (ac === 'hinge') ac = f.hinge === 'R' ? 'right' : 'left'; else if (ac === 'pull') ac = f.hinge === 'R' ? 'left' : 'right';
  return { rot, cz: at === 'top' ? fl.z1 - from - H / 2 : at === 'bot' ? fl.z0 + from + H / 2 : (fl.z0 + fl.z1) / 2, cx: ac === 'left' ? fl.x0 + side + W / 2 : ac === 'right' ? fl.x1 - side - W / 2 : (fl.x0 + fl.x1) / 2 };
}

/* ---------- Price ---------- */
// This room's grills (roomPart): { lines (bought ones at the hardware's cost), inst (install each, in Installation),
// hw (counts for the hardware list) }. only: additions as roomPart takes them.
// A grill's install each: the style's, else the hardware's.
const dinsInstOf = (st, hw) => st && st.inst !== '' && st.inst != null && isFinite(+st.inst) ? +st.inst : +((hw || {}).install) || 0;
// 0.64.723 (Ayden 2026-12-28, Argyle: "Grill hole cut by hand ... 16 on the job with no cost ... i thought we put it at like $25
// to cut it"): the shop work a grill needs on a door (the hole cut by hand in a bought door, its edge finished when there is no
// back door) is paid by the grill's install each, so its hardware-list line says so ("in the $25.00 grill install"), the
// install line says it covers cutting and installing, and the Quote check does not list that work as hardware with no cost.
const DINS_PAID = /^Grill hole .*\(in the \$[\d,.]+ grill install\)/;
const dinsWorkPaid = key => DINS_PAID.test(String(key));
const dinsPaidTag = (st, hw) => { const i = dinsInstOf(st, hw); return i > 0 ? ` (in the ${money(i)} grill install)` : ''; };
function dinsPrices(only) {
  const out = { lines: [], inst: [], hw: {} };
  if (!dinsStyles().length) return out;
  const n = {};
  (S.cabinets || []).filter(c => c.dins && !c.autoOf && !c.noPrice && (only == null || (typeof isAddItem === 'function' && isAddItem(c)) === only)).forEach(c => {
    const st = dinsStyle(c.dins), hw = st && dinsHw(st.hw); if (!hw) return;
    let fr = []; try { fr = computeFronts(c); } catch (_) { return; }
    const k = dinsPicks(fr, dinsOnOf(c, st)).length; if (k) n[st.id] = (n[st.id] || 0) + k;
  });
  Object.entries(n).forEach(([id, k]) => {
    const st = dinsStyle(id), hw = dinsHw(st.hw), client = !!st.client || !!hw.ownerFurnished, cost = client ? 0 : +hw.cost || 0;
    const ins = dinsInstOf(st, hw);
    out.hw[`${hw.name}${client ? ' (by the client)' : ''}`] = k;
    if (cost) out.lines.push({ name: `${hw.name} (${k} × ${money(cost)})`, amount: Math.round(k * cost * 100) / 100, cost: Math.round(k * cost * 100) / 100, grp: 'decor', mk: 'hardware' });
    if (ins) out.inst.push({ name: `Installation, ${hw.name}${client ? ' (client\'s)' : ''}${st.cut !== false ? ', hole cut and grill installed' : ''} (${k} door${k === 1 ? '' : 's'} × ${money(ins)})`, amount: k * ins, inst: true });
  });
  return out;
}

/* ---------- Right-click › Door grills… ---------- */
let dinsFor = [];
function showDinsMenu(ids, x, y) {
  dinsFor = ids.filter(id => hasFace(cab(id))); const m = $('#ctxmenu'), n = dinsFor.length; if (!n) { flash('No doors here.'); return; }
  const cur = k => [...new Set(dinsFor.map(id => cab(id)[k] || ''))], on = (k, v) => { const c = cur(k); return c.length === 1 && c[0] === v ? ' aria-checked="true"' : ''; };
  const sts = dinsStyles(), one = cur('dins').length === 1 ? dinsStyle(cur('dins')[0]) : null;
  m.innerHTML = `<div class="ctxhead">Door grills for ${n === 1 ? esc(LBL[dinsFor[0]] || '') : `${n} cabinets`}</div>`
    + `<button role="menuitemradio" data-act="dins-put" data-id=""${on('dins', '')}>None</button>`
    + sts.map(s => `<button role="menuitemradio" data-act="dins-put" data-id="${esc(s.id)}"${on('dins', s.id)}>${esc(s.name)}${dinsHw(s.hw) ? '' : ' <span class="muted">(hardware gone)</span>'}</button>`).join('')
    + (one ? `<div class="ctxhead">On which doors</div>` + DINS_ON.map(([v, l]) => `<button role="menuitemradio" data-act="dins-on" data-id="${v}"${cur('dinsOn').length === 1 && (cur('dinsOn')[0] || one.on || 'all') === v ? ' aria-checked="true"' : ''}>${l}</button>`).join('') : '')
    + (cur('dins').some(id => { const st = dinsStyle(id), hw = st && dinsHw(st.hw); return hw && dinsDims(hw).door; }) ? `<div class="ctxhead">Back door (inside frame and viewing door)</div>`
      + [['on', 'With the back door'], ['off', 'Front grill only']].map(([v, l]) => { const b = [...new Set(dinsFor.map(id => { const c = cab(id); return c.dins ? (dinsBackOf(c, dinsStyle(c.dins)) ? 'on' : 'off') : ''; }).filter(Boolean))]; return `<button role="menuitemradio" data-act="dins-back" data-id="${v}"${b.length === 1 && b[0] === v ? ' aria-checked="true"' : ''}>${l}</button>`; }).join('') : '')
    + `<div class="ctxhead">This job's grill styles</div>`
    + (one ? `<button role="menuitem" data-act="dins-edit" data-id="${esc(one.id)}">Edit "${esc(one.name)}"…</button>` : '')
    + `<button role="menuitem" data-act="dins-new" data-id="">New grill style…</button>`;
  placeCtx(m, x, y);
}
function dinsApply(id) {
  const st = id ? dinsStyle(id) : null; if (!dinsFor.length) return;
  mutate(() => dinsFor.forEach(cid => { const c = cab(cid); if (!c) return; if (st) { c.dins = st.id; delete c.dinsOn; delete c.dinsBack; } else { delete c.dins; delete c.dinsOn; delete c.dinsBack; } cabLog(c, `Door grill: ${st ? st.name : 'none'}`); }));
  flash(`${st ? st.name : 'No grill'} on ${dinsFor.length === 1 ? LBL[dinsFor[0]] || '1 cabinet' : `${dinsFor.length} cabinets`}`);
}
function dinsSetOn(v) {
  if (!dinsFor.length) return; const l = (DINS_ON.find(a => a[0] === v) || [])[1] || v;
  mutate(() => dinsFor.forEach(cid => { const c = cab(cid); if (!c || !c.dins) return; const st = dinsStyle(c.dins); if (st && (st.on || 'all') === v) delete c.dinsOn; else c.dinsOn = v; cabLog(c, `Door grill on: ${l.toLowerCase()}`); }));
  const k = dinsFor.reduce((a, cid) => { const c = cab(cid); try { return a + (c && c.dins ? dinsPicks(computeFronts(c), dinsOnOf(c, dinsStyle(c.dins) || {})).length : 0); } catch (_) { return a; } }, 0);
  flash(`Grill on the ${l.toLowerCase()}: ${k} door${k === 1 ? '' : 's'}`);
}

// The back door on or off on the picked cabinets' grills: the same as their style -> the style's (no own pick).
function dinsSetBack(v) {
  if (!dinsFor.length) return; const on = v === 'on';
  mutate(() => dinsFor.forEach(cid => { const c = cab(cid); if (!c || !c.dins) return; const st = dinsStyle(c.dins); if (st && (st.back !== false) === on) delete c.dinsBack; else c.dinsBack = v; cabLog(c, `Door grill: ${on ? 'with the back door' : 'front grill only'}`); }));
  flash(on ? 'Grills with the back door' : 'Grills without the back door: the hole\'s edge shows inside the door');
}

/* ---------- The style editor (a job's style) ---------- */
let DINS_DLG = null;
function openDinsDlg(id, applyTo) {
  const st = id ? dinsStyle(id) : null, hws = dinsHws();
  DINS_DLG = { st: clone(st || dinsNew(hws[0])), isNew: !st, applyTo: applyTo || [] };
  renderDinsDlg();
}
function closeDinsDlg() { DINS_DLG = null; renderDinsDlg(); }
function dinsDlgRead() {
  const q = DINS_DLG; if (!q) return; const v = k => { const e = document.getElementById('dn-' + k); return e ? (e.type === 'checkbox' ? e.checked : e.value) : undefined; };
  const len = (k, d) => { const s = v(k); if (s === undefined) return d; const x = parseLen(String(s)); return x !== null && isFinite(x) && x >= 0 ? x : d; };
  const st = q.st;
  ['name', 'hw', 'at', 'across', 'on'].forEach(k => { const x = v(k); if (x !== undefined) st[k] = k === 'name' ? x.trim() : x; });
  st.from = len('from', st.from); st.side = len('side', st.side);
  const r = v('rot'); if (r !== undefined && isFinite(parseFloat(r))) st.rot = ((parseFloat(r) % 360) + 360) % 360;
  ['cut', 'client', 'vdOpen', 'back'].forEach(k => { const x = v(k); if (x !== undefined) st[k] = !!x; });
  const ins = v('inst'); if (ins !== undefined) st.inst = String(ins).trim() === '' ? '' : (isFinite(parseFloat(String(ins).replace(/[$,]/g, ''))) ? parseFloat(String(ins).replace(/[$,]/g, '')) : st.inst);
}
function renderDinsDlg() {
  let el = document.getElementById('dinsdlg');
  if (!el) { el = document.createElement('div'); el.id = 'dinsdlg'; el.className = 'qe-back'; el.hidden = true; document.body.appendChild(el); }
  const q = DINS_DLG; if (!q) { el.hidden = true; el.innerHTML = ''; return; }
  const st = q.st, hws = dinsHws(), hw = dinsHw(st.hw), opt = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const row = (l, inp) => `<label class="f"><span>${l}</span>${inp}</label>`, txt = (k, val, ph = '') => `<input type="text" id="dn-${k}" value="${esc(val)}" placeholder="${esc(ph)}" class="num" inputmode="decimal" autocomplete="off">`;
  const ac = dinsAcrossOf(st), D = hw && dinsDims(hw);
  el.hidden = false;
  el.innerHTML = `<div class="qe qm-dlg dins-dlg" role="dialog" aria-modal="true" aria-labelledby="dn-title">
    <div class="qe-head"><b id="dn-title">${icon('door')}${q.isNew ? 'New door grill style' : 'Door grill style'} <span class="muted">(this job)</span></b><button class="btn sm qe-x" data-dn="close" aria-label="Close">${icon('close')}</button></div>
    <div class="qm-body dins-body">
      <div class="dins-cols"><div class="dins-form">
      ${row('Name', `<input type="text" id="dn-name" value="${esc(st.name)}" maxlength="60" autocomplete="off">`)}
      ${row('Grill or screen', hws.length ? `<select id="dn-hw">${hws.map(h => `<option value="${esc(h.id)}"${h.id === st.hw ? ' selected' : ''}>${esc(h.name)}</option>`).join('')}</select>` : '<span class="muted">None in Libraries › Hardware yet</span>')}
      ${hw ? `<div class="note">${esc(DINS_SHAPES.find(s => s[0] === D.sh)[1])}, ${fmtLen(D.w)}" × ${fmtLen(D.h)}", stands out ${fmtLen(D.d)}", hole ${fmtLen(D.holeW)}" × ${fmtLen(D.holeH)}". Its size, look and prices are in Libraries › Hardware › Door grills and screens.</div>` : ''}
      <div class="qm-grid">${row('Up and down', `<select id="dn-at">${opt(DINS_AT, dinsAtOf(st))}</select>`)}${dinsAtOf(st) === 'mid' ? '' : row('Distance from the rail', txt('from', fmtLen(+st.from || 0)))}
      ${row('Across', `<select id="dn-across">${opt(DINS_ACROSS, ac)}</select>`)}${ac === 'mid' ? '' : row('Distance from the stile', txt('side', fmtLen(+st.side || 0)))}
      ${row('Turn (degrees)', txt('rot', String(+st.rot || 0)))}${row('On which doors', `<select id="dn-on">${opt(DINS_ON, st.on || 'all')}</select>`)}</div>
      <label class="checkrow"><input type="checkbox" id="dn-cut"${st.cut !== false ? ' checked' : ''}> Cut the hole through the door (CNC)</label>
      ${D && D.door ? `<label class="checkrow"><input type="checkbox" id="dn-back"${st.back !== false ? ' checked' : ''}> Put on the back door (the inside frame and viewing door). Off: front grill only, the hole's cut edge shows inside the door</label>` : ''}
      ${D && D.door && st.back !== false ? `<label class="checkrow"><input type="checkbox" id="dn-vdOpen"${st.vdOpen !== false ? ' checked' : ''}> Show the viewing door open in 3D (you see into the cabinet)</label>` : ''}
      <label class="checkrow"><input type="checkbox" id="dn-client"${st.client ? ' checked' : ''}> The client buys it (no cost on this job, still installed)</label>
      ${row('Install each ($)', txt('inst', st.inst === '' || st.inst == null ? '' : String(st.inst), hw ? String(+hw.install || 0) + ' (hardware)' : ''))}
      <div class="note">Distances are from the inside of the frame (the rail or stile) on a framed door, from the door's edge on a slab. Saved in this job only. Right-click a cabinet › More › Door grills… puts it on its doors.</div>
      </div>${hw ? `<div class="dins-pv">${dinsDoorSVG(st, hw, 170)}<div class="note">On a 15" × 30" door</div></div>` : ''}</div>
    </div>
    <div class="qe-foot">${q.isNew ? '' : '<button class="btn danger" data-dn="del">Delete style</button>'}<span style="flex:1"></span><button class="btn" data-dn="close">Cancel</button><button class="btn primary" data-dn="save"${hw ? '' : ' disabled'}>${icon('check')}${q.isNew && q.applyTo.length ? `Save and put on ${q.applyTo.length === 1 ? LBL[q.applyTo[0]] || '1 cabinet' : `${q.applyTo.length} cabinets`}` : 'Save'}</button></div></div>`;
}
function saveDinsDlg() {
  dinsDlgRead(); const q = DINS_DLG; if (!q || !dinsHw(q.st.hw)) return;
  const st = q.st; if (!st.name) st.name = dinsHw(st.hw).name;
  mutate(() => {
    S.job.doorIns = Array.isArray(S.job.doorIns) ? S.job.doorIns : [];
    const i = S.job.doorIns.findIndex(s => s.id === st.id); if (i >= 0) S.job.doorIns[i] = st; else S.job.doorIns.push(st);
    if (q.isNew) q.applyTo.forEach(cid => { const c = cab(cid); if (c && hasFace(c)) { c.dins = st.id; delete c.dinsOn; cabLog(c, `Door grill: ${st.name}`); } });
  });
  flash(q.isNew && q.applyTo.length ? `${st.name} on ${q.applyTo.length} cabinet${q.applyTo.length === 1 ? '' : 's'}` : `${st.name} saved`);
  closeDinsDlg();
}
function delDinsStyle() {
  const q = DINS_DLG; if (!q) return; const id = q.st.id;
  mutate(() => { S.job.doorIns = dinsStyles().filter(s => s.id !== id); (S.rooms || []).forEach(r => (r.cabinets || []).forEach(c => { if (c.dins === id) { delete c.dins; delete c.dinsOn; delete c.dinsBack; } })); (S.cabinets || []).forEach(c => { if (c.dins === id) { delete c.dins; delete c.dinsOn; delete c.dinsBack; } }); });
  flash('Grill style deleted'); closeDinsDlg();
}
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('#ctxmenu [data-act^="dins-"]');
  if (el) {
    const a = el.dataset.act, id = el.dataset.id;
    if (a === 'dins-put') dinsApply(id); else if (a === 'dins-on') dinsSetOn(id); else if (a === 'dins-back') dinsSetBack(id);
    else if (a === 'dins-edit' || a === 'dins-new') { e.stopImmediatePropagation(); hideCtx(); openDinsDlg(a === 'dins-edit' ? id : null, a === 'dins-new' ? dinsFor.slice() : []); return; }
    return;
  }
  if (!DINS_DLG) return;
  if (e.target.id === 'dinsdlg') { closeDinsDlg(); return; }
  const b = e.target.closest && e.target.closest('#dinsdlg [data-dn]'); if (!b) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (b.dataset.dn === 'save') saveDinsDlg(); else if (b.dataset.dn === 'del') delDinsStyle(); else closeDinsDlg();
}, true);
// A pick redraws the dialog (fields that come and go, the picture).
document.addEventListener('change', e => { if (DINS_DLG && e.target.closest && e.target.closest('#dinsdlg')) { dinsDlgRead(); renderDinsDlg(); } }, true);
document.addEventListener('keydown', e => {
  if (!DINS_DLG) return;
  if (e.key === 'Escape') { e.stopImmediatePropagation(); closeDinsDlg(); }
  else if (e.key === 'Enter' && e.target.closest && e.target.closest('#dinsdlg') && e.target.tagName === 'INPUT') { e.preventDefault(); e.stopImmediatePropagation(); dinsDlgRead(); renderDinsDlg(); }
}, true);

/* ---------- Libraries › Hardware › Door grills and screens ---------- */
function dinsHwFields(h, R, fld, ctl) {
  const D = dinsDims(h), sh = D.sh;
  const inch = (k, l, ph) => `<label class="f"><span>${l} <span class="muted">(in)</span></span>${ctl(R, k, h[k] ?? '', 'num', { label: l, blank: true, ph: ph != null ? String(ph) : '' })}</label>`;
  return `<div class="autogrid"><label class="f"><span>Shape</span>${ctl(R, 'shape', sh, 'select', { label: 'Shape', options: DINS_SHAPES.map(([v, l]) => ({ v, l })) })}</label>${inch('w', 'Width, corner pieces in', 5.75)}${inch('h', 'Height, corner pieces in', 7)}${inch('d', 'Stands out', 0.75)}
    ${sh === 'screen' ? inch('pitch', 'Mesh spacing', 0.25) : `<label class="f"><span>Openings across</span>${ctl(R, 'bars', h.bars ?? '', 'int', { label: 'Openings across', blank: true, ph: '5' })}</label><label class="f"><span>Openings up</span>${ctl(R, 'barsUp', h.barsUp ?? '', 'int', { label: 'Openings up', blank: true, ph: String(D.nx) })}</label>`}
    ${inch('holeW', 'Hole cut, wide', r3(D.holeW))}${inch('holeH', 'Hole cut, tall', r3(D.holeH))}
    ${sh === 'speakeasy' ? `${inch('vdW', 'Inside frame, wide', r3(D.vdW))}${inch('vdH', 'Inside frame, tall', r3(D.vdH))}${inch('vdDoorW', 'Viewing door, wide', r3(D.vdDoorW))}${inch('vdDoorH', 'Viewing door, tall', r3(D.vdDoorH))}${inch('vdProj', 'Inside, out with knob', r3(D.vdProj))}` : ''}
    <label class="f"><span>Finish color</span>${ctl(R, 'finish', h.finish || DINS_RUST, 'color', { label: 'Finish color' })}</label>${fld('Cost each', R, 'cost', h.cost ?? '', 'num')}${fld('Install each', R, 'install', h.install ?? '', 'num')}</div>
    ${sh !== 'screen' ? `<label class="checkrow">${ctl(R, 'ears', h.ears !== false, 'bool', { label: 'Forged corner pieces' })} Forged corner pieces (the grill's size takes them in)</label>` : ''}
    <div class="note">Which doors get it and where on them (distances from the rails, turn) is a job's Door grill style: right-click a cabinet › More › Door grills…. Sizes left blank follow its width and height.</div>`;
}
function dinsHwTiles(h, T) {
  const D = dinsDims(h), n = (S.cabinets || []).filter(c => c.dins && dinsStyle(c.dins) && dinsStyle(c.dins).hw === h.id).length;
  return T('amber', 'ruler', `${fmtLen(D.w)} × ${fmtLen(D.h)}"`, 'Size') + T('teal', 'ruler', `${fmtLen(D.holeW)} × ${fmtLen(D.holeH)}"`, 'Hole') + T('green', 'tag', money(+h.cost || 0), 'Each') + T('blue', 'home', n, 'Cabinets in this room');
}
