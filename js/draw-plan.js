/* Draws the generated plan as SVG. 1 metre = 100 units. Walls take the colour
   used on South African council drawings: brick and block red, timber yellow,
   steel blue, concrete green. Colours come from the --plan-* tokens in styles.css. */
(function () {
  'use strict';
  const HP = window.HP;
  const M = 100;
  const n = (v) => Math.round(v * M);
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function palette(p) {
    const wall = { brick: '--plan-masonry', plaster: '--plan-masonry', timber: '--plan-timber', steel: '--plan-steel' }[p.cfg.wall];
    return {
      wall: css(wall), ink: css('--color-text'), soft: css('--plan-soft'), paper: css('--color-surface'),
      conc: css('--plan-concrete'), concFill: css('--plan-concrete-tint'), water: css('--plan-water'), wet: css('--plan-wet'),
      green: css('--plan-garden'), font: css('--font-body')
    };
  }
  const rect = (x, z, w, d, a) => `<rect x="${n(x)}" y="${n(z)}" width="${n(w)}" height="${n(d)}" ${a || ''}/>`;
  const line = (x1, z1, x2, z2, a) => `<path d="M${n(x1)} ${n(z1)}L${n(x2)} ${n(z2)}" ${a || ''}/>`;

  function text(x, z, lines, fs, c, o) {
    o = o || {};
    const lh = fs * 1.18, y0 = n(z) - ((lines.length - 1) * lh) / 2 + fs * 0.35;
    const rot = o.rot ? ` transform="rotate(-90 ${n(x)} ${n(z)})"` : '';
    return `<g${rot} text-anchor="middle" font-family='${c.font}' fill="${c.ink}" stroke="${c.paper}" stroke-width="${o.halo === 0 ? 0 : fs * 0.3}" stroke-linejoin="round" paint-order="stroke">` +
      lines.map((t, i) => `<text x="${n(x)}" y="${(y0 + i * lh).toFixed(1)}" font-size="${(i && !o.same ? fs * 0.88 : fs).toFixed(1)}" font-weight="${i && !o.same ? 400 : 600}">${t}</text>`).join('') + '</g>';
  }
  const m2 = (a) => (a < 10 ? a.toFixed(1) : Math.round(a)) + ' m²';

  function opening(o, p, c) {
    const t = o.ext ? p.te : p.ti;
    const s = o.ext ? { F: [0, -1], B: [0, 1], L: [1, 0], R: [-1, 0] }[o.side] : null; // inward
    const h = o.w / 2;
    const cx = o.x + (s ? (s[0] * t) / 2 : 0), cz = o.z + (s ? (s[1] * t) / 2 : 0);
    const e = 0.012;
    let g = o.horiz ? rect(cx - h, cz - t / 2 - e, o.w, t + 2 * e, `fill="${c.paper}"`) : rect(cx - t / 2 - e, cz - h, t + 2 * e, o.w, `fill="${c.paper}"`);
    const st = `stroke="${c.ink}" stroke-width="2.2" fill="none"`;
    if (o.t === 'open') return g;
    if (o.t === 'window' || o.t === 'slide') {
      const off = o.t === 'slide' ? [-t * 0.18, t * 0.18] : [-t / 2, 0, t / 2];
      off.forEach((d, i) => {
        const a = o.t === 'slide' ? (i ? [-0.05, h] : [-h, 0.05]) : [-h, h];
        g += o.horiz ? line(cx + a[0], cz + d, cx + a[1], cz + d, o.t === 'slide' ? st.replace('2.2', '4') : st) : line(cx + d, cz + a[0], cx + d, cz + a[1], st);
      });
      [-h, h].forEach((d) => { g += o.horiz ? line(cx + d, cz - t / 2, cx + d, cz + t / 2, st) : line(cx - t / 2, cz + d, cx + t / 2, cz + d, st); });
      return g;
    }
    // hinged doors swing into the room they belong to
    const into = { F: [0, -1], B: [0, 1], L: [1, 0], R: [-1, 0] }[o.side];
    const leaf = (hx, hz, ax, az, r) => {
      const ex = hx + into[0] * r, ez = hz + into[1] * r, fx = hx + ax * r, fz = hz + az * r;
      const sweep = into[0] * az - into[1] * ax > 0 ? 1 : 0;
      return line(hx, hz, ex, ez, st.replace('2.2', '4')) + `<path d="M${n(ex)} ${n(ez)}A${n(r)} ${n(r)} 0 0 ${sweep} ${n(fx)} ${n(fz)}" stroke="${c.soft}" stroke-width="1.8" fill="none"/>`;
    };
    const ix = o.horiz ? 0 : (into[0] * t) / 2, iz = o.horiz ? (into[1] * t) / 2 : 0;
    if (o.dbl) return g + leaf(cx - h + ix, cz + iz, 1, 0, h) + leaf(cx + h + ix, cz + iz, -1, 0, h);
    return g + (o.horiz ? leaf(cx - h, cz + iz, 1, 0, o.w) : leaf(cx + ix, cz + h, 0, -1, o.w));
  }

  function furniture(f, c) {
    const st = `fill="${c.paper}" stroke="${c.soft}" stroke-width="2"`, ln = `fill="none" stroke="${c.soft}" stroke-width="2"`;
    const { x, z, w, d, hx, hz } = f, cx = x + w / 2, cz = z + d / 2;
    const r = (a, b, e, g, s, rx) => rect(a, b, e, g, `rx="${rx || 0}" ${s || st}`);
    // strip along the head side
    const head = (depth, pad, s, rx) => (hx ? r(hx > 0 ? x + w - depth - pad : x + pad, z + pad, depth, d - 2 * pad, s, rx) : r(x + pad, hz > 0 ? z + d - depth - pad : z + pad, w - 2 * pad, depth, s, rx));
    switch (f.t) {
      case 'bed': return r(x, z, w, d, st, 6) + head(0.38, 0.09, st, 8) + (hx ? line(x + (hx > 0 ? w - 0.62 : 0.62), z, x + (hx > 0 ? w - 0.62 : 0.62), z + d, ln) : line(x, z + (hz > 0 ? d - 0.62 : 0.62), x + w, z + (hz > 0 ? d - 0.62 : 0.62), ln));
      case 'ward': return r(x, z, w, d) + line(x, z, x + w, z + d, ln) + line(x + w, z, x, z + d, ln);
      case 'sofa': return r(x, z, w, d, st, 12) + head(0.22, 0, st, 8);
      case 'counter': {
        let g = r(x, z, w, d);
        if (w > 1.3) g += r(x + w * 0.5 - 0.25, z + 0.12, 0.5, 0.34, ln, 6);
        else if (d > 1.1) g += [[0.3, -0.18], [0.3, 0.18]].map(([a, b]) => `<circle cx="${n(x + a)}" cy="${n(cz + b)}" r="12" ${ln}/>`).join('');
        return g;
      }
      case 'island': return r(x, z, w, d) + r(x + 0.12, z + 0.12, w - 0.24, d - 0.24, ln);
      case 'dining': {
        let g = '';
        const k = Math.max(2, Math.round(w / 0.7));
        for (let i = 0; i < k; i++) { const a = x + (w / k) * (i + 0.5) - 0.2; g += r(a, z - 0.3, 0.4, 0.36, st, 8) + r(a, z + d - 0.06, 0.4, 0.36, st, 8); }
        return g + r(x, z, w, d);
      }
      case 'tub': return r(x, z, w, d) + r(x + 0.07, z + 0.07, w - 0.14, d - 0.14, ln, 24);
      case 'shower': return r(x, z, w, d) + line(x, z, x + w, z + d, ln) + line(x + w, z, x, z + d, ln);
      case 'wc': return head(0.17, 0) + `<ellipse cx="${n(cx - hx * 0.09)}" cy="${n(cz - hz * 0.09)}" rx="${n(hx ? 0.21 : 0.17)}" ry="${n(hx ? 0.17 : 0.21)}" ${st}/>`;
      case 'basin': return r(x, z, w, d) + `<ellipse cx="${n(cx)}" cy="${n(cz)}" rx="${n(Math.min(w, d) * 0.32)}" ry="${n(Math.min(w, d) * 0.32)}" ${ln}/>`;
      case 'car': return r(x, z, w, d, st, 40) + r(x + 0.18, z + 1.1, w - 0.36, 0.75, ln, 14) + r(x + 0.18, z + d - 1.5, w - 0.36, 0.6, ln, 14);
      default: return r(x, z, w, d, st, 4);
    }
  }

  function dims(x0, x1, z0, z1, c, fs, below) {
    const st = `stroke="${c.ink}" stroke-width="2" fill="none"`, o = fs / M;
    const zz = (below == null ? z1 : below) + o * 1.6, xx = x0 - o * 1.6;
    const tick = (x, z) => line(x - 0.12, z + 0.12, x + 0.12, z - 0.12, `stroke="${c.ink}" stroke-width="4"`);
    return line(x0, zz, x1, zz, st) + tick(x0, zz) + tick(x1, zz) + text((x0 + x1) / 2, zz, [(x1 - x0).toFixed(1) + ' m'], fs, c) +
      line(xx, z0, xx, z1, st) + tick(xx, z0) + tick(xx, z1) + text(xx, (z0 + z1) / 2, [(z1 - z0).toFixed(1) + ' m'], fs, c, { rot: true });
  }
  function scaleBar(x, z, c, fs) {
    let g = '';
    for (let i = 0; i < 5; i++) g += rect(x + i, z, 1, 0.14, `fill="${i % 2 ? c.paper : c.ink}" stroke="${c.ink}" stroke-width="2"`);
    return g + text(x, z + 0.14 + (fs / M) * 0.9, ['0'], fs * 0.85, c) + text(x + 5, z + 0.14 + (fs / M) * 0.9, ['5 m'], fs * 0.85, c);
  }
  function north(x, z, c, fs) { // the street side faces north
    return `<circle cx="${n(x)}" cy="${n(z)}" r="38" fill="none" stroke="${c.ink}" stroke-width="2.5"/><path d="M${n(x)} ${n(z) + 38}l-15 -50l15 11l15 -11z" fill="${c.ink}"/>` + text(x, z + 0.38 + (fs / M) * 0.75, ['N'], fs, c);
  }
  const wrap = (vb, body, label, c) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map((v) => n(v)).join(' ')}" role="img" aria-label="${label}"><rect x="${n(vb[0])}" y="${n(vb[1])}" width="${n(vb[2])}" height="${n(vb[3])}" fill="${c.paper}"/>${body}</svg>`;

  function slab(b, label, c, fs) {
    return rect(b.x, b.z, b.w, b.d, `fill="${c.concFill}" stroke="${c.conc}" stroke-width="4"`) + (label ? text(b.x + b.w / 2, b.z + b.d / 2, [label], Math.min(fs, (b.w * M * 0.9) / (label.length * 0.56)), c, { halo: 0 }) : '');
  }

  function floorSVG(p, f) {
    const c = palette(p), e = p.ext, R = p.rooms.filter((r) => r.f === f);
    let x0 = 0, x1 = p.W, z0 = 0, z1 = p.D;
    const grow = (b) => { if (b) { x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x + b.w); z0 = Math.min(z0, b.z); z1 = Math.max(z1, b.z + b.d); } };
    if (f === 0) { ['garage', 'veranda', 'patio', 'portico'].forEach((k) => grow(e[k])); p.projs.forEach((q) => { z1 = Math.max(z1, p.D + q.p); }); if (e.balcony && e.balcony.posts) grow(e.balcony); if (e.tank) x0 = -2; }
    if (f === 1) grow(e.balcony);
    const span = Math.max(x1 - x0, (z1 - z0) * 1.05) + 2.5;
    const fs = span * M * 0.0255;
    let g = '';

    if (f === 0) {
      if (e.patio) {
        g += slab(e.patio, 'Patio', c, fs);
        g += rect(e.patio.x + 0.15, e.patio.z + 0.15, 1.5, 0.7, `fill="${c.paper}" stroke="${c.soft}" stroke-width="3"`) + text(e.patio.x + 0.9, e.patio.z + 0.5, ['Braai'], fs * 0.8, c);
      }
      if (e.veranda) g += slab(e.veranda, 'Veranda', c, fs);
      if (e.portico) g += slab(e.portico, 'Porch', c, fs);
      if (e.balcony && e.balcony.posts) g += rect(e.balcony.x, e.balcony.z, e.balcony.w, e.balcony.d, `fill="none" stroke="${c.soft}" stroke-width="3" stroke-dasharray="16 10"`);
      if (e.tank) g += `<circle cx="${n(e.tank.x)}" cy="${n(e.tank.z)}" r="${n(e.tank.r)}" fill="${c.water}" stroke="${c.soft}" stroke-width="3"/>` + text(e.tank.x, e.tank.z, ['Tank'], fs * 0.8, c, { halo: 0 });
      if (e.garage) {
        const b = e.garage;
        if (b.open) {
          g += rect(b.x, b.z, b.w, b.d, `fill="none" stroke="${c.ink}" stroke-width="3" stroke-dasharray="16 10"`);
          [[b.x + b.w - 0.12, b.z], [b.x + b.w - 0.12, b.z + b.d - 0.12]].forEach(([a, q]) => { g += rect(a, q, 0.12, 0.12, `fill="${c.ink}"`); });
        } else {
          g += rect(b.x - 0.01, b.z, b.w + 0.01, b.d, `fill="${c.wall}"`) + rect(b.x, b.z + p.te, b.w - p.te, b.d - 2 * p.te, `fill="${c.paper}"`);
          const k = b.w > 5 ? 2 : 1, gw = (b.w - 0.6) / k - (k > 1 ? 0.2 : 0.2);
          for (let i = 0; i < k; i++) { const a = b.x + 0.35 + i * (gw + 0.35); g += rect(a, b.z + b.d - p.te - 0.01, gw, p.te + 0.02, `fill="${c.paper}"`) + line(a, b.z + b.d - p.te / 2, a + gw, b.z + b.d - p.te / 2, `stroke="${c.ink}" stroke-width="4" stroke-dasharray="14 8"`); }
        }
      }
    }
    if (f === 1 && e.balcony) g += slab(e.balcony, 'Balcony', c, fs);

    // walls: solid block, rooms cut out of it
    g += rect(0, 0, p.W, p.D, `fill="${c.wall}"`);
    if (f === 0) p.projs.forEach((q) => { g += rect(q.x0, p.D - 0.05, q.x1 - q.x0, q.p + 0.05, `fill="${c.wall}"`); });
    R.forEach((r) => { g += rect(r.ix, r.iz, r.iw, r.id, `fill="${r.k === 'bath' || r.k === 'wc' || r.k === 'scullery' ? c.wet : c.paper}"`); });
    if (p.modules) for (let i = 1; i < p.modules.rows; i++) g += line(0, i * 2.44, p.W, i * 2.44, `stroke="${c.wall}" stroke-width="2" stroke-dasharray="18 10" opacity=".55"`);

    // stairs
    R.filter((r) => r.k === 'stair').forEach((r) => {
      const st = `stroke="${c.soft}" stroke-width="2" fill="none"`, land = 0.9, run = r.id - land, k = Math.max(5, Math.round(run / 0.27));
      const front = r.door === 'F', zz = (v) => (front ? r.iz + r.id - v : r.iz + v);
      for (let i = 0; i <= k; i++) g += line(r.ix, zz((run * i) / k), r.ix + r.iw, zz((run * i) / k), st);
      g += line(r.ix + r.iw / 2, zz(0), r.ix + r.iw / 2, zz(run), st.replace('"2"', '"6"'));
      const xa = r.ix + r.iw * (f ? 0.75 : 0.25);
      g += line(xa, zz(0.15), xa, zz(run * 0.8), `stroke="${c.ink}" stroke-width="3"`) + `<circle cx="${n(xa)}" cy="${n(zz(0.15))}" r="6" fill="${c.ink}"/>` + text(xa, zz(run * 0.8 + 0.2), [f ? 'Down' : 'Up'], fs * 0.85, c);
    });
    p.furn.filter((q) => q.f === f && (q.t !== 'car' || e.garage)).forEach((q) => { g += furniture(q, c); });
    p.opens.filter((o) => o.f === f).forEach((o) => { g += opening(o, p, c); });

    // labels
    R.forEach((r) => {
      if (r.k === 'stair') return;
      if (r.zones && r.zones.length) {
        r.zones.forEach((q) => { g += text(q[1], q[2], q[0] === "Living" ? [q[0], m2(r.area)] : [q[0]], fs, c); });
        return;
      }
      if (r.area < 1.6 && r.k !== 'wc') return;
      const words = r.name.split(' '), tall = r.iw < 1.75 && r.id > r.iw * 1.35, w = tall ? r.id : r.iw, h = tall ? r.iw : r.id;
      let ls = [r.name];
      const fits = (l, s) => (l.length * 0.56 * s) / M <= w * 0.96;
      if (!fits(r.name, fs) && words.length > 1) ls = words;
      let s = fs;
      while (s > fs * 0.55 && !ls.every((l) => fits(l, s))) s *= 0.94;
      const showArea = ((ls.length + 1) * s * 1.2) / M < h * 0.95;
      const lines = showArea ? ls.concat(m2(r.area)) : ls;
      let z = r.iz + r.id / 2;
      if (r.k === 'bed' && r.id > 2.8 && r.iw >= 3 && !tall) z = r.iz + r.id * (r.door === 'F' ? 0.5 : 0.5);
      if (r.k === 'hall') z = r.iz + r.id * 0.42;
      const cx = r.ix + r.iw / 2;
      if (ls.length === 2 && showArea) g += text(cx, z - (s * 0.6) / M, ls, s, c, { same: true, rot: tall }) + text(tall ? cx + (s * 1.2) / M : cx, tall ? z - 0 : z + (s * 1.25) / M, [m2(r.area)], s * 0.88, c, { rot: tall });
      else g += text(cx, z, lines, s, c, { rot: tall, same: !showArea });
    });
    if (e.garage && f === 0) g += text(e.garage.x + e.garage.w / 2, e.garage.z + 0.55, [e.garage.open ? 'Carport' : 'Garage'], fs, c);

    g += dims(0, p.W, 0, p.D + (f === 0 && p.projs[0] ? p.projs[0].p : 0), c, fs, z1);
    const pad = (fs / M) * 2.6;
    const bz = z1 + pad + 0.15;
    g += scaleBar(0, bz + (fs / M) * 0.4, c, fs) + north(p.W - 0.5 > 6.5 ? p.W - 0.5 : 6.6, bz + 0.35, c, fs);
    const vx = Math.min(x0, -pad) - 0.3, vw = Math.max(x1, 7.4) + 0.4 - vx, vz = z0 - 0.4;
    return wrap([vx, vz, vw, bz + 1.5 - vz], g, HP.floorName(f) + ' plan, ' + R.length + ' spaces, ' + p.W.toFixed(1) + ' by ' + p.D.toFixed(1) + ' metres', c);
  }

  function siteSVG(p) {
    const c = palette(p), s = p.site, e = p.ext, fs = Math.max(s.x1 - s.x0, s.z1 - s.z0) * M * 0.027;
    let g = rect(s.x0, s.z0, s.x1 - s.x0, s.z1 - s.z0, `fill="${c.green}" stroke="${c.ink}" stroke-width="${p.has('wall') ? 14 : 5}" ${p.has('wall') ? '' : 'stroke-dasharray="40 14 8 14"'}`);
    const drive = e.garage;
    if (drive) g += rect(drive.x + 0.3, drive.z + drive.d, drive.w - 0.6, s.z1 - drive.z - drive.d, `fill="${c.concFill}"`);
    const fd = p.opens.find((o) => o.t === 'front');
    g += rect(fd.x - 0.6, fd.z, 1.2, s.z1 - fd.z, `fill="${c.concFill}"`);
    if (e.patio) g += slab(e.patio, 'Patio', c, fs);
    if (e.pool) g += rect(e.pool.x, e.pool.z, e.pool.w, e.pool.d, `rx="20" fill="${c.water}" stroke="${c.ink}" stroke-width="4"`) + text(e.pool.x + e.pool.w / 2, e.pool.z + e.pool.d / 2, ['Pool'], fs, c, { halo: 0 });
    if (e.veranda) g += slab(e.veranda, '', c, fs);
    if (e.portico) g += slab(e.portico, '', c, fs);
    if (e.balcony) g += slab(e.balcony, '', c, fs);
    const roof = `fill="${c.paper}" stroke="${c.wall}" stroke-width="9"`, rl = `stroke="${c.wall}" stroke-width="4"`;
    if (e.garage) g += rect(e.garage.x, e.garage.z, e.garage.w, e.garage.d, roof) + text(e.garage.x + e.garage.w / 2, e.garage.z + e.garage.d / 2, [e.garage.open ? 'Carport' : 'Garage'], fs * 0.9, c);
    if (e.flatlet) g += rect(e.flatlet.x, e.flatlet.z, e.flatlet.w, e.flatlet.d, roof) + text(e.flatlet.x + e.flatlet.w / 2, e.flatlet.z + e.flatlet.d / 2, ['Flatlet', m2(p.areas.flatlet)], fs, c);
    if (e.tank) g += `<circle cx="${n(e.tank.x)}" cy="${n(e.tank.z)}" r="${n(e.tank.r)}" fill="${c.water}" stroke="${c.ink}" stroke-width="3"/>`;
    g += rect(0, 0, p.W, p.D, roof);
    p.projs.forEach((q) => { g += rect(q.x0, p.D - 0.04, q.x1 - q.x0, q.p, roof); });
    const mid = p.D / 2, hx = Math.min(p.D, p.W) / 2;
    if (p.cfg.roof === 'gable') g += line(0, mid, p.W, mid, rl);
    if (p.cfg.roof === 'hip') g += line(0, 0, hx, mid, rl) + line(0, p.D, hx, mid, rl) + line(p.W, 0, p.W - hx, mid, rl) + line(p.W, p.D, p.W - hx, mid, rl) + line(hx, mid, p.W - hx, mid, rl);
    g += text(p.W / 2, mid, ['House', m2(p.areas.ground) + ' footprint'], fs, c);
    g += text((s.x0 + s.x1) / 2, s.z1 + (fs / M) * 1.1, ['Street'], fs, c);
    g += dims(s.x0, s.x1, s.z0, s.z1 + (fs / M) * 1.2, c, fs).replace((s.z1 + (fs / M) * 1.2 - s.z0).toFixed(1) + ' m', (s.z1 - s.z0).toFixed(1) + ' m');
    const pad = (fs / M) * 3;
    g += north(s.x1 - 0.6, s.z1 + pad + 0.3, c, fs) + scaleBar(s.x0, s.z1 + pad + 0.5, c, fs);
    return wrap([s.x0 - pad, s.z0 - 0.4, s.x1 - s.x0 + pad + 0.6, s.z1 - s.z0 + pad + 2.3], g, 'Site plan, plot about ' + Math.round(p.areas.plot) + ' square metres', c);
  }

  HP.floorName = (f) => ['Ground floor', 'First floor', 'Second floor'][f];
  HP.floorSVG = floorSVG;
  HP.siteSVG = siteSVG;
  HP.m2 = m2;
})();
