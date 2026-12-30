/* 0.64.748 Save PDF makes small PDFs (Ayden 2026-12-29: "apparently quickbooks has a 20MB limit"; Argyle's Visual
   presentation was 686 MB, Covered Bridge's 86 MB).
   Root cause, measured on Covered Bridge's presentation: the PDF maker (Chromium's Skia) keeps every picture it has to
   draw itself without any loss, as raw pixels zipped (Flate), and never stores one picture once when it is used twice.
   Two kinds of pictures come out that way:
   - 3D pictures that come in as PNG (Blender and Photo renders): 4 to 6 MB each where a JPEG of the same picture is a
     few hundred KB (the plain 3D pictures, already JPEG, go in as they are: 0.2 to 0.4 MB each);
   - every wood, paint, tile or stone fill on the drawings: Skia can't write an SVG pattern as a PDF pattern, so it paints
     the whole filled area into a picture at about 150 dpi, once per shape, the same picture again and again
     (Covered Bridge: 288 such pictures, 82 different, 80 MB of its 86).
   The lines, words and numbers of the drawings are drawn as lines and text (vector) and stay sharp at any zoom; only
   these pictures are touched. Every picture Skia stored as raw colour pixels is stored as a JPEG at quality 0.85 instead
   (looks the same on a screen and on paper), and a picture stored more than once is stored once. Masks (the see-through
   part of a picture) stay lossless.
   It works on the PDF's bytes, so a 600 MB file is never one string. A PDF it doesn't fully understand (not a plain
   Skia PDF: an xref stream, an update section, encryption) comes back untouched, and so does any picture it can't read. */
