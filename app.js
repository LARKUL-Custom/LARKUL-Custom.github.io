// Hub shell: tab routing, home dashboard, file library, extension frames.
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

async function api(url, opts = {}) {
  const init = { ...opts };
  if (opts.json !== undefined) {
    init.body = JSON.stringify(opts.json);
    init.headers = { 'Content-Type': 'application/json' };
  }
  const res = await fetch(url, init);
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  // On a phone whose sign-in ran out, go back to the PIN page.
  if (res.status === 401 && data?.signIn) location.href = '/login';
  if (!res.ok) throw new Error(data?.error || res.statusText);
  return data;
}

function toast(msg, type = '') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').append(el);
  setTimeout(() => el.remove(), 4000);
}

function formatSize(n) {
  if (n == null) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(i && n < 10 ? 1 : 0)} ${units[i]}`;
}

function formatDate(iso, withTime = true) {
  if (!iso) return '';
  const d = new Date(iso);
  const opts = { month: 'short', day: 'numeric' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  if (withTime && (d.getHours() || d.getMinutes())) Object.assign(opts, { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleString(undefined, opts);
}

const FILE_ICONS = { pdf: '📕', doc: '📘', docx: '📘', xls: '📗', xlsx: '📗', csv: '📗', png: '🖼️', jpg: '🖼️', jpeg: '🖼️', gif: '🖼️', webp: '🖼️', mp4: '🎞️', mov: '🎞️', zip: '🗜️', txt: '📄', md: '📄' };
const fileIcon = (item) => (item.type === 'folder' ? '📁' : FILE_ICONS[item.name.split('.').pop().toLowerCase()] || '📄');

// ---- state ------------------------------------------------------------------

const state = {
  extensions: [],
  business: {},
  reminders: [],
  folder: '',
  frames: new Map(), // id -> element, kept alive so extensions keep their state between tabs
};

// ---- routing ----------------------------------------------------------------

function route() {
  const [, tab = 'home', ...rest] = location.hash.split('/');
  for (const v of document.querySelectorAll('.view')) v.hidden = true;
  for (const f of state.frames.values()) f.hidden = true;
  for (const a of document.querySelectorAll('.nav-item')) a.classList.remove('active');

  if (tab === 'ext') {
    const id = decodeURIComponent(rest[0] || '');
    $(`.nav-item[data-tab="ext:${CSS.escape(id)}"]`)?.classList.add('active');
    showExtension(id);
    setTitle();
    groupPresence();
    return;
  }
  const view = document.getElementById(`view-${tab}`) || $('#view-home');
  view.hidden = false;
  $(`.nav-item[data-tab="${view.id.slice(5)}"]`)?.classList.add('active');
  setTitle();
  if (view.id === 'view-home') loadHome();
  if (view.id === 'view-files') {
    state.folder = rest.map(decodeURIComponent).join('/');
    if (inTeam(state.folder)) {
      $('.nav-item[data-tab="files"]')?.classList.remove('active');
      $('.nav-item[data-tab="team"]')?.classList.add('active');
    }
    loadFiles();
  }
  if (view.id === 'view-manage') loadManage();
  if (view.id === 'view-store') loadStore();
  if (view.id === 'view-group') loadGroup();
  groupPresence();
}
window.addEventListener('hashchange', route);

// Phone layout: the sidebar is a slide-in menu, and the top bar names the current page.
function setTitle() {
  $('#topbar-title').textContent = $('.nav-item.active span:nth-child(2)')?.textContent || 'Extension Hub';
  document.body.classList.remove('menu-open');
}
$('#menu-btn').onclick = () => document.body.classList.toggle('menu-open');
$('#scrim').onclick = () => document.body.classList.remove('menu-open');

// On a wide screen the menu can fold away, giving the open tab the whole window. Remembered per device.
function setNavHidden(hidden) {
  document.body.classList.toggle('nav-hidden', hidden);
  try { localStorage.setItem('hub.navHidden', hidden ? '1' : ''); } catch {}
}
try { if (localStorage.getItem('hub.navHidden')) document.body.classList.add('nav-hidden'); } catch {}
$('#nav-hide').onclick = () => setNavHidden(true);
$('#nav-show').onclick = () => setNavHidden(false);
// The desktop app's View menu (Ctrl+\) calls this, so it works even while an extension has the keyboard.
window.hubToggleNav = () => setNavHidden(!document.body.classList.contains('nav-hidden'));

// ---- extensions -------------------------------------------------------------

async function loadExtensions() {
  state.extensions = await api('/api/extensions');
  const nav = $('#ext-nav');
  nav.innerHTML = state.extensions.length
    ? state.extensions.map((e) => `
        <a class="nav-item" href="#/ext/${encodeURIComponent(e.id)}" data-tab="ext:${esc(e.id)}" title="${esc(e.description)}">
          <span class="nav-icon">${esc(e.icon)}</span><span>${esc(e.name)}</span>
          ${e.error ? '<span class="dot err" title="Has an error"></span>' : e.process.status === 'running' ? '<span class="dot" title="Running"></span>' : ''}
        </a>`).join('')
    : '<div class="nav-empty">None yet</div>';
  const updates = state.extensions.filter((e) => e.update?.available).length;
  $('#update-badge').textContent = updates || '';
  $('#update-badge').hidden = !updates;
  $('#ext-cards').innerHTML = state.extensions.length
    ? state.extensions.map((e) => `
        <a class="ext-card" href="#/ext/${encodeURIComponent(e.id)}">
          <span class="icon">${esc(e.icon)}</span>
          <div><div>${esc(e.name)}</div><div class="desc">${esc(e.description || (e.error ? 'Has an error, see Manage' : ''))}</div></div>
        </a>`).join('')
    : '<div class="empty">No extensions yet. See Manage extensions to add one.</div>';
}

function extById(id) {
  return state.extensions.find((e) => e.id === id);
}

function showExtension(id) {
  const ext = extById(id);
  if (!ext) {
    $('#view-home').hidden = false;
    return toast('That extension is not installed', 'error');
  }
  let frame = state.frames.get(id);
  if (!frame) {
    frame = document.createElement('div');
    frame.className = 'ext-frame';
    $('#ext-frames').append(frame);
    state.frames.set(id, frame);
    renderExtFrame(ext, frame);
  }
  frame.hidden = false;
}

function renderExtFrame(ext, frame) {
  const bar = `
    <div class="ext-bar">
      <span class="ext-bar-name">${esc(ext.name)}</span>
      <span class="grow"></span>
      ${ext.canRun && ext.process.status !== 'running' ? `<span class="status ${ext.process.status}">${ext.process.status}</span>` : ''}
      <button class="ext-bar-btn" data-act="reload" title="Reload" aria-label="Reload">↻</button>
      <a class="ext-bar-btn" href="${esc(ext.src)}" target="_blank" rel="noopener" title="Open in new window" aria-label="Open in new window">⧉</a>
    </div>`;

  if (ext.error) {
    frame.innerHTML = `${bar}<div class="ext-offline"><div>⚠️ This extension could not load.</div><code>${esc(ext.error)}</code></div>`;
  } else if (state.remote && ext.mode === 'url') {
    // A separate app on the PC's own address, which a phone can't open.
    frame.innerHTML = `${bar}<div class="ext-offline"><div>${esc(ext.name)} is a separate app that only opens on the PC.</div></div>`;
  } else if (ext.canRun && ext.process.status !== 'running') {
    frame.innerHTML = `${bar}<div class="ext-offline"><div>${esc(ext.name)} isn't running.</div><button class="btn primary" data-act="start">Start ${esc(ext.name)}</button></div>`;
  } else {
    frame.innerHTML = `${bar}<iframe src="${esc(ext.src)}" title="${esc(ext.name)}" allow="clipboard-read; clipboard-write; fullscreen; microphone; camera"></iframe>`;
  }

  frame.onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'reload') {
      await loadExtensions();
      renderExtFrame(extById(ext.id) || ext, frame);
    }
    if (act === 'start') {
      e.target.disabled = true;
      e.target.textContent = 'Starting…';
      try {
        await api(`/api/extensions/${ext.id}/start`, { method: 'POST' });
        // Give the app a moment to open its port before loading it.
        await new Promise((r) => setTimeout(r, 2500));
        await loadExtensions();
        renderExtFrame(extById(ext.id), frame);
      } catch (err) {
        toast(err.message, 'error');
      }
    }
  };
}

// ---- home -------------------------------------------------------------------

async function loadHome() {
  const now = new Date();
  const h = now.getHours();
  $('#greeting').textContent = `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}`;
  $('#today').textContent = now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const [business, reminders, recent] = await Promise.all([
    api('/api/home/business'),
    api('/api/home/reminders'),
    api('/api/files?recursive=1&limit=6'),
  ]);
  state.business = business;
  state.reminders = reminders;
  $('#brand-name').textContent = business.name || 'Extension Hub';
  renderBusiness();
  renderReminders();
  $('#recent-files').innerHTML = recent.length
    ? recent.map((f) => `
        <a class="file-mini" href="/api/files/raw?path=${encodeURIComponent(f.path)}" target="_blank">
          <span>${fileIcon(f)}</span><span class="grow">${esc(f.name)}</span>
          <span class="meta">${formatSize(f.size)} · ${formatDate(f.modified, false)}</span>
        </a>`).join('')
    : '<div class="empty">No files yet.</div>';
}

const BUSINESS_FIELDS = [
  ['name', 'Business name'], ['owner', 'Owner'], ['phone', 'Phone'], ['email', 'Email'],
  ['address', 'Address'], ['website', 'Website'], ['notes', 'Notes'],
];

function renderBusiness() {
  const b = state.business;
  const rows = BUSINESS_FIELDS.filter(([k]) => !['name', 'notes'].includes(k) && b[k])
    .map(([k, label]) => {
      let v = esc(b[k]);
      if (k === 'email') v = `<a href="mailto:${v}">${v}</a>`;
      if (k === 'phone') v = `<a href="tel:${v}">${v}</a>`;
      if (k === 'website') v = `<a href="${/^https?:/.test(b[k]) ? v : `https://${v}`}" target="_blank" rel="noopener">${v}</a>`;
      return `<dt>${label}</dt><dd>${v}</dd>`;
    }).join('');
  $('#business').innerHTML = `
    <div class="biz">
      <div class="biz-name">${esc(b.name || 'My Business')}</div>
      ${rows ? `<dl>${rows}</dl>` : '<div class="empty">Add your phone, email, address and other details with Edit.</div>'}
      ${b.notes ? `<div class="notes">${esc(b.notes)}</div>` : ''}
    </div>`;
}

$('#edit-business').onclick = () => {
  const b = state.business;
  openDialog(`
    <form method="dialog" id="biz-form">
      <h2>Business details</h2>
      <div class="form-grid">
        ${BUSINESS_FIELDS.map(([k, label]) => `<label>${label}${k === 'notes'
          ? `<textarea name="${k}" rows="4">${esc(b[k])}</textarea>`
          : `<input name="${k}" value="${esc(b[k])}">`}</label>`).join('')}
      </div>
      <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="save">Save</button></div>
    </form>`, async (dialog) => {
    if (dialog.returnValue !== 'save') return;
    state.business = await api('/api/home/business', { method: 'PUT', json: Object.fromEntries(new FormData($('#biz-form'))) });
    $('#brand-name').textContent = state.business.name || 'Extension Hub';
    renderBusiness();
  });
};

function renderReminders() {
  const showDone = $('#show-done').checked;
  const list = state.reminders.filter((r) => showDone || !r.done);
  const now = new Date();
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const groups = { overdue: [], today: [], upcoming: [], someday: [], done: [] };
  for (const r of list) {
    if (r.done) groups.done.push(r);
    else if (!r.due) groups.someday.push(r);
    else if (new Date(r.due) < now) groups.overdue.push(r);
    else if (new Date(r.due) < endOfToday) groups.today.push(r);
    else groups.upcoming.push(r);
  }
  const byDue = (a, b) => (a.due || '').localeCompare(b.due || '') || a.createdAt.localeCompare(b.createdAt);
  const labels = { overdue: 'Overdue', today: 'Today', upcoming: 'Upcoming', someday: 'No date', done: 'Done' };
  const html = Object.entries(groups).filter(([, rs]) => rs.length).map(([g, rs]) => `
    <div class="rem-group ${g}">${labels[g]}</div>
    ${rs.sort(byDue).map((r) => `
      <div class="rem ${r.done ? 'done' : ''}" data-id="${esc(r.id)}">
        <input type="checkbox" ${r.done ? 'checked' : ''} aria-label="Mark done">
        <span class="title">${esc(r.title)}</span>
        ${r.source && r.source !== 'hub' ? `<span class="tag">${esc(extById(r.source)?.name || r.source)}</span>` : ''}
        <span class="meta ${g === 'overdue' ? 'overdue' : ''}">${formatDate(r.due)}</span>
        <button class="btn ghost small del" title="Delete">✕</button>
      </div>`).join('')}`).join('');
  $('#reminders').innerHTML = html || '<div class="empty">Nothing to remember. Nice.</div>';
}

$('#show-done').onchange = renderReminders;

$('#reminders').onclick = async (e) => {
  const row = e.target.closest('.rem');
  if (!row) return;
  const id = row.dataset.id;
  if (e.target.matches('input[type=checkbox]')) {
    const updated = await api(`/api/home/reminders/${id}`, { method: 'PATCH', json: { done: e.target.checked } });
    state.reminders = state.reminders.map((r) => (r.id === id ? updated : r));
    renderReminders();
  }
  if (e.target.closest('.del')) {
    await api(`/api/home/reminders/${id}`, { method: 'DELETE' });
    state.reminders = state.reminders.filter((r) => r.id !== id);
    renderReminders();
  }
};

$('#reminder-form').onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  const { title, due } = Object.fromEntries(new FormData(form));
  const r = await api('/api/home/reminders', { method: 'POST', json: { title, due: due ? new Date(due).toISOString() : null } });
  state.reminders.push(r);
  form.reset();
  renderReminders();
};

// ---- files ------------------------------------------------------------------

const ARCHIVE = 'Archive';
const TEAM = 'Team Files';
const inTeam = (p) => p === TEAM || p.startsWith(`${TEAM}/`);
const inArchive = (p) => p === ARCHIVE || p.startsWith(`${ARCHIVE}/`);

