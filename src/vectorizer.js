/*! VectorForge engine — raster image → layered Bezier paths → SVG / AI / PDF / EPS.
 *  Runs unchanged in a browser, a Web Worker, an Adobe CEP panel and Node. No dependencies. */
(function (root) {
  'use strict';
  var VF = {};

  /* ------------------------------------------------------------------ helpers */
  function hex2(n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16).toUpperCase(); }
  function hexOf(c) { return hex2(c[0]) + hex2(c[1]) + hex2(c[2]); }
  function num(v) { var s = (Math.round(v * 100) / 100).toString(); return s === '-0' ? '0' : s; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ------------------------------------------------------------------ blur */
  function boxBlur(src, w, h, r) {
    if (r <= 0) return src;
    var out = new Uint8ClampedArray(src.length), tmp = new Uint8ClampedArray(src.length);
    var x, y, c, k, acc, cnt, i;
    for (y = 0; y < h; y++) for (c = 0; c < 4; c++) {
      acc = 0; cnt = 0;
      for (k = -r; k <= r; k++) if (k >= 0 && k < w) { acc += src[(y * w + k) * 4 + c]; cnt++; }
      for (x = 0; x < w; x++) {
        tmp[(y * w + x) * 4 + c] = acc / cnt;
        i = x - r; if (i >= 0) { acc -= src[(y * w + i) * 4 + c]; cnt--; }
        i = x + r + 1; if (i < w) { acc += src[(y * w + i) * 4 + c]; cnt++; }
      }
    }
    for (x = 0; x < w; x++) for (c = 0; c < 4; c++) {
      acc = 0; cnt = 0;
      for (k = -r; k <= r; k++) if (k >= 0 && k < h) { acc += tmp[(k * w + x) * 4 + c]; cnt++; }
      for (y = 0; y < h; y++) {
        out[(y * w + x) * 4 + c] = acc / cnt;
        i = y - r; if (i >= 0) { acc -= tmp[(i * w + x) * 4 + c]; cnt--; }
        i = y + r + 1; if (i < h) { acc += tmp[(i * w + x) * 4 + c]; cnt++; }
      }
    }
    return out;
  }

  /* ------------------------------------------------------------------ quantize
   * 5-bit histogram → median cut → k-means refinement. Index 255 = transparent. */
  VF.quantize = function (data, w, h, nColors) {
    var n = w * h, BINS = 32768, i, b, p;
    var cnt = new Float64Array(BINS), sr = new Float64Array(BINS), sg = new Float64Array(BINS), sb = new Float64Array(BINS);
    var binOf = new Uint16Array(n), transparent = new Uint8Array(n);
    for (i = 0; i < n; i++) {
      p = i * 4;
      if (data[p + 3] < 128) { transparent[i] = 1; continue; }
      b = ((data[p] >> 3) << 10) | ((data[p + 1] >> 3) << 5) | (data[p + 2] >> 3);
      binOf[i] = b; cnt[b]++; sr[b] += data[p]; sg[b] += data[p + 1]; sb[b] += data[p + 2];
    }
    var used = [];
    for (b = 0; b < BINS; b++) if (cnt[b] > 0) used.push(b);
    if (!used.length) return { palette: [], idx: new Uint8Array(n).fill(255) };
    var br = new Float64Array(BINS), bg = new Float64Array(BINS), bb = new Float64Array(BINS);
    for (i = 0; i < used.length; i++) { b = used[i]; br[b] = sr[b] / cnt[b]; bg[b] = sg[b] / cnt[b]; bb[b] = sb[b] / cnt[b]; }

    nColors = Math.max(1, Math.min(64, nColors | 0));
    var minCount = Math.max(2, n / 60000);
    // seed with the most distinct colours first, so a small but different region keeps its own colour
    var cen = [], K, k, j, dmin = new Float64Array(BINS).fill(Infinity), first = used[0];
    for (i = 0; i < used.length; i++) if (cnt[used[i]] > cnt[first]) first = used[i];
    cen.push([br[first], bg[first], bb[first]]);
    while (cen.length < nColors) {
      var lc = cen[cen.length - 1], bestB = -1, bestS = 0;
      for (i = 0; i < used.length; i++) {
        b = used[i]; var er = br[b] - lc[0], eg = bg[b] - lc[1], eb = bb[b] - lc[2], dq = 2 * er * er + 4 * eg * eg + 3 * eb * eb;
        if (dq < dmin[b]) dmin[b] = dq;
        var sc = dmin[b] * Math.sqrt(cnt[b]);
        if (dmin[b] > 260 && cnt[b] >= minCount && sc > bestS) { bestS = sc; bestB = b; }
      }
      if (bestB < 0) break;
      cen.push([br[bestB], bg[bestB], bb[bestB]]);
    }
    K = cen.length; void j; void K; void k;
    var lut = new Uint8Array(BINS);
    function assign() {
      for (var u = 0; u < used.length; u++) {
        var q = used[u], bd = Infinity, bk = 0;
        for (var kk = 0; kk < cen.length; kk++) {
          var dr = br[q] - cen[kk][0], dg = bg[q] - cen[kk][1], db = bb[q] - cen[kk][2];
          var d = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
          if (d < bd) { bd = d; bk = kk; }
        }
        lut[q] = bk;
      }
    }
    for (var it = 0; it < 8; it++) {
      assign();
      var S = [];
      for (k = 0; k < cen.length; k++) S.push([0, 0, 0, 0]);
      for (i = 0; i < used.length; i++) { b = used[i]; k = lut[b]; S[k][0] += sr[b]; S[k][1] += sg[b]; S[k][2] += sb[b]; S[k][3] += cnt[b]; }
      for (k = 0; k < cen.length; k++) if (S[k][3] > 0) cen[k] = [S[k][0] / S[k][3], S[k][1] / S[k][3], S[k][2] / S[k][3]];
    }
    assign();
    var idx = new Uint8Array(n);
    for (i = 0; i < n; i++) idx[i] = transparent[i] ? 255 : lut[binOf[i]];
    var palette = [];
    for (k = 0; k < cen.length; k++) palette.push([Math.round(cen[k][0]), Math.round(cen[k][1]), Math.round(cen[k][2])]);
    return { palette: palette, idx: idx };
  };

  /* ------------------------------------------------------------------ anti-alias bands
   * A thin strip whose colour is a blend of the two colours beside it is the soft edge between
   * them, not a shape. Its pixels go to whichever side they resemble, so the edge stays in place. */
  VF.cleanBands = function (idx, data, w, h, palette) {
    var n = w * h, seen = new Uint8Array(n), q = new Int32Array(n), votes = new Int32Array(256), i, head, tail, p, c, x, y, t, changed = 0;
    for (i = 0; i < n; i++) {
      if (seen[i]) continue;
      c = idx[i]; head = 0; tail = 0; q[tail++] = i; seen[i] = 1;
      while (head < tail) {
        p = q[head++]; x = p % w; y = (p - x) / w;
        if (x > 0 && !seen[p - 1] && idx[p - 1] === c) { seen[p - 1] = 1; q[tail++] = p - 1; }
        if (x < w - 1 && !seen[p + 1] && idx[p + 1] === c) { seen[p + 1] = 1; q[tail++] = p + 1; }
        if (y > 0 && !seen[p - w] && idx[p - w] === c) { seen[p - w] = 1; q[tail++] = p - w; }
        if (y < h - 1 && !seen[p + w] && idx[p + w] === c) { seen[p + w] = 1; q[tail++] = p + w; }
      }
      if (c === 255) continue;
      votes.fill(0); var per = 0;
      for (t = 0; t < tail; t++) {
        p = q[t]; x = p % w; y = (p - x) / w;
        if (x === 0 || idx[p - 1] !== c) { per++; if (x > 0) votes[idx[p - 1]]++; }
        if (x === w - 1 || idx[p + 1] !== c) { per++; if (x < w - 1) votes[idx[p + 1]]++; }
        if (y === 0 || idx[p - w] !== c) { per++; if (y > 0) votes[idx[p - w]]++; }
        if (y === h - 1 || idx[p + w] !== c) { per++; if (y < h - 1) votes[idx[p + w]]++; }
      }
      if (2 * tail / per > 2.6) continue;                       // thicker than an edge band
      var A = -1, Bc = -1, va = 0, vb = 0;
      for (t = 0; t < 255; t++) { if (votes[t] > va) { vb = va; Bc = A; va = votes[t]; A = t; } else if (votes[t] > vb) { vb = votes[t]; Bc = t; } }
      if (A < 0 || Bc < 0 || vb < 0.15 * per) continue;
      var ca = palette[A], cb = palette[Bc], cc = palette[c];
      var abx = cb[0] - ca[0], aby = cb[1] - ca[1], abz = cb[2] - ca[2], ab2 = abx * abx + aby * aby + abz * abz;
      if (ab2 < 1600) continue;
      var tt = ((cc[0] - ca[0]) * abx + (cc[1] - ca[1]) * aby + (cc[2] - ca[2]) * abz) / ab2;
      if (tt < 0.02 || tt > 0.98) continue;
      var ox = ca[0] + abx * tt - cc[0], oy = ca[1] + aby * tt - cc[1], oz = ca[2] + abz * tt - cc[2];
      if (ox * ox + oy * oy + oz * oz > 900) continue;          // not a blend of its two neighbours: a real line
      for (t = 0; t < tail; t++) {
        p = q[t]; var o = p * 4;
        var da = Math.pow(data[o] - ca[0], 2) + Math.pow(data[o + 1] - ca[1], 2) + Math.pow(data[o + 2] - ca[2], 2);
        var db = Math.pow(data[o] - cb[0], 2) + Math.pow(data[o + 1] - cb[1], 2) + Math.pow(data[o + 2] - cb[2], 2);
        idx[p] = da <= db ? A : Bc;
      }
      changed += tail;
    }
    return changed;
  };

  /* ------------------------------------------------------------------ despeckle
   * Connected regions smaller than minArea are absorbed by their dominant neighbour. */
  VF.despeckle = function (idx, w, h, minArea) {
    if (minArea <= 1) return idx;
    var n = w * h, seen = new Uint8Array(n), q = new Int32Array(n), i, head, tail, p, c, x, y, t;
    var votes = new Int32Array(256);
    for (i = 0; i < n; i++) {
      if (seen[i]) continue;
      c = idx[i]; head = 0; tail = 0; q[tail++] = i; seen[i] = 1;
      while (head < tail) {
        p = q[head++]; x = p % w; y = (p - x) / w;
        if (x > 0 && !seen[p - 1] && idx[p - 1] === c) { seen[p - 1] = 1; q[tail++] = p - 1; }
        if (x < w - 1 && !seen[p + 1] && idx[p + 1] === c) { seen[p + 1] = 1; q[tail++] = p + 1; }
        if (y > 0 && !seen[p - w] && idx[p - w] === c) { seen[p - w] = 1; q[tail++] = p - w; }
        if (y < h - 1 && !seen[p + w] && idx[p + w] === c) { seen[p + w] = 1; q[tail++] = p + w; }
      }
      if (tail >= minArea || c === 255) continue;
      votes.fill(0);
      for (t = 0; t < tail; t++) {
        p = q[t]; x = p % w; y = (p - x) / w;
        if (x > 0 && idx[p - 1] !== c) votes[idx[p - 1]]++;
        if (x < w - 1 && idx[p + 1] !== c) votes[idx[p + 1]]++;
        if (y > 0 && idx[p - w] !== c) votes[idx[p - w]]++;
        if (y < h - 1 && idx[p + w] !== c) votes[idx[p + w]]++;
      }
      var bestC = -1, bestV = 0;
      for (t = 0; t < 255; t++) if (votes[t] > bestV) { bestV = votes[t]; bestC = t; }
      if (bestC < 0) continue; // surrounded by transparency only: keep
      for (t = 0; t < tail; t++) idx[q[t]] = bestC;
    }
    return idx;
  };

  /* ------------------------------------------------------------------ contour tracing
   * Walks pixel edges with the filled side on the right (clockwise on screen for
   * outlines, counter-clockwise for holes), so non-zero winding fills correctly. */
  var DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  VF.traceMask = function (mask, w, h) {
    var W1 = w + 1, out = new Uint8Array(W1 * (h + 1)), x, y, p;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      p = y * w + x; if (!mask[p]) continue;
      if (y === 0 || !mask[p - w]) out[y * W1 + x] |= 1;
      if (x === w - 1 || !mask[p + 1]) out[y * W1 + x + 1] |= 2;
      if (y === h - 1 || !mask[p + w]) out[(y + 1) * W1 + x + 1] |= 4;
      if (x === 0 || !mask[p - 1]) out[(y + 1) * W1 + x] |= 8;
    }
    var loops = [], total = out.length, v, d, cur, dir, nd, cx, cy, pts, guard;
    for (v = 0; v < total; v++) {
      while (out[v]) {
        d = (out[v] & 1) ? 0 : (out[v] & 2) ? 1 : (out[v] & 4) ? 2 : 3;
        pts = []; cur = v; dir = d; cx = v % W1; cy = (v - cx) / W1; guard = 0;
        for (;;) {
          out[cur] &= ~(1 << dir);
          cx += DX[dir]; cy += DY[dir]; cur = cy * W1 + cx;
          if (cur === v) { if (dir !== d) pts.push(cx, cy); break; }
          var o = out[cur];
          nd = (dir + 1) & 3;
          if (!(o & (1 << nd))) { nd = dir; if (!(o & (1 << nd))) { nd = (dir + 3) & 3; if (!(o & (1 << nd))) break; } }
          if (nd !== dir) pts.push(cx, cy);
          dir = nd;
          if (++guard > 50000000) break;
        }
        // rotate so the list starts at the start vertex when it is a corner
        if (pts.length >= 8) loops.push(pts);
      }
    }
    return loops;
  };

  /* ------------------------------------------------------------------ sub-pixel boundary geometry
   * Every boundary point is computed from the two pixels beside a pixel edge, so it is the same point
   * no matter which shape's outline passes through it. The soft (anti-aliased) pixel values say how far
   * the real edge sits from the pixel edge, which is what makes straight sides and circles come out clean. */
  function makeGeom(idx, data, w, h, palette) {
    function id(x, y) { return (x < 0 || y < 0 || x >= w || y >= h) ? 254 : idx[y * w + x]; }
    function frac(x, y, dx, dy, own, other) {            // how much of `other` colour has leaked into this side
      var A = palette[own], B = palette[other], abx = B[0] - A[0], aby = B[1] - A[1], abz = B[2] - A[2], ab2 = abx * abx + aby * aby + abz * abz, sum = 0, r, o, f;
      if (ab2 < 300) return 0;
      for (r = 0; r < 2; r++) {
        if (id(x, y) !== own) break;
        o = (y * w + x) * 4;
        f = ((data[o] - A[0]) * abx + (data[o + 1] - A[1]) * aby + (data[o + 2] - A[2]) * abz) / ab2;
        f = f < 0 ? 0 : f > 1 ? 1 : f; sum += f;
        if (f < 0.04) break;
        x += dx; y += dy;
      }
      return sum;
    }
    function offset(ax, ay, bx, by) {                    // boundary shift from pixel a towards pixel b (negative: into a)
      var ca = id(ax, ay), cb = id(bx, by);
      if (ca >= 254 || cb >= 254 || ca === cb) return 0;
      var off = frac(bx, by, bx - ax, by - ay, cb, ca) - frac(ax, ay, ax - bx, ay - by, ca, cb);
      return off < -1.5 ? -1.5 : off > 1.5 ? 1.5 : off;
    }
    function H(ex, ey) { return [ex + 0.5, ey + offset(ex, ey - 1, ex, ey)]; }       // edge (ex,ey)-(ex+1,ey)
    function Vv(ex, ey) { return [ex + offset(ex - 1, ey, ex, ey), ey + 0.5]; }       // edge (ex,ey)-(ex,ey+1)
    function edgePt(x, y, d) { return d === 0 ? H(x, y) : d === 2 ? H(x - 1, y) : d === 1 ? Vv(x, y) : Vv(x, y - 1); }
    function isJunction(x, y) {
      var a = id(x - 1, y - 1), b = id(x, y - 1), c = id(x - 1, y), d = id(x, y), k = 1;
      if (b !== a) k++; if (c !== a && c !== b) k++; if (d !== a && d !== b && d !== c) k++;
      return k >= 3 || (a === d && b === c && a !== b);
    }
    var jc = {};
    function jpt(x, y) {                                 // one fixed point per junction, shared by every outline through it
      var key = y * (w + 1) + x, p = jc[key]; if (p) return p;
      var a = id(x - 1, y - 1), b = id(x, y - 1), c = id(x - 1, y), d = id(x, y);
      var R = b !== d ? H(x, y) : null, L = a !== c ? H(x - 1, y) : null, Dn = c !== d ? Vv(x, y) : null, U = a !== b ? Vv(x, y - 1) : null;
      var cnt = (R ? 1 : 0) + (L ? 1 : 0) + (Dn ? 1 : 0) + (U ? 1 : 0);
      if (cnt === 3 && R && L) p = [x, (R[1] + L[1]) / 2];
      else if (cnt === 3 && U && Dn) p = [(U[0] + Dn[0]) / 2, y];
      else if (cnt === 4) p = [(U[0] + Dn[0]) / 2, (R[1] + L[1]) / 2];
      else p = [x, y];
      return (jc[key] = p);
    }
    return { w: w, edgePt: edgePt, isJunction: isJunction, jpt: jpt };
  }

  function clonePath(P) { return { start: [P.start[0], P.start[1]], segs: P.segs.map(function (s) { return s.slice(); }) }; }
  function reversePath(P) {
    var pts = [P.start], i, s, out;
    for (i = 0; i < P.segs.length; i++) { s = P.segs[i]; pts.push([s[s.length - 2], s[s.length - 1]]); }
    out = { start: pts[pts.length - 1].slice(), segs: [] };
    for (i = P.segs.length - 1; i >= 0; i--) {
      s = P.segs[i];
      out.segs.push(s.length === 2 ? [pts[i][0], pts[i][1]] : [s[2], s[3], s[0], s[1], pts[i][0], pts[i][1]]);
    }
    return out;
  }

  /* Two points closer than minD are one point: the short piece between them is removed and its
   * neighbours meet in the middle (an open stretch keeps its two end points where they are). */
  function tidyTiny(P, closed, minD) {
    if (!P || P.segs.length < (closed ? 4 : 2)) return P;
    var guard = 0;
    while (guard++ < 400) {
      var S = P.segs, m = S.length, pts = [P.start], i, hit = -1;
      for (i = 0; i < m; i++) pts.push([S[i][S[i].length - 2], S[i][S[i].length - 1]]);
      for (i = 0; i < m; i++) {
        var dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1];
        if (dx * dx + dy * dy < minD * minD) { hit = i; break; }
      }
      if (hit < 0 || m <= (closed ? 3 : 1)) break;
      var a = pts[hit], b = pts[hit + 1], np2;
      if (!closed && hit === 0) np2 = [a[0], a[1]];
      else if (!closed && hit === m - 1) np2 = [b[0], b[1]];
      else np2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      var pi = hit - 1, ni = hit + 1;
      if (closed) { pi = (hit - 1 + m) % m; ni = (hit + 1) % m; }
      if (pi >= 0 && pi < m) {                                   // the piece before ends at the new point
        var ps = S[pi], ox = ps[ps.length - 2], oy = ps[ps.length - 1];
        if (ps.length === 6) { ps[2] += np2[0] - ox; ps[3] += np2[1] - oy; }
        ps[ps.length - 2] = np2[0]; ps[ps.length - 1] = np2[1];
      }
      if (ni >= 0 && ni < m && ni !== hit) {                     // the piece after starts there
        var ns = S[ni];
        if (ns.length === 6) { ns[0] += np2[0] - b[0]; ns[1] += np2[1] - b[1]; }
      }
      S.splice(hit, 1);
      if (closed && hit === 0) P.start = [np2[0], np2[1]];
      else if (!closed && hit === 0) P.start = [np2[0], np2[1]];
      if (closed) { var l = S[S.length - 1]; P.start = [l[l.length - 2], l[l.length - 1]]; }
    }
    return P;
  }

  /* One traced loop → path. The loop is cut at junctions (where three regions meet); each stretch between
   * junctions is fitted once and reused, reversed, by the neighbouring shape, so overlapping outlines have
   * the same anchors and the same curves. */
  function buildLoop(poly, G, cache, opt) {
    var nv = poly.length / 2, ux = [], uy = [], ud = [], i, j, k, t;
    for (i = 0; i < nv; i++) {
      var x0 = poly[i * 2], y0 = poly[i * 2 + 1]; j = (i + 1) % nv;
      var x1 = poly[j * 2], y1 = poly[j * 2 + 1], d = x1 > x0 ? 0 : y1 > y0 ? 1 : x1 < x0 ? 2 : 3, L = Math.abs(x1 - x0) + Math.abs(y1 - y0);
      for (t = 0; t < L; t++) { ux.push(x0 + DX[d] * t); uy.push(y0 + DY[d] * t); ud.push(d); }
    }
    var n = ux.length, W1 = G.w + 1, junc = [], X, Y, p, kf, kr, P;
    for (k = 0; k < n; k++) if (G.isJunction(ux[k], uy[k])) junc.push(k);
    if (!junc.length) {
      var vm = 0; for (k = 1; k < n; k++) if (uy[k] * W1 + ux[k] < uy[vm] * W1 + ux[vm]) vm = k;
      kf = (uy[vm] * W1 + ux[vm]) * 4 + ud[vm]; kr = (uy[vm] * W1 + ux[vm]) * 4 + ((ud[(vm + n - 1) % n] + 2) & 3);
      if (cache[kf]) return clonePath(cache[kf]);
      X = new Float64Array(n); Y = new Float64Array(n);
      for (k = 0; k < n; k++) { p = G.edgePt(ux[k], uy[k], ud[k]); X[k] = p[0]; Y[k] = p[1]; }
      P = fitPath(X, Y, true, opt); if (!P || !P.segs.length) return null;
      if (opt.shapes && opt.smart) P = tidyTiny(P, true, 2);
      cache[kf] = P; cache[kr] = reversePath(P);
      return clonePath(P);
    }
    var first = G.jpt(ux[junc[0]], uy[junc[0]]), out = { start: [first[0], first[1]], segs: [] };
    for (j = 0; j < junc.length; j++) {
      var a = junc[j], b = junc[(j + 1) % junc.length]; if (b <= a) b += n;
      var kb = b % n; kf = (uy[a] * W1 + ux[a]) * 4 + ud[a]; kr = (uy[kb] * W1 + ux[kb]) * 4 + ((ud[(b - 1) % n] + 2) & 3);
      P = cache[kf];
      if (!P) {
        X = new Float64Array(b - a + 2); Y = new Float64Array(b - a + 2);
        p = G.jpt(ux[a], uy[a]); X[0] = p[0]; Y[0] = p[1];
        for (k = a; k < b; k++) { p = G.edgePt(ux[k % n], uy[k % n], ud[k % n]); X[k - a + 1] = p[0]; Y[k - a + 1] = p[1]; }
        p = G.jpt(ux[kb], uy[kb]); X[b - a + 1] = p[0]; Y[b - a + 1] = p[1];
        P = fitPath(X, Y, false, opt) || { start: [X[0], Y[0]], segs: [[X[b - a + 1], Y[b - a + 1]]] };
        if (opt.shapes && opt.smart) P = tidyTiny(P, false, 2);
        cache[kf] = P; cache[kr] = reversePath(P);
      }
      for (k = 0; k < P.segs.length; k++) out.segs.push(P.segs[k].slice());
    }
    return out;
  }

  /* ------------------------------------------------------------------ Schneider curve fitting */
  function fitSection(X, Y, first, last, t1x, t1y, t2x, t2y, err, out, depth) {
    var nPts = last - first + 1, i;
    var p0x = X[first], p0y = Y[first], p3x = X[last], p3y = Y[last];
    if (nPts === 2) {
      var dist = Math.sqrt((p3x - p0x) * (p3x - p0x) + (p3y - p0y) * (p3y - p0y)) / 3;
      out.push([p0x + t1x * dist, p0y + t1y * dist, p3x + t2x * dist, p3y + t2y * dist, p3x, p3y]);
      return;
    }
    var u = new Float64Array(nPts);
    for (i = 1; i < nPts; i++) {
      var ddx = X[first + i] - X[first + i - 1], ddy = Y[first + i] - Y[first + i - 1];
      u[i] = u[i - 1] + Math.sqrt(ddx * ddx + ddy * ddy);
    }
    var tot = u[nPts - 1] || 1;
    for (i = 1; i < nPts; i++) u[i] /= tot;

    var bez, maxErr = 0, split = 0;
    function generate() {
      var c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
      for (var k = 0; k < nPts; k++) {
        var t = u[k], mt = 1 - t;
        var b0 = mt * mt * mt, b1 = 3 * t * mt * mt, b2 = 3 * t * t * mt, b3 = t * t * t;
        var a1x = t1x * b1, a1y = t1y * b1, a2x = t2x * b2, a2y = t2y * b2;
        c00 += a1x * a1x + a1y * a1y; c01 += a1x * a2x + a1y * a2y; c11 += a2x * a2x + a2y * a2y;
        var tx = X[first + k] - (p0x * (b0 + b1) + p3x * (b2 + b3));
        var ty = Y[first + k] - (p0y * (b0 + b1) + p3y * (b2 + b3));
        x0 += a1x * tx + a1y * ty; x1 += a2x * tx + a2y * ty;
      }
      var det = c00 * c11 - c01 * c01, al, ar;
      if (Math.abs(det) > 1e-12) { al = (x0 * c11 - x1 * c01) / det; ar = (c00 * x1 - c01 * x0) / det; }
      else { al = ar = 0; }
      var seg = Math.sqrt((p3x - p0x) * (p3x - p0x) + (p3y - p0y) * (p3y - p0y)), eps = 1e-6 * seg;
      if (al < eps || ar < eps || al > seg * 4 || ar > seg * 4) { al = ar = seg / 3; }
      bez = [p0x, p0y, p0x + t1x * al, p0y + t1y * al, p3x + t2x * ar, p3y + t2y * ar, p3x, p3y];
    }
    function evalB(t, o) {
      var mt = 1 - t, b0 = mt * mt * mt, b1 = 3 * t * mt * mt, b2 = 3 * t * t * mt, b3 = t * t * t;
      o[0] = bez[0] * b0 + bez[2] * b1 + bez[4] * b2 + bez[6] * b3;
      o[1] = bez[1] * b0 + bez[3] * b1 + bez[5] * b2 + bez[7] * b3;
    }
    var tmp = [0, 0];
    function measure() {
      maxErr = 0; split = (nPts / 2) | 0;
      for (var k = 1; k < nPts - 1; k++) {
        evalB(u[k], tmp);
        var ex = tmp[0] - X[first + k], ey = tmp[1] - Y[first + k], d = ex * ex + ey * ey;
        if (d >= maxErr) { maxErr = d; split = k; }
      }
    }
    function reparam() {
      for (var k = 1; k < nPts - 1; k++) {
        var t = u[k], mt = 1 - t;
        evalB(t, tmp);
        var q1x = 3 * (mt * mt * (bez[2] - bez[0]) + 2 * mt * t * (bez[4] - bez[2]) + t * t * (bez[6] - bez[4]));
        var q1y = 3 * (mt * mt * (bez[3] - bez[1]) + 2 * mt * t * (bez[5] - bez[3]) + t * t * (bez[7] - bez[5]));
        var q2x = 6 * (mt * (bez[4] - 2 * bez[2] + bez[0]) + t * (bez[6] - 2 * bez[4] + bez[2]));
        var q2y = 6 * (mt * (bez[5] - 2 * bez[3] + bez[1]) + t * (bez[7] - 2 * bez[5] + bez[3]));
        var ex = tmp[0] - X[first + k], ey = tmp[1] - Y[first + k];
        var den = q1x * q1x + q1y * q1y + ex * q2x + ey * q2y;
        if (Math.abs(den) > 1e-12) { t = t - (ex * q1x + ey * q1y) / den; u[k] = t < 0 ? 0 : t > 1 ? 1 : t; }
      }
    }
    generate(); measure();
    if (maxErr < err) { out.push(bez.slice(2)); return; }
    if (maxErr < err * 16) {
      for (i = 0; i < 4; i++) { reparam(); generate(); measure(); if (maxErr < err) { out.push(bez.slice(2)); return; } }
    }
    if (depth > 400) { out.push(bez.slice(2)); return; }
    var s = first + split;
    // centre tangent from points ~3px away on each side: adjacent staircase points are too noisy
    var ia = s, ib = s, acc = 0;
    while (ia > first && acc < 3) { acc += Math.sqrt((X[ia] - X[ia - 1]) * (X[ia] - X[ia - 1]) + (Y[ia] - Y[ia - 1]) * (Y[ia] - Y[ia - 1])); ia--; }
    acc = 0;
    while (ib < last && acc < 3) { acc += Math.sqrt((X[ib + 1] - X[ib]) * (X[ib + 1] - X[ib]) + (Y[ib + 1] - Y[ib]) * (Y[ib + 1] - Y[ib])); ib++; }
    var cx = X[ia] - X[ib], cy = Y[ia] - Y[ib], cl = Math.sqrt(cx * cx + cy * cy) || 1;
    cx /= cl; cy /= cl;
    fitSection(X, Y, first, s, t1x, t1y, cx, cy, err, out, depth + 1);
    fitSection(X, Y, s, last, -cx, -cy, t2x, t2y, err, out, depth + 1);
  }

  /* ---------- shape helpers: exact lines, circles and ellipses ---------- */
  function lsqLine(X, Y, a, b, n) {
    var cnt = b - a + 1, mx = 0, my = 0, i, k;
    for (i = a; i <= b; i++) { k = i % n; mx += X[k]; my += Y[k]; }
    mx /= cnt; my /= cnt;
    var sxx = 0, sxy = 0, syy = 0, ux, uy;
    for (i = a; i <= b; i++) { k = i % n; ux = X[k] - mx; uy = Y[k] - my; sxx += ux * ux; sxy += ux * uy; syy += uy * uy; }
    var th = 0.5 * Math.atan2(2 * sxy, sxx - syy), dx = Math.cos(th), dy = Math.sin(th);
    if (Math.abs(dy) < 0.012) { dx = 1; dy = 0; } else if (Math.abs(dx) < 0.012) { dx = 0; dy = 1; }   // keep true horizontals / verticals exact
    if ((X[b % n] - X[a % n]) * dx + (Y[b % n] - Y[a % n]) * dy < 0) { dx = -dx; dy = -dy; }
    return { px: mx, py: my, dx: dx, dy: dy };
  }
  /* How straight is the run a..b? Fits a line to its points (ends trimmed: they sit on corner chamfers)
     and returns the fitted line, the largest residual and the bow (middle of the run against its ends). */
  function lineStat(X, Y, a, b, n) {
    var a2 = a, b2 = b; if (b - a >= 5) { a2 = a + 1; b2 = b - 1; }
    var L = lsqLine(X, Y, a2, b2, n), i, k, t, r, tmin = Infinity, tmax = -Infinity, mx = 0;
    for (i = a2; i <= b2; i++) { k = i % n; t = (X[k] - L.px) * L.dx + (Y[k] - L.py) * L.dy; if (t < tmin) tmin = t; if (t > tmax) tmax = t; }
    var span = (tmax - tmin) || 1, sm = 0, cm = 0, so = 0, co = 0;
    for (i = a2; i <= b2; i++) {
      k = i % n; t = ((X[k] - L.px) * L.dx + (Y[k] - L.py) * L.dy - tmin) / span; r = -(X[k] - L.px) * L.dy + (Y[k] - L.py) * L.dx;
      if (Math.abs(r) > mx) mx = Math.abs(r);
      if (t > 1 / 3 && t < 2 / 3) { sm += r; cm++; } else { so += r; co++; }
    }
    return { line: L, max: mx, bow: cm && co ? sm / cm - so / co : 0 };
  }
  function projLine(L, x, y) { var t = (x - L.px) * L.dx + (y - L.py) * L.dy; return [L.px + L.dx * t, L.py + L.dy * t]; }
  function meetLines(A, B) {
    var den = A.dx * B.dy - A.dy * B.dx; if (Math.abs(den) < 0.17) return null;       // under ~10 degrees apart: no stable corner
    var t = ((B.px - A.px) * B.dy - (B.py - A.py) * B.dx) / den;
    return [A.px + A.dx * t, A.py + A.dy * t];
  }
  function fitCircle(QX, QY, N) {
    var mx = 0, my = 0, i; for (i = 0; i < N; i++) { mx += QX[i]; my += QY[i]; } mx /= N; my /= N;
    var suu = 0, suv = 0, svv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0, u, v;
    for (i = 0; i < N; i++) { u = QX[i] - mx; v = QY[i] - my; suu += u * u; suv += u * v; svv += v * v; suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u; }
    var det = suu * svv - suv * suv; if (Math.abs(det) < 1e-9) return null;
    var r1 = 0.5 * (suuu + suvv), r2 = 0.5 * (svvv + svuu), a = (r1 * svv - r2 * suv) / det, b = (suu * r2 - suv * r1) / det;
    var r = Math.sqrt(a * a + b * b + (suu + svv) / N), cx = a + mx, cy = b + my, md = 0, d;
    for (i = 0; i < N; i++) { d = Math.abs(Math.sqrt((QX[i] - cx) * (QX[i] - cx) + (QY[i] - cy) * (QY[i] - cy)) - r); if (d > md) md = d; }
    return { cx: cx, cy: cy, r: r, dev: md };
  }
  /* circular arc through the section's points → cubic segments of at most 90 degrees */
  function arcSegs(QX, QY, cnt, c, out) {
    var sweep = 0, prev = Math.atan2(QY[0] - c.cy, QX[0] - c.cx), a0 = prev, i, a, d;
    for (i = 1; i <= cnt; i++) { a = Math.atan2(QY[i] - c.cy, QX[i] - c.cx); d = a - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; sweep += d; prev = a; }
    if (Math.abs(sweep) < 0.26) return false;
    var pieces = 2 * Math.max(1, Math.ceil(Math.abs(sweep) / Math.PI - 1e-6)), step = sweep / pieces, k = 4 / 3 * Math.tan(step / 4) * c.r;
    var p0x = QX[0], p0y = QY[0];
    for (i = 0; i < pieces; i++) {
      var t0 = a0 + step * i, t1 = t0 + step, last = i === pieces - 1;
      var p3x = last ? QX[cnt] : c.cx + c.r * Math.cos(t1), p3y = last ? QY[cnt] : c.cy + c.r * Math.sin(t1);
      out.push([p0x - k * Math.sin(t0), p0y + k * Math.cos(t0), p3x + k * Math.sin(t1), p3y - k * Math.cos(t1), p3x, p3y]);
      p0x = p3x; p0y = p3y;
    }
    return true;
  }
  /* whole loop as an exact circle / ellipse, from the area moments of the outline */
  function fitEllipse(X, Y, n, axisOnly) {
    var A = 0, cx = 0, cy = 0, ixx = 0, iyy = 0, ixy = 0, i, j, cr;
    for (i = 0; i < n; i++) {
      j = (i + 1) % n; cr = X[i] * Y[j] - X[j] * Y[i]; A += cr; cx += (X[i] + X[j]) * cr; cy += (Y[i] + Y[j]) * cr;
      ixx += (X[i] * X[i] + X[i] * X[j] + X[j] * X[j]) * cr; iyy += (Y[i] * Y[i] + Y[i] * Y[j] + Y[j] * Y[j]) * cr;
      ixy += (X[i] * Y[j] + 2 * X[i] * Y[i] + 2 * X[j] * Y[j] + X[j] * Y[i]) * cr;
    }
    A /= 2; if (Math.abs(A) < 12) return null;
    cx /= 6 * A; cy /= 6 * A;
    var sxx = ixx / (12 * A) - cx * cx, syy = iyy / (12 * A) - cy * cy, sxy = ixy / (24 * A) - cx * cy;
    var h = (sxx + syy) / 2, g = Math.sqrt(Math.pow((sxx - syy) / 2, 2) + sxy * sxy), l1 = h + g, l2 = h - g;
    if (l2 <= 0) return null;
    var ra = 2 * Math.sqrt(l1), rb = 2 * Math.sqrt(l2), phi = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (rb / ra < 0.2 || rb < 1.8) return null;
    if (Math.abs(ra - rb) < 0.6) { ra = rb = (ra + rb) / 2; phi = 0; }
    // points sit on the horizontal / vertical extremes: only circles and upright ellipses are built here
    if (axisOnly && phi !== 0) { var sp2 = Math.abs(Math.sin(2 * phi)); if (sp2 > 0.035) return null; phi = Math.abs(Math.cos(phi)) > 0.7 ? 0 : Math.PI / 2; }
    var co = Math.cos(phi), si = Math.sin(phi), md = 0, u, v, d;
    for (i = 0; i < n; i++) {
      u = ((X[i] - cx) * co + (Y[i] - cy) * si) / ra; v = (-(X[i] - cx) * si + (Y[i] - cy) * co) / rb;
      d = Math.abs(Math.sqrt(u * u + v * v) - 1) * rb; if (d > md) md = d;
    }
    if (md > 0.6) return null;
    var K = 0.5522847498, dir = A > 0 ? 1 : -1, P = { start: null, segs: [] };
    function pt(ux, uy) { return [cx + ux * ra * co - uy * rb * si, cy + ux * ra * si + uy * rb * co]; }
    var Q = [[1, 0], [0, dir], [-1, 0], [0, -dir]], q, nx, c1, c2, e;
    P.start = pt(1, 0);
    for (q = 0; q < 4; q++) {
      var s0 = Q[q], s1 = Q[(q + 1) % 4];
      c1 = pt(s0[0] + K * s1[0], s0[1] + K * s1[1]); c2 = pt(s1[0] + K * s0[0], s1[1] + K * s0[1]); e = pt(s1[0], s1[1]);
      P.segs.push([c1[0], c1[1], c2[0], c2[1], e[0], e[1]]);
    }
    void nx;
    return P;
  }

  /* ------------------------------------------------------------------ curve point placement (SMART 3D VectorGen rule)
   * A curve stretch gets points only at its two ends and where the outline runs exactly level or upright
   * (the top, bottom, left and right of a round part): a circle has 4, half a circle 1 in its middle, a C 3.
   * Each piece between those points is one cubic with those tangents; a piece that does not hold the shape
   * is split in its middle. Next to a corner the image rounds the outline over a pixel or two, so those
   * pixels are left out when a fit is judged (skipA / skipB) and the end direction is read past them. */
  var QUARTER = Math.PI / 2;
  function cumLen(QX, QY, cnt) {
    var c = new Float64Array(cnt + 1), i;
    for (i = 1; i <= cnt; i++) c[i] = c[i - 1] + Math.sqrt((QX[i] - QX[i - 1]) * (QX[i] - QX[i - 1]) + (QY[i] - QY[i - 1]) * (QY[i] - QY[i - 1]));
    return c;
  }
  function pointAt(QX, QY, cum, cnt, c) {
    var L = cum[cnt]; c = c < 0 ? 0 : c > L ? L : c;
    var lo = 0, hi = cnt, m;
    while (hi - lo > 1) { m = (lo + hi) >> 1; if (cum[m] <= c) lo = m; else hi = m; }
    var l = cum[hi] - cum[lo], f = l > 0 ? (c - cum[lo]) / l : 0;
    return [QX[lo] + (QX[hi] - QX[lo]) * f, QY[lo] + (QY[hi] - QY[lo]) * f];
  }
  function bezAt(p0x, p0y, B, t) {
    var mt = 1 - t, b0 = mt * mt * mt, b1 = 3 * t * mt * mt, b2 = 3 * t * t * mt, b3 = t * t * t;
    return [p0x * b0 + B[0] * b1 + B[2] * b2 + B[4] * b3, p0y * b0 + B[1] * b1 + B[3] * b2 + B[5] * b3];
  }
  /* One cubic through QX/QY[i0..j0] with fixed end directions (t1 leaves the start, t2 points back from the end).
   * Returns { b: [c1x, c1y, c2x, c2y, x, y], err: largest distance over the points that are judged }. */
  function cubicFit(QX, QY, cum, i0, j0, t1, t2, skipA, skipB) {
    var n = j0 - i0 + 1, p0x = QX[i0], p0y = QY[i0], p3x = QX[j0], p3y = QY[j0], L = (cum[j0] - cum[i0]) || 1e-9, k, it;
    var u = new Float64Array(n), w = new Uint8Array(n), any = 0;
    for (k = 0; k < n; k++) { var s = cum[i0 + k] - cum[i0]; u[k] = s / L; w[k] = s >= skipA && L - s >= skipB ? 1 : 0; any += w[k]; }
    if (!any) for (k = 0; k < n; k++) w[k] = 1;
    var seg = Math.sqrt((p3x - p0x) * (p3x - p0x) + (p3y - p0y) * (p3y - p0y)), best = null;
    function gen() {
      var c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0;
      for (k = 0; k < n; k++) {
        if (!w[k]) continue;
        var t = u[k], mt = 1 - t, b0 = mt * mt * mt, b1 = 3 * t * mt * mt, b2 = 3 * t * t * mt, b3 = t * t * t;
        var a1x = t1[0] * b1, a1y = t1[1] * b1, a2x = t2[0] * b2, a2y = t2[1] * b2;
        c00 += a1x * a1x + a1y * a1y; c01 += a1x * a2x + a1y * a2y; c11 += a2x * a2x + a2y * a2y;
        var tx = QX[i0 + k] - (p0x * (b0 + b1) + p3x * (b2 + b3)), ty = QY[i0 + k] - (p0y * (b0 + b1) + p3y * (b2 + b3));
        x0 += a1x * tx + a1y * ty; x1 += a2x * tx + a2y * ty;
      }
      var det = c00 * c11 - c01 * c01, al = 0, ar = 0;
      if (Math.abs(det) > 1e-12) { al = (x0 * c11 - x1 * c01) / det; ar = (c00 * x1 - c01 * x0) / det; }
      var cap = (seg + L) * 1.2, eps = 1e-6 * (seg + L);
      if (!(al > eps) || !(ar > eps) || al > cap || ar > cap) al = ar = Math.max(seg, L * 0.5) / 3;
      return [p0x + t1[0] * al, p0y + t1[1] * al, p3x + t2[0] * ar, p3y + t2[1] * ar, p3x, p3y];
    }
    function errOf(B) {
      var mx = 0, p, dx, dy, d;
      for (k = 1; k < n - 1; k++) { if (!w[k]) continue; p = bezAt(p0x, p0y, B, u[k]); dx = p[0] - QX[i0 + k]; dy = p[1] - QY[i0 + k]; d = dx * dx + dy * dy; if (d > mx) mx = d; }
      return Math.sqrt(mx);
    }
    function repar(B) {
      for (k = 1; k < n - 1; k++) {
        var t = u[k], mt = 1 - t, p = bezAt(p0x, p0y, B, t), ex = p[0] - QX[i0 + k], ey = p[1] - QY[i0 + k];
        var q1x = 3 * (mt * mt * (B[0] - p0x) + 2 * mt * t * (B[2] - B[0]) + t * t * (B[4] - B[2]));
        var q1y = 3 * (mt * mt * (B[1] - p0y) + 2 * mt * t * (B[3] - B[1]) + t * t * (B[5] - B[3]));
        var q2x = 6 * (mt * (B[2] - 2 * B[0] + p0x) + t * (B[4] - 2 * B[2] + B[0]));
        var q2y = 6 * (mt * (B[3] - 2 * B[1] + p0y) + t * (B[5] - 2 * B[3] + B[1]));
        var den = q1x * q1x + q1y * q1y + ex * q2x + ey * q2y;
        if (Math.abs(den) > 1e-12) { t -= (ex * q1x + ey * q1y) / den; u[k] = t < 0 ? 0 : t > 1 ? 1 : t; }
      }
    }
    for (it = 0; it < 7; it++) {
      var B = gen(), e = errOf(B);
      if (!best || e < best.err) best = { b: B, err: e };
      if (e < 0.02) break;
      repar(B);
    }
    return best;
  }
  /* cubicFit, with the direction at a corner end (freeA / freeB) turned to whatever holds the shape best:
   * at a corner the image gives no reliable direction, only the shape beyond it does. */
  function rot(t, a) { var c = Math.cos(a), s2 = Math.sin(a); return [t[0] * c - t[1] * s2, t[0] * s2 + t[1] * c]; }
  function cubicFitFree(QX, QY, cum, i0, j0, t1, t2, skipA, skipB, freeA, freeB) {
    var best = cubicFit(QX, QY, cum, i0, j0, t1, t2, skipA, skipB);
    if (!freeA && !freeB) return best;
    var da = 0, db = 0, step = 4 * Math.PI / 180, r, ia, ib, round;
    for (round = 0; round < 3; round++) {
      var bda = da, bdb = db;
      for (ia = -2; ia <= 2; ia++) for (ib = -2; ib <= 2; ib++) {
        if ((!freeA && ia) || (!freeB && ib) || (!ia && !ib)) continue;
        r = cubicFit(QX, QY, cum, i0, j0, rot(t1, da + ia * step), rot(t2, db + ib * step), skipA, skipB);
        if (r.err < best.err - 1e-4) { best = r; bda = da + ia * step; bdb = db + ib * step; }
      }
      da = bda; db = bdb; step /= 3;
    }
    return best;
  }
  /* Direction of the outline leaving one end of a curve stretch (into the curve), read from a short circle
   * fitted just past the end (skip px in), so a rounded corner pixel does not tilt it. */
  function endTangent(QX, QY, cum, cnt, fromEnd, skip) {
    var L = cum[cnt], W = Math.max(4, Math.min(24, L * 0.15)), s0 = Math.min(skip, L * 0.2), s1 = Math.min(L * 0.5, s0 + W), xs = [], ys = [], k;
    for (k = 0; k <= cnt; k++) {
      var kk = fromEnd ? cnt - k : k, s = fromEnd ? L - cum[kk] : cum[kk];
      if (s >= s0 && s <= s1) { xs.push(QX[kk]); ys.push(QY[kk]); }
    }
    var ex = fromEnd ? QX[cnt] : QX[0], ey = fromEnd ? QY[cnt] : QY[0];
    if (xs.length < 2) { var o = fromEnd ? cnt - 1 : 1, dx0 = QX[o] - ex, dy0 = QY[o] - ey, l0 = Math.sqrt(dx0 * dx0 + dy0 * dy0) || 1; return [dx0 / l0, dy0 / l0]; }
    var dx = xs[xs.length - 1] - xs[0], dy = ys[ys.length - 1] - ys[0], dl = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= dl; dy /= dl;
    var c = xs.length >= 5 ? fitCircle(Float64Array.from(xs), Float64Array.from(ys), xs.length) : null;
    if (!c || !(c.r < 40 * W) || c.dev > 1.2) {
      // straight enough: the chord from the end to the far side of the window
      var fx = xs[xs.length - 1] - ex, fy = ys[ys.length - 1] - ey, fl = Math.sqrt(fx * fx + fy * fy) || 1;
      return [fx / fl, fy / fl];
    }
    var rx = ex - c.cx, ry = ey - c.cy, tx = -ry, ty = rx, tl = Math.sqrt(tx * tx + ty * ty) || 1;
    if (tx * dx + ty * dy < 0) { tx = -tx; ty = -ty; }
    return [tx / tl, ty / tl];
  }
  /* Exact circular arc → cubics with points at the arc's level / upright extremes (and nowhere else
   * unless a piece would turn more than 110°). */
  function arcApex(QX, QY, cnt, c, out) {
    var sweep = 0, prev = Math.atan2(QY[0] - c.cy, QX[0] - c.cx), a0 = prev, i, a, d;
    for (i = 1; i <= cnt; i++) { a = Math.atan2(QY[i] - c.cy, QX[i] - c.cx); d = a - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; sweep += d; prev = a; }
    if (Math.abs(sweep) < 0.26) return false;
    var aE = a0 + sweep, dir = sweep > 0 ? 1 : -1, marg = 12 * Math.PI / 180, cuts = [a0], m;
    for (m = Math.ceil(Math.min(a0, aE) / QUARTER) * QUARTER; m <= Math.max(a0, aE); m += QUARTER) {
      if (Math.abs(m - a0) < marg || Math.abs(m - aE) < marg) continue;
      cuts.push(m);
    }
    cuts.push(aE);
    cuts.sort(function (x, y) { return dir * (x - y); });
    var full = [cuts[0]];
    for (i = 1; i < cuts.length; i++) {
      var gap = Math.abs(cuts[i] - cuts[i - 1]), parts = gap > 110 * Math.PI / 180 ? Math.ceil(gap / QUARTER) : 1;
      for (var p = 1; p <= parts; p++) full.push(cuts[i - 1] + (cuts[i] - cuts[i - 1]) * p / parts);
    }
    var p0x = QX[0], p0y = QY[0];
    for (i = 1; i < full.length; i++) {
      var t0 = full[i - 1], t1 = full[i], k = 4 / 3 * Math.tan((t1 - t0) / 4) * c.r, last = i === full.length - 1;
      var p3x = last ? QX[cnt] : c.cx + c.r * Math.cos(t1), p3y = last ? QY[cnt] : c.cy + c.r * Math.sin(t1);
      out.push([p0x - k * Math.sin(t0), p0y + k * Math.cos(t0), p3x + k * Math.sin(t1), p3y - k * Math.cos(t1), p3x, p3y]);
      p0x = p3x; p0y = p3y;
    }
    return true;
  }
  /* Curve stretch QX/QY[0..cnt] → cubics (pushed onto out). t1 leaves the start, t2 points back from the end. */
  function fitApexCurve(QX, QY, cnt, t1, t2, tol, out, skipA, skipB, freeA, freeB) {
    var cum = cumLen(QX, QY, cnt), L = cum[cnt], k;
    if (!(L > 0)) return false;
    var lim = Math.max(tol * 2, Math.min(L * 0.004, tol * 3));
    if (cnt < 6 || L < tol * 16) { out.push(cubicFitFree(QX, QY, cum, 0, cnt, t1, t2, skipA, skipB, freeA, freeB).b); return true; }
    // direction along the stretch, smoothed over a short window, unwrapped
    var w = Math.max(tol * 1.5, Math.min(L * 0.015, 8)), ang = new Float64Array(cnt + 1), a, v, pa, pb;
    for (k = 0; k <= cnt; k++) {
      if (k === 0) v = t1; else if (k === cnt) v = [-t2[0], -t2[1]];
      else { pa = pointAt(QX, QY, cum, cnt, cum[k] + w); pb = pointAt(QX, QY, cum, cnt, cum[k] - w); v = [pa[0] - pb[0], pa[1] - pb[1]]; }
      a = Math.atan2(v[1], v[0]);
      if (k) { while (a - ang[k - 1] > Math.PI) a -= 2 * Math.PI; while (a - ang[k - 1] < -Math.PI) a += 2 * Math.PI; }
      ang[k] = a;
    }
    function unit(a2) { return [Math.cos(a2), Math.sin(a2)]; }
    function crossing(k2) {
      var lo = Math.min(ang[k2 - 1], ang[k2]), hi = Math.max(ang[k2 - 1], ang[k2]);
      if (hi - lo >= QUARTER) return null;
      var m = Math.ceil(lo / QUARTER - 1e-9) * QUARTER;
      return m <= hi ? m : null;
    }
    // where the direction is exactly level / upright; a run of crossings of the same axis (a flat top) counts once, at its middle
    var groups = [], g = null, m2;
    for (k = 1; k <= cnt; k++) {
      m2 = crossing(k); if (m2 === null) continue;
      if (g && Math.abs(g.m - m2) < 1e-6) { g.c1 = cum[k]; continue; }
      g = { m: m2, c0: cum[k], c1: cum[k] }; groups.push(g);
    }
    var marg = 12 * Math.PI / 180, gap = Math.max(tol * 3, L * 0.06), br = [0], tg = [t1];
    for (var gi = 0; gi < groups.length; gi++) {
      g = groups[gi];
      if (Math.abs(g.m - ang[0]) < marg || Math.abs(g.m - ang[cnt]) < marg) continue;
      var cm = (g.c0 + g.c1) / 2;
      if (cm < gap || L - cm < gap || cm - cum[br[br.length - 1]] < gap) continue;
      var q = 1; while (q < cnt - 1 && cum[q] < cm) q++;
      if (q <= br[br.length - 1] || q >= cnt) continue;
      br.push(q); tg.push(unit(g.m));
    }
    br.push(cnt); tg.push([-t2[0], -t2[1]]);
    function fit(i0, j0, ta, tbBack, sa, sb, dep) {
      var fa = freeA && i0 === 0, fb = freeB && j0 === cnt;
      var r = cubicFitFree(QX, QY, cum, i0, j0, ta, tbBack, sa, sb, fa, fb);
      if (fa || fb) { ta = [r.b[0] - QX[i0], r.b[1] - QY[i0]]; tbBack = [r.b[2] - QX[j0], r.b[3] - QY[j0]]; var la = Math.sqrt(ta[0] * ta[0] + ta[1] * ta[1]) || 1, lb = Math.sqrt(tbBack[0] * tbBack[0] + tbBack[1] * tbBack[1]) || 1; ta = [ta[0] / la, ta[1] / la]; tbBack = [tbBack[0] / lb, tbBack[1] / lb]; }
      if (r.err <= lim || j0 - i0 < 10 || dep >= 3) {
        if (r.err > lim * 3 && j0 - i0 >= 10) { fitSection(QX, QY, i0, j0, ta[0], ta[1], tbBack[0], tbBack[1], lim * lim, out, 0); return; }
        out.push(r.b); return;
      }
      // does not hold the shape: split where the direction is level / upright nearest the middle,
      // else where it has turned half way, else at the middle
      var mid = (cum[i0] + cum[j0]) / 2, sp = -1, ts = null, bd = Infinity, k2, mm;
      var inner = (cum[j0] - cum[i0]) * 0.25;
      for (k2 = i0 + 4; k2 < j0 - 3; k2++) {
        if (cum[k2] - cum[i0] < inner || cum[j0] - cum[k2] < inner) continue;   // not right next to an end
        mm = crossing(k2); if (mm !== null && Math.abs(cum[k2] - mid) < bd) { bd = Math.abs(cum[k2] - mid); sp = k2; ts = unit(mm); }
      }
      if (sp < 0) {
        var am = (ang[i0] + ang[j0]) / 2;
        if (Math.abs(ang[j0] - ang[i0]) > 0.35) { for (k2 = i0 + 3; k2 < j0 - 2; k2++) if (Math.abs(ang[k2] - am) < bd) { bd = Math.abs(ang[k2] - am); sp = k2; } }
        else { sp = i0 + 1; while (sp < j0 - 1 && cum[sp] < mid) sp++; }
        sp = Math.max(i0 + 3, Math.min(j0 - 3, sp)); ts = unit(ang[sp]);
      }
      fit(i0, sp, ta, [-ts[0], -ts[1]], sa, 0, dep + 1);
      fit(sp, j0, ts, tbBack, 0, sb, dep + 1);
    }
    for (k = 0; k + 1 < br.length; k++) fit(br[k], br[k + 1], tg[k], [-tg[k + 1][0], -tg[k + 1][1]], k === 0 ? skipA : 0, k + 2 === br.length ? skipB : 0, 0);
    return true;
  }

  /* Dense boundary points → { start:[x,y], segs:[[x,y] | [c1x,c1y,c2x,c2y,x,y], …] }
   * closed: a loop (points wrap). open: a stretch between two junctions (first and last point stay fixed).
   * Straight runs become exact line segments meeting in one corner anchor, circular runs become arcs with
   * anchors at both ends and the middle, round loops become four-point circles/ellipses. */
  function fitPath(X, Y, closed, opt) {
    var n = X.length, i, k;
    if (closed) {
      if (n < 3) return null;
      if (opt.shapes && n >= 10) { var el = fitEllipse(X, Y, n); if (el) return el; }
    } else {
      if (n < 2) return null;
      if (n === 2) return { start: [X[0], Y[0]], segs: [[X[1], Y[1]]] };
    }
    var last = n - 1;
    // --- Ramer–Douglas–Peucker (finds the structure: straight runs and where they end)
    var EPS = opt.shapes ? 0.75 : 0.6, keep = new Uint8Array(n), stack;
    if (closed) {
      var far = 0, fd = -1;
      for (i = 1; i < n; i++) { var dx0 = X[i] - X[0], dy0 = Y[i] - Y[0], d0 = dx0 * dx0 + dy0 * dy0; if (d0 > fd) { fd = d0; far = i; } }
      keep[0] = 1; keep[far] = 1; stack = [0, far, far, n];
    } else { keep[0] = 1; keep[last] = 1; stack = [0, last]; }
    while (stack.length) {
      var b = stack.pop(), a = stack.pop();
      var bx = X[b % n], by = Y[b % n], ax = X[a], ay = Y[a], ex = bx - ax, ey = by - ay, el2 = ex * ex + ey * ey, md = -1, mi = -1;
      for (i = a + 1; i < b; i++) {
        var px = X[i] - ax, py = Y[i] - ay, dd;
        if (el2 < 1e-12) dd = px * px + py * py; else { var cr = px * ey - py * ex; dd = cr * cr / el2; }
        if (dd > md) { md = dd; mi = i; }
      }
      if (md > EPS * EPS) { keep[mi] = 1; stack.push(a, mi, mi, b); }
    }
    var V = []; for (i = 0; i < n; i++) if (keep[i]) V.push(i);
    var m = V.length, mc = closed ? m : m - 1;                 // vertices, chords
    if (closed && m < 3 && n < 8) return null;

    // --- per-chord measurements
    var len = new Float64Array(mc), bow = new Float64Array(mc), dirx = new Float64Array(mc), diry = new Float64Array(mc), turn = new Float64Array(m);
    for (k = 0; k < mc; k++) {
      var s = V[k], e = k + 1 < m ? V[k + 1] : V[0] + n, cxx = X[e % n] - X[s], cyy = Y[e % n] - Y[s], L = Math.sqrt(cxx * cxx + cyy * cyy) || 1e-9;
      var st = e - s >= 3 ? lineStat(X, Y, s, e, n) : { bow: 0, max: 0 };
      len[k] = L; bow[k] = st.max > 0.85 ? 9 : st.bow; dirx[k] = cxx / L; diry[k] = cyy / L;
    }
    for (k = 0; k < m; k++) {
      if (!closed && (k === 0 || k === m - 1)) { turn[k] = Math.PI; continue; }
      var p = (k + mc - 1) % mc, c = k % mc; turn[k] = Math.acos(Math.max(-1, Math.min(1, dirx[p] * dirx[c] + diry[p] * diry[c])));
    }
    var SHARP = 0.52, straight = new Uint8Array(mc);           // 30 degrees
    if (opt.shapes) for (k = 0; k < mc; k++) {
      var lp = closed ? len[(k + mc - 1) % mc] : (k > 0 ? len[k - 1] : 0), ln = closed ? len[(k + 1) % mc] : (k + 1 < mc ? len[k + 1] : 0);
      var t0 = turn[k], t1 = turn[(k + 1) % m], ab = Math.abs(bow[k]);
      if ((len[k] >= 10 && ab < 0.1 && (len[k] >= 3 * Math.max(lp, ln) || t0 >= SHARP || t1 >= SHARP)) ||
          (len[k] >= 3 && ab < 0.2 && t0 >= SHARP && t1 >= SHARP)) straight[k] = 1;
    }

    // --- corners: sharp direction change measured over an arc-length window
    var win = Math.max(opt.shapes ? 5 : 4, opt.tolerance * 3.5), cosThr = Math.cos(opt.cornerAngle * Math.PI / 180), isB = new Uint8Array(m);
    function walk(from, step) {
      var acc = 0, j = from, q, guard = 0;
      while (acc < win && guard++ < n) {
        q = j + step; if (closed) q = (q + n) % n; else if (q < 0 || q > last) break;
        acc += Math.sqrt((X[q] - X[j]) * (X[q] - X[j]) + (Y[q] - Y[j]) * (Y[q] - Y[j])); j = q;
      }
      return j;
    }
    for (k = 0; k < m; k++) {
      if (!closed && (k === 0 || k === m - 1)) { isB[k] = 1; continue; }
      var cv = V[k], pa = walk(cv, -1), pb = walk(cv, 1);
      var v1x = X[cv] - X[pa], v1y = Y[cv] - Y[pa], v2x = X[pb] - X[cv], v2y = Y[pb] - Y[cv];
      var l1 = Math.sqrt(v1x * v1x + v1y * v1y), l2 = Math.sqrt(v2x * v2x + v2y * v2y);
      if (l1 > 1e-9 && l2 > 1e-9 && (v1x * v2x + v1y * v2y) / (l1 * l2) < cosThr) isB[k] = 1;
      if (straight[k % mc] || straight[(k + mc - 1) % mc]) isB[k] = 1;
    }
    var B = []; for (k = 0; k < m; k++) if (isB[k]) B.push(k);
    var out = { start: null, segs: [] }, err = opt.tolerance * opt.tolerance, QX, QY;
    function tangent(at, step, lim) {
      var j = at, acc = 0, q, c2 = 0;
      while (acc < 3 && c2 < lim) { q = j + step; acc += Math.sqrt((QX[q] - QX[j]) * (QX[q] - QX[j]) + (QY[q] - QY[j]) * (QY[q] - QY[j])); j = q; c2++; }
      var tx = QX[j] - QX[at], ty = QY[j] - QY[at], tl = Math.sqrt(tx * tx + ty * ty) || 1;
      return [tx / tl, ty / tl];
    }
    function closedSmooth() {                                  // smooth closed loop (no corner anywhere)
      var st = 0, k2;
      if (opt.smart) {
        // start in the middle of its top, where the outline runs level (as a circle's top point)
        var top = 0, lo, hi, yl, guard;
        for (k2 = 1; k2 < n; k2++) if (Y[k2] < Y[top]) top = k2;
        yl = Y[top] + 0.35; lo = top; hi = top;
        for (guard = 0; guard < n && Y[(lo - 1 + n) % n] < yl; guard++) lo = (lo - 1 + n) % n;
        for (guard = 0; guard < n && Y[(hi + 1) % n] < yl; guard++) hi = (hi + 1) % n;
        st = (lo + (((hi - lo + n) % n) >> 1)) % n;
      }
      QX = new Float64Array(n + 1); QY = new Float64Array(n + 1);
      for (k2 = 0; k2 <= n; k2++) { QX[k2] = X[(st + k2) % n]; QY[k2] = Y[(st + k2) % n]; }
      var ja = walk(st, -1), jb = walk(st, 1), tx0 = X[jb] - X[ja], ty0 = Y[jb] - Y[ja], tl0 = Math.sqrt(tx0 * tx0 + ty0 * ty0) || 1;
      out = { start: [QX[0], QY[0]], segs: [] };
      if (opt.smart) { var dirx = tx0 >= 0 ? 1 : -1; fitApexCurve(QX, QY, n, [dirx, 0], [-dirx, 0], opt.tolerance, out.segs, 0, 0); }
      else fitSection(QX, QY, 0, n, tx0 / tl0, ty0 / tl0, -tx0 / tl0, -ty0 / tl0, err, out.segs, 0);
      return out;
    }
    if (closed && !B.length) return closedSmooth();

    // --- pieces between boundaries: line or curve
    var pieces = [], nb = B.length, npc = closed ? nb : nb - 1;
    for (k = 0; k < npc; k++) {
      var k0 = B[k], k1 = B[(k + 1) % nb], sIdx = V[k0], eIdx = V[k1]; if (closed && eIdx <= sIdx) eIdx += n;
      var P = { a: sIdx, b: eIdx, line: null }, single = !!straight[k0 % mc] && ((k0 + 1) % m === k1 || (!closed && k0 + 1 === k1));
      if (!single && opt.shapes) {
        if (eIdx - sIdx >= 3) { var ws = lineStat(X, Y, sIdx, eIdx, n); if (ws.max <= 0.85 && Math.abs(ws.bow) < 0.1) single = true; }
        else single = true;
      }
      if (single) P.line = lineStat(X, Y, sIdx, eIdx, n).line;
      pieces.push(P);
    }
    var sideDir = null;
    function plen(tp, cap) { var al = 0; for (var q = tp.a; q < tp.b && al < cap; q++) al += Math.sqrt(Math.pow(X[(q + 1) % n] - X[q % n], 2) + Math.pow(Y[(q + 1) % n] - Y[q % n], 2)); return al; }
    if (opt.shapes) {
      // a corner is a single anchor: remove chamfer-sized pieces so the two sides meet in one point
      var minKeep = closed ? 2 : 1, kept = [], dropped = 0;
      for (k = 0; k < pieces.length; k++) {
        if (plen(pieces[k], 4) < 2.2 && pieces.length - dropped > minKeep) { dropped++; continue; }
        kept.push(pieces[k]);
      }
      if (kept.length >= minKeep) pieces = kept;
      if (!closed) { pieces[0].a = 0; pieces[pieces.length - 1].b = last; }
      // two straight pieces in a row that lie on one line are one straight side
      var merged = true;
      while (merged && pieces.length > minKeep) {
        merged = false;
        for (k = 0; k < pieces.length - (closed ? 0 : 1); k++) {
          var pA = pieces[k], pB = pieces[(k + 1) % pieces.length];
          if (!pA.line || !pB.line || pA.line.dx * pB.line.dx + pA.line.dy * pB.line.dy < 0.9976) continue;
          var bEnd = pB.b <= pA.a ? pB.b + n : pB.b; if (bEnd - pA.a >= n) continue;
          var ms = lineStat(X, Y, pA.a, bEnd, n); if (ms.max > 0.85 || Math.abs(ms.bow) >= 0.1) continue;
          pA.b = bEnd; pA.line = ms.line; pieces.splice((k + 1) % pieces.length, 1); merged = true; break;
        }
      }
      if (opt.smart) {
        // where two pieces meet with no corner, there is no point: two curves that run on into each other are
        // one curve, and a short "line" that a curve runs straight into is really the start of that curve
        var walkD = function (from, step, dist) {
          var acc = 0, j2 = from, q2, guard = 0;
          while (acc < dist && guard++ < n) {
            q2 = j2 + step; if (closed) q2 = (q2 + n) % n; else if (q2 < 0 || q2 > last) break;
            acc += Math.sqrt((X[q2 % n] - X[j2 % n]) * (X[q2 % n] - X[j2 % n]) + (Y[q2 % n] - Y[j2 % n]) * (Y[q2 % n] - Y[j2 % n])); j2 = q2;
          }
          return j2 % n;
        };
        sideDir = function (tp, atEnd, off, Wmax) {
          if (tp.line) return [tp.line.dx, tp.line.dy];
          var pl = plen(tp, 1e9), o1 = Math.min(off || 1.5, pl * 0.3), Wd = Math.max(o1 + 2, Math.min(o1 + (Wmax || 8.5), pl * 0.45)), f, t3, dxx, dyy, dl;
          if (atEnd) { f = walkD(tp.b % n, -1, Wd); t3 = walkD(tp.b % n, -1, o1); dxx = X[t3] - X[f]; dyy = Y[t3] - Y[f]; }
          else { f = walkD(tp.a % n, 1, o1); t3 = walkD(tp.a % n, 1, Wd); dxx = X[t3] - X[f]; dyy = Y[t3] - Y[f]; }
          dl = Math.sqrt(dxx * dxx + dyy * dyy); return dl > 1e-9 ? [dxx / dl, dyy / dl] : null;
        };
        var smoothJoin = function (A1, B1) { var u1 = sideDir(A1, true), u2 = sideDir(B1, false); return !!(u1 && u2 && u1[0] * u2[0] + u1[1] * u2[1] > 0.966); };
        var shortLine = function (ln, cv) {
          var l0 = plen(ln, 1e9), lc = plen(cv, 1e9);
          if (l0 < Math.max(6, Math.min(30, lc * 0.25))) return true;
          return l0 < lc * 0.25 && Math.abs(lineStat(X, Y, ln.a, ln.b, n).bow) >= 0.05;   // a true line bows < 0.01
        };
        var changed = true;
        while (changed && pieces.length > minKeep) {
          changed = false;
          for (k = 0; k < pieces.length; k++) {
            var nk = (k + 1) % pieces.length; if (!closed && nk === 0) break;
            var A1 = pieces[k], B1 = pieces[nk];
            if (A1.line && B1.line) continue;
            if (A1.line ? !shortLine(A1, B1) : B1.line ? !shortLine(B1, A1) : false) continue;
            if (!smoothJoin(A1, B1)) continue;
            A1.b = A1.b + ((B1.b - A1.b) % n + n) % n; A1.line = null;
            pieces.splice(nk, 1); if (nk < k) k--; changed = true; break;
          }
        }
        if (!closed) { pieces[0].a = 0; pieces[pieces.length - 1].b = last; }
        if (closed && pieces.length === 1 && !pieces[0].line && smoothJoin(pieces[0], pieces[0])) return closedSmooth();
      }
    }
    var np = pieces.length;
    // --- how far the image rounds each corner: about 2 px over the sine of half the wedge, so a sharp
    //     wedge (where O or C runs into the Y) is rounded much further than a right angle
    var skA = new Float64Array(np), skB = new Float64Array(np), smart = opt.shapes && opt.smart && sideDir;
    for (k = 0; k < np; k++) {
      var sk0 = 2.5;
      if (smart && (closed || k > 0)) {
        var pv = pieces[(k + np - 1) % np], dpv = sideDir(pv, true, 4, 12), dcu = sideDir(pieces[k], false, 4, 12);
        if (dpv && dcu) {
          var cs = Math.max(-1, Math.min(1, dpv[0] * dcu[0] + dpv[1] * dcu[1])), wedge = Math.PI - Math.acos(cs);
          sk0 = Math.max(2.5, Math.min(12, 2.2 / Math.max(0.05, Math.sin(wedge / 2))));
        }
      }
      skA[k] = sk0; skB[(k + np - 1) % np] = sk0;
    }
    if (!closed) skB[np - 1] = 2.5;
    // where a line meets a curve, the corner is where the line crosses the curve carried on past its
    // rounded pixels (a short circle fitted just beyond them)
    function lineMeetsCurve(ln, cv, curveEndsHere, sk, ox, oy) {
      var lc = plen(cv, 1e9), Wc = Math.max(6, Math.min(40, lc * 0.2)), xs = [], ys = [], acc = 0, j2 = curveEndsHere ? cv.b : cv.a, st2 = curveEndsHere ? -1 : 1, guard = 0, q2;
      while (acc < sk + Wc && guard++ < n) {
        q2 = j2 + st2; if (!closed && (q2 < 0 || q2 > last)) break;
        acc += Math.sqrt((X[((q2 % n) + n) % n] - X[((j2 % n) + n) % n]) * (X[((q2 % n) + n) % n] - X[((j2 % n) + n) % n]) + (Y[((q2 % n) + n) % n] - Y[((j2 % n) + n) % n]) * (Y[((q2 % n) + n) % n] - Y[((j2 % n) + n) % n]));
        j2 = q2; if (acc >= sk) { xs.push(X[((j2 % n) + n) % n]); ys.push(Y[((j2 % n) + n) % n]); }
      }
      if (xs.length < 5) return null;
      var c = fitCircle(Float64Array.from(xs), Float64Array.from(ys), xs.length), best = null;
      if (c && c.dev < 1 && c.r < 50 * Wc) {
        var fx = ln.px - c.cx, fy = ln.py - c.cy, b = ln.dx * fx + ln.dy * fy, cc = fx * fx + fy * fy - c.r * c.r, disc = b * b - cc;
        if (disc >= 0) {
          var r1 = -b - Math.sqrt(disc), r2 = -b + Math.sqrt(disc), pA = [ln.px + ln.dx * r1, ln.py + ln.dy * r1], pB = [ln.px + ln.dx * r2, ln.py + ln.dy * r2];
          best = (pA[0] - ox) * (pA[0] - ox) + (pA[1] - oy) * (pA[1] - oy) <= (pB[0] - ox) * (pB[0] - ox) + (pB[1] - oy) * (pB[1] - oy) ? pA : pB;
        }
      } else {
        var cl = lsqLine(Float64Array.from(xs), Float64Array.from(ys), 0, xs.length - 1, xs.length);
        best = meetLines(ln, cl);
      }
      if (!best) return null;
      var lim2 = Math.max(6, sk * 2);
      return (best[0] - ox) * (best[0] - ox) + (best[1] - oy) * (best[1] - oy) <= lim2 * lim2 ? best : null;
    }
    // --- junction points: sharp intersection of two lines, or the point pulled onto the one line
    var J = [];
    for (k = 0; k < np; k++) {
      var cur = pieces[k], ox = X[cur.a % n], oy = Y[cur.a % n], pt = [ox, oy], cand = null;
      if (closed || k > 0) {
        var prv = pieces[(k + np - 1) % np];
        if (cur.line && prv.line && np > 1) cand = meetLines(prv.line, cur.line);
        else if (smart && cur.line && skA[k] > 2.5) cand = lineMeetsCurve(cur.line, prv, true, skA[k], ox, oy) || projLine(cur.line, ox, oy);
        else if (smart && prv.line && skA[k] > 2.5) cand = lineMeetsCurve(prv.line, cur, false, skA[k], ox, oy) || projLine(prv.line, ox, oy);
        else if (cur.line) cand = projLine(cur.line, ox, oy);
        else if (prv.line) cand = projLine(prv.line, ox, oy);
        var lim3 = Math.max(4, skA[k] * 2);
        if (cand && (cand[0] - ox) * (cand[0] - ox) + (cand[1] - oy) * (cand[1] - oy) <= lim3 * lim3) pt = cand;
      }
      J.push(pt);
    }
    J.push(closed ? J[0] : [X[last], Y[last]]);
    out.start = [J[0][0], J[0][1]];
    for (k = 0; k < np; k++) {
      var pc = pieces[k], S = J[k], E = J[k + 1];
      var prevP = closed || k > 0 ? pieces[(k + np - 1) % np] : null, nextP = closed || k < np - 1 ? pieces[(k + 1) % np] : null;
      if (pc.line) { out.segs.push([E[0], E[1]]); continue; }
      var cnt = pc.b - pc.a;
      QX = new Float64Array(cnt + 1); QY = new Float64Array(cnt + 1);
      for (i = 0; i <= cnt; i++) { QX[i] = X[(pc.a + i) % n]; QY[i] = Y[(pc.a + i) % n]; }
      QX[0] = S[0]; QY[0] = S[1]; QX[cnt] = E[0]; QY[cnt] = E[1];
      if (!(opt.shapes && opt.smart)) {
        if (opt.shapes && cnt >= 6) {
          var circ0 = fitCircle(QX, QY, cnt + 1);
          if (circ0 && circ0.dev <= 0.5 && circ0.r >= 2 && circ0.r < 20000 && arcSegs(QX, QY, cnt, circ0, out.segs)) continue;
        }
        var u1 = tangent(0, 1, cnt), u2 = tangent(cnt, -1, cnt);
        if (prevP && prevP.line && prevP.line.dx * u1[0] + prevP.line.dy * u1[1] > 0.9) u1 = [prevP.line.dx, prevP.line.dy];
        if (nextP && nextP.line && -(nextP.line.dx * u2[0] + nextP.line.dy * u2[1]) > 0.9) u2 = [-nextP.line.dx, -nextP.line.dy];
        fitSection(QX, QY, 0, cnt, u1[0], u1[1], u2[0], u2[1], err, out.segs, 0);
        continue;
      }
      // ends: a line the curve runs smoothly out of gives the direction exactly; at a corner the
      // direction is read just past the corner's rounded pixels, which are not judged either
      var cq = cumLen(QX, QY, cnt), sa = skA[k], sb = skB[k];
      var t1 = endTangent(QX, QY, cq, cnt, false, sa), t2 = endTangent(QX, QY, cq, cnt, true, sb), e0;
      var freeA = true, freeB = true;
      if (prevP && prevP.line) { e0 = endTangent(QX, QY, cq, cnt, false, 0); if (prevP.line.dx * e0[0] + prevP.line.dy * e0[1] > 0.95) { t1 = [prevP.line.dx, prevP.line.dy]; sa = 0; freeA = false; } }
      if (nextP && nextP.line) { e0 = endTangent(QX, QY, cq, cnt, true, 0); if (-(nextP.line.dx * e0[0] + nextP.line.dy * e0[1]) > 0.95) { t2 = [-nextP.line.dx, -nextP.line.dy]; sb = 0; freeB = false; } }
      if (cnt >= 6) {
        var ia = 0, ib = cnt;
        while (ia < cnt && cq[ia] < sa) ia++;
        while (ib > 0 && cq[cnt] - cq[ib] < sb) ib--;
        if (ib - ia >= 6) {
          var circ = fitCircle(QX.subarray(ia, ib + 1), QY.subarray(ia, ib + 1), ib - ia + 1);
          if (circ && circ.dev <= 0.5 && circ.r >= 2 && circ.r < 20000 && arcApex(QX, QY, cnt, circ, out.segs)) continue;
        }
      }
      fitApexCurve(QX, QY, cnt, t1, t2, opt.tolerance, out.segs, sa, sb, freeA, freeB);
    }
    return out;
  }

  function polyArea(poly) {
    var a = 0, n = poly.length / 2;
    for (var i = 0; i < n; i++) { var j = (i + 1) % n; a += poly[i * 2] * poly[j * 2 + 1] - poly[j * 2] * poly[i * 2 + 1]; }
    return a / 2;
  }

  /* ------------------------------------------------------------------ main entry
   * img: {data: Uint8ClampedArray RGBA, width, height}
   * opts: colors, tolerance (px), cornerAngle (deg), despeckle (px²), blur (px),
   *       mode 'stacked' | 'cutout', scale (output units per pixel), palette (optional fixed) */
  VF.vectorize = function (img, opts, onProgress) {
    opts = opts || {};
    var o = {
      colors: opts.colors || 12, tolerance: opts.tolerance || 0.8, cornerAngle: opts.cornerAngle || 60,
      despeckle: opts.despeckle == null ? 8 : opts.despeckle, blur: opts.blur || 0,
      mode: opts.mode === 'cutout' ? 'cutout' : 'stacked', scale: opts.scale || 1, shapes: opts.shapes !== false, smart: opts.smart !== false
    };
    var w = img.width, h = img.height, n = w * h, i, k;
    o.diag = Math.sqrt(w * w + h * h);
    var data = o.blur > 0 ? boxBlur(img.data, w, h, o.blur | 0) : img.data;
    if (onProgress) onProgress(0.05, '색상 분석');
    var q = VF.quantize(data, w, h, o.colors);
    if (o.shapes) { VF.cleanBands(q.idx, data, w, h, q.palette); VF.cleanBands(q.idx, data, w, h, q.palette); }
    VF.despeckle(q.idx, w, h, o.despeckle);
    var K = q.palette.length, area = new Float64Array(K), anyTransparent = false;
    for (i = 0; i < n; i++) { if (q.idx[i] === 255) anyTransparent = true; else area[q.idx[i]]++; }
    var order = [];
    for (k = 0; k < K; k++) if (area[k] > 0) order.push(k);
    order.sort(function (a, b) { return area[b] - area[a]; });
    var rank = new Int16Array(256).fill(-1);
    for (i = 0; i < order.length; i++) rank[order[i]] = i;

    var layers = [], mask = new Uint8Array(n), s = o.scale, stackQ = null, geom = makeGeom(q.idx, data, w, h, q.palette), fitCache = {};
    for (var li = 0; li < order.length; li++) {
      var c = order[li], paths = [];
      if (onProgress) onProgress(0.1 + 0.9 * li / order.length, '패스 추적 ' + (li + 1) + '/' + order.length);
      if (o.mode === 'stacked' && li === 0 && !anyTransparent && order.length === 1) {
        paths.push({ start: [0, 0], segs: [[w, 0], [w, h], [0, h], [0, 0]] });
      } else {
        if (o.mode === 'stacked') {
          // this colour, plus every higher region that touches it (so nothing shows through at the seams)
          var qq = stackQ || (stackQ = new Int32Array(n)), qh = 0, qt = 0, pp, xx, nb, dd2;
          for (i = 0; i < n; i++) mask[i] = q.idx[i] === c ? 1 : 0;
          for (i = 0; i < n; i++) if (mask[i] === 1 && q.idx[i] === c) {
            xx = i % w;
            for (dd2 = 0; dd2 < 4; dd2++) {
              nb = dd2 === 0 ? (xx > 0 ? i - 1 : -1) : dd2 === 1 ? (xx < w - 1 ? i + 1 : -1) : dd2 === 2 ? i - w : i + w;
              if (nb >= 0 && nb < n && !mask[nb] && rank[q.idx[nb]] > li) { mask[nb] = 1; qq[qt++] = nb; }
            }
          }
          while (qh < qt) {
            pp = qq[qh++]; xx = pp % w;
            for (dd2 = 0; dd2 < 4; dd2++) {
              nb = dd2 === 0 ? (xx > 0 ? pp - 1 : -1) : dd2 === 1 ? (xx < w - 1 ? pp + 1 : -1) : dd2 === 2 ? pp - w : pp + w;
              if (nb >= 0 && nb < n && !mask[nb] && rank[q.idx[nb]] > li) { mask[nb] = 1; qq[qt++] = nb; }
            }
          }
        }
        else for (i = 0; i < n; i++) mask[i] = q.idx[i] === c ? 1 : 0;
        var loops = VF.traceMask(mask, w, h);
        for (i = 0; i < loops.length; i++) {
          if (Math.abs(polyArea(loops[i])) < 1.5) continue;
          var fitted = buildLoop(loops[i], geom, fitCache, o);
          if (fitted && fitted.segs.length) paths.push(fitted);
        }
      }
      if (s !== 1) for (i = 0; i < paths.length; i++) {
        var P = paths[i]; P.start[0] *= s; P.start[1] *= s;
        for (var j = 0; j < P.segs.length; j++) for (var m = 0; m < P.segs[j].length; m++) P.segs[j][m] *= s;
      }
      var anchors = 0;
      for (i = 0; i < paths.length; i++) anchors += paths[i].segs.length;
      var hx = hexOf(q.palette[c]);
      layers.push({
        id: 'VF_' + pad2(li + 1) + '_' + hx, name: pad2(li + 1) + ' #' + hx, hex: '#' + hx,
        color: q.palette[c], share: area[c] / n, paths: paths, anchors: anchors, visible: true
      });
    }
    if (onProgress) onProgress(1, '완료');
    return { width: w * s, height: h * s, mode: o.mode, layers: layers };
  };

  /* ------------------------------------------------------------------ exporters */
  function visibleLayers(doc) { return doc.layers.filter(function (l) { return l.visible !== false && l.paths.length; }); }

  VF.pathData = function (layer) {
    var d = [], i, j, P, sg;
    for (i = 0; i < layer.paths.length; i++) {
      P = layer.paths[i]; d.push('M' + num(P.start[0]) + ' ' + num(P.start[1]));
      for (j = 0; j < P.segs.length; j++) {
        sg = P.segs[j];
        if (sg.length === 2) d.push('L' + num(sg[0]) + ' ' + num(sg[1]));
        else d.push('C' + num(sg[0]) + ' ' + num(sg[1]) + ' ' + num(sg[2]) + ' ' + num(sg[3]) + ' ' + num(sg[4]) + ' ' + num(sg[5]));
      }
      if (!P.open) d.push('Z');
    }
    return d.join('');
  };

  VF.toSVG = function (doc, o) {
    o = o || {};
    var W = num(doc.width), H = num(doc.height), L = visibleLayers(doc), s = [];
    s.push('<?xml version="1.0" encoding="UTF-8"?>');
    s.push('<svg xmlns="http://www.w3.org/2000/svg" xmlns:i="http://ns.adobe.com/AdobeIllustrator/10.0/" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">');
    for (var i = 0; i < L.length; i++) {
      s.push('<g id="' + L[i].id + '" i:layer="yes" data-name="' + L[i].name + '">' +
        (o.outline ? '<path fill="none" stroke="' + (o.stroke || '#000') + '" stroke-width="' + (o.strokeWidth || 1) + '" d="' :
          L[i].stroke !== undefined ? '<path fill="none" stroke="' + L[i].hex + '" stroke-width="' + num(L[i].stroke) + '" d="' : '<path fill="' + L[i].hex + '" d="') +
        VF.pathData(L[i]) + '"/></g>');
    }
    s.push('</svg>');
    return s.join('\n');
  };

  function psPaths(layer, H, ops) {
    var s = [], i, j, P, sg;
    for (i = 0; i < layer.paths.length; i++) {
      P = layer.paths[i]; s.push(num(P.start[0]) + ' ' + num(H - P.start[1]) + ' ' + ops.m);
      for (j = 0; j < P.segs.length; j++) {
        sg = P.segs[j];
        if (sg.length === 2) s.push(num(sg[0]) + ' ' + num(H - sg[1]) + ' ' + ops.l);
        else s.push(num(sg[0]) + ' ' + num(H - sg[1]) + ' ' + num(sg[2]) + ' ' + num(H - sg[3]) + ' ' + num(sg[4]) + ' ' + num(H - sg[5]) + ' ' + ops.c);
      }
      s.push(P.open && ops.open !== undefined ? ops.open : ops.close);
    }
    return s.join('\n');
  }
  function rgb01(c) { return (c[0] / 255).toFixed(4) + ' ' + (c[1] / 255).toFixed(4) + ' ' + (c[2] / 255).toFixed(4); }

  /* Legacy Illustrator (AI 7) script format: plain-text, real layers, RGB fills.
   * The prolog defines the same operators in PostScript so the file also renders as EPS. */
  VF.toAI = function (doc, title) {
    var W = Math.ceil(doc.width), H = Math.ceil(doc.height), L = visibleLayers(doc), s = [];
    title = (title || 'vectorforge').replace(/[()\\]/g, '');
    s.push('%!PS-Adobe-3.0 EPSF-3.0');
    s.push('%%Creator: Adobe Illustrator(R) 7.0');
    s.push('%%For: (VectorForge) ()');
    s.push('%%Title: (' + title + '.ai)');
    s.push('%%BoundingBox: 0 0 ' + W + ' ' + H);
    s.push('%%HiResBoundingBox: 0 0 ' + num(doc.width) + ' ' + num(doc.height));
    s.push('%%DocumentProcessColors: Cyan Magenta Yellow Black');
    s.push('%AI5_FileFormat 3.0');
    s.push('%AI3_ColorUsage: Color');
    s.push('%AI7_ImageSettings: 0');
    s.push('%%RGBProcessColor: 0 0 0 ([Registration])');
    s.push('%AI3_TemplateBox: ' + num(W / 2) + ' ' + num(H / 2) + ' ' + num(W / 2) + ' ' + num(H / 2));
    s.push('%AI3_TileBox: 0 0 ' + W + ' ' + H);
    s.push('%AI3_DocumentPreview: None');
    s.push('%AI5_ArtSize: ' + W + ' ' + H);
    s.push('%AI5_RulerUnits: 6');
    s.push('%AI5_ArtFlags: 0 0 0 1 0 0 1 0 0');
    s.push('%AI5_TargetResolution: 800');
    s.push('%AI5_NumLayers: ' + L.length);
    s.push('%AI5_OpenToView: 0 ' + H + ' 1 1200 800 18 0 0 6 43 0 0');
    s.push('%AI5_OpenViewLayers: ' + new Array(L.length + 1).join('7'));
    s.push('%%PageOrigin:0 0');
    s.push('%%EndComments');
    s.push('%%BeginProlog');
    s.push('%%BeginResource: procset VectorForge_AI_compat 1.0 0');
    s.push('/VFdict 40 dict def VFdict begin');
    s.push('/vfc 0 def');
    s.push('/m {moveto} bind def /L {lineto} bind def /l {lineto} bind def');
    s.push('/C {curveto} bind def /c {curveto} bind def');
    s.push('/f {closepath vfc 0 eq {fill} if} bind def');
    s.push('/*u {/vfc 1 def newpath} bind def /*U {/vfc 0 def fill} bind def');
    s.push('/Xa {setrgbcolor} bind def /A {pop} bind def /O {pop} bind def');
    s.push('/Lb {10 {pop} repeat} bind def /Ln {pop} bind def /LB {} def');
    s.push('/XA {setrgbcolor} bind def /R {pop} bind def /w {setlinewidth} bind def /s {closepath stroke} bind def /S {stroke} bind def');
    s.push('end');
    s.push('%%EndResource');
    s.push('%%EndProlog');
    s.push('%%BeginSetup');
    s.push('VFdict begin');
    s.push('%%EndSetup');
    var ops = { m: 'm', l: 'L', c: 'C', close: 'f' };
    for (var i = 0; i < L.length; i++) {
      s.push('%AI5_BeginLayer');
      s.push('1 1 1 1 0 0 ' + (i % 8) + ' ' + L[i].color[0] + ' ' + L[i].color[1] + ' ' + L[i].color[2] + ' Lb');
      s.push('(' + L[i].name + ') Ln');
      s.push('0 A');
      if (L[i].stroke !== undefined) {                           // a layer of lines: each path stroked, none filled
        s.push('0 R');
        s.push(rgb01(L[i].color) + ' XA');
        s.push(num(L[i].stroke) + ' w');
        s.push(psPaths(L[i], doc.height, { m: 'm', l: 'L', c: 'C', close: 's', open: 'S' }));
      } else {
        s.push('*u');
        s.push('0 O');
        s.push(rgb01(L[i].color) + ' Xa');
        s.push(psPaths(L[i], doc.height, ops));
        s.push('*U');
      }
      s.push('LB');
      s.push('%AI5_EndLayer--');
    }
    s.push('%%PageTrailer');
    s.push('gsave annotatepage grestore showpage');
    s.push('%%Trailer');
    s.push('end');
    s.push('%%EOF');
    return s.join('\n') + '\n';
  };

  VF.toEPS = function (doc, title) {
    var W = Math.ceil(doc.width), H = Math.ceil(doc.height), L = visibleLayers(doc), s = [];
    s.push('%!PS-Adobe-3.0 EPSF-3.0');
    s.push('%%Creator: VectorForge');
    s.push('%%Title: (' + (title || 'vectorforge').replace(/[()\\]/g, '') + ')');
    s.push('%%BoundingBox: 0 0 ' + W + ' ' + H);
    s.push('%%HiResBoundingBox: 0 0 ' + num(doc.width) + ' ' + num(doc.height));
    s.push('%%LanguageLevel: 2');
    s.push('%%EndComments');
    s.push('/m {moveto} bind def /l {lineto} bind def /c {curveto} bind def /h {closepath} bind def');
    var ops = { m: 'm', l: 'l', c: 'c', close: 'h' };
    for (var i = 0; i < L.length; i++) {
      s.push('% layer ' + L[i].name);
      s.push(rgb01(L[i].color) + ' setrgbcolor newpath');
      if (L[i].stroke !== undefined) s.push(num(L[i].stroke) + ' setlinewidth');
      s.push(psPaths(L[i], doc.height, L[i].stroke !== undefined ? { m: 'm', l: 'l', c: 'c', close: 'h', open: '' } : ops));
      s.push(L[i].stroke !== undefined ? 'stroke' : 'fill');
    }
    s.push('showpage');
    s.push('%%EOF');
    return s.join('\n') + '\n';
  };

  /* PDF 1.5 with one optional-content group (layer) per colour. ASCII only. */
  VF.toPDF = function (doc) {
    var W = num(doc.width), H = num(doc.height), L = visibleLayers(doc), i;
    var ops = { m: 'm', l: 'l', c: 'c', close: 'h' }, cs = [];
    for (i = 0; i < L.length; i++) {
      cs.push('/OC /L' + i + ' BDC');
      cs.push(rgb01(L[i].color) + (L[i].stroke !== undefined ? ' RG\n' + num(L[i].stroke) + ' w' : ' rg'));
      cs.push(psPaths(L[i], doc.height, L[i].stroke !== undefined ? { m: 'm', l: 'l', c: 'c', close: 'h', open: '' } : ops));
      cs.push(L[i].stroke !== undefined ? 'S' : 'f');
      cs.push('EMC');
    }
    var content = cs.join('\n') + '\n', objs = [], refs = [], props = [];
    for (i = 0; i < L.length; i++) { refs.push((5 + i) + ' 0 R'); props.push('/L' + i + ' ' + (5 + i) + ' 0 R'); }
    objs.push('<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [' + refs.join(' ') + '] /D << /Order [' + refs.join(' ') + '] /ON [' + refs.join(' ') + '] >> >> >>');
    objs.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + W + ' ' + H + '] /Contents 4 0 R /Resources << /Properties << ' + props.join(' ') + ' >> >> >>');
    objs.push('<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream');
    for (i = 0; i < L.length; i++) objs.push('<< /Type /OCG /Name (' + L[i].name + ') >>');
    var out = '%PDF-1.5\n', offs = [];
    for (i = 0; i < objs.length; i++) { offs.push(out.length); out += (i + 1) + ' 0 obj\n' + objs[i] + '\nendobj\n'; }
    var xref = out.length;
    out += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n';
    for (i = 0; i < offs.length; i++) out += ('0000000000' + offs[i]).slice(-10) + ' 00000 n \n';
    out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    return out;
  };

  /* Minimal store-only ZIP writer. files: [{name, data: string | Uint8Array}] → Uint8Array */
  VF.zip = function (files) {
    var crcT = VF._crcT;
    if (!crcT) { crcT = VF._crcT = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); crcT[n] = c >>> 0; } }
    function utf8(str) {
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
      var e = unescape(encodeURIComponent(str)), a = new Uint8Array(e.length); for (var i = 0; i < e.length; i++) a[i] = e.charCodeAt(i); return a;
    }
    var parts = [], central = [], off = 0, i;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    for (i = 0; i < files.length; i++) {
      var name = utf8(files[i].name), d = typeof files[i].data === 'string' ? utf8(files[i].data) : files[i].data, crc = 0xFFFFFFFF;
      for (var j = 0; j < d.length; j++) crc = crcT[(crc ^ d[j]) & 255] ^ (crc >>> 8);
      crc = (crc ^ 0xFFFFFFFF) >>> 0;
      var common = [].concat(u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(d.length), u32(d.length), u16(name.length), u16(0));
      var lh = new Uint8Array([0x50, 0x4B, 3, 4].concat(common));
      parts.push(lh, name, d);
      central.push(new Uint8Array([0x50, 0x4B, 1, 2].concat(u16(20), common, u16(0), u16(0), u16(0), u32(0), u32(off))), name);
      off += lh.length + name.length + d.length;
    }
    var cs = 0; for (i = 0; i < central.length; i++) cs += central[i].length;
    var end = new Uint8Array([0x50, 0x4B, 5, 6].concat(u16(0), u16(0), u16(files.length), u16(files.length), u32(cs), u32(off), u16(0)));
    var all = parts.concat(central, [end]), total = 0;
    for (i = 0; i < all.length; i++) total += all[i].length;
    var out = new Uint8Array(total), p = 0;
    for (i = 0; i < all.length; i++) { out.set(all[i], p); p += all[i].length; }
    return out;
  };

  /* ------------------------------------------------------------------ opening vector files (.ai, .pdf)
   * VF.readVector(bytes) reads the filled paths of an Illustrator file: the PDF part of a current .ai
   * (saved with "Create PDF Compatible File"), a plain PDF, or the older PostScript .ai that VF.toAI writes.
   * → Promise of { width, height, objects: [{ color: [r,g,b], rule: 'nz' | 'eo', subs: [{start, segs, closed}],
   *                stroke: line width (only on a line that is not filled) }],
   *                anchors, skipped: { gradient, image, text } }   (y down, document units)
   * A path that is both filled and stroked is read as its fill.
   * VF.simplify(vec, opts) then lays the anchors again by the same rules as a traced image. */
  function latin1(u8, a, b) {
    var s = '', CH = 0x8000;
    for (var i = a; i < b; i += CH) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(b, i + CH)));
    return s;
  }
  function inflate(u8) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('no DecompressionStream'));
    var ds = new DecompressionStream('deflate'), wr = ds.writable.getWriter(), rd = ds.readable.getReader(), parts = [], total = 0;
    wr.write(u8).catch(function () {}); wr.close().catch(function () {});
    function pump() { return rd.read().then(function (r) { if (r.done) return null; parts.push(r.value); total += r.value.length; return pump(); }); }
    return pump().then(function () {
      var out = new Uint8Array(total), p = 0;
      for (var i = 0; i < parts.length; i++) { out.set(parts[i], p); p += parts[i].length; }
      return out;
    });
  }

  /* PDF syntax: numbers are numbers, /Name → {n}, (string) → {s}, [..] → array, <<..>> → {d}, 3 0 R → {r:3}, anything else → {op} */
  var PDF_DELIM = '()<>[]{}/%';
  function Lex(s, p) { this.s = s; this.p = p || 0; }
  Lex.prototype.ws = function () {
    var s = this.s, c;
    for (;;) {
      c = s.charCodeAt(this.p);
      if (c === 37) { while (this.p < s.length && (c = s.charCodeAt(this.p)) !== 10 && c !== 13) this.p++; }
      else if (c === 0 || c === 9 || c === 10 || c === 12 || c === 13 || c === 32) this.p++;
      else break;
    }
  };
  Lex.prototype.word = function () {
    var s = this.s, a = this.p, c;
    while (this.p < s.length) { c = s.charCodeAt(this.p); if (c <= 32 || PDF_DELIM.indexOf(s.charAt(this.p)) >= 0) break; this.p++; }
    return s.slice(a, this.p);
  };
  Lex.prototype.value = function (refs) {
    this.ws();
    var s = this.s, c = s.charAt(this.p), a, d, k, v, w, depth;
    if (this.p >= s.length) return undefined;
    if (c === '/') { this.p++; return { n: this.word().replace(/#([0-9A-Fa-f]{2})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); }) }; }
    if (c === '(') {
      a = ++this.p; depth = 1;
      while (this.p < s.length && depth > 0) { c = s.charAt(this.p); if (c === '\\') this.p++; else if (c === '(') depth++; else if (c === ')') depth--; this.p++; }
      return { s: s.slice(a, this.p - 1) };
    }
    if (c === '<') {
      if (s.charAt(this.p + 1) === '<') {
        this.p += 2; d = {};
        for (;;) {
          this.ws();
          if (this.p >= s.length) break;
          if (s.charAt(this.p) === '>') { this.p += 2; break; }
          k = this.value(); v = this.value(refs);
          if (v === undefined) break;
          if (k && k.n !== undefined) d[k.n] = v;
        }
        return { d: d };
      }
      a = s.indexOf('>', this.p); if (a < 0) a = s.length;
      v = s.slice(this.p + 1, a); this.p = a + 1; return { s: v, hex: true };
    }
    if (c === '[') {
      this.p++; a = [];
      for (;;) {
        this.ws();
        if (this.p >= s.length) break;
        if (s.charAt(this.p) === ']') { this.p++; break; }
        v = this.value(refs); if (v === undefined) break;
        a.push(v);
      }
      return a;
    }
    if (PDF_DELIM.indexOf(c) >= 0) { this.p++; return { op: c }; }
    w = this.word();
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(w)) {
      v = parseFloat(w);
      if (refs && /^\d+$/.test(w)) {
        var m = /^[\x00\t\n\f\r ]+\d+[\x00\t\n\f\r ]+R(?![^\x00\t\n\f\r \/\[\]<>()])/.exec(s.substr(this.p, 32));
        if (m) { this.p += m[0].length; return { r: v }; }
      }
      return v;
    }
    return { op: w };
  };

  function PdfDoc(u8) { this.u8 = u8; this.s = latin1(u8, 0, u8.length); this.objs = {}; }
  PdfDoc.prototype.scan = function () {
    var s = this.s, re = /(\d+)[ \t\r\n]+\d+[ \t\r\n]+obj(?![A-Za-z0-9])/g, m, lx, v, o, p, len, e, k;
    while ((m = re.exec(s))) {
      lx = new Lex(s, re.lastIndex); v = lx.value(true);
      if (v === undefined) break;
      o = { v: v }; lx.ws();
      if (v && v.d && s.substr(lx.p, 6) === 'stream') {
        p = lx.p + 6; if (s.charAt(p) === '\r') p++; if (s.charAt(p) === '\n') p++;
        len = v.d.Length; e = -1;
        if (typeof len === 'number' && /^[\r\n ]*endstream/.test(s.substr(p + len, 20))) e = p + len;
        if (e < 0) { e = s.indexOf('endstream', p); if (e < 0) e = s.length; o.loose = true; }
        o.a = p; o.b = e; re.lastIndex = e;
      } else re.lastIndex = lx.p;
      this.objs[+m[1]] = o;
    }
    for (k in this.objs) {                                     // a length kept in another object
      o = this.objs[k];
      if (o.loose && o.v.d.Length && o.v.d.Length.r !== undefined) {
        len = this.get(o.v.d.Length);
        if (typeof len === 'number' && o.a + len <= o.b) { o.b = o.a + len; o.loose = false; }
      }
    }
  };
  PdfDoc.prototype.get = function (v) {
    var g = 0, o;
    while (v && v.r !== undefined && g++ < 20) { o = this.objs[v.r]; v = o ? o.v : undefined; }
    return v;
  };
  PdfDoc.prototype.rec = function (v) {                         // the object a reference points at (for its stream)
    var g = 0, o = null;
    while (v && v.r !== undefined && g++ < 20) { o = this.objs[v.r]; v = o ? o.v : undefined; }
    return o;
  };
  PdfDoc.prototype.stream = function (o) {
    var self = this, raw = this.u8.subarray(o.a, o.b), f = this.get(o.v.d.Filter), list = f === undefined ? [] : Array.isArray(f) ? f : [f], pr = Promise.resolve(raw);
    list.forEach(function (x) {
      x = self.get(x); var nm = x && x.n;
      pr = pr.then(function (d) {
        if (nm !== 'FlateDecode' && nm !== 'Fl') throw new Error('filter ' + nm);
        return inflate(d).catch(function (e) {                   // the line end before "endstream" is not part of the data
          var cut = d.length; if (!o.loose) throw e;
          if (cut && d[cut - 1] === 10) cut--; if (cut && d[cut - 1] === 13) cut--;
          return inflate(d.subarray(0, cut));
        });
      });
    });
    return pr;
  };
  PdfDoc.prototype.expand = function () {                       // objects packed inside object streams
    var self = this, list = [], k, o;
    for (k in this.objs) { o = this.objs[k]; if (o.a !== undefined && o.v.d.Type && o.v.d.Type.n === 'ObjStm') list.push(o); }
    return list.reduce(function (pr, st) {
      return pr.then(function () {
        return self.stream(st).then(function (d) {
          var s = latin1(d, 0, d.length), N = self.get(st.v.d.N) | 0, first = self.get(st.v.d.First) | 0, lx = new Lex(s, 0), pairs = [], i, num, off, v;
          for (i = 0; i < N; i++) { num = lx.value(); off = lx.value(); if (typeof num !== 'number' || typeof off !== 'number') break; pairs.push([num, off]); }
          for (i = 0; i < pairs.length; i++) {
            if (self.objs[pairs[i][0]]) continue;
            v = new Lex(s, first + pairs[i][1]).value(true);
            if (v !== undefined) self.objs[pairs[i][0]] = { v: v };
          }
        }, function () {});
      });
    }, Promise.resolve());
  };
  PdfDoc.prototype.page = function () {
    var self = this, k, v, root = null, pg = null;
    for (k in this.objs) { v = this.objs[k].v; if (v && v.d && v.d.Type && v.d.Type.n === 'Catalog') root = v; }
    function leaf(node, depth) {
      node = self.get(node); if (!node || !node.d || depth > 40) return null;
      var kids = self.get(node.d.Kids), i, r;
      if (Array.isArray(kids)) { for (i = 0; i < kids.length; i++) { r = leaf(kids[i], depth + 1); if (r) return r; } return null; }
      return node.d.Contents !== undefined || (node.d.Type && node.d.Type.n === 'Page') ? node : null;
    }
    if (root) pg = leaf(root.d.Pages, 0);
    if (!pg) for (k in this.objs) { v = this.objs[k].v; if (v && v.d && v.d.Type && v.d.Type.n === 'Page') { pg = v; break; } }
    return pg;
  };
  PdfDoc.prototype.inherit = function (pg, key) {
    var n = pg, g = 0;
    while (n && n.d && g++ < 40) { if (n.d[key] !== undefined) return this.get(n.d[key]); n = this.get(n.d.Parent); }
    return undefined;
  };

  function gray255(g) { g = Math.round(Math.max(0, Math.min(1, g)) * 255); return [g, g, g]; }
  function rgb255(r, g, b) { return [Math.round(Math.max(0, Math.min(1, r)) * 255), Math.round(Math.max(0, Math.min(1, g)) * 255), Math.round(Math.max(0, Math.min(1, b)) * 255)]; }
  function cmyk255(c, m, y, k) { return rgb255((1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)); }
  function matMul(m, n) {                                       // m first, then n
    return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
      m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  }
  function newVec() { return { width: 0, height: 0, objects: [], anchors: 0, skipped: { gradient: 0, image: 0, text: 0 } }; }
  function nums(a) { var o = [], i; for (i = 0; i < a.length; i++) if (typeof a[i] === 'number') o.push(a[i]); return o; }

  /* A stream that is not unpacked yet stops the reading with {need}; it is unpacked and the page is read again. */
  function pdfData(rec) { if (!rec || rec.a === undefined) return new Uint8Array(0); if (rec.data) return rec.data; throw { need: rec }; }

  function pdfSpace(doc, res, v, depth) {                       // colour space → { kind, alt, fn }
    v = doc.get(v); depth = depth || 0;
    if (!v || depth > 6) return { kind: 'gray' };
    if (v.n !== undefined) {
      if (v.n === 'DeviceGray' || v.n === 'G' || v.n === 'CalGray') return { kind: 'gray' };
      if (v.n === 'DeviceRGB' || v.n === 'RGB' || v.n === 'CalRGB') return { kind: 'rgb' };
      if (v.n === 'DeviceCMYK' || v.n === 'CMYK') return { kind: 'cmyk' };
      if (v.n === 'Pattern') return { kind: 'pattern' };
      var table = res && doc.get(res.d.ColorSpace);
      return table && table.d && table.d[v.n] !== undefined ? pdfSpace(doc, res, table.d[v.n], depth + 1) : { kind: 'gray' };
    }
    if (!Array.isArray(v) || !v.length) return { kind: 'gray' };
    var t = doc.get(v[0]), name = t && t.n;
    if (name === 'ICCBased') { var prof = doc.get(v[1]), N = prof && prof.d ? doc.get(prof.d.N) : 3; return { kind: N === 1 ? 'gray' : N === 4 ? 'cmyk' : 'rgb' }; }
    if (name === 'CalRGB') return { kind: 'rgb' };
    if (name === 'CalGray') return { kind: 'gray' };
    if (name === 'Lab') return { kind: 'lab' };
    if (name === 'Pattern') return { kind: 'pattern' };
    if (name === 'Separation' || name === 'DeviceN') return { kind: 'tint', alt: pdfSpace(doc, res, v[2], depth + 1), fn: v[3] };
    return { kind: 'gray' };
  }
  function pdfFunction(doc, fnRef, input, depth) {              // tint transform → colour in the alternate space, or null
    var rec = fnRef && fnRef.r !== undefined ? doc.rec(fnRef) : null, f = doc.get(fnRef), d = f && f.d, t = input[0], i, out = [];
    if (!d || (depth || 0) > 4) return null;
    var type = doc.get(d.FunctionType), dom = nums(doc.get(d.Domain) || [0, 1]);
    t = Math.max(dom[0] === undefined ? 0 : dom[0], Math.min(dom[1] === undefined ? 1 : dom[1], t));
    if (type === 2 && input.length === 1) {
      var c0 = nums(doc.get(d.C0) || [0]), c1 = nums(doc.get(d.C1) || [1]), n = doc.get(d.N) || 1;
      for (i = 0; i < c0.length; i++) out.push(c0[i] + Math.pow(t, n) * ((c1[i] === undefined ? c0[i] : c1[i]) - c0[i]));
      return out;
    }
    if (type === 3 && input.length === 1) {
      var fns = doc.get(d.Functions) || [], bounds = nums(doc.get(d.Bounds) || []), enc = nums(doc.get(d.Encode) || []), k = 0;
      while (k < bounds.length && t >= bounds[k]) k++;
      var lo = k === 0 ? dom[0] : bounds[k - 1], hi = k === bounds.length ? dom[1] : bounds[k], e0 = enc[k * 2] === undefined ? 0 : enc[k * 2], e1 = enc[k * 2 + 1] === undefined ? 1 : enc[k * 2 + 1];
      return fns[k] === undefined ? null : pdfFunction(doc, fns[k], [hi > lo ? e0 + (t - lo) / (hi - lo) * (e1 - e0) : e0], (depth || 0) + 1);
    }
    if (type === 0 && input.length === 1 && rec && rec.a !== undefined) {
      var data = pdfData(rec), size = nums(doc.get(d.Size) || [2])[0], bps = doc.get(d.BitsPerSample) || 8, range = nums(doc.get(d.Range) || []), m = range.length / 2;
      if ((bps !== 8 && bps !== 16) || !m || size < 2) return null;
      var pos = (t - dom[0]) / ((dom[1] - dom[0]) || 1) * (size - 1), i0 = Math.max(0, Math.min(size - 2, Math.floor(pos))), fr = pos - i0, by = bps / 8, mx = bps === 8 ? 255 : 65535;
      var smp = function (idx, c) { var q = (idx * m + c) * by; return (by === 1 ? data[q] : data[q] * 256 + data[q + 1]) / mx; };
      for (i = 0; i < m; i++) { var sv = smp(i0, i) * (1 - fr) + smp(i0 + 1, i) * fr; out.push(range[i * 2] + sv * (range[i * 2 + 1] - range[i * 2])); }
      return out;
    }
    return null;
  }
  function pdfColor(doc, cs, c) {
    if (!cs || cs.kind === 'pattern') return null;
    if (cs.kind === 'gray') return gray255(c[0] === undefined ? 0 : c[0]);
    if (cs.kind === 'rgb') return c.length >= 3 ? rgb255(c[0], c[1], c[2]) : [0, 0, 0];
    if (cs.kind === 'cmyk') return c.length >= 4 ? cmyk255(c[0], c[1], c[2], c[3]) : [0, 0, 0];
    if (cs.kind === 'lab') return gray255((c[0] || 0) / 100);
    if (cs.kind === 'tint') {
      var alt = pdfFunction(doc, cs.fn, c, 0);
      if (alt && cs.alt.kind !== 'tint') return pdfColor(doc, cs.alt, alt);
      return gray255(1 - (c[0] || 0));                         // a tint that cannot be worked out: shades of black
    }
    return [0, 0, 0];
  }

  function pdfRun(doc, str, res, gs0, out, depth) {
    var lx = new Lex(str, 0), st = [], v, op, gs = gs0, saved = [], subs = [], cur = null, cx = 0, cy = 0, sx = 0, sy = 0, a, p, q, r;
    function pt(x, y) { var m = gs.ctm; return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    function open() { if (!cur) { cur = { start: pt(cx, cy), segs: [] }; subs.push(cur); sx = cx; sy = cy; } }
    function copy(g) { return { ctm: g.ctm, fill: g.fill, cs: g.cs, line: g.line, lcs: g.lcs, lw: g.lw }; }
    while ((v = lx.value()) !== undefined) {
      if (typeof v !== 'object' || v === null || Array.isArray(v) || v.op === undefined) { st.push(v); continue; }
      op = v.op; a = nums(st);
      switch (op) {
        case 'q': saved.push(copy(gs)); break;
        case 'Q': if (saved.length) gs = saved.pop(); break;
        case 'cm': if (a.length >= 6) gs.ctm = matMul(a.slice(-6), gs.ctm); break;
        case 'm': if (a.length >= 2) { cx = a[0]; cy = a[1]; cur = null; open(); } break;
        case 'l': if (a.length >= 2) { open(); cur.segs.push(pt(a[0], a[1])); cx = a[0]; cy = a[1]; } break;
        case 'c': if (a.length >= 6) { open(); p = pt(a[0], a[1]); q = pt(a[2], a[3]); r = pt(a[4], a[5]); cur.segs.push([p[0], p[1], q[0], q[1], r[0], r[1]]); cx = a[4]; cy = a[5]; } break;
        case 'v': if (a.length >= 4) { open(); p = pt(cx, cy); q = pt(a[0], a[1]); r = pt(a[2], a[3]); cur.segs.push([p[0], p[1], q[0], q[1], r[0], r[1]]); cx = a[2]; cy = a[3]; } break;
        case 'y': if (a.length >= 4) { open(); p = pt(a[0], a[1]); r = pt(a[2], a[3]); cur.segs.push([p[0], p[1], r[0], r[1], r[0], r[1]]); cx = a[2]; cy = a[3]; } break;
        case 'h': if (cur) { cur.closed = true; cx = sx; cy = sy; cur = null; } break;
        case 're': if (a.length >= 4) {
          cx = a[0]; cy = a[1]; cur = null; open();
          cur.segs.push(pt(a[0] + a[2], a[1]), pt(a[0] + a[2], a[1] + a[3]), pt(a[0], a[1] + a[3]), pt(a[0], a[1])); cur.closed = true; cur = null;
        } break;
        case 'f': case 'F': case 'f*': case 'B': case 'B*': case 'b': case 'b*':
          if (subs.length) { if (gs.fill) out.objects.push({ color: gs.fill, rule: op.indexOf('*') >= 0 ? 'eo' : 'nz', subs: subs }); else out.skipped.gradient++; }
          subs = []; cur = null; break;
        case 'S': case 's':
          if (subs.length) {
            if (op === 's' && cur) cur.closed = true;
            if (gs.line) { var mm = gs.ctm; out.objects.push({ color: gs.line, rule: 'nz', subs: subs, stroke: gs.lw * Math.sqrt(Math.abs(mm[0] * mm[3] - mm[1] * mm[2])) }); } else out.skipped.gradient++;
          }
          subs = []; cur = null; break;
        case 'w': if (a.length) gs.lw = a[0]; break;
        case 'G': if (a.length) { gs.lcs = { kind: 'gray' }; gs.line = gray255(a[0]); } break;
        case 'RG': if (a.length >= 3) { gs.lcs = { kind: 'rgb' }; gs.line = rgb255(a[0], a[1], a[2]); } break;
        case 'K': if (a.length >= 4) { gs.lcs = { kind: 'cmyk' }; gs.line = cmyk255(a[0], a[1], a[2], a[3]); } break;
        case 'CS': if (st.length) { gs.lcs = pdfSpace(doc, res, st[st.length - 1]); gs.line = gs.lcs.kind === 'pattern' ? null : [0, 0, 0]; } break;
        case 'SC': case 'SCN':
          gs.line = st.length && st[st.length - 1] && st[st.length - 1].n !== undefined ? null : pdfColor(doc, gs.lcs, a); break;
        case 'n': subs = []; cur = null; break;
        case 'g': if (a.length) { gs.cs = { kind: 'gray' }; gs.fill = gray255(a[0]); } break;
        case 'rg': if (a.length >= 3) { gs.cs = { kind: 'rgb' }; gs.fill = rgb255(a[0], a[1], a[2]); } break;
        case 'k': if (a.length >= 4) { gs.cs = { kind: 'cmyk' }; gs.fill = cmyk255(a[0], a[1], a[2], a[3]); } break;
        case 'cs': if (st.length) { gs.cs = pdfSpace(doc, res, st[st.length - 1]); gs.fill = gs.cs.kind === 'pattern' ? null : [0, 0, 0]; } break;
        case 'sc': case 'scn':
          gs.fill = st.length && st[st.length - 1] && st[st.length - 1].n !== undefined ? null : pdfColor(doc, gs.cs, a); break;
        case 'sh': out.skipped.gradient++; break;
        case 'BT': out.skipped.text++; break;
        case 'BI': p = /[\x00\t\n\f\r ]EI(?![A-Za-z0-9])/.exec(str.slice(lx.p)); lx.p = p ? lx.p + p.index + 3 : str.length; out.skipped.image++; break;
        case 'Do':
          if (st.length && st[st.length - 1] && st[st.length - 1].n !== undefined && depth < 8) {
            var xo = res && doc.get(res.d.XObject), ref = xo && xo.d ? xo.d[st[st.length - 1].n] : undefined, rec = ref !== undefined ? doc.rec(ref) : null;
            if (rec && rec.v && rec.v.d) {
              var sub = doc.get(rec.v.d.Subtype);
              if (sub && sub.n === 'Form') {
                var mt = nums(doc.get(rec.v.d.Matrix) || []), fres = doc.get(rec.v.d.Resources), g2 = copy(gs), body = pdfData(rec);
                if (mt.length >= 6) g2.ctm = matMul(mt, gs.ctm);
                pdfRun(doc, latin1(body, 0, body.length), fres && fres.d ? fres : res, g2, out, depth + 1);
              } else out.skipped.image++;
            }
          }
          break;
        default: break;
      }
      st.length = 0;
    }
  }

  var MSG_OPEN = 'AI 파일을 읽지 못했습니다. 일러스트레이터에서 [PDF 호환 파일 만들기]를 켜고 다시 저장해 보세요.';
  var MSG_NONE = '이 파일에서 패스를 찾지 못했습니다. 글자는 윤곽선 만들기로 바꾼 뒤 다시 저장해 보세요.';

  /* device coordinates → document: origin at the top left of the box, y down */
  function finishVec(out, box) {
    var i, j, k, o, s, sg, an = 0, keep = [];
    if (!box) {
      box = [Infinity, Infinity, -Infinity, -Infinity];
      for (i = 0; i < out.objects.length; i++) for (j = 0; j < out.objects[i].subs.length; j++) {
        s = out.objects[i].subs[j]; var all = [s.start].concat(s.segs);
        for (k = 0; k < all.length; k++) { var x = all[k][all[k].length - 2], y = all[k][all[k].length - 1]; if (x < box[0]) box[0] = x; if (x > box[2]) box[2] = x; if (y < box[1]) box[1] = y; if (y > box[3]) box[3] = y; }
      }
    }
    var x0 = Math.min(box[0], box[2]), y1 = Math.max(box[1], box[3]);
    out.width = Math.abs(box[2] - box[0]); out.height = Math.abs(box[3] - box[1]);
    for (i = 0; i < out.objects.length; i++) {
      o = out.objects[i]; var subs = [];
      for (j = 0; j < o.subs.length; j++) {
        s = o.subs[j]; if (s.segs.length < (o.stroke !== undefined ? 1 : 2)) continue;
        s.start = [s.start[0] - x0, y1 - s.start[1]];
        for (k = 0; k < s.segs.length; k++) { sg = s.segs[k]; for (var q = 0; q < sg.length; q += 2) { sg[q] -= x0; sg[q + 1] = y1 - sg[q + 1]; } }
        var cl = o.stroke === undefined || !!s.closed; an += s.segs.length + (cl ? 0 : 1); subs.push({ start: s.start, segs: s.segs, closed: cl });
      }
      if (subs.length) { o.subs = subs; keep.push(o); }
    }
    out.objects = keep; out.anchors = an;
    if (!keep.length || !(out.width > 0) || !(out.height > 0)) throw new Error(MSG_NONE);
    return out;
  }

  function readPDF(u8) {
    var doc = new PdfDoc(u8); doc.scan();
    return doc.expand().then(function () {
      var pg = doc.page(); if (!pg) throw new Error(MSG_OPEN);
      var box = nums(doc.inherit(pg, 'MediaBox') || []), res = doc.inherit(pg, 'Resources'), c = pg.d.Contents, recs = [];
      if (c !== undefined && c.r !== undefined && Array.isArray(doc.get(c))) c = doc.get(c);
      (Array.isArray(c) ? c : c === undefined ? [] : [c]).forEach(function (x) { var r = doc.rec(x); if (r && r.a !== undefined) recs.push(r); });
      function attempt(guard) {
        try {
          var out = newVec(), parts = [], i, d;
          for (i = 0; i < recs.length; i++) { d = pdfData(recs[i]); parts.push(latin1(d, 0, d.length)); }
          pdfRun(doc, parts.join('\n'), res && res.d ? res : null, { ctm: [1, 0, 0, 1, 0, 0], fill: [0, 0, 0], cs: { kind: 'gray' }, line: [0, 0, 0], lcs: { kind: 'gray' }, lw: 1 }, out, 0);
          return Promise.resolve(finishVec(out, box.length >= 4 ? box : null));
        } catch (e) {
          if (!e || !e.need || guard > 200) return Promise.reject(e instanceof Error ? e : new Error(MSG_OPEN));
          return doc.stream(e.need).then(function (d2) { e.need.data = d2; }, function () { e.need.data = new Uint8Array(0); }).then(function () { return attempt(guard + 1); });
        }
      }
      return attempt(0);
    });
  }

  /* The PostScript form of .ai (Illustrator 8 and older, and the files VF.toAI writes) */
  function readPS(s) {
    var out = newVec(), box = null, m = /%%HiResBoundingBox:\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/.exec(s) || /%%BoundingBox:\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/.exec(s);
    if (m) box = [+m[1], +m[2], +m[3], +m[4]];
    var at = s.indexOf('%%EndSetup'), lines = s.slice(at < 0 ? 0 : at).split(/\r\n|\r|\n/), st = [], subs = [], cur = null, cx = 0, cy = 0;
    var fill = [0, 0, 0], ink = [0, 0, 0], lw = 1, rule = 'nz', comp = null, depth = 0, skipData = false, inText = false, li, ti, toks, t, a, n;
    function open() { if (!cur) { cur = { start: [cx, cy], segs: [] }; subs.push(cur); } }
    function paint(doFill, closed) {
      if (subs.length) {
        if (!doFill) { if (ink) { subs.forEach(function (q) { q.closed = closed; }); out.objects.push({ color: ink, rule: 'nz', subs: subs, stroke: lw }); } else out.skipped.gradient++; }
        else if (!fill) out.skipped.gradient++;
        else if (comp) { if (!comp.color) { comp.color = fill; comp.rule = rule; } comp.subs = comp.subs.concat(subs); }
        else out.objects.push({ color: fill, rule: rule, subs: subs });
      }
      subs = []; cur = null;
    }
    for (li = 0; li < lines.length; li++) {
      var line = lines[li];
      if (line.charAt(0) === '%') {
        if (/^%%Begin(Data|Binary)|^%AI5_BeginRaster|^%AI9_PrivateDataBegin/.test(line)) skipData = true;
        else if (/^%%End(Data|Binary)|^%AI5_EndRaster/.test(line)) skipData = false;
        continue;
      }
      if (skipData) continue;
      toks = line.replace(/\((?:\\.|[^\\()])*\)/g, ' ').split(/[\s\[\]]+/);
      for (ti = 0; ti < toks.length; ti++) {
        t = toks[ti]; if (!t) continue;
        if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) { st.push(parseFloat(t)); continue; }
        if (inText) { if (t === 'TO') inText = false; st.length = 0; continue; }
        a = st; n = a.length;
        switch (t) {
          case 'm': if (n >= 2) { cx = a[n - 2]; cy = a[n - 1]; cur = null; open(); } break;
          case 'l': case 'L': if (n >= 2) { open(); cx = a[n - 2]; cy = a[n - 1]; cur.segs.push([cx, cy]); } break;
          case 'c': case 'C': if (n >= 6) { open(); cur.segs.push(a.slice(n - 6)); cx = a[n - 2]; cy = a[n - 1]; } break;
          case 'v': case 'V': if (n >= 4) { open(); cur.segs.push([cx, cy, a[n - 4], a[n - 3], a[n - 2], a[n - 1]]); cx = a[n - 2]; cy = a[n - 1]; } break;
          case 'y': case 'Y': if (n >= 4) { open(); cur.segs.push([a[n - 4], a[n - 3], a[n - 2], a[n - 1], a[n - 2], a[n - 1]]); cx = a[n - 2]; cy = a[n - 1]; } break;
          case 'f': case 'F': case 'b': case 'B': paint(true); break;
          case 's': paint(false, true); break;
          case 'S': paint(false, false); break;
          case 'w': if (n >= 1) lw = a[n - 1]; break;
          case 'n': case 'N': subs = []; cur = null; break;
          case '*u': if (depth++ === 0) comp = { color: null, rule: rule, subs: [] }; break;
          case '*U': if (depth > 0 && --depth === 0) { if (comp && comp.subs.length && comp.color) out.objects.push(comp); comp = null; } break;
          case 'G': if (n >= 1) ink = gray255(a[n - 1]); break;
          case 'K': if (n >= 4) ink = cmyk255(a[n - 4], a[n - 3], a[n - 2], a[n - 1]); break;
          case 'XA': if (n >= 3) ink = rgb255(a[n - 3], a[n - 2], a[n - 1]); break;
          case 'X': if (n >= 5) { var tl = 1 - a[n - 1]; ink = cmyk255(a[n - 5] * tl, a[n - 4] * tl, a[n - 3] * tl, a[n - 2] * tl); } break;
          case 'XX':
            if (n >= 5 && a[n - 1] === 1) ink = rgb255(a[n - 5], a[n - 4], a[n - 3]);
            else if (n >= 6) { var ty = 1 - a[n - 2]; ink = cmyk255(a[n - 6] * ty, a[n - 5] * ty, a[n - 4] * ty, a[n - 3] * ty); }
            break;
          case 'P': ink = null; break;
          case 'g': if (n >= 1) fill = gray255(a[n - 1]); break;
          case 'k': if (n >= 4) fill = cmyk255(a[n - 4], a[n - 3], a[n - 2], a[n - 1]); break;
          case 'Xa': if (n >= 3) fill = rgb255(a[n - 3], a[n - 2], a[n - 1]); break;
          case 'x': if (n >= 5) { var tn = 1 - a[n - 1]; fill = cmyk255(a[n - 5] * tn, a[n - 4] * tn, a[n - 3] * tn, a[n - 2] * tn); } break;
          case 'Xx':
            if (n >= 5 && a[n - 1] === 1) fill = rgb255(a[n - 5], a[n - 4], a[n - 3]);
            else if (n >= 6) { var tx = 1 - a[n - 2]; fill = cmyk255(a[n - 6] * tx, a[n - 5] * tx, a[n - 4] * tx, a[n - 3] * tx); }
            break;
          case 'XR': if (n >= 1) rule = a[n - 1] ? 'eo' : 'nz'; break;
          case 'p': case 'Bg': fill = null; break;
          case 'To': inText = true; out.skipped.text++; break;
          case 'XI': case 'XF': out.skipped.image++; break;
          default: break;
        }
        st.length = 0;
      }
    }
    return finishVec(out, box);
  }

  VF.readVector = function (bytes) {
    try {
      var u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), head = latin1(u8, 0, Math.min(u8.length, 2048));
      if (head.indexOf('%PDF-') >= 0) return readPDF(u8).catch(function (e) { throw e && e.message === MSG_NONE ? e : new Error(MSG_OPEN); });
      if (head.indexOf('%!PS') >= 0) return Promise.resolve(readPS(latin1(u8, 0, u8.length)));
      return Promise.reject(new Error(MSG_OPEN));
    } catch (e) { return Promise.reject(e instanceof Error ? e : new Error(MSG_OPEN)); }
  };

  /* ------------------------------------------------------------------ laying the anchors of vector paths again
   * Each outline is walked as closely spaced points (about one per working pixel, the document's long side
   * being opts.work pixels) and fitted by fitPath, the same step a traced image goes through: straight sides
   * become lines, round loops four-point circles, a corner one anchor, a curve gets points at its extremes.
   * A result that strays from the original outline is not used: the outline is fitted plainly, or kept as it was.
   * opts.bump (working px, 0 = off) first irons out unevenness up to that size (see thinSub). */
  function walkSub(sub, k, X, Y, open) {
    var px = sub.start[0] * k, py = sub.start[1] * k, i, j, sg, n, x, y, t, u;
    function add(qx, qy) { var l = X.length; if (!l || Math.abs(X[l - 1] - qx) > 1e-4 || Math.abs(Y[l - 1] - qy) > 1e-4) { X.push(qx); Y.push(qy); } }
    function line(ex, ey) { n = Math.max(1, Math.ceil(Math.sqrt((ex - px) * (ex - px) + (ey - py) * (ey - py)))); for (j = 1; j <= n; j++) add(px + (ex - px) * j / n, py + (ey - py) * j / n); px = ex; py = ey; }
    add(px, py);
    for (i = 0; i < sub.segs.length; i++) {
      sg = sub.segs[i];
      if (sg.length === 2) { line(sg[0] * k, sg[1] * k); continue; }
      var x1 = sg[0] * k, y1 = sg[1] * k, x2 = sg[2] * k, y2 = sg[3] * k, x3 = sg[4] * k, y3 = sg[5] * k;
      n = Math.max(2, Math.min(6000, Math.ceil(Math.sqrt((x1 - px) * (x1 - px) + (y1 - py) * (y1 - py)) + Math.sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1)) + Math.sqrt((x3 - x2) * (x3 - x2) + (y3 - y2) * (y3 - y2)))));
      for (j = 1; j <= n; j++) {
        t = j / n; u = 1 - t;
        x = u * u * u * px + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3; y = u * u * u * py + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
        add(x, y);
      }
      px = x3; py = y3;
    }
    if (open) return;
    line(sub.start[0] * k, sub.start[1] * k);                  // a filled outline is closed
    if (X.length > 1 && Math.abs(X[X.length - 1] - X[0]) < 1e-4 && Math.abs(Y[Y.length - 1] - Y[0]) < 1e-4) { X.pop(); Y.pop(); }
  }
  function ringArea(X, Y) { var a = 0, n = X.length, i, j; for (i = 0; i < n; i++) { j = (i + 1) % n; a += X[i] * Y[j] - X[j] * Y[i]; } return a / 2; }
  function inRing(x, y, X, Y) {
    var c = false, n = X.length, i, j;
    for (i = 0, j = n - 1; i < n; j = i++) if ((Y[i] > y) !== (Y[j] > y) && x < (X[j] - X[i]) * (y - Y[i]) / (Y[j] - Y[i]) + X[i]) c = !c;
    return c;
  }
  /* the furthest any sampled point of ring A lies from ring B */
  function strayOf(AX, AY, BX, BY, open) {
    var na = AX.length, nb = BX.length - (open ? 1 : 0), sa = Math.max(1, Math.floor(na / 500)), worst = 0, i, j, k2;
    for (i = 0; i < na; i += sa) {
      var x = AX[i], y = AY[i], best = Infinity;
      for (j = 0; j < nb; j++) {
        k2 = j + 1 === BX.length ? 0 : j + 1;
        var ex = BX[k2] - BX[j], ey = BY[k2] - BY[j], l2 = ex * ex + ey * ey, t = l2 > 1e-12 ? ((x - BX[j]) * ex + (y - BY[j]) * ey) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        var dx = BX[j] + ex * t - x, dy = BY[j] + ey * t - y, d = dx * dx + dy * dy;
        if (d < best) { best = d; if (best <= worst) break; }
      }
      if (best > worst) worst = best;
    }
    return Math.sqrt(worst);
  }
  /* Fewer anchors from the anchors a path already has: starting at one anchor, the pieces after it are joined
   * into one line or one cubic for as far as that still lies within tol of them. The directions at the anchors
   * that stay are the path's own, so its corners stay corners and nothing is moved. A straight side (a line of
   * 8 px or more) only ever joins lines that continue it: where it meets a curve the anchor stays. → working pixels
   *
   * With bump > 0 it irons out small unevenness instead: a short stretch (up to 12 × bump long) is replaced by one
   * curve that runs on smoothly from the outline before it into the outline after it, when the stretch never
   * leaves that curve by more than bump. Everything else is left exactly as it is. */
  function thinSub(sub, k, open, tol, bump) {
    var A = [[sub.start[0] * k, sub.start[1] * k]], S = [], PX = [], PY = [], i, j, sg, e, m;
    function dir(ax, ay, bx, by) { var l = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)); return l > 1e-7 ? [(bx - ax) / l, (by - ay) / l] : null; }
    function push(g) {
      e = A[A.length - 1];
      if (g.length === 2 && Math.abs(g[0] - e[0]) < 1e-6 && Math.abs(g[1] - e[1]) < 1e-6) return;
      var x = [], y = []; walkSub({ start: e, segs: [g] }, 1, x, y, true);
      if (x.length < 2) return;
      S.push(g); A.push([g[g.length - 2], g[g.length - 1]]); PX.push(x); PY.push(y);
    }
    for (i = 0; i < sub.segs.length; i++) { sg = sub.segs[i].slice(); for (j = 0; j < sg.length; j++) sg[j] *= k; push(sg); }
    if (!open) push([A[0][0], A[0][1]]);
    m = S.length; if (m < (open ? 1 : 2)) return null;
    function outT(q) { var p = A[q], g = S[q]; return g.length === 2 ? dir(p[0], p[1], g[0], g[1]) : dir(p[0], p[1], g[0], g[1]) || dir(p[0], p[1], g[2], g[3]) || dir(p[0], p[1], g[4], g[5]); }
    function inT(q) { var p = A[q], g = S[q]; return g.length === 2 ? dir(p[0], p[1], g[0], g[1]) : dir(g[2], g[3], g[4], g[5]) || dir(g[0], g[1], g[4], g[5]) || dir(p[0], p[1], g[4], g[5]); }
    var first = 0;
    if (!open) {                                                // a loop starts at its sharpest corner, which stays
      var sharp = -1;
      for (i = 0; i < m; i++) { var a1 = inT((i + m - 1) % m), a2 = outT(i), tn = a1 && a2 ? Math.acos(Math.max(-1, Math.min(1, a1[0] * a2[0] + a1[1] * a2[1]))) : 0; if (tn > sharp) { sharp = tn; first = i; } }
    }
    function isSide(q) { var g = S[q], p = A[q]; return g.length === 2 && (g[0] - p[0]) * (g[0] - p[0]) + (g[1] - p[1]) * (g[1] - p[1]) >= 64; }
    var out = [], pos = 0, most = open ? m : m - 1;
    if (bump > 0) {
      var lastT = open ? null : inT((first + m - 1) % m), wide = bump * 10;
      while (pos < m) {
        var b0 = (first + pos) % m, bEnd = pos + 1, bSeg = S[b0].slice(), bT = inT(b0), tA = lastT || outT(b0), BX = PX[b0].slice(), BY = PY[b0].slice(), run = 0, c2;
        for (c2 = 1; c2 < BX.length; c2++) run += Math.sqrt((BX[c2] - BX[c2 - 1]) * (BX[c2] - BX[c2 - 1]) + (BY[c2] - BY[c2 - 1]) * (BY[c2] - BY[c2 - 1]));
        for (j = pos + 2; j <= m && j - pos <= most && tA && !isSide(b0); j++) {
          var b1 = (first + j - 1) % m, px = PX[b1], py = PY[b1], tB;
          if (isSide(b1)) break;
          for (c2 = 1; c2 < px.length; c2++) { run += Math.sqrt((px[c2] - px[c2 - 1]) * (px[c2] - px[c2 - 1]) + (py[c2] - py[c2 - 1]) * (py[c2] - py[c2 - 1])); BX.push(px[c2]); BY.push(py[c2]); }
          if (run > wide) break;
          tB = !open || j < m ? outT((first + j) % m) : inT(b1);
          var bc = BX.length - 1, gx = BX[bc] - BX[0], gy = BY[bc] - BY[0], gl = Math.sqrt(gx * gx + gy * gy);
          if (bc < 3 || gl < 1) continue;
          // the directions at the two ends: the outline's own on either side of the end anchor, whichever fits;
          // one that points away from the far end would make a hook, so it is not tried
          var bfx = Float64Array.from(BX), bfy = Float64Array.from(BY), bcum = cumLen(bfx, bfy, bc), cA = [tA, outT(b0)], cB = [tB, inT(b1)], ia, ib, br = null, brB = null;
          for (ia = 0; ia < 2; ia++) for (ib = 0; ib < 2; ib++) {
            var da = cA[ia], db = cB[ib];
            if (!da || !db || (da[0] * gx + da[1] * gy) / gl < 0.5 || (db[0] * gx + db[1] * gy) / gl < 0.5) continue;
            if (da[0] * db[0] + da[1] * db[1] < 0.7) continue;   // the outline turns across the stretch (a round end, a bend): not a bump
            var one = cubicFit(bfx, bfy, bcum, 0, bc, da, [-db[0], -db[1]], 0, 0);
            if (one && (!br || one.err < br.err - 1e-6)) { br = one; brB = db; }
          }
          if (br && br.err <= bump) { bEnd = j; bSeg = br.b; bT = brB; }
        }
        out.push(bSeg); lastT = bT; pos = bEnd;
      }
      return out.length < (open ? 1 : 2) ? null : { start: [A[first][0], A[first][1]], segs: out };
    }
    while (pos < m) {
      var q0 = (first + pos) % m, bestEnd = pos + 1, bestSeg = S[q0].slice(), fails = 0, t1 = outT(q0), QX = PX[q0].slice(), QY = PY[q0].slice(), side = isSide(q0);
      for (j = pos + 2; j <= m && j - pos <= most && fails < 3 && t1; j++) {
        var q1 = (first + j - 1) % m, t2 = inT(q1), c, cnt, md = 0;
        for (c = 1; c < PX[q1].length; c++) { QX.push(PX[q1][c]); QY.push(PY[q1][c]); }
        cnt = QX.length - 1; if (isSide(q1)) side = true;
        if (!t2) { fails++; continue; }
        var ax = QX[0], ay = QY[0], ex = QX[cnt] - ax, ey = QY[cnt] - ay, l2 = ex * ex + ey * ey;
        for (c = 1; c < cnt; c++) {
          var u = l2 > 1e-12 ? ((QX[c] - ax) * ex + (QY[c] - ay) * ey) / l2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
          var ddx = ax + ex * u - QX[c], ddy = ay + ey * u - QY[c], dd = ddx * ddx + ddy * ddy; if (dd > md) md = dd;
        }
        if (l2 > 1e-12 && Math.sqrt(md) <= tol * 0.5) { bestEnd = j; bestSeg = [QX[cnt], QY[cnt]]; fails = 0; continue; }
        if (cnt < 3 || l2 < 1e-12 || side) { fails++; continue; }
        var fx = Float64Array.from(QX), fy = Float64Array.from(QY), r = cubicFit(fx, fy, cumLen(fx, fy, cnt), 0, cnt, t1, [-t2[0], -t2[1]], 0, 0);
        if (r && r.err <= tol) { bestEnd = j; bestSeg = r.b; fails = 0; } else fails++;
      }
      out.push(bestSeg); pos = bestEnd;
    }
    if (out.length < (open ? 1 : 2)) return null;
    return { start: [A[first][0], A[first][1]], segs: out };
  }
  function scalePath(P, k) {
    var out = { start: [P.start[0] * k, P.start[1] * k], segs: [] }, i, j, s;
    for (i = 0; i < P.segs.length; i++) { s = P.segs[i].slice(); for (j = 0; j < s.length; j++) s[j] *= k; out.segs.push(s); }
    return out;
  }

  VF.simplify = function (vec, opts, onProgress) {
    opts = opts || {};
    var o = { tolerance: opts.tolerance || 0.8, cornerAngle: opts.cornerAngle || 60, shapes: opts.shapes !== false, smart: opts.smart !== false };
    var plain = { tolerance: Math.min(o.tolerance, 0.8), cornerAngle: o.cornerAngle, shapes: false, smart: false };
    // the working size is that of the artwork, not of the page around it
    var W = vec.width, H = vec.height, ex = [Infinity, Infinity, -Infinity, -Infinity];
    vec.objects.forEach(function (ob0) { ob0.subs.forEach(function (s0) {
      [s0.start].concat(s0.segs).forEach(function (q) { var x = q[q.length - 2], y = q[q.length - 1]; if (x < ex[0]) ex[0] = x; if (x > ex[2]) ex[2] = x; if (y < ex[1]) ex[1] = y; if (y > ex[3]) ex[3] = y; });
    }); });
    var k = (opts.work || 1536) / Math.max(1e-6, Math.min(Math.max(W, H), Math.max(ex[2] - ex[0], ex[3] - ex[1]))), minArea = Math.max(1.5, opts.despeckle || 0), lim = Math.max(2, o.tolerance * 2.5);
    var layers = [], boxes = [], kept = 0, dropped = 0, oi, si, i, bump = +opts.bump || 0;
    function iron(sub, open) {                                  // small unevenness taken out first, when asked for
      var r = null;
      if (bump > 0) { try { r = thinSub(sub, k, open, 0, bump); } catch (e) { r = null; } }
      if (!r) return sub;
      r = scalePath(r, 1 / k); r.closed = !open; return r;
    }
    function fit(X, Y, FX, FY, open) {
      var tries = [o, plain], P, t, QX, QY;
      for (t = 0; t < tries.length; t++) {
        try { P = fitPath(X, Y, !open, tries[t]); if (P && tries[t].shapes && tries[t].smart) P = tidyTiny(P, !open, 2); } catch (e) { P = null; }
        if (!P || P.segs.length < (open ? 1 : 2)) continue;
        QX = []; QY = []; walkSub(P, 1, QX, QY, open);
        if (QX.length >= 2 && strayOf(FX, FY, QX, QY, open) <= lim && strayOf(QX, QY, FX, FY, open) <= lim) return P;
      }
      return null;
    }
    /* The anchors are laid by the tracing rules (a circle gets its four points, a curve its extremes). A path
     * drawn with care already has fewer anchors than those rules would give it; such a path keeps its own
     * anchors and only loses the ones it does not need. A path that neither way holds in shape stays as it was. */
    function choose(sub, FXa, FYa, X, Y, open) {
      var a = fit(FXa, FYa, X, Y, open), b = null, QX = [], QY = [];
      if (a && a.segs.length <= sub.segs.length) return a;
      try { b = thinSub(sub, k, open, o.tolerance); } catch (e) { b = null; }
      if (b) { walkSub(b, 1, QX, QY, open); if (!(QX.length >= 2 && strayOf(X, Y, QX, QY, open) <= lim && strayOf(QX, QY, X, Y, open) <= lim)) b = null; }
      return b;
    }
    function place(key, color, bb, paths, area, width) {
      // a layer holds one colour; a shape joins the last layer of its colour unless something painted after
      // that layer lies under it (then it starts a new layer on top, so the stacking stays as drawn)
      var target = -1, li, q, hit;
      for (li = layers.length - 1; li >= 0; li--) {
        if (layers[li].key === key) { target = li; break; }
        hit = false;
        for (q = 0; q < boxes[li].length && !hit; q++) { var b2 = boxes[li][q]; hit = b2[0] < bb[2] && b2[2] > bb[0] && b2[1] < bb[3] && b2[3] > bb[1]; }
        if (hit) break;
      }
      if (target < 0) { layers.push({ key: key, hexKey: hexOf(color), color: color, paths: [], area: 0, stroke: width }); boxes.push([]); target = layers.length - 1; }
      for (q = 0; q < paths.length; q++) layers[target].paths.push(paths[q]);
      layers[target].area += area; boxes[target].push(bb);
    }
    for (oi = 0; oi < vec.objects.length; oi++) {
      var ob = vec.objects[oi], parts = [], big = -1, bb = [Infinity, Infinity, -Infinity, -Infinity];
      if (onProgress && (oi & 15) === 0) onProgress(0.05 + 0.95 * oi / vec.objects.length, '점 정리');
      if (ob.stroke !== undefined) {                             // lines: open or closed, never filled
        var lines = [];
        for (si = 0; si < ob.subs.length; si++) {
          var isOpen = !ob.subs[si].closed, ls = iron(ob.subs[si], isOpen), LX = [], LY = [], len = 0;
          walkSub(ls, k, LX, LY, isOpen);
          for (i = 1; i < LX.length; i++) len += Math.sqrt((LX[i] - LX[i - 1]) * (LX[i] - LX[i - 1]) + (LY[i] - LY[i - 1]) * (LY[i] - LY[i - 1]));
          if (LX.length < (isOpen ? 2 : 3) || len < 2) { dropped++; continue; }
          var LP = choose(ls, Float64Array.from(LX), Float64Array.from(LY), LX, LY, isOpen);
          if (!LP) { LP = scalePath(ls, k); kept++; }
          for (i = 0; i < LX.length; i++) { if (LX[i] < bb[0]) bb[0] = LX[i]; if (LX[i] > bb[2]) bb[2] = LX[i]; if (LY[i] < bb[1]) bb[1] = LY[i]; if (LY[i] > bb[3]) bb[3] = LY[i]; }
          LP = scalePath(LP, 1 / k); if (isOpen) LP.open = true;
          lines.push(LP);
        }
        if (lines.length) place('S' + hexOf(ob.color) + '_' + num(ob.stroke), ob.color, bb, lines, 0, ob.stroke);
        continue;
      }
      for (si = 0; si < ob.subs.length; si++) {
        var X = [], Y = [], sub = iron(ob.subs[si], false);
        walkSub(sub, k, X, Y);
        if (X.length < 3) { dropped++; continue; }
        var ar = ringArea(X, Y);
        if (Math.abs(ar) < minArea) { dropped++; continue; }
        var FX = Float64Array.from(X), FY = Float64Array.from(Y), P = choose(sub, FX, FY, X, Y, false);
        if (!P) { P = scalePath(sub, k); var e = P.segs[P.segs.length - 1]; if (Math.abs(e[e.length - 2] - P.start[0]) > 1e-6 || Math.abs(e[e.length - 1] - P.start[1]) > 1e-6) P.segs.push([P.start[0], P.start[1]]); kept++; }
        for (i = 0; i < X.length; i++) { if (X[i] < bb[0]) bb[0] = X[i]; if (X[i] > bb[2]) bb[2] = X[i]; if (Y[i] < bb[1]) bb[1] = Y[i]; if (Y[i] > bb[3]) bb[3] = Y[i]; }
        parts.push({ P: P, area: ar, X: X, Y: Y });
        if (big < 0 || Math.abs(ar) > Math.abs(parts[big].area)) big = parts.length - 1;
      }
      if (!parts.length) continue;
      // every layer is filled as one compound path: outlines run one way, the holes in them the other
      var flipAll = ob.rule !== 'eo' && parts[big].area < 0, net = 0;
      for (si = 0; si < parts.length; si++) {
        var pp = parts[si], flip = flipAll;
        if (ob.rule === 'eo') {
          var inside = 0; for (i = 0; i < parts.length; i++) if (i !== si && inRing(pp.X[0], pp.Y[0], parts[i].X, parts[i].Y)) inside++;
          flip = (pp.area > 0) !== (inside % 2 === 0);
        }
        if (flip) { pp.P = reversePath(pp.P); pp.area = -pp.area; }
        net += pp.area; pp.P = scalePath(pp.P, 1 / k);
      }
      place('F' + hexOf(ob.color), ob.color, bb, parts.map(function (q) { return q.P; }), Math.abs(net));
    }
    var total = W * k * H * k, outL = [];
    for (i = 0; i < layers.length; i++) {
      var L = layers[i], an = 0; for (si = 0; si < L.paths.length; si++) an += L.paths[si].segs.length + (L.paths[si].open ? 1 : 0);
      outL.push({ id: 'VF_' + pad2(i + 1) + '_' + L.hexKey, name: pad2(i + 1) + ' #' + L.hexKey, hex: '#' + L.hexKey, color: L.color, share: Math.min(1, L.area / total), paths: L.paths, anchors: an, visible: true });
      if (L.stroke !== undefined) outL[i].stroke = L.stroke;
    }
    if (onProgress) onProgress(1, '완료');
    return { width: W, height: H, mode: 'vector', layers: outL, before: vec.anchors, kept: kept, dropped: dropped };
  };

  VF.stats = function (doc) {
    var a = 0, p = 0;
    doc.layers.forEach(function (l) { a += l.anchors; p += l.paths.length; });
    return { layers: doc.layers.length, paths: p, anchors: a };
  };

  // CEP panels with Node enabled define `module` too, so always publish the global as well
  if (root) root.VF = VF;
  if (typeof module !== 'undefined' && module.exports) module.exports = VF;
})(typeof self !== 'undefined' ? self : this);
