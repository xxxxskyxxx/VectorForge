// Engine check without a browser: trace an image with src/vectorizer.js and write the results.
//   python3 test/to_rgba.py samples/01-logo/JOYCG-source.jpg /tmp/logo.rgba 1536   → prints "W H"
//   node test/run.js /tmp/logo.rgba W H test/out/logo [preset]
// Writes <out>.svg, <out>.ai and <out>-anchors.svg (every anchor marked: square = corner,
// circle = smooth), and prints layers / paths / anchors. preset: illust (default), logo, photo —
// the same numbers as the app's presets. Env SHAPES=0 turns "Keep shapes" off.
'use strict';
const fs = require('fs');
const path = require('path');
const VF = require(path.join(__dirname, '../src/vectorizer.js'));

const [file, W, H, out, preset = 'illust'] = process.argv.slice(2);
if (!file || !W || !H || !out) {
  console.error('usage: node test/run.js <image.rgba> <width> <height> <out-prefix> [illust|logo|photo]');
  process.exit(2);
}
const PRESETS = {
  illust: { colors: 14, tolerance: 0.8, cornerAngle: 60, despeckle: 8, blur: 0 },
  logo: { colors: 6, tolerance: 0.6, cornerAngle: 50, despeckle: 4, blur: 0 },
  photo: { colors: 24, tolerance: 1.4, cornerAngle: 70, despeckle: 40, blur: 2 },
};
const w = +W, h = +H, data = new Uint8ClampedArray(fs.readFileSync(file));
if (data.length !== w * h * 4) throw new Error('size mismatch: ' + data.length + ' bytes for ' + w + '×' + h);
const opts = Object.assign({ mode: 'stacked', scale: 1, shapes: process.env.SHAPES !== '0' }, PRESETS[preset]);
const t0 = Date.now();
const doc = VF.vectorize({ data, width: w, height: h }, opts);
const ms = Date.now() - t0;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out + '.svg', VF.toSVG(doc));
fs.writeFileSync(out + '.ai', VF.toAI(doc, path.basename(out)));

// anchor overlay: outlines plus a mark on every anchor
let marks = '';
doc.layers.forEach((l) => l.paths.forEach((P) => {
  const pts = [P.start].concat(P.segs.map((s) => s.slice(-2)));
  pts.forEach((p, i) => {
    const s = P.segs[i] || P.segs[0], corner = !s || s.length === 2;
    marks += corner ? '<rect x="' + (p[0] - 2.5) + '" y="' + (p[1] - 2.5) + '" width="5" height="5"/>' : '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="2.6"/>';
  });
}));
const outline = doc.layers.map((l) => '<path d="' + VF.pathData(l) + '"/>').join('');
fs.writeFileSync(out + '-anchors.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + doc.width + ' ' + doc.height + '" width="' + doc.width + '" height="' + doc.height +
  '"><rect width="100%" height="100%" fill="#fff"/><g fill="none" stroke="#1473E6" stroke-width="1">' + outline + '</g><g fill="#fff" stroke="#E34850" stroke-width="1.2">' + marks + '</g></svg>');
const st = VF.stats(doc);
console.log(JSON.stringify({ preset, size: w + '×' + h, layers: st.layers, paths: st.paths, anchors: st.anchors, ms }));
