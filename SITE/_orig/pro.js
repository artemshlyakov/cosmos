(() => {
  const root = document.documentElement;
  if (!window.gsap || !window.ScrollTrigger) { root.classList.remove('js'); return; }
  gsap.registerPlugin(ScrollTrigger);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = '(min-width: 981px)';

  /* ---------- smooth scroll (Lenis) synced with ScrollTrigger ---------- */
  let lenis = null;
  if (!reduce && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    const drawer = $('#drawer');
    if (drawer) new MutationObserver(() => (drawer.classList.contains('open') ? lenis.stop() : lenis.start()))
      .observe(drawer, { attributes: true, attributeFilter: ['class'] });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href') === '#') return;
    const t = $(a.getAttribute('href'));
    if (!t) return;
    e.preventDefault();
    const y = a.getAttribute('href') === '#top' ? 0 : t;
    lenis ? lenis.scrollTo(y, { offset: -56, duration: 1.4 }) : t.scrollIntoView({ behavior: 'smooth' });
  });

  /* ---------- text splitting ---------- */
  function splitChars(el) {
    const out = [];
    (function walk(n) {
      [...n.childNodes].forEach(c => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(w => {
            if (!w || /^\s+$/.test(w)) { if (w) frag.append(w); return; }
            const word = document.createElement('span');
            word.className = 'w';
            [...w].forEach(ch => {
              const s = document.createElement('span');
              s.className = 'ch';
              s.textContent = ch;
              word.append(s);
              out.push(s);
            });
            frag.append(word);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1 && c.tagName !== 'BR') walk(c);
      });
    })(el);
    return out;
  }
  function splitWords(el) {
    const out = [];
    (function walk(n) {
      [...n.childNodes].forEach(c => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach(w => {
            if (!w || /^\s+$/.test(w)) { if (w) frag.append(w); return; }
            const s = document.createElement('span');
            s.className = 'sw';
            s.textContent = w;
            frag.append(s);
            out.push(s);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1) walk(c);
      });
    })(el);
    return out;
  }

  /* hero is static: no intro, pin, foam or preloader */
  root.classList.add('ready');
  const pre = $('.pre');
  if (pre) pre.remove();

  /* ---------- scroll progress + dock ---------- */
  gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: .3 } });

  /* ---------- marquee with scroll-velocity boost ---------- */
  const rows = $$('.mq-row');
  const tws = rows.map((r, i) => {
    const tr = $('.mq-track', r);
    return i % 2 ? gsap.fromTo(tr, { xPercent: -50 }, { xPercent: 0, duration: 38, ease: 'none', repeat: -1 })
                 : gsap.to(tr, { xPercent: -50, duration: 38, ease: 'none', repeat: -1 });
  });
  let boost = 0;
  ScrollTrigger.create({ trigger: '.mq', start: 'top bottom', end: 'bottom top', onUpdate: s => { boost = Math.min(Math.abs(s.getVelocity()) / 350, 9); } });
  gsap.ticker.add(() => { boost *= .93; tws.forEach(t => t.timeScale(1 + boost)); });

  /* ---------- statement: words light up on scroll ---------- */
  const words = splitWords($('.statement-text'));
  gsap.set(words, { opacity: .14 });
  gsap.to(words, { opacity: 1, stagger: .12, ease: 'none', scrollTrigger: { trigger: '.statement', start: 'top 72%', end: 'bottom 48%', scrub: true } });

  /* ---------- horizontal services ---------- */
  const mm2 = gsap.matchMedia();
  mm2.add(desktop, () => {
    const sec = $('.services'), track = $('.svc-grid'), view = $('.hs-view');
    const dist = () => Math.max(0, track.scrollWidth - view.clientWidth);
    const tw = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: sec, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: .8, anticipatePin: 1, invalidateOnRefresh: true }
    });
    $$('.svc', track).forEach(c => gsap.fromTo($('img', c), { xPercent: -8 }, {
      xPercent: 8, ease: 'none',
      scrollTrigger: { trigger: c, containerAnimation: tw, start: 'left right', end: 'right left', scrub: true }
    }));
    gsap.to('.hs-bar i', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: sec, start: 'top top', end: () => '+=' + dist(), scrub: true } });
  });

  /* ---------- reveals ---------- */
  $$('.h2').forEach(h => {
    gsap.set(h, { opacity: 0, y: 42, clipPath: 'inset(0 0 100% 0)' });
    ScrollTrigger.create({ trigger: h, start: 'top 88%', once: true,
      onEnter: () => gsap.to(h, { opacity: 1, y: 0, clipPath: 'inset(0 0 -20% 0)', duration: 1, ease: 'power4.out' }) });
  });
  const batch = (sel, vars = {}) => {
    const els = $$(sel);
    if (!els.length) return;
    gsap.set(els, { opacity: 0, y: 56, ...vars.from });
    ScrollTrigger.batch(els, { start: 'top 90%', once: true,
      onEnter: b => gsap.to(b, { opacity: 1, y: 0, scale: 1, duration: .95, stagger: .1, ease: 'power3.out', overwrite: 'auto' }) });
  };
  batch('.sec-head .eyebrow, .sec-head .sec-text, .sec-head .more');
  batch('.hit');
  batch('.calc-main, .calc-sum');
  batch('.step-list li');
  batch('.plan', { from: { scale: .96 } });
  batch('.book-box');
  batch('.faq details');
  batch('.foot-grid > div');
  mm2.add('(max-width: 980px)', () => batch('.svc', { from: { scale: .94 } }));

  /* ---------- steps timeline ---------- */
  gsap.to('.step-line i', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.step-list', start: 'top 78%', end: 'bottom 62%', scrub: true } });
  $$('.step-list li').forEach(li => ScrollTrigger.create({ trigger: li, start: 'top 74%', toggleClass: { targets: li, className: 'on' } }));

  /* ---------- mega wordmark: fit to container width ---------- */
  const mega = $('.mega');
  const fitMega = () => {
    mega.style.fontSize = '100px';
    mega.style.display = 'inline-block';
    const w = mega.scrollWidth, cw = mega.parentElement.clientWidth;
    mega.style.display = '';
    mega.style.fontSize = (100 * cw / w * .985) + 'px';
  };
  fitMega();
  addEventListener('resize', fitMega);
  if (document.fonts) document.fonts.ready.then(() => { fitMega(); ScrollTrigger.refresh(); });
  gsap.from('.mega', { yPercent: 38, opacity: .2, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: true } });

  /* ---------- total pulse ---------- */
  const total = $('#total');
  if (total) new MutationObserver(() => gsap.fromTo(total, { scale: 1.12 }, { scale: 1, duration: .5, ease: 'back.out(3)' }))
    .observe(total, { childList: true, characterData: true, subtree: true });

  /* ---------- pointer-only: cursor ring, magnetic buttons, card tilt ---------- */
  if (matchMedia('(hover:hover) and (pointer:fine)').matches && !reduce) {
    const ring = $('.cur');
    let x = 0, y = 0, tx = 0, ty = 0;
    addEventListener('mousemove', e => { tx = e.clientX; ty = e.clientY; ring.classList.add('vis'); }, { passive: true });
    gsap.ticker.add(() => { x += (tx - x) * .2; y += (ty - y) * .2; ring.style.transform = `translate(${x}px,${y}px)`; });
    document.addEventListener('mouseover', e => ring.classList.toggle('hot', !!e.target.closest('a,button,summary,label,input,select,textarea,.svc,.hit')));

    $$('.btn,.nav-cta,.fab').forEach(b => {
      b.addEventListener('mousemove', e => {
        const r = b.getBoundingClientRect();
        gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * .22, y: (e.clientY - r.top - r.height / 2) * .32, duration: .3, ease: 'power2.out' });
      });
      b.addEventListener('mouseleave', () => gsap.to(b, { x: 0, y: 0, duration: .7, ease: 'elastic.out(1,.4)' }));
    });
    $$('.hit,.plan').forEach(c => {
      c.addEventListener('mousemove', e => {
        const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        gsap.to(c, { rotateX: (py - .5) * -9, rotateY: (px - .5) * 11, y: -6, transformPerspective: 800, duration: .4, ease: 'power2.out', overwrite: 'auto' });
      });
      c.addEventListener('mouseleave', () => gsap.to(c, { rotateX: 0, rotateY: 0, y: 0, duration: .7, ease: 'power3.out', overwrite: 'auto' }));
    });
  }

  addEventListener('load', () => ScrollTrigger.refresh());
})();
