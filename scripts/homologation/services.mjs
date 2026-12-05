import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';
const require=createRequire('/src/package.json');
const {createClient}=require('@supabase/supabase-js');
const {createServerClient}=require('@supabase/ssr');
const sharp=require('sharp');
const JSZip=require('jszip');
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(url,'http://gateway:8000','Only the disposable internal gateway is accepted');
assert.equal(process.env.SITE_URL,'http://localhost:3000');
assert.equal(process.env.ADMIN_EMAIL,'admin@example.com');
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY,password=process.env.TEST_PASSWORD;
const opts={auth:{persistSession:false,autoRefreshToken:false}};
const service=createClient(url,serviceKey,opts),anon=createClient(url,key,opts);
const state=process.argv[2];
assert.ok(['wait','before','after'].includes(state));
const model='a0000000-0000-4000-8000-000000000001',file='a0000000-0000-4000-8000-000000000003';
const cases=[];
function checked(result){if(result.error)throw Error(`${result.error.code||'service'}: ${result.error.message}`);return result.data;}
async function request(address,options={}){
 const target=new URL(address);
 assert.ok(['http://gateway:8000','http://app:3000','http://mail:8025'].includes(target.origin),'Unexpected remote origin');
 return fetch(target,{redirect:'manual',signal:AbortSignal.timeout(25000),...options});
}
async function ready(address){
 const deadline=Date.now()+360000;
 while(Date.now()<deadline){
  try{if((await request(address,{signal:AbortSignal.timeout(4000)})).status===200)return;}catch{}
  await sleep(2000);
 }
 throw Error('Readiness timeout: '+new URL(address).pathname);
}
if(state==='wait'){
 await ready(url+'/auth/v1/health');await ready(url+'/storage/v1/status');
 for(const [name,isPublic]of[['images',true],['model3d-files',false],['model3d-images',false]]){
  checked(await service.storage.createBucket(name,{public:isPublic}));
 }
 console.log('Real GoTrue/Storage ready; fictitious buckets created through Storage API.');
 process.exit(0);
}
function sessionSdk(jar){return createServerClient(url,key,{auth:{autoRefreshToken:false},cookies:{getAll:()=>[...jar].map(([name,value])=>({name,value})),setAll:values=>values.forEach(c=>jar.set(c.name,c.value))}});}
function client(){const jar=new Map();return {sdk:sessionSdk(jar),jar};}
async function app(path,session,options={}){
 const headers=new Headers(options.headers);
 headers.set('Host','localhost:3000');
 if(session)headers.set('cookie',[...session.jar].map(([k,v])=>`${k}=${v}`).join('; '));
 if(options.method&&options.method!=='GET')headers.set('Origin','http://localhost:3000');
 const response=await request('http://app:3000'+path,{...options,headers});
 if(session)for(const cookie of response.headers.getSetCookie()){
  const pair=cookie.split(';')[0],at=pair.indexOf('=');session.jar.set(pair.slice(0,at),pair.slice(at+1));
 }
 return response;
}
const usedMail=new Set();
async function confirmationLink(email){
 for(let i=0;i<45;i++){
  const list=await(await request('http://mail:8025/api/v1/messages')).json();
  for(const message of list.messages||[]){
   if(usedMail.has(message.ID)||!message.To?.some(to=>to.Address.toLowerCase()===email))continue;
   const item=await(await request('http://mail:8025/api/v1/message/'+encodeURIComponent(message.ID))).json();
   const html=(item.HTML||item.Text||'').replaceAll('&amp;','&');
   const match=html.match(/http:\/\/gateway:8000\/auth\/v1\/verify\?[^\s"<>]+/);
   if(match){usedMail.add(message.ID);return match[0];}
  }
  await sleep(1000);
 }
 throw Error('No local confirmation/recovery message received');
}
async function finishLink(email,session){
 const verified=await request(await confirmationLink(email));
 assert.ok([302,303].includes(verified.status),'GoTrue must redirect after verification');
 const callback=new URL(verified.headers.get('location'));
 assert.equal(callback.origin,'http://localhost:3000');
 assert.equal(callback.pathname,'/auth/callback');
 assert.ok(callback.searchParams.get('code'),'PKCE authorization code required');
 const response=await app(callback.pathname+callback.search,session);
 assert.equal(response.status,303,'Application PKCE callback must exchange actual GoTrue code');
 assert.ok(!response.headers.get('location').includes('error='),'Callback must not hide auth failure');
 await session.sdk.auth.stopAutoRefresh();
 session.sdk=sessionSdk(session.jar); // New request: read cookies actually set by Next, not a prior SSR request cache.
 return response;
}
async function signup(email,session,next='/conta'){
 const result=checked(await session.sdk.auth.signUp({email,password,options:{emailRedirectTo:'http://localhost:3000/auth/callback?next='+encodeURIComponent(next),data:{display_name:'Fictitious person'}}}));
 assert.equal(result.session,null,'Email confirmation must remain mandatory');
 return result.user;
}
async function test(name,fn){
 try{await fn();cases.push({name,status:'PASS'});console.log(state+': PASS '+name);}
 catch(error){cases.push({name,status:'FAIL'});throw error;}
}
const admin=client(),a=client(),b=client();let aUser,bUser,adminUser,aToken,adminToken;
try{
 await ready('http://app:3000/');
 if(state==='before')assert.equal(checked(await service.auth.admin.listUsers()).users.length,0,'Fresh Auth database must not contain restored real users');
 await test('Real signup requires email confirmation; PKCE email link reaches application callback',async()=>{
  aUser=await signup(`${state}.a@example.com`,a);
  assert.ok((await anon.auth.signInWithPassword({email:`${state}.a@example.com`,password})).error,'Unconfirmed login must fail');
  await finishLink(`${state}.a@example.com`,a);
  const data=checked(await a.sdk.auth.getUser());assert.ok(data.user.email_confirmed_at);
  assert.equal(data.user.id,aUser.id);
 });
 await test('Real password login and refresh issue a usable verified session',async()=>{
  checked(await a.sdk.auth.signInWithPassword({email:`${state}.a@example.com`,password}));
  checked(await a.sdk.auth.refreshSession());
  aToken=checked(await a.sdk.auth.getSession()).session.access_token;
  assert.equal((await app('/api/auth/session',a)).status,200);
 });
 await test('Password recovery traverses real mail/PKCE; password changes and old password is denied',async()=>{
  checked(await a.sdk.auth.resetPasswordForEmail(`${state}.a@example.com`,{redirectTo:'http://localhost:3000/auth/callback?next='+encodeURIComponent('/conta?mode=password')}));
  const result=await finishLink(`${state}.a@example.com`,a);
  assert.ok(result.headers.get('location').includes('mode=password'));
  checked(await a.sdk.auth.updateUser({password:password+'new'}));
  checked(await a.sdk.auth.signOut({scope:'others'}));
  assert.ok((await anon.auth.signInWithPassword({email:`${state}.a@example.com`,password})).error);
  checked(await a.sdk.auth.signInWithPassword({email:`${state}.a@example.com`,password:password+'new'}));
  aToken=checked(await a.sdk.auth.getSession()).session.access_token;
 });
 await test('Fictitious administrator is confirmed; original application recognizes its configured identity',async()=>{
  if(state==='before'){
   adminUser=await signup('admin@example.com',admin,'/admin/studio');
   await finishLink('admin@example.com',admin);
  }
  const result=checked(await admin.sdk.auth.signInWithPassword({email:'admin@example.com',password}));
  adminUser=result.user;adminToken=result.session.access_token;
  assert.ok(adminUser.email_confirmed_at);
  assert.equal((await app('/admin/studio',admin)).status,200);
 });
 await test('Anonymous/non-admin cannot access administrative APIs or fabricate logs',async()=>{
  assert.equal((await app('/api/admin/settings')).status,401);
  assert.equal((await app('/api/admin/log-login',null,{method:'POST',body:'{}'})).status,401);
  assert.equal((await app('/api/admin/settings',a)).status,403);
 });
 await test('Administrative settings RPC and session-check logging work with actual JWT/RLS',async()=>{
  assert.equal((await app('/api/admin/settings',admin)).status,200);
  assert.equal((await app('/api/admin/settings',admin,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({store_name:'Synthetic '+state,store_enabled:true})})).status,200);
  const logged=await app('/api/admin/log-login',admin,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:'forged@example.com',success:false})});
  assert.equal(logged.status,200);
  const latest=checked(await service.from('login_logs').select('email,attempt_type,ip_address').order('created_at',{ascending:false}).limit(1))[0];
  assert.equal(latest.email,'admin@example.com');assert.equal(latest.attempt_type,'session_check');assert.equal(latest.ip_address,'redacted');
 });
 await test('JWT signature tampering and editable user metadata cannot grant administration',async()=>{
  checked(await a.sdk.auth.updateUser({data:{role:'admin',is_admin:true,email_verified:true}}));
  assert.equal((await app('/api/admin/settings',a)).status,403);
  const pieces=aToken.split('.');const claims=JSON.parse(Buffer.from(pieces[1],'base64url'));
  pieces[1]=Buffer.from(JSON.stringify({...claims,email:'admin@example.com'})).toString('base64url');
  const r=await request(url+'/rest/v1/rpc/is_admin',{method:'POST',headers:{apikey:key,authorization:'Bearer '+pieces.join('.'),'content-type':'application/json'},body:'{}'});
  assert.ok([401,403].includes(r.status));
 });
 const png=await sharp({create:{width:12,height:12,channels:3,background:'#f97316'}}).png().toBuffer();
 await test('Administrative media upload validates/encodes real bytes; public URL remains accessible',async()=>{
  const form=new FormData();form.set('file',new File([png],'synthetic.png',{type:'image/png'}));form.set('folder','homologation');
  const uploaded=await app('/api/admin/upload',admin,{method:'POST',body:form});assert.equal(uploaded.status,200);
  const data=await uploaded.json();const publicImage=await request(data.url);assert.equal(publicImage.status,200);
  assert.equal((await sharp(Buffer.from(await publicImage.arrayBuffer())).metadata()).format,'webp');
  const bad=new FormData();bad.set('file',new File(['<svg><script/></svg>'],'fake.png',{type:'image/png'}));
  assert.equal((await app('/api/admin/upload',admin,{method:'POST',body:bad})).status,400);
 });
 await test('Storage API listing/write denial changes only after hardening; admin CRUD survives',async()=>{
  const path='probe/'+state+'.png';checked(await service.storage.from('images').upload(path,png,{contentType:'image/png'}));
  const listing=await anon.storage.from('images').list('probe');
  if(state==='before')assert.ok(checked(listing).some(x=>x.name===state+'.png'),'Baseline must reproduce public listing');
  else assert.ok(listing.error||listing.data.length===0,'Hardened anonymous listing must be denied or filtered');
  const untrusted=await anon.storage.from('images').upload('probe/anon-'+state+'.png',png,{contentType:'image/png'});
  if(state==='before'){checked(untrusted);checked(await service.storage.from('images').remove(['probe/anon-'+state+'.png']));}
  else assert.ok(untrusted.error,'Anonymous upload must be denied');
  const adminStorage=createClient(url,key,{...opts,global:{headers:{Authorization:'Bearer '+adminToken}}});
  checked(await adminStorage.storage.from('images').update(path,png,{contentType:'image/png'}));
  assert.ok(checked(await adminStorage.storage.from('images').list('probe')).some(x=>x.name===state+'.png'));
  checked(await adminStorage.storage.from('images').remove([path]));
 });
 await test('Private STL/3MF bytes require signed URLs; expiration/tampering is enforced by real Storage',async()=>{
  const stl=Buffer.alloc(134);stl.write('Synthetic binary STL');stl.writeUInt32LE(1,80);stl.writeFloatLE(1,92);stl.writeFloatLE(1,108);stl.writeFloatLE(1,124);
  const originalPath=model+'/'+file+'.stl';
  checked(await service.storage.from('model3d-files').upload(originalPath,stl,{upsert:true,contentType:'application/octet-stream'}));
  const zip=new JSZip();zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>');
  zip.file('3D/3dmodel.model','<?xml version="1.0"?><model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources/><build/></model>');
  const three=await zip.generateAsync({type:'nodebuffer'}),threeId='a0000000-0000-4000-8000-000000000930',threePath=model+'/'+threeId+'.3mf';
  checked(await service.storage.from('model3d-files').upload(threePath,three,{upsert:true,contentType:'application/octet-stream'}));
  checked(await service.from('digital_model_files').upsert({id:threeId,model_id:model,file_name:'synthetic.3mf',format:'3mf',storage_bucket:'model3d-files',storage_path:threePath,file_size_bytes:three.length,position:3}));
  assert.notEqual((await request(url+'/storage/v1/object/public/model3d-files/'+originalPath)).status,200);
  for(const[id,bytes]of[[file,stl],[threeId,three]]){
   const download=await app('/api/studio/download',null,{method:'POST',headers:{'content-type':'application/json','x-real-ip':'203.0.113.40'},body:JSON.stringify({modelId:model,fileId:id})});
   assert.equal(download.status,200,'Public original download requires no registration');
   const signed=(await download.json()).signedUrl;const result=await request(signed);assert.equal(result.status,200);
   assert.deepEqual(Buffer.from(await result.arrayBuffer()),bytes);
   const broken=new URL(signed);broken.searchParams.set('token',broken.searchParams.get('token')+'tamper');
   assert.notEqual((await request(broken)).status,200);
  }
  const signed=checked(await service.storage.from('model3d-files').createSignedUrl(originalPath,1)).signedUrl;
  await sleep(3000);assert.notEqual((await request(signed)).status,200,'Expired signature must be refused');
 });
 await test('Public catalog, Designer routes and short link preserve their HTTP behavior',async()=>{
  for(const route of ['/','/modelos-3d','/modelos-3d/synthetic-model','/modelos-3d/personalizar'])assert.equal((await app(route)).status,200,route);
  const catalog=await app('/api/studio/models');assert.equal(catalog.status,200);
  assert.ok((await catalog.json()).models.some(item=>item.id===model&&item.title==='Synthetic test model'),'Catalog must contain actual seeded data, not a generic fallback');
  assert.ok((await(await app('/modelos-3d/synthetic-model')).text()).includes('Synthetic test model'));
  const redirect=await app('/suportecelular?utm_source=instagram&utm_medium=direct');assert.equal(redirect.status,307);
  assert.equal(new URL(redirect.headers.get('location'),'http://localhost:3000').searchParams.get('utm_source'),'instagram');
 });
 await test('Published model photographs use real private Storage and public signed-image redirect',async()=>{
  const jpeg=await sharp(png).jpeg().toBuffer();
  const photos=checked(await service.from('digital_model_images').select('id,storage_bucket,storage_path').eq('model_id',model));
  assert.ok(photos.length>0);
  for(const photo of photos){
   checked(await service.storage.from(photo.storage_bucket).upload(photo.storage_path,jpeg,{upsert:true,contentType:'image/jpeg'}));
   const redirect=await app('/api/studio/images/'+photo.id);assert.equal(redirect.status,307);
   const image=await request(new URL(redirect.headers.get('location'),url));assert.equal(image.status,200);
   assert.deepEqual(Buffer.from(await image.arrayBuffer()),jpeg);
  }
 });
 await test('Two real Auth users cannot see each other projects; backend-only tables remain inaccessible',async()=>{
  bUser=checked(await service.auth.admin.createUser({email:`${state}.b@example.com`,password,email_confirm:true})).user;
  checked(await b.sdk.auth.signInWithPassword({email:`${state}.b@example.com`,password}));
  const project=checked(await service.rpc('studio_save_generator_project',{p_user_id:aUser.id,p_model_id:null,p_generator:'chaveiro-nfc',p_title:'Synthetic project',p_params:{}}));
  const own=checked(await a.sdk.from('model_configurations').select('id').eq('id',project.id));assert.equal(own.length,1);
  const other=checked(await b.sdk.from('model_configurations').select('id').eq('id',project.id));assert.equal(other.length,0);
  for(const table of ['customer_addresses','digital_templates','digital_template_versions','model3d_download_limits','studio_project_assets','studio_storage_cleanup','studio_usage_events']){
   const value=await a.sdk.from(table).select('*');assert.ok(value.error||value.data.length===0,table);
  }
 });
 await test('Logout invalidates refresh credentials without pretending all access JWTs expire instantly',async()=>{
  const refresh=checked(await b.sdk.auth.getSession()).session.refresh_token;
  checked(await b.sdk.auth.signOut());
  const response=await request(url+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:key,'content-type':'application/json'},body:JSON.stringify({refresh_token:refresh})});
  assert.notEqual(response.status,200);
 });
}catch(error){
 const message=String(error.message).replace(/eyJ[A-Za-z0-9_.-]+/g,'[test-token]');
 await fs.writeFile('/results/'+state+'.json',JSON.stringify({state,status:'failed',cases,error:message},null,2));
 console.error('Failure in '+state+': '+message);process.exitCode=1;
}finally{
 if(!process.exitCode){
  const users=checked(await service.auth.admin.listUsers()).users;
  assert.ok(users.every(user=>user.email?.endsWith('@example.com')),'Only fictitious users permitted');
  await fs.writeFile('/results/'+state+'.json',JSON.stringify({state,status:'passed',cases,fictitiousUsers:users.length,buckets:checked(await service.storage.listBuckets()).length},null,2));
 }
 await Promise.allSettled([admin.sdk.auth.stopAutoRefresh(),a.sdk.auth.stopAutoRefresh(),b.sdk.auth.stopAutoRefresh()]);
}
