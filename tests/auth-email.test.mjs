// Unit/security regressions. These do not claim to replace real GoTrue/SMTP tests.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import crypto from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
import {NextResponse} from 'next/server.js';
function load(file,deps={},extra={}){
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,process,URL,Request,Response,Headers,Buffer,console,require:n=>{if(!(n in deps))throw Error('Unexpected import '+n);return deps[n];},...extra});return exports;
}
const redirects=load('lib/auth-redirect.ts');const email=load('lib/auth-email.ts',{'@/lib/auth-redirect':redirects});
const token='a'.repeat(64),site='https://am3dimpressoes.com.br';
test('only email/recovery TokenHash; recovery destination fixed, redirects never escape site',()=>{
 for(const type of ['signup','invite','sms','magiclink',null])assert.equal(email.emailConfirmationInput(token,type,'/'),null);
 for(const bad of ['', '<script>', 'a'.repeat(129),[token]])assert.equal(email.emailConfirmationInput(bad,'email','/'),null);
 assert.equal(email.emailConfirmationInput(token,'recovery','https://evil.invalid').next,'/conta?mode=password');
 for(const bad of ['//evil.invalid','/%2f%2fevil','/auth/confirm','https://evil.invalid','/\\evil.invalid'])assert.equal(email.emailConfirmationInput(token,'email',bad).next,'/modelos-3d/biblioteca');
 assert.equal(email.emailRedirectNext(site+'/auth/callback?next=%2Fmodelos-3d%2Fpeca',site),'/modelos-3d/peca');
 assert.equal(email.emailRedirectNext('https://evil.invalid/auth/callback?next=/admin',site),undefined);
});
test('email POST requires same-origin, bounds input, preserves chunks, checks identity/admin and never logs secrets',async()=>{
 const previous=process.env.SITE_URL;process.env.SITE_URL=site;const logs=[];let verified=0;let failure=null;let identity=true;
 try {
  const jar=new Map();const store={getAll:()=>[...jar].map(([name,value])=>({name,value})),set:(name,value)=>jar.set(name,value)};
  const deps={'server-only':{},'next/server':{NextResponse},'next/headers':{cookies:async()=>store},'@supabase/ssr':{createServerClient:(_u,_k,o)=>({auth:{verifyOtp:async p=>{verified++;assert.equal(p.token_hash,token);if(failure)return {error:failure};o.cookies.setAll([{name:'sb-session.0',value:'session-secret-a'},{name:'sb-session.1',value:'session-secret-b'}]);return {error:null};},getUser:async()=>({data:{user:identity?{id:'test-id',email_confirmed_at:'2026-12-05'}:null},error:null})}})}};
  const helper=load('lib/auth-callback.ts',deps,{console:{info:(...v)=>logs.push(v.join(' '))}});
  const route=load('app/auth/confirm/complete/route.ts',{'next/server':{NextResponse},'@/lib/auth-callback':helper,'@/lib/auth-email':email,'@/lib/auth-redirect':redirects,'@/lib/supabase-server':{isAdminUser:()=>false},'@/lib/request-body':load('lib/request-body.ts')});
  const post=(body,origin=site)=>route.POST(new Request(site+'/auth/confirm/complete',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body)}));
  assert.equal((await post({token_hash:token,type:'email'},'https://evil.invalid')).status,403);assert.equal(verified,0);
  assert.match((await post({token_hash:'invalid',type:'email'})).headers.get('location'),/auth_link_invalid/);assert.equal(verified,0);
  const good=await post({token_hash:token,type:'email',next:'/modelos-3d'});assert.equal(good.status,303);assert.equal(good.cookies.getAll().length,2);assert.equal(good.headers.get('location'),site+'/modelos-3d');
  for(const key of ['cache-control','cdn-cache-control'])assert.match(good.headers.get(key),/no-store/);assert.equal(good.headers.get('referrer-policy'),'no-referrer');
  assert.match((await post({token_hash:token,type:'email',next:'/admin'})).headers.get('location'),/admin_forbidden/);
  assert.equal((await post({token_hash:token,type:'recovery',next:'/admin'})).headers.get('location'),site+'/conta?mode=password');
  failure={code:'otp_expired',message:'MUST-NOT-LOG-'+token};assert.match((await post({token_hash:token,type:'email'})).headers.get('location'),/auth_link_expired/);
  failure=null;identity=false;assert.match((await post({token_hash:token,type:'email'})).headers.get('location'),/auth_failed/);
  assert.ok(!logs.join('\n').includes(token));assert.ok(!logs.join('\n').includes('session-secret'));assert.ok(!logs.join('\n').includes('MUST-NOT-LOG'));
 }finally{if(previous===undefined)delete process.env.SITE_URL;else process.env.SITE_URL=previous;}
});
test('final email templates contain no consumed ConfirmationURL and retain brand/logo/styles',()=>{
 const originalHashes={'confirm-signup':'5297fb8e6d1d196a8ce3f84954ea3334c747df8dc17d4f998b771848aac3b928','reset-password':'2e0d3234792d6b899273cf2201739927e3ef550a4c47afbfed95af8189a7a51e'};
 for(const [file,type]of[['confirm-signup','email'],['reset-password','recovery']]){
  const html=fs.readFileSync('docs/auth-email/'+file+'.html','utf8');assert.ok(!html.includes('{{ .ConfirmationURL }}'));assert.equal((html.match(/token_hash=\{\{ \.TokenHash \}\}/g)||[]).length,3);assert.equal((html.match(new RegExp('&amp;type='+type,'g'))||[]).length,3);assert.match(html,/am3d-email-logo\.png/);assert.match(html,/border-bottom:4px solid #f97316/);assert.match(html,/Mensagem automática\. Não responda/);
  const original=html.replace(/\{\{ \.SiteURL \}\}\/auth\/confirm\?token_hash=\{\{ \.TokenHash \}\}&amp;type=(?:email|recovery)(?:&amp;redirect_to=\{\{ \.RedirectTo \}\})?/g,'{{ .ConfirmationURL }}').replace(/\r\n/g,'\n').replace(/>\s+</g,'><').trim();
  assert.equal(crypto.createHash('sha256').update(original).digest('hex'),originalHashes[file],'Only technical URLs and inter-tag whitespace differ from the supplied template');
 }
});
