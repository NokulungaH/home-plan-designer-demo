/* Floor plan generator: turns the visitor's choices into rooms, doors, windows
   and furniture. Units are metres. x runs left to right as seen from the street,
   z runs from the back of the house (0) to the street side (D). */
(function () {
  'use strict';
  const HP = (window.HP = window.HP || {});

  /* ---------- House types: edit sizes and limits here ---------- */
  const TYPES = {
    tiny: {
      label: 'Tiny home', floors: [1, 2], beds: [0, 2], baths: [1, 1], h: 2.6,
      open: 13, bed: 7.6, main: 8.4, bath: 3.2, f: 2.9, b: 2.4, c: 1.1,
      walls: ['timber', 'brick', 'plaster'], inside: false,
      def: { floors: 1, beds: 1, baths: 1, wall: 'timber', wallCol: 0, roof: 'mono', roofFin: 'sheet', roofCol: 0, extras: ['veranda', 'trees'] }
    },
    rdp: {
      label: 'RDP / BNG house', floors: [1, 2], beds: [2, 4], baths: [1, 2], h: 2.6,
      open: 18.4, bed: 8.2, main: 8.8, bath: 3.6, f: 2.9, b: 2.75, c: 0.95,
      walls: ['plaster', 'brick', 'timber'], inside: true,
      def: { floors: 1, beds: 2, baths: 1, wall: 'plaster', wallCol: 1, roof: 'gable', roofFin: 'tile', roofCol: 1, extras: ['tank', 'trees'] }
    },
    container: {
      label: 'Container home', floors: [1, 3], beds: [0, 6], baths: [1, 4], h: 2.9,
      open: 22, bed: 9, main: 11, bath: 4, f: 3.3, b: 2.9, c: 1.1,
      walls: ['steel', 'timber'], inside: true,
      def: { floors: 2, beds: 3, baths: 2, wall: 'steel', wallCol: 0, roof: 'flat', roofFin: 'sheet', roofCol: 0, extras: ['balcony', 'ensuite', 'solar', 'patio', 'trees'] }
    },
    family: {
      label: 'Family house', floors: [1, 3], beds: [2, 6], baths: [1, 4], h: 2.8,
      open: 42, bed: 11.5, main: 15, bath: 5.6, f: 3.7, b: 3.5, c: 1.1,
      walls: ['brick', 'plaster', 'timber'], inside: true, proj: 1.3,
      def: { floors: 1, beds: 3, baths: 2, wall: 'brick', wallCol: 0, roof: 'gable', roofFin: 'tile', roofCol: 0, extras: ['garage2', 'veranda', 'ensuite', 'patio', 'trees'] }
    },
    townhouse: {
      label: 'Townhouse', floors: [2, 3], beds: [2, 5], baths: [1, 4], h: 2.8,
      open: 32, bed: 11, main: 14, bath: 5, f: 4.3, b: 4, c: 1.05,
      walls: ['plaster', 'brick', 'timber'], inside: true,
      def: { floors: 3, beds: 3, baths: 2, wall: 'plaster', wallCol: 3, roof: 'mono', roofFin: 'sheet', roofCol: 0, extras: ['garage', 'balcony', 'wall', 'trees'] }
    },
    mansion: {
      label: 'Mansion', floors: [1, 3], beds: [4, 8], baths: [3, 7], h: 3.1,
      open: 74, bed: 18, main: 27, bath: 8.5, f: 5.2, b: 4.8, c: 1.6,
      walls: ['plaster', 'brick', 'timber'], inside: true, proj: 2.2, grand: true,
      def: { floors: 2, beds: 5, baths: 5, wall: 'plaster', wallCol: 0, roof: 'hip', roofFin: 'tile', roofCol: 0, extras: ['garage2', 'balcony', 'ensuite', 'scullery', 'study', 'patio', 'pool', 'solar', 'wall', 'trees'] }
    }
  };

  const WALLS = {
    brick: { label: 'Face brick', t: 0.22, cols: [['Red', '#a4553c'], ['Brown', '#7d5442'], ['Cream', '#cdb48e'], ['Charcoal', '#5b5654']] },
    plaster: { label: 'Block and plaster', t: 0.22, cols: [['White', '#efeee9'], ['Sand', '#dcc7a0'], ['Terracotta', '#c98362'], ['Grey', '#a9adab'], ['Sage', '#a3ae95']] },
    timber: { label: 'Timber', t: 0.16, cols: [['Natural', '#b98450'], ['Dark stain', '#6b4630'], ['Black', '#3a3835'], ['White', '#e7e4dc']] },
    steel: { label: 'Painted steel', t: 0.12, cols: [['Blue', '#2f6690'], ['Rust', '#a8492b'], ['Green', '#4d6b55'], ['White', '#e3e5e4'], ['Charcoal', '#45494c']] }
  };
  const ROOFS = { gable: 'Gable', hip: 'Hip', mono: 'Single slope', flat: 'Flat' };
  const ROOF_FIN = { tile: 'Tiles', sheet: 'Metal sheeting' };
  const ROOF_COLS = [['Charcoal', '#4a4d50'], ['Terracotta', '#a5543a'], ['Green', '#48604f'], ['Light grey', '#a7adae']];
  const EXTRAS = {
    garage: { label: 'Single garage', group: 'out', solo: 'park' },
    garage2: { label: 'Double garage', group: 'out', solo: 'park' },
    carport: { label: 'Carport', group: 'out', solo: 'park' },
    veranda: { label: 'Front veranda', group: 'out' },
    patio: { label: 'Patio and braai', group: 'out' },
    balcony: { label: 'Balcony', group: 'out', need: (c) => (c.floors > 1 ? '' : 'needs 2 floors') },
    pool: { label: 'Swimming pool', group: 'out' },
    flatlet: { label: 'Backyard flatlet', group: 'out' },
    solar: { label: 'Solar panels', group: 'out' },
    tank: { label: 'Water tank', group: 'out' },
    wall: { label: 'Boundary wall', group: 'out' },
    trees: { label: 'Garden', group: 'out' },
    ensuite: { label: 'En-suite bathroom', group: 'in', need: (c) => (!TYPES[c.type].inside ? 'not in a tiny home' : !c.beds ? 'add a bedroom first' : c.baths > commonBathsNeeded(c) ? '' : 'add a bathroom first') },
    study: { label: 'Study', group: 'in', need: (c) => (TYPES[c.type].inside ? '' : 'not in a tiny home') },
    scullery: { label: 'Scullery', group: 'in', need: (c) => (TYPES[c.type].inside ? '' : 'not in a tiny home') }
  };

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const upperFloors = (c) => c.floors - 1;
  function commonBathsNeeded(c) {
    if (c.floors === 1) return c.beds > 1 ? 1 : 0;
    return c.type === 'rdp' ? 1 : upperFloors(c);
  }

  function limits(c) {
    const T = TYPES[c.type];
    const minBeds = Math.max(T.beds[0], c.floors - 1);
    const minBaths = c.type === 'tiny' ? 1 : Math.max(T.baths[0], c.floors - 1);
    return { floors: T.floors, beds: [minBeds, T.beds[1]], baths: [minBaths, Math.max(minBaths, Math.min(T.baths[1], Math.max(1, c.beds + 1)))] };
  }

  function normalise(c) {
    const T = TYPES[c.type] || TYPES.family;
    if (!TYPES[c.type]) c.type = 'family';
    c.floors = clamp(c.floors | 0, T.floors[0], T.floors[1]);
    let l = limits(c);
    c.beds = clamp(c.beds | 0, l.beds[0], l.beds[1]);
    l = limits(c);
    c.baths = clamp(c.baths | 0, l.baths[0], l.baths[1]);
    c.size = clamp(+c.size || 1, 0.85, 1.3);
    if (!T.walls.includes(c.wall)) { c.wall = T.walls[0]; c.wallCol = 0; }
    c.wallCol = clamp(c.wallCol | 0, 0, WALLS[c.wall].cols.length - 1);
    if (!ROOFS[c.roof]) c.roof = 'gable';
    if (!ROOF_FIN[c.roofFin]) c.roofFin = 'sheet';
    c.roofCol = clamp(c.roofCol | 0, 0, ROOF_COLS.length - 1);
    c.extras = (c.extras || []).filter((e, i, a) => EXTRAS[e] && a.indexOf(e) === i);
    return c;
  }

  function defaults(type) {
    return normalise(Object.assign({ type, size: 1 }, JSON.parse(JSON.stringify(TYPES[type].def))));
  }

  /* ---------- Fitting rooms into strips ---------- */
  // Works out room widths inside one strip and scores how far they are from ideal.
  function fit(items, w, depth) {
    let sumT = 0, sumE = 0, cap = 0, sumM = 0;
    const t = items.map((r) => Math.max(r.min, r.area / depth) + (r.ens ? 1.8 : 0));
    const m = items.map((r) => r.min + (r.ens ? 1.5 : 0));
    items.forEach((r, i) => { sumT += t[i]; sumE += r.e * t[i]; cap += t[i] - m[i]; sumM += m[i]; });
    const slack = w - sumT;
    let ws, cost = 0;
    if (slack >= 0) ws = t.map((v, i) => v + (slack * items[i].e * v) / sumE);
    else if (-slack <= cap) ws = t.map((v, i) => v + (slack * (v - m[i])) / cap);
    else { ws = m.map((v) => (v * w) / sumM); cost += 200 * (sumM - w + 0.5); }
    ws.forEach((v, i) => { const q = (v - t[i]) / t[i]; cost += q * q * (q < 0 ? 5 : 2) / Math.max(0.3, items[i].e); });
    return { cost, ws };
  }
  function filler(w, depth, upper) {
    if (w < 1.3) return { cost: 0.35, r: { k: 'store', name: 'Linen' } };
    if (w < 2.4) return { cost: 0.6, r: { k: 'store', name: 'Store' } };
    return { cost: 0.7 + w * 0.12, r: { k: 'lounge', name: upper ? 'Pyjama lounge' : 'Family room', openPlan: true } };
  }
  // A strip holding only small rooms gets a linen cupboard or lounge instead of an oversized bathroom.
  function pad(items, w, depth, upper) {
    if (items.some((r) => r.e >= 0.3)) return null;
    const need = items.reduce((s, r) => s + Math.max(r.min, r.area / depth) * 1.15, 0), rest = w - need;
    if (rest < 1.1) return null;
    const f = filler(rest, depth, upper), x = fit(items, need, depth);
    return { cost: x.cost + f.cost, items: items.concat(Object.assign({ o: 9 }, f.r)), ws: x.ws.concat(rest) };
  }
  function assign(items, segs, upper, bound) {
    if (segs.some((s) => s.w < -0.06)) return { cost: 1e6 };
    segs = segs.filter((s) => s.w > 0.06);
    if (bound < 60 && segs.length) {
      // skip widths that cannot beat the best layout so far
      let have = 0, area = 0;
      segs.forEach((s) => { have += s.w; area += s.w * s.d; });
      const want = items.reduce((s, r) => s + Math.max(r.min, (r.area * have) / area) + (r.ens ? 1.8 : 0), 0);
      if (want > have * 1.3) return { cost: 1e6 };
    }
    if (segs.some((s) => s.w < 0.98)) return { cost: 1e6 };
    if (!segs.length) return items.length ? { cost: 1e6 } : { cost: 0, placed: [] };
    const n = items.length, k = segs.length, total = Math.pow(k, n);
    // identical rooms are interchangeable, so only try them in one order
    const key = (r) => [r.k, r.area.toFixed(2), r.min, !!r.ens].join();
    items = items.slice().sort((a, b) => (key(a) < key(b) ? -1 : 1));
    const same = items.map((r, i) => i > 0 && key(r) === key(items[i - 1]));
    let best = { cost: Infinity };
    for (let code = 0; code < total; code++) {
      let q = code, prev = 0, dup = false;
      for (let i = 0; i < n && !dup; i++) { const s = q % k; dup = same[i] && s < prev; prev = s; q = (q / k) | 0; }
      if (dup) continue;
      const sets = segs.map(() => []);
      q = code;
      for (let i = 0; i < n; i++) { sets[q % k].push(items[i]); q = (q / k) | 0; }
      let cost = 0;
      const res = [];
      for (let s = 0; s < k && cost < best.cost; s++) {
        if (!sets[s].length) { const f = filler(segs[s].w, segs[s].d, upper); cost += f.cost; res.push([[f.r], [segs[s].w]]); }
        else {
          const f = fit(sets[s], segs[s].w, segs[s].d), q2 = pad(sets[s], segs[s].w, segs[s].d, upper);
          if (q2 && q2.cost < f.cost) { cost += q2.cost; res.push([q2.items, q2.ws]); } else { cost += f.cost; res.push([sets[s], f.ws]); }
        }
      }
      if (cost < best.cost) best = { cost, res };
    }
    const placed = [];
    best.res.forEach(([its, ws], s) => {
      let x = segs[s].x;
      its.map((r, i) => ({ r, w: ws[i] })).sort((a, b) => (a.r.o || 0) - (b.r.o || 0)).forEach(({ r, w }) => {
        placed.push({ r, x, w, band: segs[s].band });
        x += w;
      });
    });
    return { cost: best.cost, placed };
  }

  /* ---------- Room programme ---------- */
  function programme(c, T) {
    const s = c.size, has = (e) => c.extras.includes(e) && !(EXTRAS[e].need && EXTRAS[e].need(c));
    const floors = Array.from({ length: c.floors }, () => ({ rooms: [], suite: null }));
    const S = c.floors, grand = !!T.grand;
    const bed = (i, main) => ({ k: 'bed', name: main ? 'Main bedroom' : 'Bedroom ' + i, area: (main ? T.main : T.bed) * s, min: grand ? 3.4 : c.type === 'tiny' ? 2.1 : 2.5, e: 1, o: 5 + i, main });
    const bath = () => ({ k: 'bath', name: 'Bathroom', area: T.bath * s, min: 1.4, e: 0.18, o: 4 });
    const wc = () => ({ k: 'wc', name: 'Guest toilet', area: 2.8, min: 1.15, e: 0.12, o: 1 });

    let ens = has('ensuite') ? clamp(c.baths - commonBathsNeeded(c), 0, Math.min(c.beds, grand ? 9 : 1)) : 0;
    let common = c.baths - ens;
    const beds = [];
    for (let i = 1; i <= c.beds; i++) beds.push(bed(i, i === 1 && c.beds > 1));
    if (c.beds === 1) beds[0].name = 'Bedroom';

    if (S === 1) {
      beds.forEach((b, i) => {
        if (i < ens) { if (i === 0) floors[0].suite = b; else { b.ens = true; floors[0].rooms.push(b); } }
        else floors[0].rooms.push(b);
      });
      for (let i = 0; i < common; i++) floors[0].rooms.push(bath());
    } else {
      const down = grand ? (c.beds >= 6 ? 2 : 1) : c.type === 'family' && c.beds >= 4 ? 1 : (c.type === 'rdp' && c.beds >= 4) || (c.type === 'container' && S === 2 && c.beds >= 3) ? 1 : 0;
      const ups = beds.slice(0, beds.length - down), downs = beds.slice(beds.length - down);
      const per = Math.ceil(ups.length / (S - 1));
      ups.forEach((b, i) => {
        const f = 1 + Math.min(S - 2, Math.floor(i / per));
        if (i === 0 && ens > 0) { floors[f].suite = b; ens--; }
        else { if (grand && ens > 0) { b.ens = true; ens--; } floors[f].rooms.push(b); }
      });
      downs.forEach((b) => { b.name = 'Guest bedroom'; if (ens > 0) { b.ens = true; ens--; } floors[0].rooms.push(b); });
      if (c.type === 'tiny') floors[0].rooms.push(bath());
      else if (c.type === 'rdp') { floors[0].rooms.push(bath()); if (common > 1) floors[1].rooms.push(bath()); }
      else {
        let f = 1, left = common + ens;
        while (left > 0) {
          if (f < S) floors[f].rooms.push(bath()); else floors[0].rooms.push(bath());
          f = f >= S ? 1 : f + 1; left--;
        }
        if (!floors[0].rooms.some((r) => r.k === 'bath')) floors[0].rooms.push(wc());
      }
    }
    if (grand) {
      floors[0].rooms.push({ k: 'lounge', name: 'Formal lounge', area: 26 * s, min: 3.6, e: 1, o: 0 });
      if (S === 1) floors[0].rooms.push(wc());
    }
    if (has('study')) floors[0].rooms.push({ k: 'study', name: 'Study', area: (grand ? 14 : 8) * s, min: 2.1, e: 0.7, o: 2 });
    return { floors, scullery: has('scullery') };
  }

  /* ---------- Layouts ---------- */
  function banded(c, T, prog, D, Ws, bands) {
    // bands: {f, b, c}; b = 0 means rooms on the street side only, passage at the back
    const S = c.floors, single = !bands.b;
    const zF = bands.b + bands.c, sw = S > 1 ? (T.grand ? 2.5 : 2.0) : 0;
    const scw = prog.scullery ? (T.grand ? 2.6 : 1.8) : 0;
    const hall = !single && (T.grand || c.type === 'family' || c.type === 'townhouse');
    const ew = hall ? (T.grand ? 3 : 1.7) : 0;
    const L0 = (T.open * c.size) / D;
    const minL = T.grand ? 5 : c.type === 'tiny' || c.type === 'rdp' ? 2.7 : 3.3;
    let best = { cost: Infinity };
    for (const lf of prog.floors[0].rooms.length > 7 ? [1, 1.15] : [1, 0.88, 1.12, 1.25, 1.4]) {
      const L = Math.max(minL, L0 * lf);
      const sx = L + scw;
      for (const W of Ws(L + scw + sw)) {
        let cost = (lf - 1) * (lf - 1) * 6 + W * 0.03;
        const out = [];
        for (let f = 0; f < S && cost < best.cost; f++) {
          const fl = prog.floors[f];
          const suW = fl.suite ? clamp((T.main * c.size) / (bands.f + (single ? 0 : bands.c)), T.grand ? 4.4 : 3, 6.5) + (single ? 1.8 : 0) : 0;
          const R = W - suW;
          const segs = [];
          const F = (a, b) => segs.push({ x: a, w: b - a, d: bands.f, band: 'F' });
          const B = (a, b) => segs.push({ x: a, w: b - a, d: bands.b, band: 'B' });
          if (single) {
            if (f === 0) F(sx + sw, R); else { F(0, sx); F(sx + sw, R); }
          } else if (f === 0) { F(L + ew, R); B(sx + sw, R); }
          else { F(0, R); B(0, sx); B(sx + sw, R); }
          const a = assign(fl.rooms, segs, f > 0, best.cost);
          cost += a.cost;
          out.push({ placed: a.placed, R, suW });
        }
        if (cost < best.cost) best = { cost, W, L, sx, out };
      }
    }
    return Object.assign(best, { D, bands, zF, sw, scw, ew, single });
  }

  function emitBanded(c, T, prog, g) {
    const { W, D, L, sx, sw, scw, ew, bands, zF, single } = g;
    const rooms = [];
    const add = (f, r, x, z, w, d, door, extra) => {
      const o = Object.assign({ f, k: r.k, name: r.name, main: r.main, openPlan: r.openPlan, x, z, w, d, door }, extra);
      rooms.push(o); return o;
    };
    const pOpen = T.proj && ew ? T.proj : 0;
    const pSuite = pOpen && c.floors === 1 && prog.floors[0].suite && T.grand ? T.proj : 0;
    g.out.forEach((o, f) => {
      if (f === 0) {
        add(0, { k: 'open', name: 'Open-plan living' }, 0, 0, L, D + pOpen, null);
        if (scw) add(0, { k: 'scullery', name: 'Scullery' }, L, single ? zF : 0, scw, single ? bands.f : bands.b, single ? 'B' : 'L');
        if (ew) add(0, { k: 'hall', name: 'Entrance' }, L, zF, ew, bands.f, null);
      }
      if (sw) add(f, { k: 'stair', name: 'Stairs' }, sx, single ? zF : 0, sw, single ? bands.f : bands.b, single ? 'B' : 'F');
      const x0 = f === 0 ? L : 0;
      if (o.R - x0 > 0.3) add(f, { k: 'pass', name: f ? 'Landing' : 'Passage' }, x0, bands.b, o.R - x0, bands.c, null);
      o.placed.forEach((p) => {
        const z = p.band === 'F' ? zF : 0, d = p.band === 'F' ? bands.f : bands.b, door = p.band === 'F' ? 'B' : 'F';
        if (p.r.ens) {
          const ew2 = clamp(p.w * 0.32, 1.5, 2.6);
          add(f, p.r, p.x, z, p.w - ew2, d, door);
          add(f, { k: 'bath', name: 'En-suite' }, p.x + p.w - ew2, z, ew2, d, 'L');
        } else add(f, p.r, p.x, z, p.w, d, door);
      });
      const su = prog.floors[f].suite;
      if (su) {
        if (single) {
          add(f, su, o.R, 0, o.suW - 1.8, D, 'L', { doorZ: bands.c / 2 });
          add(f, { k: 'bath', name: 'En-suite' }, W - 1.8, 0, 1.8, D, 'L');
        } else {
          add(f, su, o.R, bands.b, o.suW, bands.c + bands.f + pSuite, 'L', { doorZ: bands.c / 2 });
          add(f, { k: 'bath', name: 'En-suite' }, o.R, 0, o.suW, bands.b, 'F');
        }
      }
    });
    const projs = [];
    if (pOpen) projs.push({ x0: 0, x1: L, p: pOpen });
    if (pSuite) projs.push({ x0: g.out[0].R, x1: W, p: pSuite });
    return { rooms, projs };
  }

  function compact(c, T, prog) {
    const s = c.size, beds = prog.floors[0].rooms.filter((r) => r.k === 'bed');
    const rooms = [];
    const D = (beds.length === 2 ? (c.type === 'family' ? 8 : c.type === 'rdp' ? 6.6 : 6.4) : c.type === 'tiny' ? 4.3 : 5.6) * Math.sqrt(s);
    const L = Math.max(2.7, (T.open * s) / D * (c.beds === 0 ? 1.2 : 1));
    const bathD = beds.length === 2 ? clamp(T.bath * s / 2.9, 1.45, 2.2) : c.beds === 0 ? D * 0.5 : 1.55;
    const colW = c.beds === 0 ? 1.7 : Math.max(2.5, ((beds[0].area + (beds[1] ? beds[1].area : 0)) / (D - bathD)));
    const W = L + colW;
    rooms.push({ f: 0, k: 'open', name: c.beds === 0 ? 'Studio' : 'Living and kitchen', studio: c.beds === 0, x: 0, z: 0, w: L, d: D, door: null });
    const bathR = (z, d) => rooms.push({ f: 0, k: 'bath', name: 'Bathroom', x: L, z, w: colW, d, door: 'L' });
    if (beds.length === 2) {
      const d1 = (D - bathD) * beds[0].area / (beds[0].area + beds[1].area), d2 = D - bathD - d1;
      rooms.push({ f: 0, k: 'bed', name: beds[1].name, x: L, z: 0, w: colW, d: d2, door: 'L' });
      bathR(d2, bathD);
      rooms.push({ f: 0, k: 'bed', name: beds[0].name, main: true, x: L, z: d2 + bathD, w: colW, d: d1, door: 'L' });
    } else if (beds.length === 1) {
      bathR(0, bathD);
      rooms.push({ f: 0, k: 'bed', name: beds[0].name, x: L, z: bathD, w: colW, d: D - bathD, door: 'L' });
    } else {
      bathR(0, bathD);
      rooms.push({ f: 0, k: 'store', name: 'Wardrobe', x: L, z: bathD, w: colW, d: D - bathD, door: 'L' });
    }
    return { rooms, projs: [], W, D, L };
  }

  function strip(c) {
    const D = 2.44, rooms = [];
    if (c.beds === 0) {
      const W = 6.06, L = 4.5;
      rooms.push({ f: 0, k: 'open', name: 'Studio', studio: true, x: 0, z: 0, w: L, d: D, door: null });
      rooms.push({ f: 0, k: 'bath', name: 'Bathroom', x: L, z: 0, w: W - L, d: D, door: 'L' });
      return { rooms, projs: [], W, D, L };
    }
    const W = 12.19, L = 6.3, bw = 2.2;
    rooms.push({ f: 0, k: 'open', name: 'Living and kitchen', x: 0, z: 0, w: L, d: D, door: null });
    rooms.push({ f: 0, k: 'bath', name: 'Bathroom', x: L, z: 0, w: bw, d: 1.45, door: 'F' });
    rooms.push({ f: 0, k: 'pass', name: 'Passage', x: L, z: 1.45, w: bw, d: D - 1.45, door: null });
    rooms.push({ f: 0, k: 'bed', name: 'Bedroom', x: L + bw, z: 0, w: W - L - bw, d: D, door: 'L', doorZ: 1.45 + (D - 1.45) / 2 });
    return { rooms, projs: [], W, D, L };
  }

  function generate(cfg) {
    const c = normalise(JSON.parse(JSON.stringify(cfg)));
    const T = TYPES[c.type];
    const has = (e) => c.extras.includes(e) && !(EXTRAS[e].need && EXTRAS[e].need(c));
    const prog = programme(c, T);
    const q = Math.sqrt(c.size);
    let g, lay, mode;
    const plain = c.floors === 1 && c.beds <= 2 && c.baths === 1 && !has('study') && !has('scullery');
    const steps = (a, b, d) => { const r = []; for (let w = a; w < b; w += d) r.push(w); return r; };

    if (c.type === 'container') {
      if (plain && c.beds <= 1) { mode = 'strip'; lay = strip(c); }
      else {
        mode = 'banded';
        let best = { cost: Infinity };
        const lens = [6.06, 12.19, 18.25, 24.38];
        [[2, { f: 3.88, b: 0, c: 1 }], [3, { f: 3.25, b: 2.95, c: 1.12 }], [4, { f: 4.3, b: 4.2, c: 1.25 }]].forEach(([n, bands]) => {
          const D = n * 2.44;
          const r = banded(c, T, prog, D, (lo) => lens.filter((w) => w > lo + 0.5 || w > lo - 0.01), bands);
          r.cost += (r.W * D * c.floors) / 90; r.n = n;
          if (r.cost < best.cost) best = r;
        });
        g = best;
      }
    } else if (plain) { mode = 'compact'; lay = compact(c, T, prog); }
    else {
      mode = 'banded';
      const bands = c.type === 'tiny' ? { f: 3.3 * q, b: 0, c: T.c } : { f: T.f * q, b: T.b * q, c: T.c };
      const D = bands.f + bands.b + bands.c;
      // rough search over house widths first, then a fine one around the best
      g = banded(c, T, prog, D, (lo) => steps(lo + 1, lo + 24, 0.7), bands);
      const fine = banded(c, T, prog, D, (lo) => steps(Math.max(lo + 0.6, g.W - 0.6), g.W + 0.61, 0.2), bands);
      if (fine.cost < g.cost) g = fine;
    }
    if (g) lay = Object.assign(emitBanded(c, T, prog, g), { W: g.W, D: g.D, L: g.L });

    const p = {
      cfg: c, T, mode, W: lay.W, D: lay.D, L: lay.L, H: T.h, S: c.floors, rooms: lay.rooms, projs: lay.projs,
      te: WALLS[c.wall].t, ti: c.type === 'container' ? 0.09 : c.wall === 'timber' ? 0.1 : 0.11,
      opens: [], furn: [], ext: {}, has
    };
    p.modules = c.type === 'container' ? { rows: Math.round(p.D / 2.44), len: p.W > 7 ? 12.19 : 6.06 } : null;
    outside(p);
    rects(p);
    openings(p);
    furnish(p);
    measure(p);
    return p;
  }

  /* ---------- Outside: garage, veranda, pool and plot ---------- */
  function outside(p) {
    const { W, D, L, has, S, ext } = p;
    const pj = p.projs[0], pr = p.projs[1];
    const front = D + (pj ? pj.p : 0);
    const gw = has('garage2') ? 6.2 : has('garage') || has('carport') ? 3.5 : 0;
    if (gw) ext.garage = { x: W, z: D - 6.8, w: gw, d: 6.2, open: !has('garage') && !has('garage2') };
    if (has('balcony')) ext.balcony = { x: 0, z: D, w: Math.min(W, Math.max(L, 3)), d: pj ? pj.p : 1.5, posts: !pj };
    if (has('veranda')) {
      const x0 = pj ? pj.x1 : ext.balcony ? ext.balcony.w : 0, x1 = pr ? pr.x0 : W;
      if (x1 - x0 > 1.4) ext.veranda = { x: x0, z: D, w: x1 - x0, d: pj ? Math.max(1.8, pj.p) : 1.8 };
    }
    if (p.T.grand && !ext.veranda) {
      const h = p.rooms.find((r) => r.k === 'hall');
      ext.portico = { x: h.x + 0.05, z: D, w: h.w - 0.1 + 0.2, d: 2.4 };
    }
    const gz = ext.garage ? ext.garage.z : 0;
    const pw = Math.max(4, Math.min(L + 1, 8));
    if (has('patio')) ext.patio = { x: 0, z: -3.4, w: pw, d: 3.4 };
    if (has('pool')) ext.pool = { x: 0.6, z: (ext.patio ? -4.8 : -2.2) - 3.6, w: p.T.grand ? 9 : 6.5, d: 3.6 };
    if (has('flatlet')) {
      const fw = 5.6, fd = 3.8;
      ext.flatlet = { x: Math.max((ext.pool ? ext.pool.x + ext.pool.w : ext.patio ? pw : 0) + 1.6, W - fw), z: Math.min(-2.6, gz - 1.4) - fd, w: fw, d: fd };
    }
    if (has('tank')) ext.tank = { x: -1.25, z: Math.min(1.4, D / 3), r: 0.72 };
    let x1 = W + gw, z0 = Math.min(0, gz);
    ['patio', 'pool', 'flatlet'].forEach((k) => { const e = ext[k]; if (e) { x1 = Math.max(x1, e.x + e.w); z0 = Math.min(z0, e.z); } });
    const m = p.T.grand ? 3.4 : p.cfg.type === 'townhouse' ? 1.6 : 2.4;
    const f2 = Math.max(front, ext.veranda ? D + ext.veranda.d : 0, ext.balcony ? D + ext.balcony.d : 0, ext.portico ? D + ext.portico.d : 0);
    p.front = f2;
    p.site = { x0: -m - (ext.tank ? 0.3 : 0), z0: z0 - m, x1: x1 + m, z1: f2 + (p.T.grand ? 7 : 5) };
  }

  /* ---------- Inner room rectangles (after wall thickness) ---------- */
  const near = (a, b) => Math.abs(a - b) < 0.02;
  function rects(p) {
    p.rooms.forEach((r) => {
      const pf = r.f === 0 && p.projs.find((q) => r.x > q.x0 - 0.02 && r.x + r.w < q.x1 + 0.02 && r.z + r.d > p.D + 0.02);
      r.ext = { L: near(r.x, 0), R: near(r.x + r.w, p.W), B: near(r.z, 0), F: near(r.z + r.d, p.D) || !!pf };
      const i = (e) => (e ? p.te : p.ti / 2);
      r.ix = r.x + i(r.ext.L); r.iz = r.z + i(r.ext.B);
      r.iw = r.w - i(r.ext.L) - i(r.ext.R); r.id = r.d - i(r.ext.B) - i(r.ext.F);
      r.area = r.iw * r.id;
    });
  }

  /* ---------- Doors and windows ---------- */
  function openings(p) {
    const { rooms, opens, ext, W, D, H, has } = p;
    // side: which edge of the room; at: distance along the edge in world coordinates (centre)
    const put = (r, side, at, w, t, o) => {
      const horiz = side === 'F' || side === 'B';
      const e = Object.assign({
        f: r.f, t, w, horiz, side, ext: r.ext[side],
        x: horiz ? at : side === 'L' ? r.x : r.x + r.w,
        z: horiz ? (side === 'B' ? r.z : r.z + r.d) : at,
        y0: 0, y1: 2.1, room: r
      }, o);
      opens.push(e); return e;
    };
    const garageBlocks = (r) => r.f === 0 && ext.garage && !ext.garage.open;
    const winH = Math.min(2.15, H - 0.35);

    rooms.forEach((r) => {
      const cx = r.x + r.w / 2;
      // interior access
      if (r.k === 'pass') {
        const op = rooms.find((q) => q.f === r.f && q.k === 'open' && near(q.x + q.w, r.x));
        if (op) put(r, 'L', r.z + r.d / 2, r.id - 0.02, 'open', { y1: H - 0.3 });
        if (r.ext.R) {
          if (garageBlocks(r)) put(r, 'R', r.z + r.d / 2, 0.82, 'door', { into: 'L' });
          else put(r, 'R', r.z + r.d / 2, 0.6, 'window', { y0: 0.9, y1: winH });
        }
        if (r.ext.L && r.f > 0) put(r, 'L', r.z + r.d / 2, 0.6, 'window', { y0: 0.9, y1: winH });
        if (r.ext.B) for (let x = r.x + 1.6; x < r.x + r.w - 0.8; x += 2.8) put(r, 'B', x, 0.9, 'window', { y0: 1.2, y1: winH });
      } else if (r.k === 'hall') put(r, 'B', cx, r.iw - 0.1, 'open', { y1: H - 0.3 });
      else if (r.k === 'stair' || r.openPlan) put(r, r.door, cx, r.iw - 0.1, 'open', { y1: H - 0.3 });
      else if (r.door) {
        const dw = r.k === 'wc' || r.iw < 1.1 ? 0.7 : 0.8;
        if (r.door === 'F' || r.door === 'B') put(r, r.door, r.ix + 0.12 + dw / 2, dw, 'door', {});
        else {
          let z = r.doorZ != null ? r.z + r.doorZ : r.iz + r.id - 0.15 - dw / 2;
          if (r.k === 'scullery') z = r.iz + r.id - 0.1 - dw / 2;
          put(r, r.door, z, Math.min(dw, r.doorZ != null ? 0.8 : dw), 'door', {});
        }
      }

      // windows
      const small = r.k === 'bath' || r.k === 'wc' || r.k === 'store';
      const ws = (side) => {
        if (small) return put(r, side, side === 'F' || side === 'B' ? cx : r.z + r.d / 2, Math.min(0.75, r.iw * 0.5), 'window', { y0: 1.45, y1: winH });
        const len = side === 'F' || side === 'B' ? r.iw : r.id;
        const w = Math.min(p.T.grand ? 2.6 : 1.9, Math.max(0.7, len * 0.48));
        return put(r, side, side === 'F' || side === 'B' ? cx : r.z + r.d / 2, w, 'window', { y0: p.T.grand ? 0.4 : 0.85, y1: winH });
      };
      if (r.k === 'open') {
        const hasHall = rooms.some((q) => q.k === 'hall');
        const fw = 0.95;
        if (!hasHall) {
          put(r, 'F', r.ix + r.iw - 0.2 - fw / 2, fw, 'front', {});
          const free = r.iw - 0.2 - fw - 0.5;
          if (free > 0.8) put(r, 'F', r.ix + 0.25 + free / 2, Math.min(2.4, free * 0.8), 'window', { y0: 0.7, y1: winH });
        } else put(r, 'F', cx, Math.min(p.T.grand ? 4 : 3, r.iw * 0.68), 'window', { y0: 0.35, y1: winH });
        // back: sliding door on the left half, kitchen window on the right
        const sl = Math.min(p.T.grand ? 3.6 : 2.4, Math.max(1.4, r.iw * 0.42));
        put(r, 'B', r.ix + 0.3 + sl / 2, sl, 'slide', { y1: Math.min(2.2, H - 0.3) });
        const rest = r.iw - 0.3 - sl - 0.4;
        if (rest > 0.7) put(r, 'B', r.ix + 0.3 + sl + 0.2 + rest / 2, Math.min(1.5, rest * 0.75), 'window', { y0: 1.1, y1: winH });
        if (r.d > 4) put(r, 'L', r.z + r.d * 0.7, Math.min(2.2, r.d * 0.24), 'window', { y0: 0.85, y1: winH });
        if (r.d > 7) put(r, 'L', r.z + r.d * 0.36, 1.5, 'window', { y0: 0.85, y1: winH });
      } else if (r.k === 'hall') {
        put(r, 'F', cx, p.T.grand ? 1.6 : 0.95, 'front', { y1: p.T.grand ? 2.4 : 2.1, dbl: p.T.grand });
      } else if (r.k !== 'pass') {
        const b = ext.balcony;
        if (r.ext.F) {
          const ov = b && r.f === 1 ? Math.min(b.x + b.w, r.x + r.w) - Math.max(b.x, r.x) : 0;
          if (ov > 1.7 && !small && !p.balDoor) {
            p.balDoor = true;
            const a = Math.max(b.x, r.x);
            put(r, 'F', a + ov / 2, Math.min(2.4, ov * 0.65), 'slide', { y1: Math.min(2.2, H - 0.3) });
          } else ws('F');
        }
        if (r.ext.B) ws('B');
        const sideOk = !small || !(r.ext.F || r.ext.B);
        if (r.ext.R && sideOk && !garageBlocks(r)) ws('R');
        if (r.ext.L && sideOk) ws('L');
      }
    });
  }

  /* ---------- Furniture ---------- */
  function furnish(p) {
    const F = p.furn;
    p.rooms.forEach((r) => {
      const door = r.door || 'F';
      const horiz = door === 'F' || door === 'B';
      const U = horiz ? r.iw : r.id, V = horiz ? r.id : r.iw;
      const x1 = r.ix + r.iw, z1 = r.iz + r.id;
      // place in room coordinates: u along the door wall, v away from it; head = local direction the item faces from
      const put = (t, u, v, du, dv, head) => {
        if (du <= 0.1 || dv <= 0.1 || u < -0.01 || v < -0.01 || u + du > U + 0.02 || v + dv > V + 0.02) return false;
        let b;
        const loc = head || [0, 1];
        let hx, hz;
        if (door === 'F') { b = [r.ix + u, z1 - v - dv, du, dv]; hx = loc[0]; hz = -loc[1]; }
        else if (door === 'B') { b = [r.ix + u, r.iz + v, du, dv]; hx = loc[0]; hz = loc[1]; }
        else if (door === 'L') { b = [r.ix + v, r.iz + (U - u - du), dv, du]; hx = loc[1]; hz = -loc[0]; }
        else { b = [x1 - v - dv, r.iz + (U - u - du), dv, du]; hx = -loc[1]; hz = -loc[0]; }
        F.push({ f: r.f, t, x: b[0], z: b[1], w: b[2], d: b[3], hx, hz });
        return true;
      };
      const raw = (t, x, z, w, d, hx, hz) => { if (w > 0.1 && d > 0.1) F.push({ f: r.f, t, x, z, w, d, hx: hx || 0, hz: hz || 0 }); };
      // where the door sits along u
      let du0 = 0.95;
      if (r.doorZ != null) du0 = 1.0;

      if (r.k === 'bed') {
        const ward = V > 3 && !(r.doorZ != null && V < 3.2);
        const big = r.main ? 1.6 : 1.4;
        if (r.doorZ != null) {
          // full-depth end room: door high on the side wall, bed on the far wall
          const uc = U / 2 - 0.2;
          if (V > 2.9) put('bed', Math.max(0.1, uc - big / 2), V - 2.0, big, 2.0, [0, 1]);
          else put('bed', 0.05, V - 1.95, Math.min(big, U - 1), 1.95, [0, 1]);
          put('ward', 0.05, 0.02, Math.min(2.2, U - 1.5), 0.58);
        } else if (V >= 2.2 && (U >= 3 || (U >= 2.6 && p.opens.some((o) => o.room === r && o.t === 'slide')))) {
          const vb = ward ? 0.62 + Math.max(0, (V - 0.62 - big) / 2) : Math.max(0, (V - big) / 2);
          put('bed', U - 2.0, vb, 2.0, big, [1, 0]);
          if (ward) put('ward', du0 + 0.25, 0.02, U - du0 - 0.3, 0.58);
        } else {
          const bw = Math.min(big, U - 0.7, 1.4);
          put('bed', U - bw - 0.05, V - 2.0, bw, 2.0, [0, 1]);
          if (V > 3.1) put('ward', du0 + 0.25, 0.02, U - du0 - 0.3, 0.55);
        }
      } else if (r.k === 'bath') {
        if (V >= 2.1) {
          if (U >= 1.6) put(r.area > 3.6 ? 'tub' : 'shower', 0.03, V - 0.75, Math.min(1.7, U - 0.06), 0.72, [1, 0]);
          else put('shower', 0.03, V - 0.9, U - 0.06, 0.87);
          if (r.area > 9) put('shower', U - 1.0, 0.05, 0.95, 0.95);
          put('wc', U - 0.62, V - 1.42, 0.6, 0.4, [1, 0]);
          if (r.area <= 9) put('basin', U - 0.45, V - 2.05, 0.43, 0.5, [1, 0]);
          else put('basin', 0.03, V / 2 - 0.8, 0.45, 1.2, [-1, 0]);
        } else {
          put('shower', U - 0.85, V - 0.85, 0.82, 0.82);
          put('wc', Math.max(0.02, U - 1.4), V - 0.6, 0.4, 0.58, [0, 1]);
          put('basin', 0.02, V - 0.42, 0.45, 0.4, [0, 1]);
        }
      } else if (r.k === 'wc') {
        put('wc', U / 2 - 0.2, V - 0.62, 0.4, 0.6, [0, 1]);
        put('basin', U - 0.36, V - 1.35, 0.34, 0.42, [1, 0]);
      } else if (r.k === 'study') {
        put('desk', U / 2 - 0.75, V - 0.72, 1.5, 0.7, [0, 1]);
        put('chair', U / 2 - 0.25, V - 1.25, 0.5, 0.5);
        put('ward', U - 0.36, 0.1, 0.34, Math.min(1.8, V - 1));
      } else if (r.k === 'scullery') {
        put('counter', Math.max(0, 0), 1.0 < V - 0.6 ? V - 0.6 : 0, U, 0.58);
        put('counter', U - 0.6, 0.05, 0.58, Math.max(0, V - 0.7));
      } else if (r.k === 'store') {
        put('ward', 0.03, V - 0.55, U - 0.06, 0.52);
      } else if (r.k === 'lounge') {
        const cu = U / 2, cv = V / 2;
        if (V > 2.6 && U > 2.4) {
          const sw = Math.min(2.4, U - 0.6);
          put('sofa', cu - sw / 2, V - 1.0, sw, 0.9, [0, 1]);
          put('table', cu - 0.5, cv - 0.15, 1, 0.55);
          if (U > 4) { put('sofa', 0.15, cv - 0.7, 0.85, 1.4, [-1, 0]); put('sofa', U - 1, cv - 0.7, 0.85, 1.4, [1, 0]); }
        }
      } else if (r.k === 'open') openPlan(p, r, raw);
    });
    const g = p.ext.garage;
    if (g) {
      const n = g.w > 5 ? 2 : 1;
      for (let i = 0; i < n; i++) F.push({ f: 0, t: 'car', x: g.x + (g.w / n) * (i + 0.5) - 0.88, z: g.z + 0.9, w: 1.76, d: 4.3, hx: 0, hz: 1 });
    }
  }

  function openPlan(p, r, raw) {
    const { ix, iz, iw, id } = r, x1 = ix + iw, z1 = iz + id;
    r.zones = [];
    if (id < 3) { // container strip: everything in a line
      raw('counter', ix + iw * 0.45, iz + 0.02, iw * 0.55 - 0.02, 0.58);
      if (r.studio) { raw('bed', ix + 0.02, iz + 0.02 + 0.0, 1.35, 1.95, 0, -1); }
      else { raw('sofa', ix + 0.05, iz + 0.15, 0.85, 1.9, -1, 0); raw('table', ix + 1.3, iz + 0.75, 0.5, 0.9); }
      return;
    }
    const big = id > 7;
    const kd = big ? Math.max(2.9, id * 0.33) : Math.min(2.2, id * 0.4);
    // kitchen: counters in the back-right corner
    const sl = p.opens.find((o) => o.room === r && o.t === 'slide');
    const kx = sl.x + sl.w / 2 + 0.2;
    const scul = p.rooms.some((q) => q.k === 'scullery') && p.mode === 'banded';
    const passZ = p.rooms.find((q) => q.f === 0 && q.k === 'pass');
    const doorsHere = p.opens.filter((o) => !o.horiz && o.f === 0 && near(o.x, r.x + r.w)).map((o) => [o.z - o.w / 2, o.z + o.w / 2]);
    let ce = iz + kd;
    doorsHere.forEach(([a]) => { ce = Math.min(ce, a - 0.1); });
    if (ce - iz < 0.7) ce = iz + 0.6;
    raw('counter', kx, iz + 0.02, x1 - kx - 0.02, 0.6);
    if (ce - iz > 1) raw('counter', x1 - 0.62, iz + 0.62, 0.6, ce - iz - 0.62);
    if (iw > 4.2 && big) raw('island', kx + 0.1, iz + 1.75, Math.max(1.2, x1 - kx - 1.9), 0.85);
    void scul; void passZ;
    if (r.studio) {
      raw('bed', ix + 0.02, z1 - 1.5, 1.95, 1.4, -1, 0);
      raw('table', x1 - 1.1, iz + id * 0.5, 0.75, 0.75);
      return;
    }
    if (big) {
      // dining in the middle, lounge at the street side
      const dz = iz + kd + (id - kd) * 0.2;
      const tw = Math.min(2.4, iw * 0.42);
      raw('dining', ix + iw * 0.42 - tw / 2, dz - 0.5, tw, 1.0);
      const lz = z1 - Math.min(3.6, id * 0.4);
      raw('sofa', ix + 0.12, lz + 0.35, 0.92, Math.min(2.3, z1 - lz - 0.6), -1, 0);
      raw('table', ix + 1.55, lz + 0.8, 0.6, 1.1);
      if (iw > 4.4) raw('sofa', ix + iw * 0.36, lz - 0.05, Math.min(2.2, iw * 0.4), 0.9, 0, -1);
      r.zones = [['Kitchen', kx + (x1 - kx) / 2, iz + kd * 0.42], ['Dining', ix + iw * 0.42, dz], ['Living', ix + iw * 0.52, z1 - 1.3]];
    } else {
      raw('sofa', ix + 0.08, z1 - Math.min(2.1, id * 0.4) - 0.25, 0.85, Math.min(2.0, id * 0.4), -1, 0);
      raw('table', ix + iw * 0.42 - 0.35, iz + id * 0.47 - 0.35, 0.8, 0.8);
      r.zones = [['Kitchen', ix + iw * 0.55, iz + 1.05], ['Living', ix + iw * 0.55, z1 - 1.25]];
    }
  }

  /* ---------- Schedule ---------- */
  function measure(p) {
    const grossG = p.W * p.D + p.projs.reduce((s, q) => s + (q.x1 - q.x0) * q.p, 0);
    p.areas = {
      ground: grossG, house: grossG + (p.S - 1) * p.W * p.D,
      garage: p.ext.garage ? p.ext.garage.w * p.ext.garage.d : 0,
      flatlet: p.ext.flatlet ? p.ext.flatlet.w * p.ext.flatlet.d : 0,
      plot: (p.site.x1 - p.site.x0) * (p.site.z1 - p.site.z0)
    };
    p.notes = [];
    const smallBeds = p.rooms.filter((r) => r.k === 'bed' && r.area < 6);
    if (smallBeds.length) p.notes.push(smallBeds.map((r) => r.name).join(', ') + (smallBeds.length > 1 ? ' are' : ' is') + ' under the 6 m² minimum for a living or sleeping room. Make the house bigger or use fewer bedrooms.');
    if (p.areas.house < 30) p.notes.push('This home is under 30 m², the usual minimum for a permanent house. Ask your council before you build.');
  }

  Object.assign(HP, { TYPES, WALLS, ROOFS, ROOF_FIN, ROOF_COLS, EXTRAS, limits, normalise, defaults, generate, near });
})();
