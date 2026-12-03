(() => {
  const $ = s => document.querySelector(s);
  const dock = $('.dock'), drawer = $('#drawer'), hero = $('.hero');
  const burgers = document.querySelectorAll('.burger');

  // sticky dock after the hero nav leaves the screen
  const showAt = () => (matchMedia('(min-width:981px)').matches ? innerHeight * .9 : 260);
  const onScroll = () => dock.classList.toggle('show', window.scrollY > showAt());
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // mobile drawer
  const setDrawer = open => {
    drawer.classList.toggle('open', open);
    burgers.forEach(b => { b.classList.toggle('on', open); b.setAttribute('aria-expanded', open); });
    document.body.style.overflow = open ? 'hidden' : '';
    dock.style.zIndex = open ? 70 : '';
  };
  burgers.forEach(b => b.addEventListener('click', () => setDrawer(!drawer.classList.contains('open'))));
  drawer.addEventListener('click', e => { if (e.target.closest('a')) setDrawer(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') setDrawer(false); });

  // scroll reveal
  const rv = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); rv.unobserve(e.target); }
  }), { threshold: .08 });
  document.querySelectorAll('.rv').forEach(el => rv.observe(el));

  // hero parallax (pointer devices only)
  const car = $('.hero-car'), title = $('.hero-title');
  if (matchMedia('(hover:hover)').matches && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
    hero.addEventListener('mousemove', e => {
      const r = hero.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      car.style.translate = `${x * -22}px ${y * -10}px`;
      title.style.translate = `${x * 12}px ${y * 6}px`;
    });
    hero.addEventListener('mouseleave', () => { car.style.translate = ''; title.style.translate = ''; });
  }

  // phone mask
  const ph = $('#ph');
  ph.addEventListener('input', () => {
    let d = ph.value.replace(/\D/g, '');
    if (d.startsWith('8')) d = '7' + d.slice(1);
    if (d && !d.startsWith('7')) d = '7' + d;
    d = d.slice(0, 11);
    const p = [d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)];
    ph.value = d ? '+7' + (p[0] ? ' (' + p[0] : '') + (p[0].length === 3 ? ')' : '') + (p[1] ? ' ' + p[1] : '') + (p[2] ? '-' + p[2] : '') + (p[3] ? '-' + p[3] : '') : '';
  });

  // lead delivery: set ENDPOINT to a webhook / Telegram proxy URL; without it the lead is kept locally so nothing is lost in the demo
  const ENDPOINT = '';
  $('#form').addEventListener('submit', async () => {
    const day = document.querySelector('#days .on'), time = document.querySelector('#times .on');
    if (!$('#nm').value.trim() || !day || !time) return;
    const lead = { service: $('#svc').value, date: day.textContent.replace('СЕГОДНЯ', 'сегодня'), time: time.textContent, name: $('#nm').value, phone: ph.value, car: $('#car').value, comment: $('#cm').value, at: new Date().toISOString() };
    try {
      if (ENDPOINT) await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead) });
      else localStorage.setItem('cosmos_leads', JSON.stringify([...(JSON.parse(localStorage.getItem('cosmos_leads') || '[]')), lead]));
    } catch (_) {}
  }, true);
})();
