/* ---------- The website's render queue, the part that renders (0.64.549) ----------
   Ayden 2026-12-17: larkul.com's "Render my kitchen" is made in Blender on this PC instead of by AI. The Website tab
   (website-controller) fetches each waiting design from the site and hands it here, one at a time:
     1. takeoff.mjs checks the design (numbers and fixed ids only) and turns it into a native takeoff;
     2. a hidden window opens Cabinet Designer (js/queuerender.js), which imports it as a real job in
        Jobs › Website designs and saves the Realistic room as a .glb in the job folder;
     3. Blender renders it in the background (-b, nothing on screen) with the add-on's queue_photo, and the room file
        is deleted again. The pictures stay in the job's Renderings folder and go back to the Website tab.
   Ayden's rules: nothing opens on screen, it must not slow the PC, one render at a time, his own Blender renders
   always go first, and it never touches the graphics card while he is using it:
     - his own Blender is running        -> wait
     - away from the PC (2 min idle)     -> graphics card
     - graphics card quiet (under 15%)   -> graphics card
     - otherwise                         -> processor, half the threads, Windows' lowest priority
   SECURITY: only this PC can use these routes (never the hub's phone access), only the hidden window started here
   can read a design, and the design never reaches Blender: Blender only gets paths made here. */
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { toTakeoff, BadDesign } from './takeoff.mjs';

const BUILD_MS = 3 * 60 * 1000, RENDER_MS = 30 * 60 * 1000, IDLE_S = 120, GPU_BUSY = 15;
const run = (file, args, ms = 5000) => new Promise(res => execFile(file, args, { timeout: ms, windowsHide: true }, (e, out) => res(e ? '' : String(out || ''))));
const local = req => !req.remote && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket && req.socket.remoteAddress);