async function loadFiles() {
  const folder = state.folder;
  const parts = folder ? folder.split('/') : [];
  $('#crumbs').innerHTML = [`<a href="#/files">All files</a>`]
    .concat(parts.map((p, i) => `<span>/</span><a href="#/files/${parts.slice(0, i + 1).map(encodeURIComponent).join('/')}">${esc(p)}</a>`))
    .join('');
  const shared = folder && state.group?.joined ? groupItemFor('library', folder) : null;
  const [items, schedules, archived, rules, team] = await Promise.all([
    api(`/api/files?folder=${encodeURIComponent(folder)}`).catch((e) => (shared || folder === 'Team Drafts' ? [] : Promise.reject(e))),
    api('/api/archive/schedules'),
    inArchive(folder) ? api('/api/archive') : [],
    api('/api/archive/rules').catch(() => ({})),
    shared?.pick && shared.pick !== 'all' ? api(`/api/group/items/${encodeURIComponent(shared.id)}/files`).catch(() => null) : null,
  ]);
  // In a shared folder, what the team has that isn't on this computer is listed too, so people
  // can see everything there and add just the jobs they want.
  const away = [];
  if (team) {
    const here = new Set(items.map((f) => f.path));
    const rows = new Map();
    for (const f of team.files) {
      if (f.here || !f.key.startsWith(`${folder}/`)) continue;
      const rest = f.key.slice(folder.length + 1);
      const slash = rest.indexOf('/');
      const p = slash < 0 ? f.key : `${folder}/${rest.slice(0, slash)}`;
      if (here.has(p) && slash < 0) continue;
      const row = rows.get(p) || { path: p, name: slash < 0 ? rest : rest.slice(0, slash), type: slash < 0 ? 'file' : 'folder', size: 0, count: 0, at: '', byName: '', inside: here.has(p) };
      row.size += f.size || 0;
      row.count += 1;
      if ((f.at || '') > row.at) Object.assign(row, { at: f.at, byName: f.byName });
      rows.set(p, row);
    }
    away.push(...[...rows.values()].sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'folder' ? -1 : 1)));
  }
  // Shared folders right inside this one that aren't here yet, such as a teammate's unpushed work in Team Drafts.
  if (state.group?.joined) {
    const here = new Set(items.map((f) => f.path));
    for (const i of state.group.items || []) {
      if (i.scope !== 'library' || i.base !== folder || i.pick !== 'none') continue;
      const p = folder ? `${folder}/${i.name}` : i.name;
      if (here.has(p) || away.some((r) => r.path === p)) continue;
      away.push({ path: p, name: i.name, type: i.kind, size: 0, count: i.files, at: i.last?.at || i.sharedAt, byName: i.last?.byName || i.sharedByName, itemId: i.id, title: i.title });
    }
  }
  state.teamAway = { itemId: shared?.id, rows: away };
  state.rules = rules;
  const rule = rules[folder];
  $('#auto-archive').hidden = inArchive(folder);
  $('#auto-archive-note').hidden = !rule;
  if (rule) $('#auto-archive-note').innerHTML = `🗓️ Anything in this folder that nobody changes for <strong>${rule.days} day${rule.days === 1 ? '' : 's'}</strong> is zipped into <a href="#/files/Archive${folder ? `/${folder.split('/').map(encodeURIComponent).join('/')}` : ''}">Archive</a> by itself. Restore brings it back.${inTeam(folder) ? ' Only this computer does this, and the archive is kept here, so the shared cloud folder stays small.' : ''}`;
  state.schedules = schedules;
  renderTeamBanner(folder);
  const zips = new Map(archived.map((z) => [z.path, z]));
  $('#archive-intro').hidden = folder !== ARCHIVE;
  const awayRows = away.map((f) => `
        <tr class="team-away" data-path="${esc(f.path)}" data-type="${f.type}"${f.itemId ? ` data-item="${esc(f.itemId)}"` : ''} style="opacity:.75">
          <td><span class="name"${f.type === 'folder' && !f.itemId ? ' data-act="open"' : ''}><span>☁️</span><span>${esc(f.name)}</span></span><div class="file-note">${f.title ? `${esc(f.title)} · ` : ''}${f.inside ? `${f.count} more file${f.count === 1 ? '' : 's'} in the team folder` : `In the team folder${f.type === 'folder' ? ` · ${f.count} file${f.count === 1 ? '' : 's'}` : ''}`}${f.byName ? ` · last saved by ${esc(f.byName)}` : ''}</div></td>
          <td class="num hide-sm">${f.itemId ? '' : formatSize(f.size)}</td>
          <td class="num hide-sm">${f.at ? formatDate(f.at) : ''}</td>
          <td class="row-actions"><button class="btn primary small" data-act="team-add">Add to my computer</button></td>
        </tr>`).join('');
  $('#file-list').innerHTML = items.length || away.length ? `
    <table class="file-table">
      <thead><tr><th>Name</th><th class="hide-sm">Size</th><th class="hide-sm">Modified</th><th></th></tr></thead>
      <tbody>${items.map((f) => {
        const due = schedules[f.path];
        const zip = zips.get(f.path);
        const note = zip
          ? `<div class="file-note">${zip.originalPath ? `From ${esc(zip.originalPath)} · ` : ''}archived ${formatDate(zip.archivedAt, false)}${zip.auto ? ' (on schedule)' : ''}</div>`
          : due
            ? `<div class="file-note ${due.error ? 'error' : ''}" title="${esc(due.error || '')}">🗓️ Archives ${formatDate(due.at, false)}${due.error ? ' · last try failed, will try again' : ''}</div>`
            : '';
        return `
        <tr data-path="${esc(f.path)}" data-type="${f.type}">
          <td><span class="name" data-act="open"><span>${fileIcon(f)}</span><span>${esc(f.name)}</span></span>${note}</td>
          <td class="num hide-sm">${formatSize(f.size)}</td>
          <td class="num hide-sm">${formatDate(f.modified)}</td>
          <td class="row-actions">
            ${zip ? '<button class="btn small" data-act="restore">Restore</button>' : ''}
            ${f.type === 'file' ? '<button class="btn ghost small" data-act="download">Download</button>' : ''}
            ${state.group?.joined && /^Team Drafts\/[^/]+\/[^/]+\/./.test(f.path) && !f.path.startsWith(`${state.group.draftsDir}/`) ? '<button class="btn primary small" data-act="take-draft" title="Copy it into the job on this computer as your own change. Their draft stays as it is.">Make it mine</button>' : ''}
            ${state.group?.joined && !inArchive(f.path) ? (groupItemFor('library', f.path) ? '<button class="btn small shared-btn" data-act="group">👥 Shared</button>' : '<button class="btn ghost small" data-act="share">Share…</button>') : ''}
            ${inArchive(f.path) ? '' : '<button class="btn ghost small" data-act="archive">Archive…</button>'}
            <button class="btn ghost small" data-act="rename">Rename</button>
            <button class="btn ghost small danger" data-act="delete">Delete</button>
          </td>
        </tr>`;
      }).join('')}${awayRows}
      </tbody>
    </table>` : `<div class="empty">${folder === ARCHIVE ? 'Nothing archived yet. Use Archive… on any file or folder.' : 'This folder is empty.'}</div>`;
}

// Team files: one folder in Files that the whole work group uploads to and downloads from.
async function renderTeamBanner(folder) {
  const el = $('#team-banner');
  if (!inTeam(folder)) {
    el.hidden = true;
    return;
  }
  if (folder === TEAM) await api('/api/files/folder', { method: 'POST', json: { path: TEAM } }).catch(() => {});
  const g = state.group || {};
  el.hidden = false;
  if (!g.joined) {
    el.innerHTML = `<div><strong>🤝 Team files</strong><p class="muted">A folder your whole team can upload to and download from. To share it, first start or join a work group (for people working from home, a shared OneDrive or Google Drive folder works best).</p></div>
      <a class="btn primary" href="#/group">Set up a work group</a>`;
    return;
  }
  if (!g.teamFolder) {
    el.innerHTML = `<div><strong>🤝 Team files</strong><p class="muted">Share this folder with ${esc(g.group.name)} so everyone can upload and download here.</p></div>
      <button class="btn primary" id="team-share">Share with ${esc(g.group.name)}</button>`;
    $('#team-share').onclick = async (e) => {
      e.target.disabled = true;
      try {
        await api('/api/group/team-folder', { method: 'POST' });
        await pollGroup();
        toast(`Team files are shared with ${g.group.name}.`);
        loadFiles();
      } catch (err) {
        toast(err.message, 'error');
        e.target.disabled = false;
      }
    };
    return;
  }
  const online = (g.members || []).filter((m) => m.online && m.id !== g.me.id).length;
  const team = (g.items || []).find((i) => i.id === g.teamFolder);
  el.innerHTML = `<div><strong>🤝 Team files · shared with ${esc(g.group.name)}</strong><p class="muted">${team?.pick && team.pick !== 'all' ? `Everything in the team folder is listed here. Jobs marked ☁️ aren't on this computer yet: click <strong>Add to my computer</strong> on the ones you want. What you add or upload here copies to everyone.` : 'Anything you upload here copies to everyone in the group, and what they upload shows up here.'} ${g.connected ? `<span class="sync-ok">● Connected</span>` : '<span class="sync-bad">● Not connected</span>, your changes will copy over when it\'s back'}${online ? ` · ${online} other${online === 1 ? '' : 's'} online` : ''}${g.pending ? ` · ${g.pending} waiting to copy` : ''}.<br>${g.backup?.on ? '🛟 This computer keeps a backup of every version, so nothing deleted here is gone for good.' : "🛟 The group's main computer keeps a backup of every version and every deleted file."}</p></div>
    <div>${g.manual ? `<button class="btn${g.toPull ? ' primary' : ''}" id="team-pull">⬇ Pull${g.toPull ? ` (${g.toPull})` : ''}</button> <button class="btn${g.toPush ? ' primary' : ''}" id="team-push">⬆ Push${g.toPush ? ` (${g.toPush})` : ''}…</button> ` : ''}${team?.pick ? `<button class="btn${team.pick === 'all' ? '' : ' primary'}" id="team-choose">Pick jobs…</button> ` : ''}${state.phone ? '' : '<button class="btn" id="team-backup">🛟 Backup &amp; deleted files</button>'}</div>`;
  if ($('#team-backup')) $('#team-backup').onclick = () => backupDialog();
  if ($('#team-pull')) $('#team-pull').onclick = () => pullChanges().then(() => renderTeamBanner(folder));
  if ($('#team-push')) $('#team-push').onclick = () => pushDialog();
  if ($('#team-choose')) $('#team-choose').onclick = () => chooseImportDialog(team.id);
}

// Everything the team backup has kept: deleted files first, then older versions, each restorable.
async function backupDialog() {
  let b;
  try {
    b = await api('/api/group/backup?files=1');
  } catch (err) {
    toast(err.message, 'error');
    return;
  }
  if (!b.on) {
    openDialog(`
      <form method="dialog" class="backup-dialog">
        <h2>🛟 Backup</h2>
        <p>The backup isn't kept on this computer. It's normally kept on the group's main computer (the one that started the group), so open <strong>Backup &amp; deleted files</strong> there to bring something back.</p>
        <p class="muted">You can turn it on here too, under <strong>Work group › Backup</strong>.</p>
        <div class="dialog-actions"><button class="btn primary" value="ok">OK</button></div>
      </form>`);
    return;
  }
  const show = { deleted: false, q: '' };
  const where = (f) => `${f.scope === 'library' ? 'Files/' : `${appName({ extId: f.scope.slice(4) })}/`}${f.base ? `${f.base}/` : ''}${f.key}`;
  const d = openDialog(`
    <form method="dialog" class="backup-dialog">
      <h2>🛟 Backup &amp; deleted files</h2>
      <p class="muted small">${b.versions} version${b.versions === 1 ? '' : 's'} · ${formatSize(b.bytes)} · kept in <code>${esc(b.dir)}</code>. The hub never removes anything from the backup.</p>
      ${b.error ? `<p class="err">${esc(b.error)}</p>` : ''}
      <div class="backup-tools">
        <input type="search" id="bk-q" placeholder="Search files…">
        <label class="toggle"><input type="checkbox" id="bk-deleted"> Only deleted files</label>
      </div>
      <div id="bk-list" class="backup-list"></div>
      <div class="dialog-actions"><button class="btn" value="close">Close</button></div>
    </form>`);
  const render = () => {
    const q = show.q.toLowerCase();
    const files = b.files.filter((f) => (!show.deleted || f.deleted) && (!q || where(f).toLowerCase().includes(q)));
    files.sort((a, z) => (a.deleted === z.deleted ? z.at.localeCompare(a.at) : a.deleted ? -1 : 1));
    $('#bk-list', d).innerHTML = files.length ? files.slice(0, 300).map((f) => `
      <details class="bk-file">
        <summary><span>${fileIcon({ type: 'file', name: f.name })}</span> <strong>${esc(f.name)}</strong>
          ${f.deleted ? `<span class="tag danger">Deleted${f.deletedBy ? ` by ${esc(f.deletedBy)}` : ''} ${ago(f.at)}</span>` : ''}
          <span class="muted small">${f.versions.length} version${f.versions.length === 1 ? '' : 's'} · ${esc(where(f))}</span></summary>
        ${f.versions.map((v, i) => `
          <div class="bk-version" data-id="${esc(v.id)}">
            <span class="grow">${i === 0 ? '<strong>Latest</strong> · ' : ''}${formatDate(v.at)} · ${esc(v.byName || 'someone')} · ${formatSize(v.size)}</span>
            <a class="btn ghost small" href="/api/group/backup/download?id=${encodeURIComponent(v.id)}">Download</a>
            <button class="btn small" type="button" data-act="bk-restore">Restore</button>
          </div>`).join('')}
      </details>`).join('') : `<div class="empty">${b.files.length ? 'Nothing matches.' : 'Nothing backed up yet. Every file shared with the group is copied here as soon as it changes.'}</div>`;
  };
  render();
  $('#bk-q', d).oninput = (e) => { show.q = e.target.value; render(); };
  $('#bk-deleted', d).onchange = (e) => { show.deleted = e.target.checked; render(); };
  $('#bk-list', d).onclick = async (e) => {
    if (e.target.dataset.act !== 'bk-restore') return;
    const id = e.target.closest('[data-id]').dataset.id;
    e.target.disabled = true;
    e.target.textContent = 'Restoring…';
    try {
      const r = await api('/api/group/backup/restore', { method: 'POST', json: { id } });
      toast(r.already ? 'That version is already there.' : `Restored to ${r.scope === 'library' ? 'Files/' : ''}${r.path}. It copies to the others too.`);
      e.target.textContent = 'Restored';
      if (!$('#view-files').hidden) loadFiles();
    } catch (err) {
      toast(err.message, 'error');
      e.target.disabled = false;
      e.target.textContent = 'Restore';
    }
  };
}

// Work group › Backup: on or off, and where it's kept (this computer, or a cloud folder).
async function backupSettingsDialog() {
  const b = await api('/api/group/backup');
  const cloud = (b.cloud || []).filter((x) => x.app !== 'Google Drive' || x.kind === 'My Drive').map((x) => `${x.path}${x.path.includes('\\') ? '\\' : '/'}Extension Hub backup`);
  openDialog(`
    <form method="dialog" class="backup-dialog">
      <h2>🛟 Backup</h2>
      <p>When the backup is on, this computer keeps a copy of every version of every shared file, including files someone deletes. Nothing in it is ever removed by the hub, so anything can be restored. Keep it on at least on your main computer.</p>
      <label class="toggle"><input type="checkbox" name="on" ${b.on ? 'checked' : ''}> Keep a backup on this computer</label>
      <label class="field"><span>Backup folder</span><input name="dir" value="${esc(b.custom ? b.dir : '')}" placeholder="${esc(b.defaultDir)}"></label>
      <p class="muted small">Leave it empty to keep it in the hub's own folder on this computer. To also keep it online, put a folder inside OneDrive, Google Drive or your own Dropbox here${cloud.length ? `, for example <code>${esc(cloud[0])}</code>` : ''}. Use a different folder from the work group's shared folder.</p>
      <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="save">Save</button></div>
    </form>`, async (d) => {
    if (d.returnValue !== 'save') return;
    const f = new FormData($('form', d));
    try {
      const r = await api('/api/group/backup', { method: 'PUT', json: { on: f.get('on') === 'on', dir: String(f.get('dir') || '') } });
      toast(r.on ? `Backup is on. It's kept in ${r.dir}` : 'Backup is off on this computer.');
      await pollGroup();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

