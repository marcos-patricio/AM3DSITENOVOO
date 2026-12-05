import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

export function lockInventory(lock) {
  const entries = new Map();
  for (const [location, item] of Object.entries(lock.packages || {})) {
    if (!location || !item.version || !location.includes('node_modules/')) continue;
    const name = item.name || location.slice(location.lastIndexOf('node_modules/') + 13);
    const key = `${name}@${item.version}`;
    const existing = entries.get(key);
    if (existing) { existing.paths.push(location); existing.dev = existing.dev && Boolean(item.dev); }
    else entries.set(key, { name, version: item.version, dev: Boolean(item.dev), paths: [location] });
  }
  return [...entries.values()];
}

export function affectedPackages(advisories, inventory) {
  const findings = [];
  for (const advisory of advisories) {
    if (advisory.withdrawn_at) continue;
    if (!Array.isArray(advisory.vulnerabilities) || !advisory.vulnerabilities.length) throw Error(`Aviso sem metadados suficientes: ${advisory.ghsa_id}`);
    for (const vulnerability of advisory.vulnerabilities || []) {
      if (vulnerability.package?.ecosystem !== 'npm') continue;
      const installed = inventory.filter(p => p.name === vulnerability.package.name);
      if (!installed.length) continue;
      const raw = vulnerability.vulnerable_version_range;
      const normalized = typeof raw === 'string' ? raw.replace(/≤|=</g, '<=').replace(/≥/g, '>=').replace(/,/g, ' ').replace(/;/g, ' || ').replace(/(^|\|\|\s*)(v?\d+\.\d+\.\d+)\s+(?=[<>])/g, '$1>=$2 ') : '';
      const range = normalized ? semver.validRange(normalized) : null;
      const patch = vulnerability.first_patched_version || vulnerability.patched_versions || null;
      for (const item of installed) {
        // Maintainer records sometimes omit an upper bound or list multiple
        // release lines in prose. Honor their explicit patch for the same major
        // line. Global first_patched_version records keep their exact ranges,
        // which may describe a later reintroduction of the vulnerability.
        const patches = typeof vulnerability.patched_versions === 'string' ? vulnerability.patched_versions.split(/[;,]/).map(v => semver.valid(v.trim())).filter(Boolean) : [];
        const fixed = semver.rsort(patches.filter(v => semver.major(v) === semver.major(item.version)))[0];
        if (range && fixed && semver.gte(item.version, fixed)) continue;
        if (!range || semver.satisfies(item.version, range, { includePrerelease: true })) {
          findings.push({ ghsa: advisory.ghsa_id, severity: advisory.severity || 'unknown', url: advisory.html_url, summary: advisory.summary, package: item.name, version: item.version, dev: item.dev, paths: item.paths, range: raw || null, patched: patch, needsManualReview: !range });
        }
      }
    }
  }
  return findings.filter((item, index) => findings.findIndex(other => other.ghsa === item.ghsa && other.package === item.package && other.version === item.version && other.range === item.range) === index);
}

async function pages(url, token) {
  const records = [];
  for (let page = 0; url && page < 100; page++) {
    if (new URL(url).origin !== 'https://api.github.com') throw Error('Origem da API inválida');
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000), headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    if (!response.ok) throw Error(`Consulta de advisories falhou: HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data)) throw Error('Resposta inesperada dos advisories');
    records.push(...data);
    url = response.headers.get('link')?.match(/<([^>]+)>; rel="next"/)?.[1] || null;
  }
  if (url) throw Error('Paginação incompleta dos advisories');
  return records;
}

export async function auditGithub({ lockPath = 'package-lock.json', outputPath, token = process.env.GITHUB_TOKEN } = {}) {
  const inventory = lockInventory(JSON.parse(fs.readFileSync(lockPath, 'utf8')));
  const advisories = new Map();
  let queries = 0;
  const collect = async url => {
    const data = await pages(url, token); queries++;
    for (const item of data) advisories.set(item.ghsa_id, item);
  };
  // All locked versions, including optional/platform, nested and development packages.
  // GitHub's reviewed, unreviewed and malware records are queried without a date cutoff.
  for (let start = 0; start < inventory.length; start += 40) {
    const affects = inventory.slice(start, start + 40).map(p => `${p.name}@${p.version}`).join(',');
    await Promise.all(['reviewed', 'unreviewed', 'malware'].map(type => collect(`https://api.github.com/advisories?${new URLSearchParams({ ecosystem: 'npm', type, affects, per_page: '100' })}`)));
  }
  // Maintainer publications can precede ingestion into the global database/npm.
  for (const repository of ['nodejs/undici', 'WebReflection/flatted']) {
    await collect(`https://api.github.com/repos/${repository}/security-advisories?per_page=100`);
  }
  const findings = affectedPackages([...advisories.values()], inventory);
  const report = { checkedAt: new Date().toISOString(), sources: ['GitHub global reviewed/unreviewed/malware', 'nodejs/undici maintainer advisories', 'WebReflection/flatted maintainer advisories'], packageVersions: inventory.length, queries, advisories: advisories.size, findings };
  if (outputPath) fs.writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const value = flag => { const index = process.argv.indexOf(flag); return index < 0 ? undefined : process.argv[index + 1]; };
  try {
    const report = await auditGithub({ lockPath: value('--lock') || 'package-lock.json', outputPath: value('--output') });
    console.log(JSON.stringify(report, null, 2));
    if (report.findings.length) process.exitCode = 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
