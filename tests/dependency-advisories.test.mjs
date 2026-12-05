import assert from 'node:assert/strict';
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