// Archive now, or pick when the hub should do it by itself.
function archiveDialog(path, type) {
  const name = path.split('/').pop();
  const current = state.schedules?.[path];
  const later = (months) => { const d = new Date(); d.setMonth(d.getMonth() + months); return d; };
  const dateValue = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const choices = [['now', 'Now'], ['1', 'In 1 month'], ['3', 'In 3 months'], ['6', 'In 6 months'], ['12', 'In 1 year'], ['date', 'On a date']];
  return new Promise((resolve) => {
    const d = openDialog(`
      <form method="dialog" class="archive-form">
        <h2>Archive "${esc(name)}"</h2>
        <p class="muted">The ${type === 'folder' ? 'folder and everything in it is' : 'file is'} zipped into the Archive folder. You can restore it from there any time.</p>
        ${current ? `<p class="file-note">🗓️ Set to archive on ${formatDate(current.at, false)}.</p>` : ''}
        <div class="choices">${choices.map(([v, label], i) => `
          <label><input type="radio" name="when" value="${v}" ${(!current && i === 0) || (current && v === 'date') ? 'checked' : ''}> ${label}</label>`).join('')}
          <input type="date" name="date" value="${dateValue(current ? new Date(current.at) : later(3))}" min="${dateValue(new Date())}">
        </div>
        <div class="dialog-actions">
          ${current ? '<button class="btn danger" value="unschedule" style="margin-right:auto">Don\'t auto-archive</button>' : ''}
          <button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">Archive</button>
        </div>
      </form>`, (dlg) => {
      if (dlg.returnValue === 'unschedule') return resolve({ unschedule: true });
      if (dlg.returnValue !== 'ok') return resolve(null);
      const { when, date } = Object.fromEntries(new FormData($('form', dlg)));
      if (when === 'now') return resolve({ now: true });
      // A picked date archives at the start of that day, local time.
      const at = when === 'date' ? new Date(`${date}T00:00:00`) : later(Number(when));
      resolve({ at });
    });
    const sync = () => {
      const when = $('input[name=when]:checked', d).value;
      $('input[name=date]', d).disabled = when !== 'date';
      $('button[value=ok]', d).textContent = when === 'now' ? 'Archive now' : 'Set date';
    };
    d.querySelectorAll('input[name=when]').forEach((r) => (r.onchange = sync));
    $('input[name=date]', d).onfocus = () => { $('input[value=date]', d).checked = true; sync(); };
    sync();
  });
}

