(() => {
  const doc = document.documentElement;
  doc.classList.remove('no-js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Sketch intro (pages built with sketch: true): the visible layout is first drawn in pencil over the
     real page, with sticky notes where photos and video go, then the real page fades in. Runs once per
     tab session, never with reduced motion, and any click or key skips it. The head script adds
     .sketching before first paint; the CSS shows the page anyway after 5s if this never runs. */
  const SKETCH_MS = 1800;
  if (doc.classList.contains('sketching')) {
    const NS = 'http://www.w3.org/2000/svg';
    const jitter = (n) => (Math.random() - 0.5) * n;
    const wobble = (x1, y1, x2, y2, amp) => {
      const len = Math.hypot(x2 - x1, y2 - y1), steps = Math.max(2, Math.round(len / 22));
      let d = `M${(x1 + jitter(3)).toFixed(1)} ${(y1 + jitter(amp)).toFixed(1)}`;
      for (let i = 1; i <= steps; i++) { const t = i / steps; d += ` L${(x1 + (x2 - x1) * t + jitter(1.5)).toFixed(1)} ${(y1 + (y2 - y1) * t + jitter(amp)).toFixed(1)}`; }
      return d;
    };
    const box = (r, o = 4) => [
      wobble(r.left - o, r.top, r.right + o, r.top, 2), wobble(r.right, r.top - o, r.right, r.bottom + o, 2),
      wobble(r.right + o, r.bottom, r.left - o, r.bottom, 2), wobble(r.left, r.bottom + o, r.left, r.top - o, 2),
    ];
    const seen = (r) => r.width > 2 && r.height > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    const lines = (el) => {
      const range = document.createRange(); range.selectNodeContents(el);
      const rows = new Map();
      for (const r of range.getClientRects()) {
        if (!seen(r)) continue;
        const k = Math.round(r.top / 4);
        const row = rows.get(k);
        rows.set(k, row ? { top: Math.min(row.top, r.top), bottom: Math.max(row.bottom, r.bottom), left: Math.min(row.left, r.left), right: Math.max(row.right, r.right) } : { top: r.top, bottom: r.bottom, left: r.left, right: r.right });
      }
      return [...rows.values()];
    };
    const start = () => {
      const layer = document.createElement('div');
      layer.className = 'sketch'; layer.setAttribute('aria-hidden', 'true');
      layer.innerHTML = `<svg width="${innerWidth}" height="${innerHeight}"><defs><filter id="sketch-grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="1.6"/></filter></defs><g filter="url(#sketch-grain)"></g></svg>`;
      const g = layer.querySelector('g');
      const marks = [];
      const draw = (d, top, w = 1.4) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('stroke-width', w); g.append(p); marks.push({ el: p, top }); };
      const note = (full, label) => {
        /* place the note on the part of the photo that is on screen */
        const r = { left: Math.max(0, full.left), right: Math.min(innerWidth, full.right), top: Math.max(0, full.top), bottom: Math.min(innerHeight, full.bottom) };
        r.width = r.right - r.left; r.height = r.bottom - r.top;
        if (r.width < 80 || r.height < 24) return;
        const n = document.createElement('div');
        const size = Math.max(70, Math.min(150, full.width * 0.5, full.height * 0.7));
        /* when only a strip of the photo is on screen, the note peeks up from the bottom edge */
        const top = r.height < size + 20 ? r.top + 14 : r.top + r.height / 2 - size / 2 + jitter(r.height * 0.15);
        n.className = 'sketch__note'; n.textContent = label;
        n.style.cssText = `width:${size}px;height:${size}px;left:${r.left + r.width / 2 - size / 2 + jitter(r.width * 0.15)}px;top:${top}px;--r:${jitter(9).toFixed(1)}deg`;
        layer.append(n); marks.push({ el: n, top: r.top + 1 });
      };
      /* photos and video: a rough frame with a cross, and a sticky note */
      const media = [...document.querySelectorAll('main .cover, main .fig img, main .video, .door__img')].filter((m) => !m.closest('.cover') || m.classList.contains('cover'));
      for (const m of media) {
        const r = m.getBoundingClientRect();
        if (!seen(r)) continue;
        for (const d of box(r)) draw(d, r.top);
        draw(wobble(r.left + 6, r.top + 6, r.right - 6, r.bottom - 6, 1), r.top, 0.8);
        draw(wobble(r.right - 6, r.top + 6, r.left + 6, r.bottom - 6, 1), r.top, 0.8);
        note(r, m.classList.contains('cover') ? 'splash photo' : m.classList.contains('video') ? 'video' : 'photo');
      }
      /* the sidebar panel and the details list rules */
      for (const el of document.querySelectorAll('.sidebar, .facts')) {
        const r = el.getBoundingClientRect();
        if (!seen(r)) continue;
        if (el.classList.contains('facts')) { draw(wobble(r.left, r.top, r.right, r.top, 1.5), r.top, 1); draw(wobble(r.left, r.bottom, r.right, r.bottom, 1.5), r.bottom, 1); }
        else for (const d of box(r, 2)) draw(d, r.top, 1.1);
      }
      /* words become pencil strokes, heavier for headings */
      const heavy = 'h1, h2, .brand__name';
      for (const el of document.querySelectorAll('h1, h2, .lead, .eyebrow, .crumbs, .facts dt, .facts dd, .prose p, .prose li, .steps b, .brand__name, .brand__tag, .nav__link, .sidebar__note, .btn')) {
        if (el.closest('.sketch, template')) continue;
        const big = el.matches(heavy);
        for (const r of lines(el)) {
          const h = r.bottom - r.top;
          draw(wobble(r.left, r.top + h * 0.6, r.right, r.top + h * 0.6, big ? 2.4 : 1.2), r.top, big ? Math.min(5, Math.max(2.2, h * 0.14)) : 1.3);
        }
      }
      document.body.append(layer);
      /* stagger from top to bottom */
      marks.sort((a, b) => a.top - b.top);
      const spread = SKETCH_MS * 0.8;
      marks.forEach((m, i) => {
        const delay = Math.round((i / Math.max(1, marks.length - 1)) * spread);
        if (m.el.tagName === 'path') {
          const len = m.el.getTotalLength();
          m.el.style.strokeDasharray = len; m.el.style.strokeDashoffset = len;
          m.el.style.transition = `stroke-dashoffset ${Math.min(500, 120 + len * 0.6)}ms ease-out ${delay}ms`;
        } else m.el.style.transitionDelay = `${delay}ms`;
      });
      layer.getBoundingClientRect(); /* commit the hidden state so the transitions run */
      for (const m of marks) m.el.tagName === 'path' ? (m.el.style.strokeDashoffset = 0) : m.el.classList.add('is-on');
      let finished = false;
      const finish = () => {
        if (finished) return; finished = true;
        try { sessionStorage.setItem('sketched:' + location.pathname, '1'); } catch {}
        doc.classList.remove('sketching');
        layer.classList.add('is-leaving');
        setTimeout(() => layer.remove(), 700);
        removeEventListener('pointerdown', finish); removeEventListener('keydown', finish);
      };
      addEventListener('pointerdown', finish); addEventListener('keydown', finish);
      setTimeout(finish, SKETCH_MS + 700);
    };
    Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 900))]).then(start);
  }

  /* Mobile drawer */
  const menuBtn = document.querySelector('.menu-btn');
  const scrim = document.querySelector('.scrim');
  const setNav = (open) => {
    doc.classList.toggle('nav-open', open);
    if (menuBtn) menuBtn.setAttribute('aria-expanded', String(open));
  };
  menuBtn?.addEventListener('click', () => setNav(!doc.classList.contains('nav-open')));
  scrim?.addEventListener('click', () => setNav(false));
  addEventListener('keydown', (e) => { if (e.key === 'Escape') setNav(false); });

  /* Home: once the wide reel scrolls up, the top menu fades out and the sidebar fades in */
  const heroWrap = doc.classList.contains('is-home') && document.querySelector('.home-hero');
  if (heroWrap) {
    /* The line, name and menu animate on load and each time the top menu comes back */
    const playIntro = () => { doc.classList.remove('intro-play'); void doc.offsetWidth; doc.classList.add('intro-play'); };
    let past = null;
    const sync = () => {
      const now = heroWrap.getBoundingClientRect().bottom < innerHeight * 0.5;
      if (now === past) return;
      past = now;
      doc.classList.toggle('side-in', now);
      if (!now) playIntro();
    };
    addEventListener('scroll', sync, { passive: true });
    addEventListener('resize', sync);
    sync();
  }

  /* Pencil marks: drag with a mouse on any empty spot to draw. The layer ignores all pointer
     input, so links, forms, video, text selection, keyboard and touch scrolling work as usual.
     Marks are kept in page coordinates so they scroll with the page; they clear on leaving it. */
  const PENCIL_WIDTH = 3;
  const PENCIL_COLOURS = ['#ab4adf', '#3bfbfa', '#fcd41a', '#db53ae', '#2776e0', '#f98a27', '#a4ec91', '#5f9e10', '#4cefaa', '#c9786a'];
  const NO_DRAW = 'a, button, input, textarea, select, option, label, summary, video, audio, iframe, text, [role="button"], [contenteditable], [tabindex]:not([tabindex="-1"]), .zoomable, .lightbox, .scrim, .menu-btn';
  const layer = document.createElement('canvas');
  layer.className = 'pencil-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);
  const pen = layer.getContext('2d');
  const marks = [];
  let mark = null, colourAt = 0, queued = false;
  const paint = () => {
    queued = false;
    const dpr = devicePixelRatio || 1, w = innerWidth, h = innerHeight;
    if (layer.width !== Math.round(w * dpr) || layer.height !== Math.round(h * dpr)) { layer.width = Math.round(w * dpr); layer.height = Math.round(h * dpr); }
    pen.setTransform(dpr, 0, 0, dpr, -scrollX * dpr, -scrollY * dpr);
    pen.clearRect(scrollX, scrollY, w, h);
    pen.lineWidth = PENCIL_WIDTH; pen.lineCap = 'round'; pen.lineJoin = 'round';
    for (const m of marks) {
      if (m.maxY < scrollY - PENCIL_WIDTH || m.minY > scrollY + h + PENCIL_WIDTH) continue;
      const p = m.points;
      pen.strokeStyle = m.colour;
      pen.beginPath();
      pen.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length - 2; i += 2) pen.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
      pen.lineTo(p[p.length - 2], p[p.length - 1]);
      pen.stroke();
    }
  };
  const repaint = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
  /* Pressing on words keeps normal text selection */
  const onText = (e) => {
    const pos = document.caretPositionFromPoint?.(e.clientX, e.clientY);
    const node = pos ? pos.offsetNode : document.caretRangeFromPoint?.(e.clientX, e.clientY)?.startContainer;
    if (!node || node.nodeType !== 3 || !node.nodeValue.trim()) return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
  };
  const onScrollbar = (e) => e.target.clientWidth > 0 && (e.offsetX > e.target.clientWidth || e.offsetY > e.target.clientHeight);
  const stopMark = () => { mark = null; doc.classList.remove('is-drawing'); };
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (!(e.target instanceof Element) || e.target.closest(NO_DRAW) || onScrollbar(e) || onText(e)) return;
    mark = { colour: PENCIL_COLOURS[colourAt], points: [e.pageX, e.pageY], minY: e.pageY, maxY: e.pageY, shown: false };
    doc.classList.add('is-drawing');
  });
  addEventListener('pointermove', (e) => {
    if (!mark) return;
    if (!e.buttons) { stopMark(); return; }
    const p = mark.points, dx = e.pageX - p[p.length - 2], dy = e.pageY - p[p.length - 1];
    if (dx * dx + dy * dy < 4) return;
    /* A plain click leaves nothing behind: the mark only appears once the mouse moves */
    if (!mark.shown) {
      mark.shown = true;
      marks.push(mark);
      colourAt = (colourAt + 1) % PENCIL_COLOURS.length;
    }
    p.push(e.pageX, e.pageY);
    mark.minY = Math.min(mark.minY, e.pageY);
    mark.maxY = Math.max(mark.maxY, e.pageY);
    repaint();
  });
  addEventListener('pointerup', stopMark);
  addEventListener('pointercancel', stopMark);
  addEventListener('blur', stopMark);
  /* Right-click on an empty spot erases every mark. The browser's menu stays for links, controls,
     the home carousel, words and selected text, and everywhere once there is nothing left to erase. */
  addEventListener('contextmenu', (e) => {
    if (!marks.length || e.button !== 2 || !(e.target instanceof Element)) return;
    if (e.target.closest(NO_DRAW) || e.target.closest('.reel') || onText(e) || getSelection().toString()) return;
    e.preventDefault();
    stopMark();
    marks.length = 0;
    repaint();
  });
  addEventListener('dragstart', (e) => { if (mark) e.preventDefault(); });
  addEventListener('scroll', repaint, { passive: true });
  addEventListener('resize', repaint);

  /* Rotating tiles: every ROTATE_MS one tile switches straight to a waiting photo. Kinds are tile--*
     classes. If the grid sets data-kind with data-min and data-max, the count of that kind on screen
     stays in range, and a tile switches kind whenever the range allows it, so the mix keeps moving; otherwise tiles swap like for like. The photo that leaves goes to the back of its
     kind's queue. Waiting photos are decoded first so the switch never flashes. Off for reduced motion. */
  const ROTATE_MS = 3000;
  const ROTATE_ORDER = [0, 5, 2, 7, 4, 1, 6, 3];
  const ROTATE_ATTRS = ['src', 'srcset', 'sizes', 'alt', 'data-full', 'style', 'class'];
  const kindOf = (el) => [...el.classList].find((c) => c.startsWith('tile--')) || '';
  document.querySelectorAll('.figs--rotate').forEach((grid) => {
    const tiles = [...grid.querySelectorAll('.fig img')];
    const waiting = {};
    for (const t of grid.querySelectorAll('.rotate-pool')) for (const el of t.content.querySelectorAll('img')) (waiting[kindOf(el)] ||= []).push(el);
    const order = ROTATE_ORDER.filter((n) => n < tiles.length);
    if (reduce || !order.length || !Object.keys(waiting).length) return;
    const { kind, min, max } = grid.dataset;
    const inRange = (n) => !kind || (n >= +min && n <= +max);
    const warm = (el) => { const p = new Image(); for (const at of ['sizes', 'srcset', 'src']) if (el.hasAttribute(at)) p.setAttribute(at, el.getAttribute(at)); return p.decode().catch(() => {}); };
    Object.values(waiting).flat().forEach(warm);
    let turn = 0;
    setInterval(() => {
      if (document.hidden) return;
      for (let tries = 0; tries < order.length; tries++) {
        const el = tiles[order[turn++ % order.length]];
        const from = kindOf(el);
        const count = kind ? tiles.filter((t) => kindOf(t) === kind).length : 0;
        const options = Object.keys(waiting).filter((k) => waiting[k].length && (!kind ? k === from : inRange(count - (from === kind) + (k === kind))));
        if (!options.length) continue;
        const change = options.filter((k) => k !== from);
        const to = change.length ? change[Math.floor(Math.random() * change.length)] : from;
        const next = waiting[to].shift();
        (waiting[from] ||= []).push(el.cloneNode());
        for (const at of ROTATE_ATTRS) next.hasAttribute(at) ? el.setAttribute(at, next.getAttribute(at)) : el.removeAttribute(at);
        el.loading = 'eager';
        break;
      }
    }, ROTATE_MS);
  });

  /* Scroll reveal: stagger siblings marked .reveal */
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.classList.contains('reveal'));
    if (sibs.length > 1 && !el.style.getPropertyValue('--d')) el.style.setProperty('--d', `${Math.min(sibs.indexOf(el), 6) * 90}ms`);
    io.observe(el);
  });

  /* Bead dividers fade in together (style.css) */
  document.querySelectorAll('.beads').forEach((row) => io.observe(row));

  /* Hero reel */
  const reel = document.querySelector('.reel');
  if (reel) {
    const slides = [...reel.querySelectorAll('.reel__slide')];
    const dots = [...reel.querySelectorAll('.reel__dot')];
    const cap = reel.querySelector('.reel__caption');
    const pauseBtn = reel.querySelector('.reel__pause');
    const ms = Number(reel.dataset.ms || 6000);
    reel.style.setProperty('--reel-ms', `${ms}ms`);
    let i = 0, timer = null, paused = reduce;
    const show = (n) => {
      /* The outgoing slide keeps its slow zoom until it has fully faded, so it never snaps back to size */
      const out = slides[i];
      out.classList.remove('is-active'); dots[i]?.classList.remove('is-active');
      out.classList.add('is-leaving');
      setTimeout(() => { if (!out.classList.contains('is-active')) out.classList.remove('is-leaving'); }, 1700);
      i = (n + slides.length) % slides.length;
      const s = slides[i];
      s.classList.remove('is-leaving');
      s.classList.add('is-active');
      const d = dots[i]; if (d) { d.classList.remove('is-active'); void d.offsetWidth; d.classList.add('is-active'); }
      if (cap) { cap.href = s.dataset.href; cap.querySelector('[data-cap]').innerHTML = s.dataset.cap; }
      s.querySelectorAll('img[loading="lazy"]').forEach((im) => im.removeAttribute('loading'));
      const nxt = slides[(i + 1) % slides.length]; nxt.querySelector('img')?.removeAttribute('loading');
    };
    const tick = () => { clearTimeout(timer); if (!paused) timer = setTimeout(() => { show(i + 1); tick(); }, ms); };
    dots.forEach((d, n) => d.addEventListener('click', () => { show(n); tick(); }));
    pauseBtn?.addEventListener('click', () => {
      paused = !paused;
      pauseBtn.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow');
      pauseBtn.innerHTML = paused ? '&#9654;' : '&#10073;&#10073;';
      reel.classList.toggle('is-paused', paused);
      tick();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else tick(); });
    show(0); tick();
  }

  /* Dot in: a dotted line keeps its dots and is revealed dot by dot, through a mask that draws along it.
     Returns a function that starts the reveal. */
  let dotMasks = 0;
  const dotIn = (path, duration, delay = 0) => {
    const svg = path.ownerSVGElement, NS = 'http://www.w3.org/2000/svg';
    const defs = svg.querySelector('defs') || svg.insertBefore(document.createElementNS(NS, 'defs'), svg.firstChild);
    const mask = document.createElementNS(NS, 'mask');
    mask.id = `dot-in-${++dotMasks}`;
    mask.setAttribute('maskUnits', 'userSpaceOnUse');
    for (const [k, v] of [['x', -5000], ['y', -5000], ['width', 10000], ['height', 10000]]) mask.setAttribute(k, v);
    const reveal = document.createElementNS(NS, 'path');
    reveal.setAttribute('d', path.getAttribute('d'));
    if (path.getAttribute('transform')) reveal.setAttribute('transform', path.getAttribute('transform'));
    const len = path.getTotalLength();
    Object.assign(reveal.style, { fill: 'none', stroke: '#fff', strokeWidth: '24', strokeLinecap: 'round', vectorEffect: 'none', opacity: '1', strokeDasharray: `${len}`, strokeDashoffset: `${len}` });
    mask.append(reveal); defs.append(mask);
    path.setAttribute('mask', `url(#${mask.id})`);
    return () => reveal.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration, delay, easing: 'cubic-bezier(.4,.1,.2,1)', fill: 'forwards' })
      .finished.then(() => { path.removeAttribute('mask'); mask.remove(); });
  };

  /* Map path on the home doors: dots in when the doors come into view */
  const map = document.querySelector('.map-path');
  if (map && !reduce) {
    const path = map.querySelector('path'), len = path.getTotalLength();
    const start = dotIn(path, 3400 * len / 1580);
    const mo = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; start(); mo.disconnect(); }, { threshold: 0.3 });
    mo.observe(map.parentElement);
  }

  /* Dotted frame around the About portrait: the rectangle is fitted to the photo's size and corners */
  document.querySelectorAll('.portrait__dots').forEach((svg) => {
    const rect = svg.querySelector('rect');
    const fit = () => { const b = svg.getBoundingClientRect(); if (!b.width) return; const r = parseFloat(getComputedStyle(svg.parentElement).borderTopLeftRadius) || 0;
      svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`); const o = -parseFloat(getComputedStyle(svg).left) || 7; /* the frame's gap outside the photo (7px, 10% less on wider screens) */
      Object.entries({ x: 0.5, y: 0.5, width: b.width - 1, height: b.height - 1, rx: r + o }).forEach(([k, v]) => rect.setAttribute(k, v));
      /* measure the outline in whole 10px dot-and-gap steps, so the drifting dots meet seamlessly where the outline starts and ends (top left) */
      rect.removeAttribute('pathLength'); rect.setAttribute('pathLength', Math.max(10, Math.round(rect.getTotalLength() / 10) * 10)); };
    fit(); new ResizeObserver(fit).observe(svg.parentElement);
  });

  /* Dotted lines across the top of the chapter and About pages: sized to the page, then dotted in */
  const pageLines = [...document.querySelectorAll('.page-line')];
  /* a line marked data-avoid-text must keep clear of every word on the page: true when any point of it comes
     within 12px of text or a form field (then the line is hidden at that window size, as on phones) */
  const touchesText = (svg) => {
    const path = svg.querySelector('path.page-line__path'), m = path && path.getScreenCTM(); if (!m) return false;
    const L = path.getTotalLength(), pad = 12, rects = [];
    const walk = document.createTreeWalker(document.querySelector('.main'), NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) });
    for (let n; (n = walk.nextNode());) { const r = document.createRange(); r.selectNodeContents(n); for (const b of r.getClientRects()) if (b.width > 1) rects.push(b); }
    document.querySelectorAll('.main input:not([type=hidden]):not([name=_gotcha]), .main textarea, .main button').forEach((el) => rects.push(el.getBoundingClientRect()));
    for (let i = 0; i <= 600; i++) {
      const p = path.getPointAtLength(L * i / 600), x = m.a * p.x + m.c * p.y + m.e, y = m.b * p.x + m.d * p.y + m.f;
      if (rects.some((b) => x > b.left - pad && x < b.right + pad && y > b.top - pad && y < b.bottom + pad)) return true;
    }
    return false;
  };
  const placePageLines = () => pageLines.forEach((svg) => {
    if (matchMedia('(max-width: 680px)').matches) { svg.classList.remove('is-placed'); return; }
    if (svg.classList.contains('page-line--corner')) { svg.classList.add('is-placed'); if (svg.hasAttribute('data-avoid-text') && touchesText(svg)) svg.classList.remove('is-placed'); return; }
    const anchor = document.querySelector(svg.dataset.anchor), shell = svg.parentElement;
    if (!anchor) { svg.classList.remove('is-placed'); return; }
    const a = anchor.getBoundingClientRect(), s = shell.getBoundingClientRect(), edge = svg.dataset.edge === 'top' ? a.top : a.bottom;
    svg.style.height = `${Math.max(200, (edge - s.top) * parseFloat(svg.dataset.ratio))}px`; svg.classList.add('is-placed');
    if (svg.hasAttribute('data-avoid-text') && touchesText(svg)) svg.classList.remove('is-placed');
  });
  let placeQueued = 0; const queuePlace = () => { if (!placeQueued) placeQueued = requestAnimationFrame(() => { placeQueued = 0; placePageLines(); }); };
  placePageLines(); addEventListener('resize', queuePlace); addEventListener('load', placePageLines); if (document.fonts) document.fonts.ready.then(placePageLines);
  if (!reduce) pageLines.forEach((svg) => svg.querySelectorAll('path').forEach((p, n) => dotIn(p, svg.classList.contains('page-line--corner') ? Math.min(6000, Math.max(1800, p.getTotalLength() * 2.2)) : (n ? 1800 : 3200), n ? 600 : 0)()));

  /* Pool map on the home page, in the same style as the doors path: the dotted outline and the cut
     lines dot in. The watercolour dot beside the intro line (location A) then hops down and lands as
     the diagram's red centre (location B); without that dot, the centre simply pops in. */
  const pools = document.querySelector('.pools__map');
  const wcDot = document.querySelector('.wc-dot');
  const emberEl = pools && pools.querySelector('.pools__ember');
  /* the painted dot is 4x the diagram's red centre at every screen width */
  const sizeDot = () => { if (!wcDot || !emberEl) return; const w = emberEl.getBoundingClientRect().width; if (w) wcDot.style.setProperty('--dot', `${w * 4}px`); };
  sizeDot(); addEventListener('resize', sizeDot);
  const hop = (from, to) => new Promise((done) => {
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const fly = document.createElement('div'); fly.className = 'wc-dot-fly'; fly.setAttribute('aria-hidden', 'true');
    fly.innerHTML = from.innerHTML.replace(/<defs>[\s\S]*<\/defs>/, ''); /* reuses the page's paint filter */
    Object.assign(fly.style, { left: `${a.left + scrollX}px`, top: `${a.top + scrollY}px`, width: `${a.width}px`, height: `${a.height}px` });
    document.body.append(fly);
    from.style.opacity = 0;
    const dx = (b.left + b.width / 2) - (a.left + a.width / 2), dy = (b.top + b.height / 2) - (a.top + a.height / 2);
    const end = b.width / (a.width / 1.5); /* the painted disc is 2/3 of the dot's box */
    const hops = 4, rise = Math.min(90, Math.hypot(dx, dy) * 0.18), N = 64, frames = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, along = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const phase = (t * hops) % 1, up = i === N ? 0 : Math.sin(Math.PI * phase) * rise * (1 - 0.55 * t);
      const s = 1 + (end - 1) * t ** 1.4, land = i < N && (phase < 0.07 || phase > 0.93);
      frames.push({ transform: `translate(${dx * along}px, ${dy * along - up}px) scale(${s * (land ? 1.08 : 1)}, ${s * (land ? 0.88 : 1)})` });
    }
    fly.animate(frames, { duration: 2300, easing: 'linear', fill: 'forwards' }).finished.then(() => { fly.remove(); done(); });
  });
  /* Smooth dotted line behind the three Selected work cards: sits over the card images' band,
     only when the three cards share a row (hidden on phones, like the doors line). */
  const workSvg = document.querySelector('.work-path');
  const workLine = workSvg && workSvg.querySelector('path');
  const placeWork = () => {
    if (!workSvg) return;
    const imgs = [...workSvg.parentElement.querySelectorAll(':scope > .card:not(.card--wide) .card__img')].slice(0, 3);
    const r = imgs.map((i) => i.getBoundingClientRect());
    if (imgs.length < 3 || matchMedia('(max-width: 680px)').matches || Math.abs(r[0].top - r[2].top) > 4) { workSvg.classList.remove('is-placed'); return; }
    const p = workSvg.parentElement.getBoundingClientRect(), h = r[0].height;
    Object.assign(workSvg.style, { left: `${r[0].left - p.left}px`, top: `${r[0].top - p.top - 0.21 * h}px`, width: `${r[2].right - r[0].left}px`, height: `${1.21 * h}px` });
    workSvg.classList.add('is-placed');
  };
  placeWork(); addEventListener('resize', placeWork); addEventListener('load', placeWork);
  if (workLine && !reduce) {
    const go = dotIn(workLine, 3200);
    const wo = new IntersectionObserver(([e]) => { if (e.isIntersecting) { go(); wo.disconnect(); } }, { threshold: 0.25 });
    wo.observe(workSvg.parentElement);
  }

  /* A red dot that glides along a dotted line at a steady pace, behind the section's content, and
     loops. It starts once the section reaches the middle of the screen, and pauses while off screen. */
  const rideLine = (path, host, { from = -20, to = 1150, speed = 135, rest = 1.2, whole = false } = {}) => {
    if (!path || !host || reduce) return;
    const dot = document.createElement('span'); dot.className = 'line-rider'; dot.setAttribute('aria-hidden', 'true'); host.append(dot);
    let table = null, total = 0, started = false, visible = false, raf = 0, last = 0, elapsed = 0;
    const lenAtX = (x) => { let lo = 0, hi = path.getTotalLength(); while (hi - lo > 1) { const mid = (lo + hi) / 2; if (path.getPointAtLength(mid).x < x) lo = mid; else hi = mid; } return hi; };
    /* distances measured on screen, so the speed is the same everywhere along the line */
    const build = () => {
      if (path.ownerSVGElement.getBoundingClientRect().width === 0) { table = null; return; }
      const l0 = whole ? 0 : lenAtX(from), l1 = whole ? path.getTotalLength() : lenAtX(to), m = path.getScreenCTM(), h = host.getBoundingClientRect(), pts = []; let acc = 0, px = 0, py = 0;
      for (let i = 0; i <= 400; i++) { const q = path.getPointAtLength(l0 + (l1 - l0) * i / 400); const x = m.a * q.x + m.c * q.y + m.e - h.left, y = m.b * q.x + m.d * q.y + m.f - h.top; if (i) acc += Math.hypot(x - px, y - py); pts.push([x, y, acc]); px = x; py = y; }
      table = pts; total = acc;
    };
    const posAt = (d) => { let lo = 0, hi = table.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (table[mid][2] < d) lo = mid; else hi = mid; } const [x0, y0, a0] = table[lo], [x1, y1, a1] = table[hi], k = a1 > a0 ? (d - a0) / (a1 - a0) : 0; return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]; };
    const frame = (now) => {
      raf = 0;
      if (!started || !visible) { last = 0; return; }
      if (!table) build();
      if (!table) dot.style.opacity = 0; /* its line is hidden at this window size */
      if (table) {
        elapsed += last ? Math.min(0.25, (now - last) / 1000) : 0;
        const run = total / speed, t = elapsed % (run + rest);
        if (t > run) dot.style.opacity = 0;
        else { const [x, y] = posAt(t * speed); dot.style.opacity = Math.min(1, t / 0.6); dot.style.transform = `translate(${x}px, ${y}px)`; }
      }
      last = now; raf = requestAnimationFrame(frame);
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    new IntersectionObserver(([e]) => { if (e.isIntersecting && !started) { started = true; wake(); } }, { rootMargin: '0px 0px -50% 0px' }).observe(host);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) wake(); }).observe(host);
    new ResizeObserver(() => { table = null; }).observe(host);
  };
  rideLine(document.querySelector('.map-path .map-path__line'), document.querySelector('.doors'));
  rideLine(workLine, workSvg && workSvg.parentElement);
  document.querySelectorAll('.page-line .is-ridden').forEach((p) => rideLine(p, p.ownerSVGElement.parentElement, p.ownerSVGElement.classList.contains('page-line--corner') ? { whole: true } : { from: 0, to: 1000 }));

  if (pools && !reduce) {
    const cuts = [...pools.querySelectorAll('.pools__cuts path')];
    const ember = emberEl;
    const starts = cuts.map((p, n) => dotIn(p, n === 0 ? 2600 : 600, n === 0 ? 0 : 900 + n * 160));
    if (ember) ember.style.opacity = 0;
    const po = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      starts.forEach((go) => go());
      if (ember && wcDot) {
        setTimeout(() => hop(wcDot, ember).then(() => {
          ember.style.opacity = 1;
          ember.animate([{ transform: 'scale(1.25, .8)' }, { transform: 'scale(.92, 1.08)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
        }), 700);
      } else if (ember) ember.animate([{ opacity: 0, transform: 'scale(0)' }, { opacity: 1, transform: 'scale(1.6)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 700, delay: 900 + cuts.length * 160 + 300, fill: 'forwards', easing: 'ease-out' });
      po.disconnect();
    }, { threshold: 0.3 });
    po.observe(pools);
  }

  /* Filters */
  document.querySelectorAll('[data-filters]').forEach((bar) => {
    const target = document.querySelector(bar.dataset.filters);
    const label = document.querySelector('[data-showing]');
    bar.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip'); if (!chip) return;
      bar.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
      const f = chip.dataset.f;
      target.querySelectorAll('[data-kind]').forEach((card) => {
        const show = f === 'all' || card.dataset.kind.split(' ').includes(f);
        if (show && card.hidden) {
          card.hidden = false;
          if (!reduce) card.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 500, easing: 'ease-out' });
        } else if (!show) card.hidden = true;
      });
      if (label) label.textContent = `Showing: ${f === 'all' ? 'All stories' : chip.textContent}`;
    });
  });

  /* Flipbook (The Deceiviest) */
  document.querySelectorAll('.flipbook').forEach((fb) => {
    const pages = [...fb.querySelectorAll('.flip__page')];
    const roles = [...fb.querySelectorAll('.flip__roles li')];
    const count = fb.querySelector('.flip__count');
    let n = 0, t = null;
    const go = (k) => {
      const prev = pages[n];
      n = (k + pages.length) % pages.length;
      pages.forEach((p) => p.classList.remove('is-active', 'is-gone'));
      if (prev !== pages[n]) prev.classList.add('is-gone');
      pages[n].classList.add('is-active');
      const role = Number(pages[n].dataset.role);
      roles.forEach((r, ri) => r.classList.toggle('is-on', ri === role));
      if (count) count.textContent = `${n + 1} / ${pages.length}`;
    };
    const auto = () => { clearInterval(t); if (!reduce) t = setInterval(() => go(n + 1), 3200); };
    fb.querySelector('[data-prev]')?.addEventListener('click', () => { go(n - 1); auto(); });
    fb.querySelector('[data-next]')?.addEventListener('click', () => { go(n + 1); auto(); });
    const vo = new IntersectionObserver(([e]) => { if (e.isIntersecting) auto(); else clearInterval(t); });
    vo.observe(fb);
    go(0);
  });

  /* Lightbox */
  const zoomables = [...document.querySelectorAll('.zoomable')];
  if (zoomables.length) {
    const lb = document.createElement('div');
    lb.className = 'lightbox'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Image viewer');
    lb.innerHTML = '<figure style="margin:0;display:grid;justify-items:center"><img alt=""><figcaption class="lightbox__cap"></figcaption></figure>' +
      '<button class="lightbox__close" aria-label="Close">&#10005;</button><button class="lightbox__prev" aria-label="Previous image">&#8592;</button><button class="lightbox__next" aria-label="Next image">&#8594;</button>';
    document.body.append(lb);
    const img = lb.querySelector('img'), cap = lb.querySelector('.lightbox__cap');
    let cur = 0, last = null;
    const group = (el) => zoomables.filter((z) => z.closest('[data-gallery]') === el.closest('[data-gallery]') && z.getClientRects().length);
    const open = (el) => {
      cur = zoomables.indexOf(el);
      const src = el.dataset.full || el.currentSrc || el.src;
      img.src = src; img.alt = el.alt || '';
      cap.textContent = el.dataset.caption || el.closest('figure')?.querySelector('figcaption')?.textContent || el.alt || '';
      lb.classList.add('is-open'); last = document.activeElement; lb.querySelector('.lightbox__close').focus();
    };
    const step = (d) => { const g = group(zoomables[cur]); const k = g.indexOf(zoomables[cur]); open(g[(k + d + g.length) % g.length]); };
    const close = () => { lb.classList.remove('is-open'); last?.focus(); };
    zoomables.forEach((z) => {
      z.tabIndex = 0; z.setAttribute('role', 'button');
      z.addEventListener('click', () => open(z));
      z.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(z); } });
    });
    lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
    lb.querySelector('.lightbox__close').addEventListener('click', close);
    lb.querySelector('.lightbox__prev').addEventListener('click', () => step(-1));
    lb.querySelector('.lightbox__next').addEventListener('click', () => step(1));
    addEventListener('keydown', (e) => {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
  }

  /* Quote box rings: the box's rounded outline goes into the rings' clip (inside part) and mask (outside part),
     kept in step with the box's size, so the colour changes exactly at its edge. The rings never cross words:
     on narrower boxes they slide right until the outer ring clears the quote, and a ring whose outside part would
     touch nearby words or buttons stops at the box edge at that width (as the rings looked before 12-01). */
  document.querySelectorAll('.quote-panel').forEach((panel) => {
    const svg = panel.querySelector('.quote-panel__rings'); if (!svg || !svg.querySelector('.qp-box')) return;
    const rectsIn = (root, box, pad) => { const out = []; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT) }); for (let n; (n = w.nextNode());) { const rg = document.createRange(); rg.selectNodeContents(n); for (const b of rg.getClientRects()) if (b.width > 1 && b.right > box.left - pad && b.left < box.right + pad && b.bottom > box.top - pad && b.top < box.bottom + pad) out.push(b); } return out; };
    const fit = () => {
      svg.style.right = ''; svg.querySelectorAll('.qp-rings--out circle').forEach((c) => { c.style.display = ''; });
      const p = panel.getBoundingClientRect(); let s = svg.getBoundingClientRect(); if (!s.width) return;
      if (innerWidth > 680) {
        const k0 = s.width / 440, words = rectsIn(panel, p, 0), right = words.length ? Math.max(...words.map((b) => b.right)) : p.left;
        const shift = Math.min(260 * k0 / (440 / 440), Math.max(0, right + 14 - (s.left + (220 - 160) * k0)));
        if (shift > 0) { svg.style.right = (parseFloat(getComputedStyle(svg).right) - shift) + 'px'; s = svg.getBoundingClientRect(); }
      }
      /* the box outline in the rings' own units, read from the drawing's real screen mapping (on phones the drawing
         is narrower than it is tall, so its circles sit lower than a square would put them) */
      const r = parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0, m0 = svg.getScreenCTM(); if (!m0) return;
      svg.querySelectorAll('.qp-box').forEach((b) => { b.setAttribute('x', (p.left - m0.e) / m0.a); b.setAttribute('y', (p.top - m0.f) / m0.d); b.setAttribute('width', p.width / m0.a); b.setAttribute('height', p.height / m0.d); b.setAttribute('rx', r / m0.a); });
      const pad = 8, near = rectsIn(document.querySelector('.main') || document.body, s, pad).concat([...document.querySelectorAll('.main .btn')].map((e) => e.getBoundingClientRect()));
      const inBox = (x, y) => { if (x < p.left || x > p.right || y < p.top || y > p.bottom) return false; const cx = Math.min(Math.max(x, p.left + r), p.right - r), cy = Math.min(Math.max(y, p.top + r), p.bottom - r); return Math.hypot(x - cx, y - cy) <= r; };
      const m = svg.getScreenCTM(); if (!m) return;
      svg.querySelectorAll('.qp-rings--out circle').forEach((c) => {
        const R = +c.getAttribute('r');
        for (let a = 0; a < 360; a += 2) {
          const ux = 220 + R * Math.cos(a * Math.PI / 180), uy = 220 + R * Math.sin(a * Math.PI / 180), x = m.a * ux + m.c * uy + m.e, y = m.b * ux + m.d * uy + m.f;
          if (inBox(x, y)) continue;
          if (near.some((b) => x > b.left - pad && x < b.right + pad && y > b.top - pad && y < b.bottom + pad)) { c.style.display = 'none'; break; }
        }
      });
    };
    let queued = 0; const queue = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; fit(); }); };
    fit(); new ResizeObserver(queue).observe(panel); addEventListener('resize', queue); if (document.fonts) document.fonts.ready.then(fit);
  });

  /* Contact form: posts to the form service set in build.js. The site's code never holds an email address. */
  const form = document.querySelector('#contact-form');
  if (form) {
    const status = form.querySelector('.form-status');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = new FormData(form);
      if (data.get('_gotcha')) return; // honeypot (Formspree also filters it)
      const endpoint = form.dataset.endpoint;
      if (!endpoint) { status.textContent = 'This form isn’t connected yet, so your message wasn’t sent.'; return; }
      /* the email Julie receives: a clear subject, and Formspree uses the sender's email field as the reply-to address */
      data.set('_subject', `Website message: ${data.get('kind') || 'Contact'} from ${data.get('name') || 'a visitor'}`);
      const button = form.querySelector('button[type=submit]');
      if (button) button.disabled = true;
      status.textContent = 'Sending…';
      try {
        const r = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
        if (!r.ok) { let msg = ''; try { const j = await r.json(); msg = (j.errors || []).map((x) => x.message).join(' '); } catch {} throw new Error(msg); }
        form.reset(); status.textContent = 'Thank you. Your note is on its way, and Julie will reply soon.';
      } catch (err) { status.textContent = err.message ? `That didn’t send: ${err.message}` : 'That didn’t send. Please try again in a little while.'; }
      finally { if (button) button.disabled = false; }
    });
  }
})();
