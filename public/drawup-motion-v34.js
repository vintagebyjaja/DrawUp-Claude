/* DrawUp Motion v34: the interactive rendering hero and the "Watch it build" scroll scene on the public home page.
 *
 * Additive layer, loaded by two tag lines at the end of drawup-preview.html (rollback: remove them).
 * Runs after drawup-studio-site-v26.js has built the home page. It hides the v26.1 artwork hero (kept in the DOM,
 * so its buttons and the Studio code that looks for it still work) and puts in front of it:
 *   1. a curved ring of renders that slowly turns over the top of the hero, can be dragged, and stops when off screen;
 *   2. a moving waveform behind the ring;
 *   3. the v26.1 copy as live text (eyebrow, headline, Get Started / Watch Overview, Find the flaws -> Understand the fix
 *      -> DrawUp ready), a drop box (opens Draw Studio's "Create from image", or sign-up when signed out) and the five
 *      tool cards, cloned from the v26 hero so they keep its links;
 *   4. a showcase that wipes one model from line drawing to clay, render and night, with a live checklist;
 *   5. "Watch it build": a pinned section where scrolling turns the plan into the same building.
 *
 * Every picture is one Blender model (a civic library); the A101 plan is drawn from that model's walls and columns.
 * Performance: plain CSS 3D transforms on 12 small images (about 200 KB of webp in /drawup-motion-v34/),
 * no WebGL, no video, nothing on the Worker. Images are about 450 KB of webp in total, most of them lazy. One requestAnimationFrame loop that only runs while the hero is
 * on screen and the tab is visible. prefers-reduced-motion: no auto-spin, no waveform motion, scenes still step.
 */