export function setupQueue(router, hub, { HERE, blenderExe, cdRoot, exists }) {
  const builds = new Map();     // render id -> { input, token, done(result) }
  const results = new Map();    // render id -> { code, body } until the Website tab collects it
  const Q = { cur: null, last: null, times: [] };   // cur: { id, step, device, child, started }
  let electron;
  const getElectron = async () => {
    if (electron !== undefined) return electron;
    try { const m = await import('electron'); electron = m && (m.BrowserWindow ? m : m.default) || null; } catch { electron = null; }
    return electron;
  };
  const root = () => path.resolve(hub.libraryDir, ...cdRoot().split('/'));
  const inRoot = rel => { const r = root(), p = path.resolve(r, ...String(rel || '').split('/')); return p === r || p.startsWith(r + path.sep) ? p : null; };
  const paints = (async () => { try { return JSON.parse(await fs.readFile(path.join(HERE, 'textures', 'paint-colors.json'), 'utf8')).sw; } catch { return null; } })();

  /* ---- which way to render right now ---- */
  async function ownBlender() {
    if (process.platform !== 'win32') return false;
    const out = await run('tasklist', ['/FI', 'IMAGENAME eq blender.exe', '/FO', 'CSV', '/NH']);
    const pids = [...out.matchAll(/"blender\.exe","(\d+)"/gi)].map(m => +m[1]);
    const mine = Q.cur && Q.cur.child && Q.cur.child.pid;
    return pids.some(p => p !== mine);
  }
  async function gpuUse() {
    const exe = process.platform === 'win32' ? 'nvidia-smi.exe' : 'nvidia-smi', vals = [];
    for (let i = 0; i < 3; i++) {
      const v = parseFloat(await run(exe, ['--query-gpu=utilization.gpu', '--format=csv,noheader,nounits']));
      if (Number.isFinite(v)) vals.push(v);
      await new Promise(r => setTimeout(r, 700));
    }
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }
  async function pickDevice() {
    if (await ownBlender()) return { device: 'wait', why: 'Your own Blender is open' };
    const E = await getElectron();
    const idle = E && E.powerMonitor ? E.powerMonitor.getSystemIdleTime() : 0;
    if (idle >= IDLE_S) return { device: 'GPU', why: 'You are away' };
    const g = await gpuUse();
    if (g != null && g < GPU_BUSY) return { device: 'GPU', why: `Graphics card is quiet (${Math.round(g)}%)` };
    return { device: 'CPU', threads: Math.max(1, Math.floor(os.cpus().length / 2)), why: g == null ? 'Graphics card use unknown' : `You are using the graphics card (${Math.round(g)}%)` };
  }

  /* ---- step 2: the hidden Cabinet Designer window ---- */
  async function buildRoom(id, takeoff) {
    const E = await getElectron();
    if (!E || !E.BrowserWindow) throw new Error('The render queue needs the Extension Hub desktop app (it was started with node).');
    const token = crypto.randomBytes(18).toString('hex');
    const win = new E.BrowserWindow({ show: false, width: 1600, height: 900, skipTaskbar: true, focusable: false,
      webPreferences: { backgroundThrottling: false, contextIsolation: true, nodeIntegration: false } });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', e => e.preventDefault());
    try {
      const result = new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('Cabinet Designer took too long to build the room.')), BUILD_MS);
        builds.set(id, { token, input: { takeoff, w: 2560, h: 1440, folder: 'Website designs' }, done: r => { clearTimeout(t); r.ok ? resolve(r) : reject(new Error(r.error || 'The room did not build.')); } });
      });
      await win.loadURL(`${hub.hubUrl}/ext/cabinet-designer/index.html?queueRender=${encodeURIComponent(id)}&t=${token}`);
      return await result;
    } finally {
      builds.delete(id);
      if (!win.isDestroyed()) win.destroy();
    }
  }

  /* ---- step 3: Blender in the background ---- */
  async function blender(id, glb, outDir, dev) {
    const exe = await blenderExe();
    if (!exe) throw new Error('Blender was not found on this PC (install it from blender.org).');
    const addon = path.join(HERE, 'blender', 'cabinet_designer_blender.py');
    const work = path.join(hub.dataDir, 'queue'); await fs.mkdir(work, { recursive: true });
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
    const hq = path.join(outDir, `Website render ${stamp}.jpg`), web = path.join(work, `${id}-web.jpg`), err = path.join(work, `${id}-error.txt`);
    const py = path.join(work, `${id}.py`), s = p => JSON.stringify(p.split(path.sep).join('/'));
    await fs.writeFile(py, [
      'import importlib.util, sys',
      `ADDON = ${s(addon)}`,
      "spec = importlib.util.spec_from_file_location('cd_blender_queue', ADDON)",
      'm = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)',
      `m.queue_photo(${s(glb)}, ${s(hq)}, ${s(web)}, ${JSON.stringify(dev.device)}, ${Number(dev.threads) || 0}, 128, 1920, ${s(err)})`,
      '',
    ].join('\n'), 'utf8');
    await fs.rm(err, { force: true });
    if (Q.cur && Q.cur.stopped) { await fs.rm(py, { force: true }); throw Object.assign(new Error('Stopped for your own Blender render; it goes back in line.'), { requeue: true }); }
    // --factory-startup: none of this PC's Blender settings or add-ons; --disable-autoexec: no scripts inside files.
    const child = spawn(exe, ['-b', '--factory-startup', '--disable-autoexec', '--python', py], { windowsHide: true, stdio: 'ignore' });
    // 0.64.742: below normal priority, so the shop PC stays usable while a website design renders.
    try { if (child.pid) os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (_) {}
    Q.cur.child = child;
    try { os.setPriority(child.pid, dev.device === 'CPU' ? os.constants.priority.PRIORITY_LOW : os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* not allowed: keep going */ }
    const code = await new Promise(res => {
      const t = setTimeout(() => { child.kill(); res('timeout'); }, RENDER_MS);
      child.on('exit', c => { clearTimeout(t); res(c); });
      child.on('error', () => { clearTimeout(t); res('error'); });
    });
    await fs.rm(py, { force: true });
    if (Q.cur && Q.cur.stopped) throw Object.assign(new Error('Stopped for your own Blender render; it goes back in line.'), { requeue: true });
    if (code !== 0 || !await exists(hq) || !await exists(web)) {
      const why = await fs.readFile(err, 'utf8').catch(() => '');
      throw new Error(code === 'timeout' ? 'Blender took over 30 minutes.' : 'Blender did not finish the picture.' + (why ? ' ' + why.trim().split('\n').pop() : ''));
    }
    const out = { hq: await fs.readFile(hq), web: await fs.readFile(web), hqPath: hq };
    await fs.rm(web, { force: true });
    return out;
  }

  /* ---- the routes ---- */
  // The hidden window reads its design (its one-time token proves it is the window started here).
  router.get('/queue/input/:id', (req, res) => {
    const b = builds.get(req.params.id);
    if (!local(req) || !b || !String(req.headers.referer || '').includes(`t=${b.token}`)) return res.status(404).json({ error: 'Not found' });
    res.json(b.input);
  });
  router.post('/queue/ready/:id', (req, res) => {
    const b = builds.get(req.params.id);
    if (!local(req) || !b) return res.status(404).json({ error: 'Not found' });
    const r = req.body && typeof req.body === 'object' ? req.body : {};
    b.done({ ok: r.ok === true, error: typeof r.error === 'string' ? r.error.slice(0, 300) : '', dir: String(r.dir || ''), name: String(r.name || ''), job: String(r.job || '') });
    res.json({ ok: true });
  });
  // What the queue is doing, for the Website tab.
  router.get('/queue/state', async (req, res) => {
    if (!local(req)) return res.status(403).json({ error: 'Only on the hub PC.' });
    const c = Q.cur;
    res.json({ busy: !!c, cur: c ? { id: c.id, step: c.step, device: c.device, why: c.why, since: c.started } : null, last: Q.last, avgSec: avg() });
  });
  // Which way it would render now (the Website tab asks before taking a job from the site).
  router.get('/queue/device', async (req, res) => {
    if (!local(req)) return res.status(403).json({ error: 'Only on the hub PC.' });
    res.json(await pickDevice());
  });
  // One render: { id, design } -> 202, then /queue/result/<id> gives { web, hq } (JPEG, base64). One at a time.
  router.post('/queue/render', async (req, res) => {
    if (!local(req)) return res.status(403).json({ error: 'Only on the hub PC.' });
    if (Q.cur) return res.status(409).json({ error: 'A render is already running.' });
    const b = req.body && typeof req.body === 'object' ? req.body : {};
    const id = typeof b.id === 'string' && /^[a-f0-9-]{8,64}$/.test(b.id) ? b.id : null;
    if (!id) return res.status(400).json({ error: 'Bad render id.' });
    Q.cur = { id, step: 'check', started: Date.now() };     // taken right away: strictly one at a time
    let takeoff;
    try { takeoff = toTakeoff(b.design, { name: `Web ${new Date().toISOString().slice(0, 10)} ${id.slice(0, 6)}`, paints: await paints }); }
    catch (e) { Q.cur = null; return res.status(422).json({ error: e instanceof BadDesign ? e.message : 'The design could not be read.', bad: true }); }
    const dev = await pickDevice().catch(() => ({ device: 'wait', why: 'Could not check the PC' }));
    if (dev.device === 'wait') { Q.cur = null; return res.status(423).json({ error: dev.why, wait: true }); }
    Q.cur = { id, step: 'build', device: dev.device, why: dev.why, started: Date.now() };
    // A render can take longer than a web request may wait, so it answers right away and the Website tab asks
    // /queue/result/<id> until it's finished.
    res.status(202).json({ started: true, device: dev.device });
    const answer = (code, body) => { results.set(id, { code, body, at: Date.now() }); for (const [k, v] of results) if (Date.now() - v.at > 3600e3) results.delete(k); };
    let glb = null;
    try {
      const room = await buildRoom(id, takeoff);
      const dir = inRoot(room.dir), out = inRoot(room.render || room.dir);
      glb = dir && /^[^\\/]+\.glb$/i.test(room.name) ? path.join(dir, room.name) : null;
      if (!glb || !out || !await exists(glb)) throw new Error('The room file was not saved.');
      await fs.mkdir(out, { recursive: true });
      Q.cur.step = 'render';
      const pics = await blender(id, glb, out, dev);
      const secs = (Date.now() - Q.cur.started) / 1000;
      Q.times = [...Q.times.slice(-9), { device: dev.device, secs }];
      Q.last = { id, ok: true, at: Date.now(), secs, device: dev.device };
      answer(200, { ok: true, device: dev.device, secs, job: room.job, web: pics.web.toString('base64'), hq: pics.hq.toString('base64') });
    } catch (e) {
      Q.last = { id, ok: false, at: Date.now(), error: e.message };
      hub.log(`Render queue: ${id} ${e.message}`);
      answer(e.requeue ? 409 : 500, { error: e.message, requeue: !!e.requeue });
    } finally {
      if (glb) await fs.rm(glb, { force: true }).catch(() => {});   // the room file is only for Blender (Ayden: keep storage small)
      Q.cur = null;
    }
  });
  // The finished render (once): 202 while it is still going.
  router.get('/queue/result/:id', (req, res) => {
    if (!local(req)) return res.status(403).json({ error: 'Only on the hub PC.' });
    const r = results.get(req.params.id);
    if (!r) return Q.cur && Q.cur.id === req.params.id ? res.status(202).json({ pending: true, step: Q.cur.step }) : res.status(404).json({ error: 'No render with that id.' });
    results.delete(req.params.id);
    res.status(r.code).json(r.body);
  });
  const avg = () => { const t = Q.times.slice(-5); return t.length ? Math.round(t.reduce((a, x) => a + x.secs, 0) / t.length) : null; };

  // Ayden's own Blender button goes first: a queue render running then is stopped and goes back in line.
  return {
    stopForOwn() {
      if (!Q.cur) return;
      Q.cur.stopped = true;
      if (Q.cur.child && !Q.cur.child.killed) { try { Q.cur.child.kill(); } catch { /* gone */ } }
    },
  };
}
