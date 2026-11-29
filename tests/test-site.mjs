import { spawn } from 'node:child_process';
import { cp, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));

export async function stageTestSite(name) {
  const project = join(root, '.playwright-fixtures', name);
  await mkdir(project, { recursive: true });
  await Promise.all(['src', 'public', 'package.json', 'postcss.config.mjs', 'next.config.ts', 'tsconfig.json'].map((file) =>
    cp(join(root, file), join(project, file), { recursive: true }),
  ));
  return project;
}

export function runTestSite(project, port, env = {}) {
  if (!port || !/^\d{4,5}$/.test(port)) throw new Error('Pass a localhost port for the test site.');
  const child = spawn(process.execPath, [join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'dev', project, '--hostname', '127.0.0.1', '--port', port], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', SUPABASE_URL: '', SUPABASE_PUBLISHABLE_KEY: '', SUPABASE_SECRET_KEY: '', SUPABASE_REQUIRED: '0', APP_ORIGIN: '', ...env },
    stdio: 'inherit',
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  return child;
}
