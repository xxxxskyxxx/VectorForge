// Opening a vector file and laying its anchors again (VF.readVector + VF.simplify), without a browser.
//   node test/vec_import.js [out-dir]          (default test/out)
// 1. reads samples/01-logo/JOYCG-logo.ai (the PostScript .ai VectorForge writes)
// 2. makes a cluttered copy: every piece cut into 6 with a little wobble (about 6× the anchors)
// 3. writes that copy as a PostScript .ai and as a PDF-compatible .ai (packed streams, object stream,
//    scaled page, a form, a CMYK fill, an even-odd fill) and opens both again
// 4. cleans them and checks: far fewer anchors, and the outline stays where the clean logo's outline is
// Writes vec-messy.ai, vec-messy-pdf.ai, vec-before.svg, vec-after.svg (anchors marked) and prints the numbers.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const VF = require(path.join(__dirname, '../src/vectorizer.js'));
const OUT = process.argv[2] || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });

let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) - 0.5;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// one piece → n pieces along the same line / curve, the new points nudged by up to `wob`
function cut(p0, sg, n, wob) {
  const out = [];
  if (sg.length === 2) {
    for (let i = 1; i <= n; i++) { const p = lerp(p0, sg, i / n); out.push(i < n ? [p[0] + rnd() * wob, p[1] + rnd() * wob] : p); }
    return out;
  }
  let a = p0, b = [sg[0], sg[1]], c = [sg[2], sg[3]], d = [sg[4], sg[5]];
  for (let i = 0; i < n; i++) {
    const t = 1 / (n - i);
    if (t >= 1) { out.push([b[0], b[1], c[0], c[1], d[0], d[1]]); break; }
    const ab = lerp(a, b, t), bc = lerp(b, c, t), cd = lerp(c, d, t), abc = lerp(ab, bc, t), bcd = lerp(bc, cd, t), m = lerp(abc, bcd, t);
    const j = [rnd() * wob, rnd() * wob];
    out.push([ab[0], ab[1], abc[0] + j[0], abc[1] + j[1], m[0] + j[0], m[1] + j[1]]);
    a = [m[0] + j[0], m[1] + j[1]]; b = [bcd[0] + j[0], bcd[1] + j[1]]; c = cd;
  }
  return out;
}
function clutter(vec, n, wob) {
  return {
    width: vec.width, height: vec.height, objects: vec.objects.map((o) => ({
      color: o.color, rule: o.rule, subs: o.subs.map((s) => {
        const segs = []; let p = s.start;
        s.segs.forEach((sg) => { cut(p, sg, n, wob).forEach((x) => segs.push(x)); p = sg.slice(-2); });
        return { start: s.start.slice(), segs };
      }),
    })),
  };
}
const count = (vec) => vec.objects.reduce((a, o) => a + o.subs.reduce((b, s) => b + s.segs.length, 0), 0);

