/* Page wiring: choices -> plan -> drawings, 3D views, room table and links. */
(function () {
  'use strict';
  const HP = window.HP, $ = (id) => document.getElementById(id);
  const el = (tag, attrs, html) => { const e = document.createElement(tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); if (html != null) e.innerHTML = html; return e; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Nav and footer ---------- */
  $('year').textContent = new Date().getFullYear();
  const toggle = document.querySelector('.nav-toggle'), nav = $('site-nav');
  const setOpen = (o) => { toggle.setAttribute('aria-expanded', String(o)); nav.classList.toggle('is-open', o); };
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); } });

  /* ---------- State, kept in the address so a design can be shared ---------- */
  const KEYS = { t: 'type', f: 'floors', b: 'beds', w: 'baths', s: 'size', m: 'wall', mc: 'wallCol', r: 'roof', rf: 'roofFin', rc: 'roofCol' };
  function fromHash() {
    if (!location.hash.includes('=')) return null;
    const q = new URLSearchParams(location.hash.slice(1));
    if (!HP.TYPES[q.get('t')]) return null;
    const c = {};
    Object.entries(KEYS).forEach(([k, v]) => { const x = q.get(k); if (x != null) c[v] = ['type', 'wall', 'roof', 'roofFin'].includes(v) ? x : +x; });
    if (q.get('x') != null) c.extras = q.get('x').split('.').filter(Boolean);
    return HP.normalise(Object.assign(HP.defaults(c.type), c));
  }
  function toHash(c) {
    const q = new URLSearchParams();
    Object.entries(KEYS).forEach(([k, v]) => q.set(k, c[v]));
    q.set('x', c.extras.join('.'));
    return '#' + q.toString();
  }
  const shareURL = () => location.href.split('#')[0] + toHash(cfg);
  let cfg = fromHash() || HP.defaults('family');
  let plan, tab = 0, inside = false, spin = false, saveTimer, touched = !!fromHash();

  /* ---------- Controls ---------- */
  function radios(id, items, value, on, cls) {
    const box = $(id); box.textContent = '';
    items.forEach(([v, html, title]) => {
      const l = el('label', cls ? { class: cls } : {}), i = el('input', { type: 'radio', name: id, value: v });
      i.checked = String(v) === String(value);
      if (title) i.setAttribute('aria-label', title);
      i.addEventListener('change', () => { on(v); const again = $(id).querySelector('input:checked'); if (again) again.focus({ preventScroll: true }); });
      l.append(i); l.insertAdjacentHTML('beforeend', html); box.append(l);
    });
  }
  const typeBox = $('types');
  Object.entries(HP.TYPES).forEach(([k, t]) => {
    const l = el('label', { class: 'type' }), i = el('input', { type: 'radio', name: 'type', value: k });
    i.addEventListener('change', () => { cfg = HP.defaults(k); tab = 0; update(); });
    l.append(i, el('canvas', { width: 320, height: 200, 'data-type': k, 'aria-hidden': 'true' }), el('span', {}, t.label));
    typeBox.append(l);
  });
  function stepper(id, one, many, lim) {
    const box = $(id), v = cfg[id];
    if (!box.firstChild) {
      const minus = el('button', { type: 'button', 'aria-label': 'Fewer ' + many }, '&minus;'), plus = el('button', { type: 'button', 'aria-label': 'More ' + many }, '+');
      minus.addEventListener('click', () => { if (minus.getAttribute('aria-disabled') !== 'true') { cfg[id]--; update(); } });
      plus.addEventListener('click', () => { if (plus.getAttribute('aria-disabled') !== 'true') { cfg[id]++; update(); } });
      box.append(minus, el('output', { 'aria-live': 'polite' }), plus);
    }
    box.children[1].textContent = id === 'beds' && v === 0 ? 'Studio' : v;
    box.children[0].setAttribute('aria-disabled', String(v <= lim[0]));
    box.children[2].setAttribute('aria-disabled', String(v >= lim[1]));
  }
  ['out', 'in'].forEach((g) => Object.entries(HP.EXTRAS).filter(([, x]) => x.group === g).forEach(([k, x]) => {
    const l = el('label', { class: 'check' }), i = el('input', { type: 'checkbox', value: k });
    i.addEventListener('change', () => {
      cfg.extras = cfg.extras.filter((e) => e !== k && !(i.checked && x.solo && HP.EXTRAS[e].solo === x.solo));
      if (i.checked) cfg.extras.push(k);
      update();
    });
    l.append(i, el('span', {}, x.label + '<small></small>'));
    $('extras-' + g).append(l);
  }));
  $('size').addEventListener('input', (e) => { cfg.size = +e.target.value; update(); });

  function syncControls() {
    const T = HP.TYPES[cfg.type], lim = HP.limits(cfg);
    typeBox.querySelectorAll('input').forEach((i) => { i.checked = i.value === cfg.type; });
    const fl = []; for (let f = lim.floors[0]; f <= lim.floors[1]; f++) fl.push([f, String(f)]);
    radios('floors', fl, cfg.floors, (v) => { cfg.floors = v; tab = Math.min(typeof tab === 'number' ? tab : 0, v - 1); update(); });
    stepper('beds', 'bedroom', 'bedrooms', lim.beds);
    stepper('baths', 'bathroom', 'bathrooms', lim.baths);
    $('size').value = cfg.size;
    const pc = Math.round((cfg.size - 1) * 100);
    $('size-out').textContent = pc === 0 ? 'Standard' : (pc > 0 ? '+' : '−') + Math.abs(pc) + '%';
    radios('wall', T.walls.map((w) => [w, HP.WALLS[w].label]), cfg.wall, (v) => { cfg.wall = v; cfg.wallCol = 0; update(); });
    const sw = (cols) => cols.map(([n, c], i) => [i, `<i style="background:${c}"></i>${n}`]);
    radios('wallCol', sw(HP.WALLS[cfg.wall].cols), cfg.wallCol, (v) => { cfg.wallCol = v; update(); }, 'swatch');
    radios('roof', Object.entries(HP.ROOFS), cfg.roof, (v) => { cfg.roof = v; update(); });
    radios('roofFin', Object.entries(HP.ROOF_FIN), cfg.roofFin, (v) => { cfg.roofFin = v; update(); });
    radios('roofCol', sw(HP.ROOF_COLS), cfg.roofCol, (v) => { cfg.roofCol = v; update(); }, 'swatch');
    $('roof-finish').hidden = cfg.roof === 'flat';
    $('roof-colour').hidden = cfg.roof === 'flat';
    document.querySelectorAll('.check input').forEach((i) => {
      const x = HP.EXTRAS[i.value], why = x.need ? x.need(cfg) : '';
      i.disabled = !!why; i.checked = !why && cfg.extras.includes(i.value);
      i.parentElement.querySelector('small').textContent = why;
    });
  }

  /* ---------- 3D ---------- */
  const canvas = $('view');
  let main = null, snap = null;
  try {
    main = new HP.Renderer(canvas);
    snap = new HP.Renderer(el('canvas', { width: 960, height: 640 }));
  } catch (err) { $('gl-error').hidden = false; canvas.hidden = true; document.querySelector('.view-tools').hidden = true; document.querySelector('.view-hint').hidden = true; $('views').hidden = true; if (window.console) console.warn(err); }

  const R = Math.PI / 180;
  const VIEWS = {
    corner: { label: 'Corner', yaw: -34, pitch: 15 }, front: { label: 'Front', yaw: 0, pitch: 7 }, back: { label: 'Back', yaw: 180, pitch: 9 },
    left: { label: 'Left side', yaw: -90, pitch: 9 }, right: { label: 'Right side', yaw: 90, pitch: 9 }, aerial: { label: 'Aerial', yaw: -24, pitch: 52, all: true }
  };
  const FOV = 27 * R;
  // Finds the closest distance at which the whole box fits the frame.
  function camera(yaw, pitch, zoom, asp, box, margin) {
    const at = [0, 1, 2].map((i) => (box.min[i] + box.max[i]) / 2);
    const y = yaw * R, p = pitch * R, dir = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
    const right = [Math.cos(y), 0, -Math.sin(y)], up = HP.V.cross(dir, right);
    const tv = Math.tan(FOV / 2) / margin, th = tv * asp;
    let d = 0;
    for (let i = 0; i < 8; i++) {
      const r = [0, 1, 2].map((k) => ((i >> k) & 1 ? box.max[k] : box.min[k]) - at[k]);
      const toward = HP.V.dot(r, dir);
      d = Math.max(d, Math.abs(HP.V.dot(r, right)) / th + toward, Math.abs(HP.V.dot(r, up)) / tv + toward);
    }
    d *= zoom;
    return { at, eye: at.map((v, k) => v + dir[k] * d), fov: FOV };
  }
  const visAll = (k) => !k.startsWith('cut') && !k.startsWith('in');
  const visFloor = (f) => (k) => { if (k === 'land' || k === 'site') return true; if (k === 'roof') return false; const n = +k.slice(-1); if (n < f) return !k.startsWith('cut'); if (n === f) return !k.startsWith('ext'); return false; };
  const floorTab = () => (typeof tab === 'number' ? tab : 0);
  const cam = { yaw: VIEWS.corner.yaw, pitch: VIEWS.corner.pitch, zoom: 1, box: null, view: 'corner' };
  let anim = null, frame = 0, boxFrom = null;

  function shadowFor(r, p, vis) {
    const s = p.site, c = [(s.x0 + s.x1) / 2, 2, (s.z0 + s.z1) / 2];
    r.shadowPass(vis, c, Math.hypot(s.x1 - s.x0, s.z1 - s.z0) / 2 + 4);
  }
  function draw() {
    frame = 0;
    if (!main || !plan) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const now = performance.now();
    if (anim) {
      const k = Math.min(1, (now - anim.t) / 650), q = 1 - Math.pow(1 - k, 3);
      ['yaw', 'pitch', 'zoom'].forEach((n) => { cam[n] = anim.from[n] + (anim.to[n] - anim.from[n]) * q; });
      if (k === 1) anim = null;
    }
    if (spin && !anim) cam.yaw += 0.16;
    const target = VIEWS[cam.view] && VIEWS[cam.view].all && !inside ? plan.boxAll : plan.box;
    // ease the framing when the house changes size
    if (!cam.box || calm) cam.box = JSON.parse(JSON.stringify(target));
    let moving = false;
    ['min', 'max'].forEach((m) => { for (let i = 0; i < 3; i++) { const d = target[m][i] - cam.box[m][i]; if (Math.abs(d) > 0.01) { cam.box[m][i] += d * 0.18; moving = true; } else cam.box[m][i] = target[m][i]; } });
    const vis = inside ? visFloor(floorTab()) : visAll;
    if (main.dirty) { shadowFor(main, plan, vis); main.dirty = false; }
    main.render(camera(cam.yaw, cam.pitch, cam.zoom, w / h, cam.box, 1.12), vis);
    if (anim || spin || moving) redraw();
  }
  function redraw() { if (!frame) frame = requestAnimationFrame(draw); }
  function go(view, pitch) {
    const v = VIEWS[view];
    let dy = (((pitch != null ? cam.yaw : v.yaw) - cam.yaw) % 360 + 540) % 360 - 180;
    const to = { yaw: cam.yaw + dy, pitch: pitch != null ? pitch : v.pitch, zoom: 1 };
    cam.view = view; setSpin(false);
    if (calm) { Object.assign(cam, to); anim = null; } else anim = { t: performance.now(), from: { yaw: cam.yaw, pitch: cam.pitch, zoom: cam.zoom }, to };
    marks(); redraw();
  }
  const marks = () => document.querySelectorAll('.view-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === cam.view && !inside)));
  function setSpin(on) { spin = on; $('spin').setAttribute('aria-pressed', String(on)); if (on) redraw(); }
  function setInside(on) {
    inside = on; $('lift').setAttribute('aria-pressed', String(on));
    if (main) main.dirty = true;
    if (on) { if (typeof tab !== 'number') { tab = 0; drawPlan(); } go('corner', 56); } else if (cam.pitch > 40 && cam.view === 'corner') go('corner', VIEWS.corner.pitch);
    marks(); redraw();
  }
  $('lift').addEventListener('click', () => setInside(!inside));
  $('spin').addEventListener('click', () => setSpin(!spin));

  Object.entries(VIEWS).forEach(([k, v]) => {
    const b = el('button', { type: 'button', class: 'view-btn', 'data-view': k, 'aria-pressed': String(k === 'corner') });
    b.append(el('canvas', { width: 360, height: 240, 'aria-hidden': 'true' }), el('span', {}, v.label));
    b.addEventListener('click', () => { if (inside) { inside = false; $('lift').setAttribute('aria-pressed', 'false'); main.dirty = true; } go(k); show('view'); });
    $('views').append(b);
  });

  // turning and zooming
  const ptr = new Map(); let pinch = 0;
  const free = () => { anim = null; cam.view = ''; marks(); };
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; setSpin(false); });
  canvas.addEventListener('pointermove', (e) => {
    if (!ptr.has(e.pointerId)) return;
    const p = ptr.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1];
    ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptr.size === 1) { if (!dx && !dy) return; free(); cam.yaw -= dx * 0.4; cam.pitch = Math.min(85, Math.max(3, cam.pitch + dy * 0.3)); }
    else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.zoom = Math.min(2, Math.max(0.35, (cam.zoom * pinch) / d)); pinch = d; }
    redraw();
  });
  ['pointerup', 'pointercancel'].forEach((t) => canvas.addEventListener(t, (e) => { ptr.delete(e.pointerId); pinch = 0; }));
  const zoomBy = (k) => { anim = null; cam.zoom = Math.min(2, Math.max(0.35, cam.zoom * k)); redraw(); };
  // the wheel only zooms once the view has been clicked, so the page still scrolls past it
  canvas.addEventListener('wheel', (e) => { if (document.activeElement !== canvas) return; e.preventDefault(); zoomBy(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  $('zoom-in').addEventListener('click', () => zoomBy(0.85));
  $('zoom-out').addEventListener('click', () => zoomBy(1.18));
  canvas.addEventListener('keydown', (e) => {
    const m = { ArrowLeft: [8, 0, 1], ArrowRight: [-8, 0, 1], ArrowUp: [0, 5, 1], ArrowDown: [0, -5, 1], '+': [0, 0, 0.9], '=': [0, 0, 0.9], '-': [0, 0, 1.1] }[e.key];
    if (!m) return;
    e.preventDefault(); setSpin(false); free(); cam.yaw += m[0]; cam.pitch = Math.min(85, Math.max(3, cam.pitch + m[1])); cam.zoom = Math.min(2, Math.max(0.35, cam.zoom * m[2])); redraw();
  });
  new ResizeObserver(redraw).observe(canvas);

  /* ---------- Still pictures: view buttons, house type cards, print ---------- */
  function shoot(p, view, asp, margin) {
    const v = VIEWS[view];
    snap.render(camera(v.yaw, v.pitch, 1, asp, v.all ? p.boxAll : p.box, margin || 1.1), visAll);
    return snap.canvas;
  }
  function copyTo(c, src) { const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); }
  function snapLoad(p, model) { snap.load(model || HP.buildModel(p)); shadowFor(snap, p, visAll); }
  function thumbs() {
    if (!snap) return;
    snapLoad(plan, lastModel);
    document.querySelectorAll('.view-btn').forEach((b) => copyTo(b.querySelector('canvas'), shoot(plan, b.dataset.view, 1.5)));
  }
  function typeCards() {
    if (!snap) return;
    const list = [...document.querySelectorAll('.type canvas')];
    const next = () => {
      const c = list.shift();
      if (!c) { snap.canvas.width = 960; snap.canvas.height = 640; thumbs(); return; }
      const p = HP.generate(HP.defaults(c.dataset.type));
      snap.canvas.width = 640; snap.canvas.height = 400;
      snapLoad(p); copyTo(c, shoot(p, 'corner', 1.6, 1.04)); setTimeout(next, 0);
    };
    next();
  }

  /* ---------- Drawings ---------- */
  function drawPlan() {
    const tabs = [...Array(plan.S).keys()].map((f) => [f, HP.floorName(f)]).concat([['site', 'Site plan']]);
    if (typeof tab === 'number' && tab >= plan.S) tab = plan.S - 1;
    const box = $('plan-tabs'), had = box.contains(document.activeElement);
    box.textContent = '';
    tabs.forEach(([k, label], i) => {
      const b = el('button', { type: 'button', role: 'tab', id: 'tab-' + k, 'aria-selected': String(k === tab), 'aria-controls': 'plan', tabindex: k === tab ? 0 : -1 }, label);
      const pick = (t) => { tab = t; drawPlan(); if (inside) { if (typeof t === 'number') { main.dirty = true; redraw(); } else setInside(false); } };
      b.addEventListener('click', () => pick(k));
      b.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length][0]); } });
      box.append(b);
      if (k === tab) { $('plan').setAttribute('aria-labelledby', b.id); if (had) setTimeout(() => $('tab-' + tab).focus(), 0); }
    });
    $('plan').innerHTML = tab === 'site' ? HP.siteSVG(plan) : HP.floorSVG(plan, tab);
  }

  const num = (v) => Math.round(v).toLocaleString('en-ZA');
  function describe() {
    const c = plan.cfg, T = HP.TYPES[c.type];
    return `${T.label}, ${c.floors} floor${c.floors > 1 ? 's' : ''}, ${c.beds === 0 ? 'studio' : c.beds + ' bedroom' + (c.beds > 1 ? 's' : '')}, ${c.baths} bathroom${c.baths > 1 ? 's' : ''}, about ${num(plan.areas.house)} m²`;
  }
  function facts() {
    const a = plan.areas, s = plan.site, c = plan.cfg;
    $('title-block').innerHTML = [['House', HP.TYPES[c.type].label], ['Built from', HP.WALLS[c.wall].label], ['Floor area', num(a.house) + ' m²'], ['House size', plan.W.toFixed(1) + ' × ' + plan.D.toFixed(1) + ' m'],
      ['Plot needed', 'about ' + Math.ceil(s.x1 - s.x0) + ' × ' + Math.ceil(s.z1 - s.z0) + ' m']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    let h = '<thead><tr><th scope="col">Room</th><th scope="col" class="num">Size</th><th scope="col" class="num">Area</th></tr></thead><tbody>';
    for (let f = 0; f < plan.S; f++) {
      h += `<tr><th colspan="3" scope="colgroup">${HP.floorName(f)}</th></tr>`;
      plan.rooms.filter((r) => r.f === f).forEach((r) => { h += `<tr><td>${r.name}</td><td class="num">${r.iw.toFixed(1)} × ${r.id.toFixed(1)} m</td><td class="num">${r.area.toFixed(1)} m²</td></tr>`; });
    }
    const g = plan.ext.garage;
    if (g || a.flatlet) h += '<tr><th colspan="3" scope="colgroup">Outside</th></tr>';
    if (g) h += `<tr><td>${g.open ? 'Carport' : 'Garage'}</td><td class="num">${g.w.toFixed(1)} × ${g.d.toFixed(1)} m</td><td class="num">${a.garage.toFixed(1)} m²</td></tr>`;
    if (a.flatlet) h += `<tr><td>Flatlet</td><td class="num">${plan.ext.flatlet.w.toFixed(1)} × ${plan.ext.flatlet.d.toFixed(1)} m</td><td class="num">${a.flatlet.toFixed(1)} m²</td></tr>`;
    h += `</tbody><tfoot><tr><th scope="row" colspan="2">House, measured outside the walls</th><td class="num">${a.house.toFixed(0)} m²</td></tr></tfoot>`;
    $('schedule').innerHTML = h;
    $('notes').innerHTML = plan.notes.map((n) => `<li>${n}</li>`).join('');
    cost();
    $('mail').href = 'mailto:hello@example.com?subject=' + encodeURIComponent('Home plan: ' + describe()) + '&body=' + encodeURIComponent('Hello,\n\nI would like this home drawn up.\n\n' + describe() + '\n\nOpen the design:\n' + shareURL() + '\n');
  }
  function cost() {
    const r = parseFloat($('rate').value), a = plan.areas, tot = a.house + (plan.ext.garage && !plan.ext.garage.open ? a.garage : 0) + a.flatlet;
    $('cost-out').textContent = r > 0 ? `About R ${num(r * tot)} for ${num(tot)} m², at your price.` : '';
  }
  $('rate').addEventListener('input', cost);

  /* ---------- Update everything ---------- */
  let lastModel, thumbTimer;
  function update(first) {
    HP.normalise(cfg);
    plan = HP.generate(cfg);
    syncControls(); drawPlan(); facts();
    if (main) {
      const w = { brick: '--plan-masonry', plaster: '--plan-masonry', timber: '--plan-timber', steel: '--plan-steel' }[cfg.wall];
      plan.capColor = HP.rgb(getComputedStyle(document.documentElement).getPropertyValue(w).trim());
      lastModel = HP.buildModel(plan);
      main.load(lastModel); redraw();
      if (!first) { clearTimeout(thumbTimer); thumbTimer = setTimeout(thumbs, 120); }
    }
    if (!first || touched) { clearTimeout(saveTimer); saveTimer = setTimeout(() => history.replaceState(null, '', toHash(cfg)), 250); }
    HP.plan = plan;
  }

  /* ---------- Buttons ---------- */
  const say = (t) => { $('status').textContent = t; clearTimeout(say.t); say.t = setTimeout(() => { $('status').textContent = ''; }, 5000); };
  function show(which) {
    $('designer').dataset.show = which;
    document.querySelectorAll('.stage-switch button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.show === which)));
    redraw();
  }
  document.querySelectorAll('.stage-switch button').forEach((b) => b.addEventListener('click', () => show(b.dataset.show)));
  $('reset').addEventListener('click', () => { cfg = HP.defaults(cfg.type); tab = 0; if (inside) setInside(false); update(); say('Back to the standard ' + HP.TYPES[cfg.type].label.replace(/^[A-Z](?=[a-z])/, (m) => m.toLowerCase()) + '.'); });
  $('share').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(shareURL()); say('Link copied.'); }
    catch (e) { history.replaceState(null, '', toHash(cfg)); say('Could not copy. The link is in your address bar.'); }
  });
  $('download').addEventListener('click', () => {
    const blob = new Blob([$('plan').innerHTML], { type: 'image/svg+xml' }), a = el('a', { href: URL.createObjectURL(blob), download: `${cfg.type}-${tab === 'site' ? 'site-plan' : HP.floorName(tab).toLowerCase().replace(' ', '-')}.svg` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    say('Drawing saved as an SVG file.');
  });
  function fillPrint() {
    const sheet = $('print-sheet'), foot = `<p>${describe()}. Concept sketch only, not for council submission or building.</p>`;
    let h = '';
    if (snap) snapLoad(plan, lastModel);
    if (snap) h += `<div class="sheet"><h2>${HP.TYPES[cfg.type].label}</h2><div class="sheet-views">` + Object.keys(VIEWS).map((k) => `<figure><img alt="" src="${shoot(plan, k, 1.5).toDataURL('image/jpeg', 0.9)}"><figcaption>${VIEWS[k].label}</figcaption></figure>`).join('') + `</div>${foot}</div>`;
    for (let f = 0; f < plan.S; f++) h += `<div class="sheet"><h2>${HP.floorName(f)}</h2>${HP.floorSVG(plan, f)}${foot}</div>`;
    h += `<div class="sheet"><h2>Site plan</h2>${HP.siteSVG(plan)}${foot}</div>`;
    sheet.innerHTML = h;
    return Promise.all([...sheet.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  }
  window.addEventListener('beforeprint', () => { if (!$('print-sheet').innerHTML) fillPrint(); });
  window.addEventListener('afterprint', () => { $('print-sheet').innerHTML = ''; });
  $('print').addEventListener('click', () => fillPrint().then(() => window.print()));
  window.addEventListener('hashchange', () => { const c = fromHash(); if (c && toHash(c) !== toHash(cfg)) { cfg = c; tab = 0; update(); } });

  show('view');
  update(true);
  typeCards();
})();
