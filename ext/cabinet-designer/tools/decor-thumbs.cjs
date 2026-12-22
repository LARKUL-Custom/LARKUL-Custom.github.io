// Pictures for the appliqué picker (decor.js decorAplPicker): one small JPG per applique, onlay and panel moulding in
// models/decor/decor.json, drawn from the same 3D model the room draws, front on with a raking light from the top left so
// the carving reads. Written to models/decor/thumbs/<id>.jpg. Rerun after adding pieces:
//   node extensions/cabinet-designer/tools/decor-thumbs.cjs            (only the missing ones)
//   node extensions/cabinet-designer/tools/decor-thumbs.cjs --all      (every one again)
const path = require('path'), fs = require('fs');
const repo = path.resolve(__dirname, '../../..');
const { openApp, done } = require(path.join(repo, 'guard/cabinets/harness.js'));
const OUT = path.join(__dirname, '../models/decor/thumbs'), PX = 160;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const all = process.argv.includes('--all');
  const { page, errors } = await openApp(repo);
  await page.evaluate(() => loadDecorLib());
  const ids = (await page.evaluate(() => DECOR_LIB.filter(x => decorIsApl(x) || (x.perFt && x.cat === 'Panel moulding')).map(x => x.id)))
    .filter(id => all || !fs.existsSync(path.join(OUT, id + '.jpg')));
  await page.evaluate(PX => {
    const cv = document.createElement('canvas'); cv.width = cv.height = PX;
    const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true }); r.setClearColor(0xffffff, 1);
    if ('outputColorSpace' in r) r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene(); sc.add(new THREE.AmbientLight(0xffffff, 0.3));
    const k = new THREE.DirectionalLight(0xffffff, 1.5); k.position.set(-1, 1.3, 1.1); sc.add(k);
    const fl = new THREE.DirectionalLight(0xffffff, 0.35); fl.position.set(1, -0.4, 1); sc.add(fl);
    const mm = new THREE.MeshStandardMaterial({ color: 0xa88a66, roughness: 0.75, metalness: 0 });
    window.__thumb = { r, sc, mm, cv };
  }, PX);
  let n = 0;
  for (const id of ids) {
    let url = null;
    for (let t = 0; t < 80 && !url; t++) {
      url = await page.evaluate(id => {
        const { r, sc, mm, cv } = window.__thumb, x = decorItem(id), mould = !!x.perFt;
        // a moulding: a strip 4 face widths long, its face width up and down
        const fw = mould ? (decorMouldPick(id) || {}).fw || x.h : 0;
        const f = mould ? { kind: 'decor', decor: id, w: Math.max(1.5, fw * 4), h: fw, d: x.d, elev: 0, out: 0 } : { kind: 'decor', decor: id, model: 'decor:' + id, w: x.w, h: x.h, d: x.d, elev: 0, out: 0 };
        const g = new THREE.Group(); if (!decor3(f, g, mm)) return null;
        sc.add(g);
        const W = f.w, H = f.h, s = Math.max(W, H) * 0.56;
        const cam = new THREE.OrthographicCamera(-s, s, s, -s, -100, 100); cam.position.set(W / 2, H / 2, 20); cam.lookAt(W / 2, H / 2, 0);
        r.render(sc, cam); sc.remove(g);
        return cv.toDataURL('image/jpeg', 0.82);
      }, id);
      if (!url) await page.waitForTimeout(150);
    }
    if (!url) { console.log('no model:', id); continue; }
    fs.writeFileSync(path.join(OUT, id + '.jpg'), Buffer.from(url.split(',')[1], 'base64')); n++;
  }
  console.log(`${n} pictures written to ${path.relative(repo, OUT)}`); if (errors.length) console.log(errors.slice(0, 5));
  await done();
})();
