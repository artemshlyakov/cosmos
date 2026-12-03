import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const data = path.join(root, '.preview', 'data');
if (!fs.existsSync(path.join(data, 'cosmos.db'))) {
  console.error('Сначала выполните npm run preview:account. Этот запуск использует отдельную копию данных.');
  process.exit(1);
}
const child = spawn(process.execPath, [path.join(root, 'CRM/node_modules/next/dist/bin/next'), 'dev', '--hostname', '127.0.0.1', '--port', '3000'], {
  cwd: path.join(root, 'CRM'), stdio: 'inherit',
  env: { ...process.env, DATA_DIR: data, DATABASE_PATH: path.join(data, 'cosmos.db'), COOKIE_SECURE: 'false', NEXT_TELEMETRY_DISABLED: '1' },
});
child.on('exit', code => process.exit(code ?? 1));
