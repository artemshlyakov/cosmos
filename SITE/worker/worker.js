// Cloudflare Worker: приём заявок с сайта и рассылка в Telegram всем, кто написал боту /start.
// Секреты (не хранятся в коде): BOT_TOKEN, WEBHOOK_SECRET. Хранилище подписчиков: KV SUBS.

const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

const cors = (env, req) => {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOW_ORIGIN || '*').split(',').map(s => s.trim());
  const ok = allowed.includes('*') || allowed.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? (allowed.includes('*') ? '*' : origin) : allowed[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin'
  };
};

const tg = (env, method, body) => fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
}).then(r => r.json());

async function subscribers(env) {
  const list = await env.SUBS.list();
  return list.keys.map(k => k.name);
}

async function handleLead(req, env) {
  let d;
  try { d = await req.json(); } catch { return { status: 400, body: { ok: false, error: 'bad json' } }; }
  const phone = String(d.phone || '').replace(/\D/g, '');
  if (!String(d.name || '').trim() || phone.length < 11) return { status: 400, body: { ok: false, error: 'name/phone' } };

  // простейшая защита от спама: один и тот же телефон не чаще раза в 60 секунд
  const key = 'rl:' + phone;
  if (await env.SUBS.get(key)) return { status: 429, body: { ok: false, error: 'too many' } };
  await env.SUBS.put(key, '1', { expirationTtl: 60 });

  const text = [
    '🧼 <b>Новая заявка с сайта COSMOS</b>',
    '',
    `👤 ${esc(d.name)}`,
    `📞 ${esc(d.phone)}`,
    `🛠 ${esc(d.service)}`,
    `📅 ${esc(d.date)} в ${esc(d.time)}`,
    d.car ? `🚗 ${esc(d.car)}` : '',
    d.comment ? `💬 ${esc(d.comment)}` : ''
  ].filter(Boolean).join('\n');

  const ids = (await subscribers(env)).filter(n => !n.startsWith('rl:'));
  const res = await Promise.all(ids.map(async id => {
    const r = await tg(env, 'sendMessage', { chat_id: id, text, parse_mode: 'HTML' });
    if (!r.ok && (r.error_code === 403 || r.error_code === 400)) await env.SUBS.delete(id); // бот заблокирован
    return r.ok;
  }));
  return { status: 200, body: { ok: true, delivered: res.filter(Boolean).length, subscribers: ids.length } };
}

async function handleTelegram(req, env) {
  if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return { status: 403, body: { ok: false } };
  const u = await req.json();
  const m = u.message;
  if (m && m.chat && typeof m.text === 'string') {
    const id = String(m.chat.id);
    if (m.text.startsWith('/start')) {
      await env.SUBS.put(id, m.chat.first_name || m.chat.title || '1');
      await tg(env, 'sendMessage', { chat_id: id, text: 'Готово! Сюда будут приходить заявки с сайта COSMOS. Отписаться: /stop' });
    } else if (m.text.startsWith('/stop')) {
      await env.SUBS.delete(id);
      await tg(env, 'sendMessage', { chat_id: id, text: 'Уведомления отключены. Включить снова: /start' });
    }
  }
  return { status: 200, body: { ok: true } };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const headers = { 'Content-Type': 'application/json', ...cors(env, req) };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (req.method !== 'POST') return new Response(JSON.stringify({ ok: true, service: 'cosmos-leads' }), { headers });
    let out = { status: 404, body: { ok: false } };
    if (url.pathname === '/lead') out = await handleLead(req, env);
    else if (url.pathname === '/tg') out = await handleTelegram(req, env);
    return new Response(JSON.stringify(out.body), { status: out.status, headers });
  }
};
