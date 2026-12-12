/* DrawUp Motion v34: the interactive rendering hero and the "Watch it build" scroll scene on the public home page.
 *
 * Additive layer, loaded by two tag lines at the end of drawup-preview.html (rollback: remove them).
 * Runs after drawup-studio-site-v26.js has built the home page. It hides the v26.1 artwork hero (kept in the DOM,
 * so its buttons and the Studio code that looks for it still work) and puts in front of it:
 *   1. a curved ring of DrawUp renders that slowly turns, can be dragged, and stops when off screen;
 *   2. a moving waveform behind the ring;
 *   3. the headline, a drop box (opens Draw Studio's "Create from image", or sign-up when signed out)
 *      and the five tool cards, cloned from the v26 hero so they keep its links;
 *   4. "Watch it build": a pinned section where scrolling turns a plan into frame, clay, hologram and render.
 *
 * Performance: plain CSS 3D transforms on 12 small images (about 200 KB of webp in /drawup-motion-v34/),
 * no WebGL, no video, nothing on the Worker. One requestAnimationFrame loop that only runs while the hero is
 * on screen and the tab is visible. prefers-reduced-motion: no auto-spin, no waveform motion, scenes still step.
 */
(function () {
  'use strict';
  if (window.DrawUpMotion) return;
  const ART = '/drawup-motion-v34/', FX = '/drawup-studio-v26/fx/';
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const CARDS = [
    ['plan', 'Plan', 'Draw'], ['frame', 'Frame', 'Line'], ['clay', 'Clay', 'Massing'], ['holo', 'Holo', '3D'],
    ['render', 'Render', 'Realistic'], ['photo', 'Photo', 'Swap'], ['night', 'Night', 'Presentation'], ['checkup', 'Fixed', 'CheckUp'],
    ['sketch', 'Sketch', 'Draw Studio'], ['swap', 'Swap', 'Materials'], ['built', 'Built', 'Firm'], ['season', 'Court', 'Season 1']
  ];
  const STAGES = [
    { img: '/drawup-studio-v26/plan-sheet.svg', k: '01', t: 'Sketch it', p: 'Walls, doors and windows with real dimensions.', cls: 'is-plan' },
    { img: FX + 'tower-frame-m.webp', k: '02', t: 'Frame it', p: 'The plan becomes a 3D frame on every floor.' },
    { img: FX + 'tower-clay-m.webp', k: '03', t: 'Mass it', p: 'Clay massing to read the form and the light.' },
    { img: FX + 'tower-holo-m.webp', k: '04', t: 'Study it', p: 'Spin it, cut it and walk the floors.' },
    { img: FX + 'tower-photo-m.webp', k: '05', t: 'See it', p: 'A presentation render, ready to share.' }
  ];
  const state = { angle: 0, vel: 0, drag: null, visible: true, running: false, raf: 0, last: 0 };

  function fonts() {
    if ($('link[data-dum-font]')) return;
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.dataset.dumFont = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&display=swap';
    document.head.appendChild(l);
  }

  function heroHTML(n) {
    // One SVG with four bar groups, so only four things animate instead of 96.
    const groups = ['', '', '', ''];
    for (let i = 0; i < 96; i++) {
      const h = 10 + Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.11)) * 80 + ((i * 7919) % 13);
      groups[i % 4] += `<rect x="${i * 8}" y="${(60 - h / 2).toFixed(1)}" width="3" height="${h.toFixed(1)}" rx="1.5"/>`;
    }
    const bars = `<svg viewBox="0 0 768 120" width="768" height="120" preserveAspectRatio="none"><defs><linearGradient id="dum-wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".7"/><stop offset="1" stop-color="currentColor"/></linearGradient></defs>${groups.map((g, k) => `<g fill="url(#dum-wg)" style="--d:${(k * 0.4).toFixed(1)}s">${g}</g>`).join('')}</svg>`;
    const step = 360 / n;
    const cards = Array.from({ length: n }, (_, i) => {
      const c = CARDS[i % CARDS.length];
      return `<figure class="dum-card" style="--a:${(i * step).toFixed(2)}deg"><img src="${ART}${c[0]}.webp" alt="" width="308" height="440" decoding="async" ${i < 6 ? '' : 'loading="lazy"'}><i>${c[2]}</i><b>${c[1]}</b></figure>`;
    }).join('');
    return `<div class="dum-hero" aria-label="DrawUp">
      <div class="dum-grid" aria-hidden="true"></div>
      <button type="button" class="du-theme-btn dum-theme" data-du-theme-toggle><span class="du-theme-dot"></span><span class="du-theme-lbl">Light</span></button>
      <div class="dum-wave" aria-hidden="true">${bars}</div>
      <div class="dum-ring" aria-hidden="true"><div class="dum-tilt"><div class="dum-rot">${cards}</div></div></div>
      <div class="dum-copy">
        <span class="dum-pill"><span class="dum-dot"></span>One picture becomes a plan, elevations, sections and 3D</span>
        <h1 class="dum-h1">Draw it up. <em>Watch it build.</em></h1>
        <p class="dum-sub">Snap a building, sketch a plan or drop a PDF. DrawUp draws it with real dimensions and builds it in 3D.</p>
        <label class="dum-drop" data-dum-drop>
          <input type="file" accept="image/*,.pdf,.dxf,.svg" hidden>
          <span class="dum-drop__in"><span class="dum-drop__ico">\ud83d\udcf7</span><span>Drop a photo, a sketch or a PDF here</span></span>
          <span class="dum-drop__go">Build my model <span aria-hidden="true">\u2192</span></span>
          <span class="dum-drop__fine"><span>or click to choose a file</span><span>Free to start</span></span>
        </label>
        <div class="dum-tools"></div>
        <button type="button" class="dum-explore" data-dux-open="projects">Explore the League: spin the globe of firms, people and projects <span aria-hidden="true">\u2192</span></button>
      </div>
      <div class="dum-now" aria-hidden="true"><span>NOW SHOWING</span><b class="dum-now__t">Plan</b><small class="dum-now__n">01 / 12</small></div>
      <button type="button" class="dum-scroll" data-dum-jump aria-label="Watch it build">Scroll to watch it build <span aria-hidden="true">\u2193</span></button>
    </div>`;
  }

  function buildHTML() {
    return `<section class="dum-build" id="dum-build" aria-label="Watch it build">
      <div class="dum-build__stick">
        <div class="dum-build__copy">
          <span class="dum-kick">Watch it build</span>
          <h2 class="dum-h2">From a line to a building.</h2>
          <ol class="dum-steps">${STAGES.map((s, i) => `<li data-i="${i}"><b>${s.k}</b><span><strong>${s.t}</strong><small>${s.p}</small></span></li>`).join('')}</ol>
          <button type="button" class="dum-btn" data-dus-start>Start drawing free <span aria-hidden="true">\u2192</span></button>
        </div>
        <div class="dum-build__stage">
          ${STAGES.map((s, i) => `<img class="dum-layer ${s.cls || ''}" data-i="${i}" src="${s.img}" alt="" decoding="async" loading="lazy">`).join('')}
          <span class="dum-sweep" aria-hidden="true"></span>
          <div class="dum-meter" aria-hidden="true"><span class="dum-meter__fill"></span></div>
          <span class="dum-stage__tag"></span>
        </div>
      </div>
    </section>`;
  }

  /* ---------------------------------------------------------------- ring */
  function ring(hero) {
    const rot = $('.dum-rot', hero), cards = [...hero.querySelectorAll('.dum-card')], n = cards.length;
    const nowT = $('.dum-now__t', hero), nowN = $('.dum-now__n', hero);
    let lastFront = -1;
    function apply() {
      rot.style.transform = `rotateY(${state.angle.toFixed(2)}deg)`;
      // The card facing the viewer sits at -angle + 180 on the ring.
      const step = 360 / n, front = ((Math.round((180 - state.angle) / step) % n) + n) % n;
      if (front !== lastFront) {
        lastFront = front;
        const c = CARDS[front % CARDS.length];
        nowT.textContent = c[1]; nowN.textContent = `${String((front % CARDS.length) + 1).padStart(2, '0')} / ${CARDS.length}`;
      }
    }
    function tick(t) {
      state.raf = 0;
      if (!state.visible || document.hidden) { state.running = false; return; }
      const dt = Math.min(64, t - (state.last || t)); state.last = t;
      if (!state.drag) {
        const auto = reduce.matches ? 0 : 0.0045;
        state.vel += (auto - state.vel) * 0.04;
        state.angle += state.vel * dt;
      }
      apply();
      if (reduce.matches && !state.drag && Math.abs(state.vel) < 0.0005) { state.running = false; return; }
      state.raf = requestAnimationFrame(tick);
    }
    function start() { if (state.running) return; state.running = true; state.last = 0; state.raf = requestAnimationFrame(tick); }
    const ringEl = $('.dum-ring', hero);
    hero.addEventListener('pointerdown', e => {
      if (e.target.closest('button,label,a,input')) return;
      state.drag = { x: e.clientX, a: state.angle, t: performance.now(), lx: e.clientX };
      ringEl.classList.add('is-drag'); start();
    });
    addEventListener('pointermove', e => {
      if (!state.drag) return;
      const now = performance.now(), dx = e.clientX - state.drag.lx;
      state.angle = state.drag.a + (e.clientX - state.drag.x) * 0.12;
      state.vel = (dx * 0.12) / Math.max(8, now - state.drag.t);
      state.drag.t = now; state.drag.lx = e.clientX;
    }, { passive: true });
    addEventListener('pointerup', () => { if (state.drag) { state.drag = null; ringEl.classList.remove('is-drag'); start(); } });
    new IntersectionObserver(es => { state.visible = es[0].isIntersecting; if (state.visible) start(); }).observe(hero);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
    reduce.addEventListener?.('change', start);
    state.angle = 180; apply(); start();
  }

  /* ---------------------------------------------------------------- scroll scene */
  function build(sec) {
    const layers = [...sec.querySelectorAll('.dum-layer')], steps = [...sec.querySelectorAll('.dum-steps li')];
    const fill = $('.dum-meter__fill', sec), sweep = $('.dum-sweep', sec), tag = $('.dum-stage__tag', sec);
    const N = STAGES.length; let queued = false, on = false, lastI = -1;
    function update() {
      queued = false;
      const r = sec.getBoundingClientRect(), span = Math.max(1, r.height - innerHeight);
      const p = Math.min(1, Math.max(0, -r.top / span));
      const f = p * (N - 1), i = Math.min(N - 1, Math.floor(f)), local = f - i;
      layers.forEach((l, k) => {
        // Each layer wipes in from the left over the one before it.
        let reveal = k < i ? 100 : k === i ? 100 : k === i + 1 ? local * 100 : 0;
        if (k === 0) reveal = 100;
        l.style.clipPath = `inset(0 ${(100 - reveal).toFixed(2)}% 0 0)`;
      });
      sweep.style.left = `${(local * 100).toFixed(2)}%`;
      sweep.style.opacity = i < N - 1 && local > 0.02 && local < 0.98 ? '1' : '0';
      fill.style.transform = `scaleX(${p.toFixed(4)})`;
      const cur = local > 0.5 && i < N - 1 ? i + 1 : i;
      if (cur !== lastI) {
        lastI = cur;
        steps.forEach((s, k) => s.classList.toggle('is-on', k === cur));
        tag.textContent = `${STAGES[cur].k} \u00b7 ${STAGES[cur].t}`;
      }
    }
    const q = () => { if (on && !queued) { queued = true; requestAnimationFrame(update); } };
    new IntersectionObserver(es => { on = es[0].isIntersecting; q(); }, { rootMargin: '100px 0px' }).observe(sec);
    addEventListener('scroll', q, { passive: true }); addEventListener('resize', q, { passive: true });
    // The site's pages may scroll inside a container instead of the window.
    document.addEventListener('scroll', q, { passive: true, capture: true });
    steps.forEach((s, k) => s.addEventListener('click', () => {
      const r = sec.getBoundingClientRect(), span = r.height - innerHeight;
      scrollBy({ top: r.top + span * (k / (N - 1)) + 2, behavior: reduce.matches ? 'auto' : 'smooth' });
    }));
    on = true; update();
  }

  /* ---------------------------------------------------------------- drop box */
  function signedOut() { const P = window.DrawUpPortal; if (P && P.isSignedIn) return !P.isSignedIn(); const k = $('.join-preseason'); return !!(k && k.style.display !== 'none'); }
  function openStudio(file) {
    if (file) window.__drawupPendingImport = file; // Draw Studio's "Create from image" picks this up (kept through sign-in on this page).
    if (signedOut()) { const k = $('.join-preseason'); if (k && k.style.display !== 'none') k.click(); else $('#drawup-signin')?.click(); return; }
    const D = window.DrawUpDrawStudio;
    if (D && D.start) D.start('image'); else location.hash = '#portal/draw?start=image';
  }
  function drop(hero) {
    const box = $('[data-dum-drop]', hero), input = $('input', box);
    input.addEventListener('change', () => openStudio(input.files && input.files[0]));
    box.addEventListener('click', e => { if (signedOut()) { e.preventDefault(); openStudio(); } });
    ['dragenter', 'dragover'].forEach(t => box.addEventListener(t, e => { e.preventDefault(); box.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach(t => box.addEventListener(t, e => { e.preventDefault(); box.classList.remove('is-over'); }));
    box.addEventListener('drop', e => openStudio(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]));
  }

  /* ---------------------------------------------------------------- mount */
  function mount() {
    const home = $('#page-home'), hero = home && home.querySelector('header.hero');
    if (!hero || $('.dum-hero', hero)) return !!(hero && $('.dum-hero', hero));
    if (!$('.dus-h3', hero)) return false; // wait for the v26 home sections
    fonts();
    const n = innerWidth < 760 ? 18 : 24;
    hero.classList.add('dum-on');
    hero.insertAdjacentHTML('afterbegin', heroHTML(n));
    const el = $('.dum-hero', hero);
    const cards = $('.dus-h3__cards', hero);
    if (cards) { const c = cards.cloneNode(true); c.classList.add('dum-tools__nav'); $('.dum-tools', el).appendChild(c); }
    hero.insertAdjacentHTML('afterend', buildHTML());
    $('[data-dum-jump]', el).addEventListener('click', () => $('#dum-build')?.scrollIntoView({ behavior: reduce.matches ? 'auto' : 'smooth' }));
    ring(el); drop(el); build($('#dum-build'));
    return true;
  }
  function boot() {
    if (mount()) return;
    let tries = 0; const t = setInterval(() => { if (mount() || ++tries > 80) clearInterval(t); }, 150);
  }
  window.DrawUpMotion = { version: '34.0', remount: mount };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
