/* DrawUp Explore v34: "Explore the League", the firm showcase globe.
 *
 * A coded, spinning globe (canvas 2D, no map service, no AI calls) with two modes:
 *   - Projects: project pins. Turn the globe or tap a pin and the board on the right fills with the projects there.
 *   - Firms & People: firm offices and members who chose to be discoverable. Tap one and the board shows their
 *     projects wherever they are, with arcs drawn on the globe from them to each project.
 * New firms and members pop up on the globe while the page is open (a light check every 60 s, only while visible).
 *
 * Data: public Supabase reads only (firms + firm_offices, aec_projects + project_images + project_firms + project_people,
 * profiles where discoverable). Rows flagged is_demo are never shown. People are placed at city level from the
 * location they typed on their own public profile. Places come from /vendor/drawup-places.js (GeoNames, CC BY 4.0),
 * loaded only when this page opens.
 *
 * Page: #explore (DrawUpStudio.registerPage). Also linked from Discover > Explore in the top menu.
 * Public API: window.DrawUpExplore.open({ mode: 'projects'|'people', q }).
 */
(function () {
  'use strict';
  if (window.DrawUpExplore) return;
  const S = window.DrawUpStudio;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const DEG = Math.PI / 180;
  const SAVE_KEY = 'du-explore-saved-v34';

  /* ------------------------------------------------------------------ places */
  const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico' };
  const STATE_BY_NAME = Object.fromEntries(Object.entries(STATES).map(([k, v]) => [v.toLowerCase(), k]));
  const ALIASES = { usa: 'US', 'u.s.': 'US', 'u.s.a.': 'US', 'united states': 'US', 'united states of america': 'US', america: 'US', uk: 'GB', 'u.k.': 'GB', england: 'GB', scotland: 'GB', wales: 'GB', 'great britain': 'GB', uae: 'AE', 'u.a.e.': 'AE', 'south korea': 'KR', korea: 'KR', russia: 'RU', vietnam: 'VN', 'czech republic': 'CZ', holland: 'NL', 'the netherlands': 'NL' };
  let P = null; // { city: Map(key -> [lat,lon]), byName: Map(name -> [[lat,lon,cc,st]]), cc: Map(name->code), countries, states }
  function loadPlaces() {
    if (P) return Promise.resolve(P);
    return new Promise((res, rej) => {
      const done = () => {
        const D = window.DRAWUP_PLACES; if (!D) { rej(new Error('Places did not load.')); return; }
        const city = new Map(), byName = new Map(), cc = new Map();
        D.cities.split('\n').forEach(line => {
          const [n, c, st, la, lo] = line.split('|'); const k = norm(n).toLowerCase(), ll = [+la, +lo];
          const key = k + '|' + c + '|' + st; if (!city.has(key)) city.set(key, ll);
          const kc = k + '|' + c; if (!city.has(kc)) city.set(kc, ll);
          if (!byName.has(k)) byName.set(k, [+la, +lo, c, st]);
        });
        Object.entries(D.countries).forEach(([code, v]) => { cc.set(norm(v[0]).toLowerCase(), code); cc.set(code.toLowerCase(), code); });
        Object.entries(ALIASES).forEach(([k, v]) => cc.set(k, v));
        P = { city, byName, cc, countries: D.countries, states: D.states }; res(P);
      };
      if (window.DRAWUP_PLACES) { done(); return; }
      const s = document.createElement('script'); s.src = '/vendor/drawup-places.js?v=34.0'; s.onload = done; s.onerror = () => rej(new Error('Places did not load.'));
      document.head.appendChild(s);
    });
  }
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  function countryCode(c) { if (!c) return ''; const k = norm(c).toLowerCase(); return P.cc.get(k) || (k.length === 2 ? k.toUpperCase() : ''); }
  /* Returns [lat, lon, label, precision] or null. precision: 'city' | 'state' | 'country'. */
  function locate(city, state, country) {
    city = norm(city); state = norm(state); let cc = countryCode(country);
    let st = state ? (state.length === 2 ? state.toUpperCase() : STATE_BY_NAME[state.toLowerCase()] || '') : '';
    if (st && STATES[st] && !cc) cc = 'US';
    if (!cc && !st && !city) return null;
    if (!cc && !country) cc = 'US'; // DrawUp's default when a country is blank
    const label = [city, st || state, cc && cc !== 'US' ? (P.countries[cc] || [country])[0] : ''].filter(Boolean).join(', ');
    if (city) {
      const k = city.toLowerCase();
      const hit = (st && P.city.get(k + '|' + cc + '|' + st)) || P.city.get(k + '|' + cc);
      if (hit) return [hit[0], hit[1], label, 'city'];
      if (!country && !state) { const any = P.byName.get(k); if (any) return [any[0], any[1], label, 'city']; }
    }
    if (cc === 'US' && st && P.states[st]) return [P.states[st][0], P.states[st][1], label || STATES[st], 'state'];
    if (cc && P.countries[cc]) return [P.countries[cc][1], P.countries[cc][2], label || P.countries[cc][0], 'country'];
    return null;
  }
  /* Free-text "Atlanta, GA" / "London, United Kingdom" / "Remote". */
  function locateText(t) {
    const parts = norm(t).split(/\s*[,\u00b7|\/]\s*/).filter(Boolean); if (!parts.length || /^remote$/i.test(parts[0])) return null;
    if (parts.length === 1) { const p = parts[0]; const cc = countryCode(p); if (cc && P.countries[cc]) return locate('', '', p); const st = p.length === 2 ? p.toUpperCase() : STATE_BY_NAME[p.toLowerCase()]; if (st && STATES[st]) return locate('', st, 'US'); return locate(p, '', ''); }
    const last = parts[parts.length - 1], st = last.length === 2 ? last.toUpperCase() : STATE_BY_NAME[last.toLowerCase()];
    if (st && STATES[st]) return locate(parts[0], st, 'US');
    return locate(parts[0], parts.length > 2 ? parts[1] : '', last);
  }

  /* ------------------------------------------------------------------ categories */
  const CATS = [['all', 'All'], ['sports', 'Sports'], ['housing', 'Housing'], ['civic', 'Civic'], ['education', 'Education'], ['healthcare', 'Healthcare'], ['commercial', 'Commercial'], ['hospitality', 'Hospitality']];
  function catOf(t) {
    t = String(t || '').toLowerCase();
    if (/arena|stadium|sport|athlet|ballpark|field|gym|court|aquatic/.test(t)) return 'sports';
    if (/hous|resident|multi.?family|apartment|condo|dorm/.test(t)) return 'housing';
    if (/civic|govern|library|museum|cultur|court ?house|city hall|transit|station|airport|park|memorial|religio|church/.test(t)) return 'civic';
    if (/educat|school|universit|college|campus|k-12|academ/.test(t)) return 'education';
    if (/health|hospital|medical|clinic|care/.test(t)) return 'healthcare';
    if (/hotel|hospitality|resort|restaurant/.test(t)) return 'hospitality';
    if (/office|commercial|retail|mixed|workplace|tower|industrial|lab/.test(t)) return 'commercial';
    return 'other';
  }
  const CAT_LABEL = { sports: 'Sports', housing: 'Housing', civic: 'Civic', education: 'Education', healthcare: 'Healthcare', commercial: 'Commercial', hospitality: 'Hospitality', other: 'Project' };

  /* ------------------------------------------------------------------ data */
  const db = async () => { for (let i = 0; i < 100; i++) { if (window.drawupSupabaseClient) return window.drawupSupabaseClient; await new Promise(r => setTimeout(r, 100)); } return null; };
  const D = { projects: [], firms: [], people: [], items: [], unplaced: 0, loaded: false, newest: null };
  function heroImg(imgs) { const a = (imgs || []).slice().sort((x, y) => (y.is_hero ? 1 : 0) - (x.is_hero ? 1 : 0) || (x.sort_order || 0) - (y.sort_order || 0)); return a[0] ? a[0].image_url : ''; }
  const initials = n => String(n || 'D').split(/\s+/).map(x => x[0]).filter(Boolean).slice(0, 2).join('').toUpperCase();
  function addFirm(f) {
    const offices = (f.firm_offices || []).slice().sort((a, b) => (b.is_headquarters ? 1 : 0) - (a.is_headquarters ? 1 : 0));
    let placed = false;
    offices.slice(0, 6).forEach((o, i) => {
      const loc = locate(o.city, o.state, o.country); if (!loc) return; placed = true;
      D.items.push({ kind: 'firm', id: f.id + ':' + i, ref: f, name: f.name, sub: (o.is_headquarters || i === 0 ? 'Headquarters' : 'Office') + (f.is_verified ? ' \u00b7 Verified' : ''), lat: loc[0], lon: loc[1], loc: loc[2], img: f.hero_image_url || '', logo: f.logo_url || '', created: f.created_at, slug: f.slug, verified: !!f.is_verified });
    });
    if (!placed) D.unplaced++;
  }
  function addPerson(p) {
    const loc = locateText(p.current_location || p.home_office || ''); if (!loc) { D.unplaced++; return; }
    D.items.push({ kind: 'person', id: p.id, ref: p, name: p.display_name, sub: [p.title, p.primary_affiliation_name].filter(Boolean).join(' \u00b7 ') || 'DrawUp member', lat: loc[0], lon: loc[1], loc: loc[2], img: p.avatar_url || '', created: p.created_at });
  }
  function addProject(p) {
    const loc = locate(p.city, p.state, p.country); if (!loc) { D.unplaced++; return; }
    const firms = (p.project_firms || []).map(x => x.firms).filter(f => f && !f.is_demo);
    D.items.push({ kind: 'project', id: p.id, ref: p, name: p.name, sub: firms.map(f => f.name).slice(0, 2).join(', ') || (p.completion_year ? String(p.completion_year) : ''), lat: loc[0], lon: loc[1], loc: loc[2], img: heroImg(p.project_images), cat: catOf(p.project_type), created: p.created_at, slug: p.slug, firmIds: (p.project_firms || []).map(x => x.firms && x.firms.id).filter(Boolean), people: (p.project_people || []).map(x => String(x.name || '').toLowerCase()) });
  }
  const FIRM_COLS = 'id,slug,name,logo_url,hero_image_url,is_verified,created_at,firm_offices(city,state,country,is_headquarters)';
  const PROJ_COLS = 'id,slug,name,city,state,country,project_type,completion_year,created_at,project_images(image_url,is_hero,sort_order),project_firms(role,firms(id,slug,name,is_demo)),project_people(name,role)';
  const PEOPLE_COLS = 'id,display_name,username,title,avatar_url,primary_affiliation_name,home_office,current_location,created_at,is_public';
  async function loadAll() {
    const c = await db(); if (!c) throw new Error('DrawUp is not connected to its database right now.');
    await loadPlaces();
    const [f, p, m] = await Promise.all([
      c.from('firms').select(FIRM_COLS).eq('is_demo', false).order('created_at', { ascending: false }).limit(2000),
      c.from('aec_projects').select(PROJ_COLS).eq('is_demo', false).order('created_at', { ascending: false }).limit(1000),
      c.from('profiles').select(PEOPLE_COLS).eq('discoverable', true).not('display_name', 'is', null).order('created_at', { ascending: false }).limit(1500)
    ]);
    if (f.error && p.error) throw f.error;
    D.items = []; D.unplaced = 0;
    D.firms = f.data || []; D.projects = p.data || []; D.people = (m.data || []).filter(x => String(x.display_name || '').trim() && x.is_public !== false);
    D.firms.forEach(addFirm); D.projects.forEach(addProject); D.people.forEach(addPerson);
    D.newest = [...D.firms, ...D.people].reduce((a, x) => (x.created_at && (!a || x.created_at > a) ? x.created_at : a), null) || new Date().toISOString();
    D.loaded = true;
  }
  /* New firms and members since the last check. Light: two small queries, only while the page is open and visible. */
  async function checkNew() {
    const c = await db(); if (!c || !D.newest) return [];
    const since = D.newest;
    const [f, m] = await Promise.all([
      c.from('firms').select(FIRM_COLS).eq('is_demo', false).gt('created_at', since).order('created_at').limit(20),
      c.from('profiles').select(PEOPLE_COLS).eq('discoverable', true).not('display_name', 'is', null).gt('created_at', since).order('created_at').limit(20)
    ]);
    const before = D.items.length; const fresh = [];
    (f.data || []).forEach(x => { if (!D.firms.some(y => y.id === x.id)) { D.firms.push(x); addFirm(x); } });
    (m.data || []).filter(x => x.is_public !== false && String(x.display_name || '').trim()).forEach(x => { if (!D.people.some(y => y.id === x.id)) { D.people.push(x); addPerson(x); } });
    for (let i = before; i < D.items.length; i++) fresh.push(D.items[i]);
    [...(f.data || []), ...(m.data || [])].forEach(x => { if (x.created_at && x.created_at > D.newest) D.newest = x.created_at; });
    return fresh;
  }

  /* ------------------------------------------------------------------ globe */
  function Globe(canvas, opts) {
    const g = { lon: -84, lat: 22, k: 1, target: null, drag: null, vel: [0, 0], pins: [], arcs: [], hover: null, sel: null, pulses: [], dirty: true, onPick: opts.onPick, onMove: opts.onMove, idleAt: 0 };
    const ctx = canvas.getContext('2d');
    let C = {}; const bg = document.createElement('canvas'); let bgK = '', lastDraw = 0;
    function pal() { const cs = getComputedStyle(canvas); const v = n => cs.getPropertyValue(n).trim(); C = { sea0: v('--dux-sea0') || '#1d4b7d', sea1: v('--dux-sea1') || '#0f2a4a', sea2: v('--dux-sea2') || '#0a1b31', land: v('--dux-land') || 'rgba(96,160,230,.30)', coast: v('--dux-coast') || 'rgba(160,205,255,.75)', grat: v('--dux-grat') || 'rgba(109,184,255,.09)', halo: v('--dux-halo') || 'rgba(37,143,245,.45)', haloEnd: v('--dux-halo-end') || 'rgba(37,143,245,0)', star: v('--dux-star') || '200,220,255', shade: v('--dux-shade') || 'rgba(5,10,20,.55)', pinP: v('--dux-pin-p') || '#6db8ff', pinF: v('--dux-pin-f') || '#FF8D72', pinM: v('--dux-pin-m') || '#7ee0b0', ring: v('--dux-ring') || '#fff', arc: v('--dux-arc') || 'rgba(255,178,143,.85)', pinText: v('--dux-pin-text') || '#0c1626', pinEdge: v('--dux-pin-edge') || 'rgba(10,20,35,.8)' }; g.dirty = true; }
    pal(); document.addEventListener('drawup:theme', () => { pal(); start(); });
    let W = 0, H = 0, R = 0, cx = 0, cy = 0, dpr = 1, raf = 0, visible = true, lastMoveEmit = 0;
    const land = (window.DRAWUP_LAND || []).map(r => { const v = []; for (let i = 0; i < r.length; i += 2) v.push(unit(r[i + 1], r[i])); return v; });
    const stars = Array.from({ length: 140 }, (_, i) => [((i * 7919) % 1000) / 1000, ((i * 104729) % 997) / 997, ((i * 31) % 10) / 10]);
    function unit(lat, lon) { const a = lat * DEG, b = lon * DEG; return [Math.cos(a) * Math.cos(b), Math.cos(a) * Math.sin(b), Math.sin(a)]; }
    let M = null;
    function rot() { // rotation that brings (lat,lon) to the front
      const l = -g.lon * DEG, p = g.lat * DEG, cl = Math.cos(l), sl = Math.sin(l), cp = Math.cos(p), sp = Math.sin(p);
      M = [cl * cp, -sl * cp, sp, sl, cl, 0, -cl * sp, sl * sp, cp];
    }
    // x toward viewer, y right, z up
    function proj(v) { const x = M[0] * v[0] + M[1] * v[1] + M[2] * v[2], y = M[3] * v[0] + M[4] * v[1] + M[5] * v[2], z = M[6] * v[0] + M[7] * v[1] + M[8] * v[2]; return [cx + y * R * g.k, cy - z * R * g.k, x]; }
    function size() {
      const r = canvas.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
      W = r.width; H = r.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      R = Math.min(W, H) * (opts.rs || 0.42); cx = W * (opts.cx || 0.5); cy = H * (opts.cy || 0.55); g.dirty = true;
    }
    function draw(t) {
      rot(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      const RR = R * g.k;
      // Stars and the halo only change with size, zoom or theme, so they are drawn once into a cached canvas.
      const bgKey = W + 'x' + H + ':' + RR.toFixed(1) + ':' + C.halo + C.star;
      if (bgKey !== bgK) {
        bgK = bgKey; bg.width = canvas.width; bg.height = canvas.height; const b2 = bg.getContext('2d'); b2.setTransform(dpr, 0, 0, dpr, 0, 0);
        stars.forEach(([x, y, b]) => { b2.fillStyle = `rgba(${C.star},${0.15 + b * 0.35})`; b2.fillRect(x * W, y * H, 1.2, 1.2); });
        const halo = b2.createRadialGradient(cx, cy, RR * 0.92, cx, cy, RR * 1.22); halo.addColorStop(0, C.halo); halo.addColorStop(1, C.haloEnd);
        b2.fillStyle = halo; b2.beginPath(); b2.arc(cx, cy, RR * 1.22, 0, 7); b2.fill();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sea = ctx.createRadialGradient(cx - RR * 0.35, cy - RR * 0.4, RR * 0.1, cx, cy, RR); sea.addColorStop(0, C.sea0); sea.addColorStop(0.7, C.sea1); sea.addColorStop(1, C.sea2);
      ctx.fillStyle = sea; ctx.beginPath(); ctx.arc(cx, cy, RR, 0, 7); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, RR, 0, 7); ctx.clip();
      // graticule
      ctx.strokeStyle = C.grat; ctx.lineWidth = 1;
      for (let la = -60; la <= 60; la += 30) line(Array.from({ length: 91 }, (_, i) => unit(la, -180 + i * 4)));
      for (let lo = -180; lo < 180; lo += 30) line(Array.from({ length: 45 }, (_, i) => unit(-88 + i * 4, lo)));
      // land
      ctx.lineJoin = 'round';
      land.forEach(ring => {
        ctx.beginPath(); let pen = false, any = false, all = true;
        for (const v of ring) { const [x, y, z] = proj(v); if (z < 0) { pen = false; all = false; continue; } any = true; if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; } }
        if (!any) return;
        if (all) { ctx.closePath(); ctx.fillStyle = C.land; ctx.fill(); }
        ctx.strokeStyle = C.coast; ctx.lineWidth = 0.8; ctx.stroke();
      });
      ctx.restore();
      // rim light
      const rim = ctx.createRadialGradient(cx + RR * 0.3, cy + RR * 0.3, RR * 0.6, cx, cy, RR * 1.02); rim.addColorStop(0, 'rgba(0,0,0,0)'); rim.addColorStop(1, C.shade);
      ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(cx, cy, RR, 0, 7); ctx.fill();
      // arcs
      g.arcs.forEach(a => {
        const pts = []; for (let i = 0; i <= 32; i++) { const s = i / 32, v = slerp(a.a, a.b, s), h = 1 + Math.sin(Math.PI * s) * a.h; pts.push(proj([v[0] * h, v[1] * h, v[2] * h])); }
        ctx.strokeStyle = C.arc; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath(); let pen = false;
        pts.forEach(([x, y, z]) => { if (z < -0.15) { pen = false; return; } if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; } });
        ctx.stroke(); ctx.setLineDash([]);
      });
      // pins (clustered on screen)
      const shown = []; const cell = 26;
      const grid = new Map();
      g.pins.forEach(p => {
        const [x, y, z] = proj(p.v); if (z < 0.02) return;
        const key = Math.round(x / cell) + ',' + Math.round(y / cell);
        const c = grid.get(key); if (c) { c.n++; c.items.push(p.item); if (p.item === g.sel) c.sel = true; return; }
        const o = { x, y, z, n: 1, items: [p.item], sel: p.item === g.sel }; grid.set(key, o); shown.push(o);
      });
      g._shown = shown;
      shown.forEach(o => {
        const it = o.items[0], col = it.kind === 'project' ? C.pinP : it.kind === 'person' ? C.pinM : C.pinF;
        const r = o.n > 1 ? Math.min(16, 7 + Math.log2(o.n) * 2.4) : 5;
        ctx.globalAlpha = Math.min(1, 0.35 + o.z);
        if (o.sel || o.items.includes(g.hover)) { ctx.strokeStyle = C.ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, r + 5, 0, 7); ctx.stroke(); }
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, 7); ctx.fill();
        ctx.strokeStyle = C.pinEdge; ctx.lineWidth = 1.5; ctx.stroke();
        if (o.n > 1) { ctx.fillStyle = C.pinText; ctx.font = '700 10px Inter,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.n > 99 ? '99+' : String(o.n), o.x, o.y + 0.5); }
        ctx.globalAlpha = 1;
      });
      // pulses for new arrivals
      g.pulses = g.pulses.filter(pu => t - pu.t0 < 6000);
      g.pulses.forEach(pu => {
        const [x, y, z] = proj(pu.v); if (z < 0) return; const ph = ((t - pu.t0) % 1500) / 1500;
        ctx.globalAlpha = 1 - ph; ctx.strokeStyle = C.pinF; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 6 + ph * 26, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
      });
      function line(vs) { ctx.beginPath(); let pen = false; vs.forEach(v => { const [x, y, z] = proj(v); if (z < 0) { pen = false; return; } if (pen) ctx.lineTo(x, y); else { ctx.moveTo(x, y); pen = true; } }); ctx.stroke(); }
    }
    function slerp(a, b, s) { const d = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(d); if (w < 1e-6) return a; const sa = Math.sin((1 - s) * w) / Math.sin(w), sb = Math.sin(s * w) / Math.sin(w); return [a[0] * sa + b[0] * sb, a[1] * sa + b[1] * sb, a[2] * sa + b[2] * sb]; }
    const ease = s => s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2;
    function tick(t) {
      raf = 0; if (!visible || document.hidden) return;
      let moving = false;
      if (g.target) {
        const T = g.target, s = Math.min(1, (t - T.t0) / T.ms), e = ease(s);
        let dl = T.lon - T.lon0; dl = ((dl + 540) % 360) - 180;
        g.lon = T.lon0 + dl * e; g.lat = T.lat0 + (T.lat - T.lat0) * e; g.k = T.k0 + (T.k - T.k0) * e; moving = true;
        if (s >= 1) { g.target = null; emitMove(true); }
      } else if (!g.drag) {
        if (Math.abs(g.vel[0]) > 0.01 || Math.abs(g.vel[1]) > 0.01) { g.lon -= g.vel[0]; g.lat = clampLat(g.lat + g.vel[1]); g.vel[0] *= 0.92; g.vel[1] *= 0.92; moving = true; if (Math.abs(g.vel[0]) <= 0.01 && Math.abs(g.vel[1]) <= 0.01) emitMove(true); }
        else if (!reduce.matches && !g.sel && t - g.idleAt > 4000 && g.k < 1.6) { g.lon += 0.025; moving = true; }
      }
      // The slow idle spin draws at about 30 fps; dragging, flying and changes draw every frame.
      const idle = moving && !g.drag && !g.target && Math.abs(g.vel[0]) <= 0.01;
      if ((moving || g.dirty || g.pulses.length || g.arcs.length) && (!idle || g.dirty || t - lastDraw > 32)) { draw(t); g.dirty = false; lastDraw = t; }
      if (moving && t - lastMoveEmit > 400) { lastMoveEmit = t; emitMove(false); }
      raf = requestAnimationFrame(tick);
    }
    const clampLat = v => Math.max(-75, Math.min(75, v));
    function emitMove(settled) { g.onMove && g.onMove({ lat: g.lat, lon: ((g.lon + 540) % 360) - 180, k: g.k, settled }); }
    function start() { if (!raf && visible) raf = requestAnimationFrame(tick); }
    function pickAt(x, y) { let best = null, bd = 1e9; (g._shown || []).forEach(o => { const d = Math.hypot(o.x - x, o.y - y); const r = (o.n > 1 ? 16 : 10); if (d < r && d < bd) { bd = d; best = o; } }); return best; }
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); g.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }; g.target = null; g.vel = [0, 0]; g.idleAt = performance.now(); start(); });
    canvas.addEventListener('pointermove', e => {
      const r = canvas.getBoundingClientRect();
      if (!g.drag) { const o = pickAt(e.clientX - r.left, e.clientY - r.top); const h = o ? o.items[0] : null; if (h !== g.hover) { g.hover = h; g.dirty = true; canvas.style.cursor = h ? 'pointer' : 'grab'; start(); } return; }
      const dx = e.clientX - g.drag.x, dy = e.clientY - g.drag.y, s = 0.25 / g.k;
      g.lon -= dx * s; g.lat = clampLat(g.lat + dy * s); g.vel = [dx * s, dy * s]; g.drag.x = e.clientX; g.drag.y = e.clientY; g.dirty = true;
    });
    canvas.addEventListener('pointerup', e => {
      const d = g.drag; g.drag = null; g.idleAt = performance.now(); if (!d) return;
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) { const r = canvas.getBoundingClientRect(); const o = pickAt(e.clientX - r.left, e.clientY - r.top); g.onPick && g.onPick(o ? o.items : null); g.vel = [0, 0]; }
      else emitMove(Math.abs(g.vel[0]) < 0.05);
      start();
    });
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    function zoom(f) { g.target = null; g.k = Math.max(0.8, Math.min(8, g.k * f)); g.dirty = true; g.idleAt = performance.now(); emitMove(true); start(); }
    function flyTo(lat, lon, k) { g.target = { lat0: g.lat, lon0: g.lon, k0: g.k, lat: clampLat(lat), lon, k: k || Math.max(g.k, 3), t0: performance.now(), ms: reduce.matches ? 1 : 1100 }; g.idleAt = performance.now(); start(); }
    function setPins(items) { g.pins = items.map(it => ({ item: it, v: unit(it.lat, it.lon) })); g.dirty = true; start(); }
    function setArcs(from, tos) { g.arcs = from ? tos.filter(t => Math.hypot(t.lat - from.lat, t.lon - from.lon) > 0.5).slice(0, 40).map(t => { const a = unit(from.lat, from.lon), b = unit(t.lat, t.lon); const d = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))); return { a, b, h: Math.min(0.35, d * 0.25) }; }) : []; g.dirty = true; start(); }
    function pulse(it) { g.pulses.push({ v: unit(it.lat, it.lon), t0: performance.now() }); start(); }
    function select(it) { g.sel = it; g.dirty = true; start(); }
    function screenOf(it) { rot(); const [x, y, z] = proj(unit(it.lat, it.lon)); return z > 0 ? [x, y] : null; }
    new ResizeObserver(size).observe(canvas);
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
    size(); start();
    return { g, flyTo, zoom, setPins, setArcs, pulse, select, screenOf, redraw: () => { g.dirty = true; start(); }, view: () => ({ lat: g.lat, lon: ((g.lon + 540) % 360) - 180, k: g.k }) };
  }

  /* ------------------------------------------------------------------ page */
  const st = { mode: 'projects', cat: 'all', who: 'all', focus: null, area: null, layout: 'grid', q: '', saved: new Set(JSON.parse(localStorage.getItem(SAVE_KEY) || '[]')), pollT: 0 };
  let G = null, root = null;
  const ICON = {
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14"/></svg>',
    me: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7.5-4.6-9.5-9.2C1 8.4 3.2 5 6.6 5c2 0 3.4 1.1 4.4 2.5C12 6.1 13.4 5 15.4 5 18.8 5 21 8.4 21.5 11.8 19.5 16.4 12 21 12 21z"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 00-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 00-7-7zm0 9.5A2.5 2.5 0 1112 6.5a2.5 2.5 0 010 5z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>'
  };
  function pageHTML() {
    return `<div class="dux" id="dux">
      <div class="dux-left">
        <div class="dux-head">
          <h1 class="dux-h1">Explore <br>the <em>league.</em></h1>
          <p class="dux-lead">Spin the globe, dive into a city, and see the firms, people and projects there.</p>
          <div class="dux-mode" role="tablist" aria-label="What to show on the globe">
            <button type="button" role="tab" data-mode="projects" aria-selected="true">View projects</button>
            <button type="button" role="tab" data-mode="people" aria-selected="false">View firms &amp; people</button>
          </div>
          <div class="dux-chips" id="dux-chips"></div>
        </div>
        <div class="dux-globe-wrap">
          <canvas class="dux-globe" id="dux-globe" aria-label="Globe. Drag to turn, scroll to zoom, tap a pin to open it."></canvas>
          <div class="dux-rail" aria-label="Globe controls">
            <button type="button" data-g="reset" title="Whole world">${ICON.globe}</button>
            <button type="button" data-g="in" title="Zoom in">${ICON.plus}</button>
            <button type="button" data-g="out" title="Zoom out">${ICON.minus}</button>
            <button type="button" data-g="me" title="Go to my city">${ICON.me}</button>
          </div>
          <div class="dux-pop" id="dux-pop" hidden></div>
          <div class="dux-legend"><span><i class="is-p"></i>Projects</span><span><i class="is-f"></i>Firms</span><span><i class="is-m"></i>People</span></div>
          <div class="dux-toasts" id="dux-toasts" aria-live="polite"></div>
        </div>
      </div>
      <div class="dux-board">
        <div class="dux-bhead">
          <div><button type="button" class="dux-backbtn" id="dux-back" hidden>${ICON.back}</button><h2 id="dux-title">Loading the league\u2026</h2><small id="dux-meta"></small></div>
          <div class="dux-tools">
            <label class="dux-search"><input type="search" id="dux-q" placeholder="Search firms, projects, people, cities" autocomplete="off"></label>
            <div class="dux-seg"><button type="button" data-layout="grid" class="is-on" title="Board">${ICON.grid}</button><button type="button" data-layout="list" title="List">${ICON.list}</button></div>
            <button type="button" class="du-theme-btn" data-du-theme-toggle title="Switch light / dark"><span class="du-theme-dot"></span><span class="du-theme-lbl"></span></button>
            <button type="button" class="dux-saved" id="dux-saved">Saved <b id="dux-saved-n">0</b> ${ICON.heart}</button>
          </div>
        </div>
        <div class="dux-cards" id="dux-cards"></div>
      </div>
    </div>`;
  }
  function chips() {
    const c = $('#dux-chips', root);
    if (st.mode === 'projects') c.innerHTML = CATS.map(([k, l]) => `<button type="button" data-cat="${k}" class="${st.cat === k ? 'is-on' : ''}">${l}</button>`).join('');
    else c.innerHTML = [['all', 'All'], ['firm', 'Firms'], ['person', 'People'], ['verified', 'Verified firms'], ['new', 'New this week']].map(([k, l]) => `<button type="button" data-who="${k}" class="${st.who === k ? 'is-on' : ''}">${l}</button>`).join('');
  }
  const weekAgo = () => new Date(Date.now() - 7 * 864e5).toISOString();
  function pool() {
    const q = st.q.toLowerCase();
    const match = it => !q || [it.name, it.sub, it.loc].join(' ').toLowerCase().includes(q);
    if (st.mode === 'projects') return D.items.filter(it => it.kind === 'project' && (st.cat === 'all' || it.cat === st.cat) && match(it));
    const wk = weekAgo();
    return D.items.filter(it => (it.kind === 'firm' || it.kind === 'person') && match(it) && (
      st.who === 'all' || (st.who === 'firm' && it.kind === 'firm') || (st.who === 'person' && it.kind === 'person') || (st.who === 'verified' && it.kind === 'firm' && it.verified) || (st.who === 'new' && it.created && it.created > wk)));
  }
  function near(items, lat, lon, k) {
    const rad = Math.max(1.2, 22 / k); // degrees of arc around the globe's center
    const a = [Math.cos(lat * DEG) * Math.cos(lon * DEG), Math.cos(lat * DEG) * Math.sin(lon * DEG), Math.sin(lat * DEG)];
    return items.map(it => { const b = [Math.cos(it.lat * DEG) * Math.cos(it.lon * DEG), Math.cos(it.lat * DEG) * Math.sin(it.lon * DEG), Math.sin(it.lat * DEG)]; const d = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / DEG; return [d, it]; })
      .filter(x => x[0] <= rad).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  }
  function areaName(items, k) {
    if (!items.length) return k < 1.3 ? 'The whole league' : 'Nothing here yet';
    const counts = new Map(); items.slice(0, 30).forEach(it => { const key = k >= 2.5 ? it.loc : (it.loc.split(', ').slice(-1)[0] || it.loc); counts.set(key, (counts.get(key) || 0) + 1); });
    if (k < 1.3) return 'The whole league';
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }
  /* What the board shows: a focused firm or person's projects, else what's near the globe's center. */
  function render() {
    const all = pool(); G.setPins(all);
    const cards = $('#dux-cards', root), title = $('#dux-title', root), meta = $('#dux-meta', root), back = $('#dux-back', root);
    let list = [], head = '', sub = '';
    if (st.focus) {
      const f = st.focus; back.hidden = false;
      list = projectsOf(f);
      head = f.name; sub = `${f.kind === 'firm' ? 'Firm' : 'Member'} \u00b7 ${esc(f.loc)} \u00b7 ${list.length} project${list.length === 1 ? '' : 's'}${list.length ? ', wherever they are' : ''}`;
      G.setArcs(f, list);
      if (f.kind === 'firm') { const ppl = peopleOfFirm(f); if (ppl.length) sub += ` \u00b7 ${ppl.length} on DrawUp`; }
    } else {
      back.hidden = true; G.setArcs(null, []);
      const v = st.area || G.view(); const n = v.k < 1.3 ? all : near(all, v.lat, v.lon, v.k);
      list = n; head = areaName(n, v.k);
      const firms = n.filter(x => x.kind === 'firm').length, ppl = n.filter(x => x.kind === 'person').length, pr = n.filter(x => x.kind === 'project').length;
      sub = st.mode === 'projects' ? `${pr} project${pr === 1 ? '' : 's'} \u00b7 tap a project to open it` : `${firms} firm${firms === 1 ? '' : 's'} \u00b7 ${ppl} ${ppl === 1 ? 'person' : 'people'} \u00b7 tap one to see their projects`;
    }
    title.textContent = head; meta.innerHTML = sub;
    cards.classList.toggle('is-list', st.layout === 'list');
    if (!D.loaded) { cards.innerHTML = '<div class="dux-empty"><b>Loading\u2026</b></div>'; return; }
    if (!list.length) {
      cards.innerHTML = st.focus
        ? `<div class="dux-empty"><b>No projects linked yet.</b><span>${st.focus.kind === 'firm' ? 'This firm has no projects in DrawUp yet.' : 'No DrawUp projects credit this member yet.'}</span>${st.focus.kind === 'firm' ? `<button type="button" class="dux-btn" data-open-firm="${esc(st.focus.slug)}">Open firm profile</button>` : `<button type="button" class="dux-btn" data-open-person="${esc(st.focus.ref.id)}">Open profile</button>`}</div>`
        : `<div class="dux-empty"><b>Nothing on this part of the globe yet.</b><span>Turn the globe or zoom out. ${D.items.length ? '' : 'Firms, people and projects appear here as they join DrawUp.'}</span></div>`;
      return;
    }
    cards.innerHTML = list.slice(0, 120).map(card).join('') + (list.length > 120 ? `<div class="dux-more">${list.length - 120} more. Zoom in or search to narrow it down.</div>` : '');
  }
  function projectsOf(f) {
    const pr = D.items.filter(x => x.kind === 'project');
    if (f.kind === 'firm') return pr.filter(p => p.firmIds.includes(f.ref.id));
    const name = String(f.name || '').toLowerCase(), aff = String(f.ref.primary_affiliation_name || '').toLowerCase();
    const firmIds = aff ? D.firms.filter(x => String(x.name).toLowerCase() === aff).map(x => x.id) : [];
    return pr.filter(p => p.people.includes(name) || p.firmIds.some(id => firmIds.includes(id)));
  }
  function peopleOfFirm(f) { const n = String(f.name).toLowerCase(); return D.items.filter(x => x.kind === 'person' && String(x.ref.primary_affiliation_name || '').toLowerCase() === n); }
  const hashH = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  function card(it) {
    const saved = st.saved.has(it.kind + ':' + (it.slug || it.ref.id));
    const h = 150 + (hashH(it.id) % 4) * 36;
    const tag = it.kind === 'project' ? CAT_LABEL[it.cat] : it.kind === 'firm' ? (it.verified ? 'Verified firm' : 'Firm') : 'Member';
    const media = it.img
      ? `<img src="${esc(it.img)}" alt="" loading="lazy" decoding="async" style="height:${h}px" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'dux-ph',textContent:'${esc(initials(it.name))}'}))">`
      : `<span class="dux-ph dux-ph--${it.kind}" style="height:${it.kind === 'person' ? 150 : h}px">${it.logo ? `<img src="${esc(it.logo)}" alt="" loading="lazy">` : esc(initials(it.name))}</span>`;
    return `<article class="dux-card dux-card--${it.kind}${st.focus === it ? ' is-sel' : ''}" data-id="${esc(it.id)}" tabindex="0">
      <div class="dux-media">${media}<span class="dux-tag">${esc(tag)}</span></div>
      <div class="dux-cbody"><b>${esc(it.name)}</b><small>${esc(it.sub)}</small><small class="dux-loc">${ICON.pin}${esc(it.loc)}</small></div>
      <button type="button" class="dux-heart${saved ? ' is-on' : ''}" data-save="${esc(it.kind + ':' + (it.slug || it.ref.id))}" aria-pressed="${saved}" aria-label="Save">${ICON.heart}</button>
    </article>`;
  }
  function popup(items) {
    const pop = $('#dux-pop', root);
    if (!items || !items.length) { pop.hidden = true; G.select(null); return; }
    const it = items[0]; G.select(it);
    const more = items.length > 1 ? `<div class="dux-pop-more">${items.slice(1, 6).map(x => `<button type="button" data-id="${esc(x.id)}">${esc(x.name)}</button>`).join('')}${items.length > 6 ? `<span>+${items.length - 6} more on the board</span>` : ''}</div>` : '';
    const thumbs = it.kind === 'firm' ? projectsOf(it).filter(p => p.img).slice(0, 3) : [];
    pop.innerHTML = `<div class="dux-pop-top">${it.img || it.logo ? `<img src="${esc(it.img || it.logo)}" alt="">` : `<span class="dux-ph dux-ph--${it.kind}">${esc(initials(it.name))}</span>`}
        <div><b>${esc(it.name)}</b><small>${ICON.pin}${esc(it.loc)}</small><small>${esc(it.sub)}</small></div><button type="button" class="dux-x" aria-label="Close">\u00d7</button></div>
      ${thumbs.length ? `<div class="dux-pop-th">${thumbs.map(p => `<img src="${esc(p.img)}" alt="">`).join('')}</div>` : ''}
      ${more}
      <button type="button" class="dux-btn" data-open="${esc(it.id)}">${it.kind === 'project' ? 'Open project' : it.kind === 'firm' ? 'View firm' : 'View profile'} \u2192</button>`;
    pop.hidden = false; place();
    function place() { const s = G.screenOf(it); if (!s) { pop.style.left = '50%'; pop.style.top = '18%'; return; } const wrap = pop.parentElement.getBoundingClientRect(); const x = Math.min(wrap.width - 290, Math.max(10, s[0] + 18)), y = Math.min(wrap.height - pop.offsetHeight - 10, Math.max(10, s[1] - 90)); pop.style.left = x + 'px'; pop.style.top = y + 'px'; }
    clearTimeout(popup._t); popup._t = setTimeout(place, 1150);
  }
  function focus(it) {
    if (!it) return;
    if (it.kind === 'project') { G.flyTo(it.lat, it.lon, Math.max(G.view().k, 3.2)); popup([it]); st.area = { lat: it.lat, lon: it.lon, k: 3.2 }; render(); return; }
    st.focus = it; G.flyTo(it.lat, it.lon, Math.max(G.view().k, 2.2)); popup([it]); render();
  }
  function openItem(it) {
    if (!it) return;
    const inPortal = () => window.DrawUpPortal?.isSignedIn?.() && document.getElementById('du-portal')?.classList.contains('open');
    if (it.kind === 'project') (inPortal() && window.DrawUpPortal.openProject ? window.DrawUpPortal.openProject : window.DrawUpLive?.openProject)?.(it.slug);
    else if (it.kind === 'firm') (inPortal() && window.DrawUpPortal.openFirm ? window.DrawUpPortal.openFirm : window.DrawUpLive?.openFirm)?.(it.slug);
    else window.DrawUpPeople?.open?.(it.ref.id);
  }
  function toast(it) {
    const box = $('#dux-toasts', root); if (!box) return;
    const el = document.createElement('button'); el.type = 'button'; el.className = 'dux-toast';
    el.innerHTML = `${it.img ? `<img src="${esc(it.img)}" alt="">` : `<span class="dux-ph dux-ph--${it.kind}">${esc(initials(it.name))}</span>`}<span><small>Just joined DrawUp</small><b>${esc(it.name)}</b><small>${esc(it.loc)}</small></span>`;
    el.onclick = () => { setMode(it.kind === 'project' ? 'projects' : 'people'); focus(it); el.remove(); };
    box.prepend(el); while (box.children.length > 3) box.lastChild.remove();
    setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 400); }, 9000);
  }
  function setMode(m) {
    if (st.mode === m) return; st.mode = m; st.focus = null; st.area = null;
    $$('[data-mode]', root).forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
    chips(); popup(null); render();
  }
  function saveSaved() { localStorage.setItem(SAVE_KEY, JSON.stringify([...st.saved])); $('#dux-saved-n', root).textContent = st.saved.size; }
  function bind() {
    root.addEventListener('click', e => {
      const b = e.target.closest('button,[data-id]'); if (!b) return;
      if (b.dataset.mode) return setMode(b.dataset.mode);
      if (b.dataset.cat) { st.cat = b.dataset.cat; chips(); render(); return; }
      if (b.dataset.who) { st.who = b.dataset.who; chips(); st.focus = null; render(); return; }
      if (b.dataset.layout) { st.layout = b.dataset.layout; $$('[data-layout]', root).forEach(x => x.classList.toggle('is-on', x === b)); render(); return; }
      if (b.dataset.save) { e.stopPropagation(); const k = b.dataset.save; st.saved.has(k) ? st.saved.delete(k) : st.saved.add(k); b.classList.toggle('is-on'); b.setAttribute('aria-pressed', String(st.saved.has(k))); saveSaved(); return; }
      if (b.dataset.g) { const v = G.view(); if (b.dataset.g === 'in') G.zoom(1.5); else if (b.dataset.g === 'out') G.zoom(1 / 1.5); else if (b.dataset.g === 'reset') { st.focus = null; st.area = null; popup(null); G.flyTo(v.lat, v.lon, 1); setTimeout(render, 1150); } else if (b.dataset.g === 'me') goHome(); return; }
      if (b.dataset.open) return openItem(D.items.find(x => x.id === b.dataset.open));
      if (b.dataset.openFirm) return window.DrawUpLive?.openFirm?.(b.dataset.openFirm);
      if (b.dataset.openPerson) return window.DrawUpPeople?.open?.(b.dataset.openPerson);
      if (b.classList.contains('dux-x')) return popup(null);
      if (b.id === 'dux-back') { st.focus = null; popup(null); render(); return; }
      if (b.id === 'dux-saved') { const keys = st.saved; const list = D.items.filter(it => keys.has(it.kind + ':' + (it.slug || it.ref.id))); $('#dux-title', root).textContent = 'Saved'; $('#dux-meta', root).textContent = `${list.length} saved on this device`; $('#dux-back', root).hidden = false; $('#dux-cards', root).innerHTML = list.length ? list.map(card).join('') : '<div class="dux-empty"><b>Nothing saved yet.</b><span>Tap the heart on any card.</span></div>'; return; }
      const id = b.dataset.id; if (id) { const it = D.items.find(x => x.id === id); if (!it) return; if (e.target.closest('.dux-pop-more')) { focus(it); return; } if (it.kind === 'project') { if (st.focus || b.classList.contains('is-sel')) openItem(it); else focus(it); } else focus(it); }
    });
    root.addEventListener('dblclick', e => { const c = e.target.closest('.dux-card'); if (c) openItem(D.items.find(x => x.id === c.dataset.id)); });
    root.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList.contains('dux-card')) openItem(D.items.find(x => x.id === e.target.dataset.id)); });
    let qt = 0; $('#dux-q', root).addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { st.q = e.target.value.trim(); st.focus = null; render(); const first = pool()[0]; if (st.q && first) G.flyTo(first.lat, first.lon, Math.max(G.view().k, 2)); }, 220); });
  }
  async function goHome() {
    try {
      const c = await db(); const u = c && (await c.auth.getSession()).data.session?.user; let loc = null;
      if (u) { const { data } = await c.from('profiles').select('current_location,home_office').eq('id', u.id).maybeSingle(); if (data) loc = locateText(data.current_location || data.home_office || ''); }
      if (!loc) { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; const city = tz.split('/').pop().replace(/_/g, ' '); loc = locate(city, '', ''); }
      if (loc) { st.focus = null; st.area = null; popup(null); G.flyTo(loc[0], loc[1], 3); }
    } catch (_e) { /* stays where it is */ }
  }
  function startPolling() {
    clearInterval(st.pollT);
    st.pollT = setInterval(async () => {
      if (document.hidden || !root || root.closest('[hidden]')) return;
      try { const fresh = await checkNew(); if (fresh.length) { render(); fresh.slice(0, 3).forEach(it => { G.pulse(it); toast(it); }); } } catch (_e) { /* next round */ }
    }, 60000);
  }
  async function build(pg) {
    pg.classList.add('dux-page'); pg.innerHTML = pageHTML(); root = $('#dux', pg);
    if (!window.DRAWUP_LAND) await new Promise(ok => { const sc = document.createElement('script'); sc.src = '/vendor/drawup-land-110m.js'; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
    G = Globe($('#dux-globe', root), {
      cx: 0.54, cy: innerWidth < 980 ? 0.52 : 0.64, rs: innerWidth < 980 ? 0.42 : 0.4,
      onPick: items => { if (!items) { popup(null); return; } if (items.length === 1) focus(items[0]); else { popup(items); const it = items[0]; G.flyTo(it.lat, it.lon, Math.max(G.view().k * 1.6, 2.5)); st.area = { lat: it.lat, lon: it.lon, k: Math.max(G.view().k * 1.6, 2.5) }; st.focus = null; render(); } },
      onMove: v => { if (v.settled && !st.focus) { st.area = null; render(); } }
    });
    chips(); bind(); saveSaved(); render();
    try {
      await loadAll();
      render();
      const wk = weekAgo(); D.items.filter(it => it.created && it.created > wk && it.kind !== 'project').slice(0, 8).forEach(it => G.pulse(it));
      startPolling();
    } catch (x) {
      $('#dux-title', root).textContent = 'The league could not load';
      $('#dux-cards', root).innerHTML = `<div class="dux-empty"><b>Something went wrong.</b><span>${esc(x.message || x)}</span></div>`;
    }
  }

  /* ------------------------------------------------------------------ wiring */
  function addNav() {
    try {
      const nav = S && S._nav && S._nav.PUBLIC_NAV; const disc = nav && nav.find(c => c.id === 'discover');
      const col = disc && disc.cols && disc.cols.find(c => /explore/i.test(c.h));
      if (col && !col.items.some(i => i[1] && i[1].page === 'explore')) col.items.unshift(['Explore the League', { page: 'explore' }, 'Spin the globe: firms, people and projects']);
    } catch (_e) { /* menu stays as it was */ }
  }
  function open(o) {
    o = o || {};
    if (o.mode) st.mode = o.mode === 'people' ? 'people' : 'projects';
    if (o.q != null) st.q = String(o.q);
    if (S) S.showStudioPage('explore'); else location.hash = '#explore';
    if (root) { $$('[data-mode]', root).forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === st.mode))); chips(); const qi = $('#dux-q', root); if (qi) qi.value = st.q; render(); }
  }
  window.DrawUpExplore = { version: '34.0', open, _test: { locate: (...a) => loadPlaces().then(() => locate(...a)), locateText: t => loadPlaces().then(() => locateText(t)), catOf } };
  if (S) { S.registerPage('explore', pg => { build(pg); }); addNav(); S.routeStudioHash?.(); }
  document.addEventListener('click', e => { const a = e.target.closest('[data-dux-open]'); if (a) { e.preventDefault(); open({ mode: a.dataset.duxOpen }); } });
})();
