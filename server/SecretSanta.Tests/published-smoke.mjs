import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const newman = require(process.env.NEWMAN_MODULE || 'newman');
const publishDir = path.resolve(process.argv[2]);
const collection = path.resolve(process.argv[3]);
const workDir = await mkdtemp(path.join(tmpdir(), 'santa-smoke-'));
const password = randomBytes(24).toString('hex');
const port = process.env.SMOKE_PORT || '5088';
const baseUrl = `http://localhost:${port}`;
const appEnv = { ...process.env, Jwt__Key: randomBytes(32).toString('hex'),
    Bootstrap__Login: 'smokeadmin', Bootstrap__Password: password, Demo__Enabled: 'true', Demo__Password: password,
    ConnectionStrings__Santa: `Data Source=${path.join(workDir, 'santa.db')};Default Timeout=5`,
    ASPNETCORE_ENVIRONMENT: 'Production', ASPNETCORE_URLS: baseUrl, URLS: baseUrl };
let child;
function start() {
    child = spawn(path.join(publishDir, process.platform === 'win32' ? 'SecretSanta.Api.exe' : 'SecretSanta.Api'), [],
        { cwd: publishDir, env: appEnv, stdio: 'ignore' });
    child.on('error', () => {});
}
async function stop() {
    if (!child || child.exitCode !== null) return;
    await new Promise(resolve => { child.once('exit', resolve); child.kill(); });
}
async function ready() {
    for (let i = 0; i < 120; i++) {
        if (child.exitCode !== null) throw new Error('Published API exited before startup.');
        try { const r = await fetch(`${baseUrl}/api/reports/games`); if (r.status === 401) return; } catch { }
        await new Promise(resolve => setTimeout(resolve, 250));
    }
    throw new Error('Published API did not become ready.');
}
async function login() {
    const r = await fetch(`${baseUrl}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login: 'smokeadmin', password }) });
    if (r.status !== 200) throw new Error(`Login status ${r.status}`);
    return (await r.json()).accessToken;
}
async function games() {
    const r = await fetch(`${baseUrl}/api/games`, { headers: { Authorization: `Bearer ${await login()}` } });
    if (r.status !== 200) throw new Error(`Games status ${r.status}`);
    return await r.json();
}
try {
    start(); await ready();
    if ((await games()).length !== 3) throw new Error('Demo initialization should create exactly three games.');
    const result = await new Promise((resolve, reject) => newman.run({ collection,
        environment: { values: Object.entries({ baseUrl, adminLogin: 'smokeadmin', adminPassword: password,
            userPassword: password, invalidToken: 'invalid' }).map(([key, value]) => ({ key, value, enabled: true })) },
        reporters: [], timeoutRequest: 15000 }, (err, summary) => err ? reject(err) : resolve(summary)));
    if (result.run.failures.length) {
        for (const f of result.run.failures) console.error(`${f.source.name}: ${f.error.message}`);
        throw new Error(`Postman failures: ${result.run.failures.length}`);
    }
    const before = (await games()).map(g => g.id).sort();
    await stop(); start(); await ready();
    const after = (await games()).map(g => g.id).sort();
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('Restart changed persisted games or duplicated demo data.');
    console.log(JSON.stringify({ requests: result.run.stats.requests.total, assertions: result.run.stats.assertions.total,
        failed: result.run.failures.length, persistedGames: after.length, restart: 'passed' }));
} finally { await stop(); await rm(workDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); }
