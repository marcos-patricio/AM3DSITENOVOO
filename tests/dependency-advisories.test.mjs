import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkInstalledDependencies } from '../scripts/check-installed-dependencies.mjs';
import { lockInventory, affectedPackages } from '../scripts/audit-github-advisories.mjs';

const inventory = lockInventory({ packages: {
  '': { name: 'app', version: '1.0.0' },
  'node_modules/undici': { version: '8.14.1', dev: true },
  'node_modules/other/node_modules/undici': { version: '8.14.0' },
  'node_modules/flatted': { version: '3.6.1', dev: true },
  'node_modules/@scope/package': { version: '2.0.0', optional: true },
} });
assert.equal(inventory.length, 4);
assert.equal(inventory.find(p => p.name === '@scope/package').version, '2.0.0');
const advisory = (name, range, patched, extra = {}) => ({ ghsa_id: 'GHSA-test', ...extra, vulnerabilities: [{ package: { name, ecosystem: 'npm' }, vulnerable_version_range: range, patched_versions: patched }] });
let result = affectedPackages([advisory('undici', '>= 8.0.0, < 8.14.1', '8.14.1')], inventory);
assert.equal(result.length, 1); assert.equal(result[0].version, '8.14.0'); assert.equal(result[0].dev, false);
assert.equal(affectedPackages([advisory('undici', '< 6.0.0; 7.0.0 < 7.29.1; 8.0.0 < 8.10.2')], inventory).length, 0);
assert.equal(affectedPackages([advisory('flatted', '≤ 3.4.1', '3.4.2')], inventory).length, 0);
assert.equal(affectedPackages([advisory('flatted', '>= 2.0.2', '3.5.0')], inventory).length, 0);
assert.equal(affectedPackages([advisory('undici', '>= 8.14.1')], inventory).length, 1, 'Sem patch declarado, intervalo aberto continua detectado');
assert.equal(affectedPackages([advisory('undici', 'unknown')], inventory)[0].needsManualReview, true);
assert.equal(affectedPackages([advisory('undici', '*', null, { withdrawn_at: '2026-01-01' })], inventory).length, 0);
assert.equal(affectedPackages([advisory('undici', '*', null, { severity: 'unknown' })], inventory)[0].severity, 'unknown');
assert.equal(affectedPackages([advisory('undici', '*', null, { severity: 'low' })], inventory).length, 2);
assert.throws(() => affectedPackages([{ ghsa_id: 'incomplete' }], inventory), /metadados/);
assert.equal(affectedPackages([advisory('undici', '7.23.0 < 7.28.0; < 8.2.0', '7.28.0; 8.2.0')], [{ name: 'undici', version: '7.30.2' }]).length, 0);
const reintroduced = advisory('undici', '>=8.14.2 <8.15.0');
reintroduced.vulnerabilities[0].first_patched_version = '8.14.1';
assert.equal(affectedPackages([reintroduced], [{ name: 'undici', version: '8.14.2' }]).length, 1);
console.log('Advisories: pacotes aninhados/opcionais, limites corrigidos, faixas de mantenedores e falha fechada para intervalos desconhecidos aprovados.');

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'am3d-dependency-check-'));
const write = (name, value) => { const file = path.join(temporary, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value)); };
write('package-lock.json', { packages: { 'node_modules/undici': { version: '8.14.1' }, 'node_modules/flatted': { version: '3.6.1' } } });
write('node_modules/undici/package.json', { name: 'undici', version: '8.14.1' });
write('node_modules/flatted/package.json', { name: 'flatted', version: '3.6.1' });
assert.equal(checkInstalledDependencies(temporary).matchesLockfile, true);
write('node_modules/parent/package.json', { name: 'parent', version: '1.0.0' });
write('node_modules/parent/node_modules/undici/package.json', { name: 'undici', version: '8.14.0' });
assert.equal(checkInstalledDependencies(temporary).matchesLockfile, false, 'Cópia vulnerável aninhada não pode passar');
write('node_modules/parent/node_modules/undici/package.json', { name: 'undici', version: '8.14.1' });
write('node_modules/.bun/cache/node_modules/flatted/package.json', { name: 'flatted', version: '3.4.4' });
assert.equal(checkInstalledDependencies(temporary).matchesLockfile, false, 'Store isolado Bun também precisa ser inspecionado');
write('node_modules/.bun/cache/node_modules/flatted/package.json', { name: 'flatted', version: '3.6.1' });
assert.equal(checkInstalledDependencies(temporary).matchesLockfile, true);
write('node_modules/undici/package.json', { name: 'undici' });
assert.throws(() => checkInstalledDependencies(temporary), /Metadados/);
const command = path.resolve('scripts/check-installed-dependencies.mjs');
assert.equal(spawnSync(process.execPath, [command], { cwd: temporary }).status, 1);
write('node_modules/undici/package.json', { name: 'undici', version: '8.14.1' });
const success = spawnSync(process.execPath, [command], { cwd: temporary, encoding: 'utf8' });
assert.equal(success.status, 0);
assert.match(success.stdout, /\[AM3DBR installed dependencies\]/);
write('node_modules/.bun/cache/node_modules/flatted/package.json', { name: 'flatted', version: '3.4.4' });
assert.equal(spawnSync(process.execPath, [command], { cwd: temporary }).status, 1, 'Cache divergente deve impedir a compilação');
const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'am3d-dependency-empty-'));
fs.writeFileSync(path.join(empty, 'package-lock.json'), JSON.stringify({ packages: {} }));
fs.mkdirSync(path.join(empty, 'node_modules'));
assert.deepEqual(checkInstalledDependencies(empty).notInstalled, ['undici', 'flatted']);
console.log('Instalação: lock corrigido, cache antigo, dependências aninhadas, store Bun e metadados incompletos verificados sem executar pacotes.');
