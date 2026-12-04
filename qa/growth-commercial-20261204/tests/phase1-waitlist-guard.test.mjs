import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {stripTypeScriptTypes} from 'node:module';
const dir=await mkdtemp(join(tmpdir(),'10x-waitlist-'));
const root=new URL('../../../growth.10xteam.com/',import.meta.url);
const receipt=stripTypeScriptTypes((await readFile(new URL('src/lib/trial/commercial-preview-receipt.ts',root),'utf8')).replace(/^import "server-only";\s*/,''));
await writeFile(join(dir,'receipt.mjs'),receipt);
const source=(await readFile(new URL('src/app/api/waitlist/route.ts',root),'utf8'))
.replace('import { NextResponse } from "next/server";',`const NextResponse={json:(body,opts)=>{const r=Response.json(body,opts);r.cookies={set:(name,value,options)=>{globalThis.mock.cookies.push({name,value,options});}};return r;}};`)
.replace('import { createServiceClient } from "@/lib/supabase/service";',`const createServiceClient=()=>{globalThis.mock.dbCalls++;return globalThis.mock.db;};`)
.replace('@/lib/trial/commercial-preview-receipt','./receipt.mjs')
.replace('@/lib/trial/early-access-input.mjs',new URL('src/lib/trial/early-access-input.mjs',root).href);
await writeFile(join(dir,'route.mjs'),stripTypeScriptTypes(source));
const {GET,POST}=await import(pathToFileURL(join(dir,'route.mjs')));
const {verifyPreviewReceipt,receiptMatchesEmail}=await import(pathToFileURL(join(dir,'receipt.mjs')));
process.env.VERCEL_URL='qa.example.invalid';process.env.TEAM_SESSION_SECRET='test-only';
const origin='https://qa.example.invalid';
const fixture={name:'QA Synthetic',company:'QA Business',email:' QA@EXAMPLE.INVALID ',phone:'',plan:'scale',intent:'scale',lang:'en',consent:true};
function setup({env='preview',error=null,count=3,available=true}={}){
 process.env.VERCEL_ENV=env;process.env.TEAM_SESSION_SECRET='test-only';
 const m={cookies:[],dbCalls:0,inserts:[],selects:0};
 m.db=available?{from:(table)=>{assert.equal(table,'contact_leads');return {insert:async p=>{m.inserts.push(p);return {error};},select:()=>{m.selects++;let q={eq:()=>q,then:(resolve)=>resolve({count,error})};return q;}}}}:null;
 globalThis.mock=m;return m;
}
async function run({body=fixture,host=origin,mime='application/json',raw=false}={}){
 const res=await POST(new Request(origin+'/api/waitlist',{method:'POST',headers:{...(host?{origin:host}:{}),...(mime?{'content-type':mime}:{})},body:raw?body:JSON.stringify(body)}));
 assert.equal(res.headers.get('cache-control'),'private, no-store');return {status:res.status,body:await res.json()};
}
test('preview exact form, valid signed cookie, no DB',async()=>{const m=setup();const r=await run();assert.equal(r.status,200);assert.equal(r.body.nextUrl,'/wizard/step/1?early_access=1&lang=en&intent=scale&plan=scale');assert.equal(m.dbCalls,0);assert.equal(m.cookies.length,1);assert.ok(receiptMatchesEmail(verifyPreviewReceipt(m.cookies[0].value),'qa@example.invalid'));});
for(const [intent,plan] of [['growth','growth'],['scale','scale'],['multi',''],['solo',''],['neutral','']])test('form context '+intent,async()=>{setup();const r=await run({body:{...fixture,intent,plan,lang:'es'}});assert.equal(r.status,200);assert.ok(r.body.nextUrl.includes('intent='+intent));});
test('local no cookie no DB',async()=>{const m=setup({env:'development'});assert.equal((await run()).status,200);assert.equal(m.dbCalls,0);assert.equal(m.cookies.length,0);});
test('preview missing signing key fails closed',async()=>{const m=setup();delete process.env.TEAM_SESSION_SECRET;delete process.env.SUPABASE_SERVICE_ROLE_KEY;assert.equal((await run()).status,503);assert.equal(m.dbCalls,0);});
for(const [name,opts,status] of [['wrong origin',{host:'https://else.invalid'},403],['missing origin',{host:null},403],['wrong MIME',{mime:'text/plain'},415],['bad JSON',{raw:true,body:'{bad'},400],['oversized',{raw:true,body:'x'.repeat(8193)},413],['null',{body:null},400],['array',{body:[]},400],['no consent',{body:{...fixture,consent:false}},400],['privilege injection',{body:{...fixture,status:'verified'}},400],['email too long',{body:{...fixture,email:'x'.repeat(195)+'@example.invalid'}},400],['bad email',{body:{...fixture,email:'no-email'}},400],['control chars',{body:{...fixture,name:'A\u0000B'}},400],['unknown plan',{body:{...fixture,plan:'enterprise'}},400],['unknown intent',{body:{...fixture,intent:'other'}},400],['unknown lang',{body:{...fixture,lang:'fr'}},400]])test(name,async()=>{const m=setup({env:'preview'});assert.equal((await run(opts)).status,status);assert.equal(m.dbCalls,0);});
for (const [name,opts] of [['valid',{}],['malformed',{raw:true,body:'{bad'}],['wrong-origin',{host:'https://else.invalid'}],['injected coupon',{body:{...fixture,coupon:'ALLY12'}}],['invalid consent',{body:{...fixture,consent:false}}]]) test('production closed: '+name,async()=>{const m=setup({env:'production'});assert.deepEqual(await run(opts),{status:503,body:{error:'registration_temporarily_closed'}});assert.equal(m.dbCalls,0);assert.equal(m.inserts.length,0);assert.equal(m.cookies.length,0);});
test('unverified recent registrations not displayed as verified',async()=>{setup({count:7});const r=await GET();assert.deepEqual(await r.json(),{total:7,recent24h:0,capacity:1000,remaining:993});});
test.after(async()=>rm(dir,{recursive:true,force:true}));