const PDFSHRINK_Q = 0.85;
const pdfS = (u, a = 0, b = u.length) => { let s = ''; for (let i = a; i < b; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, Math.min(b, i + 8192))); return s; };
const pdfB = s => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
// Where the word w starts at or after i (before end), or -1.
function pdfFind(u, w, i, end = u.length) {
  const c0 = w.charCodeAt(0), n = w.length;
  for (let p = u.indexOf(c0, i); p >= 0 && p + n <= end; p = u.indexOf(c0, p + 1)) {
    let k = 1; while (k < n && u[p + k] === w.charCodeAt(k)) k++;
    if (k === n) return p;
  }
  return -1;
}
function pdfFindLast(u, w) {
  for (let p = u.length - w.length; p >= 0; p--) { let k = 0; while (k < w.length && u[p + k] === w.charCodeAt(k)) k++; if (k === w.length) return p; }
  return -1;
}
// The end of the dictionary that starts at i ("<<"): strings, hex strings and nested dictionaries are skipped, so a ">>"
// inside a string doesn't end it. -1 when it doesn't end.
function pdfDictEnd(u, i) {
  let d = 0;
  for (; i < u.length; i++) {
    const c = u[i];
    if (c === 40) { let n = 0; for (; i < u.length; i++) { if (u[i] === 92) { i++; continue; } if (u[i] === 40) n++; else if (u[i] === 41 && --n === 0) break; } continue; }
    if (c === 60 && u[i + 1] === 60) { d++; i++; continue; }
    if (c === 62 && u[i + 1] === 62) { i++; if (--d === 0) return i + 1; continue; }
    if (c === 60) { while (i < u.length && u[i] !== 62) i++; continue; }
  }
  return -1;
}
async function pdfInflate(data) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}
// Raw RGB pixels (or a JPEG's bytes: jpg) as a JPEG at quality q, at most maxPx on the long side. -> { bytes, w, h }
async function pdfJpeg(src, w, h, q, maxPx, jpg) {
  let c = new OffscreenCanvas(w, h), x = c.getContext('2d');
  if (jpg) { const bm = await createImageBitmap(new Blob([src], { type: 'image/jpeg' })); x.drawImage(bm, 0, 0, w, h); bm.close(); }
  else {
    const im = x.createImageData(w, h), d = im.data;
    for (let i = 0, j = 0, k = 0, n = w * h; i < n; i++, j += 3, k += 4) { d[k] = src[j]; d[k + 1] = src[j + 1]; d[k + 2] = src[j + 2]; d[k + 3] = 255; }
    x.putImageData(im, 0, 0);
  }
  const s = maxPx && Math.max(w, h) > maxPx ? maxPx / Math.max(w, h) : 1;
  if (s < 1) {
    const W = Math.max(1, Math.round(w * s)), H = Math.max(1, Math.round(h * s)), c2 = new OffscreenCanvas(W, H), x2 = c2.getContext('2d');
    x2.imageSmoothingQuality = 'high'; x2.drawImage(c, 0, 0, W, H); c = c2; w = W; h = H;
  }
  return { bytes: new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: q })).arrayBuffer()), w, h };
}
async function pdfHash(...parts) {
  const h = await crypto.subtle.digest('SHA-256', await new Blob(parts).arrayBuffer());
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// pdfShrink(blob, { quality, onStep(done, of) }) -> { blob, before, after, pictures, same }: pictures = made JPEG,
// same = copies dropped. Never throws: on any problem the PDF comes back as it was (after === before).
async function pdfShrink(blob, o = {}) {
  const before = blob.size;
  try {
    const r = await pdfShrinkRun(new Uint8Array(await blob.arrayBuffer()), o);
    return r ? { ...r, before, after: r.blob.size } : { blob, before, after: before, pictures: 0, same: 0 };
  } catch (e) { console.warn('pdfShrink: PDF left as it was:', e); return { blob, before, after: before, pictures: 0, same: 0 }; }
}
// The email copy (QuickBooks takes 20 MB): smaller pictures, step by step, until it fits. null when even the last step
// doesn't (a PDF that big is mostly drawings, not pictures).
const PDF_EMAIL_MAX = 19e6; // QuickBooks and most email take 20 MB; a little room under it
const PDF_EMAIL_STEPS = [{ quality: 0.75, maxPx: 2000 }, { quality: 0.65, maxPx: 1600 }, { quality: 0.55, maxPx: 1200 }];
async function pdfEmailCopy(blob, limit, onStep) {
  for (const [i, st] of PDF_EMAIL_STEPS.entries()) {
    if (onStep) onStep(i + 1, PDF_EMAIL_STEPS.length);
    const r = await pdfShrink(blob, { ...st, recode: true });
    if (r.after <= limit) return r;
  }
  return null;
}
async function pdfShrinkRun(u, o) {
  const q = o.quality || PDFSHRINK_Q;
  // The one xref table at the end (Skia writes a plain table and no update sections).
  const sx = pdfFindLast(u, 'startxref'); if (sx < 0) return null;
  const xo = parseInt(pdfS(u, sx + 9, sx + 40).trim(), 10);
  if (!(xo > 0) || pdfS(u, xo, xo + 4) !== 'xref') return null;
  const tr = pdfFind(u, 'trailer', xo); if (tr < 0) return null;
  const t0 = pdfFind(u, '<<', tr), t1 = pdfDictEnd(u, t0); if (t0 < 0 || t1 < 0) return null;
  const trailer = pdfS(u, t0, t1);
  if (/\/(Prev|XRefStm|Encrypt)\b/.test(trailer)) return null;
  const size = +(trailer.match(/\/Size\s+(\d+)/) || [])[1]; if (!(size > 0)) return null;
  const tok = pdfS(u, xo + 4, tr).trim().split(/\s+/), offs = new Map();
  for (let i = 0; i < tok.length;) {
    const first = +tok[i], cnt = +tok[i + 1]; i += 2;
    if (!Number.isInteger(first) || !Number.isInteger(cnt)) return null;
    for (let k = 0; k < cnt; k++, i += 3) if (tok[i + 2] === 'n') offs.set(first + k, +tok[i]);
  }
  // Every object: where it starts and ends, its dictionary text, and where its stream's bytes are.
  const objs = [];
  for (const [num, at] of offs) {
    const head = pdfS(u, at, at + 40).match(/^(\d+)\s+(\d+)\s+obj\b/);
    if (!head || +head[1] !== num) return null;
    const bodyAt = at + head[0].length, end = pdfFind(u, 'endobj', bodyAt); if (end < 0) return null;
    const ob = { num, at, end: end + 6, gen: +head[2] };
    let p = bodyAt; while (p < end && /\s/.test(String.fromCharCode(u[p]))) p++;
    if (u[p] === 60 && u[p + 1] === 60) {
      const de = pdfDictEnd(u, p); if (de < 0) return null;
      let s = de; while (s < end && /\s/.test(String.fromCharCode(u[s]))) s++;
      if (pdfS(u, s, s + 6) === 'stream') {
        ob.dict = pdfS(u, p, de);
        let d0 = s + 6; if (u[d0] === 13) d0++; if (u[d0] === 10) d0++;
        const lm = ob.dict.match(/\/Length\s+(\d+)(\s+\d+\s+R)?/); if (!lm || lm[2]) return null;
        ob.data = [d0, d0 + +lm[1]];
        // A stream's endobj comes after its bytes (the bytes may hold the letters "endobj").
        const e2 = pdfFind(u, 'endobj', ob.data[1]); if (e2 < 0) return null; ob.end = e2 + 6;
      }
    }
    objs.push(ob);
  }
  objs.sort((a, b) => a.at - b.at);
  // 1) Raw colour pictures become JPEG. For the email copy (o.recode) the JPEGs already in it are made again too, and
  // o.maxPx caps the long side of every picture.
  const byNum = new Map(objs.map(ob => [ob.num, ob]));
  const txtOf = ref => { const ob = byNum.get(+ref); return ob ? (ob.dict || pdfS(u, ob.at, Math.min(ob.end, ob.at + 400))) : ''; };
  const rgb = d => {
    const cs = (d.match(/\/ColorSpace\s*(\/\w+|\[[^\]]*\]|\d+\s+0\s+R)/) || [])[1] || '';
    if (cs === '/DeviceRGB') return true;
    const arr = /^\d/.test(cs) ? txtOf(cs) : cs, icc = arr.match(/\/ICCBased\s+(\d+)\s+0\s+R/);
    return !!icc && /\/N\s+3\b/.test(txtOf(icc[1]));
  };
  const pics = objs.filter(ob => ob.dict && /\/Subtype\s*\/Image\b/.test(ob.dict));
  let made = 0, n = 0;
  for (const ob of pics) {
    if (o.onStep) o.onStep(++n, pics.length);
    const d = ob.dict, flate = /\/Filter\s*\/FlateDecode\b/.test(d), dct = /\/Filter\s*\/DCTDecode\b/.test(d);
    if (!(flate || (dct && o.recode)) || /\/(DecodeParms|Decode|ImageMask|Mask)\b/.test(d) || !/\/BitsPerComponent\s+8\b/.test(d)) continue;
    const w = +(d.match(/\/Width\s+(\d+)/) || [])[1], h = +(d.match(/\/Height\s+(\d+)/) || [])[1];
    if (!(w * h >= 4096)) continue;
    const old = u.subarray(ob.data[0], ob.data[1]);
    let j = null;
    try {
      if (flate) { const raw = await pdfInflate(old); if (raw.length === w * h * 3) j = await pdfJpeg(raw, w, h, q, o.maxPx); }
      else if (rgb(d)) j = await pdfJpeg(old, w, h, q, o.maxPx, true);
    } catch (_) { j = null; }
    if (!j || j.bytes.length > old.length * (flate ? 0.8 : 0.9)) continue;
    ob.dict = d.replace(/\/Filter\s*\/FlateDecode/, '/Filter /DCTDecode').replace(/\/Width\s+\d+/, '/Width ' + j.w).replace(/\/Height\s+\d+/, '/Height ' + j.h);
    ob.bytes = j.bytes; made++;
  }
  // 2) The same picture stored more than once is stored once: pictures alike in their dictionary and bytes point to the
  // first one. Masks go first, so pictures that differ only in which copy of a mask they use come out alike after.
  const same = new Map();
  const canon = s => s.replace(/(\d+)\s+0\s+R\b/g, (m, k) => (same.has(+k) ? same.get(+k) + ' 0 R' : m));
  const bytesOf = ob => ob.bytes || u.subarray(ob.data[0], ob.data[1]);
  for (let pass = 0; pass < 4; pass++) {
    const seen = new Map(); let more = 0;
    for (const ob of pics) {
      if (same.has(ob.num)) continue;
      const key = await pdfHash(canon(ob.dict).replace(/\/Length\s+\d+/, ''), '\n', bytesOf(ob));
      if (seen.has(key)) { same.set(ob.num, seen.get(key)); more++; } else seen.set(key, ob.num);
    }
    if (!more) break;
  }
  if (!made && !same.size) return null;
  // 3) The PDF written again: the same objects in the same order, the copies left out, refs to a copy pointing to the
  // one kept, and a new xref table.
  const parts = [u.subarray(0, objs[0].at)], at = new Map(); let pos = objs[0].at;
  const put = x => { parts.push(x); pos += x.length; };
  for (const ob of objs) {
    if (same.has(ob.num)) continue;
    at.set(ob.num, pos);
    if (ob.dict) {
      const data = bytesOf(ob), dict = canon(ob.dict).replace(/\/Length\s+\d+/, '/Length ' + data.length);
      put(pdfB(`${ob.num} ${ob.gen} obj\n${dict} stream\n`)); put(data); put(pdfB('\nendstream\nendobj\n'));
    } else {
      const txt = pdfS(u, ob.at, ob.end);
      put(pdfB((same.size && /\d\s+0\s+R/.test(txt) ? canon(txt) : txt) + '\n'));
    }
  }
  const xref = pos, rows = ['xref', `0 ${size}`, '0000000000 65535 f '];
  for (let k = 1; k < size; k++) rows.push(at.has(k) ? String(at.get(k)).padStart(10, '0') + ' 00000 n ' : '0000000000 65535 f ');
  put(pdfB(rows.join('\n') + `\ntrailer\n${trailer}\nstartxref\n${xref}\n%%EOF\n`));
  return { blob: new Blob(parts, { type: 'application/pdf' }), pictures: made, same: same.size };
}
