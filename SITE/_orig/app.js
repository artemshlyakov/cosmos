(() => {
  const $ = s => document.querySelector(s);
  const fmt = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';

  // counters
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const el = e.target, to = +el.dataset.to, dec = +(el.dataset.dec || 0), suf = el.dataset.suf || '';
    const t0 = performance.now();
    (function step(t) {
      const p = Math.min((t - t0) / 1200, 1), v = to * (1 - Math.pow(1 - p, 3));
      el.textContent = (el.dataset.plain ? Math.round(v) : v.toFixed(dec).replace('.', ',')) + suf;
      if (p < 1) requestAnimationFrame(step);
    })(t0);
  }), { threshold: .6 });
  document.querySelectorAll('[data-to]').forEach(el => io.observe(el));

  // calculator: [name, duration label, base price, hours]
  const services = [
    ['Двухфазная мойка', '1,5 ч', 1500, 1.5], ['Мойка с гидрофобом', '2 ч', 2500, 2],
    ['Чистка дисков', '1–2 ч', 2000, 1.5], ['Полировка кузова', '4–6 ч', 6900, 5],
    ['Полировка в три шага', '2 дня', 14000, 16], ['Полировка фар и стёкол', '2 ч', 3500, 2],
    ['Керамика 9H', '3–6 ч', 8900, 5], ['Броня плёнкой', '2 дня', 32500, 16],
    ['Химчистка салона', '2–4 ч', 4500, 3], ['Уход за кожей', '3 ч', 4000, 3],
    ['Мойка двигателя', '1 ч', 2000, 1], ['Тонировка стёкол', '3 ч', 5500, 3]
  ];
  let k = 1, picked = [];
  const opts = $('#opts');
  services.forEach(([n, d], i) => {
    opts.insertAdjacentHTML('beforeend', `<label class="opt"><input type="checkbox" data-i="${i}"><span>${n}</span><small>${d}</small><b></b></label>`);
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
    document.querySelectorAll('#cls button').forEach(x => x.classList.toggle('on', x === b));
    k = +b.dataset.k;
    calc();
  });
  opts.addEventListener('change', calc);
  calc();

  // booking
  const days = $('#days'), times = $('#times'), svc = $('#svc');
  const wd = ['ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
  for (let i = 0; i < 10; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    days.insertAdjacentHTML('beforeend', `<button type="button"><small>${i ? wd[d.getDay()] : 'СЕГОДНЯ'}</small>${d.getDate()}</button>`);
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
  document.querySelectorAll('[data-plan]').forEach(a => a.addEventListener('click', () => { svc.value = a.dataset.plan; }));
  $('#form').addEventListener('submit', e => {
    e.preventDefault();
    const m = $('#msg'), ph = $('#ph').value.replace(/\D/g, '');
    const ok = $('#nm').value.trim() && ph.length >= 10 && days.querySelector('.on') && times.querySelector('.on');
    m.className = 'form-msg' + (ok ? '' : ' err');
    m.textContent = ok ? 'Заявка принята! Администратор перезвонит в течение 15 минут.' : 'Укажите имя, телефон, дату и время.';
    if (ok) e.target.reset();
  });

  // custom dropdown over the native select
  const dd = document.createElement('div');
  dd.className = 'dd';
  dd.innerHTML = '<button type="button" class="dd-btn" aria-haspopup="listbox" aria-expanded="false"><span></span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><ul class="dd-list" role="listbox"></ul>';
  svc.after(dd);
  svc.classList.add('dd-native');
  const ddBtn = dd.querySelector('.dd-btn'), ddList = dd.querySelector('.dd-list');
  const buildDD = () => {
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
  };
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
  $('#toBook').addEventListener('click', () => setTimeout(buildDD));
  document.querySelectorAll('[data-plan]').forEach(a => a.addEventListener('click', () => setTimeout(buildDD)));
  $('#form').addEventListener('reset', () => setTimeout(buildDD));
  buildDD();
})();
