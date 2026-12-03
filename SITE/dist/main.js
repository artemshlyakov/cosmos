(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const fmt = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const plural = (n, a) => a[(n % 10 === 1 && n % 100 !== 11) ? 0 : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? 1 : 2];

  /* photos cannot be saved or dragged; the page cannot be pinch-zoomed */
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('img,picture,video,.rc,.pl,.ep,.reel,.lounge-ph,.svc,.hero-bg')) e.preventDefault(); });
  document.addEventListener('dragstart', e => { if (e.target.tagName === 'IMG') e.preventDefault(); });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault()));
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.querySelectorAll('img').forEach(i => { i.draggable = false; });

  /* mobile menu */
  const burger = $('#burger'), mm = $('#mm');
  const setMenu = open => { burger.setAttribute('aria-expanded', String(open)); mm.hidden = !open; };
  burger.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  mm.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  /* text decode for mono captions */
  const GLYPHS = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ0123456789';
  function decode(el, dur = 900) {
    const text = el.dataset.text != null ? el.dataset.text : el.textContent; el.dataset.text = text;
    if (reduce) return;
    const t0 = performance.now(), L = text.length;
    const f = t => {
      const k = Math.min(1, (t - t0) / dur); let out = '';
      for (let i = 0; i < L; i++) { const c = text[i]; out += (/[\s·:–—.,]/.test(c) || k >= .25 + .75 * i / L) ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0]; }
      el.textContent = out; if (k < 1) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }

  /* reveal on scroll */
  const targets = $$('.wipe,.sweep,.fade,[data-decode]');
  const show = el => { el.classList.remove('pending'); el.classList.add('in'); if (el.hasAttribute('data-decode')) decode(el); };
  if (!reduce && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    targets.forEach(el => { if (el.getBoundingClientRect().top < innerHeight) show(el); else { if (!el.hasAttribute('data-decode')) el.classList.add('pending'); io.observe(el); } });
  } else targets.forEach(el => el.classList.add('in'));

  /* counters */
  const setCount = (el, v) => { const dec = +(el.dataset.dec || 0); el.textContent = v.toLocaleString('ru-RU', { minimumFractionDigits: dec, maximumFractionDigits: dec }); };
  if ('IntersectionObserver' in window) {
    const cio = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return; cio.unobserve(e.target);
      const el = e.target, to = +el.dataset.count, dec = +(el.dataset.dec || 0);
      if (reduce) { setCount(el, to); return; }
      const t0 = performance.now() + 300, dur = 1600;
      const tick = t => { const k = Math.max(0, Math.min(1, (t - t0) / dur)), v = to * (1 - Math.pow(1 - k, 4)); setCount(el, dec ? v : Math.round(v)); if (k < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }), { threshold: .3 });
    $$('[data-count]').forEach(el => cio.observe(el));
  } else $$('[data-count]').forEach(el => setCount(el, +el.dataset.count));

  /* scroll progress and cursor light */
  const prog = $('#progress'), spot = $('#spot');
  addEventListener('scroll', () => { const h = document.documentElement; prog.style.transform = `scaleX(${h.scrollTop / (h.scrollHeight - h.clientHeight || 1)})`; }, { passive: true });
  if (matchMedia('(hover:hover)').matches && !reduce) {
    let mx = -999, my = -999, q = false;
    addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; if (!q) { q = true; requestAnimationFrame(() => { spot.style.setProperty('--mx', mx + 'px'); spot.style.setProperty('--my', my + 'px'); q = false; }); } }, { passive: true });
  }

  /* hero: looped videos, only the set that fits the screen; paused when out of view */
  const hv = $$('.hv');
  const wide = matchMedia('(min-width:901px)');
  const lite = reduce || (navigator.connection && (navigator.connection.saveData || /(^|-)2g$/.test(navigator.connection.effectiveType || '')));
  const wanted = () => true;
  let heroOn = true, videoReady = false;
  function syncHero() {
    hv.forEach(v => {
      v.muted = true; v.defaultMuted = true;
      if (lite || !videoReady || !wanted(v) || !heroOn) { v.pause(); return; }
      const want = (wide.matches && v.dataset.srcWide) || v.dataset.src;
      if (want && v.getAttribute('src') !== want) v.src = want;
      const p = v.play(); if (p && p.catch) p.catch(() => {});
    });
  }
  if ('IntersectionObserver' in window) new IntersectionObserver(es => { heroOn = es[0].isIntersecting; syncHero(); }, { threshold: 0.05 }).observe($('.hero'));
  if (wide.addEventListener) wide.addEventListener('change', syncHero);
  else if (wide.addListener) wide.addListener(syncHero);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hv.forEach(v => v.pause()); else syncHero(); });
  const startHeroVideo = () => {
    const enable = () => { videoReady = true; syncHero(); };
    if ('requestIdleCallback' in window) requestIdleCallback(enable, { timeout: 2500 });
    else setTimeout(enable, 1600);
  };
  if (document.readyState === 'complete') startHeroVideo();
  else addEventListener('load', startHeroVideo, { once: true });

  /* Video gallery ribbon: arrows, mouse drag, viewer */
  const ribbon = $('#ribbon'), rcs = [...ribbon.children];
  const stepPx = () => rcs[0].getBoundingClientRect().width + 12;
  $('#rbPrev').addEventListener('click', () => ribbon.scrollBy({ left: -stepPx() * 2, behavior: 'smooth' }));
  $('#rbNext').addEventListener('click', () => ribbon.scrollBy({ left: stepPx() * 2, behavior: 'smooth' }));
  let drag = false, dx0 = 0, sl0 = 0, moved = false;
  ribbon.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; drag = true; moved = false; dx0 = e.clientX; sl0 = ribbon.scrollLeft; ribbon.classList.add('drag'); });
  addEventListener('pointermove', e => { if (!drag) return; const d = e.clientX - dx0; if (Math.abs(d) > 5) moved = true; ribbon.scrollLeft = sl0 - d; });
  const endDrag = () => { drag = false; ribbon.classList.remove('drag'); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);

  const lb = $('#lb'), lbImg = $('#lbImg'), lbCap = $('#lbCap');
  let cur = 0;
  const showPhoto = i => {
    cur = (i + rcs.length) % rcs.length;
    const f = rcs[cur];
    const lbFrame = lb.querySelector('.lb-f');
    lbFrame.dataset.id = f.dataset.id;
    lbFrame.toggleAttribute('data-plate', f.hasAttribute('data-plate'));
    lbImg.src = 'img/w/' + f.dataset.id + '-l.webp?v=' + (f.dataset.version || '20261116-stock');
    lbImg.alt = f.querySelector('img').alt;
    lbCap.textContent = f.querySelector('b').textContent + ' · ' + f.querySelector('span').textContent;
  };
  const openLb = i => { showPhoto(i); lb.hidden = false; document.body.style.overflow = 'hidden'; setTimeout(() => lb.classList.add('on'), 20); };
  const closeLb = () => { lb.classList.remove('on'); document.body.style.overflow = ''; setTimeout(() => { lb.hidden = true; lbImg.removeAttribute('src'); }, 250); };
  rcs.forEach((f, i) => {
    f.addEventListener('click', () => { if (!moved) openStories(i); });
    f.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openStories(i); } });
  });
  $('#lbX').addEventListener('click', closeLb);
  $('#lbP').addEventListener('click', () => showPhoto(cur - 1));
  $('#lbN').addEventListener('click', () => showPhoto(cur + 1));
  lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
  addEventListener('keydown', e => {
    if (lb.hidden) return;
    if (e.key === 'Escape') closeLb(); else if (e.key === 'ArrowLeft') showPhoto(cur - 1); else if (e.key === 'ArrowRight') showPhoto(cur + 1);
  });
  let tx = 0;
  lb.addEventListener('touchstart', e => { tx = e.changedTouches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', e => { const d = e.changedTouches[0].clientX - tx; if (Math.abs(d) > 50) showPhoto(cur + (d < 0 ? 1 : -1)); }, { passive: true });

  /* Load gallery videos only when their cards approach the viewport. */
  const storyCards = $$('#ribbon .rc-video');
  const previewVideos = storyCards.map(card => card.querySelector('video'));
  const visiblePreviews = new Set();
  const loadPreview = video => {
    if (video.dataset.loaded) return;
    const source = video.querySelector('source');
    if (!source || !source.dataset || !source.dataset.src) return;
    source.src = source.dataset.src;
    video.dataset.loaded = 'true';
    video.load();
  };
  const syncPreviews = () => {
    previewVideos.forEach(video => {
      const isVisible = visiblePreviews.has(video) && !document.hidden && storyViewer.hidden;
      if (isVisible) {
        loadPreview(video);
        if (video.paused) video.play().catch(() => {});
      }
      else if (!isVisible && !video.paused) video.pause();
    });
  };
  if ('IntersectionObserver' in window) {
    const previewObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => entry.isIntersecting ? visiblePreviews.add(entry.target) : visiblePreviews.delete(entry.target));
      syncPreviews();
    }, { rootMargin: '180px 0px', threshold: 0.15 });
    previewVideos.forEach(video => previewObserver.observe(video));
  } else {
    previewVideos.slice(0, 3).forEach(video => visiblePreviews.add(video));
  }
  document.addEventListener('visibilitychange', syncPreviews);
  const storyViewer = $('#storyViewer'), storyStage = storyViewer.querySelector('.story-stage');
  const storyVideo = $('#storyVideo'), storyBars = $('#storyProgress');
  const storyTitle = $('#storyTitle'), storyNote = $('#storyNote');
  const storyLoading = $('#storyLoading span');
  const storyRetry = $('#storyRetry');
  let storyIndex = 0, storyX = 0, storyLoadTimer = 0;
  syncPreviews();
  const paintStoryProgress = () => {
    const bars = [...storyBars.children];
    bars.forEach((bar, i) => {
      const fill = bar.firstElementChild;
      fill.style.width = i < storyIndex ? '100%' : i > storyIndex ? '0%' : `${storyVideo.duration ? Math.min(100, storyVideo.currentTime / storyVideo.duration * 100) : 0}%`;
    });
  };
  const playStory = i => {
    storyIndex = (i + storyCards.length) % storyCards.length;
    const card = storyCards[storyIndex];
    const cardVideo = card.querySelector('video');
    loadPreview(cardVideo);
    const cardSource = cardVideo.querySelector('source');
    storyTitle.textContent = card.dataset.title;
    storyNote.textContent = card.dataset.note;
    storyVideo.poster = cardVideo.poster;
    storyVideo.preload = 'auto';
    storyStage.classList.remove('error');
    storyStage.classList.add('loading');
    storyLoading.textContent = 'Загружаем видео…';
    storyVideo.pause();
    storyVideo.src = cardSource.src || `video/stories/preview-${card.dataset.video}.mp4?v=20261119-silent-v4`;
    storyVideo.currentTime = 0;
    storyVideo.muted = true;
    storyVideo.defaultMuted = true;
    storyVideo.volume = 0;
    storyStage.classList.remove('paused');
    paintStoryProgress();
    storyVideo.load();
    storyVideo.play().catch(() => storyStage.classList.add('paused'));
    clearTimeout(storyLoadTimer);
    storyLoadTimer = setTimeout(() => {
      if (storyStage.classList.contains('loading')) {
        storyStage.classList.remove('loading');
        storyStage.classList.add('error');
        storyLoading.textContent = 'Загрузка задержалась';
      }
    }, 10000);
  };
  const openStories = i => {
    storyBars.innerHTML = '';
    storyCards.forEach(() => { const bar = document.createElement('span'); bar.append(document.createElement('i')); storyBars.appendChild(bar); });
    previewVideos.forEach(video => video.pause());
    storyViewer.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => storyViewer.classList.add('on'));
    playStory(i);
  };
  const closeStories = () => {
    clearTimeout(storyLoadTimer);
    storyViewer.classList.remove('on');
    storyVideo.pause();
    storyVideo.removeAttribute('src');
    storyVideo.load();
    document.body.style.overflow = '';
    setTimeout(() => { storyViewer.hidden = true; syncPreviews(); }, 220);
  };
  $('#storyClose').addEventListener('click', closeStories);
  $('#storyPrev').addEventListener('click', () => playStory(storyIndex - 1));
  $('#storyNext').addEventListener('click', () => playStory(storyIndex + 1));
  $('#storyPlay').addEventListener('click', () => {
    if (storyVideo.paused) { storyVideo.play().catch(() => {}); storyStage.classList.remove('paused'); }
    else { storyVideo.pause(); storyStage.classList.add('paused'); }
  });
  storyVideo.addEventListener('timeupdate', paintStoryProgress);
  storyVideo.addEventListener('loadeddata', () => { clearTimeout(storyLoadTimer); storyStage.classList.remove('loading'); });
  storyVideo.addEventListener('playing', () => { clearTimeout(storyLoadTimer); storyStage.classList.remove('loading', 'error'); });
  storyVideo.addEventListener('error', () => {
    clearTimeout(storyLoadTimer);
    storyStage.classList.remove('loading');
    storyStage.classList.add('error');
    storyLoading.textContent = 'Видео не удалось загрузить';
  });
  storyRetry.addEventListener('click', () => playStory(storyIndex));
  storyVideo.addEventListener('ended', () => storyIndex === storyCards.length - 1 ? closeStories() : playStory(storyIndex + 1));
  storyVideo.addEventListener('play', () => storyStage.classList.remove('paused'));
  storyViewer.addEventListener('touchstart', e => { storyX = e.changedTouches[0].clientX; }, { passive: true });
  storyViewer.addEventListener('touchend', e => {
    const d = e.changedTouches[0].clientX - storyX;
    if (Math.abs(d) > 75) playStory(storyIndex + (d < 0 ? 1 : -1));
  }, { passive: true });
  addEventListener('keydown', e => {
    if (storyViewer.hidden) return;
    if (e.key === 'Escape') closeStories();
    else if (e.key === 'ArrowLeft') playStory(storyIndex - 1);
    else if (e.key === 'ArrowRight') playStory(storyIndex + 1);
    else if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); $('#storyPlay').click(); }
  });

  /* engine wash: before / after tabs */
  const engPair = $('#engPair');
  $$('#engTabs button').forEach(b => b.addEventListener('click', () => {
    $$('#engTabs button').forEach(x => x.classList.toggle('on', x === b));
    engPair.classList.add('swap');
    setTimeout(() => {
      $('#engBefore').src = 'img/eng/' + b.dataset.e + '-before.webp?v=20261121-mobile-fix-v5';
      $('#engAfter').src = 'img/eng/' + b.dataset.e + '-after.webp?v=20261121-mobile-fix-v5';
      $('#engBefore').alt = b.textContent.trim() + ', двигатель до мойки';
      $('#engAfter').alt = b.textContent.trim() + ', двигатель после мойки';
      engPair.classList.remove('swap');
    }, 260);
  }));

  /* faq: smooth open and close */
  $$('.faq details').forEach(d => {
    const sum = d.querySelector('summary'); let anim = null;
    d.classList.toggle('op', d.open);
    sum.addEventListener('click', e => {
      e.preventDefault();
      const opening = !d.classList.contains('op');
      d.classList.toggle('op', opening);
      if (reduce || !d.animate) { d.open = opening; return; }
      if (anim) anim.cancel();
      const from = d.offsetHeight;
      let to;
      if (opening) { d.open = true; to = d.offsetHeight; }
      else { d.open = false; to = d.offsetHeight; d.open = true; }
      d.style.overflow = 'hidden';
      anim = d.animate({ height: [from + 'px', to + 'px'] }, { duration: 480, easing: 'cubic-bezier(.2,.7,.1,1)' });
      anim.onfinish = () => { d.open = opening; d.style.overflow = ''; anim = null; };
    });
  });

  /* marquee: service name, on hover its price */
  const MQ = [['Комплексная мойка', 'от 420 ₽', 'Комплексная мойка'], ['Химчистка салона', 'от 1 260 ₽', 'Комплекс салон'], ['Полировка', 'от 1 890 ₽', 'Полировка'], ['Мойка двигателя', 'от 740 ₽', 'Мойка двигателя'], ['Комплекс VIP', 'от 2 100 ₽', 'Комплекс [VIP]'], ['Воск', 'от 250 ₽', 'Нанесение воска']];
  const mqHTML = hidden => MQ.map(([n, p, v]) => `<a class="mq" href="#booking" data-svc="${v}"${hidden ? ' aria-hidden="true" tabindex="-1"' : ''}><span class="mq-box"><span class="mq-in"><span>${n}</span><span class="p">${p}</span></span></span></a>`).join('');
  $('#mqTrack').innerHTML = mqHTML(false) + mqHTML(true) + mqHTML(true) + mqHTML(true);

  /* prices: price list from the studio. Every wash package has two prices per body type
     (first / second column of the price list). Rename TIERS once the meaning is confirmed. */
  const TIERS = ['Базовый', 'Повышенный'];
  const packages = ['Экспресс', 'Стандарт', 'LITE', 'VIP'];
  const cats = [
    { n: 'Седан, хэтчбек', d: 'sedan', w: [[420, 630], [650, 930], [1575, 1740], [2100, 2940]], x: [1260, 740, 2520, 1890], q: 800 },
    { n: 'Универсал, бизнес, кроссовер', d: 'wagon', w: [[525, 788], [788, 1103], [1890, 2100], [2625, 3675]], x: [1575, 925, 3150, 2363], q: 1100 },
    { n: 'Джип', d: 'suv', w: [[683, 1025], [1050, 1575], [2310, 2625], [3150, 4200]], x: [1890, 1260, 3990, 3150], q: 1100 },
    { n: 'Минивэн', d: 'van', w: [[788, 1183], [1260, 1890], [2520, 3940], [3675, 5040]], x: [2363, 1575, 4725, 3990], q: 1100 },
    { n: 'Коммерческий', d: 'cargo', w: [[840, 1260], [1365, 2048], [2730, 3203], [4200, 5775]], x: [2835, 1890, 5250, 4410], q: 1100 }
  ];
  const extraNames = ['Комплекс салон', 'Мойка двигателя', 'Полировка', 'Нанесение воска'];
  const icons = {
    sedan: 'M5 24v-5c0-2 1-3 4-4l11-2 8-6h20l11 7 9 2c3 1 5 2 5 4v4M23 11l6 4h22M45 9v6',
    wagon: 'M5 24v-5c0-2 1-3 4-4l10-2 7-6h30l5 6 6 2c3 1 5 2 5 4v5M26 9l3 6h35M44 9v6',
    suv: 'M5 24v-6c0-2 1-3 3-4l5-1 5-7h34l4 7h10c3 1 5 2 5 5v6M23 14h40M43 7v7',
    van: 'M5 24v-6c0-2 1-3 4-4l8-2 10-7h28l12 9 7 1c3 1 4 2 4 5v4M27 14h42M47 7v7M62 14v-3',
    cargo: 'M5 24V8h44v6h14l9 6v4M49 14v10M13 12h28'
  };
  const wheels = '<circle cx="20" cy="25" r="4.5"/><circle cx="60" cy="25" r="4.5"/>';
  const iconSvg = d => `<svg viewBox="0 0 80 32" aria-hidden="true"><path d="${icons[d]}"/>${wheels}</svg>`;
  const addons = [
    ['Мойка колёс', 150, '1 колесо'], ['Очиститель резины', 150, '1 колесо'], ['Покрытие воском', 250], ['Очиститель дисков', 150, '1 колесо'],
    ['Очиститель кожи', 400], ['Кондиционер кожи', 300], ['Удаление битумных пятен', 300, 'с одной кузовной детали'], ['Чернение резины', 300],
    ['Удаление мошек и насекомых', 250], ['Очистка стёкол', 300], ['Пылесос салона', 400], ['Очиститель пластика салона', 300],
    ['Полироль пластика салона', 400], ['Уборка багажника', 300], ['Коврики (4 штуки)', 150], ['Гидрофобное покрытие (кварц)', 'q'],
    ['Очистка стёкол от водного камня', 600]
  ];
  const rub = n => Math.round(n).toLocaleString('ru-RU');

  /* price cards */
  $('#catGrid').innerHTML = cats.map(c => `<article class="cat"><header>${iconSvg(c.d)}<h4>${c.n}</h4></header>
    <ul>${c.w.map((p, i) => `<li><span>${packages[i]}</span><b>${rub(p[0])} <i>|</i> ${rub(p[1])}</b></li>`).join('')}</ul>
    <ul class="cat-x">${c.x.map((p, i) => `<li><span>${extraNames[i]}</span><b>${rub(p)}</b></li>`).join('')}</ul></article>`).join('');
  $('#addonList').innerHTML = addons.map(([n, p, note]) => `<li><span>${n}${note ? ` <small>[${note}]</small>` : ''}</span><b>${p === 'q' ? '800 <i>|</i> 1 100' : rub(p)} ₽</b></li>`).join('')
    + '<li class="addon-note"><span>Кварц: 800 ₽ — седаны, 1 100 ₽ — остальные кузова</span></li>';

  /* calculator */
  let k = 0, t = 0, pkg = 0;
  const pkgBox = $('#pkgs'), opts = $('#opts'), clsBox = $('#cls'), tierBox = $('#tier');
  clsBox.innerHTML = cats.map((c, i) => `<button type="button"${i === 0 ? ' class="on"' : ''} data-k="${i}">${iconSvg(c.d)}<b>${c.n}</b></button>`).join('');
  tierBox.innerHTML = TIERS.map((n, i) => `<button type="button"${i === 0 ? ' class="on"' : ''} data-t="${i}"><b>${n}</b></button>`).join('');
  packages.forEach((n, i) => pkgBox.insertAdjacentHTML('beforeend',
    `<label class="opt"><input type="radio" name="pkg" value="${i}"${i === 0 ? ' checked' : ''}><span>Комплекс [${n}]</span><b></b></label>`));
  const items = () => [...cats[k].x.map((p, i) => [extraNames[i], p]), ...addons.map(([n, p, note]) => [n + (note ? ' [' + note + ']' : ''), p === 'q' ? cats[k].q : p])];
  let picked = [], checked = new Set();
  function renderOpts() {
    opts.innerHTML = items().map(([n, p], i) =>
      `<label class="opt"><input type="checkbox" data-i="${i}"${checked.has(n) ? ' checked' : ''}><span>${n}</span><b>${fmt(p)}</b></label>`).join('');
  }
  /* the total rolls to the new value instead of jumping */
  let shown = null, totalAnim = 0;
  function setTotal(to) {
    const el = $('#total');
    const bar = $('#barTotal');
    const put = v => { el.textContent = fmt(v); bar.textContent = fmt(v); };
    if (shown === null || reduce) { shown = to; put(to); return; }
    cancelAnimationFrame(totalAnim);
    const from = shown, t0 = performance.now(), dur = 750;
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    const tick = t => {
      const k = Math.min(1, (t - t0) / dur);
      shown = from + (to - from) * (1 - Math.pow(1 - k, 3));
      put(k < 1 ? shown : to);
      if (k < 1) totalAnim = requestAnimationFrame(tick); else shown = to;
    };
    totalAnim = requestAnimationFrame(tick);
  }
  function calc() {
    picked = [];
    pkgBox.querySelectorAll('.opt').forEach((l, i) => { l.querySelector('b').textContent = fmt(cats[k].w[i][t]); });
    let sum = cats[k].w[pkg][t];
    const list = items();
    opts.querySelectorAll('input:checked').forEach(inp => { const a = list[+inp.dataset.i]; sum += a[1]; picked.push(a[0]); });
    setTotal(sum);
    $('#pk').textContent = packages[pkg];
    $('#cnt').textContent = picked.length;
  }
  clsBox.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    $$('#cls button').forEach(x => x.classList.toggle('on', x === b));
    k = +b.dataset.k;
    checked = new Set(picked.filter(n => items().some(i => i[0] === n)));
    renderOpts(); calc();
  });
  tierBox.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    $$('#tier button').forEach(x => x.classList.toggle('on', x === b));
    t = +b.dataset.t;
    calc();
  });
  pkgBox.addEventListener('change', e => { pkg = +e.target.value; calc(); });
  opts.addEventListener('change', e => { const n = items()[+e.target.dataset.i][0]; e.target.checked ? checked.add(n) : checked.delete(n); calc(); });
  renderOpts();
  calc();

  /* floating total on small screens: visible while the calculator is on screen but its own summary is not */
  const bar = $('#calcBar');
  if (bar && 'IntersectionObserver' in window) {
    let inCalc = false, inSum = false;
    const upd = () => document.body.classList.toggle('has-bar', inCalc && !inSum);
    new IntersectionObserver(es => { inCalc = es[0].isIntersecting; upd(); }, { threshold: 0.05 }).observe($('#calc'));
    new IntersectionObserver(es => { inSum = es[0].isIntersecting; upd(); }, { threshold: 0.3 }).observe($('.calc-sum'));
    $('#barBook').addEventListener('click', () => $('#toBook').click());
  }

  /* booking: free time slots come from the CRM, taken times are not offered */
  const days = $('#days'), times = $('#times'), svc = $('#svc'), ph = $('#ph');
  const wd = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = (local && new URLSearchParams(location.search).get('api')) || '/api/public';
  let slots = [];            // [{date, slots:[{time, free}]}]
  let pickedDate = null, pickedTime = null;
  let lastTotal = 0;

  function renderDays() {
    days.innerHTML = '';
    const today = slots[0] && slots[0].date;
    slots.forEach(d => {
      const [y, m, dd] = d.date.split('-').map(Number);
      const wdn = wd[new Date(Date.UTC(y, m - 1, dd, 12)).getUTCDay()];
      const has = d.slots.some(s => s.free > 0);
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.date = d.date;
      b.disabled = !has;
      b.innerHTML = `<small>${d.date === today ? 'Сегодня' : wdn}</small>${dd}`;
      if (d.date === pickedDate) b.classList.add('on');
      days.append(b);
    });
  }
  function renderTimes() {
    times.innerHTML = '';
    const d = slots.find(x => x.date === pickedDate);
    if (!d) { times.innerHTML = '<p class="bk-state">Сначала выберите дату</p>'; return; }
    const free = d.slots.filter(s => s.free > 0);
    if (!free.length) { times.innerHTML = '<p class="bk-state">На этот день свободного времени нет</p>'; return; }
    d.slots.forEach(s => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.time = s.time;
      b.disabled = s.free <= 0;
      b.textContent = s.time;
      if (s.time === pickedTime && s.free > 0) b.classList.add('on');
      times.append(b);
    });
  }
  function setSlots(list) {
    slots = list;
    if (!slots.some(d => d.date === pickedDate && d.slots.some(s => s.free > 0))) { pickedDate = null; pickedTime = null; }
    const d = slots.find(x => x.date === pickedDate);
    if (!d || !d.slots.some(s => s.time === pickedTime && s.free > 0)) pickedTime = null;
    if (!pickedDate) { const first = slots.find(x => x.slots.some(s => s.free > 0)); pickedDate = first ? first.date : null; }
    renderDays(); renderTimes(); liveNote();
  }
  function liveNote() {
    const el = $('#liveTxt'); if (!el || !slots.length) return;
    const free = slots[0].slots.filter(x => x.free > 0).length;
    el.textContent = free ? 'Сегодня свободно ' + free + ' ' + plural(free, ['окно', 'окна', 'окон']) : 'На сегодня мест нет, запишитесь на завтра';
  }
  async function loadSlots() {
    days.innerHTML = '<p class="bk-state">Загружаем свободное время…</p>';
    times.innerHTML = '';
    try {
      const r = await fetch(API + '/slots', { cache: 'no-store' });
      const j = await r.json();
      if (!j.ok) throw new Error('slots');
      setSlots(j.days);
    } catch (_) {
      days.innerHTML = '<p class="bk-state">Не удалось загрузить время. Позвоните нам: <a href="tel:+79092759099">+7 (909) 275-90-99</a></p>';
    }
  }
  days.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    pickedDate = b.dataset.date; pickedTime = null;
    renderDays(); renderTimes();
  });
  times.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    pickedTime = b.dataset.time;
    renderTimes();
  });
  loadSlots();
  $('#toBook').addEventListener('click', () => {
    svc.options[0].textContent = 'Набор: Комплекс [' + packages[pkg] + '], ' + cats[k].n.toLowerCase() + ', тариф «' + TIERS[t] + '»' + (picked.length ? ' + ' + picked.join(', ') : '');
    svc.selectedIndex = 0;
    lastTotal = (cats[k].w[pkg][t] || 0) + picked.reduce((s, n) => s + (items().find(i => i[0] === n) || [0, 0])[1], 0);
    setTimeout(buildDD);
  });
  const svcMap = { 'Комплексная мойка': 'Комплекс [Экспресс]' };
  $$('[data-svc]').forEach(a => a.addEventListener('click', () => {
    const v = svcMap[a.dataset.svc] || a.dataset.svc;
    if ([...svc.options].some(o => o.textContent === v)) svc.value = v;
    lastTotal = 0;
    setTimeout(buildDD);
  }));

  /* custom dropdown over the native select */
  const dd = document.createElement('div');
  dd.className = 'dd';
  dd.innerHTML = '<button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span></span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><ul class="dd-list" role="listbox"></ul>';
  svc.after(dd);
  svc.classList.add('dd-native');
  const ddBtn = dd.querySelector('.dd-btn'), ddList = dd.querySelector('.dd-list');
  function buildDD() {
    ddList.innerHTML = '';
    [...svc.options].forEach((o, i) => {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.dataset.i = i;
      li.textContent = o.textContent;
      if (i === svc.selectedIndex) li.classList.add('on');
      ddList.append(li);
    });
    ddBtn.firstElementChild.textContent = svc.options[svc.selectedIndex].textContent;
  }
  const setDD = open => { dd.classList.toggle('open', open); ddBtn.setAttribute('aria-expanded', open); };
  ddBtn.addEventListener('click', () => setDD(!dd.classList.contains('open')));
  ddList.addEventListener('click', e => {
    const li = e.target.closest('li');
    if (!li) return;
    svc.selectedIndex = +li.dataset.i;
    buildDD(); setDD(false);
  });
  document.addEventListener('click', e => { if (!dd.contains(e.target)) setDD(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') setDD(false); });
  $('#form').addEventListener('reset', () => setTimeout(buildDD));
  buildDD();

  /* phone mask */
  ph.addEventListener('input', () => {
    let d = ph.value.replace(/\D/g, '');
    if (d.startsWith('8')) d = '7' + d.slice(1);
    if (d && !d.startsWith('7')) d = '7' + d;
    d = d.slice(0, 11);
    const p = [d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)];
    ph.value = d ? '+7' + (p[0] ? ' (' + p[0] : '') + (p[0].length === 3 ? ')' : '') + (p[1] ? ' ' + p[1] : '') + (p[2] ? '-' + p[2] : '') + (p[3] ? '-' + p[3] : '') : '';
  });

  /* window after a successful booking: what happens next and a call button */
  const done = $('#done'), doneCall = done.querySelector('.done-call');
  let doneBack = null;
  /* the client can ask for a reminder: if nobody calls within 10 minutes, the CRM sends a push with our number */
  let doneCode = '', doneToken = '';
  const remind = $('#doneRemind'), remindBtn = $('#remindBtn'), remindMsg = $('#remindMsg');
  const REMIND_TEXT = 'Через 10 минут без звонка пришлём уведомление с номером для подтверждения записи.';
  const iosBrowser = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator.standalone === true || matchMedia('(display-mode: standalone)').matches);
  const canRemind = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !iosBrowser && Notification.permission !== 'denied';
  const keyBytes = b64 => { const raw = atob((b64 + '='.repeat((4 - b64.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, c => c.charCodeAt(0)); };
  remindBtn.addEventListener('click', async () => {
    remindBtn.disabled = true;
    try {
      const p = await Notification.requestPermission();
      if (p !== 'granted') { remindMsg.textContent = 'Уведомления выключены в браузере. Если мы не позвоним, наберите нас сами.'; return; }
      const reg = await navigator.serviceWorker.register('/sw.js?v=20261116-perf');
      await navigator.serviceWorker.ready;
      const k = await (await fetch(API + '/push-key', { cache: 'no-store' })).json();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(k.publicKey) });
      const j = sub.toJSON();
      const r = await fetch(API + '/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: doneCode, token: doneToken, subscription: { endpoint: j.endpoint, keys: j.keys } }) });
      if (!r.ok) throw new Error('save');
      remindBtn.hidden = true;
      remindMsg.textContent = 'Готово. Если мы не перезвоним за 10 минут, пришлём уведомление с номером.';
      remindMsg.classList.add('ok');
    } catch (_) {
      remindMsg.textContent = 'Не удалось включить напоминание. Если мы не позвоним, наберите нас сами.';
    } finally { remindBtn.disabled = false; }
  });

  function showDone(code, token, date, time) {
    doneCode = code; doneToken = token || '';
    remind.hidden = !canRemind;
    remindBtn.hidden = false; remindMsg.textContent = REMIND_TEXT; remindMsg.classList.remove('ok');
    const [y, mo, d] = date.split('-').map(Number);
    const when = new Date(Date.UTC(y, mo - 1, d, 12)).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'UTC' });
    $('#doneCode').textContent = code;
    $('#doneWhen').textContent = 'Ждём вас: ' + when + ', ' + time;
    doneBack = document.activeElement;
    done.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => { done.classList.add('on'); doneCall.focus({ preventScroll: true }); }, 30);
  }
  function hideDone() {
    done.classList.remove('on');
    document.body.style.overflow = '';
    setTimeout(() => { done.hidden = true; if (doneBack && doneBack.focus) doneBack.focus({ preventScroll: true }); }, 250);
  }
  $('#doneClose').addEventListener('click', hideDone);
  done.addEventListener('click', e => { if (e.target === done) hideDone(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !done.hidden) hideDone(); });

  /* submit: the booking goes to the CRM through our own server. No keys or tokens live on this page. */
  const form = $('#form');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const m = $('#msg'), btn = form.querySelector('button[type=submit]');
    const digits = ph.value.replace(/\D/g, '');
    const name = $('#nm').value.trim();
    const privacyConsent = $('#pdConsent');
    const say = (t, err) => { m.className = 'form-msg' + (err ? ' err' : ''); m.textContent = t; };
    if (!name || digits.length < 11 || !pickedDate || !pickedTime) { say('Укажите имя, телефон, дату и время.', true); return; }
    if (!privacyConsent.checked) { say('Чтобы отправить запись, подтвердите согласие на обработку персональных данных.', true); privacyConsent.focus(); return; }
    btn.disabled = true; say('Отправляем…', false);
    const sel = svc.options[svc.selectedIndex].textContent;
    const body = {
      name, phone: ph.value, car: $('#car').value.trim(), comment: $('#cm').value.trim(),
      summary: sel, total: svc.selectedIndex === 0 ? lastTotal : 0, date: pickedDate, time: pickedTime,
      privacyConsent: true, consentVersion: '2026-11-14',
      website: (form.querySelector('[name=website]') || {}).value || ''
    };
    try {
      const r = await fetch(API + '/bookings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (j.ok) {
        say('', false);
        showDone(j.code, j.token, pickedDate, pickedTime);
        form.reset(); pickedTime = null;
        $$('#days .on,#times .on').forEach(b => b.classList.remove('on'));
        buildDD(); loadSlots();
      } else if (j.error === 'slot_taken') {
        say(j.message || 'Это время только что заняли. Выберите другое.', true);
        if (j.days) setSlots(j.days); else loadSlots();
      } else {
        say(j.message || 'Не удалось отправить запись. Позвоните нам: +7 (909) 275-90-99.', true);
      }
    } catch (_) {
      say('Нет связи с сервером. Позвоните нам: +7 (909) 275-90-99.', true);
    } finally {
      btn.disabled = false;
    }
  });
})();


