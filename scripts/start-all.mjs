import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
if (!fs.existsSync('CRM/node_modules/next/package.json')) {
  console.error('Сначала установите зависимости: cd CRM && npm ci');
  process.exit(1);
}
if (!fs.existsSync('.preview/data/cosmos.db')) {
  const result = spawnSync(process.execPath, ['scripts/prepare-preview.mjs'], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(1);
}
const listening = port => new Promise(resolve => {
  const s = net.connect({ host: '127.0.0.1', port });
  s.once('connect', () => { s.destroy(); resolve(true); });
  s.once('error', () => resolve(false));
});
for (const [name, script, port] of [['site', 'scripts/serve-site.mjs', 8080], ['crm', 'scripts/start-crm.mjs', 3000]]) {
  if (await listening(port)) { console.log(`Порт ${port} уже занят — второй ${name} не запущен.`); continue; }
  const log = fs.openSync(path.join('.preview', `${name}.log`), 'a');
  const child = spawn(process.execPath, [script], { cwd: root, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
  fs.closeSync(log);
  child.unref();
  console.log(`Запускается ${name}, PID ${child.pid}. Лог: .preview/${name}.log`);
}
console.log('Сайт: http://localhost:8080\nCRM: http://localhost:3000\nЛогин и пароль: .preview/access.json');
