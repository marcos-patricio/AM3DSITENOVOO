import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as query from '@tanstack/react-query';
import { NextRequest, NextResponse } from 'next/server.js';
import sharp from 'sharp';

function load(file,deps={},globals={}) {
  const exports={};
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(code,{exports,require:name=>{if(!(name in deps))throw Error(`Unexpected dependency ${name}`);return deps[name];},process,URL,Request,Response,Headers,File,Buffer,Uint8Array,AbortSignal,console,crypto:globalThis.crypto,...globals},{filename:file});return exports;
}
const redirects=load('lib/auth-redirect.ts');
const avatars=load('lib/auth-avatar.ts');
const paths=load('lib/store-mode-paths.ts');
const origin=load('lib/request-origin.ts');
const bounded=load('lib/request-body.ts');
const user={id:'c0000000-0000-4000-8000-000000000001',email:'visitor@example.com',email_confirmed_at:'2026-01-01',user_metadata:{role:'admin'}};

test('institutional contact remains public without opening commercial APIs or checkout',()=>{
  for(const path of ['/orcamento','/contato','/modelos-3d','/modelos-3d/personalizar'])assert.equal(paths.commercialPath(path),false);
  for(const path of ['/produtos/item','/carrinho','/checkout','/api/quotes','/api/orders','/api/cart','/api/coupons/validate'])assert.equal(paths.commercialPath(path),true);
});

test('return destinations reject external URLs, encoded slashes, controls and callback loops',()=>{
  for(const bad of ['https://evil.invalid','//evil.invalid','/\\evil.invalid','/\nevil','/%2f%2fevil','/%5cevil','/auth/callback/'])assert.equal(redirects.safeAuthNext(bad),'/modelos-3d/biblioteca');
  assert.equal(redirects.safeAuthNext('/modelos-3d/peca?q=ola%20mundo'),'/modelos-3d/peca?q=ola%20mundo');
  for(const bad of ['javascript:alert(1)','https://evil.invalid/avatar','https://googleusercontent.com.evil.invalid/a','http://lh3.googleusercontent.com/a','https://user:password@lh3.googleusercontent.com/a'])assert.equal(avatars.googleAvatar(bad),null);
  assert.ok(avatars.googleAvatar('https://lh3.googleusercontent.com/a/test=s96-c'));
});

test('signup, confirmation destination, login and recovery use one client and preserve password policy',async()=>{
  const calls=[];
  const sdk={auth:{signUp:async body=>{calls.push(['signup',body]);return {data:{session:null},error:null};},
    signInWithPassword:async body=>{calls.push(['login',body]);return {data:{user},error:null};},
    resetPasswordForEmail:async(email,options)=>{calls.push(['recovery',email,options]);return {error:null};},
    updateUser:async body=>{calls.push(['password',body]);return {error:null};},signOut:async body=>{calls.push(['signout',body]);return {error:null};}}};
  const api=load('lib/auth-actions.ts',{'@/lib/supabase':{supabase:sdk},'@/lib/auth-redirect':redirects},{window:{location:{origin:'https://am3dimpressoes.com.br'}}});
  await assert.rejects(api.registerAccount('test@example.com','short','Name','/modelos-3d'),/12/);assert.equal(calls.length,0);
  const created=await api.registerAccount('test@example.com','123456789012',' Name ','//evil.invalid');assert.equal(created.session,null);
  assert.equal(calls[0][1].options.data.display_name,'Name');assert.ok(calls[0][1].options.emailRedirectTo.endsWith('next=%2Fmodelos-3d%2Fbiblioteca'));
  await api.loginWithPassword('test@example.com','123456789012');await api.sendPasswordRecovery('test@example.com');
  assert.equal(new URL(calls[2][2].redirectTo).searchParams.get('next'),'/conta?mode=password');
  await assert.rejects(api.changePassword('short'),/12/);await api.changePassword('123456789012');assert.equal(calls.at(-1)[1].scope,'others');
});