(function () {
  'use strict';
  if (window.DrawUpMotion) return;
  const ART = '/drawup-motion-v34/', FX = '/drawup-studio-v26/fx/';
  const $ = (s, r = document) => r.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // Every picture is the same building (a three-storey civic library) rendered from one Blender model, and the
  // plan is drawn from that model's walls and columns, so the plan, the line drawing and the renders agree.
  const CARDS = [
    ['plan', 'Plan', 'A101'], ['line', 'Line', 'Linework'], ['clay', 'Clay', 'Massing'], ['site', 'Site', 'Massing'],
    ['render', 'Render', 'Realistic'], ['facade', 'Facade', 'Detail'], ['street', 'Street', 'Realistic'], ['lobby', 'Lobby', 'Interior'],
    ['night', 'Night', 'Presentation'], ['aerial', 'Aerial', 'Site'], ['line2', 'Corner', 'Linework'], ['night2', 'Glow', 'Presentation']
  ];
  // The hero showcase loops through these; "Watch it build" scrolls through the same pictures, plan first.
  const SHOW = [
    { img: ART + 'stage-line.webp', t: 'Line drawing' },
    { img: ART + 'stage-clay.webp', t: '3D massing' },
    { img: ART + 'stage-render.webp', t: 'Materials and light' },
    { img: ART + 'stage-night.webp', t: 'Night presentation' }
  ];
  const STAGES = [
    { img: ART + 'plan-a101.svg', k: '01', t: 'Draw it', p: 'Walls, doors, columns and rooms with real dimensions.', cls: 'is-plan' },
    { img: ART + 'stage-line.webp', k: '02', t: 'Line it', p: 'The same plan stands up as a clean line drawing.' },
    { img: ART + 'stage-clay.webp', k: '03', t: 'Mass it', p: 'Clay massing to read the form and the light.' },
    { img: ART + 'stage-render.webp', k: '04', t: 'Render it', p: 'Real materials, glass and daylight.' },
    { img: ART + 'stage-night.webp', k: '05', t: 'Present it', p: 'A night render, ready to share.' }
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
      <div class="dum-main">
        <div class="dum-copy">
          <span class="dum-eyebrow">Design · Check · Plan · Build</span>
          <h1 class="dum-h1">Draw it up. <em>See it through.</em></h1>
          <p class="dum-sub">The AI architecture platform for students, professionals, and firms.</p>
          <div class="dum-actions">
            <button type="button" class="dum-btn" data-dus-start>Get Started <span aria-hidden="true">→</span></button>
            <button type="button" class="dum-btn dum-btn--ghost" data-dus-overview><span aria-hidden="true">▶</span> Watch Overview</button>
          </div>
          <button type="button" class="dum-flow" data-dus-go='${JSON.stringify({ tab: 'projects', openStarter: true })}' aria-label="DrawUp Ready: the three-step starter project">
            <span><i>01</i>Find the flaws</span><span class="dum-flow__arr" aria-hidden="true">→</span><span><i>02</i>Understand the fix</span><span class="dum-flow__arr" aria-hidden="true">→</span><span><i>03</i>DrawUp ready</span>
          </button>
          <label class="dum-drop" data-dum-drop>
            <input type="file" accept="image/*,.pdf,.dxf,.svg" hidden>
            <span class="dum-drop__ico" aria-hidden="true">+</span>
            <span class="dum-drop__in"><b>Drop a photo, a sketch or a PDF</b><small>DrawUp draws the plan, elevations, sections and 3D</small></span>
            <span class="dum-drop__go">Build my model <span aria-hidden="true">→</span></span>
          </label>
          <button type="button" class="dum-explore" data-dux-open="projects">Explore the League: firms, people and projects on a globe <span aria-hidden="true">→</span></button>
        </div>
        <figure class="dum-show" aria-label="One model, from line drawing to night render">
          ${SHOW.map((s, i) => `<img class="dum-show__img" data-i="${i}" src="${s.img}" alt="" width="1280" height="720" decoding="async" ${i === 2 ? 'fetchpriority="high"' : 'loading="lazy"'}>`).join('')}
          <span class="dum-show__sweep" aria-hidden="true"></span>
          <span class="dum-show__tag">A101 · Civic library · <b class="dum-show__t">Materials and light</b></span>
          <div class="dum-live" aria-hidden="true">
            <div class="dum-live__h"><span class="dum-dot"></span>Building your model</div>
            <ol>${SHOW.map((s, i) => `<li data-i="${i}"><span class="dum-live__c"></span>${s.t}</li>`).join('')}</ol>
            <div class="dum-live__bar"><span></span></div>
          </div>
        </figure>
      </div>
      <div class="dum-tools"></div>
      <div class="dum-now" aria-hidden="true"><span>NOW SHOWING</span><b class="dum-now__t">Plan</b><small class="dum-now__n">01 / 12</small></div>
      <button type="button" class="dum-scroll" data-dum-jump aria-label="Watch it build">Scroll to watch it build <span aria-hidden="true">↓</span></button>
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

  /* ---------------------------------------------------------------- hero showcase */
  // Wipes from one picture of the model to the next every few seconds, ticking the "live" list as it goes.
  // CSS transitions only, a timer every 4.2 s; paused off screen, in hidden tabs and with reduced motion.
  function show(hero) {
    const fig = $('.dum-show', hero); if (!fig) return;
    const imgs = [...fig.querySelectorAll('.dum-show__img')], items = [...fig.querySelectorAll('.dum-live li')];
    const t = $('.dum-show__t', fig), bar = $('.dum-live__bar span', fig), N = imgs.length;
    let cur = 2, timer = 0, vis = true;
    function set(i, instant) {
      const prev = cur; cur = (i + N) % N;
      imgs.forEach((im, k) => {
        im.classList.toggle('is-under', k === prev && k !== cur);
        im.classList.toggle('is-on', k === cur);
        if (instant) im.style.transition = 'none';
      });
      if (!instant) { fig.classList.remove('is-wipe'); void fig.offsetWidth; fig.classList.add('is-wipe'); }
      else requestAnimationFrame(() => imgs.forEach(im => { im.style.transition = ''; }));
      items.forEach((li, k) => { li.classList.toggle('is-done', k < cur); li.classList.toggle('is-on', k === cur); });
      t.textContent = SHOW[cur].t;
      bar.style.transform = `scaleX(${((cur + 1) / N).toFixed(3)})`;
    }
    function run() { clearInterval(timer); timer = 0; if (vis && !document.hidden && !reduce.matches) timer = setInterval(() => set(cur + 1), 4200); }
    items.forEach((li, k) => { li.style.cursor = 'pointer'; li.addEventListener('click', () => { set(k); run(); }); });
    fig.closest('.dum-show').querySelector('.dum-live').style.pointerEvents = 'auto';
    new IntersectionObserver(es => { vis = es[0].isIntersecting; run(); }).observe(fig);
    document.addEventListener('visibilitychange', run);
    reduce.addEventListener?.('change', run);
    set(2, true); run();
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
    ring(el); show(el); drop(el); build($('#dum-build'));
    return true;
  }
  function boot() {
    if (mount()) return;
    let tries = 0; const t = setInterval(() => { if (mount() || ++tries > 80) clearInterval(t); }, 150);
  }
  window.DrawUpMotion = { version: '34.2', remount: mount };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
