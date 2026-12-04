import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2] || 'sarif-results';
let findings = 0;
const files = fs.readdirSync(dir).filter(name => name.endsWith('.sarif'));
if (!files.length) throw new Error('CodeQL não produziu evidência SARIF.');
for (const name of files) {
  const sarif = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
  for (const run of sarif.runs || []) {
    const rules = run.tool?.driver?.rules || [];
    for (const result of run.results || []) {
      const rule = rules.find(rule => rule.id === result.ruleId);
      const severity = Number(rule?.properties?.['security-severity'] || 0);
      if (severity >= 4 || result.level === 'error') { findings++; console.error(`CodeQL bloqueou: ${result.ruleId}`); }
    }
  }
}
if (findings) throw new Error(`${findings} vulnerabilidade(s) pendente(s) no CodeQL.`);
console.log('CodeQL: nenhum achado de segurança moderado, alto ou crítico.');
