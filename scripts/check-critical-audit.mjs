import fs from 'node:fs';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const base = process.env.AUDIT_BASE || 'origin/main';
const changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { encoding: 'utf8' }).trim().split('\n').filter(Boolean);
const critical = changed.filter(file => /^(app\/(api|auth)\/|app\/layout\.tsx$|components\/(providers|seo|auth)\/|components\/Providers\.tsx$|components\/studio\/ModelMarkdown\.tsx$|lib\/|supabase\/|tests\/|middleware\.ts$|instrumentation(-client)?\.ts$|next\.config\.ts$|package(-lock)?\.json$|\.github\/|scripts\/)/.test(file));
const reports = fs.existsSync('docs/audits') ? fs.readdirSync('docs/audits').filter(file => file.endsWith('.json')).map(file => JSON.parse(fs.readFileSync(`docs/audits/${file}`, 'utf8'))) : [];
for (const file of critical) {
  const hash = fs.existsSync(file) ? crypto.createHash('sha256').update(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')).digest('hex') : null;
  if (!reports.some(report => report.status === 'reviewed' && report.findings?.every(f => f.status === 'fixed' || f.status === 'accepted') && Object.hasOwn(report.files || {}, file) && report.files[file] === hash)) {
    throw new Error(`Alteração crítica sem auditoria atualizada: ${file}`);
  }
}
console.log(`Auditoria de mudanças críticas: ${critical.length} arquivos conferidos.`);
