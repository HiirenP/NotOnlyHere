import fs from 'node:fs';
import path from 'node:path';

const dir = 'apps/api/test';
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.ts') && f !== 'csrf.ts')) {
  const p = path.join(dir, file);
  let s = fs.readFileSync(p, 'utf8');
  if (!s.includes(".set('Cookie'")) continue;
  if (!s.includes("from './csrf'")) {
    s = s.replace("from 'vitest';", "from 'vitest';\nimport { csrfToken } from './csrf';");
  }
  s = s.replace(/\.set\('Cookie', ([^)]+)\)/g, ".set('Cookie', $1).set('x-csrf-token', csrfToken($1))");
  fs.writeFileSync(p, s);
  console.log('patched', file);
}
