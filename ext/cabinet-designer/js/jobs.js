// Jobs: like Mozaik, every job is saved as its own file inside a folder. Create, open, close, rename, move, copy and delete them.
'use strict';
const JOB_ROOT = 'Jobs', JOB_EXT = '.cdjob.json';
const jobs = { open: {}, path: null, list: [], folders: [], shown: false, closed: false, folder: '', view: '', q: '', info: {}, confirm: null, status: 'saved', tab: '', sort: 'modified', dir: -1, sel: null, edit: null };
const safeName = s => String(s || '').replace(/[\\/<>:"|?*\x00-\x1f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
// 0.64.89 (Ayden 2026-11-30): every job is its own folder with three folders inside, so its files stay together:
//   Jobs/<customer>[/<folder>]/<job>/Plans & Job/<job>.cdjob.json   (the job file; save printed plans here too)
//   Jobs/<customer>[/<folder>]/<job>/Renderings/                     (3D pictures)
//   Jobs/<customer>[/<folder>]/<job>/Walk Files/                     (walk files for clients)
//   Jobs/<customer>[/<folder>]/<job>/Exports/                        (0.64.167: CSV/JSON exports, DXF, G-code, cut SVGs)
// Jobs saved the old flat way (Jobs/<customer>/<job>.cdjob.json) are moved into this layout when the job list loads.
const JOB_DIRS = { plans: 'Plans & Job', render: 'Renderings', walk: 'Walk Files', files: 'Exports' };
const isJobDirName = n => Object.values(JOB_DIRS).some(d => d.toLowerCase() === String(n).toLowerCase());
const isJobDirPath = path => { const p = path.split('/'); return p.length >= 5 && p[p.length - 2] === JOB_DIRS.plans; };
// The job's own folder (Jobs/Smith/Kitchen), and one of the folders inside it.
const jobDirOf = path => isJobDirPath(path) ? path.split('/').slice(0, -2).join('/') : path.slice(0, -JOB_EXT.length);
const jobSubDir = (path, kind) => jobDirOf(path) + '/' + JOB_DIRS[kind];
// The customer folder the job is in ("Smith" or "Smith/Estimate").
const jobFolderOf = path => { const d = isJobDirPath(path) ? jobDirOf(path) : path; return d.slice(JOB_ROOT.length + 1, d.lastIndexOf('/')); };
const jobNameOf = path => path.slice(path.lastIndexOf('/') + 1, -JOB_EXT.length);
// A folder is a path under Jobs: a customer ("Smith") or a folder inside a customer ("Smith/Estimate").
const safeFolder = s => String(s || '').split('/').map(safeName).filter(Boolean).slice(0, 2).join('/');
const jobPath = (folder, name) => { const n = safeName(name) || 'Untitled job'; return `${JOB_ROOT}/${safeFolder(folder) || NO_CUST}/${n}/${JOB_DIRS.plans}/${n}${JOB_EXT}`; };
const topFolder = f => (f || '').split('/')[0];
const inFolder = (f, under) => f === under || (f || '').startsWith(under + '/');
// 0.64.306 (Ayden 2026-12-08): the Job manager opens on Unsorted, the jobs filed under no customer: the "My jobs" folder
// a job lands in when it's made, imported or moved without a customer (or a job sitting right in Jobs). All jobs shows every job.
// jobs.view is '' for Unsorted, ALL_JOBS for All jobs, else a customer or folder (':' is never in a folder name).
const NO_CUST = 'My jobs', ALL_JOBS = ':all';
const isUnsorted = f => !f || f === NO_CUST;
// The folder a job made or imported from this view goes in.
const viewFolder = v => v && v !== ALL_JOBS ? v : NO_CUST;
const folderLabel = f => f === NO_CUST ? 'Unsorted' : f.replace('/', ' › ');

/* ---------- Where jobs are kept: Files › Cabinet Designer in the hub, or this browser ---------- */
// 0.64.175 (Ayden 2026-12-02: "two different file paths"): everything Cabinet Designer saves lives in ONE folder, the
// shared Files › Cabinet Designer (Documents\Extension Hub\data\files\Cabinet Designer): Jobs/<customer>/<job>/…,
// From Bid Reader, Price book and the rest. Jobs used to be in the extension's private folder; the hub moves them over
// the first time the app opens (server.js /files/one-root). Paths in the app stay "Jobs/…"; cdFiles adds the
// "Cabinet Designer/" in front (or wherever Manage extensions › File locations points it) and takes it off again.
const CD_ROOT = 'Cabinet Designer';
let cdRootReal = CD_ROOT, cdReady = null;
const cdOneRoot = () => cdReady || (cdReady = Hub.api('/files/one-root', { method: 'POST', json: {} })
  .then(r => { if (r && r.root) cdRootReal = r.root; if (r && (r.moved || r.sorted)) setTimeout(() => flash(`Your jobs moved into Files › ${cdRootReal.split('/').join(' › ')}, so everything is in one folder now`), 1500); })
  .catch(e => console.warn('Could not move jobs into Files', e)));
const toLib = p => CD_ROOT + (p ? '/' + p : '');
const fromLib = p => { for (const b of [cdRootReal, CD_ROOT]) { if (p === b) return ''; if (p.startsWith(b + '/')) return p.slice(b.length + 1); } return p; };
const libOut = x => x && typeof x.path === 'string' ? { ...x, path: fromLib(x.path) } : x;
const cdFiles = {
  list: async (f, o) => { await cdOneRoot(); return (await Hub.files.list(toLib(f), o)).map(libOut); },
  read: async p => { await cdOneRoot(); return Hub.files.read(toLib(p)); },
  upload: async (files, folder) => { await cdOneRoot(); const r = await Hub.files.upload(files, toLib(folder)); return Array.isArray(r) ? r.map(libOut) : libOut(r); },
  delete: async p => { await cdOneRoot(); return Hub.files.delete(toLib(p)); },
  rename: async (a, b) => { await cdOneRoot(); return Hub.files.rename(toLib(a), toLib(b)); },
  mkdir: async p => { await cdOneRoot(); return Hub.files.mkdir(toLib(p)); },
  reveal: p => Hub.files.reveal(toLib(p)),
  url: p => Hub.files.url(toLib(p)),
  // 0.64.742 (Ayden 2026-12-29, a power loss blanked files saved a minute before): the hub saves the job safely (on
  // the disk before it takes the old file's place) and keeps older good copies. False on a hub too old to do this.
  async save(p, txt) {
    await cdOneRoot();
    if (!Hub.baseUrl) return false;
    let r;
    try { r = await fetch(`${Hub.baseUrl}/api/files/save?keep=1&path=${encodeURIComponent(toLib(p))}`, { method: 'PUT', body: txt, headers: { 'Content-Type': 'application/octet-stream', ...(Hub.id ? { 'X-Hub-Extension': Hub.id } : {}) } }); } catch (_) { return false; }
    if (r.status === 404 || r.status === 405) return false;
    if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || r.statusText);
    return true;
  },
  // Puts the newest good kept copy back in place of a damaged job file: { restored, at, problem } or null.
  async restore(p) {
    await cdOneRoot();
    if (!Hub.baseUrl) return null;
    const r = await fetch(`${Hub.baseUrl}/api/files/restore-copy`, { method: 'POST', body: JSON.stringify({ path: toLib(p) }), headers: { 'Content-Type': 'application/json', ...(Hub.id ? { 'X-Hub-Extension': Hub.id } : {}) } });
    return r.ok ? r.json() : null;
  },
};
const hubJobs = {
  async list() {
    const all = await cdFiles.list(JOB_ROOT, { recursive: true }).catch(() => []);
    const top = (await cdFiles.list(JOB_ROOT).catch(() => [])).filter(f => f.type === 'folder').map(f => f.name);
    // What is in a folder: its folders, and whether it is a job's own folder (it holds Plans & Job, Renderings...).
    const look = f => cdFiles.list(`${JOB_ROOT}/${f}`).then(l => {
      const dirs = l.filter(x => x.type === 'folder').map(x => x.name);
      return { f, dirs, job: dirs.some(isJobDirName) };
    }).catch(() => ({ f, dirs: [], job: false }));
    // Folders inside each customer, so an empty Estimate or Order folder still shows.
    const tops = await Promise.all(top.map(look));
    const subs = await Promise.all(tops.filter(t => !t.job).flatMap(t => t.dirs.map(d => look(t.f + '/' + d))));
    const files = all.filter(f => f.path.endsWith(JOB_EXT)).map(f => ({ path: f.path, modified: f.modified, size: f.size }));
    // 0.64.311: a job's own folder is never a customer or folder, even when its job file is gone (a folder Windows
    // held on to, or one left behind): it is known by its Plans & Job / Renderings / Walk Files / Exports inside.
    const jobDirs = [...tops, ...subs].filter(x => x.job).map(x => x.f);
    return { files, folders: [...tops, ...subs].filter(x => !x.job).map(x => x.f), jobDirs };
  },
  // 0.64.742: a job file a power loss left blank or cut short opens from the hub's last good copy, and says so.
  async read(path) {
    const txt = await cdFiles.read(path);
    try { return JSON.parse(txt); } catch (e) {
      const r = await cdFiles.restore(path).catch(() => null);
      if (!r || !r.restored) throw e;
      flash(`${jobNameOf(path)}'s file was ${r.problem} (the computer shut off while saving?). Opened the copy saved ${new Date(r.at).toLocaleString()}.`);
      return JSON.parse(await cdFiles.read(path));
    }
  },
  // Upload beside the file, then swap it in, so a failed save never loses the last good copy.
  async write(path, txt) {
    if (await cdFiles.save(path, txt)) return;
    const dir = path.slice(0, path.lastIndexOf('/')), [up] = await cdFiles.upload(new File([txt], 'saving.tmp'), dir);
    await cdFiles.delete(path).catch(() => {});
    await cdFiles.rename(up.path, path);
  },
  remove: path => cdFiles.delete(path),
  move: (from, to) => cdFiles.rename(from, to),
  mkdir: folder => cdFiles.mkdir(`${JOB_ROOT}/${folder}`),
  // A job's folder with its three folders inside (Plans & Job, Renderings, Walk Files).
  mkJob: path => isJobDirPath(path) ? Promise.all(Object.values(JOB_DIRS).map(d => cdFiles.mkdir(jobDirOf(path) + '/' + d).catch(() => {}))) : Promise.resolve(),
  // 0.64.735 (Ayden 2026-12-28: "my argyle job is gone"): deleting a job used to erase the folder two levels above its
  // file for good (no Recycle Bin), whatever else was in it. Now it moves to Files › Cabinet Designer › Deleted jobs,
  // kept 30 days with Put back in Trash, and it takes the job's folder only when no other job file is in it; else just
  // its own file. A move that fails stops with a message: it never falls back to erasing.
  removeJob: path => stashJob(path),
  // Moves or renames a job: its whole folder goes, then the job file inside takes the new name. Resolves to where the
  // job file ended up (the old path when nothing could move, e.g. the folder is open in another program).
  async moveJob(from, to) {
    const ren = async (a, b) => {
      if (a === b) return;
      // Windows sees Kitchen and kitchen as the same name, so a change of case goes through a spare name.
      if (a.toLowerCase() === b.toLowerCase()) { await cdFiles.rename(a, a + '.renaming'); a += '.renaming'; }
      await cdFiles.rename(a, b);
    };
    if (!isJobDirPath(from)) { await ren(from, to); return to; }
    const a = jobDirOf(from), b = jobDirOf(to);
    await ren(a, b);
    // 0.64.735: a folder that holds another job's file too is never moved along with this one: only its own file goes.
    if (await jobDirShared(from)) { await this.mkJob(to); await ren(from, to); return to; }
    const mid = b + from.slice(a.length);
    try { await ren(mid, to); return to; } catch (_) { return mid; }
  },
  current: () => Hub.storage.get('current').then(r => r && (r.value || r)).catch(() => null),
  setCurrent: path => Hub.storage.set('current', path).catch(() => {}),
  // 0.64.140: customers (and folders) removed in the Job manager. Their jobs sit in Trash until it's emptied.
  removed: () => Hub.storage.get('removedFolders').then(r => Array.isArray(r) ? r : r && Array.isArray(r.value) ? r.value : []).catch(() => []),
  setRemoved: v => Hub.storage.set('removedFolders', v).catch(() => {}),
  // 0.64.211: job folders Windows or OneDrive would not let go of on Empty trash. Hidden; deleted on a later empty.
  leftovers: () => Hub.storage.get('leftoverJobFolders').then(r => Array.isArray(r) ? r : r && Array.isArray(r.value) ? r.value : []).catch(() => []),
  setLeftovers: v => Hub.storage.set('leftoverJobFolders', v).catch(() => {}),
  // Only used for job folders left behind by an earlier delete (tidyLeftovers): they go to Deleted jobs as well.
  removeFolder: folder => stashFolder(`${JOB_ROOT}/${folder}`, folder.split('/').pop(), `${JOB_ROOT}/${folder}`),
  // Deletes a customer folder only when nothing but empty folders is left in it (a file someone put there stays).
  async removeIfBare(folder) {
    const all = await cdFiles.list(`${JOB_ROOT}/${folder}`, { recursive: true }).catch(() => null);
    if (!all || all.some(f => f.type !== 'folder')) return false;
    await cdFiles.delete(`${JOB_ROOT}/${folder}`); return true;
  },
};
const localJobs = {
  idx() { try { return JSON.parse(localStorage.getItem(KEY + '.jobs')) || { files: {}, folders: [] }; } catch (_) { return { files: {}, folders: [] }; } },
  put(x) { localStorage.setItem(KEY + '.jobs', JSON.stringify(x)); },
  async list() { const x = this.idx(); return { files: Object.entries(x.files).map(([path, m]) => ({ path, modified: m.modified, size: m.size })), folders: x.folders }; },
  async read(path) { return JSON.parse(localStorage.getItem(KEY + '.file:' + path)); },
  async write(path, txt) { localStorage.setItem(KEY + '.file:' + path, txt); const x = this.idx(); x.files[path] = { modified: new Date().toISOString(), size: txt.length }; this.put(x); },
  async remove(path) {
    const x = this.idx();
    if (path.endsWith(JOB_EXT)) { localStorage.removeItem(KEY + '.file:' + path); delete x.files[path]; }
    else { const f = path.slice(JOB_ROOT.length + 1); x.folders = x.folders.filter(n => !inFolder(n, f)); }
    this.put(x);
  },
  async move(from, to) {
    if (!from.endsWith(JOB_EXT)) {
      const x = this.idx(), a = from.slice(JOB_ROOT.length + 1), b = to.slice(JOB_ROOT.length + 1);
      x.folders = x.folders.map(n => inFolder(n, a) ? b + n.slice(a.length) : n);
      Object.keys(x.files).filter(p => p.startsWith(from + '/')).forEach(p => { const q = to + p.slice(from.length); localStorage.setItem(KEY + '.file:' + q, localStorage.getItem(KEY + '.file:' + p)); localStorage.removeItem(KEY + '.file:' + p); x.files[q] = x.files[p]; delete x.files[p]; });
      this.put(x); return;
    }
    const txt = localStorage.getItem(KEY + '.file:' + from); await this.write(to, txt); await this.remove(from);
  },
  async mkdir(folder) { const x = this.idx(); folder.split('/').forEach((_, i, a) => { const f = a.slice(0, i + 1).join('/'); if (!x.folders.includes(f)) x.folders.push(f); }); this.put(x); },
  // In a browser there are no real folders: a job is just its file (pictures and walk files download).
  mkJob: async () => {},
  removeJob(path) { return this.remove(path); },
  async moveJob(from, to) { if (from !== to) await this.move(from, to); return to; },
  current: async () => { try { return localStorage.getItem(KEY + '.current'); } catch (_) { return null; } },
  setCurrent: async path => { try { localStorage.setItem(KEY + '.current', path); } catch (_) {} },
  removed: async () => { try { return JSON.parse(localStorage.getItem(KEY + '.removedFolders')) || []; } catch (_) { return []; } },
  setRemoved: async v => { try { localStorage.setItem(KEY + '.removedFolders', JSON.stringify(v)); } catch (_) {} },
  leftovers: async () => [],
  setLeftovers: async () => {},
  async removeFolder(folder) { await this.remove(`${JOB_ROOT}/${folder}`); },
  async removeIfBare(folder) { if (Object.keys(this.idx().files).some(p => p.startsWith(`${JOB_ROOT}/${folder}/`))) return false; await this.remove(`${JOB_ROOT}/${folder}`); return true; },
};
const jobStore = () => inHub() ? hubJobs : localJobs;

/* ---------- Deleted jobs: kept 30 days, put back from the Trash (0.64.735) ---------- */
// Files › Cabinet Designer › Deleted jobs/<date time> <job>/ holds the job's folder (or, for a job whose folder isn't its
// own, its file) and deleted.json saying where it came from. It is outside Jobs, so it never shows as a job.
const DEL_ROOT = 'Deleted jobs', DEL_NOTE = 'deleted.json', DEL_DAYS = 30;
const lcp = s => String(s || '').toLowerCase();
// The job files in the job's folder on disk right now (read fresh, never from a list that may be out of date).
async function jobFilesIn(dir) {
  const all = await cdFiles.list(dir, { recursive: true });
  return all.filter(f => f.type !== 'folder' && lcp(f.path).endsWith(JOB_EXT));
}
// True when the job's folder holds any job file but this one (a second job saved, copied or nested inside it).
async function jobDirShared(path) {
  if (!isJobDirPath(path)) return true;
  const files = await jobFilesIn(jobDirOf(path)).catch(() => null);
  return !files || files.some(f => lcp(f.path) !== lcp(path));
}
// The folder a delete may take with the job: Jobs/<customer>[/<folder>]/<job>, holding no other job file. Else null.
async function ownJobDir(path) {
  if (!isJobDirPath(path)) return null;
  const d = jobDirOf(path);
  if (d.split('/').length < 3 || lcp(d.split('/').pop()) === lcp(JOB_DIRS.plans)) return null;
  return await jobDirShared(path) ? null : d;
}
const delStamp = (d = new Date()) => { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}${z(d.getMinutes())}`; };
async function delFreeDir(name) {
  const have = new Set(((await cdFiles.list(DEL_ROOT).catch(() => [])) || []).map(f => lcp(f.name)));
  let n = `${delStamp()} ${safeName(name) || 'Job'}`, base = n, i = 2;
  while (have.has(lcp(n))) n = `${base} (${i++})`;
  return `${DEL_ROOT}/${n}`;
}
// Moves a folder into Deleted jobs (one rename, so nothing is erased). Throws when it can't move.
async function stashFolder(dir, name, from, extra = {}) {
  const to = await delFreeDir(name);
  await cdFiles.mkdir(DEL_ROOT).catch(() => {});
  await cdFiles.rename(dir, `${to}/${dir.split('/').pop()}`);
  await cdFiles.upload(new File([JSON.stringify({ name, from, kind: 'folder', at: new Date().toISOString(), ...extra })], DEL_NOTE), to).catch(() => {});
  return to;
}
async function stashJob(path) {
  const name = jobNameOf(path), d = await ownJobDir(path);
  if (d) return stashFolder(d, name, d, { job: path });
  // The folder isn't the job's alone: only its own file goes.
  const to = await delFreeDir(name);
  await cdFiles.mkdir(to);
  await cdFiles.rename(path, `${to}/${path.split('/').pop()}`);
  await cdFiles.upload(new File([JSON.stringify({ name, from: path, kind: 'file', job: path, at: new Date().toISOString() })], DEL_NOTE), to).catch(() => {});
  return to;
}
// What is in Deleted jobs, newest first: { dir, name, at, from, kind, job }.
async function listDeleted() {
  if (!inHub()) return [];
  const tops = ((await cdFiles.list(DEL_ROOT).catch(() => [])) || []).filter(f => f.type === 'folder');
  const out = await Promise.all(tops.map(async f => {
    const dir = `${DEL_ROOT}/${f.name}`;
    let n = null; try { n = JSON.parse(await cdFiles.read(`${dir}/${DEL_NOTE}`)); } catch (_) {}
    const m = f.name.match(/^(\d{4})-(\d\d)-(\d\d) (\d\d)(\d\d) /), at = n && n.at || (m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).toISOString() : f.modified || '');
    return { dir, name: (n && n.name) || f.name.replace(/^\d{4}-\d\d-\d\d \d{4} /, ''), at, from: n && n.from, kind: n && n.kind, job: n && n.job };
  }));
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
// Deleted jobs older than 30 days are erased, once a session.
let delPurged = false;
async function purgeDeleted() {
  if (delPurged || !inHub()) return; delPurged = true;
  const old = Date.now() - DEL_DAYS * 864e5;
  for (const d of await listDeleted()) if (d.at && Date.parse(d.at) < old) await cdFiles.delete(d.dir).catch(() => {});
}
// Puts a deleted job back where it was (beside it with a new name when that spot is taken), in the Trash.
async function putBackDeleted(dir) {
  const d = (await listDeleted()).find(x => x.dir === dir); if (!d) throw new JobGone('That deleted job is no longer there.');
  const inside = (await cdFiles.list(dir)).filter(f => f.name !== DEL_NOTE);
  const files = await jobFilesIn(dir);
  if (!files.length) throw new Error('There is no job file in it to put back.');
  await refreshJobs();
  const taken = p => jobs.list.some(j => lcp(jobDirOf(j.path)) === lcp(p)) || [...jobs.folders, ...(jobs.jobDirs || [])].some(f => lcp(`${JOB_ROOT}/${f}`) === lcp(p));
  let back;
  if (d.kind === 'file' || inside.length !== 1 || inside[0].type !== 'folder') {
    const f = files[0], want = d.from && d.from.startsWith(JOB_ROOT + '/') && !jobs.list.some(j => lcp(j.path) === lcp(d.from)) ? d.from : null;
    back = want || freePath(want ? jobFolderOf(want) : (d.from ? jobFolderOf(d.from) : NO_CUST), d.name);
    if (!want) await hubJobs.mkJob(back);
    await cdFiles.rename(f.path, back);
  } else {
    const src = `${dir}/${inside[0].name}`, from = d.from && d.from.startsWith(JOB_ROOT + '/') ? d.from : `${JOB_ROOT}/${NO_CUST}/${inside[0].name}`;
    let to = from, i = 2; while (taken(to)) to = `${from} (${i++})`;
    await cdFiles.rename(src, to);
    const f = files[0]; back = to + f.path.slice(src.length);
  }
  await cdFiles.delete(dir).catch(() => {});
  await refreshJobs();
  return back;
}

async function refreshJobs() {
  let r = await jobStore().list();
  if (r.files.some(f => !isJobDirPath(f.path)) && await moveOldJobs(r)) r = await jobStore().list();
  jobs.list = r.files.map(f => ({ ...f, folder: jobFolderOf(f.path), name: jobNameOf(f.path) })).sort((a, b) => (b.modified || '').localeCompare(a.modified || ''));
  // 0.64.311 (Ayden 2026-12-09: Move listed jobs as places to move a job to): every job's own folder, with or without
  // its job file, is kept out of the customers and folders: the left list, Move, drag targets and new job all use these.
  const lc = s => s.toLowerCase();
  jobs.jobDirs = [...new Set([...(r.jobDirs || []), ...jobs.list.filter(j => isJobDirPath(j.path)).map(j => jobDirOf(j.path).slice(JOB_ROOT.length + 1))])];
  const isJobDir = f => jobs.jobDirs.some(d => lc(d) === lc(f));
  const all = [...r.folders, ...jobs.list.map(j => j.folder)].flatMap(f => f.split('/').length > 1 ? [topFolder(f), f] : [f]);
  jobs.folders = [...new Set(all)].filter(f => f && !isJobDir(f)).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
  jobs.removed = await jobStore().removed();
  jobs.leftovers = await jobStore().leftovers();
}
// 0.64.140 (Ayden 2026-12-01: "i cant rename customers or remove them"). A removed customer or folder is hidden from the
// Job manager; its jobs went to Trash. Restoring one of them, or putting a job there again, brings it back.
const isRemoved = f => (jobs.removed || []).some(r => inFolder(f, r)) || (jobs.leftovers || []).some(r => inFolder(f, r));
async function unremove(folder) {
  const keep = (jobs.removed || []).filter(r => !inFolder(folder, r));
  if (keep.length !== (jobs.removed || []).length) { jobs.removed = keep; await jobStore().setRemoved(keep); }
}
// 0.64.211 (Ayden 2026-12-04: "cant empty trash", EPERM on a job folder in OneDrive). Deletes one job from Trash.
// 0.64.735: the job moves to Deleted jobs (stashJob). When Windows or OneDrive holds its folder, the job stays in the
// Trash, untouched, and the message says so: nothing is hidden and erased later any more.
// Resolves to the error message, or '' when it went.
async function removeTrashedJob(st, path) {
  try { await st.removeJob(path); return ''; } catch (e) { return e.message || String(e); }
}
// Leftover job folders: deleted when nothing holds them any more. One whose job came back (restored) is kept.
async function tidyLeftovers() {
  const st = jobStore(), was = jobs.leftovers || [], keep = [];
  for (const d of was) {
    const inside = jobs.list.filter(j => j.path.startsWith(`${JOB_ROOT}/${d}/`));
    if (inside.some(j => jobStatus(j) !== 'trash')) continue;
    if (inside.length || !await st.removeFolder(d).then(() => true, () => false)) keep.push(d);
  }
  if (keep.length !== was.length) { jobs.leftovers = keep; await st.setLeftovers(keep); }
}
// After Trash is emptied: a removed customer with no jobs left has its folder deleted (when nothing else is in it).
async function tidyRemoved() {
  await tidyLeftovers();
  const st = jobStore(), left = [];
  for (const r of jobs.removed || []) {
    if (jobs.list.some(j => inFolder(j.folder, r)) || !await st.removeIfBare(r).catch(() => false)) left.push(r);
  }
  if (left.length !== (jobs.removed || []).length) { jobs.removed = left; await st.setRemoved(left); await refreshJobs(); }
}
// A path for this folder and name that no other job uses (a "(2)" is added when needed). The job's folder must not
// be taken by another job or by a customer's own folder either (Windows ignores case, so neither does this).
function freePath(folder, name, except, list = jobs.list, folders = jobs.folders) {
  // 0.64.321 (Ayden 2026-12-09: Copy/Open greyed out, "reading 'folder'"): the job's own folder (except) is never taken
  // by itself. 0.64.311 put every job's folder in jobDirs, so each save of the open job thought its folder was taken and
  // renamed it to "(2)", and the next save back, leaving the Job manager on a path that was gone.
  const lc = s => s.toLowerCase(), ex = except && lc(jobDirOf(except));
  const dirs = new Set(list.map(j => lc(jobDirOf(j.path))).filter(d => d !== ex)), own = new Set([...folders, ...(jobs.jobDirs || [])].map(f => lc(`${JOB_ROOT}/${f}`)).filter(d => d !== ex));
  // 0.64.735: another job's file is never written over, even one sitting in this job's own folder.
  const files = new Set(list.filter(j => !except || lc(j.path) !== lc(except)).map(j => lc(j.path)));
  const used = p => dirs.has(lc(jobDirOf(p))) || own.has(lc(jobDirOf(p))) || files.has(lc(p));
  let p = jobPath(folder, name), i = 2;
  while (used(p)) p = jobPath(folder, `${safeName(name)} (${i++})`);
  return p;
}
// 0.64.89: jobs saved the old flat way (Jobs/Smith/Kitchen.cdjob.json) move into their own folder
// (Jobs/Smith/Kitchen/Plans & Job/Kitchen.cdjob.json). Nothing is deleted: each file is moved, and one that can't be
// moved stays where it is and still opens. Resolves to true when something moved.
let jobsMoving = null;
function moveOldJobs(r) {
  if (jobsMoving) return jobsMoving;
  jobsMoving = (async () => {
    const st = jobStore(), cur = await st.current();
    const list = r.files.filter(f => isJobDirPath(f.path)), folders = r.folders.slice();
    let moved = false;
    for (const f of r.files.filter(x => !isJobDirPath(x.path))) {
      const to = freePath(jobFolderOf(f.path) || NO_CUST, jobNameOf(f.path), null, list, folders);
      try {
        await st.move(f.path, to); moved = true; list.push({ path: to });
        await st.mkJob(to);
        if (f.path === cur) await st.setCurrent(to);
        if (jobs.path === f.path) { jobs.path = to; jobs.folder = jobFolderOf(to); }
      } catch (e) { list.push(f); console.warn('Could not move job into its folder', f.path, e); }
    }
    return moved;
  })().finally(() => { jobsMoving = null; });
  return jobsMoving;
}

/* ---------- Saving the open job ---------- */
let jobTimer = null, jobQueue = Promise.resolve();
function saveJobSoon() {
  if (!jobs.path || jobs.closed) return;
  jobs.status = 'saving'; showSaveState();
  clearTimeout(jobTimer); jobTimer = setTimeout(() => flushJob(), 700);
}
// Writes the open job now. The file follows the job name, so renaming the job renames its file.
function flushJob() {
  clearTimeout(jobTimer);
  if (!jobs.path || !S || jobs.closed) return jobQueue;
  const txt = JSON.stringify(S), st = jobStore();
  jobQueue = jobQueue.then(async () => {
    const old = jobs.path;
    let want = freePath(jobs.folder, S.job.name, old);
    // A new job name renames the job's folder and file (renderings and walk files go along). If the folder can't be
    // renamed (open in another program), the job keeps saving where it is and the next save tries again.
    if (want !== old) want = await st.moveJob(old, want).catch(() => old);
    await st.write(want, txt);
    if (want !== old) { jobs.path = want; st.setCurrent(want); }
    const j = jobs.list.find(x => x.path === old);
    if (j) Object.assign(j, { path: want, name: jobNameOf(want), modified: new Date().toISOString() }); else jobs.list.unshift({ path: want, folder: jobs.folder, name: jobNameOf(want), modified: new Date().toISOString() });
    // The Job manager's pick follows the job when its file moves (a new name), so its buttons keep working.
    if (want !== old && jobs.sel === old) jobs.sel = want;
    jobs.status = 'saved'; saveNote = '';
  }).catch(e => { jobs.status = 'error'; saveNote = 'Could not save the job file: ' + e.message; }).then(showSaveState);
  return jobQueue;
}
function showSaveState() {
  const el = $('#savestate'); if (!el) return;
  el.dataset.state = jobs.status;
  el.textContent = { saving: 'Saving…', saved: 'Saved', error: 'Not saved' }[jobs.status];
  el.title = jobs.status === 'error' ? saveNote : jobs.path ? 'Saved in ' + jobs.path.slice(JOB_ROOT.length + 1) : '';
  const fl = $('#jobfolder'); if (fl) fl.textContent = jobs.folder || '';
}

/* ---------- Opening, creating and closing ---------- */
async function bootJobs() {
  const st = jobStore();
  await refreshJobs();
  const cur = await st.current();
  const tryOpen = async p => { try { const s = migrate(await st.read(p)); if (s) { setOpenJob(p); return s; } } catch (_) {} return null; };
  if (cur && jobs.list.some(j => j.path === cur)) { const s = await tryOpen(cur); if (s) return s; }
  if (jobs.list.length) { const s = await tryOpen(jobs.list[0].path); if (s) return s; }
  // First run with job files: the job saved by an older version becomes the first file, else the sample.
  let s = null, folder = NO_CUST;
  if (inHub()) { try { const r = await Hub.storage.get('job'); s = migrate(r && (r.value || r)); } catch (_) {} }
  s = s || loadLocal();
  if (!s) { s = migrate(seed()) || seed(); folder = 'Samples'; }
  const p = freePath(folder, s.job.name);
  await st.write(p, JSON.stringify(s)).catch(() => {}); await st.mkJob(p).catch(() => {});
  await refreshJobs(); setOpenJob(p);
  return s;
}
// Where the open job's renderings / walk files go in the hub: a folder inside the job's own folder (null outside the
// hub, or with no job open).
function jobOutDir(kind) { return inHub() && jobs.path && !jobs.closed && isJobDirPath(jobs.path) ? jobSubDir(jobs.path, kind) : null; }
// Saves a file the open job made into its folder (kind 'plans', 'render', 'walk' or 'files'). Resolves to where it
// went, for the message. With no job folder it goes to Files › Cabinet Designer (or the folder given) like before.
// 0.64.167 (Ayden 2026-12-02: "multiple different file locations make it one set file location"): every save button
// for a job (Save PDF, quotes, CSVs, exports, DXF, G-code, pictures, walk files) comes through here, so they all land
// in the job's own folder instead of Files › Cabinet Designer, Files › Cabinet Designer › G-code or Downloads.
async function saveToJob(file, kind, orFolder = 'Cabinet Designer') {
  const d = jobOutDir(kind);
  if (d) { await hubSaveOver(file, d, cdFiles); return ['Files', ...toLib(d).split('/')].join(' › '); }
  await hubSaveOver(file, orFolder); return 'Files › ' + orFolder.split('/').join(' › ');
}
// Where a save button puts the file, for its label: "job folder" with a job open in the hub, else "Files".
const saveWhere = () => (jobOutDir('files') ? 'job folder' : 'Files');
// Where the hub keeps this extension's files on its PC, so a printed plan's PDF path can be put on the clipboard.
let jobsDisk = null;
if (inHub()) Hub.api('/jobs/disk').then(r => { jobsDisk = r && r.dir ? r : null; }).catch(() => {});
function jobPdfPath(name) {
  const d = jobOutDir('plans'); if (!d || !jobsDisk) return null;
  return [jobsDisk.dir, ...d.split('/'), String(name || 'Plans').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.pdf'].join(jobsDisk.sep || '/');
}
function setOpenJob(path) { jobs.path = path; jobs.folder = jobFolderOf(path); jobs.closed = false; jobStore().setCurrent(path); }
// Swaps the app over to another job's data and clears everything that belonged to the last one.
function loadJobState(s, path) {
  if (typeof jobRev === 'number') jobRev++;
  // The last job's library changes go to the shop library first; the job opening gets the shop items it's missing.
  if (typeof shopLibSync === 'function') { shopLibSync(); shopLibOpen(s); }
  // 0.64.491: the app goes back to the plain floor plan, nothing picked, no tool or Walk running (jobview.js).
  if (typeof jobViewReset === 'function') jobViewReset();
  S = s; setOpenJob(path);
  if (typeof keepJobOffCeiling === 'function') keepJobOffCeiling();
  if (typeof missEnsureBase === 'function') try { missEnsureBase(); } catch (_) {}
  // 0.64.556: cabinets standing on a countertop sit on its surface (topitem.js), before their end panels are remade.
  if (typeof topSitSync === 'function') try { topSitSync(); } catch (_) {}
  if (typeof fillerFrontSync === 'function') try { fillerFrontSync(); } catch (_) {}
  if (typeof panelDepthSync === 'function') try { panelDepthSync(); } catch (_) {}
  if (typeof panelStackSync === 'function') try { panelStackSync(); } catch (_) {}
  // 0.64.267: cabinets narrowed for an end panel settle on open (a hood 0.64.258 shrank grows back, the uppers shrink).
  // 0.64.380: the panel pieces are made again on open too, so pieces saved by an older version match the job as it builds
  // now (they used to be remade only when a cabinet was shrunk for a panel).
  if (typeof panelRoomSync === 'function') try { panelRoomSync(); if (typeof panelItemSync === 'function') panelItemSync(); } catch (_) {}
  undoStack = []; redoStack = [];
  // 0.64.249: curtains and blinds start again as drawn.
  if (typeof softSeen === 'object') Object.keys(softSeen).forEach(k => { delete softSeen[k]; });
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {}
  hideJobs(); goTab('room'); requestAnimationFrame(fitView); showSaveState();
  // 0.64.213: the job check runs on every room as the job opens (helper.js).
  if (typeof helpOnOpen === 'function') helpOnOpen();
}
async function openJob(path) {
  if (path === jobs.path && !jobs.closed) { hideJobs(); return; }
  await flushJob();
  try {
    const s = migrate(await jobStore().read(path));
    if (!s) { flash('That file is not a Cabinet Designer job.'); return; }
    // 0.64.235 (Ayden 2026-12-04): a job opens on its first room, not the room it was saved on.
    if (s.rooms && s.rooms.length) { const r0 = s.rooms.find(r => !r.add) || s.rooms[0]; s.roomId = r0.id; }
    loadJobState(s, path); flash('Opened ' + s.job.name);
  } catch (e) { flash('Could not open the job: ' + e.message); }
}
// What belongs to one job only and never comes into a new job made while it is open (blankJob).
const JOB_OWN_KEYS = ['missBase', 'misses', 'missDone', 'marks', 'bidResult', 'uid', 'bidId', 'bidName', 'bidReview',
  'whatIf', 'gpl', 'gplPicOff', 'wiPicOff', 'printEdits', 'visuals', 'scope', 'carves', 'dxfParts', 'recuts', 'shopDone', 'topSq',
  'site', 'address', 'compass', 'bid', 'bidSheets', 'bidDraw', 'shopHours', 'extraHours', 'instWas', 'specDisc', 'id', 'looks', 'dnotes'];
// A new job starts with this job's libraries (materials, doors, hardware, products, templates) and one empty room.
function blankJob(name, customer) {
  const s = clone(S), d = seed();
  ['walls', 'cabinets', 'ctRuns'].forEach(k => delete s[k]);
  s.job = { ...s.job, name, customer: customer || '', notes: '' };
  // 0.64.336 (Ayden 2026-12-10, Covered Bridge from a bid came in with another job's quote lines and 3D colors): a new job
  // keeps this job's libraries and picks, never its own quote lines or its looks.
  s.job.lines = []; delete s.job.tex;
  // 0.64.213: the toe kick and front values come from Settings › Shop, not from the job that was open.
  if (typeof shopJobParams === 'function') s.job.params = { ...(s.job.params || {}), ...shopJobParams() }; delete s.job.priceOver; delete s.job.priceLock; delete s.job.doorLib; delete s.job.doorSwap;
  // 0.64.214: a new job has its own misses starting point, bid result and Bid Reader bid.
  // 0.64.630 (Ayden 2026-12-21, Refuge showed Covered Bridge's ghost option "Bench to the fridge"): a new job was a copy
  // of the open job's settings AND everything that belongs to that job only. JOB_OWN_KEYS is the one list of what stays
  // with the job it was made in: What if options, ghost options, print page edits and picks, the site, bid details, shop
  // progress, hours. The shop's picks (params, defaults, layout, rules, trim, labels) still come across.
  JOB_OWN_KEYS.forEach(k => delete s.job[k]);
  s.rooms = [newRoom('r1', 'Room 1', [])]; s.rooms[0].wallThick = s.job.wallThick; s.rooms[0].wallHeight = s.job.wallHeight;
  s.roomId = 'r1'; s.designer = null;
  // The shop library's version of every item (what was saved in any job), not just this job's copy.
  if (typeof shopLibNew === 'function') { shopLibSync(); shopLibNew(s); }
  // New jobs start on the shop's 3/4 Melamine cabinet material (Ayden 2026-11-19).
  const out = migrate(JSON.parse(JSON.stringify(s)));
  if (out && out.matTemplates && out.matTemplates.cabinet.some(t => t.id === MEL_CAB_TPL.id)) out.job.defaults.cabMatT = MEL_CAB_TPL.id;
  // 0.60.8: countertop corners are mitered unless one is set to run through (Ayden 2026-11-20: "mitered corner tops are
  // standard"). New jobs only; saved jobs keep the tops they were priced with.
  if (out && out.job) out.job.ctMiter = true;
  // 0.61.3: automatic end panels are their own pieces (Ayden 2026-11-23). New jobs only.
  if (out && out.job) out.job.layout = { ...(out.job.layout || {}), panelItems: true };
  // 0.64.380 (Ayden 2026-12-13): new jobs start with automatic end panels and fillers off; the Panels and Fillers switches
  // in the bar turn them on for the job.
  if (out && out.job) out.job.layout = { ...out.job.layout, autoPanels: false, autoFillers: false };
  return out || d;
}
async function newJob(name, folder, customer) {
  name = safeName(name) || 'New job'; folder = safeFolder(folder) || NO_CUST;
  await flushJob();
  const s = blankJob(name, customer), p = freePath(folder, name);
  ['status', 'stageAt', 'was', 'tag'].forEach(k => delete s.job[k]);
  await jobStore().mkdir(folder).catch(() => {}); await unremove(folder);
  await jobStore().write(p, JSON.stringify(s)); await jobStore().mkJob(p);
  await refreshJobs();
  // The new job shows in the job manager, picked, ready to open.
  jobs.sel = p; jobs.tab = ''; jobs.view = folder === NO_CUST ? '' : topFolder(folder); jobs.open[topFolder(folder)] = true; jobs.q = '';
  renderJobs(); flash('Made ' + name + '. Open it to start drawing.');
}
async function closeJob() {
  await flushJob();
  jobs.closed = true; showJobs();
}

/* ---------- Job browser ---------- */
function showJobs() { jobs.shown = true; jobs.confirm = null; refreshJobs().then(renderJobs); renderJobs(); }
function hideJobs() { if (jobs.closed) return; jobs.shown = false; $('#jobsheet').hidden = true; }
// Reads each job once (per save) for its room count and a small plan picture.
// 0.64.730 (Ayden 2026-12-28: "constant random stops and freezing", "when entering a new job"): the Job manager drew its
// table again each time one job's read came back, and each drawing asked again for every job whose read had not come
// back yet: with 40 jobs that was ~240 whole-job reads, up to ~190 at once, every one a full job file through the hub
// (in OneDrive) and parsed here. Now a read already on its way is waited for, not asked again, and at most JOBINFO_AT_ONCE
// jobs are read at a time, so the hub and the page stay free while the table fills in.
const JOBINFO_AT_ONCE = 3, jobInfoWait = new Map(), jobInfoQueue = [];
let jobInfoRunning = 0;
function jobInfoNext() {
  while (jobInfoRunning < JOBINFO_AT_ONCE && jobInfoQueue.length) {
    const go = jobInfoQueue.shift(); jobInfoRunning++;
    go().finally(() => { jobInfoRunning--; jobInfoNext(); });
  }
}
function jobInfo(j) {
  const k = j.path + '|' + j.modified;
  if (jobs.info[k]) return Promise.resolve(jobs.info[k]);
  if (jobInfoWait.has(k)) return jobInfoWait.get(k);
  const p = new Promise(done => {
    jobInfoQueue.push(async () => {
      try {
        const s = j.path === jobs.path && S ? S : await jobStore().read(j.path);
        const rooms = s.rooms || [], cabs = rooms.reduce((n, r) => n + (r.cabinets || []).length, 0);
        const jb = s.job || {};
        jobs.info[k] = { customer: jb.customer || '', status: jobStatusId(jb.status), stageAt: jb.stageAt || '', was: jb.was || '', tag: jb.tag || '', rooms: rooms.length, cabs, thumb: planThumb(rooms[0]) };
      } catch (_) { jobs.info[k] = { bad: true }; }
      jobInfoWait.delete(k); done(jobs.info[k]);
    });
    jobInfoNext();
  });
  jobInfoWait.set(k, p);
  return p;
}
// Small plan drawing of a room from saved data alone (it never touches the open job).
function planThumb(r) {
  if (!r || !(r.walls || []).length) return '<div class="thumb empty">No walls yet</div>';
  const pts = r.walls.flatMap(w => [[w.x1, w.y1], [w.x2, w.y2]]), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), pad = 24;
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, W = Math.max(...xs) - x0 + pad, H = Math.max(...ys) - y0 + pad;
  let s = '';
  [...(r.cabinets || [])].sort((a, b) => (a.cat === 'Wall') - (b.cat === 'Wall')).forEach(c => {
    const w = r.walls.find(k => k.id === c.wall); if (!w) return;
    const g = wg(w), f = w.thick / 2 + (c.outset || 0), P = (a, b) => wallPt(w, g, c.side, a, b);
    const poly = [P(c.off, f), P(c.off + c.w, f), P(c.off + c.w, f + c.d), P(c.off, f + c.d)];
    s += `<polygon class="${c.cat === 'Wall' ? 'c-wall' : c.cat === 'Tall' ? 'c-tall' : 'c-base'} nss" points="${polyPts(poly)}"/>`;
  });
  r.walls.forEach(w => { s += `<line class="thumbwall" x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke-width="${w.thick}"/>`; });
  return `<svg class="thumb" viewBox="${x0} ${y0} ${W} ${H}" aria-hidden="true">${s}</svg>`;
}
const when = iso => { if (!iso) return ''; const d = new Date(iso), now = new Date(); return d.toDateString() === now.toDateString() ? 'Today ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' }); };
/* ---------- Trash: the only status a job has now. Customers and their folders do the sorting (the Estimates/Production/... tabs were removed 0.51.0). ---------- */
const jobStatusId = st => st === 'trash' ? 'trash' : '';
const jobMeta = j => jobs.info[j.path + '|' + j.modified] || {};
const jobStatus = j => jobStatusId(jobMeta(j).status);
// Job manager, laid out like Mozaik's: New job, the customer folders and Trash on the left, search and the job table in the middle,
// and one column of buttons on the right that act on the picked job. Customers are the top folders; each can hold folders of its own (Estimate, Order...).
function renderJobs() {
  const el = $('#jobsheet'); if (!jobs.shown) { el.hidden = true; return; }
  el.hidden = false;
  if (jobs.tab !== 'trash') jobs.tab = '';
  const q = jobs.q.toLowerCase(), cur = !jobs.closed && jobs.list.find(j => j.path === jobs.path);
  const custOf = j => jobMeta(j).customer || (isUnsorted(j.folder) ? '' : topFolder(j.folder));
  const subOf = j => j.folder.split('/').slice(1).join('/');
  const inView = j => jobs.view === ALL_JOBS || jobs.q || jobs.tab === 'trash' || (jobs.view ? inFolder(j.folder, jobs.view) : isUnsorted(j.folder));
  const match = j => !q || [j.name, j.folder, jobMeta(j).customer, jobMeta(j).tag].join(' ').toLowerCase().includes(q);
  const rows = jobs.list.filter(j => inView(j) && match(j) && jobStatus(j) === jobs.tab);
  const key = { name: j => j.name.toLowerCase(), customer: j => custOf(j).toLowerCase(), folder: j => subOf(j).toLowerCase(), tag: j => (jobMeta(j).tag || '').toLowerCase(), cabs: j => jobMeta(j).cabs || 0, modified: j => j.modified || '' }[jobs.sort] || (j => j.modified || '');
  rows.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * jobs.dir; });
  const trashN = jobs.list.filter(j => jobStatus(j) === 'trash').length;
  const count = f => jobs.list.filter(j => inFolder(j.folder, f) && jobStatus(j) !== 'trash').length;
  const sel = rows.find(j => j.path === jobs.sel), sm = sel ? jobMeta(sel) : null, trash = jobs.tab === 'trash';
  const th = (k, l, cls = '') => `<th class="${cls}"><button class="jm-sort" data-act="jobs-sort" data-id="${k}" aria-pressed="${jobs.sort === k}">${l}${jobs.sort === k ? (jobs.dir > 0 ? ' ▲' : ' ▼') : ''}</button></th>`;
  const sid = sel ? esc(sel.path) : '', dis = sel ? '' : ' disabled';
  const shown = jobs.folders.filter(f => !isRemoved(f));
  const subsOf = c => shown.filter(f => f.startsWith(c + '/'));
  // "My jobs" is Unsorted at the top, so it isn't listed again as a customer (unless folders were made inside it).
  const custs = shown.filter(f => !f.includes('/') && (f !== NO_CUST || subsOf(f).length));
  const viewTop = jobs.view === ALL_JOBS ? '' : topFolder(jobs.view);
  const fopt = (f, on) => `<option value="${esc(f)}"${f === on ? ' selected' : ''}>${esc(folderLabel(f))}</option>`;
  const allN = jobs.list.filter(j => jobStatus(j) !== 'trash').length, unsortedN = jobs.list.filter(j => isUnsorted(j.folder) && jobStatus(j) !== 'trash').length;

  // Left: New job, All jobs, Unsorted, then each customer with its own folders under it.
  const tree = custs.map(c => {
    const open = jobs.open[c] || viewTop === c, subs = subsOf(c);
    return `<div class="jm-cust${open ? ' open' : ''}">
      <button class="folderbtn" data-act="jobs-folder" data-id="${esc(c)}" data-drop="${esc(c)}" data-fctx="${esc(c)}" title="Right-click to rename or remove" aria-current="${!trash && jobs.view === c}" aria-expanded="${open}">
        <i class="jm-caret" data-act="jobs-fold" data-id="${esc(c)}">${subs.length ? icon(open ? 'chevd' : 'chevr') : ''}</i>${icon('user')}<span>${esc(c)}</span><b>${count(c)}</b></button>
      ${open ? subs.map(f => `<button class="folderbtn sub" data-act="jobs-folder" data-id="${esc(f)}" data-drop="${esc(f)}" data-fctx="${esc(f)}" aria-current="${!trash && jobs.view === f}">${icon('folder')}<span>${esc(f.slice(c.length + 1))}</span><b>${count(f)}</b></button>`).join('') : ''}
      ${open && jobs.view && topFolder(jobs.view) === c && !jobs.view.includes('/') ? `<div class="folderadd sub"><input type="text" id="nf-sub" placeholder="New folder in ${esc(c)}" aria-label="New folder in ${esc(c)}"><button class="btn sm" data-act="folder-add-sub">${icon('plus')}Add</button></div>` : ''}
    </div>`;
  }).join('');
  const left = `<nav class="jm-left" aria-label="Customers and folders">
    <button class="jm-new" data-act="job-new-show">${icon('plus')}<span>New job</span></button>
    <div class="folders">
      <button class="folderbtn" data-act="jobs-folder" data-id="${ALL_JOBS}" aria-current="${!trash && jobs.view === ALL_JOBS}" title="Every job, with or without a customer">${icon('stack')}<span>All jobs</span><b>${allN}</b></button>
      <button class="folderbtn" data-act="jobs-folder" data-id="" data-drop="${NO_CUST}" aria-current="${!trash && !jobs.view}" title="Jobs not filed under a customer. Drag a job here to take it out of its customer.">${icon('folder')}<span>Unsorted</span><b>${unsortedN}</b></button>
      <div class="jm-sec">Customers</div>
      ${tree || '<div class="muted jm-none">No customers yet.</div>'}
      <div class="folderadd"><input type="text" id="nf-name" placeholder="New customer" aria-label="New customer name"><button class="btn sm" data-act="folder-add">${icon('plus')}Add</button></div>
      <button class="folderbtn jm-trash" data-act="jobs-tab" data-id="trash" aria-current="${trash}">${icon('trash')}<span>Trash</span><b>${trashN}</b></button>
    </div>
  </nav>`;

  // New job: name, customer and the folder inside it. It is made here and shows in the list, picked.
  const nc = jobs.newCust ?? (viewTop || ''), ncSubs = nc ? subsOf(nc) : [];
  const newForm = !jobs.newOpen ? '' : `<div class="card newjob"><h3>${icon('plus')}New job</h3>
    <div class="newgrid"><label class="f wide"><span>Job name</span><input type="text" id="nj-name" value="${esc(jobs.newName || '')}" placeholder="Smith kitchen"></label>
    <label class="f wide"><span>Customer</span><input type="text" id="nj-cust" list="nj-custs" value="${esc(nc)}" placeholder="Smith"><datalist id="nj-custs">${custs.map(c => `<option value="${esc(c)}">`).join('')}</datalist></label>
    <label class="f wide"><span>Folder</span><select id="nj-sub"><option value="">${nc ? 'In ' + esc(nc) : 'None (Unsorted)'}</option>${ncSubs.map(f => `<option value="${esc(f)}"${jobs.view === f ? ' selected' : ''}>${esc(f.slice(nc.length + 1))}</option>`).join('')}</select></label></div>
    <div class="row-actions"><button class="btn primary" data-act="job-create">Make job</button><button class="btn" data-act="job-new-hide">Cancel</button></div></div>`;

  // Right: one column of buttons for the picked job, like Mozaik.
  const side = trash ? `<div class="jm-side">
      <button class="btn primary" data-act="jobs-restore" data-id="${sid}"${dis}>Restore</button>
      <button class="btn danger" data-act="job-del" data-id="${sid}"${dis}>${sel && jobs.confirm === 'del' + sel.path ? 'Click again' : 'Delete'}</button>
      ${rows.length ? `<div class="jm-gap"></div><button class="btn danger" data-act="jobs-empty">${jobs.confirm === 'empty' ? 'Click again to empty' : 'Empty trash'}</button>` : ''}</div>`
    : `<div class="jm-side">
      <button class="btn primary" data-act="job-open" data-id="${sid}"${dis}>${sel && cur && cur.path === sel.path ? 'Keep working' : 'Open'}</button>
      <button class="btn" data-act="jobs-edit" data-id="rename"${dis}>Rename</button>
      <button class="btn" data-act="job-copy" data-id="${sid}"${dis}>Copy</button>
      <button class="btn" data-act="jobs-edit" data-id="move"${dis}>Move</button>
      <button class="btn danger" data-act="jobs-trash" data-id="${sid}"${dis}>Delete</button>
      ${inHub() ? `<button class="btn" data-act="jobs-reveal" data-id="${sid}"${dis} title="Open this job's folder (Plans & Job, Renderings, Walk Files)">${icon('folder')}Open folder</button>` : ''}
      <div class="jm-gap"></div>
      <label class="f"><span>Tag</span><input type="text" id="jm-tag" value="${esc(sm ? sm.tag || '' : '')}" placeholder="None"${dis}></label>
      <div class="jm-gap"></div>
      <button class="btn" data-act="jobs-export" data-id="${sid}"${dis}>${icon('download')}Export</button>
      <label class="btn">${icon('upload')}Import job<input type="file" multiple data-job-import hidden title="A Cabinet Designer job, or a Mozaik job (zipped job folder or .moz room files)"></label></div>`;

  const editBar = !sel ? '' : jobs.edit === 'rename' ? `<div class="jm-bar"><label class="f"><span>New name for ${esc(sel.name)}</span><input type="text" id="jm-name" value="${esc(sel.name)}"></label><button class="btn primary" data-act="jobs-rename" data-id="${sid}">Rename</button><button class="btn" data-act="jobs-edit" data-id="">Cancel</button></div>`
    : jobs.edit === 'move' ? `<div class="jm-bar"><label class="f"><span>Move ${esc(sel.name)} to</span><select id="mv-folder">${[NO_CUST, ...shown.filter(f => f !== NO_CUST)].map(f => fopt(f, isUnsorted(sel.folder) ? NO_CUST : sel.folder)).join('')}</select></label><button class="btn primary" data-act="job-move" data-id="${sid}">Move</button><button class="btn" data-act="jobs-edit" data-id="">Cancel</button></div>` : '';
  // 0.64.140: the picked customer (or folder) heads the list, with Rename and Remove beside its name.
  const fv = !trash && jobs.view && jobs.folders.includes(jobs.view) ? jobs.view : '', isCust = fv && !fv.includes('/'), kind = isCust ? 'customer' : 'folder';
  const fvN = fv.split('/').pop(), fvJobs = fv ? jobs.list.filter(j => inFolder(j.folder, fv)) : [], fvLive = fvJobs.filter(j => jobStatus(j) !== 'trash').length;
  const folderHead = !fv ? '' : `<h3 class="jm-where">${icon(isCust ? 'user' : 'folder')}${esc(fv.replace('/', ' › '))}</h3>
    <div class="jm-fops"><button class="btn sm" data-act="folder-rename-show">${icon('edit')}Rename ${kind}</button><button class="btn sm danger" data-act="folder-remove" data-id="${esc(fv)}">${icon('trash')}Remove ${kind}</button></div>`;
  const folderBar = !fv ? '' : jobs.renFolder ? `<div class="jm-bar"><label class="f"><span>New name for ${esc(fvN)}</span><input type="text" id="rf-name" value="${esc(fvN)}"></label><button class="btn primary" data-act="folder-rename">Rename</button><button class="btn" data-act="folder-rename-show">Cancel</button>
      ${isCust && fvJobs.length ? `<span class="muted jm-note">The folder is renamed on disk and ${fvJobs.length === 1 ? 'its job shows' : `its ${fvJobs.length} jobs show`} the new customer name.</span>` : ''}</div>`
    : jobs.confirm === 'rmf' + fv ? `<div class="jm-bar jm-warn"><span>${fvJobs.length ? `Remove ${esc(fvN)}? ${fvLive ? `${fvLive === 1 ? 'Its job goes' : `Its ${fvLive} jobs go`} to Trash, so you can still restore ${fvLive === 1 ? 'it' : 'them'}. ` : ''}The ${kind} comes back if you restore one of ${fvJobs.length === 1 ? 'its job' : 'its jobs'}. Its folder is deleted when you empty the Trash.` : `Remove ${esc(fvN)}? It has no jobs, so its empty folder is deleted.`}</span>
      <button class="btn danger" data-act="folder-remove" data-id="${esc(fv)}">Remove ${esc(fvN)}</button><button class="btn" data-act="folder-remove-no">Cancel</button></div>` : '';
  const where = jobs.q || jobs.view === ALL_JOBS ? 'all jobs' : jobs.view ? folderLabel(jobs.view) : 'Unsorted';

  el.innerHTML = `<div class="jobs jm">
    <div class="jobshead"><h2>${icon('folder')}Job manager</h2>
      <div class="row-actions">${cur ? `<button class="btn" data-act="jobs-back">${icon('back')}Back to ${esc(cur.name)}</button>` : ''}</div></div>
    <div class="jm-body">
      ${left}
      <section class="joblist">
        <div class="jm-top">${trash ? `<h3 class="jm-where">${icon('trash')}Trash</h3>` : folderHead || `<h3 class="jm-where">${icon(jobs.view === ALL_JOBS ? 'stack' : 'folder')}${jobs.view === ALL_JOBS ? 'All jobs' : 'Unsorted'}</h3>`}
          <div class="jobsearch">${icon('search')}<input type="text" id="jobq" placeholder="Search name, customer or tag" value="${esc(jobs.q)}" aria-label="Search jobs"></div></div>
        ${newForm}
        ${folderBar}
        ${editBar}
        <div class="card tscroll jm-grid"><table class="t jm-table"><thead><tr><th class="jm-pic"></th>${th('name', 'Job name')}${th('customer', 'Customer', 'jm-opt')}${th('folder', 'Folder', 'jm-opt')}${th('tag', 'Tag', 'jm-opt')}${th('cabs', 'Rooms · cabinets', 'jm-opt')}${th('modified', 'Saved')}</tr></thead>
        <tbody>${rows.map(j => {
          const m = jobMeta(j), open = cur && cur.path === j.path;
          return `<tr class="jm-row${j.path === jobs.sel ? ' on' : ''}" data-act="jobs-sel" data-id="${esc(j.path)}" tabindex="0" draggable="true">
            <td class="jm-pic">${m.thumb || '<div class="thumb empty"></div>'}</td>
            <td><b class="jobname">${esc(j.name)}</b>${open ? ' <span class="chip ok">Open now</span>' : ''}</td>
            <td class="jm-opt">${esc(custOf(j))}</td><td class="jm-opt">${esc(subOf(j))}</td>
            <td class="jm-opt">${m.tag ? `<span class="chip">${esc(m.tag)}</span>` : ''}</td>
            <td class="jm-opt n">${m.bad ? '<span class="muted">Can’t read</span>' : m.rooms != null ? `${m.rooms} · ${m.cabs}` : '…'}</td>
            <td class="n">${when(j.modified)}</td></tr>`;
        }).join('') || `<tr><td colspan="7"><div class="empty-note">${jobs.q ? 'No jobs match that search.' : trash ? 'Trash is empty.' : `No jobs in ${esc(where)}.`}${trash || jobs.q ? '' : ' <button class="btn sm primary" data-act="job-new-show">New job</button>'}</div></td></tr>`}</tbody></table></div>
        ${trash && (jobs.deleted || []).length ? `<h3 class="jm-where">${icon('trash')}Deleted jobs <span class="muted">(kept ${DEL_DAYS} days)</span></h3>
        <div class="card tscroll jm-grid"><table class="t jm-table"><thead><tr><th>Job name</th><th class="jm-opt">Was in</th><th>Deleted</th><th></th></tr></thead>
        <tbody>${jobs.deleted.map(d => `<tr><td><b class="jobname">${esc(d.name)}</b>${d.kind === 'file' ? ' <span class="muted">(job file only)</span>' : ''}</td><td class="jm-opt">${esc(d.from ? folderLabel(jobFolderOf(d.job || d.from + '/' + JOB_DIRS.plans + '/x' + JOB_EXT) || NO_CUST) : '')}</td><td class="n">${when(d.at)}</td>
          <td><button class="btn sm" data-act="job-putback" data-id="${esc(d.dir)}">Put back</button></td></tr>`).join('')}</tbody></table></div>` : ''}
        <div class="jm-foot">${rows.length} job${rows.length === 1 ? '' : 's'} in ${trash ? `Trash. Pick a job to restore it or delete it${inHub() ? ` (kept ${DEL_DAYS} days under Deleted jobs)` : ''}.` : esc(where) + '. Double-click a job to open it. Drag a job onto a customer or folder to move it.'}</div>
      </section>
      ${side}
    </div></div>`;
  // Every job is read once so the Trash count is right; the table fills in as they arrive.
  jobs.list.forEach(j => { if (!jobs.info[j.path + '|' + j.modified]) jobInfo(j).then(() => { if (jobs.shown) renderJobsSoon(); }); });
}
// Changes the job file's status or tag. The open job changes in place; any other job is read, changed and written back.
async function setJobMeta(path, patch) {
  const j = jobs.list.find(x => x.path === path); if (!j) return;
  const old = jobMeta(j);
  if (patch.status && patch.status !== old.status) patch = { ...patch, stageAt: new Date().toISOString() };
  if (path === jobs.path && !jobs.closed && S) { Object.assign(S.job, patch); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (_) {} await flushJob(); }
  else { const st = jobStore(), s = await st.read(path); Object.assign(s.job, patch); await st.write(path, JSON.stringify(s)); }
  await refreshJobs();
  const n = jobs.list.find(x => x.path === path); if (n) jobs.info[n.path + '|' + n.modified] = { ...old, ...patch };
}
let jobsRaf = 0;
function renderJobsSoon() { cancelAnimationFrame(jobsRaf); jobsRaf = requestAnimationFrame(() => { const f = document.activeElement && document.activeElement.id; renderJobs(); if (f) { const e = document.getElementById(f); if (e) { e.focus(); if (e.setSelectionRange && e.value) e.setSelectionRange(e.value.length, e.value.length); } } }); }

// 0.64.321: every Job manager button finds its job here. A job whose file moved since the list was drawn (saved under a
// new name, or changed on another computer) is found again by the list read fresh, never read as undefined.
class JobGone extends Error {}
async function jobFor(id) {
  if (!id) throw new JobGone('Pick a job first.');
  let j = jobs.list.find(x => x.path === id);
  if (!j) { await refreshJobs(); j = jobs.list.find(x => x.path === id); }
  if (!j) { jobs.sel = null; jobs.edit = null; throw new JobGone('That job was moved or renamed since the list was shown. The list is up to date now: pick it again.'); }
  return j;
}
// Saves the open job before a button reads or moves its file, and gives back where its file is after the save.
async function saveIfOpen(id) { if (id !== jobs.path || jobs.closed) return id; await flushJob(); return jobs.path; }
async function jobAction(a, id, id2) {
  const st = jobStore();
  try {
    switch (a) {
      case 'jobs': showJobs(); break;
      case 'jobs-back': hideJobs(); break;
      // Opens the job's folder in Explorer (Plans & Job, Renderings, Walk Files). No id = the open job.
      case 'jobs-reveal': {
        const p = id || (!jobs.closed && jobs.path); if (!p || !inHub()) break;
        await st.mkJob(p);
        const r = await cdFiles.reveal(jobDirOf(p));
        if (r && r.opened === false) flash(r.reason || 'The folder opens only on the hub computer.');
        break;
      }
      case 'job-close': await closeJob(); break;
      case 'jobs-folder': jobs.tab = ''; jobs.sel = null; jobs.view = id; jobs.renFolder = false; jobs.confirm = null; jobs.newCust = null; if (id && id !== ALL_JOBS) jobs.open[topFolder(id)] = true; renderJobs(); break;
      case 'jobs-fold': jobs.open[id] = !(jobs.open[id] || topFolder(jobs.view) === id); if (!jobs.open[id] && topFolder(jobs.view) === id) jobs.view = id; renderJobs(); break;
      case 'jobs-tab': jobs.tab = id; jobs.sel = null; jobs.edit = null; jobs.confirm = null; renderJobs();
        if (id === 'trash' && inHub()) { await purgeDeleted(); jobs.deleted = await listDeleted(); renderJobs(); }
        break;
      case 'jobs-sort': if (jobs.sort === id) jobs.dir = -jobs.dir; else { jobs.sort = id; jobs.dir = id === 'modified' || id === 'cabs' ? -1 : 1; } renderJobs(); break;
      // A second click on the same row soon after opens it (the first click redraws the table, so dblclick can't be used).
      case 'jobs-sel': {
        const again = jobs.sel === id && Date.now() - (jobs.selAt || 0) < 450; jobs.selAt = Date.now();
        if (again) { if (jobs.tab !== 'trash') await openJob(id); break; }
        if (jobs.sel !== id) { jobs.sel = id; jobs.edit = null; jobs.confirm = null; renderJobs(); }
        break;
      }
      case 'jobs-edit': jobs.edit = id || null; renderJobs(); requestAnimationFrame(() => { const i = $('#jm-name') || $('#mv-folder'); if (i) { i.focus(); if (i.select) i.select(); } }); break;
      case 'jobs-rename': {
        const j = await jobFor(id), n = safeName($('#jm-name').value);
        if (!n || n === j.name) { jobs.edit = null; renderJobs(); break; }
        if (id === jobs.path && !jobs.closed) { S.job.name = n; await flushJob(); jobs.sel = jobs.path; render(); }
        else { const s = await st.read(id), to = await st.moveJob(id, freePath(j.folder, n, id)); s.job.name = n; await st.write(to, JSON.stringify(s)); if (id === jobs.path) { jobs.path = to; st.setCurrent(to); } jobs.sel = to; }
        jobs.edit = null; await refreshJobs(); renderJobs(); flash('Renamed'); break;
      }
      case 'jobs-trash': {
        const m = jobMeta(await jobFor(id));
        await setJobMeta(id, { status: 'trash', was: jobStatusId(m.status) });
        if (id === jobs.path && !jobs.closed) { jobs.closed = true; }
        jobs.sel = null; renderJobs(); flash('Moved to Trash'); break;
      }
      case 'jobs-restore': { const rj = await jobFor(id), m = jobMeta(rj); await unremove(rj.folder); await setJobMeta(id, { status: jobStatusId(m.was && m.was !== 'trash' ? m.was : ''), was: '' }); jobs.sel = null; renderJobs(); flash('Restored'); break; }
      case 'jobs-empty': {
        if (jobs.confirm !== 'empty') { jobs.confirm = 'empty'; renderJobs(); break; }
        jobs.confirm = null;
        const stuck = [];
        for (const j of jobs.list.filter(x => jobStatus(x) === 'trash')) {
          if (j.path === jobs.path) { clearTimeout(jobTimer); await jobQueue; jobs.path = null; jobs.closed = true; }
          const err = await removeTrashedJob(st, j.path); if (err) stuck.push(j.name);
        }
        await refreshJobs(); await tidyRemoved(); renderJobs();
        jobs.deleted = await listDeleted();
        flash(stuck.length ? `Trash emptied, but ${stuck.length === 1 ? `${stuck[0]} could not move` : `${stuck.length} jobs could not move`} (usually OneDrive syncing, or a file or Explorer window open there), so ${stuck.length === 1 ? 'it is' : 'they are'} still in the Trash, untouched. Try again in a minute.` : `Trash emptied. The jobs are kept ${DEL_DAYS} days under Deleted jobs (bottom of the Trash), where Put back brings one back.`);
        break;
      }
      case 'jobs-export': {
        id = await saveIfOpen(id);
        const s = await st.read(id); saveFile(new Blob([JSON.stringify(s)], { type: 'application/json' }), jobNameOf(id) + JOB_EXT, 'Cabinet Designer/Job copies'); break;
      }
      case 'job-new-show': jobs.newOpen = true; jobs.newCust = null; renderJobs(); requestAnimationFrame(() => { const i = $('#nj-name'); if (i) i.focus(); }); break;
      case 'job-new-hide': jobs.newOpen = false; renderJobs(); break;
      case 'job-create': {
        const n = $('#nj-name').value, c = safeName($('#nj-cust').value), sub = $('#nj-sub').value;
        if (!safeName(n)) { $('#nj-name').focus(); flash('Give the job a name.'); break; }
        const f = sub && topFolder(sub) === c ? sub : c || NO_CUST;
        jobs.newOpen = false; jobs.newCust = null; await newJob(n, f, c); break;
      }
      case 'job-open': await openJob(id); break;
      case 'job-copy': {
        id = await saveIfOpen(id);
        const j = await jobFor(id), s = await st.read(id), to = freePath(j.folder, j.name + ' copy'); s.job.name = jobNameOf(to); ['uid', 'bidResult'].forEach(k => delete s.job[k]);
        await st.write(to, JSON.stringify(s)); await st.mkJob(to); await refreshJobs(); jobs.sel = to; renderJobs(); flash('Copied'); break;
      }
      case 'job-move': {
        const f = safeFolder(typeof id2 === 'string' ? id2 : $('#mv-folder').value) || NO_CUST, j = await jobFor(id);
        if (f === j.folder) { jobs.edit = null; renderJobs(); break; }
        id = await saveIfOpen(id);
        await st.mkdir(f).catch(() => {}); await unremove(f); const to = await st.moveJob(id, freePath(f, j.name, id));
        if (id === jobs.path) { jobs.path = to; jobs.folder = f; st.setCurrent(to); }
        jobs.edit = null; jobs.sel = to; await refreshJobs(); renderJobs(); showSaveState(); flash('Moved to ' + folderLabel(f)); break;
      }
      case 'job-del': {
        if (jobs.confirm !== 'del' + id) { jobs.confirm = 'del' + id; renderJobs(); break; }
        jobs.confirm = null;
        if (id === jobs.path) { clearTimeout(jobTimer); await jobQueue; jobs.path = null; jobs.closed = true; }
        const err = await removeTrashedJob(st, id); jobs.sel = null; await refreshJobs(); await tidyRemoved(); renderJobs();
        jobs.deleted = await listDeleted();
        flash(err ? `The job was not deleted: ${err} It is still in the Trash, untouched.` : `Job deleted. It is kept ${DEL_DAYS} days under Deleted jobs (bottom of the Trash), where Put back brings it back.`); break;
      }
      case 'job-putback': {
        const p = await putBackDeleted(id);
        jobs.deleted = await listDeleted(); jobs.tab = 'trash'; jobs.sel = p; renderJobs();
        flash(`Put back ${jobNameOf(p)} in the Trash. Pick it and press Restore to use it again.`); break;
      }
      case 'folder-add': { const f = safeName($('#nf-name').value); if (!f) break; await st.mkdir(f); await unremove(f); jobs.view = f; jobs.tab = ''; jobs.sel = null; jobs.open[f] = true; await refreshJobs(); renderJobs(); requestAnimationFrame(() => { const i = $('#nf-sub'); if (i) i.focus(); }); break; }
      case 'folder-add-sub': { const c = topFolder(jobs.view), n = safeName($('#nf-sub').value); if (!c || !n) break; const f = c + '/' + n; await st.mkdir(f); await unremove(f); jobs.view = f; jobs.open[c] = true; await refreshJobs(); renderJobs(); break; }
      case 'folder-ctx-rename': jobs.view = id; jobs.tab = ''; jobs.sel = null; jobs.open[topFolder(id)] = true; jobs.renFolder = false; // falls through to open the rename box
      case 'folder-rename-show': jobs.renFolder = !jobs.renFolder; jobs.confirm = null; renderJobs(); requestAnimationFrame(() => { const i = $('#rf-name'); if (i) { i.focus(); i.select(); } }); break;
      // Renames the customer (or folder) on disk: its jobs, renderings and walk files go along. A customer's jobs
      // also take the new customer name, so the Customer column, prints and quotes match.
      case 'folder-rename': {
        const old = jobs.view, par = old.includes('/') ? topFolder(old) + '/' : '', n = safeName($('#rf-name').value), f = n && par + n;
        if (!n || f === old) { jobs.renFolder = false; renderJobs(); break; }
        if (jobs.folders.some(x => x !== old && x.toLowerCase() === f.toLowerCase())) { flash(`There is already ${par ? 'a folder' : 'a customer'} called ${n}.`); break; }
        if (jobs.path && inFolder(jobs.folder, old)) await flushJob();
        const A = `${JOB_ROOT}/${old}`, B = `${JOB_ROOT}/${f}`, under = jobs.list.filter(j => inFolder(j.folder, old));
        // Windows sees Smith and smith as the same name, so a change of case goes through a spare name.
        if (A.toLowerCase() === B.toLowerCase()) { await st.move(A, A + '.renaming'); await st.move(A + '.renaming', B); } else await st.move(A, B);
        if (jobs.path && inFolder(jobFolderOf(jobs.path), old)) { jobs.folder = f + jobs.folder.slice(old.length); jobs.path = B + jobs.path.slice(A.length); st.setCurrent(jobs.path); }
        if (!par) for (const j of under) {
          const p = B + j.path.slice(A.length), same = c => !c || c.toLowerCase() === old.toLowerCase();
          if (p === jobs.path && !jobs.closed && S) { if (same(S.job.customer)) { S.job.customer = n; await flushJob(); } continue; }
          try { const s = await st.read(p); if (s && s.job && same(s.job.customer)) { s.job.customer = n; await st.write(p, JSON.stringify(s)); } } catch (e) { console.warn('Could not update the customer name in', p, e); }
        }
        if (jobs.open[old]) jobs.open[f] = true;
        if (jobs.sel && jobs.sel.startsWith(A + '/')) jobs.sel = B + jobs.sel.slice(A.length);
        jobs.view = f; jobs.renFolder = false; await refreshJobs(); renderJobs(); showSaveState(); if (!par) render(); flash(`Renamed to ${n}`); break;
      }
      // Removes a customer (or folder): asks first. Its jobs go to Trash and it is hidden; the folder is deleted when
      // the Trash is emptied. Restoring one of its jobs brings it back. An empty one is deleted straight away.
      case 'folder-remove-no': jobs.confirm = null; renderJobs(); break;
      case 'folder-remove': {
        const f = id || jobs.view; if (!f || f === ALL_JOBS) break;
        if (jobs.view !== f) { jobs.view = f; jobs.tab = ''; jobs.sel = null; jobs.open[topFolder(f)] = true; }
        if (jobs.confirm !== 'rmf' + f) { jobs.confirm = 'rmf' + f; jobs.renFolder = false; renderJobs(); break; }
        jobs.confirm = null;
        const under = jobs.list.filter(j => inFolder(j.folder, f)), now = new Date().toISOString();
        await Promise.all(under.map(j => jobInfo(j)));
        const live = under.filter(j => jobStatus(j) !== 'trash');
        for (const j of live) {
          if (j.path === jobs.path && !jobs.closed && S) { Object.assign(S.job, { status: 'trash', was: '', stageAt: now }); await flushJob(); jobs.closed = true; continue; }
          const s = await st.read(j.path); Object.assign(s.job, { was: jobStatusId(s.job.status), status: 'trash', stageAt: now }); await st.write(j.path, JSON.stringify(s));
        }
        const gone = !under.length && await st.removeIfBare(f).catch(() => false);
        if (!gone) { jobs.removed = [...(jobs.removed || []).filter(r => !inFolder(r, f)), f]; await st.setRemoved(jobs.removed); }
        jobs.view = f.includes('/') ? topFolder(f) : ''; jobs.sel = null; await refreshJobs(); renderJobs();
        flash(`Removed ${f.split('/').pop()}` + (live.length ? `. ${live.length} job${live.length === 1 ? '' : 's'} moved to Trash.` : ''));
        break;
      }
    }
  } catch (e) { flash(e instanceof JobGone ? e.message : 'Something went wrong: ' + e.message); refreshJobs().then(renderJobs); }
}
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const a = el.dataset.act;
  if (a === 'jobs' || a === 'job-close' || a.startsWith('job-') || a.startsWith('jobs-') || a.startsWith('folder-')) { e.stopPropagation(); if (el.closest('#ctxmenu')) hideCtx(); jobAction(a, el.dataset.id); }
}, true);
document.addEventListener('input', e => { if (e.target.id === 'jobq') { jobs.q = e.target.value; renderJobsSoon(); } });
document.addEventListener('change', e => {
  if (!jobs.shown) return;
  if (e.target.id === 'nj-cust') { jobs.newCust = safeName(e.target.value); const n = $('#nj-name') && $('#nj-name').value; jobs.newName = n; renderJobs(); requestAnimationFrame(() => { const i = $('#nj-sub'); if (i) i.focus(); }); }
  if (e.target.id === 'jm-tag' && jobs.sel) setJobMeta(jobs.sel, { tag: e.target.value.trim().slice(0, 40) }).then(renderJobs, err => flash('Could not save: ' + err.message));
  const inp = e.target.closest('input[data-job-import]');
  if (inp && inp.files[0]) { const f = [...inp.files]; (isMozaikPick(f) ? importMozaik(f).catch(err => flash('Could not import from Mozaik: ' + err.message)) : importJob(f[0])); inp.value = ''; }
});
// 0.64.140: right-click a customer or folder in the left list to rename or remove it.
document.addEventListener('contextmenu', e => {
  const b = jobs.shown && e.target.closest && e.target.closest('#jobsheet [data-fctx]'); if (!b) return;
  e.preventDefault();
  const f = b.dataset.fctx, kind = f.includes('/') ? 'folder' : 'customer', m = $('#ctxmenu');
  m.innerHTML = `<div class="ctxhead">${esc(f.replace('/', ' › '))}</div><button role="menuitem" data-act="folder-ctx-rename" data-id="${esc(f)}">Rename ${kind}</button><button role="menuitem" class="danger" data-act="folder-remove" data-id="${esc(f)}">Remove ${kind}…</button>`;
  m.hidden = false; m.classList.add('over-modal');
  const r = m.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(e.clientX, innerWidth - r.width - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(e.clientY, innerHeight - r.height - 8)) + 'px';
});
// Drag a job row onto a customer or folder in the left column to move it there.
document.addEventListener('dragstart', e => { const r = e.target.closest && e.target.closest('tr.jm-row'); if (!r) return; e.dataTransfer.setData('text/x-cdjob', r.dataset.id); e.dataTransfer.effectAllowed = 'move'; });
document.addEventListener('dragover', e => { const d = e.target.closest && e.target.closest('[data-drop]'); if (!d || !jobs.shown || ![...e.dataTransfer.types].includes('text/x-cdjob')) return; e.preventDefault(); document.querySelectorAll('.drop-on').forEach(x => x !== d && x.classList.remove('drop-on')); d.classList.add('drop-on'); });
document.addEventListener('dragleave', e => { const d = e.target.closest && e.target.closest('[data-drop]'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('drop-on'); });
document.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('[data-drop]'); if (!d || !jobs.shown) return; const p = e.dataTransfer.getData('text/x-cdjob'); if (!p) return; e.preventDefault(); d.classList.remove('drop-on'); jobAction('job-move', p, d.dataset.drop); });
// A job file from Export (or another computer) comes in as a new job; it never replaces one you have.
async function importJob(file) {
  try {
    const raw = JSON.parse(await file.text());
    // 0.64.336: a Bid Reader takeoff (.json) is a bid to draw, through the same import as Bid Reader's own jobs.
    if (raw && raw.from === 'bid-reader' && Array.isArray(raw.rows)) { await importMozaik([file], { from: 'Bid Reader' }); return; }
    const s = migrate(raw);
    if (!s || !s.rooms) { flash('That file is not a Cabinet Designer job.'); return; }
    const folder = viewFolder(jobs.view), p = freePath(folder, s.job.name || file.name.replace(/\.cdjob\.json$|\.json$/i, ''));
    s.job.name = jobNameOf(p); if (s.job.status === 'trash') s.job.status = s.job.was || '';
    await jobStore().mkdir(folder).catch(() => {}); await jobStore().write(p, JSON.stringify(s)); await jobStore().mkJob(p);
    await refreshJobs(); jobs.tab = jobStatusId(s.job.status); jobs.sel = p; renderJobs(); flash('Imported ' + s.job.name);
  } catch (e) { flash('Could not import: ' + e.message); }
}
document.addEventListener('keydown', e => {
  if (!jobs.shown) return;
  if (e.key === 'Enter' && e.target.closest('.newjob')) jobAction('job-create');
  else if (e.key === 'Enter' && e.target.id === 'nf-name') jobAction('folder-add');
  else if (e.key === 'Enter' && e.target.id === 'nf-sub') jobAction('folder-add-sub');
  else if (e.key === 'Enter' && e.target.id === 'rf-name') jobAction('folder-rename');
  else if (e.key === 'Enter' && e.target.id === 'jm-name') jobAction('jobs-rename', jobs.sel);
  else if (e.key === 'Enter' && e.target.id === 'mv-folder') jobAction('job-move', jobs.sel);
  else if (e.key === 'Enter' && (e.target.id === 'jm-tag')) e.target.blur();
  else if (e.key === 'Enter' && e.target.closest('tr.jm-row')) jobAction('job-open', e.target.closest('tr.jm-row').dataset.id);
  else if (e.key === 'Escape' && !jobs.closed) hideJobs();
});

/* ---------- Work group: someone on another computer saved this job ---------- */
// The hub copies a shared job's new version onto this computer and says so here. Show it right
// away, so the next save builds on their changes instead of writing over them.
if (inHub() && window.Hub && Hub.group) Hub.group.onChange(async ({ by }) => {
  await jobQueue;
  if (jobs.shown) { await refreshJobs(); renderJobs(); }
  if (!jobs.path || jobs.closed || jobs.status === 'saving') return;
  try {
    const s = migrate(await jobStore().read(jobs.path));
    if (!s || JSON.stringify(s) === JSON.stringify(S)) return;
    const keepRoom = S.roomId;
    undoStack.push(JSON.stringify(S)); redoStack = [];
    S = attachRoom(s); if (S.rooms.some(r => r.id === keepRoom)) S.roomId = keepRoom;
    fixSel(); render(); flash(`${by || 'Someone'} saved changes to this job. You're looking at the latest.`);
  } catch (_) {}
});