test('public/admin refresh preserves every cookie chunk and never signs a public user out',async()=>{
  let signedOut=0,refreshes=0;
  const api=load('middleware.ts',{'@supabase/ssr':{createServerClient:(_u,_k,options)=>({auth:{getUser:async()=>{
    refreshes++;options.cookies.setAll([{name:'sb-test-auth-token.0',value:'new-a',options:{path:'/'}},{name:'sb-test-auth-token.1',value:'new-b',options:{path:'/'}}],{'Pragma':'no-cache','Expires':'0'});
    return {data:{user},error:null};},signOut:async()=>{signedOut++;}}})},'next/server':{NextResponse},'@/lib/request-origin':origin,'@/lib/store-mode-paths':paths});
  for(const path of ['/modelos-3d','/conta','/admin/configuracoes','/api/admin/settings']){
    const r=await api.middleware(new NextRequest(`https://am3dimpressoes.com.br${path}`,{headers:{cookie:'sb-test-auth-token.0=old'}}));
    assert.equal(r.cookies.get('sb-test-auth-token.0').value,'new-a');assert.equal(r.cookies.get('sb-test-auth-token.1').value,'new-b');assert.match(r.headers.get('cache-control'),/private.*no-store/);assert.equal(r.headers.get('pragma'),'no-cache');
    if(path.startsWith('/admin'))assert.ok(r.headers.get('location').endsWith('/conta?error=admin_forbidden'));
    if(path.startsWith('/api/admin'))assert.equal(r.status,403);
  }
  const count=refreshes;await api.middleware(new NextRequest('https://am3dimpressoes.com.br/modelos-3d'));assert.equal(refreshes,count,'anonymous public navigation does not call Auth');assert.equal(signedOut,0);
});

test('PKCE callback preserves session cookies and public destinations; cancellation is public',async()=>{
  const savedSite=process.env.SITE_URL;process.env.SITE_URL='https://am3dimpressoes.com.br';
  try {
    const values=new Map();const jar={getAll:()=>[...values].map(([name,value])=>({name,value})),set:(name,value)=>values.set(name,value)};
    const api=load('app/auth/callback/route.ts',{'next/server':{NextResponse},'next/headers':{cookies:async()=>jar},'@/lib/auth-redirect':redirects,'@/lib/supabase-server':{isAdminUser:()=>false},'@/lib/auth-audit':{recordVerifiedAdminLogin:async()=>true},'@supabase/ssr':{createServerClient:(_u,_k,options)=>({auth:{exchangeCodeForSession:async code=>{assert.equal(code,'valid-code');options.cookies.setAll([{name:'sb-session.0',value:'a',options:{path:'/'}},{name:'sb-session.1',value:'b',options:{path:'/'}}],{'Pragma':'no-cache'});return {error:null};},getUser:async()=>({data:{user},error:null})}})}});
    const good=await api.GET(new Request('https://internal.invalid/auth/callback?code=valid-code&next=%2Fmodelos-3d%2Fpeca'));
    assert.equal(good.status,303);assert.equal(good.headers.get('location'),'https://am3dimpressoes.com.br/modelos-3d/peca');assert.equal(good.cookies.getAll().length,2);
    const admin=await api.GET(new Request('https://internal.invalid/auth/callback?code=valid-code&next=%2Fadmin'));assert.ok(admin.headers.get('location').includes('/conta?error=admin_forbidden'));assert.equal(admin.cookies.getAll().length,2);
    const cancelled=await api.GET(new Request('https://internal.invalid/auth/callback?error=access_denied&next=%2Fmodelos-3d%2Fpeca'));assert.ok(cancelled.headers.get('location').includes('/conta?mode=login'));assert.ok(cancelled.headers.get('location').includes('oauth_cancelled'));
  } finally { if(savedSite===undefined)delete process.env.SITE_URL;else process.env.SITE_URL=savedSite; }
});

