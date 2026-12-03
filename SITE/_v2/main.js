(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const fmt = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';

  /* mobile drawer */
  const drawer = $('#drawer'), burger = $('.burger');
  const setDrawer = open => {
    drawer.classList.toggle('open', open);
    burger.classList.toggle('on', open);
    burger.setAttribute('aria-expanded', open);
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => setDrawer(!drawer.classList.contains('open')));
  drawer.addEventListener('click', e => { if (e.target.closest('a')) setDrawer(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') setDrawer(false); });

  /* calculator: [name, duration label, base price, hours] */
  const services = [
    ['Двухфазная мойка', '1,5 ч', 1500, 1.5], ['Мойка с гидрофобом', '2 ч', 2500, 2],
    ['Чистка дисков', '1–2 ч', 2000, 1.5], ['Полировка кузова', '4–6 ч', 6900, 5],
    ['Полировка в три шага', '2 дня', 14000, 16], ['Полировка фар и стёкол', '2 ч', 3500, 2],
    ['Керамика 9H', '3–6 ч', 8900, 5], ['Бронирование плёнкой', '2 дня', 32500, 16],
    ['Химчистка салона', '2–4 ч', 4500, 3], ['Уход за кожей', '3 ч', 4000, 3],
    ['Мойка двигателя', '1 ч', 2000, 1], ['Тонировка стёкол', '3 ч', 5500, 3]
  ];
  let k = 1, picked = [];
  const opts = $('#opts');
  services.forEach(([n, d], i) => {
    opts.insertAdjacentHTML('beforeend', `<label class="opt"><input type="checkbox" data-i="${i}"><span>${n}<small>${d}</small></span><b></b></label>`);
  });
  function calc() {
    let sum = 0, hrs = 0;
    picked = [];
    opts.querySelectorAll('.opt').forEach(l => {
      const inp = l.querySelector('input'), s = services[+inp.dataset.i], price = s[2] * k;
      l.querySelector('b').textContent = fmt(price);
      if (inp.checked) { sum += price; hrs += s[3]; picked.push(s[0]); }
    });
    $('#total').textContent = fmt(sum);
    $('#cnt').textContent = picked.length;
    $('#hrs').textContent = !picked.length ? '—' : hrs > 12 ? Math.ceil(hrs / 8) + ' дн.' : hrs + ' ч';
  }
  $('#cls').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    $$('#cls button').forEach(x => x.classList.toggle('on', x === b));
    k = +b.dataset.k;
    calc();
  });
  opts.addEventListener('change', calc);
  calc();

  /* booking */
  const days = $('#days'), times = $('#times'), svc = $('#svc'), ph = $('#ph');
  const wd = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  for (let i = 0; i < 10; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    days.insertAdjacentHTML('beforeend', `<button type="button"><small>${i ? wd[d.getDay()] : 'Сегодня'}</small>${d.getDate()}</button>`);
  }
  ['09:00', '11:00', '13:00', '15:00', '17:00', '19:00'].forEach(t => times.insertAdjacentHTML('beforeend', `<button type="button">${t}</button>`));
  [days, times].forEach(g => g.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  }));
  $('#toBook').addEventListener('click', () => {
    if (picked.length) {
      svc.options[0].textContent = 'Набор: ' + picked.join(', ');
      svc.selectedIndex = 0;
    }
  });
  $$('[data-plan]').forEach(a => a.addEventListener('click', () => { svc.value = a.dataset.plan; }));
  const svcMap = { 'Мойка кузова': 'Двухфазная мойка' };
  $$('[data-svc]').forEach(a => a.addEventListener('click', () => { svc.value = svcMap[a.dataset.svc] || a.dataset.svc; }));

  /* phone mask */
  ph.addEventListener('input', () => {
    let d = ph.value.replace(/\D/g, '');
    if (d.startsWith('8')) d = '7' + d.slice(1);
    if (d && !d.startsWith('7')) d = '7' + d;
    d = d.slice(0, 11);
    const p = [d.slice(1, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)];
    ph.value = d ? '+7' + (p[0] ? ' (' + p[0] : '') + (p[0].length === 3 ? ')' : '') + (p[1] ? ' ' + p[1] : '') + (p[2] ? '-' + p[2] : '') + (p[3] ? '-' + p[3] : '') : '';
  });

  /* lead delivery: set ENDPOINT to a webhook / Telegram proxy URL; without it the lead is kept in localStorage */
  const ENDPOINT = '';
  $('#form').addEventListener('submit', async e => {
    e.preventDefault();
    const m = $('#msg'), digits = ph.value.replace(/\D/g, '');
    const day = days.querySelector('.on'), time = times.querySelector('.on');
    const ok = $('#nm').value.trim() && digits.length >= 11 && day && time;
    m.className = 'form-msg' + (ok ? '' : ' err');
    m.textContent = ok ? 'Заявка принята! Администратор перезвонит в течение 15 минут.' : 'Укажите имя, телефон, дату и время.';
    if (!ok) return;
    const lead = { service: svc.value, date: day.textContent.replace('Сегодня', 'сегодня'), time: time.textContent, name: $('#nm').value, phone: ph.value, car: $('#car').value, comment: $('#cm').value, at: new Date().toISOString() };
    try {
      if (ENDPOINT) await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead) });
      else localStorage.setItem('cosmos_leads', JSON.stringify([...(JSON.parse(localStorage.getItem('cosmos_leads') || '[]')), lead]));
    } catch (_) {}
    e.target.reset();
    $$('.chips .on').forEach(b => b.classList.remove('on'));
  });
})();
