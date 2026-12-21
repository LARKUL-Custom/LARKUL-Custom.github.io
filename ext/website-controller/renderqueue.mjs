/* Render queue (0.3.83): larkul.com's "Render my kitchen" made in Blender on this PC, never by AI (Ayden 2026-12-17).
   Every 30 seconds this asks the website "anything in line?". When there is a design, Cabinet Designer
   (queue/runner.mjs) builds it as a real job and renders it in Blender in the background, and the picture goes back
   to the website, which shows it to the customer and emails it.

   SECURITY (Ayden: security is goal #1):
   - This PC only ever calls OUT to the website. Nothing listens for the internet: no ports, no tunnel.
   - The website knows this PC by its own render key (RENDER_QUEUE_KEY), kept here in the hub's secrets, never shown
     to the page. It is not the admin password and can be changed any time.
   - The design is passed on as data only; Cabinet Designer checks it again (numbers and fixed ids) before building.
   - The pictures sent back are checked to be JPEGs here and again on the website.

   Kind to the PC: one render at a time, a rest between renders, and Cabinet Designer decides graphics card /
   processor / wait (Ayden's own Blender always goes first). Pause stops taking new designs. */

const EVERY_MS = 30 * 1000, REST_MS = 20 * 1000, CD = "/api/ext/cabinet-designer";
const isJpeg = b => b && b.length > 1000 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export function setupRenderQueue(router, hub, { settings, secrets, log, wrap, jsonBody, httpError }) {
  const state = { on: false, busy: false, last: null, error: "", device: null, why: "", waiting: null, done: 0, checked: null, cur: null };
  let timer = null, stopped = false;

  const hubUrl = () => String(hub.hubUrl || "").replace(/\/+$/, "");
  const cd = async (path, opt = {}) => {
    const r = await fetch(hubUrl() + CD + path, { ...opt, headers: { "Content-Type": "application/json", ...(opt.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, body: j };
  };
  const site = async (key, base, body) => {
    const r = await fetch(base + "/api/render-queue", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) throw httpError(401, "The website didn't accept the render key. Check it matches RENDER_QUEUE_KEY in Netlify.");
    if (!r.ok) throw httpError(r.status, j.error || `The website answered ${r.status}.`);
    return j;
  };
  const putPic = async (key, base, id, kind, buf) => {
    const r = await fetch(`${base}/api/render-queue?id=${encodeURIComponent(id)}&kind=${kind}`, { method: "PUT", headers: { "Content-Type": "image/jpeg", Authorization: `Bearer ${key}` }, body: buf, signal: AbortSignal.timeout(120000) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || `The website answered ${r.status} to the picture.`); }
  };

  async function tick() {
    if (state.busy) return;
    const s = await settings(), x = await secrets(), key = x.renderKey, base = s.siteUrl;
    state.on = !!(key && base);
    if (!state.on) return;
    state.busy = true; state.checked = new Date().toISOString();
    let job = null;
    try {
      const st = await cd("/queue/state");
      if (!st.ok) throw new Error(st.status === 404 ? "Cabinet Designer isn't running in the hub (it does the rendering)." : st.body.error || "Cabinet Designer didn't answer.");
      const avgSec = st.body.avgSec || null;
      if (st.body.busy) return;                                   // its own render or another one is running
      if (s.renderPaused) { const r = await site(key, base, { action: "beat", paused: true, avgSec }); state.waiting = r.waiting; state.device = null; state.why = "Paused"; state.error = ""; return; }
      const dev = (await cd("/queue/device")).body || {};
      state.device = dev.device || null; state.why = dev.why || "";
      if (dev.device === "wait") { const r = await site(key, base, { action: "beat", device: "wait", avgSec }); state.waiting = r.waiting; state.error = ""; return; }
      const next = await site(key, base, { action: "next", device: dev.device, avgSec });
      state.error = "";
      if (next.none || !next.id) { state.waiting = 0; return; }
      job = next.id; state.cur = { id: job, since: new Date().toISOString() };
      let r = await cd("/queue/render", { method: "POST", body: JSON.stringify({ id: job, design: next.plan }) });
      if (r.status === 202) {      // building and rendering: ask every 5 seconds until it's done (at most 40 minutes)
        const until = Date.now() + 40 * 60 * 1000;
        do { await new Promise(ok => setTimeout(ok, 5000)); r = await cd(`/queue/result/${encodeURIComponent(job)}`); }
        while (r.status === 202 && Date.now() < until);
        if (r.status === 202) throw new Error("The render took over 40 minutes.");
      }
      if (r.ok && r.body.ok) {
        const web = Buffer.from(String(r.body.web || ""), "base64"), hq = Buffer.from(String(r.body.hq || ""), "base64");
        if (!isJpeg(web)) throw new Error("Blender's picture wasn't a JPEG.");
        await putPic(key, base, job, "img", web);
        if (isJpeg(hq) && hq.length <= 8 * 1024 * 1024) await putPic(key, base, job, "hq", hq);
        const d = await site(key, base, { action: "done", id: job });
        state.done++; state.last = { id: job, ok: true, at: new Date().toISOString(), secs: Math.round(r.body.secs || 0), device: r.body.device, emailed: !!d.emailed, job: r.body.job || "" };
        log(`Render queue: finished ${job} in ${Math.round(r.body.secs || 0)} s on the ${r.body.device === "GPU" ? "graphics card" : "processor"}`);
        job = null;
        return;
      }
      // 409 stopped for Ayden's own Blender / 423 the PC got busy: back in line without counting as a try
      const free = r.status === 409 || r.status === 423, bad = r.status === 422;
      await site(key, base, { action: "fail", id: job, requeue: !bad, free, error: String(r.body.error || "").slice(0, 200) }).catch(() => {});
      state.last = { id: job, ok: false, at: new Date().toISOString(), error: r.body.error || `Cabinet Designer answered ${r.status}`, back: !bad };
      job = null;
    } catch (e) {
      state.error = e.message;
      if (job) {     // something broke after the website handed it over: put it back in line
        const s2 = await settings(), x2 = await secrets();
        await site(x2.renderKey, s2.siteUrl, { action: "fail", id: job, requeue: true, error: e.message.slice(0, 200) }).catch(() => {});
        state.last = { id: job, ok: false, at: new Date().toISOString(), error: e.message, back: true };
      }
    } finally {
      state.busy = false; state.cur = null;
    }
  }

  function schedule(ms) {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const before = state.done;
      try { await tick(); } catch (e) { state.error = e.message; }
      schedule(state.done > before ? REST_MS : EVERY_MS);     // a short rest after each render, then look again
    }, ms);
    if (timer.unref) timer.unref();
  }
  schedule(5000);

  const view = async () => {
    const s = await settings(), x = await secrets();
    return { hasKey: !!x.renderKey, paused: !!s.renderPaused, on: !!(x.renderKey && s.siteUrl), busy: state.busy, cur: state.cur, last: state.last,
      error: state.error, device: state.device, why: state.why, waiting: state.waiting, done: state.done, checked: state.checked };
  };
  router.get("/renders", wrap(async (req, res) => res.json(await view())));
  router.put("/renders", wrap(async (req, res) => {
    const b = await jsonBody(req);
    const s = await settings(), x = await secrets();
    if (b.key !== undefined) {
      const k = String(b.key || "").trim();
      if (k && (k.length < 24 || k.length > 200 || /\s/.test(k))) throw httpError(400, "The render key needs at least 24 characters and no spaces.");
      if (k) x.renderKey = k; else delete x.renderKey;
      await hub.storage.set("secrets", x);
    }
    if (b.paused !== undefined) { s.renderPaused = b.paused === true; await hub.storage.set("settings", s); }
    schedule(1000);
    res.json(await view());
  }));
  router.post("/renders/check", wrap(async (req, res) => { schedule(0); res.json({ ok: true }); }));

  return { stop() { stopped = true; clearTimeout(timer); } };
}