test('commercial API guards fail closed before cart, coupons, quotes or order work',async()=>{
  for(const [file,method] of [['cart','GET'],['cart','PUT'],['orders','POST'],['quotes','POST'],['coupons/validate','POST']]){
    let imports=0;
    const dependencies={
      '@/lib/store-mode':{requireStoreOpen:async()=>NextResponse.json({code:'STORE_CLOSED'},{status:423})},
      'next/server':{NextResponse},'next/headers':{},'node:crypto':{},
      '@/lib/request-body':bounded,'@/lib/security':{},'@/lib/pricing':{},'@/lib/whatsapp':{},'@/lib/constants':{},
      '@/lib/supabase-server':{createSupabaseAdminClient:()=>{imports++;throw Error('DB business work must not run');}},
      '@/lib/studio/upload-validation':{},'@/lib/media-upload':{},
    };
    const api=load(`app/api/${file}/route.ts`,dependencies);
    assert.equal((await api[method](new Request('https://local.test',{method:method==='GET'?'GET':'POST'}))).status,423);assert.equal(imports,0);
  }
});

test('store availability failures and missing flag never enable checkout',async()=>{
  for(const result of [{data:null,error:{code:'down'}},{data:{},error:null},{data:{store_enabled:false},error:null},{data:{store_enabled:true},error:null}]){
    const chain={select:()=>chain,order:()=>chain,limit:()=>chain,maybeSingle:async()=>result};
    const api=load('lib/store-mode.ts',{'server-only':{},react:{cache:f=>f},'next/server':{NextResponse},'@/lib/public-data':{publicDatabase:()=>({from:()=>chain})}});
    const r=await api.requireStoreOpen();if(result.data?.store_enabled===true&&!result.error)assert.equal(r,null);else assert.ok([423,503].includes(r.status));
  }
});

test('private avatar upload validates decoded format, MIME, size and safe reencoding',async()=>{
  const media=load('lib/media-upload.ts',{'server-only':{},sharp:{default:sharp}});
  const bytes=await sharp({create:{width:20,height:15,channels:3,background:'#f97316'}}).png().toBuffer();
  const prepared=await media.prepareAvatar(new File([bytes],'avatar.png',{type:'image/png'}));assert.equal(prepared.contentType,'image/webp');assert.equal((await sharp(prepared.data).metadata()).format,'webp');
  await assert.rejects(media.prepareAvatar(new File([bytes],'fake.jpg',{type:'image/jpeg'})),/inválido/);
  await assert.rejects(media.prepareAvatar(new File(['<svg><script/></svg>'],'fake.png',{type:'image/png'})));
  await assert.rejects(media.prepareAvatar(new File([new Uint8Array(2097153)],'large.png',{type:'image/png'})),/2 MB/);
});

