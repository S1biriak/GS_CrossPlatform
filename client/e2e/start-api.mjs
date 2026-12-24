import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
const dir = resolve('.e2e-data');
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
const credentials = {
  login: 'e2e_admin',
  password: randomBytes(24).toString('base64url'),
  userPassword: randomBytes(24).toString('base64url'),
};
writeFileSync(resolve(dir, 'credentials.json'), JSON.stringify(credentials), { mode: 0o600 });
const child = spawn(
  process.env.DOTNET_BIN || 'dotnet',
  [
    'run',
    '--project',
    '../server/SecretSanta.Api',
    '--no-launch-profile',
    '--urls',
    'http://127.0.0.1:58866',
  ],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development',
      ConnectionStrings__Santa: `Data Source=${resolve(dir, 'santa.db')};Default Timeout=5`,
      Jwt__Key: randomBytes(48).toString('base64url'),
      Bootstrap__Login: credentials.login,
      Bootstrap__Password: credentials.password,
      Demo__Enabled: 'false',
    },
  },
);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 1));
