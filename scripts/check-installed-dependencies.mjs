import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const targets = ['undici', 'flatted'];

/** Read actual package metadata, including nested/Bun installs, without loading package code. */
export function checkInstalledDependencies(directory = process.cwd()) {
  const lock = JSON.parse(fs.readFileSync(path.join(directory, 'package-lock.json'), 'utf8'));
  if (!lock.packages || typeof lock.packages !== 'object') throw Error('Lockfile npm incompatível com a verificação.');
  const expected = Object.fromEntries(targets.map(name => [name, new Set()]));
  const installed = Object.fromEntries(targets.map(name => [name, new Set()]));
  for (const [location, metadata] of Object.entries(lock.packages)) {
    if (!location.includes('node_modules/')) continue;
    const name = metadata.name || location.slice(location.lastIndexOf('node_modules/') + 13);
    if (targets.includes(name)) expected[name].add(metadata.version);
  }
  const modulesRoot = fs.realpathSync(path.join(directory, 'node_modules'));
  const visited = new Set();
  const modulesVisited = new Set();
  const inside = location => {
    const real = fs.realpathSync(location), relative = path.relative(modulesRoot, real);
    if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) throw Error('Instalação vinculada fora de node_modules: verificação interrompida.');
    return real;
  };
  const entries = location => {
    try { return fs.readdirSync(inside(location), { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT') return []; throw error; }
  };
  function inspectPackage(location, folderName) {
    const real = inside(location);
    if (visited.has(real)) return;
    visited.add(real);
    if (visited.size > 10000) throw Error('Instalação excessivamente complexa: verificação interrompida.');
    const metadata = JSON.parse(fs.readFileSync(path.join(real, 'package.json'), 'utf8'));
    const name = metadata.name || folderName;
    if (targets.includes(name) || targets.includes(folderName)) {
      if (name !== folderName || typeof metadata.version !== 'string' || metadata.version.length > 128 || !/^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?(?:\+[0-9a-z.-]+)?$/i.test(metadata.version)) throw Error('Metadados inválidos nas dependências verificadas.');
      installed[name].add(metadata.version);
    }
    inspectModules(path.join(real, 'node_modules'));
  }
  function inspectModules(location) {
    let real;
    try { real = inside(location); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
    if (modulesVisited.has(real)) return;
    modulesVisited.add(real);
    for (const entry of entries(location)) {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
      const member = path.join(location, entry.name);
      if (entry.name === '.bun') {
        for (const cached of entries(member)) if (cached.isDirectory() || cached.isSymbolicLink()) inspectModules(path.join(member, cached.name, 'node_modules'));
      } else if (entry.name.startsWith('@')) {
        for (const scoped of entries(member)) if (scoped.isDirectory() || scoped.isSymbolicLink()) inspectPackage(path.join(member, scoped.name), `${entry.name}/${scoped.name}`);
      } else if (!entry.name.startsWith('.')) inspectPackage(member, entry.name);
    }
  }
  inspectModules(modulesRoot);
  const mismatches = targets.flatMap(name => [...installed[name]].filter(version => !expected[name].has(version)).map(version => ({ name, version })));
  return {
    expected: Object.fromEntries(targets.map(name => [name, [...expected[name]].sort()])),
    installed: Object.fromEntries(targets.map(name => [name, [...installed[name]].sort()])),
    notInstalled: targets.filter(name => installed[name].size === 0),
    matchesLockfile: mismatches.length === 0,
    mismatches,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = checkInstalledDependencies();
    console.info('[AM3DBR installed dependencies]', JSON.stringify(result));
    if (!result.matchesLockfile) { console.error('Dependência instalada diverge do lockfile auditado. Instalação limpa necessária antes de compilar.'); process.exitCode = 1; }
  } catch { console.error('[AM3DBR installed dependencies] Não foi possível verificar a instalação; compilação bloqueada.'); process.exitCode = 1; }
}