// outline as points about `step` apart
function points(P, step) {
  const pts = [P.start.slice()]; let p = P.start;
  P.segs.forEach((sg) => {
    const e = sg.slice(-2), len = sg.length === 2 ? Math.hypot(e[0] - p[0], e[1] - p[1]) : Math.hypot(sg[0] - p[0], sg[1] - p[1]) + Math.hypot(sg[2] - sg[0], sg[3] - sg[1]) + Math.hypot(e[0] - sg[2], e[1] - sg[3]);
    const n = Math.max(1, Math.ceil(len / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push(sg.length === 2 ? lerp(p, e, t) : [u * u * u * p[0] + 3 * u * u * t * sg[0] + 3 * u * t * t * sg[2] + t * t * t * e[0], u * u * u * p[1] + 3 * u * u * t * sg[1] + 3 * u * t * t * sg[3] + t * t * t * e[1]]);
    }
    p = e;
  });
  return pts;
}
// the furthest a point of A's outlines lies from B's outlines
function stray(A, B) {
  const pa = [].concat(...A.map((P) => points(P, 3))), pb = [].concat(...B.map((P) => points(P, 0.5)));
  let worst = 0;
  for (const a of pa) { let best = Infinity; for (const b of pb) { const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; if (d < best) { best = d; if (best <= worst) break; } } if (best > worst) worst = best; }
  return Math.sqrt(worst);
}
const pathsOfVec = (v) => [].concat(...v.objects.map((o) => o.subs));
const pathsOfDoc = (d) => [].concat(...d.layers.map((l) => l.paths));

function overlay(file, W, H, groups) {
  let marks = '', outline = '';
  groups.forEach((g) => {
    outline += '<path d="' + VF.pathData({ paths: g }) + '"/>';
    g.forEach((P) => [P.start].concat(P.segs.map((s) => s.slice(-2))).slice(0, -1).forEach((p, i) => {
      const s = P.segs[i], prev = P.segs[(i + P.segs.length - 1) % P.segs.length], corner = s.length === 2 && prev.length === 2;
      marks += corner ? '<rect x="' + (p[0] - 2.5) + '" y="' + (p[1] - 2.5) + '" width="5" height="5"/>' : '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.6"/>';
    }));
  });
  fs.writeFileSync(file, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '"><rect width="100%" height="100%" fill="#fff"/><g fill="none" stroke="#1473E6" stroke-width="1">' +
    outline + '</g><g fill="#fff" stroke="#E34850" stroke-width="1.2">' + marks + '</g></svg>');
}

// A PDF-compatible .ai as Illustrator lays it out, in small: packed content, most objects inside an object
// stream, the stream length in another object, a page whose box does not start at 0, the art drawn at half
// scale inside "cm", the first shape inside a form, colours as RGB, CMYK and gray, the last shape even-odd.
function toPdf(vec) {
  const n = (v) => (Math.round(v * 1000) / 1000).toString(), X0 = 50, Y0 = 30, S = 2;      // page point = art / S
  const draw = (o) => o.subs.map((s) => n(s.start[0]) + ' ' + n(vec.height - s.start[1]) + ' m\n' + s.segs.map((g) => {
    const c = []; for (let i = 0; i < g.length; i += 2) c.push(n(g[i]), n(vec.height - g[i + 1])); return c.join(' ') + (g.length === 2 ? ' l' : ' c');
  }).join('\n') + '\nh').join('\n');
  const col = (o, i) => { const [r, g, b] = o.color.map((v) => v / 255); return i === 1 && r === g && g === b ? n(r) + ' g' : n(r) + ' ' + n(g) + ' ' + n(b) + ' rg'; };
  const first = vec.objects[0], rest = vec.objects.slice(1);
  const form = col(first, 0) + '\n' + draw(first) + '\nf\n';
  let page = 'q\n' + n(1 / S) + ' 0 0 ' + n(1 / S) + ' ' + X0 + ' ' + Y0 + ' cm\n0 0 ' + n(vec.width) + ' ' + n(vec.height) + ' re W n\n/Fm0 Do\n';
  rest.forEach((o, i) => { page += 'q\n' + col(o, i + 1) + '\n' + draw(o) + '\n' + (i === rest.length - 1 ? 'f*' : 'f') + '\nQ\n'; });
  page += '1 0 0 RG\n4 w\n100 100 m 300 100 l 300 300 l S\nBT ET\nQ\n';                        // an open red line 4 wide (2 on the page), and a text object
  const zPage = zlib.deflateSync(Buffer.from(page, 'latin1')), zForm = zlib.deflateSync(Buffer.from(form, 'latin1'));
  // objects 1 (catalog), 2 (pages), 3 (page), 6 (length of 4) live inside object stream 7
  const packed = [
    [1, '<< /Type /Catalog /Pages 2 0 R >>'], [2, '<< /Type /Pages /Kids [3 0 R] /Count 1 /MediaBox [' + X0 + ' ' + Y0 + ' ' + n(X0 + vec.width / S) + ' ' + n(Y0 + vec.height / S) + '] >>'],
    [3, '<< /Type /Page /Parent 2 0 R /Contents [4 0 R] /Resources << /XObject << /Fm0 5 0 R >> >> >>'], [6, String(zPage.length)],
  ];
  let head = '', body = '';
  packed.forEach(([num, txt]) => { head += num + ' ' + body.length + ' '; body += txt + '\n'; });
  const zObj = zlib.deflateSync(Buffer.from(head + body, 'latin1'));
  const chunks = [Buffer.from('%PDF-1.6\n%\xE2\xE3\xCF\xD3\n', 'latin1')];
  const obj = (num, dict, data) => chunks.push(Buffer.from(num + ' 0 obj\n' + dict + '\nstream\n', 'latin1'), data, Buffer.from('\nendstream\nendobj\n', 'latin1'));
  obj(4, '<< /Length 6 0 R /Filter /FlateDecode >>', zPage);
  obj(5, '<< /Type /XObject /Subtype /Form /BBox [0 0 ' + n(vec.width) + ' ' + n(vec.height) + '] /Matrix [1 0 0 1 0 0] /Length ' + zForm.length + ' /Filter [/FlateDecode] >>', zForm);
  obj(7, '<< /Type /ObjStm /N ' + packed.length + ' /First ' + head.length + ' /Length ' + zObj.length + ' /Filter /FlateDecode >>', zObj);
  chunks.push(Buffer.from('startxref\n0\n%%EOF\n', 'latin1'));
  return Buffer.concat(chunks);
}

(async () => {
  const fails = [], check = (name, good, detail) => { if (!good) fails.push(name + (detail ? ' (' + detail + ')' : '')); };
  const clean = await VF.readVector(fs.readFileSync(path.join(__dirname, '../samples/01-logo/JOYCG-logo.ai')));
  const messy = clutter(clean, 6, 0.25);
  // as a PostScript .ai, through the same writer the app uses
  const asDoc = { width: messy.width, height: messy.height, layers: messy.objects.map((o, i) => ({ id: 'L' + i, name: 'L' + i, hex: '#000', color: o.color, paths: o.subs, anchors: 0, visible: true })) };
  fs.writeFileSync(path.join(OUT, 'vec-messy.ai'), VF.toAI(asDoc, 'vec-messy'));
  fs.writeFileSync(path.join(OUT, 'vec-messy-pdf.ai'), toPdf(messy));
  const fromPs = await VF.readVector(fs.readFileSync(path.join(OUT, 'vec-messy.ai')));
  const fromPdf = await VF.readVector(new Uint8Array(fs.readFileSync(path.join(OUT, 'vec-messy-pdf.ai'))));
  const opts = { tolerance: 0.6, cornerAngle: 50, despeckle: 4, shapes: true, work: 1536 };   // the logo preset
  const LIMIT = clean.width * 0.002;                             // 0.2% of the width (the copy itself wobbles by 0.25)
  const t0 = Date.now(), dPs = VF.simplify(fromPs, opts), ms = Date.now() - t0, dPdf = VF.simplify(fromPdf, opts), dClean = VF.simplify(clean, opts);
  const sPs = VF.stats(dPs), sPdf = VF.stats(dPdf), sClean = VF.stats(dClean);
  const r = {
    clean_file: { size: Math.round(clean.width) + '×' + Math.round(clean.height), shapes: clean.objects.length, anchors: clean.anchors },
    cluttered: { anchors: count(messy), read_ps: fromPs.anchors, read_pdf: fromPdf.anchors, pdf_size: Math.round(fromPdf.width) + '×' + Math.round(fromPdf.height), pdf_skipped: fromPdf.skipped },
    cleaned_ps: { layers: sPs.layers, paths: sPs.paths, anchors: sPs.anchors, kept_as_is: dPs.kept, dropped: dPs.dropped, ms },
    cleaned_pdf: { layers: sPdf.layers, paths: sPdf.paths, anchors: sPdf.anchors, kept_as_is: dPdf.kept },
    cleaned_clean_file: { anchors: sClean.anchors, kept_as_is: dClean.kept },
    stray_px: {                                                  // in the document's own units (1536 wide)
      ps_from_clean: +stray(pathsOfDoc(dPs), pathsOfVec(clean)).toFixed(2), clean_from_ps: +stray(pathsOfVec(clean), pathsOfDoc(dPs)).toFixed(2),
      pdf_from_clean: +stray(pathsOfDoc(dPdf).slice(0, -1).map((P) => ({ start: P.start.map((v) => v * 2), segs: P.segs.map((s) => s.map((v) => v * 2)) })), pathsOfVec(clean)).toFixed(2),
    },
  };
  overlay(path.join(OUT, 'vec-before.svg'), messy.width, messy.height, messy.objects.map((o) => o.subs));
  overlay(path.join(OUT, 'vec-after.svg'), dPs.width, dPs.height, dPs.layers.map((l) => l.paths));
  check('reads every anchor of the PostScript .ai', fromPs.anchors === count(messy), fromPs.anchors + ' of ' + count(messy));
  const pdfLine = fromPdf.objects[fromPdf.objects.length - 1], lineLayer = dPdf.layers[dPdf.layers.length - 1];
  check('reads every anchor of the PDF .ai', fromPdf.anchors === count(messy) + 3, fromPdf.anchors + ' of ' + (count(messy) + 3));
  check('PDF line: red, 2 wide, open, 3 points before and after', pdfLine.stroke === 2 && pdfLine.color.join() === '255,0,0' && !pdfLine.subs[0].closed && lineLayer.stroke === 2 && lineLayer.paths[0].open && lineLayer.anchors === 3 && /stroke="#FF0000" stroke-width="2" d="M[^Z]*"/.test(VF.toSVG(dPdf)), JSON.stringify(lineLayer));
  const back = await VF.readVector(Buffer.from(VF.toAI(dPdf, 'x'), 'latin1')), backLine = back.objects[back.objects.length - 1];
  check('saved .ai opens again with the line', back.objects.length === fromPdf.objects.length && backLine.stroke === 2 && !backLine.subs[0].closed && backLine.color.join() === '255,0,0', back.objects.length + ' objects');
  check('PDF page size', Math.abs(fromPdf.width - messy.width / 2) < 0.01 && Math.abs(fromPdf.height - messy.height / 2) < 0.01);
  check('PDF reports the text it left out', fromPdf.skipped.text === 1);
  check('same colours from both files', JSON.stringify(fromPs.objects.map((o) => o.color)) === JSON.stringify(fromPdf.objects.slice(0, -1).map((o) => o.color)));
  check('anchors come back down', sPs.anchors <= clean.anchors * 1.15 && sPdf.anchors - 3 <= clean.anchors * 1.15, sPs.anchors + ' / ' + sPdf.anchors + ' against ' + clean.anchors);
  check('no path dropped', sPs.paths === pathsOfVec(clean).length && sPdf.paths === sPs.paths + 1, sPs.paths + ' / ' + sPdf.paths);
  check('shape kept', r.stray_px.ps_from_clean <= LIMIT && r.stray_px.clean_from_ps <= LIMIT && r.stray_px.pdf_from_clean <= LIMIT, JSON.stringify(r.stray_px));
  check('a clean file stays clean', sClean.anchors <= clean.anchors * 1.05, sClean.anchors + ' against ' + clean.anchors);
  // small bumps: a smooth line with a 2-unit zigzag in the middle, and a square that must keep its corners
  const zig = { start: [0, 500], segs: [[100, 440, 250, 420, 400, 420], [405, 418], [410, 422], [415, 418], [420, 422], [425, 420], [600, 420, 800, 450, 1000, 520]], closed: false };
  const box = { start: [100, 600], segs: [[900, 600], [900, 900], [100, 900]], closed: true };
  const bv = { width: 1000, height: 1000, objects: [{ color: [0, 0, 0], rule: 'nz', stroke: 2, subs: [zig] }, { color: [0, 0, 0], rule: 'nz', stroke: 2, subs: [box] }], anchors: 12, skipped: {} };
  const bOff = VF.simplify(bv, { work: 1000, tolerance: 0.8, cornerAngle: 60, despeckle: 0 }), bOn = VF.simplify(bv, { work: 1000, tolerance: 0.8, cornerAngle: 60, despeckle: 0, bump: 3 });
  const segsOf = (d) => [].concat(...d.layers.map((l) => l.paths.map((p) => p.segs.length))).sort((a, b) => a - b).join();
  r.bump = { off: segsOf(bOff), on: segsOf(bOn) };
  check('bumps stay when the option is off', +segsOf(bOff).split(',')[1] >= 5 && segsOf(bOff).split(',')[0] === '4', r.bump.off);
  check('bumps are ironed out, corners kept', segsOf(bOn) === '2,4' || segsOf(bOn) === '3,4', r.bump.on);
  r.failed = fails;
  console.log(JSON.stringify(r, null, 1));
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
