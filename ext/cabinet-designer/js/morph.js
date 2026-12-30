// Updating the screen in place, so editing something does not make it flash.
// setHTML(el, html) changes only the parts of el that differ from html: unchanged buttons, fields,
// pictures and drawings stay the very same elements. Pictures do not load again, the field you are
// typing in keeps its cursor, hover and scroll stay put, and the browser repaints only what moved.
// Use it instead of el.innerHTML = html for anything that is drawn again after each edit.
'use strict';
const MORPH_SVG = 'http://www.w3.org/2000/svg';
// Parses html in el's own context (an <svg> parses as SVG, a <select> takes options).
function morphParse(el, html) {
  const t = el.namespaceURI === MORPH_SVG ? document.createElementNS(MORPH_SVG, el.localName) : document.createElement(el.localName === 'select' ? 'select' : 'div');
  t.innerHTML = html; return t;
}
const morphSame = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && (a.nodeType !== 1 || (a.getAttribute('id') || '') === (b.getAttribute('id') || ''));
function morphAttrs(a, b) {
  for (let i = a.attributes.length - 1; i >= 0; i--) { const n = a.attributes[i]; if (!b.hasAttributeNS(n.namespaceURI, n.localName)) a.removeAttributeNS(n.namespaceURI, n.localName); }
  for (const n of b.attributes) if (a.getAttributeNS(n.namespaceURI, n.localName) !== n.value) a.setAttributeNS(n.namespaceURI, n.name, n.value);
}
function morphNode(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  morphAttrs(a, b);
  // A live drawing (like the editor's 3D view) owns its insides: only its attributes change.
  if (a.hasAttribute('data-morph-keep')) return;
  const tag = a.localName, focused = a === document.activeElement, pick = tag === 'select' ? morphPickOf(b) : -1;
  if (tag === 'textarea') { if (!focused && a.value !== b.value) a.value = b.value; return; }
  morphKids(a, b);
  // Fields show what the new screen says, except the one being typed in.
  if (tag === 'input' && !focused) {
    if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
    else if (a.type !== 'file' && a.value !== (b.getAttribute('value') ?? '')) a.value = b.getAttribute('value') ?? '';
  }
  if (tag === 'select' && !focused) morphPick(a, pick);
}
// A list shows the choice marked selected in the new screen (the first one when none is). The index is taken from the
// new screen before it is morphed in: options that are new get moved out of it into the list (0.64.235: a job opened on
// its last room showed room 1 in the room picker, so picking room 1 or the last room did nothing).
function morphPickOf(b) { return [...b.querySelectorAll('option')].findIndex(o => o.hasAttribute('selected')); }
function morphPick(a, i) { a.selectedIndex = i < 0 ? (a.options.length ? 0 : -1) : i; }
function morphKids(a, b) {
  const want = [...b.childNodes];
  let cur = a.firstChild;
  for (const n of want) {
    if (cur && morphSame(cur, n)) { morphNode(cur, n); cur = cur.nextSibling; continue; }
    // A keyed element (with an id) that moved further down: bring it up instead of making a new one.
    const id = n.nodeType === 1 && n.getAttribute('id');
    const far = id && [...a.children].find(x => x.getAttribute('id') === id && x.localName === n.localName);
    if (far) { a.insertBefore(far, cur); morphNode(far, n); continue; }
    a.insertBefore(n, cur);
  }
  while (cur) { const nx = cur.nextSibling; a.removeChild(cur); cur = nx; }
}
// html can be a string or an element whose children are the new content.
function setHTML(el, html) {
  if (!el) return;
  const t = typeof html === 'string' ? morphParse(el, html) : html;
  // 0.64.235: which option is marked selected is read before morphKids, which moves new options out of t.
  const pick = el.localName === 'select' ? morphPickOf(t) : -1;
  morphKids(el, t);
  if (el.localName === 'select' && el !== document.activeElement) morphPick(el, pick);
}

// Wood and other picture textures in the 2D drawings: each pattern is made once here and every
// drawing points at it, so redrawing a drawing never loads its pictures again (which flashed them white).
function texPatterns(list) {
  let box = document.getElementById('texpats');
  if (!box) {
    box = document.createElementNS(MORPH_SVG, 'svg'); box.id = 'texpats'; box.setAttribute('aria-hidden', 'true');
    // Not display:none: patterns inside a hidden svg do not paint in some browsers.
    box.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none');
    box.innerHTML = '<defs></defs>'; document.body.prepend(box);
  }
  const defs = box.firstChild;
  list.forEach(([id, href, k, rot]) => {
    let p = document.getElementById(id);
    if (p && p.parentNode !== defs) p = null;
    // 0.64.58 (Ayden 2026-11-30: "the texture is roughly cut in half and looks odd"): the picture is mirrored at each repeat
    // (bookmatched, like the 3D view), so a small or uneven photo never shows a hard seam: a 2k tile of four flipped copies.
    // 0.64.754 (Ayden 2026-12-30, Face tab: "there are some strange lines in this grain look?"): two causes of the thin light
    // lines where the copies meet (k in from the tile's corner). (1) The copies met edge to edge, so the screen pixel on each
    // seam was only partly covered by each and the white behind showed through: each copy now runs a hair (e) past its
    // inside seams, under or over the next. (2) Many wood photos have a lighter row of pixels on an edge, and bookmatching
    // puts two of them side by side: each copy now leaves off the picture's outer 1% (the viewBox crop; a 340 px photo's 3 edge pixels), so its edge row
    // never shows. Both scale the picture by about 2%, which doesn't show; the 3D view and print use the same patterns.
    const E = 0.01, e = Math.max(0.05, k * 0.004), ver = `${k}|${e}|${E}`;
    if (!p || p.dataset.ver === undefined) {
      if (p) p.remove();
      p = document.createElementNS(MORPH_SVG, 'pattern'); p.id = id; p.setAttribute('patternUnits', 'userSpaceOnUse');
      p.innerHTML = `<g><svg viewBox="${E} ${E} ${1 - 2 * E} ${1 - 2 * E}" preserveAspectRatio="none" overflow="hidden"><image width="1" height="1" preserveAspectRatio="none"/></svg></g>`.repeat(4);
      p.dataset.ver = ''; defs.appendChild(p);
    }
    const ims = [...p.querySelectorAll('image')];
    if (p.dataset.ver !== ver) {
      p.setAttribute('width', 2 * k); p.setAttribute('height', 2 * k); p.dataset.ver = ver;
      const tf = ['', `translate(${2 * k},0) scale(-1,1)`, `translate(0,${2 * k}) scale(1,-1)`, `translate(${2 * k},${2 * k}) scale(-1,-1)`];
      [...p.children].forEach((g, i) => { const sv = g.firstChild; sv.setAttribute('width', k + e); sv.setAttribute('height', k + e); if (tf[i]) g.setAttribute('transform', tf[i]); else g.removeAttribute('transform'); });
    }
    ims.forEach(im => { if (im.getAttribute('href') !== href) im.setAttribute('href', href); });
    // 0.64.45: the same picture turned a quarter, for grain running across (door rails).
    if (rot && p.getAttribute('patternTransform') !== 'rotate(90)') p.setAttribute('patternTransform', 'rotate(90)');
  });
}
