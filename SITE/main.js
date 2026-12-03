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

  /* calculator — prices from the Yandex Maps listing */
  const packages = [['Экспресс', 400, 600], ['Стандарт', 600, 800], ['LITE', 1500, 1700], ['VIP', 2000, 2800]];
  const addons = [
    ['Мойка колёс', 100], ['Очиститель дисков', 100], ['Очиститель резины', 100], ['Чернение резины', 200],
    ['Мойка ковриков (4 шт.)', 100], ['Удаление битумных пятен', 100], ['Удаление мошек и насекомых', 150], ['Очистка стёкол', 200],
    ['Покрытие воском', 200], ['Гидрофобное покрытие (кварц)', 500], ['Пылесос салона', 300], ['Уборка багажника', 200],
    ['Очиститель пластика салона', 200], ['Полироль пластика салона', 300], ['Очиститель кожи', 300], ['Кондиционер кожи', 200]
  ];
  let k = 0, pkg = 0;
  const pkgBox = $('#pkgs'), opts = $('#opts');
  packages.forEach(([n], i) => pkgBox.insertAdjacentHTML('beforeend',
    `<label class="opt"><input type="radio" name="pkg" value="${i}"${i === 0 ? ' checked' : ''}><span>Комплекс [${n}]</span><b></b></label>`));
  addons.forEach(([n, p], i) => opts.insertAdjacentHTML('beforeend',
    `<label class="opt"><input type="checkbox" data-i="${i}"><span>${n}</span><b>${fmt(p)}</b></label>`));

  let picked = [];
  function calc() {
    let sum = 0;
    picked = [];
    pkgBox.querySelectorAll('.opt').forEach((l, i) => { l.querySelector('b').textContent = fmt(packages[i][1 + k]); });
    sum += packages[pkg][1 + k];
    opts.querySelectorAll('input:checked').forEach(inp => { const a = addons[+inp.dataset.i]; sum += a[1]; picked.push(a[0]); });
    $('#total').textContent = fmt(sum);
    $('#pk').textContent = packages[pkg][0];
    $('#cnt').textContent = picked.length;
  }
  $('#cls').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    $$('#cls button').forEach(x => x.classList.toggle('on', x === b));
    k = +b.dataset.k;
    calc();
  });
  pkgBox.addEventListener('change', e => { pkg = +e.target.value; calc(); });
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
    svc.options[0].textContent = 'Набор: Комплекс [' + packages[pkg][0] + '], ' + (k ? 'кроссовер' : 'легковая') + (picked.length ? ' + ' + picked.join(', ') : '');
    svc.selectedIndex = 0;
    setTimeout(buildDD);
  });
  const svcMap = { 'Комплексная мойка': 'Комплекс [Экспресс]' };
  $$('[data-svc]').forEach(a => a.addEventListener('click', () => { svc.value = svcMap[a.dataset.svc] || a.dataset.svc; setTimeout(buildDD); }));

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

  /* lead delivery (DEMO): straight to the Telegram bot, chats = everyone who pressed /start.
     Paste the bot token below. For production move it to the worker in /worker instead: a token in page code is public. */
  const BOT_TOKEN = '';
  const esc = t => String(t == null ? '' : t).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const api = (m, body) => fetch('https://api.telegram.org/bot' + BOT_TOKEN + '/' + m, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined).then(r => r.json());
  async function chatIds() {
    const ids = new Set(JSON.parse(localStorage.getItem('cosmos_chats') || '[]'));
    try {
      const r = await api('getUpdates?allowed_updates=%5B%22message%22%5D');
      (r.result || []).forEach(u => { const m = u.message; if (m && m.chat && /^\/start/.test(m.text || '')) ids.add(String(m.chat.id)); });
      localStorage.setItem('cosmos_chats', JSON.stringify([...ids]));
    } catch (_) {}
    return [...ids];
  }
  async function notify(lead) {
    if (!BOT_TOKEN) return;
    const text = ['🧼 <b>Новая заявка с сайта COSMOS</b>', '', '👤 ' + esc(lead.name), '📞 ' + esc(lead.phone), '🛠 ' + esc(lead.service),
      '📅 ' + esc(lead.date) + ' в ' + esc(lead.time), lead.car ? '🚗 ' + esc(lead.car) : '', lead.comment ? '💬 ' + esc(lead.comment) : ''].filter(Boolean).join('\n');
    const ids = await chatIds();
    await Promise.all(ids.map(id => api('sendMessage', { chat_id: id, text, parse_mode: 'HTML' }).catch(() => {})));
  }
  $('#form').addEventListener('submit', async e => {
    e.preventDefault();
    const m = $('#msg'), digits = ph.value.replace(/\D/g, '');
    const day = days.querySelector('.on'), time = times.querySelector('.on');
    const ok = $('#nm').value.trim() && digits.length >= 11 && day && time;
    m.className = 'form-msg' + (ok ? '' : ' err');
    m.textContent = ok ? 'Заявка принята! Администратор перезвонит и подтвердит запись.' : 'Укажите имя, телефон, дату и время.';
    if (!ok) return;
    const lead = { service: svc.value, date: day.textContent.replace('Сегодня', 'сегодня'), time: time.textContent, name: $('#nm').value, phone: ph.value, car: $('#car').value, comment: $('#cm').value, at: new Date().toISOString() };
    try { localStorage.setItem('cosmos_leads', JSON.stringify([...(JSON.parse(localStorage.getItem('cosmos_leads') || '[]')), lead])); } catch (_) {}
    notify(lead);
    e.target.reset();
    $$('.chips .on').forEach(b => b.classList.remove('on'));
  });
})();