test('shared auth provider ignores a late getUser response after logout and clears profile data',async()=>{
  const {JSDOM}=await import('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'https://am3dimpressoes.com.br/'});
  const previous={window:globalThis.window,document:globalThis.document,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  let listener,resolveUser;const late=new Promise(resolve=>{resolveUser=resolve;});
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  let root;
  try {
    const sdk={auth:{getUser:()=>late,onAuthStateChange:callback=>{listener=callback;return {data:{subscription:{unsubscribe(){}}}};},signOut:async()=>{listener('SIGNED_OUT',null);return {error:null};}}};
    const api=load('components/auth/AuthProvider.tsx',{react:React,'react/jsx-runtime':jsx,'@tanstack/react-query':query,'@/lib/supabase':{supabase:sdk},'@/lib/auth-redirect':redirects},{window:dom.window,sessionStorage:dom.window.sessionStorage,fetch:async()=>Response.json({displayName:'User',isAdmin:false})});
    function Probe(){const auth=api.useAuth();return React.createElement('p',null,`${auth.status}:${auth.user?.id||'none'}:${auth.profile?.displayName||'none'}`);}
    const {createRoot}=await import('react-dom/client');root=createRoot(dom.window.document.getElementById('root'));
    await React.act(async()=>{root.render(React.createElement(QueryClientProvider,{client},React.createElement(api.AuthProvider,{initialUser:null},React.createElement(Probe))));});
    assert.match(dom.window.document.body.textContent,/loading:none/);
    await React.act(async()=>{listener('SIGNED_IN',{user});});
    assert.match(dom.window.document.body.textContent,/authenticated/);
    await React.act(async()=>{listener('SIGNED_OUT',null);resolveUser({data:{user},error:null});await late;});
    assert.match(dom.window.document.body.textContent,/anonymous:none:none/);
  }finally{await React.act(async()=>root?.unmount());client.clear();dom.window.close();Object.assign(globalThis,previous);}
});


test('verified administrative audit rejects fabricated identities and cannot break PKCE on logging failure',async()=>{
 const administrator={...user,email:'marcos.patricio1998@gmail.com'};
 const isAdminUser=actor=>!!actor?.email_confirmed_at&&actor.email===administrator.email;
 const records=[];let fail=false,clients=0;
 const audit=load('lib/auth-audit.ts',{'server-only':{},'@/lib/supabase-server':{isAdminUser,createSupabaseAdminClient:()=>{clients++;if(fail)throw Error('private failure');return {from:table=>{assert.equal(table,'login_logs');return {insert:body=>({abortSignal:async signal=>{assert.equal(signal.aborted,false);records.push(body);return {error:null};}})};}};}}});
 assert.equal(await audit.recordVerifiedAdminLogin(user,'pkce_callback'),false);assert.equal(clients,0);
 assert.equal(await audit.recordVerifiedAdminLogin({...administrator,email_confirmed_at:null},'pkce_callback'),false);assert.equal(clients,0);
 assert.equal(await audit.recordVerifiedAdminLogin(administrator,'pkce_callback'),true);
 assert.equal(records[0].email,administrator.email);assert.equal(records[0].success,true);assert.equal(records[0].ip_address,'redacted');
 assert.equal(records[0].attempt_type,'auth_callback');
 assert.equal(await audit.recordVerifiedAdminLogin(administrator,'authenticated_admin_request'),true);
 assert.equal(records[1].attempt_type,'session_check');
 fail=true;assert.equal(await audit.recordVerifiedAdminLogin(administrator,'pkce_callback'),false);
 let allowed=true,called=0;
 const endpoint=load('app/api/admin/log-login/route.ts',{'next/server':{NextResponse},'@/lib/supabase-server':{requireAdminUser:async()=>({authorized:true,user:administrator})},'@/lib/security':{checkRateLimit:()=>({allowed})},'@/lib/auth-audit':{recordVerifiedAdminLogin:async(actor,source)=>{called++;assert.equal(actor,administrator);assert.equal(source,'authenticated_admin_request');return true;}}});
 assert.equal((await endpoint.POST(new Request('https://local.test/api/admin/log-login',{method:'POST',body:JSON.stringify({email:'forged@example.test',success:false})}))).status,200);assert.equal(called,1);
 allowed=false;assert.equal((await endpoint.POST()).status,429);assert.equal(called,1);
 const saved=process.env.SITE_URL;process.env.SITE_URL='https://am3dimpressoes.com.br';
 try{
  const callback=load('app/auth/callback/route.ts',{'next/server':{NextResponse},'next/headers':{cookies:async()=>({getAll:()=>[],set(){}})},'@/lib/auth-redirect':redirects,'@/lib/supabase-server':{isAdminUser},'@/lib/auth-audit':{recordVerifiedAdminLogin:audit.recordVerifiedAdminLogin},'@supabase/ssr':{createServerClient:()=>({auth:{exchangeCodeForSession:async()=>({error:null}),getUser:async()=>({data:{user:administrator},error:null})}})}});
  const response=await callback.GET(new Request('https://internal.invalid/auth/callback?code=valid&next=%2Fadmin'));
  assert.equal(response.status,303);assert.equal(response.headers.get('location'),'https://am3dimpressoes.com.br/admin');
 }finally{if(saved===undefined)delete process.env.SITE_URL;else process.env.SITE_URL=saved;}
});
