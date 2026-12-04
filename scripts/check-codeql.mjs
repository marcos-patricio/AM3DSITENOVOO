import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// CodeQL query packs put rules in tool.extensions, not necessarily in driver.
// Resolve the SARIF component reference before applying the severity gate.
export function inspectSarif(sarif){
  if(!Array.isArray(sarif.runs))throw new Error('SARIF sem análise válida.');
  const findings=[];
  for(const run of sarif.runs){
    const driver=run.tool?.driver,extensions=run.tool?.extensions||[];
    const rules=[...(driver?.rules||[]),...extensions.flatMap(component=>component.rules||[])];
    for(const result of run.results||[]){
      const id=result.ruleId||result.rule?.id;
      const componentIndex=result.rule?.toolComponent?.index;
      const component=Number.isInteger(componentIndex)?extensions[componentIndex]:driver;
      const index=result.rule?.index??result.ruleIndex;
      const referenced=Number.isInteger(index)?component?.rules?.[index]:null;
      const rule=referenced&&(!id||referenced.id===id)?referenced:rules.find(rule=>rule.id===id);
      if(!rule){findings.push({ruleId:id||'unknown-rule',reason:'Metadados da regra ausentes.'});continue;}
      const severity=Number(rule.properties?.['security-severity']||0);
      if(!Number.isFinite(severity)||severity>=4||result.level==='error')findings.push({ruleId:rule.id,severity});
    }
  }
  return findings;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const dir=process.argv[2]||'sarif-results';
  const files=fs.readdirSync(dir).filter(name=>name.endsWith('.sarif'));
  if(!files.length)throw new Error('CodeQL não produziu evidência SARIF.');
  const findings=files.flatMap(name=>inspectSarif(JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'))));
  for(const finding of findings)console.error(`CodeQL bloqueou: ${finding.ruleId}`);
  if(findings.length)throw new Error(`${findings.length} vulnerabilidade(s) ou regra(s) sem classificação pendente(s) no CodeQL.`);
  console.log('CodeQL: nenhum achado de segurança moderado, alto ou crítico.');
}
