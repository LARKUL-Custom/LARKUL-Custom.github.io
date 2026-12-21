/* ---------- Library import folder (0.64.626) ----------
   Ayden 2026-12-20: "cant we just add a import on restart file idea where all furniture or handles or something gets added
   into the folder ... then once it restarts they are implemented into the hub files?"
   The shop library is kept in the hub's storage file, and Cabinet Designer writes the whole of it back from memory on
   every save, so a file written over it while the hub is open is lost. Anything meant for the shop library (handles from
   a thread, a job's new parts, the furniture models) goes in Files › Cabinet Designer › Library import instead. Cabinet
   Designer reads that folder when it starts (and when its tab comes back into view, and once a minute), puts what it
   finds into the shop library itself, and moves each file to Library import › Imported (or › Could not import).
   What a file can be:
   - A .json of library lists, by the job's own names: { "hardware": [...], "materials": [...], "doorStyles": [...],
     "products": [...] (or "library", the main product set), "matTemplates": { kind: [...] }, "insertPrices": {...}, ... }
     (every list in SHOP_ARRS). Each item needs its "id". An item with an id the shop already has replaces it (an update);
     a new id is added. Optional "name"/"note" are only shown in the message.
   - A job (.cdjob.json): every library item in it that the shop doesn't have yet is added. Items the shop has stay as
     they are, so an old job never puts back old prices.
   - The furniture models file (.cdfurn): added like Room tab › Add the furniture models file.
   The open job gets the new items it's missing, like opening a job does (shopLibOpen); items it has keep its own version,
   so its price never moves. Every job opened afterwards gets them from the shop library. */
'use strict';
const LIBIN = 'Cabinet Designer/Library import', LIBIN_DONE = LIBIN + '/Imported', LIBIN_FAILED = LIBIN + '/Could not import';
const LIBIN_ALIAS = { products: 'library' };
let libInBusy = false, libInAt = 0;

// The library units (shopUnits keys -> item) a list file brings. Raw: migrate() would add every built-in item too.
function libInListUnits(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('not a list of library items');
  const s = {};
  Object.entries(o).forEach(([k, v]) => { const n = LIBIN_ALIAS[k] || k; if (SHOP_ARRS.includes(n) || n === 'library') { if (Array.isArray(v)) s[n] = v; } });
  if (o.matTemplates && typeof o.matTemplates === 'object') s.matTemplates = o.matTemplates;
  SHOP_MAPS.forEach(n => { if (o[n] && typeof o[n] === 'object') s[n] = o[n]; });
  const bad = [];
  ['library', ...SHOP_ARRS].forEach(n => (s[n] || []).forEach((it, i) => { if (!it || typeof it !== 'object' || it.id == null || it.id === '') bad.push(`${n} #${i + 1}`); }));
  if (bad.length) throw new Error('items with no id: ' + bad.slice(0, 5).join(', '));
  const u = shopUnits(s);
  [...u.keys()].forEach(k => { if (shopCollOf(k).startsWith('val:')) u.delete(k); });
  if (!u.size) throw new Error('no library items in it');
  return u;
}
// A job's library units the shop doesn't have.
function libInJobUnits(o) {
  if (!o || !Array.isArray(o.rooms)) throw new Error('not a Cabinet Designer job');
  const s = migrate(o); if (!s) throw new Error('the job could not be read');
  const have = shopUnits(shopLib.lib), u = shopUnits(s);
  [...u.keys()].forEach(k => { const c = shopCollOf(k); if (have.has(k) || c.startsWith('val:') || (c.startsWith('lib.') && c !== 'lib.main')) u.delete(k); });
  return u;
}
// Puts units into the shop library and the open job. Returns how many went into the shop.
function libInApply(units, order) {
  if (!units.size) return 0;
  const L = shopLib.lib, gone = new Set(shopLib.gone);
  units.forEach((v, k) => { const c = shopCollOf(k); shopPut(L, k, JSON.parse(v), c.includes(':') ? null : order(c)); gone.delete(k); });
  shopLib.gone = [...gone];
  return units.size;
}
async function libInFree(folder, name) {
  const names = new Set(((await Hub.files.list(folder).catch(() => [])) || []).map(x => x.name));
  return folder + '/' + (typeof bidFreeName === 'function' ? bidFreeName(names, name) : name);
}
async function checkLibImport(force) {
  if (!inHub() || !S || !shopLib || libInBusy || (!force && Date.now() - libInAt < 3000)) return;
  if (ui.drawing || ui.placing || ui.drawWalls || ui.drag) return;
  libInBusy = true; libInAt = Date.now();
  try {
    let list = []; try { list = (await Hub.files.list(LIBIN)) || []; } catch (_) { await Hub.files.mkdir(LIBIN).catch(() => {}); return; }
    const files = list.filter(f => f.type !== 'folder' && f.type !== 'dir' && /\.(json|cdfurn)$/i.test(f.name || ''));
    if (!files.length) return;
    await Hub.files.mkdir(LIBIN_DONE).catch(() => {});
    // The open job's own library edits go to the shop first, so an import is laid over them, not under.
    if (typeof shopLibSync === 'function') shopLibSync();
    const said = [], failed = [];
    let added = 0;
    for (const f of files) {
      // Moved to Imported first, so another window on the hub doesn't take it in too.
      const to = await libInFree(LIBIN_DONE, f.name);
      try { await Hub.files.rename(f.path, to); } catch (_) { continue; }
      try {
        const url = Hub.files.url(to) + '&_=' + Date.now();
        if (/\.cdfurn$/i.test(f.name)) {
          const blob = await (await fetch(url, { cache: 'no-store' })).blob();
          if (typeof furnImport !== 'function') throw new Error('furniture needs a newer Cabinet Designer');
          await furnImport(new File([blob], f.name)); said.push(f.name); continue;
        }
        const o = JSON.parse(await (await fetch(url, { cache: 'no-store' })).text());
        const job = /\.cdjob\.json$/i.test(f.name) || Array.isArray(o && o.rooms);
        const u = job ? libInJobUnits(o) : libInListUnits(o);
        const n = libInApply(u, c => shopOrder(shopLib.lib, c));
        added += n; said.push(`${f.name} (${n} item${n === 1 ? '' : 's'})`);
      } catch (e) {
        failed.push(`${f.name}: ${e.message || e}`);
        await Hub.files.mkdir(LIBIN_FAILED).catch(() => {});
        await Hub.files.rename(to, await libInFree(LIBIN_FAILED, f.name)).catch(() => {});
      }
    }
    if (added) {
      // Brought up to this version like the stored copy is on load, then written once.
      try { const m = migrate(JSON.parse(JSON.stringify(shopLib.lib))); if (m) shopLib.lib = m; } catch (_) {}
      await shopWrite();
      // The open job gets what it's missing; what it has stays (its price doesn't move). Not an edit of the job's.
      shopLibOpen(S);
      if (typeof render === 'function') render();
    }
    if (said.length) flash(`Added to the shop library: ${said.join(', ')}.`);
    if (failed.length) flash(`Could not import ${failed.join('; ')}. Moved to Files › ${LIBIN_FAILED.replace(/\//g, ' › ')}.`);
  } finally { libInBusy = false; }
}
(function watchLibImport() {
  const start = () => {
    if (!S || !shopLib || typeof render !== 'function') return setTimeout(start, 500);
    if (!inHub()) return;
    Hub.files.mkdir(LIBIN).catch(() => {});
    checkLibImport(true);
    setInterval(() => checkLibImport(), 60000);
    addEventListener('focus', () => checkLibImport());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkLibImport(); });
  };
  start();
})();
