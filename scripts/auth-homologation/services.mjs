// REAL GoTrue + Mailpit SMTP + Chromium/Firefox. No production endpoints accepted.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {setTimeout as sleep} from 'node:timers/promises';
const require=createRequire('/src/package.json');
const {createClient}=require('@supabase/supabase-js');
const {createServerClient}=require('@supabase/ssr');
const {JSDOM}=require('jsdom');
const ts=require('typescript');const {NextResponse}=require('next/server');
const origin='http://localhost:3000',url='http://gateway:8000';
assert.equal(process.env.SITE_URL,origin);assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,url);
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const password=process.env.TEST_PASSWORD;
const state=process.argv[2];assert.ok(['wait','before','after'].includes(state));
const cases=[];let failures=0;
async function check(name,fn){try{await fn();cases.push({name,status:'passed'});console.log('PASS '+name);}catch{failures++;cases.push({name,status:'failed'});console.error('FAIL '+name);}}
function checked(r){assert.equal(r.error,null);return r.data;}
async function request(address,options={}){assert.ok([url,origin,'http://mail:8025'].includes(new URL(address).origin));return fetch(address,{redirect:'manual',signal:AbortSignal.timeout(30000),...options});}
async function ready(address){for(let i=0;i<120;i++){try{if((await request(address)).status===200)return;}catch{}await sleep(2000);}throw Error('Readiness failed');}
async function mailLink(email,type='email'){for(let i=0;i<60;i++){const list=await(await request('http://mail:8025/api/v1/messages')).json();for(const message of list.messages||[]){if(!message.To?.some(to=>to.Address.toLowerCase()===email))continue;const item=await(await request('http://mail:8025/api/v1/message/'+message.ID)).json();const doc=new JSDOM(item.HTML||item.Text).window.document;const link=[...doc.querySelectorAll('a')].find(a=>a.href.includes('/auth/confirm?'));if(link&&new URL(link.href).searchParams.get('type')===type)return new URL(link.href);}await sleep(500);}throw Error('SMTP delivery failed');}
async function identity(email){const d=checked(await service.auth.admin.listUsers({page:1,perPage:100}));return d.users.find(u=>u.email===email);}
const name='Fictitious Auth Test';
async function main(){
 if(state==='wait'){await ready(url+'/auth/v1/health');await ready(url+'/storage/v1/status');for(const [id,isPublic]of[['images',true],['model3d-files',false],['model3d-images',false]])checked(await service.storage.createBucket(id,{public:isPublic}));return;}
 await ready(origin+'/conta');const {chromium,firefox}=createRequire('/browser/package.json')('playwright');
 const chrome=await chromium.launch({headless:true});const fox=await firefox.launch({headless:true});const contexts=[];
 async function browser(kind='chrome',mobile=false){const c=await(kind==='chrome'?chrome:fox).newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:800},...(mobile?{hasTouch:true,userAgent:'Mozilla/5.0 (Android; Mobile) AM3D isolated device test'}:{})});contexts.push(c);await c.route('**/*',route=>[origin,url].includes(new URL(route.request().url()).origin)?route.continue():route.abort());return c;}
 async function signup(context,email){const p=await context.newPage();await p.goto(origin+'/conta?mode=signup&next=%2Fmodelos-3d%2Fbiblioteca');await p.getByLabel('Nome',{exact:true}).fill(name);await p.getByLabel('E-mail',{exact:true}).fill(email);await p.getByLabel('Senha',{exact:true}).fill(password);await p.getByRole('button',{name:'Criar conta gratuita',exact:true}).click();await p.getByText('Confira seu e-mail para confirmar o cadastro.',{exact:false}).waitFor();return p;}
 async function consume(context,link,recovery=false){const p=await context.newPage();const r=await p.goto(link.href);assert.equal(r.status(),200);assert.match(r.headers()['cache-control'],/no-store/);await p.getByRole('button',{name:recovery?'Continuar para nova senha':'Confirmar e acessar',exact:true}).click();await p.waitForURL(u=>recovery?u.searchParams.get('mode')==='password':u.pathname==='/modelos-3d/biblioteca');const session=await context.request.get(origin+'/api/auth/session');assert.equal(session.status(),200);return p;}
 try{
  for(const [label,kind,mobile,same]of[['same-browser','chrome',false,true],['cross-Chromium-Firefox','firefox',false,false],['separate-mobile-context','chrome',true,false]])await check('signup-confirm-'+label,async()=>{
   const a=await browser();const email=(state+'-'+label+'@example.com').toLowerCase();await signup(a,email);const link=await mailLink(email);assert.equal(link.searchParams.get('type'),'email');
   // Real scanner GET/HEAD cannot change Auth state or consume the mail token.
   for(const method of ['GET','HEAD','GET'])assert.equal((await request(link.href,{method,headers:{'User-Agent':'Fictitious-Mail-Scanner'}})).status,200);
   assert.ok(!(await identity(email)).email_confirmed_at);
   const b=same?a:await browser(kind,mobile);await consume(b,link);assert.ok((await identity(email)).email_confirmed_at);
   const first=await b.request.get(origin+'/api/auth/session');assert.equal(first.status(),200);
   await(await b.newPage()).goto(origin+'/conta');assert.equal((await b.request.get(origin+'/api/auth/session')).status(),200,'session persists across page navigation');
   assert.equal((await b.request.get(origin+'/api/admin/studio/overview')).status(),403);
   const replay=await(await b.newPage()).goto(link.href);assert.equal(replay.status(),200);const page=b.pages().at(-1);await page.getByRole('button',{name:'Confirmar e acessar',exact:true}).click();await page.waitForURL(u=>u.searchParams.get('error')==='auth_link_expired');
   // Password login and recovery are real Auth operations, through the actual UI.
   const c=await browser();const login=await c.newPage();await login.goto(origin+'/conta');await login.getByLabel('E-mail',{exact:true}).fill(email);await login.getByLabel('Senha',{exact:true}).fill(password);await login.getByRole('button',{name:'Entrar',exact:true}).click();await login.waitForURL(u=>u.pathname==='/modelos-3d/biblioteca');
   const recoveryContext=await browser();const reset=await recoveryContext.newPage();await reset.goto(origin+'/conta?mode=reset');await reset.getByLabel('E-mail',{exact:true}).fill(email);await reset.getByRole('button',{name:'Enviar recuperação',exact:true}).click();await reset.getByText('Se este e-mail tiver uma conta,',{exact:false}).waitFor();
   const resetLink=await mailLink(email,'recovery'); // Mailpit sorts newest first; require recovery specifically below.
   assert.equal(resetLink.searchParams.get('type'),'recovery');
   assert.equal((await request(resetLink.href)).status,200);
   const target=same?recoveryContext:await browser(kind,mobile);const resetPage=await consume(target,resetLink,true);
   const newPassword=password+'-new';await resetPage.getByLabel('Nova senha',{exact:true}).fill(newPassword);await resetPage.getByRole('button',{name:'Atualizar senha',exact:true}).click();await resetPage.getByText('Senha atualizada.',{exact:false}).waitFor();
   assert.equal(checked(await createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}}).auth.signInWithPassword({email,password:newPassword})).user.email,email);
   const resetReplay=await target.newPage();await resetReplay.goto(resetLink.href);await resetReplay.getByRole('button',{name:'Continuar para nova senha',exact:true}).click();await resetReplay.waitForURL(u=>u.searchParams.get('error')==='auth_link_expired');
  });
  await check('expired-real-signup-and-recovery-tokens',async()=>{
   const a=await browser();const email=state+'-expired@example.com';await signup(a,email);const link=await mailLink(email);checked(await service.rpc('test_expire_email',{p_email:email}));
   const p=await a.newPage();await p.goto(link.href);await p.getByRole('button',{name:'Confirmar e acessar',exact:true}).click();await p.waitForURL(u=>u.searchParams.get('error')==='auth_link_expired');assert.ok(!(await identity(email)).email_confirmed_at);
   checked(await service.auth.admin.updateUserById((await identity(email)).id,{email_confirm:true}));checked(await service.auth.resetPasswordForEmail(email,{redirectTo:origin+'/auth/callback?next=%2Fconta%3Fmode%3Dpassword'}));const recovery=await mailLink(email,'recovery');assert.equal(recovery.searchParams.get('type'),'recovery');checked(await service.rpc('test_expire_email',{p_email:email}));await p.goto(recovery.href);await p.getByRole('button',{name:'Continuar para nova senha',exact:true}).click();await p.waitForURL(u=>u.searchParams.get('error')==='auth_link_expired');
  });
  await check('invalid-token-CSRF-open-redirect-and-admin',async()=>{
   const a=await browser();const p=await a.newPage();await p.goto(origin+'/auth/confirm?type=email&token_hash=invalid');assert.equal(await p.locator('form').count(),0);
   const r=await a.request.post(origin+'/auth/confirm/complete',{headers:{Origin:origin},form:{token_hash:'a'.repeat(64),type:'email',next:'https://evil.invalid'}});assert.equal(r.status(),200);assert.ok(r.url().startsWith(origin+'/conta?'));assert.equal(new URL(r.url()).searchParams.get('error'),'auth_link_expired');
   assert.equal((await a.request.post(origin+'/auth/confirm/complete',{maxRedirects:0,headers:{Origin:'https://evil.invalid'},form:{token_hash:'a'.repeat(64),type:'email'}})).status(),403);
   assert.equal((await a.request.get(origin+'/api/admin/studio/overview')).status(),401);
  });
  await check('legacy-PKCE-real-error-without-verifier-and-valid-original-browser',async()=>{
   const jar=new Map();const sdk=createServerClient(url,key,{cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>values.forEach(c=>jar.set(c.name,c.value))}});
   const email=state+'-legacy@example.com';checked(await sdk.auth.signUp({email,password,options:{emailRedirectTo:origin+'/auth/callback?next=%2Fmodelos-3d%2Fbiblioteca'}}));const link=await mailLink(email);
   const verify=new URL(url+'/auth/v1/verify');verify.searchParams.set('token',link.searchParams.get('token_hash'));verify.searchParams.set('type','email');verify.searchParams.set('redirect_to',origin+'/auth/callback?next=%2Fmodelos-3d%2Fbiblioteca');const verified=await request(verify);const callback=new URL(verified.headers.get('location'));assert.ok(callback.searchParams.get('code'));
   const exports={};const redirectModule={safeAuthNext:x=>x||'/modelos-3d/biblioteca',accountHref:n=>'/conta?mode=login&next='+encodeURIComponent(n)};
   const deps={'@supabase/ssr':{createServerClient},'next/headers':{cookies:async()=>({getAll:()=>[],set(){}})},'next/server':{NextResponse},'@/lib/auth-redirect':redirectModule,'@/lib/supabase-server':{isAdminUser:()=>false}};
   vm.runInNewContext(ts.transpileModule(await fs.readFile('/support/legacy-callback.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,process,URL,console,require:n=>deps[n]});
   assert.equal(new URL((await exports.GET(new Request(callback))).headers.get('location')).searchParams.get('error'),'auth_failed');
   assert.match((await request(callback)).headers.get('location'),/pkce_missing/);
   const good=await request(callback,{headers:{Cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}});assert.equal(good.status,303);assert.equal(new URL(good.headers.get('location')).pathname,'/modelos-3d/biblioteca');assert.ok(good.headers.getSetCookie().length>0);
  });
 }finally{for(const c of contexts)await c.close();await chrome.close();await fox.close();}
 await fs.writeFile('/results/'+state+'.json',JSON.stringify({state,cases,scope:'real-GoTrue-SMTP-Chromium-Firefox; mobile device simulated; no external Google or production SMTP'}));
 if(failures)process.exitCode=1;
}
main().catch(async()=>{await fs.writeFile('/results/'+state+'.json',JSON.stringify({state,cases:[...cases,{name:'service-or-browser-setup',status:'failed'}]}));console.error('FAIL isolated service/browser setup (details intentionally omit URLs and secrets)');process.exitCode=1;});