$('#file-list').onclick = async (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act;
  const row = e.target.closest('tr');
  if (!act || !row) return;
  const { path, type } = row.dataset;
  const name = path.split('/').pop();
  if (act === 'open') {
    if (type === 'folder') location.hash = `#/files/${path.split('/').map(encodeURIComponent).join('/')}`;
    else window.open(`/api/files/raw?path=${encodeURIComponent(path)}`, '_blank');
  }
  if (act === 'download') location.href = `/api/files/raw?download=1&path=${encodeURIComponent(path)}`;
  if (act === 'rename') {
    const next = await promptDialog('Rename', name);
    if (!next || next === name) return;
    const to = path.split('/').slice(0, -1).concat(next).join('/');
    try { await api('/api/files/rename', { method: 'POST', json: { from: path, to } }); } catch (err) { toast(err.message, 'error'); }
    loadFiles();
  }
  if (act === 'delete') {
    const shared = state.group?.joined && groupItemFor('library', path);
    const text = shared
      ? `Delete "${name}"${type === 'folder' ? ' and everything in it' : ''}? It's shared, so it's deleted on everyone's computer.${state.group.backup?.on ? ' The backup keeps a copy you can restore from Backup.' : " The group's main computer keeps a copy if its backup is on."}`
      : `Delete "${name}"${type === 'folder' ? ' and everything in it' : ''}? This can't be undone.`;
    if (!(await confirmDialog(text))) return;
    await api(`/api/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
    loadFiles();
  }
  if (act === 'archive') {
    const pick = await archiveDialog(path, type);
    if (!pick) return;
    try {
      if (pick.unschedule) {
        await api(`/api/archive/schedule?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
        toast(`"${name}" won't be archived automatically.`);
      } else if (pick.now) {
        e.target.disabled = true;
        e.target.textContent = 'Archiving…';
        const zip = await api('/api/archive/now', { method: 'POST', json: { path } });
        toast(`Archived to ${zip.path}`);
      } else {
        await api('/api/archive/schedule', { method: 'PUT', json: { path, at: pick.at.toISOString() } });
        toast(`"${name}" will be archived on ${formatDate(pick.at.toISOString(), false)}.`);
      }
    } catch (err) { toast(err.message, 'error'); }
    loadFiles();
  }
  if (act === 'share') {
    if (await shareDialog({ scope: 'library', path, name, type })) loadFiles();
  }
  if (act === 'group') location.hash = '#/group';
  if (act === 'take-draft') {
    try {
      const c = await api('/api/group/take-draft', { method: 'POST', json: { path, check: true } });
      let override = false;
      if (c.clashes.length) {
        const pick = await choiceDialog(`You've also changed ${c.clashes.length === 1 ? `<strong>${esc(c.clashes[0].split('/').pop())}</strong>` : `${c.clashes.length} of these files`} and haven't pushed it.`, [
          ['keep', `Keep mine, put ${esc(c.owner)}'s beside it`],
          ['override', `Override: replace mine with ${esc(c.owner)}'s`],
        ], `With override, your version is kept in Files › ${esc('Replaced by override')} on this computer, so you can get it back.`);
        if (!pick) return;
        override = pick === 'override';
      }
      const r = await api('/api/group/take-draft', { method: 'POST', json: { path, override } });
      if (r.replaced?.length) {
        toast(`Replaced with ${c.owner}'s version. Yours is in Files › Replaced by override.`);
        await pollGroup();
        return;
      }
      const beside = r.copied.filter((k) => /'s draft/.test(k));
      toast(beside.length
        ? `Copied. You'd also changed ${beside.length === 1 ? 'that file' : 'some of those files'}, so theirs is beside yours as "${beside[0].split('/').pop()}".`
        : `Copied into the job as your own change. Open it, change what you like, then Push.`);
      await pollGroup();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (act === 'team-add') {
    try {
      const own = e.target.closest('tr')?.dataset.item;
      if (own) await api(`/api/group/items/${encodeURIComponent(own)}/pick`, { method: 'PUT', json: { all: true } });
      else await api(`/api/group/items/${encodeURIComponent(state.teamAway.itemId)}/add`, { method: 'POST', json: { key: path } });
      toast(`Adding ${name} to this computer.`);
      await pollGroup();
      loadFiles();
    } catch (err) {
      toast(err.message, 'error');
    }
  }
  if (act === 'restore') {
    e.target.disabled = true;
    e.target.textContent = 'Restoring…';
    try {
      const { restored } = await api('/api/archive/restore', { method: 'POST', json: { path } });
      toast(`Restored to ${restored}`);
    } catch (err) { toast(err.message, 'error'); }
    loadFiles();
  }
};

// Auto-archive: anything in this folder not changed in N days is archived by itself.
$('#auto-archive').onclick = () => {
  const folder = state.folder;
  const rule = state.rules?.[folder];
  openDialog(`
    <form method="dialog">
      <h2>🗓️ Auto-archive</h2>
      <p>Zip anything in <strong>${esc(folder || 'All files')}</strong> that nobody has changed for a while into the Archive folder, by itself. Each file or folder inside is checked on its own, and the hub checks every half hour. <strong>Restore</strong> in Archive puts it back.</p>
      ${inTeam(folder) ? '<p class="muted small">This is a shared folder: archived items leave everyone\'s Team files and are kept in this computer\'s Archive (and in the backup), which keeps the shared cloud folder small. Set it up on one computer only, normally the main one.</p>' : ''}
      <label class="field"><span>Archive after this many days without changes</span><input name="days" type="number" min="1" max="3650" value="${rule?.days || 90}" required></label>
      <div class="dialog-actions">
        ${rule ? '<button class="btn danger" value="off" formnovalidate>Turn off</button><span class="grow"></span>' : ''}
        <button class="btn" value="cancel" formnovalidate>Cancel</button><button class="btn primary" value="save">Save</button>
      </div>
    </form>`, async (d) => {
    try {
      if (d.returnValue === 'off') {
        await api(`/api/archive/rules?folder=${encodeURIComponent(folder)}`, { method: 'DELETE' });
        toast('Auto-archive is off for this folder.');
      } else if (d.returnValue === 'save') {
        const days = Number($('input[name=days]', d).value);
        await api('/api/archive/rules', { method: 'PUT', json: { folder, days } });
        toast(`Anything here unchanged for ${days} day${days === 1 ? '' : 's'} will be archived.`);
      } else return;
    } catch (err) {
      toast(err.message, 'error');
    }
    loadFiles();
  });
};

$('#open-explorer').onclick = () => api('/api/files/reveal', { method: 'POST', json: { path: state.folder } });

$('#new-folder').onclick = async () => {
  const name = await promptDialog('New folder', '');
  if (!name) return;
  await api('/api/files/folder', { method: 'POST', json: { path: [state.folder, name].filter(Boolean).join('/') } });
  loadFiles();
};

// Uploads go through XMLHttpRequest because fetch can't report upload progress.
function uploadFiles(files, folder = state.folder, base = '/api/files') {
  return Promise.all([...files].map((file) => new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'upload';
    el.innerHTML = `<div>${esc(file.name)} <span class="muted">${formatSize(file.size)}</span> <span class="pct"></span></div><div class="bar"><div></div></div>`;
    $('#uploads').append(el);
    const body = new FormData();
    body.append('files', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/upload?folder=${encodeURIComponent(folder)}`);
    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      const pct = Math.round((e.loaded / e.total) * 100);
      $('.bar div', el).style.width = `${pct}%`;
      $('.pct', el).textContent = `${pct}%`;
    };
    xhr.onload = () => {
      if (xhr.status >= 300) {
        el.classList.add('error');
        $('.pct', el).textContent = 'failed';
      } else {
        el.remove();
      }
      resolve();
    };
    xhr.onerror = () => { el.classList.add('error'); $('.pct', el).textContent = 'failed'; resolve(); };
    xhr.send(body);
  }))).then(() => { if (!$('#view-files').hidden) loadFiles(); });
}

$('#file-input').onchange = (e) => { uploadFiles(e.target.files); e.target.value = ''; };
const dz = $('#dropzone');
dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('drag'); };
dz.ondragleave = (e) => { if (!dz.contains(e.relatedTarget)) dz.classList.remove('drag'); };
dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('drag'); uploadFiles(e.dataTransfer.files); };

// ---- manage -----------------------------------------------------------------

async function loadManage() {
  const info = await api('/api/info');
  $('#ext-dir').textContent = info.extensionsDir;
  await loadExtensions();
  $('#manage-list').innerHTML = state.extensions.map((e) => {
    const u = e.update;
    const recent = e.lastUpdate && Date.now() - new Date(e.lastUpdate.at) < 14 * 864e5 ? e.lastUpdate : null;
    return `
    <div class="manage-item" data-id="${esc(e.id)}">
      <div class="row">
        <span class="icon">${esc(e.icon)}</span>
        <div class="grow">
          <strong>${esc(e.name)}</strong> ${e.version ? `<span class="tag">v${esc(e.version)}</span>` : ''}
          ${u?.available ? `<span class="tag update">v${esc(u.latest)} available</span>` : ''}
          <div class="muted">${esc(e.description)}</div>
          <div class="muted" style="font-size:12px">${e.mode === 'url' ? `Embeds ${esc(e.src)}` : 'Built-in page'}${e.hasServer ? ' · has server routes' : ''}${e.updateSource ? ` · ${u?.error ? 'update check failed' : u ? `checked ${formatDate(u.checkedAt)}` : 'updates on'}` : e.bundled ? ' · updates with the hub' : ' · no update source'}</div>
        </div>
        ${e.canRun ? `
          <span class="status ${e.process.status}">${e.process.status}</span>
          ${e.process.status === 'running'
            ? '<button class="btn small" data-act="stop">Stop</button>'
            : '<button class="btn small" data-act="start">Start</button>'}` : ''}
        ${u?.available ? `<button class="btn primary small" data-act="update">Update to v${esc(u.latest)}</button>` : ''}
        <details class="menu">
          <summary class="btn ghost small" aria-label="More">•••</summary>
          <div class="menu-list">
            ${e.updateSource ? '<button class="btn ghost small" data-act="check">Check for update</button>' : ''}
            <button class="btn ghost small" data-act="zip">Update from .zip…</button>
            ${e.rollbackTo ? `<button class="btn ghost small" data-act="rollback">Go back to v${esc(e.rollbackTo)}</button>` : ''}
            <button class="btn ghost small" data-act="folders">File locations…</button>
            <button class="btn ghost small" data-act="logs">Logs</button>
            <button class="btn ghost small danger" data-act="uninstall">Remove</button>
          </div>
        </details>
      </div>
      ${u?.available && u.notes ? `<div class="notes-box"><strong>What's new in v${esc(u.latest)}</strong><div>${esc(u.notes)}</div></div>` : ''}
      ${recent ? `<div class="notes-box done"><strong>${recent.from ? `Updated v${esc(recent.from)} → v${esc(recent.to)}` : `Installed v${esc(recent.to)}`} · ${formatDate(recent.at)}</strong>${recent.notes ? `<div>${esc(recent.notes)}</div>` : ''}</div>` : ''}
      ${u?.error ? `<div class="err">Couldn't check for updates: ${esc(u.error)}</div>` : ''}
      ${e.error ? `<div class="err">⚠️ ${esc(e.error)}</div>` : ''}
      <div class="log-slot"></div>
    </div>`;
  }).join('') || '<div class="empty">No extensions found.</div>';
}

// After an install, update or rollback the extension's tab must reload with the new code.
function dropFrame(id) {
  state.frames.get(id)?.remove();
  state.frames.delete(id);
}

async function afterInstall(rec, verb = 'Updated') {
  dropFrame(rec.id);
  await loadManage();
  toast(`${verb} ${rec.name}${rec.to ? ` (v${rec.to})` : ''}`);
  if (!$('#view-store').hidden) loadStore();
}

function busy(btn, text) {
  if (!btn) return;
  btn.disabled = true;
  btn.textContent = text;
}

$('#manage-list').onclick = async (e) => {
  const btn = e.target.closest('[data-act]');
  const act = btn?.dataset.act;
  const item = e.target.closest('.manage-item');
  if (!act || !item) return;
  const id = item.dataset.id;
  const ext = extById(id);
  btn.closest('details')?.removeAttribute('open');
  try {
    if (act === 'start' || act === 'stop') {
      await api(`/api/extensions/${id}/${act}`, { method: 'POST' });
      await new Promise((r) => setTimeout(r, 600));
      dropFrame(id);
      await loadManage();
    }
    if (act === 'logs') {
      const logs = await api(`/api/extensions/${id}/logs`);
      $('.log-slot', item).innerHTML = `<div class="logs">${esc(logs.join('\n') || 'No output yet.')}</div>`;
    }
    if (act === 'check') {
      const r = await api(`/api/extensions/${id}/check`, { method: 'POST' });
      toast(r.error ? `Couldn't check: ${r.error}` : r.available ? `v${r.latest} is available` : `${ext.name} is up to date`, r.error ? 'error' : '');
      await loadManage();
    }
    if (act === 'update') {
      busy(btn, 'Updating…');
      await afterInstall(await api(`/api/extensions/${id}/update`, { method: 'POST' }));
    }
    if (act === 'rollback') {
      if (!(await confirmDialog(`Go back to v${ext.rollbackTo} of ${ext.name}? Your saved data and files are not affected.`, 'Go back'))) return;
      await afterInstall(await api(`/api/extensions/${id}/rollback`, { method: 'POST' }), 'Moved');
    }
    if (act === 'uninstall') {
      const choice = await removeDialog(ext);
      if (!choice) return;
      // Close its tab first so nothing is still loading its files while they're removed.
      dropFrame(id);
      busy(btn, 'Removing…');
      await api(`/api/extensions/${id}/uninstall`, { method: 'POST', json: choice });
      await loadManage();
      toast(choice.deleteData || choice.deleteFolders.length ? `Removed ${ext.name} and deleted what you picked` : `Removed ${ext.name}`);
    }
    if (act === 'folders') {
      await fileLocationsDialog(ext);
    }
    if (act === 'zip') {
      const file = await chooseFile('.zip');
      if (!file) return;
      await afterInstall(await uploadZip(file, id));
    }
  } catch (err) {
    toast(err.message, 'error');
    loadManage();
  }
};

function chooseFile(accept) {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', accept });
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}

async function uploadZip(file, expectId = '') {
  const body = new FormData();
  body.append('file', file);
  return api(`/api/extensions/install-zip${expectId ? `?id=${encodeURIComponent(expectId)}` : ''}`, { method: 'POST', body });
}

// ---- get extensions (catalog) ----------------------------------------------

async function loadStore() {
  const { entries, errors } = await api('/api/catalog');
  $('#store-errors').innerHTML = errors.map((e) => `<div class="err" style="margin-bottom:10px">Couldn't load a catalog: ${esc(e)}</div>`).join('');
  $('#store-list').innerHTML = entries.map((e) => {
    let action;
    if (e.status === 'coming-soon' && !e.installed) action = '<button class="btn small" disabled>Coming soon</button>';
    else if (e.newer) action = `<button class="btn primary small" data-act="install">Update to v${esc(e.version)}</button>`;
    else if (e.installed) action = `<a class="btn small" href="#/ext/${encodeURIComponent(e.id)}">Open</a>`;
    else action = '<button class="btn primary small" data-act="install">Install</button>';
    return `
      <div class="store-card ${e.status === 'coming-soon' && !e.installed ? 'soon' : ''}" data-id="${esc(e.id)}">
        <div class="head">
          <span class="icon">${esc(e.icon)}</span>
          <div><strong>${esc(e.name)}</strong><div>${e.category ? `<span class="tag">${esc(e.category)}</span> ` : ''}${e.installed ? `<span class="tag">Installed${e.installedVersion ? ` v${esc(e.installedVersion)}` : ''}</span>` : e.version ? `<span class="tag">v${esc(e.version)}</span>` : ''}</div></div>
        </div>
        <div class="desc">${esc(e.description)}</div>
        <div class="foot">${e.homepage ? `<a href="${esc(e.homepage)}" target="_blank" rel="noopener" style="font-size:13px">More info</a>` : '<span></span>'}${action}</div>
      </div>`;
  }).join('') || '<div class="empty">The catalog is empty. Add entries to catalog.json in the hub folder.</div>';
}

$('#store-list').onclick = async (e) => {
  const btn = e.target.closest('[data-act=install]');
  if (!btn) return;
  const id = btn.closest('.store-card').dataset.id;
  busy(btn, 'Installing…');
  try {
    const rec = await api(`/api/catalog/${encodeURIComponent(id)}/install`, { method: 'POST' });
    dropFrame(rec.id);
    await loadExtensions();
    toast(rec.from ? `Updated ${rec.name} to v${rec.to}` : `Installed ${rec.name}`);
  } catch (err) {
    toast(err.message, 'error');
  }
  loadStore();
};

$('#install-other').onclick = () => $('#install').click();

$('#install').onclick = () => {
  openDialog(`
    <form method="dialog" id="install-form">
      <h2>Add or update an extension</h2>
      <div class="form-grid">
        <label>From a link
          <input name="link" placeholder="owner/repo, or a link to a .zip or latest.json">
        </label>
        <div class="muted" style="font-size:13px">Or <a href="#" id="install-pick">choose a .zip file</a> from this computer.</div>
        <div class="muted" style="font-size:12px">Extensions run code on this computer. Only install ones you trust.</div>
      </div>
      <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">Install</button></div>
    </form>`, async (d) => {
    if (d.returnValue !== 'ok') return;
    const link = new FormData($('#install-form')).get('link').trim();
    if (!link) return;
    toast('Installing…');
    try {
      const rec = await api('/api/extensions/install', { method: 'POST', json: { link } });
      await afterInstall(rec, rec.from ? 'Updated' : 'Installed');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  $('#install-pick').onclick = async (ev) => {
    ev.preventDefault();
    $('#dialog').close();
    const file = await chooseFile('.zip');
    if (!file) return;
    try {
      const rec = await uploadZip(file);
      await afterInstall(rec, rec.from ? 'Updated' : 'Installed');
    } catch (err) {
      toast(err.message, 'error');
    }
  };
};

$('#check-updates').onclick = async () => {
  const btn = $('#check-updates');
  busy(btn, 'Checking…');
  try {
    const [all, app] = await Promise.all([Object.values(await api('/api/extensions/updates?refresh=1')), checkAppUpdate(true)]);
    const n = all.filter((u) => u.available).length;
    // Extensions that ship with the hub (Website, Bid Reader…) update when the hub does.
    if (app?.needsToken) githubKeyDialog();
    else if (app?.available) toast(`Extension Hub v${String(app.latest).replace(/^v/, '')} is out, with the newest extensions. Use Update now in the sidebar.`);
    else toast(n ? `${n} extension update${n === 1 ? '' : 's'} available` : 'Everything is up to date');
    await loadManage();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Check for updates';
  }
};

$('#rescan').onclick = async () => {
  await api('/api/extensions/rescan', { method: 'POST' });
  for (const f of state.frames.values()) f.remove();
  state.frames.clear();
  await loadManage();
  toast(`Found ${state.extensions.length} extension${state.extensions.length === 1 ? '' : 's'}`);
};

// ---- dialogs ----------------------------------------------------------------

function openDialog(html, onClose) {
  const d = $('#dialog');
  d.innerHTML = html;
  d.onclose = () => onClose?.(d);
  d.returnValue = '';
  d.showModal();
  return d;
}

// Where an extension saves its documents. Each folder it uses (such as "Bids") can point at any
// folder in Files; the hub sends the extension's saves there.
async function fileLocationsDialog(ext) {
  const rows = await api(`/api/extensions/${encodeURIComponent(ext.id)}/folders`);
  openDialog(`
    <form method="dialog" class="locations-form">
      <h2>${esc(ext.name)} file locations</h2>
      <p class="muted">Choose where ${esc(ext.name)} saves its files. You can pick any folder in Files or make a new one.</p>
      ${rows.length ? '' : `<p>${esc(ext.name)} doesn't keep its own folders in Files, so there's nothing to move. If it should, ask for its manifest to list them under <code>"folders"</code>.</p>`}
      ${rows.map((r) => `
        <div class="location-row">
          <div class="grow"><strong>${esc(r.alias)}</strong><div class="muted">Saves to <code>Files/${esc(r.target)}</code></div></div>
          <button class="btn small" value="change:${esc(r.alias)}">Change…</button>
        </div>`).join('')}
      <div class="dialog-actions"><button class="btn primary" value="close">Done</button></div>
    </form>`, async (d) => {
    const [act, alias] = d.returnValue.split(/:(.*)/s);
    if (act !== 'change') return;
    const row = rows.find((r) => r.alias === alias);
    const target = await folderPickerDialog(`Where should ${ext.name} keep "${alias}"?`, row.target);
    if (target == null) return fileLocationsDialog(ext);
    try {
      const r = await api(`/api/extensions/${encodeURIComponent(ext.id)}/folders`, { method: 'PUT', json: { alias, target, move: true } });
      const also = r.shared?.length ? ` ${r.shared.join(' and ')} use${r.shared.length === 1 ? 's' : ''} it too.` : '';
      toast(`${ext.name} now saves "${alias}" to Files/${r.target}${r.moved ? `. Moved ${r.moved} item${r.moved === 1 ? '' : 's'} there.` : '.'}${also}`);
    } catch (err) {
      toast(err.message, 'error');
    }
    fileLocationsDialog(ext);
  });
}

// Pick a folder in Files, with a "New folder" button. Resolves to its path ('' never), or null.
function folderPickerDialog(title, start = '') {
  let current = '';
  const parts = String(start).split('/').filter(Boolean);
  // Start in the parent of the current location, so the current folder shows in the list.
  current = parts.slice(0, -1).join('/');
  return new Promise((resolve) => {
    const d = openDialog(`
      <form method="dialog" class="folder-picker">
        <h2>${esc(title)}</h2>
        <nav class="crumbs" id="fp-crumbs"></nav>
        <div class="picker-list" id="fp-list"></div>
        <div class="dialog-actions">
          <button class="btn" type="button" id="fp-new">New folder</button>
          <span class="grow"></span>
          <button class="btn" value="cancel">Cancel</button>
          <button class="btn primary" value="pick" id="fp-pick">Use this folder</button>
        </div>
      </form>`, (dlg) => resolve(dlg.returnValue === 'pick' && current ? current : null));
    const draw = async () => {
      const crumbs = ['', ...current.split('/').filter(Boolean)];
      $('#fp-crumbs', d).innerHTML = crumbs.map((c, i) => {
        const p = crumbs.slice(1, i + 1).join('/');
        return `<a href="#" data-path="${esc(p)}">${i ? esc(c) : 'Files'}</a>`;
      }).join(' › ');
      const items = await api(`/api/files?folder=${encodeURIComponent(current)}`);
      const folders = items.filter((f) => f.type === 'folder');
      $('#fp-list', d).innerHTML = folders.length
        ? folders.map((f) => `<div class="file-mini" data-path="${esc(f.path)}">📁 ${esc(f.name)}</div>`).join('')
        : '<div class="empty" style="padding:12px">No folders here. Use New folder to make one.</div>';
      $('#fp-pick', d).disabled = !current;
      $('#fp-pick', d).textContent = current ? `Use "${current.split('/').pop()}"` : 'Open a folder to pick it';
    };
    // On the form, not the shared <dialog>, so the listener goes away with this picker.
    $('form', d).addEventListener('click', async (e) => {
      const go = e.target.closest('[data-path]');
      if (go) {
        e.preventDefault();
        current = go.dataset.path;
        draw();
      }
      if (e.target.id === 'fp-new') {
        const input = document.createElement('input');
        input.placeholder = 'New folder name';
        input.className = 'fp-new-name';
        const row = document.createElement('div');
        row.className = 'row';
        const ok = document.createElement('button');
        ok.type = 'button';
        ok.className = 'btn primary small';
        ok.textContent = 'Create';
        row.append(input, ok);
        $('#fp-list', d).prepend(row);
        input.focus();
        const create = async () => {
          const n = input.value.trim().replace(/[\\/]/g, '');
          if (!n) return;
          const p = current ? `${current}/${n}` : n;
          try {
            await api('/api/files/folder', { method: 'POST', json: { path: p } });
            current = p;
            draw();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
        ok.onclick = create;
        input.onkeydown = (ev) => {
          if (ev.key === 'Enter') {
            ev.preventDefault();
            create();
          }
        };
      }
    });
    draw();
  });
}

// Remove an extension, keeping its saved data and documents (the default) or deleting them.
async function removeDialog(ext) {
  const fp = await api(`/api/extensions/${encodeURIComponent(ext.id)}/footprint`);
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const dataBits = [fp.data.files ? `settings and saved data (${formatSize(fp.data.bytes)})` : '', fp.reminders ? count(fp.reminders, 'reminder') : ''].filter(Boolean);
  return new Promise((resolve) => {
    openDialog(`
      <form method="dialog" class="remove-form">
        <h2>Remove ${esc(ext.name)}?</h2>
        <div class="choices">
          <label><input type="radio" name="mode" value="keep" checked> <span><strong>Keep its data and files</strong><br><span class="muted">Installing it again brings everything back.</span></span></label>
          <label><input type="radio" name="mode" value="delete"> <span><strong>Delete its data</strong><br><span class="muted">${dataBits.length ? `Deletes its ${esc(dataBits.join(' and '))}, plus its old versions.` : 'It has no saved data. Deletes its old versions.'} This can't be undone.</span></span></label>
          ${fp.folders.map((f) => `
            <label class="sub" hidden><input type="checkbox" name="folder" value="${esc(f.name)}"> <span>Also delete the <strong>${esc(f.name)}</strong> folder in Files <span class="muted">(${count(f.files, 'file')}, ${formatSize(f.bytes)})</span></span></label>`).join('')}
        </div>
        <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button><button class="btn danger" value="remove">Remove</button></div>
      </form>`, (d) => {
      if (d.returnValue !== 'remove') return resolve(null);
      const deleteData = $('input[name=mode]:checked', d).value === 'delete';
      const deleteFolders = deleteData ? [...d.querySelectorAll('input[name=folder]:checked')].map((i) => i.value) : [];
      resolve({ deleteData, deleteFolders });
    });
    const d = $('#dialog');
    for (const r of d.querySelectorAll('input[name=mode]')) {
      r.onchange = () => { for (const sub of d.querySelectorAll('.sub')) sub.hidden = $('input[name=mode]:checked', d).value !== 'delete'; };
    }
  });
}

function promptDialog(title, value) {
  return new Promise((resolve) => {
    openDialog(`
      <form method="dialog">
        <h2>${esc(title)}</h2>
        <input name="v" value="${esc(value)}" style="width:100%" autofocus>
        <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">OK</button></div>
      </form>`, (d) => resolve(d.returnValue === 'ok' ? $('input', d).value.trim() : null));
  });
}

function confirmDialog(text, okLabel = 'Delete') {
  return new Promise((resolve) => {
    openDialog(`
      <form method="dialog">
        <p>${esc(text)}</p>
        <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button><button class="btn primary" value="ok">${esc(okLabel)}</button></div>
      </form>`, (d) => resolve(d.returnValue === 'ok'));
  });
}

// Lets an extension ask the hub to show its file picker (see hub-sdk.js).
async function pickFileDialog() {
  const files = await api('/api/files?recursive=1');
  return new Promise((resolve) => {
    let picked = null;
    const d = openDialog(`
      <form method="dialog">
        <h2>Choose a file from your library</h2>
        <input placeholder="Search…" id="pick-search" style="width:100%;margin-bottom:10px">
        <div class="picker-list" id="pick-list"></div>
        <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button></div>
      </form>`, () => resolve(picked));
    const render = (q = '') => {
      const shown = files.filter((f) => f.path.toLowerCase().includes(q.toLowerCase()));
      $('#pick-list', d).innerHTML = shown.map((f, i) => `
        <div class="file-mini" data-i="${files.indexOf(f)}"><span>${fileIcon(f)}</span><span class="grow">${esc(f.path)}</span><span class="meta">${formatSize(f.size)}</span></div>`).join('')
        || '<div class="empty" style="padding:10px">No files.</div>';
    };
    render();
    $('#pick-search', d).oninput = (e) => render(e.target.value);
    $('#pick-list', d).onclick = (e) => {
      const row = e.target.closest('[data-i]');
      if (!row) return;
      picked = files[row.dataset.i];
      d.close('ok');
    };
  });
}

// ---- messages from extension iframes ---------------------------------------

window.addEventListener('message', async (e) => {
  const msg = e.data;
  if (!msg || msg.__hub !== true) return;
  const reply = (payload) => e.source.postMessage({ __hub: true, replyTo: msg.id, ...payload }, e.origin === 'null' ? '*' : e.origin);
  try {
    if (msg.type === 'notify') toast(msg.text, msg.level === 'error' ? 'error' : '');
    if (msg.type === 'navigate') location.hash = msg.to;
    if (msg.type === 'pickFile') reply({ result: await pickFileDialog() });
    if (msg.type === 'remindersChanged' && !$('#view-home').hidden) loadHome();
    // Which extension is asking comes from the frame itself, not from what the message says.
    const fromExt = [...state.frames].find(([, f]) => f.querySelector('iframe')?.contentWindow === e.source)?.[0];
    if (msg.type === 'groupStatus') reply({ result: await groupStatusFor(fromExt) });
    if (msg.type === 'groupShare') reply({ result: await shareFromExtension(fromExt, msg) });
  } catch (err) {
    reply({ error: err.message });
  }
});

// ---- updates for the hub itself ---------------------------------------------

async function checkAppUpdate(refresh = false) {
  let u;
  try {
    u = await api(`/api/app/update${refresh ? '?refresh=1' : ''}`);
  } catch {
    return null;
  }
  const box = $('#app-update');
  box.hidden = !u.available && !u.needsToken;
  if (u.needsToken) {
    // The hub's repository is private: GitHub only shows new versions to someone with a key.
    box.innerHTML = `
      <div><strong>${u.badToken ? 'Updates stopped' : 'Turn on updates'}</strong><br>${u.badToken
        ? 'GitHub didn\'t accept the saved key. Add a new one to keep getting updates.'
        : 'Add a GitHub key once, and new versions of the hub and its extensions install from here.'}</div>
      <button class="btn primary small" id="app-update-key">${u.badToken ? 'Add a new key' : 'Add GitHub key'}</button>`;
    $('#app-update-key').addEventListener('click', githubKeyDialog);
    return u;
  }
  if (!u.available) return u;
  const canInstall = u.desktop && u.asset && navigator.userAgent.includes('Windows');
  box.innerHTML = `
    <div><strong>Update available</strong><br>Extension Hub v${esc(String(u.latest).replace(/^v/, ''))} is out. You have v${esc(u.current)}.</div>
    ${canInstall
      ? '<button class="btn primary small" id="app-update-go">Update now</button>'
      : `<a class="btn primary small" href="${esc(u.pageUrl)}" target="_blank" rel="noopener">Download</a>`}
    ${u.notes ? '<a href="#" id="app-update-notes" style="font-size:12px">What\'s new?</a>' : ''}`;
  $('#app-update-notes')?.addEventListener('click', (e) => {
    e.preventDefault();
    openDialog(`<form method="dialog"><h2>What's new in v${esc(String(u.latest).replace(/^v/, ''))}</h2><div style="white-space:pre-wrap">${esc(u.notes)}</div><div class="dialog-actions"><button class="btn primary">OK</button></div></form>`);
  });
  $('#app-update-go')?.addEventListener('click', async (e) => {
    busy(e.target, 'Downloading…');
    try {
      await api('/api/app/update/install', { method: 'POST' });
      e.target.textContent = 'Opening setup…';
      toast('Setup is starting. The hub closes now and setup reopens it when it is done.');
    } catch (err) {
      toast(err.message, 'error');
      e.target.disabled = false;
      e.target.textContent = 'Update now';
    }
  });
  return u;
}

// One-time setup for a private hub repository: a read-only GitHub key, saved on this computer only.
async function githubKeyDialog() {
  const { saved } = await api('/api/app/github-key');
  openDialog(`
    <form method="dialog" style="max-width:520px">
      <h2>GitHub key for updates</h2>
      <p class="muted" style="margin-top:0">Your hub's code is in a private GitHub repository, so GitHub only shows new versions to someone with a key. Make a read-only key once and paste it here. It stays on this computer.</p>
      <ol style="padding-left:20px;line-height:1.6;margin:0 0 12px">
        <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com → New fine-grained token</a>.</li>
        <li>Name: <b>Extension Hub updates</b>. Expiration: the longest it allows (or "No expiration").</li>
        <li>Resource owner: <b>LARKUL-Custom</b>. Repository access: <b>Only select repositories</b> → <b>Extension-Hub</b>.</li>
        <li>Permissions → Repository permissions → <b>Contents: Read-only</b>. Nothing else.</li>
        <li>Click <b>Generate token</b>, copy it, and paste it below.</li>
      </ol>
      <input name="token" type="password" placeholder="${saved ? 'A key is saved. Paste a new one to replace it.' : 'github_pat_…'}" style="width:100%" autocomplete="off">
      <div class="dialog-actions">
        ${saved ? '<button class="btn" value="remove" style="margin-right:auto">Remove key</button>' : ''}
        <button class="btn" value="cancel">Cancel</button><button class="btn primary" value="save">Save and check</button>
      </div>
    </form>`, async (d) => {
    if (d.returnValue !== 'save' && d.returnValue !== 'remove') return;
    try {
      const token = d.returnValue === 'remove' ? '' : $('input[name=token]', d).value.trim();
      if (d.returnValue === 'save' && !token) return;
      const r = await api('/api/app/github-key', { method: 'PUT', json: { token } });
      const u = r.update || {};
      toast(!r.saved ? 'Key removed.' : u.error ? u.error : u.available ? `Extension Hub v${String(u.latest).replace(/^v/, '')} is ready to install.` : 'Updates are on. You have the latest version.', u.error ? 'error' : '');
    } catch (err) {
      toast(err.message, 'error');
    }
    checkAppUpdate();
  });
}

// ---- work group: jobs shared between the company's computers ---------------------

const ago = (iso) => {
  if (!iso) return '';
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return formatDate(iso);
};

// The shared job a path belongs to, if any.
function groupItemFor(scope, p) {
  return (state.group?.items || []).find((i) => {
    if (i.scope !== scope) return false;
    const full = i.base ? `${i.base}/${i.name}` : i.name;
    return p === full || p.startsWith(`${full}/`);
  });
}

const appName = (item) => (item.extId ? extById(item.extId)?.name || item.extId : 'Files');
const appIcon = (item) => (item.extId ? extById(item.extId)?.icon || '🧩' : '📁');
function openItemHref(item) {
  if (item.extId && extById(item.extId)) return `#/ext/${encodeURIComponent(item.extId)}`;
  if (item.scope === 'library') {
    const folder = item.kind === 'folder' ? (item.base ? `${item.base}/${item.name}` : item.name) : item.base;
    return `#/files/${folder.split('/').filter(Boolean).map(encodeURIComponent).join('/')}`;
  }
  return '#/group';
}

let lastPresence = '';
function groupPresence(force = false) {
  if (!state.group?.joined || (state.remote && !state.phone)) return;
  const [, tab = 'home', id] = location.hash.split('/');
  const ext = tab === 'ext' ? extById(decodeURIComponent(id || '')) : null;
  const p = document.hidden ? null : ext ? { app: ext.id, appName: ext.name } : { app: tab, appName: $('.nav-item.active span:nth-child(2)')?.textContent || tab };
  const key = JSON.stringify(p);
  if (!force && key === lastPresence) return;
  lastPresence = key;
  if (state.noGroup) return;
  api('/api/group/presence', { method: 'PUT', json: p || {} }).catch(() => {});
}
document.addEventListener('visibilitychange', () => groupPresence());

let lastChange = null;
async function pollGroup() {
  if (state.noGroup) return;
  let s;
  try {
    s = await api('/api/group/status');
  } catch {
    return;
  }
  const was = state.group;
  state.group = s;
  $('#group-dot').hidden = !s.joined;
  $('#group-dot').classList.toggle('err', s.joined && !s.connected);
  $('#group-dot').title = s.joined ? (s.connected ? 'Connected' : "Can't reach the host") : '';
  // Tell people what others changed, and tell the extension so it can load the new version.
  const changes = s.changes || [];
  if (lastChange === null) lastChange = changes.length ? changes[changes.length - 1].n : 0;
  const fresh = changes.filter((c) => c.n > lastChange);
  if (fresh.length) lastChange = fresh[fresh.length - 1].n;
  const byJob = new Map();
  for (const c of fresh) byJob.set(c.itemId, c);
  for (const c of byJob.values()) {
    toast(`${c.byName} updated ${c.title}${c.extId ? ` in ${extById(c.extId)?.name || c.extId}` : ''}`);
    const frame = c.extId && state.frames.get(c.extId)?.querySelector('iframe');
    frame?.contentWindow?.postMessage({ __hub: true, type: 'groupChanged', itemId: c.itemId, title: c.title, byName: c.byName }, '*');
  }
  if (!$('#view-group').hidden && (s.joined || !was || was.joined !== s.joined)) renderGroup();
  if (!$('#view-files').hidden && Boolean(was?.joined) !== Boolean(s.joined)) loadFiles();
}

async function loadGroup() {
  await pollGroup();
  renderGroup();
}

// The phone app: sign in with Google, then pick a group a PC started in Google Drive.
async function renderPhoneGroupStart(s) {
  const body = $('#group-body');
  const key = s.google.signedIn ? `in:${s.google.email}` : 'out';
  if (body.dataset.phoneStart === key) return; // don't wipe what someone is typing
  body.dataset.phoneStart = key;
  body.classList.add('group-phone-start');
  $('#group-title').textContent = 'Work group';
  $('#group-sub').textContent = 'See and work on the jobs your team shares from their PCs. Changes on this phone copy to the PCs, and theirs come here, while the hub app is open.';
  $('#group-actions').innerHTML = '';
  if (!s.google.signedIn) {
    body.innerHTML = `
      <div class="home-grid group-start">
        <div class="card span-2">
          <h2>Sign in with Google</h2>
          <p class="muted">Your team's work group lives in a Google Drive folder. Sign in with the Google account that folder is shared with. The hub only uses it to read and save the group's folder.</p>
          ${s.google.clientId ? '<button class="btn primary" id="phone-google">Sign in with Google</button>' : '<p class="err">Google sign-in isn\'t set up in this version of the app.</p>'}
        </div>
      </div>`;
    if ($('#phone-google')) $('#phone-google').onclick = () => window.hubPhone?.googleSignIn();
    return;
  }
  body.innerHTML = '<div class="empty">Looking for work groups in your Google Drive…</div>';
  let groups;
  try {
    groups = await api('/api/group/drive-groups');
  } catch (err) {
    body.dataset.phoneStart = '';
    body.innerHTML = `<div class="card"><p class="err">${esc(err.message)}</p><button class="btn" id="phone-retry">Try again</button></div>`;
    $('#phone-retry').onclick = () => renderGroup();
    return;
  }
  body.innerHTML = `
    <div class="home-grid group-start">
      <form class="card span-2" id="phone-group-form">
        <h2>Join your team's group</h2>
        <p class="muted">Signed in as ${esc(s.google.email || s.google.name || 'your Google account')}. <a href="#" id="phone-google-out">Use another account</a></p>
        ${groups.length ? `
          <p><strong>Group</strong></p>${groups.map((g, i) => `
          <label style="display:flex;align-items:center;gap:8px;margin:6px 0"><input type="radio" name="folderId" value="${esc(g.folderId)}" ${i ? '' : 'checked'}> <strong>${esc(g.groupName)}</strong> <span class="muted small">(folder ${esc(g.folderName)})</span></label>`).join('')}
          <label class="field"><span>Your name</span><input name="name" value="${esc(s.google.name || '')}" placeholder="Ayden" required></label>
          <button class="btn primary">Join the group</button>`
        : `<p>No work group is shared with this Google account yet. On a PC, start the group in a folder inside Google Drive (Work group › Use a shared folder), share that folder with this account in Google Drive, then come back here.</p>
          <button type="button" class="btn" id="phone-retry">Look again</button>`}
      </form>
    </div>`;
  $('#phone-google-out').onclick = async (e) => {
    e.preventDefault();
    await api('/api/group/google', { method: 'DELETE' }).catch(() => {});
    window.hubPhone?.googleSignIn({ chooseAccount: true });
  };
  if ($('#phone-retry')) $('#phone-retry').onclick = () => { body.dataset.phoneStart = ''; renderGroup(); };
  $('#phone-group-form').onsubmit = async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button.primary');
    btn.disabled = true;
    btn.textContent = 'Joining…';
    try {
      state.group = await api('/api/group/use-drive', { method: 'POST', json: Object.fromEntries(new FormData(e.target)) });
      toast(`You joined ${state.group.group.name}.`);
      body.dataset.phoneStart = '';
      groupPresence(true);
      renderGroup();
    } catch (err) {
      toast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Join the group';
    }
  };
}

function renderGroup() {
  const s = state.group || { joined: false };
  const body = $('#group-body');
  if (!s.joined && state.phone) return renderPhoneGroupStart(s);
  if (!s.joined) {
    // Don't wipe what someone is typing.
    if (body.querySelector('.group-start')) return;
    $('#group-title').textContent = 'Work group';
    $('#group-sub').textContent = 'Share jobs with the other computers in your company. Everyone sees who is working on what, and changes save on each computer and copy to the others by themselves.';
    $('#group-actions').innerHTML = '';
    body.innerHTML = state.remote ? '<div class="empty">Set up a work group on the PC.</div>' : `
      <div class="home-grid group-start">
        <form class="card span-2" id="group-folder-form">
          <h2>☁️ Use a shared cloud folder</h2>
          <p class="muted">Best when people work from home. Works with OneDrive (built into Windows), Google Drive or Dropbox. Pick a folder here and the hub starts the group in it. Then share that folder with your team in OneDrive or Google Drive, and on each of their computers make it sync (in OneDrive: <strong>Add shortcut to My files</strong>; in Google Drive: <strong>Add shortcut to Drive</strong>) and pick it here too. The hub keeps only the shared files and the group's activity in it, and the cloud app copies it between everyone. No computer has to stay on.</p>
          <label class="field"><span>Your name</span><input name="name" placeholder="Your name" required autocomplete="name"></label>
          <button class="btn primary" type="submit">Choose the shared folder…</button>
          ${s.cloud?.length ? `<p class="muted small">Found ${[...new Set(s.cloud.map((c) => c.app))].map(esc).join(', ')} on this computer.</p>` : '<p class="muted small">No OneDrive, Google Drive or Dropbox folder found on this computer yet. Sign in to OneDrive (it comes with Windows) or install Google Drive for desktop first, or pick any other folder that a sync app shares.</p>'}
        </form>
        <form class="card" id="group-host-form">
          <h2>Or: host on this computer</h2>
          <p class="muted">For computers on the same office network. Pick one that's on most of the day, such as the office PC. It keeps the group's copy of every shared job, and the others connect to it.</p>
          <label class="field"><span>Group name</span><input name="groupName" placeholder="Larkul" required></label>
          <label class="field"><span>Your name</span><input name="name" placeholder="Ayden" required autocomplete="name"></label>
          <button class="btn primary">Start the group</button>
        </form>
        <form class="card" id="group-join-form">
          <h2>Or: join an office PC's group</h2>
          <p class="muted">On the host computer, open <strong>Work group</strong> and read out the address and join code shown there.</p>
          <label class="field"><span>Host address</span><input name="address" placeholder="192.168.1.20:4323" required></label>
          <label class="field"><span>Join code</span><input name="code" placeholder="K7QM-2XPA" required autocapitalize="characters"></label>
          <label class="field"><span>Your name</span><input name="name" placeholder="Your name" required autocomplete="name"></label>
          <button class="btn primary">Join</button>
        </form>
      </div>`;
    const submit = (form, url) => {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const btn = form.querySelector('button');
        btn.disabled = true;
        try {
          state.group = await api(url, { method: 'POST', json: Object.fromEntries(new FormData(form)) });
          toast(url.endsWith('host') ? 'Your group is ready. Share the address and code with the others.' : `You joined ${state.group.group.name}.`);
          body.innerHTML = '';
          await loadGroup();
          groupPresence(true);
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
        }
      };
    };
    if (!state.remote) {
      $('#group-folder-form').onsubmit = async (e) => {
        e.preventDefault();
        const name = $('#group-folder-form [name=name]').value.trim();
        const pick = await groupFolderPicker();
        if (!pick) return;
        try {
          state.group = await api('/api/group/use-folder', { method: 'POST', json: { ...pick, name } });
          toast(pick.groupName ? `Your group is ready. Now share the "${pick.groupName}" folder with your team in your cloud app (OneDrive, Google Drive or Dropbox).` : `You joined ${state.group.group.name}.`);
          body.innerHTML = '';
          await loadGroup();
          groupPresence(true);
        } catch (err) {
          toast(err.message, 'error');
        }
      };
      submit($('#group-host-form'), '/api/group/host');
      submit($('#group-join-form'), '/api/group/join');
    }
    return;
  }

  body.classList.remove('group-phone-start');
  body.dataset.phoneStart = '';
  $('#group-title').textContent = s.group.name;
  const where = s.cloud === 'google' ? ` · Google Drive folder <code>${esc(s.folder)}</code>` : s.mode === 'folder' ? ` · shared folder <code>${esc(s.folder)}</code>` : s.hosting ? ' · this computer is the host' : ` to ${esc(s.hostUrl)}`;
  $('#group-sub').innerHTML = `${s.connected
    ? `<span class="sync-ok">● Connected</span>${where}`
    : s.google && !s.google.signedIn
      ? `<span class="sync-bad">● Signed out of Google</span> · your changes are saved on this phone. <button class="btn small primary" id="group-google">Sign in to sync</button>`
      : `<span class="sync-bad">● ${s.cloud === 'google' ? `Can't reach Google Drive${s.error ? `: ${esc(s.error)}` : ''}` : s.mode === 'folder' ? "Can't open the shared folder" : `Can't reach the host${s.hosting ? '' : ` at ${esc(s.hostUrl)}`}`}</span> · your changes are saved on this ${state.phone ? 'phone' : 'computer'} and will copy over when it's back`}${s.pending ? ` · ${s.pending} change${s.pending === 1 ? '' : 's'} waiting` : ''}`;
  if ($('#group-google')) $('#group-google').onclick = () => window.hubPhone?.googleSignIn();
  $('#group-actions').innerHTML = `
    ${s.manual ? `<button class="btn${s.toPull ? ' primary' : ''}" id="group-pull">⬇ Pull${s.toPull ? ` (${s.toPull})` : ''}</button>
    <button class="btn${s.toPush ? ' primary' : ''}" id="group-push">⬆ Push${s.toPush ? ` (${s.toPush})` : ''}…</button>` : '<button class="btn" id="group-sync">Sync now</button>'}
    <button class="btn${s.manual ? '' : ' primary'}" id="group-share">Share a job…</button>`;
  if ($('#group-pull')) $('#group-pull').onclick = () => pullChanges();
  if ($('#group-push')) $('#group-push').onclick = () => pushDialog();
  if ($('#group-sync')) $('#group-sync').onclick = async (e) => {
    e.target.disabled = true;
    try { state.group = await api('/api/group/sync-now', { method: 'POST' }); renderGroup(); } catch (err) { toast(err.message, 'error'); }
    e.target.disabled = false;
  };
  $('#group-share').onclick = () => sharePicker();

  const me = s.me.id;
  const others = s.members.filter((m) => m.id !== me);
  const allItems = [...s.items].sort((a, b) => (b.last?.at || b.sharedAt).localeCompare(a.last?.at || a.sharedAt));
  // The list can get long: search, a filter, and only the most recent until "Show all".
  const gf = (state.groupFilter ||= { q: '', show: 'all', more: false });
  const words = gf.q.toLowerCase().split(/\s+/).filter(Boolean);
  const shows = { all: () => true, here: (i) => !i.pick || i.pick !== 'none', notHere: (i) => i.pick === 'none', waiting: (i) => i.toPush || i.toPull, mine: (i) => i.sharedBy === me };
  const matching = allItems.filter((i) => (shows[gf.show] || shows.all)(i) && words.every((w) => `${i.title} ${i.name} ${i.base} ${i.sharedByName} ${appName(i)}`.toLowerCase().includes(w)));
  const LIMIT = 12;
  const items = gf.more || words.length ? matching : matching.slice(0, LIMIT);
  const hadFocus = document.activeElement?.id === 'job-search' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const chip = (key, label, n) => `<button class="btn small ${gf.show === key ? 'primary' : 'ghost'}" data-show="${key}">${label}${n !== undefined ? ` (${n})` : ''}</button>`;
  const working = (item) => s.members.filter((m) => m.presence && item.extId && m.presence.app === item.extId && m.id !== me);
  body.innerHTML = `
    ${s.error && s.connected ? `<p class="err">${esc(s.error)}</p>` : ''}
    ${(s.gone || []).length ? `<div class="card" style="padding:10px;margin-bottom:10px"><p><strong>⚠️ ${s.gone.map((g) => esc(g.title)).join(', ')} ${s.gone.length === 1 ? "isn't" : "aren't"} on this computer anymore</strong> (the folder was renamed, moved or deleted here). Nothing was deleted for the team: their copy is safe. Press <strong>⬇ Pull</strong> to bring ${s.gone.length === 1 ? 'it' : 'them'} back, or <strong>Stop sharing</strong> if you meant to remove ${s.gone.length === 1 ? 'it' : 'them'}.</p></div>` : ''}
    <div class="home-grid">
      <div class="card span-2">
        <div class="card-head"><h2>Shared jobs${allItems.length ? ` <span class="muted small">${allItems.length}</span>` : ''}</h2></div>
        ${allItems.length > 5 ? `<div class="row" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:8px">
          <input id="job-search" type="search" placeholder="Search jobs, people, apps…" value="${esc(gf.q)}" style="flex:1;min-width:180px">
          ${chip('all', 'All')}${allItems.some((i) => i.pick) ? `${chip('here', 'On this computer')}${chip('notHere', 'Not imported', allItems.filter(shows.notHere).length)}` : ''}${s.manual ? chip('waiting', 'To push or pull', allItems.filter(shows.waiting).length) : ''}${chip('mine', 'Shared by me')}
        </div>` : ''}
        ${!items.length && allItems.length ? '<div class="empty">No shared jobs match.</div>' : ''}
        ${items.length ? `<div class="job-list">${items.map((i) => {
          const here = working(i);
          return `
          <div class="job-row" data-id="${esc(i.id)}">
            <span class="job-icon">${appIcon(i)}</span>
            <div class="grow">
              <div><a href="${openItemHref(i)}"><strong>${esc(i.title)}</strong></a> <span class="tag">${esc(appName(i))}</span>${i.drafts ? ` <span class="tag">${i.sharedBy === me ? 'Your unpushed work · saves here by itself' : 'Unpushed work · read only'}</span>` : ''}${i.live ? ' <span class="live">● Live</span>' : ''}</div>
              <div class="muted small">${i.last ? `${esc(i.last.by === me ? 'You' : i.last.byName)} ${esc(i.last.text)} ${ago(i.last.at)}` : ''}${here.length ? ` · ${here.map((m) => esc(m.name)).join(', ')} ${here.length === 1 ? 'has' : 'have'} ${esc(appName(i))} open` : ''}</div>
              <div class="muted small">Shared by ${esc(i.sharedBy === me ? 'you' : i.sharedByName)} · ${i.files} file${i.files === 1 ? '' : 's'} · <code>${esc(i.scope === 'library' ? 'Files/' : '')}${esc(i.base ? `${i.base}/` : '')}${esc(i.name)}</code></div>
              ${i.pick ? `<div class="small">${i.pick === 'all' ? '<span class="sync-ok">✓ On this computer</span>' : i.pick === 'some' ? `<span class="sync-ok">✓ ${i.here} of ${i.files} file${i.files === 1 ? '' : 's'} on this computer</span>` : '<span class="muted">Not on this computer yet</span>'}${i.toPush ? ` · <strong>${i.toPush} to push</strong>` : ''}${i.toPull ? ` · <strong>${i.toPull} to pull</strong>` : ''}</div>` : ''}
            </div>
            ${i.pick === 'none' ? '<button class="btn primary small" data-act="import-all">Import</button>' : ''}
            ${i.pick && i.kind === 'folder' ? '<button class="btn ghost small" data-act="choose">Pick jobs…</button>' : ''}
            ${i.pick && i.pick !== 'none' && i.sharedBy !== me ? '<button class="btn ghost small" data-act="import-none">Stop importing</button>' : ''}
            ${i.sharedBy === me || s.admin ? '<button class="btn ghost small" data-act="unshare">Stop sharing</button>' : ''}
          </div>`;
        }).join('')}</div>${items.length < matching.length ? `<p><button class="btn ghost small" data-show-more="1">Show all ${matching.length}</button></p>` : ''}` : allItems.length ? '' : '<div class="empty">Nothing shared yet. Click <strong>Share a job…</strong>, or <strong>Share…</strong> next to a folder in Files.</div>'}
        ${items.some((i) => i.pick) ? `<p class="muted small">Everyone in the group can see every shared job here. Nothing comes onto this computer until you pick it. For a big shared folder, open it in Files (or click <strong>Pick jobs…</strong>) and add just the jobs you want. <strong>Import</strong> brings in the whole thing. What you save in something you added still copies to everyone.</p>
        <label class="toggle"><input type="checkbox" id="auto-import" ${s.autoImport ? 'checked' : ''}> Import every newly shared job onto this computer by itself</label>
        <label class="toggle"><input type="checkbox" id="manual-sync" ${s.manual ? 'checked' : ''}> Push and pull by hand: my saves stay on this computer until I press <strong>Push</strong>, and others' changes come in when I press <strong>Pull</strong></label>
        ${s.manual ? `<p class="muted small">Anything you save but haven't pushed is copied by itself into <a href="#/files/Team%20Drafts">Team Drafts</a> under your name, so if you forget to push, the team can still open it. It never goes over anyone's work: only Push changes the shared jobs.</p>` : ''}` : ''}
      </div>

      <div class="card">
        <div class="card-head"><h2>People</h2></div>
        <div class="people">
          <div class="person"><span class="dot ${s.connected ? '' : 'off'}"></span><strong>${esc(s.me.name)}</strong> <span class="muted">(you${s.hosting ? ', host' : s.admin ? ', started the group' : ''})</span></div>
          ${others.map((m) => `
            <div class="person" data-id="${esc(m.id)}">
              <span class="dot ${m.online ? '' : 'off'}"></span>
              <div class="grow"><strong>${esc(m.name)}</strong>${m.host ? ` <span class="muted">(${s.mode === 'folder' ? 'started the group' : 'host'})</span>` : ''}
                <div class="muted small">${m.online ? (m.presence ? `In ${esc(m.presence.appName || m.presence.app)}` : 'Online') : m.lastSeen ? `Last on ${ago(m.lastSeen)}` : 'Not connected yet'}</div></div>
              ${s.hosting && !m.host ? '<button class="btn ghost small danger" data-act="remove">Remove</button>' : ''}
            </div>`).join('')}
        </div>
        <label class="toggle"><input type="checkbox" id="show-presence" ${s.showPresence ? 'checked' : ''}> Let others see which app I have open</label>
      </div>

      <div class="card">
        <div class="card-head"><h2>Recent activity</h2></div>
        <div class="activity">${s.activity.length ? s.activity.slice(0, 25).map((a) => {
          const item = s.items.find((i) => i.id === a.itemId);
          return `<div><strong>${esc(a.by === me ? 'You' : a.byName)}</strong> ${esc(a.text)}${item && !/this job/.test(a.text) ? ` in ${esc(item.title)}` : item ? ` (${esc(item.title)})` : ''} <span class="muted small">${ago(a.at)}${a.count > 1 ? ` · ${a.count} saves` : ''}</span></div>`;
        }).join('') : '<div class="empty">Nothing yet.</div>'}</div>
      </div>

      ${state.phone ? '' : `
      <div class="card span-2">
        <div class="card-head"><h2>🛟 Backup</h2>
          <div><button class="btn ghost small" id="group-backup-settings">Settings…</button> <button class="btn small" id="group-backup-open">Backup &amp; deleted files</button></div></div>
        ${s.backup?.on
          ? `<p><span class="sync-ok">● On</span> · this computer keeps a copy of every version of every shared file, including deleted ones. Nothing in it is ever removed, so anything deleted or saved over by mistake can be brought back.</p>`
          : `<p><span class="muted">● Off on this computer.</span> The group's main computer keeps the backup. Turn it on here too with <strong>Settings…</strong> if you'd like a second copy.</p>`}
        ${s.backup?.error ? `<p class="err">${esc(s.backup.error)}</p>` : ''}
        <p class="muted small">Team files: <a href="#/files/Team%20Files">open the shared Team Files folder</a> to upload and download with everyone.</p>
      </div>`}

      ${s.cloud === 'google' ? `
      <div class="card span-2">
        <div class="card-head"><h2>Add a computer or phone</h2></div>
        <p>In Google Drive, share the folder <code>${esc(s.folder)}</code> with the person's Google account. On a PC, they install Google Drive for desktop, add the folder to their drive, and in the hub open <strong>Work group</strong> and pick that folder. On a phone, they open the hub app, go to <strong>Work group</strong>, and sign in with Google.</p>
        <p class="muted small">This phone syncs while the hub app is open. To take someone out, stop sharing the folder with them in Google Drive.</p>
      </div>` : s.mode === 'folder' ? `
      <div class="card span-2">
        <div class="card-head"><h2>Add a computer</h2></div>
        <p>In your cloud app (OneDrive, Google Drive or Dropbox), share the folder <code>${esc(s.folder.split(/[\\/]/).pop())}</code> with the person. On their computer, make it sync (OneDrive: open the share and click <strong>Add shortcut to My files</strong>; Google Drive: <strong>Add shortcut to Drive</strong>), then in the hub open <strong>Work group › Use a shared cloud folder</strong> and pick that folder.</p>
        <p class="muted small">Changes copy between computers as fast as the cloud app does, usually within half a minute. Anyone the folder is shared with is in the group, so to take someone out, stop sharing the folder with them in the cloud app.</p>
      </div>` : ''}
      ${s.hosting ? `
      <div class="card span-2">
        <div class="card-head"><h2>Add a computer</h2><button class="btn ghost small" id="group-code">New join code</button></div>
        ${s.host.error ? `<p class="err">${esc(s.host.error)}</p>` : ''}
        <p>On the other computer, install Extension Hub, open <strong>Work group › Join a group</strong>, and type:</p>
        <div class="invite">
          <div><span class="muted">Host address</span><code>${esc(s.host.addresses[0]?.address || `this PC's address:${s.host.port}`)}</code></div>
          <div><span class="muted">Join code</span><code>${esc(s.host.code)}</code></div>
        </div>
        ${s.host.addresses.length > 1 ? `<p class="muted small">Other addresses for this PC: ${s.host.addresses.slice(1).map((a) => `<code>${esc(a.address)}</code>${a.kind === 'tailscale' ? ' (Tailscale)' : ''}`).join(', ')}</p>` : ''}
        <p class="muted small">This works for computers on the same office network. For someone working from home, install the free Tailscale app on this PC and theirs, signed in to the same account, and use this PC's Tailscale address (it starts with 100.). If Windows asks whether Extension Hub may use the network, click <strong>Allow</strong>. This PC needs the hub open for the others to sync; when it's off, everyone keeps working and catches up later.</p>
        <p class="muted small">Making a new code stops it being used by anyone new. People already in the group stay in.</p>
      </div>` : ''}
    </div>
    <p class="group-leave">${s.hosting
      ? '<button class="btn ghost small danger" id="group-stop">Stop hosting and close the group…</button>'
      : '<button class="btn ghost small danger" id="group-leave">Leave this group…</button>'}</p>`;

  body.onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    const id = e.target.closest('[data-id]')?.dataset.id;
    try {
      if (act === 'unshare') {
        const item = s.items.find((i) => i.id === id);
        if (!(await confirmDialog(`Stop sharing "${item.title}"? Everyone keeps the copy they have now, but changes stop copying between computers.`, 'Stop sharing'))) return;
        await api(`/api/group/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
        toast(`${item.title} is no longer shared.`);
      }
      if (act === 'import-all') {
        const item = s.items.find((i) => i.id === id);
        await api(`/api/group/items/${encodeURIComponent(id)}/pick`, { method: 'PUT', json: { all: true } });
        toast(`Importing ${item.title} onto this computer.`);
      }
      if (act === 'choose') return chooseImportDialog(id);
      if (act === 'import-none') {
        const item = s.items.find((i) => i.id === id);
        if (!(await confirmDialog(`Stop importing "${item.title}"? What's on this computer now stays here, but stops syncing. It isn't deleted for anyone else, and you can import it again any time.`, 'Stop importing'))) return;
        await api(`/api/group/items/${encodeURIComponent(id)}/pick`, { method: 'PUT', json: { keys: [] } });
      }
      if (act === 'remove') {
        const m = s.members.find((x) => x.id === id);
        if (!(await confirmDialog(`Remove ${m.name} from the group? Their computer stops syncing. They keep the files they have.`, 'Remove'))) return;
        await api(`/api/group/members/${encodeURIComponent(id)}`, { method: 'DELETE' });
      }
      if (e.target.id === 'group-backup-open') return backupDialog();
      if (e.target.id === 'group-backup-settings') return backupSettingsDialog();
      if (e.target.id === 'group-code') {
        if (!(await confirmDialog('Make a new join code? The old one stops working for anyone new.', 'New code'))) return;
        await api('/api/group/new-code', { method: 'POST' });
      }
      if (e.target.id === 'group-leave') {
        if (!(await confirmDialog(`Leave ${s.group.name}? Shared jobs stay on this ${state.phone ? 'phone' : 'computer'}, but stop syncing.${s.mode === 'folder' ? ' The shared folder stays as it is for the others.' : ''}`, 'Leave'))) return;
        await api('/api/group/leave', { method: 'POST' });
      }
      if (e.target.id === 'group-stop') {
        if (!(await confirmDialog(`Close ${s.group.name}? The other computers stop syncing and will need to join a new group. Everyone keeps the files they have now.`, 'Close the group'))) return;
        await api('/api/group/stop-hosting', { method: 'POST' });
      }
      if (act || /^group-(code|leave|stop)$/.test(e.target.id)) {
        body.innerHTML = '';
        await loadGroup();
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  $('#show-presence').onchange = (e) => api('/api/group/show-presence', { method: 'PUT', json: { on: e.target.checked } }).then(() => groupPresence(true));
  if ($('#manual-sync')) $('#manual-sync').onchange = (e) => api('/api/group/manual', { method: 'PUT', json: { on: e.target.checked } }).then((r) => {
    state.group = r;
    toast(r.manual ? 'Push and pull is on. Your saves stay here until you press Push.' : 'Back to automatic: saves copy both ways by themselves.');
    renderGroup();
  }, (err) => toast(err.message, 'error'));
  const search = $('#job-search');
  if (search) {
    if (hadFocus) {
      search.focus();
      search.setSelectionRange(...hadFocus);
    }
    search.oninput = () => {
      gf.q = search.value;
      renderGroup();
    };
  }
  body.querySelectorAll('[data-show]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); gf.show = b.dataset.show; gf.more = false; renderGroup(); }; });
  const more = body.querySelector('[data-show-more]');
  if (more) more.onclick = (e) => { e.stopPropagation(); gf.more = true; renderGroup(); };
  if ($('#auto-import')) $('#auto-import').onchange = (e) => api('/api/group/auto-import', { method: 'PUT', json: { on: e.target.checked } }).then((r) => { state.group = r; }, (err) => toast(err.message, 'error'));
}

// Pick which files and folders of a shared job come onto this computer. Shows everything in the
// job, whether or not it's here yet.
async function chooseImportDialog(id) {
  let r;
  try {
    r = await api(`/api/group/items/${encodeURIComponent(id)}/files`);
  } catch (err) {
    return toast(err.message, 'error');
  }
  // One row per folder or file right inside the job; a folder row brings in everything in it.
  const top = new Map();
  for (const f of r.files) {
    const rest = f.key.slice(r.item.name.length + 1);
    const slash = rest.indexOf('/');
    const key = slash < 0 ? f.key : `${r.item.name}/${rest.slice(0, slash)}`;
    const row = top.get(key) || { key, name: slash < 0 ? rest : rest.slice(0, slash), folder: slash >= 0, count: 0, size: 0, here: 0, at: '' };
    row.count += 1;
    row.size += f.size || 0;
    row.here += f.here ? 1 : 0;
    if ((f.at || '') > row.at) {
      row.at = f.at;
      row.byName = f.byName;
    }
    top.set(key, row);
  }
  const rows = [...top.values()].sort((a, b) => (a.folder === b.folder ? a.name.localeCompare(b.name) : a.folder ? -1 : 1));
  const checked = (row) => r.all || r.picked.some((p) => p === row.key || p.startsWith(`${row.key}/`) || row.key.startsWith(`${p}/`)) || row.here === row.count;
  openDialog(`
    <form method="dialog" class="choose-import">
      <h2>Pick jobs to add</h2>
      <p class="muted">${esc(r.item.title)}: tick the jobs you want on this computer. Everything else stays in the team folder for everyone, and you can add it later.</p>
      <label class="toggle"><input type="checkbox" name="all" ${r.all ? 'checked' : ''}> <span><strong>Everything</strong>, including files added later</span></label>
      ${rows.length > 8 ? '<input type="search" id="choose-search" placeholder="Search…" style="width:100%;margin:6px 0">' : ''}
      <div class="picker-list" style="max-height:50vh;overflow:auto">
        ${rows.map((row) => `<label class="picker-row" style="display:flex;align-items:center;gap:8px;padding:4px 0">
          <input type="checkbox" name="key" value="${esc(row.key)}" ${checked(row) ? 'checked' : ''}>
          <span>${row.folder ? '📁' : '📄'}</span>
          <span class="grow">${esc(row.name)}<span class="muted small"> · ${row.folder ? `${row.count} file${row.count === 1 ? '' : 's'} · ` : ''}${formatSize(row.size)}${row.at ? ` · ${ago(row.at)}` : ''}${row.byName ? ` by ${esc(row.byName)}` : ''}${row.here === row.count ? ' · on this computer' : row.here ? ` · ${row.here} on this computer` : ''}</span></span>
        </label>`).join('') || '<div class="empty">This job has no files yet.</div>'}
      </div>
      <p class="muted small">Unticking something doesn't delete it. It stays on this computer as it is, but stops syncing.</p>
      <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button><span class="grow"></span><button class="btn primary" value="save">Save</button></div>
    </form>`, async (d) => {
    if (d.returnValue !== 'save') return;
    const f = new FormData($('form', d));
    try {
      const out = await api(`/api/group/items/${encodeURIComponent(id)}/pick`, { method: 'PUT', json: { all: f.get('all') === 'on', keys: f.getAll('key') } });
      const n = out.files.filter((x) => x.here).length;
      toast(out.all ? `Importing all of ${r.item.title}.` : n ? `Importing ${n} file${n === 1 ? '' : 's'} of ${r.item.title}.` : `Nothing from ${r.item.title} is imported now.`);
      await pollGroup();
      if (!$('#view-group').hidden) renderGroup();
      if (r.item.scope === 'library') loadFiles();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  const all = $('#dialog [name=all]');
  const boxes = [...document.querySelectorAll('#dialog [name=key]')];
  all.onchange = () => { if (all.checked) boxes.forEach((b) => { b.checked = true; }); };
  boxes.forEach((b) => { b.onchange = () => { if (!b.checked) all.checked = false; }; });
  const cs = $('#choose-search');
  if (cs) cs.oninput = () => {
    const q = cs.value.toLowerCase();
    boxes.forEach((b) => { b.closest('label').hidden = q && !b.value.toLowerCase().slice(r.item.name.length).includes(q); });
  };
}

// Push and pull mode: send this computer's saves to the group, with an optional note. Everyone
// sees "Ayden pushed 3 changes: …" in the activity.
async function pushDialog() {
  let w;
  try {
    w = await api('/api/group/waiting');
  } catch (err) {
    return toast(err.message, 'error');
  }
  const jobs = w.items.filter((i) => i.push.length);
  const label = { new: 'new', changed: 'changed', deleted: 'deleted' };
  const short = (k) => k.split('/').slice(1).join('/') || k;
  const clashes = jobs.flatMap((j) => j.push.filter((f) => f.clash));
  const when = (t) => (t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '?');
  openDialog(`
    <form method="dialog" class="push-dialog">
      <h2>⬆ Push your changes</h2>
      ${jobs.length ? `<p class="muted">These are saved on this computer but not sent to the group yet. Everyone will see that <strong>${esc(state.group.me.name)}</strong> pushed them.</p>
      <div class="picker-list" style="max-height:45vh;overflow:auto">${jobs.map((j) => `
        <label style="display:block;padding:6px 0"><input type="checkbox" name="item" value="${esc(j.id)}" checked> <strong>${esc(j.title)}</strong> <span class="muted small">· ${j.push.length} change${j.push.length === 1 ? '' : 's'}</span>
          <div class="muted small" style="margin-left:24px">${j.push.slice(0, 6).map((f) => `${esc(short(f.key))} (${label[f.change]})`).join(', ')}${j.push.length > 6 ? `, and ${j.push.length - 6} more` : ''}</div>
          ${j.push.filter((f) => f.clash).map((f) => `<div class="small" style="margin-left:24px">⚠️ ${esc(f.clash.byName)} also changed <strong>${esc(short(f.key))}</strong>: pushed ${esc(when(f.clash.at))}, yours saved ${esc(when(f.clash.hereAt))}${f.clash.theirsNewer ? ' <strong>(theirs is newer)</strong>' : ''}.</div>`).join('')}</label>`).join('')}</div>
      ${clashes.length ? `<div class="card" style="padding:10px;margin:8px 0">
        <p class="small">Someone else pushed some of these files since you last pulled. Normally both are kept: theirs stays as the file and yours is saved beside it as "(${esc(state.group.me.name)}'s copy)".</p>
        ${clashes.some((f) => f.clash.theirsNewer) ? `<p class="small">⚠️ <strong>Their version is newer than yours${clashes.length > 1 ? ' for some of these' : ''}.</strong> Override would replace newer work. Leave it off and both are kept.</p>` : ''}
        <label class="toggle"><input type="checkbox" name="override"> <span><strong>Override:</strong> replace ${esc([...new Set(clashes.map((f) => f.clash.byName))].join(' and '))}'s version with mine</span></label>
        <p class="muted small">Their version isn't lost: it stays in Backup &amp; deleted files, where anyone can restore it.</p>
      </div>` : ''}
      <label class="field"><span>Note for the team (optional)</span><input name="note" maxlength="200" placeholder="Fixed the island depth"></label>` : '<p>Nothing to push. Everything you saved is already with the group.</p>'}
      <div class="dialog-actions"><button class="btn" value="cancel">${jobs.length ? 'Cancel' : 'Close'}</button><span class="grow"></span>${jobs.length ? '<button class="btn primary" value="push">Push</button>' : ''}</div>
    </form>`, async (d) => {
    if (d.returnValue !== 'push') return;
    const f = new FormData($('form', d));
    try {
      const override = f.get('override') === 'on';
      if (override && !(await confirmDialog(`Replace ${[...new Set(clashes.map((x) => x.clash.byName))].join(' and ')}'s version of ${clashes.length === 1 ? short(clashes[0].key) : `${clashes.length} files`} with yours? Everyone gets your version. Theirs stays in Backup & deleted files.`, 'Override'))) return;
      const r = await api('/api/group/push', { method: 'POST', json: { itemIds: f.getAll('item'), note: String(f.get('note') || ''), override } });
      const n = r.pushed.reduce((a, x) => a + x.count, 0);
      toast(n ? `Pushed ${n} change${n === 1 ? '' : 's'}.` : 'Nothing was pushed.');
      state.group = r.status;
      if (!$('#view-group').hidden) renderGroup();
    } catch (err) {
      toast(err.message, 'error');
    }
  });
}

// Asks one question with a few answers. Resolves to the answer's key, or null for Cancel.
function choiceDialog(html, choices, note = '') {
  return new Promise((resolve) => {
    openDialog(`
      <form method="dialog">
        <p>${html}</p>
        <div style="display:flex;flex-direction:column;gap:8px;margin:12px 0">${choices.map(([k, label], i) => `<button class="btn${i ? '' : ' primary'}" value="${esc(k)}">${label}</button>`).join('')}</div>
        ${note ? `<p class="muted small">${note}</p>` : ''}
        <div class="dialog-actions"><button class="btn ghost" value="cancel">Cancel</button></div>
      </form>`, (d) => resolve(d.returnValue && d.returnValue !== 'cancel' ? d.returnValue : null));
  });
}

async function pullChanges() {
  let w;
  try {
    w = await api('/api/group/waiting');
  } catch (err) {
    return toast(err.message, 'error');
  }
  const jobs = w.items.filter((i) => i.pull.length);
  const notHere = w.notHere || [];
  const gone = w.gone || [];
  const short = (k) => k.split('/').slice(1).join('/') || k;
  const label = { new: 'new', changed: 'changed', deleted: 'deleted' };
  // What the team has that isn't on this computer yet. A job this computer already has its own copy
  // of (put here by hand before the group) is ticked: pulling it is how it gets the team's version.
  const nothing = !jobs.length && !notHere.length && !gone.length;
  const when = (t) => (t ? new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '?');
  // Ticked when this computer's copy is older: pulling brings the newer pushed version. Never ticked
  // when the copy here was saved after the push: that would replace newer work.
  const pickRow = (o, i) => `<label style="display:block;padding:4px 0"><input type="checkbox" name="add" value="${i}" ${o.mine && !o.newerHere ? 'checked' : ''}> <strong>${esc(o.name)}</strong> <span class="muted small">· ${o.files} file${o.files === 1 ? '' : 's'} · pushed by ${esc(o.byName || '?')} ${esc(when(o.at))}${o.mine ? ` · your copy here saved ${esc(when(o.hereAt))}` : ''}</span>
    ${o.newerHere ? `<div class="small" style="margin-left:24px">⚠️ <strong>Your copy here is newer.</strong> Pulling would replace newer work with the older pushed version.</div>` : ''}</label>`;
  const ok = await new Promise((resolve) => openDialog(`
    <form method="dialog" class="push-dialog">
      <h2>⬇ Pull from the team</h2>
      ${nothing ? "<p>You're up to date. Everything the team pushed is on this computer.</p>" : ''}
      ${jobs.length ? `<p class="muted">Pushed by the team, coming onto this computer:</p>
      <div class="picker-list" style="max-height:30vh;overflow:auto">${jobs.map((j) => `<div style="padding:4px 0"><strong>${esc(j.title)}</strong> <span class="muted small">· ${j.pull.length} change${j.pull.length === 1 ? '' : 's'}</span>
        <div class="muted small" style="margin-left:12px">${j.pull.slice(0, 6).map((f) => `${esc(short(f.key))} (${label[f.change]}${f.byName ? `, ${esc(f.byName)}` : ''})`).join(', ')}${j.pull.length > 6 ? `, and ${j.pull.length - 6} more` : ''}</div></div>`).join('')}</div>` : ''}
      ${gone.length ? `<p class="small" style="margin-top:10px">These shared jobs aren't on this computer anymore (renamed, moved or deleted here). Tick to bring the team's copy back:</p>
      ${gone.map((g) => `<label style="display:block;padding:4px 0"><input type="checkbox" name="restore" value="${esc(g.id)}"> <strong>${esc(g.title)}</strong></label>`).join('')}` : ''}
      ${notHere.length ? `<p class="small" style="margin-top:10px">Also on the team but not on this computer yet. Tick the ones to bring here:</p>
      <div class="picker-list" style="max-height:30vh;overflow:auto">${notHere.map(pickRow).join('')}</div>` : ''}
      <div class="dialog-actions"><button class="btn" value="cancel">${nothing ? 'Close' : 'Cancel'}</button><span class="grow"></span>${nothing ? '' : '<button class="btn primary" value="pull">Pull</button>'}</div>
    </form>`, (d) => {
    if (d.returnValue !== 'pull') return resolve(null);
    const f = new FormData($('form', d));
    resolve({ add: f.getAll('add').map((i) => notHere[Number(i)]).filter(Boolean), restore: f.getAll('restore') });
  }));
  if (!ok) return;
  try {
    // Add the ticked jobs first (nothing comes down yet), so the question below covers them too.
    for (const a of ok.add) await api(`/api/group/items/${encodeURIComponent(a.id)}/add`, { method: 'POST', json: { key: a.key, pull: false } });
    // Files you changed too: keep yours, or override them with the team's.
    const w2 = ok.add.length ? await api('/api/group/waiting') : w;
    const both = w2.items.flatMap((i) => i.pull.filter((f) => f.mineToo));
    let override = false;
    if (both.length) {
      const newer = both.filter((f) => f.newerHere);
      const list = both.slice(0, 6).map((f) => `<br>${esc(f.key.split('/').pop())}: pushed ${esc(when(f.at))}, yours saved ${esc(when(f.hereAt))}${f.newerHere ? ' <strong>(yours is newer)</strong>' : ''}`).join('');
      const take = ['override', `Pull the team's version${newer.length ? ' anyway' : ''} (mine is kept in Files › Replaced by override)`];
      const keep = ['keep', 'Keep my version of those (pull everything else)'];
      const pick = await choiceDialog(`<strong>${both.length === 1 ? esc(both[0].key.split('/').pop()) : `${both.length} files`}</strong> ${both.length === 1 ? 'is' : 'are'} different on this computer from what ${esc([...new Set(both.map((f) => f.byName))].join(' and '))} pushed.${list}${newer.length ? `<br><br>⚠️ <strong>${newer.length === both.length ? 'Your version here is newer.' : `${newer.length} of these are newer here.`}</strong> Pulling the team's version would replace newer work.` : ''}`,
        // Newer work here: keeping it is the first (default) answer.
        newer.length ? [keep, take] : [take, keep],
        `If you keep yours, pushing it later puts it beside the team's as "(${esc(state.group.me.name)}'s copy)".`);
      if (!pick) return;
      override = pick === 'override';
    }
    const r = await api('/api/group/pull', { method: 'POST', json: { override, restore: ok.restore } });
    const n = r.pulled;
    const parts = [n ? `Pulled ${n} change${n === 1 ? '' : 's'} from the team.` : r.failed.length || r.kept.length ? '' : "You're up to date."];
    if (override && n) parts.push('Your replaced versions are in Files › Replaced by override.');
    if (r.kept.length) parts.push(`Kept your version of ${r.kept.length} file${r.kept.length === 1 ? '' : 's'}.`);
    if (r.failed.length) toast(`${r.failed.length} file${r.failed.length === 1 ? '' : 's'} didn't come down yet (${r.failed[0].title}: ${r.failed[0].message})`, 'error');
    if (parts.join(' ').trim()) toast(parts.join(' ').trim());
    state.group = r.status;
    if (!$('#view-group').hidden) renderGroup();
    loadFiles();
  } catch (err) {
    toast(err.message, 'error');
  }
}

// Pick the shared cloud folder (OneDrive, Google Drive, Dropbox). Resolves to { folder } to join a group already there,
// { folder, groupName } to start one, or null.
async function groupFolderPicker(dir = '') {
  let r;
  try {
    r = await api(`/api/group/folders${dir ? `?dir=${encodeURIComponent(dir)}` : ''}`);
  } catch (err) {
    toast(err.message, 'error');
    if (dir) return groupFolderPicker('');
    return null;
  }
  return new Promise((resolve) => {
    openDialog(`
      <form method="dialog" class="folder-picker">
        <h2>Choose the shared folder</h2>
        ${r.cloud.length ? `<p class="muted small">Go to: ${r.cloud.map((d) => `<button class="linkish" value="open:${esc(d.path)}">${esc(d.app)}${r.cloud.filter((x) => x.app === d.app).length > 1 ? ` (${esc(d.kind)})` : ''}</button>`).join(' · ')}</p>` : ''}
        <p class="muted small"><code>${esc(r.at)}</code></p>
        ${r.isGroup ? '<p><strong>👥 This folder has a group in it.</strong></p>' : ''}
        <div class="picker-list">
          ${r.parent ? `<button class="picker-item" value="open:${esc(r.parent)}"><span>⬆️</span><span>Up a level</span></button>` : ''}
          ${r.folders.map((f) => `<div class="picker-row">
            <button class="picker-item grow" value="open:${esc(f.path)}"><span>${f.group ? '👥' : '📁'}</span><span>${esc(f.name)}</span></button>
            ${f.group ? `<button class="btn small primary" value="join:${esc(f.path)}">Join</button>` : ''}
          </div>`).join('') || '<div class="empty">No folders here.</div>'}
        </div>
        ${r.isGroup ? '' : `
        <label class="field"><span>Or start a new group: make a folder here called</span>
          <div class="row"><input name="newName" placeholder="Extension Hub Group"><button class="btn" value="new">Start group</button></div>
        </label>`}
        <div class="dialog-actions">
          <button class="btn" value="cancel">Cancel</button><span class="grow"></span>
          ${r.isGroup ? `<button class="btn primary" value="join:${esc(r.at)}">Join this group</button>` : ''}
        </div>
      </form>`, (d) => {
      const v = d.returnValue || '';
      if (v.startsWith('open:')) return resolve(groupFolderPicker(v.slice(5)));
      if (v.startsWith('join:')) return resolve({ folder: v.slice(5) });
      if (v === 'new') {
        const name = ($('input[name=newName]', d).value.trim() || 'Extension Hub Group').replace(/[\\/:*?"<>|]/g, '_');
        const sep = r.at.includes('\\') ? '\\' : '/';
        return resolve({ folder: r.at.replace(/[\\/]+$/, '') + sep + name, groupName: name });
      }
      resolve(null);
    });
  });
}

// Share one folder or file. Resolves true if it was shared.
async function shareDialog({ scope, path, name, type }) {
  const where = scope === 'library' ? 'Files' : extById(scope.slice(4))?.name || scope.slice(4);
  const suggested = type === 'folder' ? String(name) : String(name).replace(/\.cdjob\.json$|\.[^.]+$/, '');
  const title = await new Promise((resolve) => {
    openDialog(`
      <form method="dialog">
        <h2>Share with ${esc(state.group.group.name)}</h2>
        <p class="muted">Every computer in the group gets a copy of ${type === 'folder' ? 'this folder and everything in it' : 'this file'}. When anyone saves a change, it copies to the others by itself, and everyone sees who changed it.</p>
        <label class="field"><span>Job name</span><input name="v" value="${esc(suggested)}" autofocus></label>
        <div class="dialog-actions"><button class="btn" value="cancel" type="button" onclick="this.closest('dialog').close('cancel')">Cancel</button><button class="btn primary" value="ok">Share</button></div>
      </form>`, (d) => resolve(d.returnValue === 'ok' ? $('input', d).value.trim() : null));
  });
  if (title == null) return false;
  try {
    await api('/api/group/share', { method: 'POST', json: { scope, path, title } });
    toast(`${title || name} from ${where} is shared.`);
    await pollGroup();
    return true;
  } catch (err) {
    toast(err.message, 'error');
    return false;
  }
}

// Pick a job to share: in Files, or in an extension's own folder (Cabinet Designer keeps its jobs there).
async function sharePicker(scope = '', folder = '') {
  if (!scope) {
    const exts = state.extensions.filter((e) => !e.error);
    openDialog(`
      <form method="dialog" class="folder-picker">
        <h2>Share a job</h2>
        <p class="muted">Where is the job saved?</p>
        <div class="picker-list">
          <button class="picker-item" value="library"><span>📁</span><span>Files <span class="muted">(bids, schedules, documents)</span></span></button>
          ${exts.map((e) => `<button class="picker-item" value="ext:${esc(e.id)}"><span>${esc(e.icon)}</span><span>${esc(e.name)} <span class="muted">(its own saved jobs)</span></span></button>`).join('')}
        </div>
        <div class="dialog-actions"><button class="btn" value="cancel">Cancel</button></div>
      </form>`, (d) => {
      if (d.returnValue && d.returnValue !== 'cancel') sharePicker(d.returnValue, '');
    });
    return;
  }
  const list = await api(`/api/group/browse?scope=${encodeURIComponent(scope)}&folder=${encodeURIComponent(folder)}`).catch((err) => (toast(err.message, 'error'), []));
  const label = scope === 'library' ? 'Files' : extById(scope.slice(4))?.name || scope;
  const parts = folder ? folder.split('/') : [];
  openDialog(`
    <form method="dialog" class="folder-picker">
      <h2>Share a job from ${esc(label)}</h2>
      <nav class="crumbs"><button class="linkish" value="open:">${esc(label)}</button>${parts.map((p, i) => `<span>/</span><button class="linkish" value="open:${esc(parts.slice(0, i + 1).join('/'))}">${esc(p)}</button>`).join('')}</nav>
      <div class="picker-list">
        ${list.length ? list.map((f) => `
          <div class="picker-row">
            ${f.type === 'folder' ? `<button class="picker-item grow" value="open:${esc(f.path)}"><span>📁</span><span>${esc(f.name)}</span></button>` : `<span class="picker-item grow"><span>${fileIcon(f)}</span><span>${esc(f.name)}</span></span>`}
            ${f.shared ? '<span class="tag">Shared</span>' : `<button class="btn small" value="share:${esc(f.type)}:${esc(f.path)}">Share</button>`}
          </div>`).join('') : `<div class="empty">${folder ? 'This folder is empty.' : `${esc(label)} hasn't saved anything yet.`}</div>`}
      </div>
      <p class="muted small">Share a whole folder to share everything in it, including files added later.</p>
      <div class="dialog-actions"><button class="btn" value="back">Back</button><span class="grow"></span><button class="btn" value="cancel">Close</button></div>
    </form>`, async (d) => {
    const v = d.returnValue || '';
    if (v === 'back') return sharePicker();
    if (v.startsWith('open:')) return sharePicker(scope, v.slice(5));
    if (v.startsWith('share:')) {
      const [, type, ...rest] = v.split(':');
      const p = rest.join(':');
      if (await shareDialog({ scope, path: p, name: p.split('/').pop(), type })) renderGroup();
      else sharePicker(scope, folder);
    }
  });
}

// For extensions (Hub.group in hub-sdk.js).
async function groupStatusFor(extId) {
  const s = state.group || (await api('/api/group/status'));
  if (!s.joined) return { joined: false };
  return {
    joined: true,
    group: s.group.name,
    me: s.me.name,
    connected: s.connected,
    people: s.members.map((m) => ({ name: m.name, online: m.online, here: Boolean(extId && m.presence?.app === extId), me: m.id === s.me.id })),
    shared: s.items.filter((i) => i.scope === `ext:${extId}` || (i.extId && i.extId === extId)).map((i) => ({
      id: i.id, title: i.title, path: i.base ? `${i.base}/${i.name}` : i.name, inFiles: i.scope === 'library', live: i.live, last: i.last, imported: i.pick ? i.pick !== 'none' : true,
    })),
  };
}

async function shareFromExtension(extId, { path, title, inFiles }) {
  if (!extId) throw new Error('Unknown extension');
  const s = state.group || (await api('/api/group/status'));
  if (!s.joined) throw new Error('This computer is not in a work group. Set one up under Work group.');
  const item = await api('/api/group/share', { method: 'POST', json: { scope: inFiles ? 'library' : `ext:${extId}`, path, title } });
  await pollGroup();
  return { id: item.id, title: item.title };
}

// ---- boot -------------------------------------------------------------------

// ---- phone and tablet access -------------------------------------------------

async function phoneAccessDialog() {
  const s = await api('/api/remote/status');
  const best = s.addresses[0];
  const tailscale = s.addresses.find((a) => a.kind === 'tailscale');
  openDialog(`
    <form method="dialog" class="phone-dialog">
      <h2>Phone &amp; tablet</h2>
      <p class="muted">Open the hub on your iPhone, iPad or Android phone. It signs in with a PIN, and your files stay on this PC, so the PC and the hub need to be on.</p>
      <label class="field"><span>${s.hasPin ? 'Change PIN' : 'Choose a PIN (6 to 12 digits)'}</span>
        <div class="row"><input name="pin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="${s.hasPin ? 'PIN is set' : '6 to 12 digits'}"><button class="btn" value="pin">Save PIN</button></div>
      </label>
      <label class="toggle"><input type="checkbox" name="enabled" ${s.enabled ? 'checked' : ''} ${s.hasPin ? '' : 'disabled'}> Let my phones and tablets connect</label>
      ${s.error ? `<p class="err">${esc(s.error)}</p>` : ''}
      ${s.enabled && best ? `
        <div class="phone-connect">
          <div class="qr">${s.qr || ''}</div>
          <div>
            <p><strong>On your phone, open:</strong><br><code>${esc(best.url)}</code></p>
            ${tailscale ? '<p class="muted">This is your Tailscale address, so it works anywhere your phone has internet.</p>'
              : '<p class="muted">This works on the same Wi-Fi as this PC. To use it anywhere, install the free Tailscale app on this PC and your phone and sign in to both with the same account. A Tailscale address then shows up here.</p>'}
            <p class="muted">Scan the code with the phone camera, sign in with your PIN, then in Safari tap <strong>Share › Add to Home Screen</strong> to get an app icon.</p>
            ${s.addresses.length > 1 ? `<details><summary class="muted">Other addresses</summary>${s.addresses.slice(1).map((a) => `<div><code>${esc(a.url)}</code> <span class="muted">${a.kind === 'tailscale' ? 'Tailscale' : esc(a.name)}</span></div>`).join('')}</details>` : ''}
            <p class="muted">If Windows asks whether Extension Hub may use the network, click <strong>Allow</strong>.</p>
          </div>
        </div>` : ''}
      ${s.devices ? `<p class="muted">${s.devices} device${s.devices === 1 ? '' : 's'} signed in. <button class="btn ghost small" value="signout">Sign them all out</button></p>` : ''}
      <div class="dialog-actions"><button class="btn primary" value="close">Done</button></div>
    </form>`, async (d) => {
    try {
      if (d.returnValue === 'pin') {
        await api('/api/remote/pin', { method: 'PUT', json: { pin: $('input[name=pin]', d).value.trim() } });
        toast(s.hasPin ? 'PIN changed. Phones need to sign in again.' : 'PIN saved.');
        return phoneAccessDialog();
      }
      if (d.returnValue === 'signout') {
        await api('/api/remote/sign-out-all', { method: 'POST' });
        toast('All phones and tablets are signed out.');
      }
    } catch (err) {
      toast(err.message, 'error');
      return phoneAccessDialog();
    }
  });
  $('input[name=enabled]', $('#dialog')).onchange = async (e) => {
    try {
      await api('/api/remote/enabled', { method: 'PUT', json: { enabled: e.target.checked } });
      $('#dialog').close();
      phoneAccessDialog();
    } catch (err) {
      e.target.checked = !e.target.checked;
      toast(err.message, 'error');
    }
  };
}

// ---- boot -------------------------------------------------------------------

const info = await api('/api/info');
// The phone app (phone/) runs this page with no PC: like a remote phone, but with no PC to reach.
state.remote = info.remote || info.standalone;
$('#open-explorer').hidden = Boolean(state.remote);
document.body.classList.toggle('remote', info.remote);
document.body.classList.toggle('standalone', Boolean(info.standalone));
if (info.standalone) {
  // phone-boot.js adds the phone's own menu items. The phone joins the work group through
  // Google Drive (phone/group-drive.js).
  state.phone = true;
} else if (info.remote) {
  $('#sign-out').hidden = false;
  $('#sign-out').onclick = async (e) => {
    e.preventDefault();
    await fetch('/api/remote/logout', { method: 'POST' });
    location.href = '/login';
  };
} else {
  $('#phone-access').hidden = false;
  $('#phone-access').onclick = (e) => {
    e.preventDefault();
    document.body.classList.remove('menu-open');
    phoneAccessDialog().catch((err) => toast(err.message, 'error'));
  };
}
// Hub 0.11.9: what the hub put right by itself (a damaged settings file, job or extension brought back from a good
// copy after the computer shut off). Shown on every page until OK is pressed, so a repair is never silent.
async function showRepairs() {
  const box = $('#repairs');
  let list = [];
  try { list = await api('/api/repairs'); } catch { return; }
  box.hidden = !list.length;
  if (!list.length) return void (box.innerHTML = '');
  box.innerHTML = list.map((r) => `<div class="repair ${r.level === 'error' ? 'error' : ''}"><strong>${esc(r.what)}</strong>` +
    `<span class="muted"> · ${esc(formatDate(r.at))}</span><div>${esc(r.detail)}</div></div>`).join('') +
    '<button class="btn" id="repairs-ok">OK</button>';
  $('#repairs-ok').onclick = async () => {
    await api('/api/repairs/seen', { method: 'POST', json: { ids: list.map((r) => r.id) } }).catch((err) => toast(err.message, 'error'));
    showRepairs();
  };
}

await loadExtensions();
showRepairs();
setInterval(showRepairs, 30000);
await pollGroup();
if (!location.hash) location.hash = '#/home';
route();
setInterval(pollGroup, 5000);
// Keeps "In Cabinet Designer" fresh for the others while this window is open.
setInterval(() => groupPresence(true), 20000);
// Hub updates are installed on the PC, not from a phone.
if (!state.remote) {
  checkAppUpdate();
  setInterval(checkAppUpdate, 6 * 60 * 60 * 1000);
}
