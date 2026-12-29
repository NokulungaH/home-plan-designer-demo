/* Builds the 3D model of a generated plan as named mesh groups:
   land, site, roof, and per floor: ext (full walls), cut (walls sliced at chest
   height for the inside view) and in (floors, furniture, stairs). */
(function () {
  'use strict';
  const HP = window.HP, { Mesh, MAT, rgb, near } = HP;
  const BASE = 0.18, CUT = 1.25;
  const C = {
    grass: [0.40, 0.50, 0.24], paving: [0.72, 0.68, 0.61], concrete: [0.70, 0.69, 0.66], tar: [0.33, 0.33, 0.34], kerb: [0.76, 0.75, 0.72],
    white: [0.92, 0.91, 0.88], dark: [0.17, 0.18, 0.19], inside: [0.90, 0.88, 0.84], floorWood: [0.71, 0.55, 0.38], floorTile: [0.80, 0.79, 0.76],
    glass: [0.20, 0.28, 0.33], water: [0.16, 0.55, 0.66], solar: [0.05, 0.08, 0.17], leaf: [0.30, 0.41, 0.19], leaf2: [0.42, 0.47, 0.22], trunk: [0.36, 0.28, 0.21],
    door: [0.42, 0.27, 0.17], fabric: [0.52, 0.56, 0.58], linen: [0.88, 0.86, 0.81], wood: [0.60, 0.43, 0.28], ceramic: [0.94, 0.94, 0.93], tank: [0.24, 0.36, 0.28], brick: [0.60, 0.33, 0.25]
  };
  const shade = (c, k) => c.map((v) => Math.min(1, v * k));

  function build(p) {
    const cfg = p.cfg, W = p.W, D = p.D, H = p.H, S = p.S, e = p.ext;
    const g = { land: new Mesh(), site: new Mesh(), roof: new Mesh() };
    for (let f = 0; f < S; f++) { g['ext' + f] = new Mesh(); g['cut' + f] = new Mesh(); g['in' + f] = new Mesh(); }
    const yb = (f) => BASE + f * H, top = yb(S);
    const wallHex = HP.WALLS[cfg.wall].cols[cfg.wallCol][1];
    const wMat = MAT[cfg.wall], wCol = rgb(wallHex);
    const lum = wCol[0] * 0.3 + wCol[1] * 0.6 + wCol[2] * 0.1;
    const trim = cfg.type === 'rdp' || cfg.type === 'family' && cfg.wall === 'brick' ? C.white : lum < 0.35 && cfg.type !== 'container' ? C.white : C.dark;
    const rCol = rgb(HP.ROOF_COLS[cfg.roofCol][1]);
    const steel = cfg.type === 'container';
    const rMat = MAT[cfg.roofFin];
    const colF = (f) => (steel && f % 2 ? shade(wCol, 0.78) : wCol);
    const cap = p.capColor || C.brick;

    /* ----- walls ----- */
    // Maps a piece of wall to a box. d is depth measured inwards from the outer face.
    function piece(m, side, c, u0, u1, v0, v1, d0, d1, mat, col, faces) {
      if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return;
      const map = { F: [u0, c - d1, u1, c - d0], B: [u0, c + d0, u1, c + d1], R: [c - d1, u0, c - d0, u1], L: [c + d0, u0, c + d1, u1] }[side];
      m.box(map[0], v0, map[1], map[2], v1, map[3], mat, col, faces);
    }
    const inFace = { F: 'nz', B: 'pz', L: 'px', R: 'nx' };
    function wall(m, side, c, a, b, y0, y1, t, holes, col, lim) {
      const faces = { [inFace[side]]: [MAT.plaster, C.inside], py: [MAT.plain, lim ? cap : col] };
      let u = a;
      holes.sort((h, k) => h.u0 - k.u0).forEach((h) => {
        piece(m, side, c, u, h.u0, y0, y1, 0, t, wMat, col, faces);
        piece(m, side, c, h.u0, h.u1, y0, Math.min(y0 + h.v0, y1), 0, t, wMat, col, faces);
        piece(m, side, c, h.u0, h.u1, y0 + h.v1, y1, 0, t, wMat, col, faces);
        u = h.u1;
        fill(m, side, c, h, y0, y1, t);
      });
      piece(m, side, c, u, b, y0, y1, 0, t, wMat, col, faces);
    }
    function fill(m, side, c, h, y0, y1, t) {
      const o = h.o, u0 = h.u0, u1 = h.u1, v0 = y0 + h.v0, v1 = Math.min(y0 + h.v1, y1), fr = 0.055, d = Math.min(0.07, t * 0.4);
      if (v1 <= v0) return;
      const bar = (a, b, q, r, k) => piece(m, side, c, a, b, q, r, d - (k || 0), d + 0.05, MAT.plain, trim);
      if (o.t === 'window' || o.t === 'slide') {
        piece(m, side, c, u0, u1, v0, v1, d + 0.015, d + 0.03, MAT.glass, C.glass);
        bar(u0, u0 + fr, v0, v1); bar(u1 - fr, u1, v0, v1); bar(u0, u1, v0, v0 + fr); if (v1 === y0 + h.v1) bar(u0, u1, v1 - fr, v1);
        const k = Math.max(1, Math.round((u1 - u0) / (o.t === 'slide' ? 1.15 : 0.85)));
        for (let i = 1; i < k; i++) { const a = u0 + ((u1 - u0) * i) / k; bar(a - fr / 2, a + fr / 2, v0, v1); }
        if (o.t === 'window') piece(m, side, c, u0 - 0.05, u1 + 0.05, v0 - 0.07, v0, -0.05, d, MAT.plain, steel ? trim : C.concrete);
      } else if (o.t === 'front') {
        const k = o.dbl ? 2 : 1, w = (u1 - u0) / k;
        for (let i = 0; i < k; i++) {
          piece(m, side, c, u0 + i * w + 0.01, u0 + (i + 1) * w - 0.01, v0, v1, d, d + 0.05, MAT.plain, C.door);
          for (let q = 0; q < 3; q++) { const a = v0 + 0.25 + q * 0.62; if (a + 0.5 < v1) piece(m, side, c, u0 + i * w + 0.17, u0 + (i + 1) * w - 0.17, a, a + 0.48, d - 0.02, d, MAT.plain, shade(C.door, 0.8)); }
        }
        bar(u0 - 0.02, u0 + 0.05, v0, v1, 0.03); bar(u1 - 0.05, u1 + 0.02, v0, v1, 0.03);
      }
    }
    function outline(f) {
      const s = [], pr = f === 0 ? p.projs : [];
      const lp = pr.find((q) => near(q.x0, 0)), rp = pr.find((q) => near(q.x1, W));
      s.push({ side: 'B', c: 0, a: 0, b: W });
      s.push({ side: 'L', c: 0, a: p.te, b: D + (lp ? lp.p : 0) - p.te });
      s.push({ side: 'R', c: W, a: p.te, b: D + (rp ? rp.p : 0) - p.te });
      s.push({ side: 'F', c: D, a: lp ? lp.x1 : 0, b: rp ? rp.x0 : W });
      if (lp) { s.push({ side: 'F', c: D + lp.p, a: 0, b: lp.x1 }); s.push({ side: 'R', c: lp.x1, a: D - p.te, b: D + lp.p - p.te }); }
      if (rp) { s.push({ side: 'F', c: D + rp.p, a: rp.x0, b: W }); s.push({ side: 'L', c: rp.x0, a: D - p.te, b: D + rp.p - p.te }); }
      return s;
    }
    const holesFor = (f, side, c, a, b) => p.opens.filter((o) => o.ext && o.f === f && o.side === side && near(o.horiz ? o.z : o.x, c) && (o.horiz ? o.x : o.z) > a && (o.horiz ? o.x : o.z) < b)
      .map((o) => { const m = o.horiz ? o.x : o.z; return { u0: m - o.w / 2, u1: m + o.w / 2, v0: o.y0, v1: o.y1, o }; });

    for (let f = 0; f < S; f++) {
      const y0 = yb(f), y1 = y0 + H, col = colF(f);
      outline(f).forEach((s) => {
        wall(g['ext' + f], s.side, s.c, s.a, s.b, y0, y1, p.te, holesFor(f, s.side, s.c, s.a, s.b), col);
        wall(g['cut' + f], s.side, s.c, s.a, s.b, y0, y0 + CUT, p.te, holesFor(f, s.side, s.c, s.a, s.b), col, true);
      });
      // inside walls (only seen in the cutaway)
      const m = g['cut' + f], rooms = p.rooms.filter((r) => r.f === f), t = p.ti / 2;
      const inner = (horiz, c, a, b) => {
        const hs = p.opens.filter((o) => !o.ext && o.f === f && o.horiz === horiz && near(horiz ? o.z : o.x, c)).map((o) => { const q = horiz ? o.x : o.z; return [q - o.w / 2, q + o.w / 2]; }).filter((h) => h[1] > a + 0.01 && h[0] < b - 0.01).sort((i, j) => i[0] - j[0]);
        let u = a - t;
        const put = (q, r) => { if (r - q > 0.01) m.box(...(horiz ? [q, y0, c - t, r, y0 + CUT, c + t] : [c - t, y0, q, c + t, y0 + CUT, r]), MAT.plaster, C.inside, { py: [MAT.plain, cap] }); };
        hs.forEach((h) => { put(u, h[0]); u = h[1]; });
        put(u, b + t);
      };
      rooms.forEach((r) => {
        if (!r.ext.R) inner(false, r.x + r.w, r.z + (r.ext.B ? t : 0), Math.min(r.z + r.d, D) - (r.ext.F ? t : 0));
        if (!r.ext.F) inner(true, r.z + r.d, r.x + (r.ext.L ? t : 0), r.x + r.w - (r.ext.R ? t : 0));
        const fl = g['in' + f], wet = ['bath', 'wc', 'scullery', 'hall'].includes(r.k);
        if (!(r.k === 'stair' && f > 0)) fl.box(r.x, y0 - (f ? 0.24 : 0.02), r.z, r.x + r.w, y0 + 0.01, Math.min(r.z + r.d, D + 9), MAT.plain, C.inside, { py: [wet ? MAT.paving : MAT.wood, wet ? C.floorTile : C.floorWood] });
        if (r.k === 'stair' && f < S - 1) {
          const land = 0.9, run = r.id - land, k = Math.max(5, Math.round(run / 0.27)), rise = H / (2 * k + 1), fr = r.door === 'F';
          for (let i = 0; i < k; i++) [[0, i + 1], [1, 2 * k - i]].forEach(([s, q]) => {
            const v0 = (run * i) / k, v1 = (run * (i + 1)) / k, z0 = fr ? r.iz + r.id - v1 : r.iz + v0, x0 = r.ix + (s * r.iw) / 2;
            fl.box(x0, y0 + Math.max(0, q * rise - 0.3), z0, x0 + r.iw / 2 - 0.03, y0 + q * rise, z0 + run / k, MAT.wood, C.wood);
          });
          const lz = fr ? r.iz : r.iz + run;
          fl.box(r.ix, y0 + k * rise - 0.15, lz, r.ix + r.iw, y0 + (k + 0.5) * rise, lz + land, MAT.wood, C.wood);
        }
      });
      furniture(g['in' + f], f, y0 + 0.01);
    }

    function furniture(m, f, y) {
      p.furn.filter((q) => q.f === f && q.t !== 'car').forEach((q) => {
        const b = (h, col, mat, y0) => m.box(q.x, y + (y0 || 0), q.z, q.x + q.w, y + h, q.z + q.d, mat || MAT.plain, col);
        const headBox = (dep, h, col, pad) => {
          pad = pad || 0;
          const x0 = q.hx > 0 ? q.x + q.w - dep : q.x, x1 = q.hx < 0 ? q.x + dep : q.x + q.w, z0 = q.hz > 0 ? q.z + q.d - dep : q.z, z1 = q.hz < 0 ? q.z + dep : q.z + q.d;
          m.box(x0 + pad, y, z0 + pad, x1 - pad, y + h, z1 - pad, MAT.plain, col);
        };
        switch (q.t) {
          case 'bed': b(0.3, C.wood); m.box(q.x + 0.03, y + 0.3, q.z + 0.03, q.x + q.w - 0.03, y + 0.52, q.z + q.d - 0.03, MAT.plain, C.linen); headBox(0.45, 0.62, C.ceramic, 0.09); headBox(0.05, 0.95, C.wood); break;
          case 'ward': b(CUT - 0.05, C.wood, MAT.wood); break;
          case 'sofa': b(0.42, C.fabric); headBox(0.22, 0.8, shade(C.fabric, 0.85)); break;
          case 'counter': b(0.86, C.white); m.box(q.x, y + 0.86, q.z, q.x + q.w, y + 0.9, q.z + q.d, MAT.plain, C.dark); break;
          case 'island': b(0.86, C.wood, MAT.wood); m.box(q.x - 0.05, y + 0.86, q.z - 0.05, q.x + q.w + 0.05, y + 0.91, q.z + q.d + 0.05, MAT.plain, C.ceramic); break;
          case 'dining': {
            m.box(q.x, y + 0.7, q.z, q.x + q.w, y + 0.75, q.z + q.d, MAT.wood, C.wood);
            m.box(q.x + q.w / 2 - 0.4, y, q.z + q.d / 2 - 0.1, q.x + q.w / 2 + 0.4, y + 0.7, q.z + q.d / 2 + 0.1, MAT.wood, C.wood);
            const k = Math.max(2, Math.round(q.w / 0.7));
            for (let i = 0; i < k; i++) { const a = q.x + (q.w / k) * (i + 0.5) - 0.2; [q.z - 0.35, q.z + q.d - 0.05].forEach((z) => m.box(a, y, z, a + 0.4, y + 0.46, z + 0.4, MAT.plain, C.fabric)); }
            break;
          }
          case 'table': b(0.42, C.wood, MAT.wood); break;
          case 'desk': b(0.74, C.wood, MAT.wood, 0.68); break;
          case 'chair': b(0.46, C.fabric); break;
          case 'tub': b(0.55, C.ceramic); m.box(q.x + 0.08, y + 0.55, q.z + 0.08, q.x + q.w - 0.08, y + 0.555, q.z + q.d - 0.08, MAT.plain, shade(C.ceramic, 0.8)); break;
          case 'shower': b(0.06, shade(C.ceramic, 0.85)); break;
          case 'wc': b(0.4, C.ceramic); headBox(0.17, 0.78, C.ceramic); break;
          case 'basin': b(0.84, C.ceramic); break;
        }
      });
    }

    /* ----- plinth and container frames ----- */
    const s = g.site;
    const plinth = (x0, z0, x1, z1) => s.box(x0 - 0.04, -0.1, z0 - 0.04, x1 + 0.04, BASE, z1 + 0.04, MAT.plain, C.concrete);
    plinth(0, 0, W, D);
    p.projs.forEach((q) => plinth(q.x0, D, q.x1, D + q.p));
    if (p.modules) for (let f = 0; f < S; f++) {
      const m = g['ext' + f], c = shade(colF(f), 0.72), y0 = yb(f), y1 = y0 + H, k = 0.03, w = 0.14;
      for (let i = 0; i <= p.modules.rows; i++) { const z = Math.min(D - w, Math.max(0, i * 2.44 - w / 2)); m.box(-k, y0, z, 0.02, y1, z + w, MAT.plain, c); m.box(W - 0.02, y0, z, W + k, y1, z + w, MAT.plain, c); }
      const nx = Math.max(1, Math.round(W / p.modules.len));
      for (let i = 0; i <= nx; i++) { const x = Math.min(W - w, Math.max(0, i * p.modules.len - w / 2)); if (!p.opens.some((o) => o.f === f && o.horiz && o.ext && Math.abs(o.x - x - w / 2) < o.w / 2)) { m.box(x, y0, D - 0.02, x + w, y1, D + k, MAT.plain, c); m.box(x, y0, -k, x + w, y1, 0.02, MAT.plain, c); } }
      [[y0, y0 + 0.13], [y1 - 0.12, y1]].forEach(([a, b]) => m.box(-k, a, -k, W + k, b, D + k, MAT.plain, c, { py: null, ny: null }));
    }

    /* ----- roofs ----- */
    const r = g.roof;
    const deg = Math.PI / 180, fas = shade(trim, trim === C.dark ? 1.3 : 0.98);
    function flatRoof(m, x0, z0, x1, z1, y, par, wc) {
      if (steel && !par) { m.box(x0 - 0.03, y, z0 - 0.03, x1 + 0.03, y + 0.1, z1 + 0.03, MAT.plain, shade(wc, 0.72), { py: [MAT.sheet, shade(wc, 0.9)] }); return; }
      const h = par == null ? 0.42 : par, t = 0.18;
      m.quad([x0, y + 0.06, z1], [x1, y + 0.06, z1], [x1, y + 0.06, z0], [x0, y + 0.06, z0], MAT.plaster, C.concrete);
      [[x0, z0, x1, z0 + t], [x0, z1 - t, x1, z1], [x0, z0 + t, x0 + t, z1 - t], [x1 - t, z0 + t, x1, z1 - t]].forEach((b) => {
        m.box(b[0], y, b[1], b[2], y + h, b[3], wMat, wc);
        m.box(b[0] - 0.03, y + h, b[1] - 0.03, b[2] + 0.03, y + h + 0.06, b[3] + 0.03, MAT.plain, fas);
      });
    }
    // ridge runs along x (or along z when alongZ); returns ridge height
    function gable(m, x0, z0, x1, z1, y, tan, ov, alongZ, o) {
      o = o || {};
      const P = alongZ ? (u, v, h) => [v, h, u] : (u, v, h) => [u, h, v];
      const [u0, u1, v0, v1] = alongZ ? [z0, z1, x0, x1] : [x0, x1, z0, z1];
      const mid = (v0 + v1) / 2, rise = (mid - v0) * tan, ue = 0.35;
      const a0 = u0 - (o.u0 == null ? ue : o.u0), a1 = u1 + (o.u1 == null ? ue : o.u1);
      const oa = o.v0 == null ? ov : o.v0, ob = o.v1 == null ? ov : o.v1, up = 0.13;
      m.plate(P(a0, v0 - oa, y - oa * tan + up), P(a1, v0 - oa, y - oa * tan + up), P(a1, mid, y + rise + up), P(a0, mid, y + rise + up), 0.13, rMat, rCol, fas);
      m.plate(P(a0, v1 + ob, y - ob * tan + up), P(a1, v1 + ob, y - ob * tan + up), P(a1, mid, y + rise + up), P(a0, mid, y + rise + up), 0.13, rMat, rCol, fas);
      const rb = [P(a0, mid - 0.12, y + rise + up - 0.05), P(a1, mid + 0.12, y + rise + up + 0.05)];
      m.box(Math.min(rb[0][0], rb[1][0]), rb[0][1], Math.min(rb[0][2], rb[1][2]), Math.max(rb[0][0], rb[1][0]), rb[1][1], Math.max(rb[0][2], rb[1][2]), MAT.plain, shade(rCol, 0.8));
      [u0, u1].forEach((u, i) => { if (!(i ? o.noEnd1 : o.noEnd0)) m.tri(P(u, v0, y), P(u, v1, y), P(u, mid, y + rise), wMat, o.wc || wCol); });
      return y + rise;
    }
    function hip(m, x0, z0, x1, z1, y, tan, ov, o) {
      o = o || {};
      const l = x0 - (o.x0 == null ? ov : o.x0), q = x1 + ov, b = z0 - ov, f = z1 + ov, ye = y - ov * tan + 0.13;
      const hx = (q - l) / 2, hz = (f - b) / 2, h = Math.min(hx, hz), yt = ye + h * tan;
      const A = [l, ye, b], B = [q, ye, b], E = [q, ye, f], F = [l, ye, f];
      const R0 = hx >= hz ? [l + h, yt, (b + f) / 2] : [(l + q) / 2, yt, b + h], R1 = hx >= hz ? [q - h, yt, (b + f) / 2] : [(l + q) / 2, yt, f - h];
      const face = (a, c, d, k) => { const t = HP.V.norm(HP.V.sub(c, a)); const tr = (i, j, w) => { const n = HP.V.cross(HP.V.sub(j, i), HP.V.sub(w, i)); n[1] < 0 ? m.tri(j, i, w, rMat, rCol, t) : m.tri(i, j, w, rMat, rCol, t); }; tr(a, c, d); if (k) tr(a, d, k); };
      if (hx >= hz) { face(F, E, R1, R0); face(B, A, R0, R1); face(A, F, R0); face(E, B, R1); }
      else { face(F, E, R1); face(B, A, R0); face(A, F, R1, R0); face(E, B, R0, R1); }
      m.box(l, ye - 0.16, b, q, ye, f, MAT.plain, fas, { py: null });
      return yt;
    }
    function mono(m, x0, z0, x1, z1, y, rise, ov, highFront, o) {
      o = o || {};
      const t = rise / (z1 - z0), hz = highFront ? z1 : z0, lz = highFront ? z0 : z1, sgn = highFront ? 1 : -1, up = 0.13;
      const xl = x0 - (o.x == null ? ov : o.x), xr = x1 + (o.x == null ? ov : o.x), oh = o.high == null ? ov : o.high;
      m.plate([xl, y - ov * t + up, lz - sgn * ov], [xr, y - ov * t + up, lz - sgn * ov], [xr, y + rise + oh * t + up, hz + sgn * oh], [xl, y + rise + oh * t + up, hz + sgn * oh], 0.14, rMat, rCol, fas);
      [x0, x1].forEach((x) => m.tri([x, y, lz], [x, y, hz], [x, y + rise, hz], wMat, o.wc || wCol));
      if (!o.noHigh) m.quad([x0, y, hz], [x1, y, hz], [x1, y + rise, hz], [x0, y + rise, hz], wMat, o.wc || wCol);
      return y + rise;
    }
    const pitch = Math.tan((cfg.roofFin === 'tile' ? 25 : 18) * deg), ov = cfg.type === 'rdp' ? 0.3 : p.T.grand ? 0.6 : 0.45;
    let ridge = top + 0.5;
    const wTop = colF(S - 1);
    if (cfg.roof === 'gable') ridge = gable(r, 0, 0, W, D, top, pitch, ov, D > W * 1.25, { wc: wTop });
    else if (cfg.roof === 'hip') ridge = hip(r, 0, 0, W, D, top, pitch, ov);
    else if (cfg.roof === 'mono') ridge = mono(r, 0, 0, W, D, top, D * 0.13, ov, true, { wc: wTop });
    else flatRoof(r, 0, 0, W, D, top, steel ? 0 : undefined, wTop);

    // projecting rooms on the street side
    p.projs.forEach((q) => {
      const y = yb(1), z1 = D + q.p, w = q.x1 - q.x0, main = S === 1 ? r : g.ext1;
      if (S === 1 && (cfg.roof === 'gable' || cfg.roof === 'hip')) {
        const maxRise = (D / 2) * pitch * 0.9, t = Math.min(pitch, maxRise / (w / 2)), mid = (q.x0 + q.x1) / 2, rise = (w / 2) * t, up = 0.14;
        const ze = D + (ov * t) / pitch - 0.05, zr = D - rise / pitch - 0.15, zf = z1 + 0.35;
        [[q.x0 - ov, q.x0], [q.x1 + ov, q.x1]].forEach(([x]) => r.plate([x, y - ov * t + up, ze], [x, y - ov * t + up, zf], [mid, y + rise + up, zf], [mid, y + rise + up, zr], 0.13, rMat, rCol, fas));
        r.tri([q.x0, y, z1], [q.x1, y, z1], [mid, y + rise, z1], wMat, wCol);
        r.box(mid - 0.12, y + rise + up - 0.05, zr, mid + 0.12, y + rise + up + 0.05, zf, MAT.plain, shade(rCol, 0.8));
      } else if (S > 1 && !e.balcony && cfg.roof !== 'flat') mono(main, q.x0, D, q.x1, z1, y, 0.62, 0.35, false, { high: 0, noHigh: true, x: 0.3 });
      else main.box(q.x0 - 0.15, y, D - 0.02, q.x1 + 0.15, y + 0.2, z1 + 0.15, MAT.plain, fas, { py: [MAT.paving, C.paving] });
    });

    /* ----- things attached to the house ----- */
    const post = (x, z, y0, y1, w, col, round) => (round ? s.cyl(x, y0, z, w, y1, MAT.plaster, col, 18, w * 0.86) : s.box(x - w, y0, z - w, x + w, y1, z + w, MAT.plain, col));
    const slabAt = (b, h) => s.box(b.x, -0.05, b.z, b.x + b.w, h, b.z + b.d, MAT.plain, C.concrete, { py: [MAT.paving, C.paving] });
    if (e.veranda) {
      const v = e.veranda, h1 = BASE + Math.min(2.65, H - 0.06), h0 = h1 - 0.3, zf = v.z + v.d;
      slabAt(v, 0.14);
      s.plate([v.x - 0.05, h0 + 0.02, zf + 0.25], [v.x + v.w + 0.15, h0 + 0.02, zf + 0.25], [v.x + v.w + 0.15, h1, v.z], [v.x - 0.05, h1, v.z], 0.1, MAT.sheet, rCol, fas);
      const k = Math.max(1, Math.round(v.w / 3));
      const col = cfg.wall === 'timber' ? C.wood : trim;
      for (let i = 0; i <= k; i++) post(v.x + 0.12 + ((v.w - 0.24) * i) / k, zf - 0.12, 0.1, h0 + 0.02, 0.055, col);
      s.box(v.x, h0 - 0.1, zf - 0.17, v.x + v.w, h0 + 0.03, zf - 0.07, MAT.plain, col);
    }
    if (e.portico) {
      const v = e.portico, h = BASE + Math.min(2.95, H - 0.05), zf = v.z + v.d;
      slabAt(v, 0.15);
      [[v.x + 0.25, zf - 0.28], [v.x + v.w - 0.25, zf - 0.28]].forEach(([x, z]) => { post(x, z, 0.12, h, 0.19, C.white, true); s.box(x - 0.27, 0.1, z - 0.27, x + 0.27, 0.32, z + 0.27, MAT.plain, C.white); s.box(x - 0.25, h - 0.14, z - 0.25, x + 0.25, h, z + 0.25, MAT.plain, C.white); });
      s.box(v.x - 0.1, h, v.z, v.x + v.w + 0.1, h + 0.34, zf + 0.12, MAT.plain, C.white);
      s.box(v.x - 0.18, h + 0.34, v.z, v.x + v.w + 0.18, h + 0.42, zf + 0.2, MAT.plain, C.white);
    }
    if (e.balcony) {
      const b = e.balcony, y = yb(1), m = g.ext1, zf = b.z + b.d, x0 = b.x - (b.posts ? 0 : 0.1), x1 = b.x + b.w + (b.posts ? 0 : 0.1), zz = zf + (b.posts ? 0 : 0.1);
      if (b.posts) {
        s.box(x0, y - 0.2, b.z, x1, y + 0.02, zf, MAT.plain, fas, { py: [MAT.paving, C.paving] });
        [x0 + 0.1, x1 - 0.1].forEach((x) => post(x, zf - 0.1, 0, y - 0.2, 0.07, trim));
        s.box(x0, -0.05, b.z, x1, 0.13, zf, MAT.plain, C.concrete, { py: [MAT.paving, C.paving] });
      }
      const yr = y + (b.posts ? 0.02 : 0.2);
      const rail = (ax, az, bx, bz) => {
        const len = Math.hypot(bx - ax, bz - az), k = Math.round(len / 1.3) || 1;
        for (let i = 0; i <= k; i++) { const x = ax + ((bx - ax) * i) / k, z = az + ((bz - az) * i) / k; m.box(x - 0.025, yr, z - 0.025, x + 0.025, yr + 1, z + 0.025, MAT.plain, C.dark); }
        const q = 0.025; m.box(Math.min(ax, bx) - q, yr + 1, Math.min(az, bz) - q, Math.max(ax, bx) + q, yr + 1.05, Math.max(az, bz) + q, MAT.plain, C.dark);
        [0.2, 0.4, 0.6, 0.8].forEach((h) => m.box(Math.min(ax, bx) - 0.008, yr + h, Math.min(az, bz) - 0.008, Math.max(ax, bx) + 0.008, yr + h + 0.02, Math.max(az, bz) + 0.008, MAT.plain, C.dark));
      };
      rail(x0 + 0.05, zz - 0.05, x1 - 0.05, zz - 0.05); rail(x0 + 0.05, b.z, x0 + 0.05, zz - 0.05); rail(x1 - 0.05, b.z, x1 - 0.05, zz - 0.05);
    }
    if (e.garage) {
      const b = e.garage, x1 = b.x + b.w, z1 = b.z + b.d, h = 0.1 + 2.5;
      s.box(b.x, -0.05, b.z, x1, 0.1, z1, MAT.plain, C.concrete);
      if (b.open) {
        [[b.x + 0.12, b.z + 0.12], [x1 - 0.12, b.z + 0.12], [b.x + 0.12, z1 - 0.12], [x1 - 0.12, z1 - 0.12]].forEach(([x, z]) => post(x, z, 0.1, h - 0.1, 0.05, trim));
        s.plate([b.x, h - 0.12, z1 + 0.2], [x1 + 0.2, h - 0.12, z1 + 0.2], [x1 + 0.2, h + 0.1, b.z - 0.2], [b.x, h + 0.1, b.z - 0.2], 0.1, MAT.sheet, rCol, fas);
      } else {
        const k = b.w > 5 ? 2 : 1, gap = 0.35, gw = (b.w - gap * (k + 1)) / k, holes = [];
        for (let i = 0; i < k; i++) holes.push({ u0: b.x + gap + i * (gw + gap), u1: b.x + gap + i * (gw + gap) + gw, v0: 0, v1: 2.15, o: { t: 'garage' } });
        wall(s, 'F', z1, b.x, x1, 0.1, h, p.te, holes, wCol);
        holes.forEach((q) => { piece(s, 'F', z1, q.u0, q.u1, 0.1, 2.25, 0.1, 0.15, MAT.timber, trim === C.white ? C.white : shade(C.concrete, 0.95)); });
        const win = [{ u0: b.x + b.w / 2 - 0.6, u1: b.x + b.w / 2 + 0.6, v0: 1.3, v1: 2.0, o: { t: 'window' } }];
        wall(s, 'B', b.z, b.x, x1, 0.1, h, p.te, win, wCol);
        wall(s, 'R', x1, b.z + p.te, z1 - p.te, 0.1, h, p.te, [], wCol);
        wall(s, 'L', b.x, b.z + p.te, z1 - p.te, 0.1, h, p.te, [], wCol);
        const gr = g.site;
        if (cfg.roof === 'gable') gable(gr, b.x, b.z, x1, z1, h, Math.min(pitch, 0.42), ov, true, { v0: 0 });
        else if (cfg.roof === 'hip') hip(gr, b.x, b.z, x1, z1, h, Math.min(pitch, 0.42), 0.4, { x0: 0 });
        else flatRoof(gr, b.x, b.z, x1, z1, h, steel ? 0 : 0.3, wCol);
      }
    }

    /* ----- solar panels ----- */
    if (p.has('solar')) {
      const panel = (a, b, c, d) => { const up = (q, k) => [q[0], q[1] + k, q[2]]; r.plate(up(a, 0.1), up(b, 0.1), up(c, 0.1), up(d, 0.1), 0.05, MAT.solar, C.solar, [0.75, 0.76, 0.78]); };
      const pw = 1.08, ph = 1.72;
      if ((cfg.roof === 'gable' || cfg.roof === 'hip') && !(cfg.roof === 'gable' && D > W * 1.25)) {
        const cos = 1 / Math.sqrt(1 + pitch * pitch), hd = ph * cos, hipIn = cfg.roof === 'hip';
        const y = (z) => top + (D - z) * pitch + 0.13;
        const L0 = S === 1 && p.projs.length ? p.projs[0].x1 + 0.6 : 0.5, R0 = S === 1 && p.projs[1] ? p.projs[1].x0 - 0.6 : W - 0.5;
        for (let row = 0; row < 2; row++) {
          const z1 = D - 0.45 - row * (hd + 0.05), z0 = z1 - hd;
          if (z0 < D / 2 + 0.25) break;
          const inset = hipIn ? D - z0 + 0.1 : 0, a = Math.max(L0, inset), b = Math.min(R0, W - inset), k = Math.min(7, Math.floor((b - a) / pw));
          const st = (a + b) / 2 - (k * pw) / 2;
          for (let i = 0; i < k; i++) { const x = st + i * pw; panel([x + 0.02, y(z1), z1], [x + pw - 0.02, y(z1), z1], [x + pw - 0.02, y(z0), z0], [x + 0.02, y(z0), z0]); }
        }
      } else {
        const base = (z) => (cfg.roof === 'mono' ? top + z * 0.13 + 0.15 : cfg.roof === 'gable' ? ridge + 0.1 : top + 0.12);
        const rows = Math.min(2, Math.floor((D - 0.8) / 2.1)) || 1, k = Math.min(7, Math.floor((W - 1) / pw));
        for (let row = 0; row < rows; row++) {
          const z1 = D - 0.8 - row * 2.2, z0 = z1 - Math.min(1.6, D - 1), y = Math.max(base(z0), base(z1));
          for (let i = 0; i < k; i++) { const x = W / 2 - (k * pw) / 2 + i * pw; panel([x + 0.02, y, z1], [x + pw - 0.02, y, z1], [x + pw - 0.02, y + 0.42, z0], [x + 0.02, y + 0.42, z0]); }
        }
      }
    }

    /* ----- yard ----- */
    const site = p.site;
    if (e.patio) {
      slabAt(e.patio, 0.12);
      const b = e.patio;
      s.box(b.x + 0.15, 0.1, b.z + 0.15, b.x + 1.65, 0.95, b.z + 0.85, MAT.brick, C.brick);
      s.box(b.x + 0.15, 0.95, b.z + 0.15, b.x + 0.35, 1.7, b.z + 0.85, MAT.brick, C.brick); s.box(b.x + 1.45, 0.95, b.z + 0.15, b.x + 1.65, 1.7, b.z + 0.85, MAT.brick, C.brick);
      s.box(b.x + 0.35, 0.95, b.z + 0.15, b.x + 1.45, 1.7, b.z + 0.3, MAT.brick, C.dark);
      s.box(b.x + 0.15, 1.7, b.z + 0.15, b.x + 1.65, 1.95, b.z + 0.85, MAT.brick, C.brick); s.box(b.x + 0.62, 1.95, b.z + 0.22, b.x + 1.18, 2.9, b.z + 0.72, MAT.brick, C.brick);
      const tx = b.x + b.w * 0.62, tz = b.z + b.d * 0.45;
      s.box(tx - 0.8, 0.78, tz - 0.42, tx + 0.8, 0.83, tz + 0.42, MAT.wood, C.wood);
      [[-0.7, -0.34], [0.7, -0.34], [-0.7, 0.34], [0.7, 0.34]].forEach(([x, z]) => post(tx + x, tz + z, 0.1, 0.78, 0.035, C.wood));
      [-0.85, 0.65].forEach((z) => s.box(tx - 0.7, 0.42, tz + z, tx + 0.7, 0.48, tz + z + 0.22, MAT.wood, C.wood));
    }
    if (e.pool) {
      const b = e.pool, k = 0.5;
      s.box(b.x - k, -0.05, b.z - k, b.x + b.w + k, 0.05, b.z + b.d + k, MAT.paving, C.paving);
      s.quad([b.x, 0.06, b.z + b.d], [b.x + b.w, 0.06, b.z + b.d], [b.x + b.w, 0.06, b.z], [b.x, 0.06, b.z], MAT.water, C.water);
      [[b.x - 0.12, b.z - 0.12, b.x + b.w + 0.12, b.z], [b.x - 0.12, b.z + b.d, b.x + b.w + 0.12, b.z + b.d + 0.12], [b.x - 0.12, b.z, b.x, b.z + b.d], [b.x + b.w, b.z, b.x + b.w + 0.12, b.z + b.d]].forEach((q) => s.box(q[0], 0, q[1], q[2], 0.1, q[3], MAT.plain, C.white));
    }
    if (e.tank) { const t = e.tank; s.box(t.x - 0.85, 0, t.z - 0.85, t.x + 0.6, 0.35, t.z + 0.85, MAT.plain, C.concrete); s.cyl(t.x, 0.35, t.z, t.r * 0.8, 2.15, MAT.steel, C.tank, 22); s.cyl(t.x, 2.15, t.z, t.r * 0.8, 2.4, MAT.plain, C.tank, 22, 0.2); }
    if (e.flatlet) {
      const b = e.flatlet, x1 = b.x + b.w, z1 = b.z + b.d, h = 2.6;
      plinth(b.x, b.z, x1, z1);
      const hole = (u, w, v0, v1, t) => ({ u0: b.x + u, u1: b.x + u + w, v0, v1, o: { t } });
      wall(s, 'F', z1, b.x, x1, BASE, h, p.te, [hole(0.5, 0.9, 0, 2.05, 'front'), hole(2.1, 1.8, 0.85, 2.05, 'window'), hole(4.5, 0.6, 1.4, 2.05, 'window')], wCol);
      wall(s, 'B', b.z, b.x, x1, BASE, h, p.te, [hole(1.8, 1.2, 1.0, 2.05, 'window')], wCol);
      wall(s, 'L', b.x, b.z + p.te, z1 - p.te, BASE, h, p.te, [], wCol); wall(s, 'R', x1, b.z + p.te, z1 - p.te, BASE, h, p.te, [], wCol);
      if (cfg.roof === 'flat') flatRoof(s, b.x, b.z, x1, z1, h, steel ? 0 : 0.25, wCol);
      else if (cfg.roof === 'mono') mono(s, b.x, b.z, x1, z1, h, 0.5, 0.35, true);
      else if (cfg.roof === 'hip') hip(s, b.x, b.z, x1, z1, h, pitch, 0.35);
      else gable(s, b.x, b.z, x1, z1, h, pitch, 0.35, false);
    }

    const fd = p.opens.find((o) => o.t === 'front'), gd = e.garage;
    const gates = [[fd.x - 0.75, fd.x + 0.75]];
    if (gd) gates.push([gd.x + 0.2, gd.x + gd.w - 0.1]);
    s.box(fd.x - 0.65, -0.05, fd.z, fd.x + 0.65, 0.035, site.z1 + 1.4, MAT.paving, C.paving);
    if (fd.w) s.box(fd.x - 0.8, 0, fd.z, fd.x + 0.8, BASE - 0.05, fd.z + 0.75, MAT.plain, C.concrete);
    if (gd) s.box(gd.x + 0.2, -0.05, gd.z + gd.d, gd.x + gd.w - 0.1, 0.04, site.z1 + 1.4, MAT.paving, shade(C.paving, 0.86));
    if (p.has('wall')) {
      const hB = 1.8, hF = p.T.grand ? 1.5 : 1.2, t = 0.2, wm = steel ? MAT.plaster : wMat, wc = steel ? C.white : wCol;
      const run = (x0, z0, x1, z1, h) => { s.box(x0, 0, z0, x1, h, z1, wm, wc); s.box(x0 - 0.04, h, z0 - 0.04, x1 + 0.04, h + 0.07, z1 + 0.04, MAT.plain, fas); };
      run(site.x0, site.z0, site.x1, site.z0 + t, hB); run(site.x0, site.z0, site.x0 + t, site.z1, hB); run(site.x1 - t, site.z0, site.x1, site.z1, hB);
      let x = site.x0; const z = site.z1 - t;
      gates.sort((a, b) => a[0] - b[0]).concat([[site.x1, site.x1]]).forEach(([a, b]) => {
        if (a - x > 0.3) run(x, z, a, site.z1, hF);
        if (b > a) {
          [a, b].forEach((q) => s.box(q - 0.2, 0, z - 0.08, q + 0.2, hF + 0.35, site.z1 + 0.08, wm, wc));
          for (let q = a + 0.3; q < b - 0.22; q += 0.13) s.box(q, 0.08, z + 0.07, q + 0.03, hF + 0.05, z + 0.1, MAT.plain, C.dark);
          [0.12, hF].forEach((q) => s.box(a + 0.2, q, z + 0.05, b - 0.2, q + 0.05, z + 0.12, MAT.plain, C.dark));
        }
        x = b;
      });
    }
    // planting: a flat-topped thorn tree, a round tree and shrubs clear of doors and drives
    const tree = (x, z, k, sd) => { s.cyl(x, 0, z, 0.13 * k, 2.6 * k, MAT.plain, C.trunk, 8, 0.08 * k); s.blob(x, 3.2 * k, z, 1.25 * k, 1.15 * k, 1.25 * k, C.leaf, sd); s.blob(x + 0.6 * k, 2.8 * k, z + 0.35 * k, 0.8 * k, 0.7 * k, 0.8 * k, C.leaf, sd + 2); };
    const thorn = (x, z, k, sd) => { s.cyl(x, 0, z, 0.15 * k, 3 * k, MAT.plain, C.trunk, 8, 0.09 * k); s.blob(x - 0.2, 3.5 * k, z, 2.3 * k, 0.55 * k, 2.0 * k, C.leaf2, sd); s.blob(x + 0.8 * k, 3.95 * k, z - 0.3, 1.4 * k, 0.4 * k, 1.3 * k, C.leaf2, sd + 1); };
    if (p.has('trees')) {
      thorn(site.x0 - 2.6, site.z0 - 1.5, 1.25, 1);
      tree(site.x1 + 2.2, site.z0 - 1, 1.15, 4);
      if (!e.pool && !e.flatlet) tree(W * 0.75, Math.min(site.z0, -3) - 2.4, 1, 8);
      tree(site.x1 + 2.4, site.z1 - 0.8, 0.8, 6);
      const clear = (x, z) => !gates.some(([a, b]) => x > a - 0.6 && x < b + 0.6) && !(e.veranda && z < e.veranda.z + e.veranda.d + 0.3 && x > e.veranda.x - 0.3 && x < e.veranda.x + e.veranda.w + 0.3) && !(e.portico && x > e.portico.x - 0.6 && x < e.portico.x + e.portico.w + 0.6) && !(e.balcony && e.balcony.posts && x < e.balcony.w + 0.3 && z < D + 2);
      for (let i = 0, x = 0.5; x < W - 0.3; x += 0.95, i++) { const q = p.projs.find((v) => x < v.x1 && x > v.x0), z = D + (q ? q.p : 0) + 0.55; if (clear(x, z)) s.blob(x, 0.28, z, 0.4, 0.34 + 0.1 * (i % 3), 0.36, i % 2 ? C.leaf : C.leaf2, i); }
      for (let i = 0, x = site.x0 + 0.7; x < site.x1 - 0.5; x += 1.5, i++) if (clear(x, 99) && i % 4 !== 3) s.blob(x, 0.25, site.z1 - 0.75, 0.42, 0.36, 0.4, i % 2 ? C.leaf2 : C.leaf, i + 20);
    }

    /* ----- land ----- */
    const l = g.land, q = 160, zs = site.z1 + 1.4;
    l.quad([-q, 0, q], [q, 0, q], [q, 0, -q], [-q, 0, -q], MAT.grass, C.grass);
    l.quad([-q, 0.03, zs + 5.6], [q, 0.03, zs + 5.6], [q, 0.03, zs + 0.15], [-q, 0.03, zs + 0.15], MAT.tarSurface, C.tar);
    [zs, zs + 5.6].forEach((z) => l.quad([-q, 0.08, z + 0.15], [q, 0.08, z + 0.15], [q, 0.08, z], [-q, 0.08, z], MAT.tarSurface, C.kerb));

    let maxX = W, minX = 0;
    if (gd) maxX += gd.w;
    if (e.tank) minX = -2;
    p.box = { min: [minX, 0, Math.min(0, gd ? gd.z : 0)], max: [maxX, Math.max(ridge, top + 0.5), p.front] };
    const full = { min: [Math.min(minX, 0), 0, Math.min(p.box.min[2], site.z0 + 1.5)], max: [Math.max(maxX, site.x1 - 1.5), p.box.max[1], p.front + 1] };
    p.boxAll = full;
    return g;
  }

  HP.buildModel = build;
})();
