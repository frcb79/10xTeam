import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createBudget} from '../src/lib/trial/commercial-budget-core.mjs';
// Local disposable SQLite contract test, not a production DB adapter.
function fixture(t){
 const dir=mkdtempSync(join(tmpdir(),'10x-qa-'));const path=join(dir,'limit.sqlite');const db=new DatabaseSync(path);const db2=new DatabaseSync(path);db.exec('CREATE TABLE budget (key TEXT NOT NULL, start INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL, PRIMARY KEY(key,start))');
 t.after(()=>{db.close();db2.close();rmSync(dir,{recursive:true,force:true});});
 let now=1800000000000;
 function store(conn){return {reserveAll(buckets,second){conn.exec('BEGIN IMMEDIATE');try{conn.prepare('DELETE FROM budget WHERE expires <= ?').run(second);for(const b of buckets){const r=conn.prepare('SELECT used FROM budget WHERE key=? AND start=?').get(b.key,b.start);if((r?.used??0)>=b.limit){conn.exec('ROLLBACK');return false;}}for(const b of buckets)conn.prepare('INSERT INTO budget(key,start,expires,used) VALUES(?,?,?,1) ON CONFLICT(key,start) DO UPDATE SET used=used+1').run(b.key,b.start,b.expiresAt);conn.exec('COMMIT');return true;}catch(e){conn.exec('ROLLBACK');throw e;}}};}
 const key='synthetic-not-a-production-key-000000';return {db,db2,store:store(db),reserve:createBudget({store:store(db),key,now:()=>now}),second:createBudget({store:store(db2),key,now:()=>now}),advance:ms=>{now+=ms;},key};
}
const reg={network:'synthetic-network-a',email:'qa@example.invalid'};const s={lead:'synthetic-lead',session:'synthetic-session'};
test('first three registrations then deny across connections',async t=>{const f=fixture(t);assert.equal(await f.reserve('registration',reg),true);assert.equal(await f.second('registration',reg),true);assert.equal(await f.reserve('registration',reg),true);assert.equal(await f.second('registration',reg),false);});
test('email case and whitespace share budget',async t=>{const f=fixture(t);for(let i=0;i<3;i++)await f.reserve('registration',reg);assert.equal(await f.reserve('registration',{network:'different',email:' QA@EXAMPLE.INVALID '}),false);});
test('network rotation does not bypass email budget',async t=>{const f=fixture(t);for(let i=0;i<3;i++)assert.equal(await f.reserve('registration',{...reg,network:'network-'+i}),true);assert.equal(await f.reserve('registration',{...reg,network:'network-4'}),false);});
test('many emails cannot bypass network budget',async t=>{const f=fixture(t);for(let i=0;i<20;i++)assert.equal(await f.reserve('registration',{...reg,email:`qa${i}@example.invalid`}),true);assert.equal(await f.reserve('registration',{...reg,email:'new@example.invalid'}),false);});
test('blocked request consumes no other bucket',async t=>{const f=fixture(t);for(let i=0;i<3;i++)await f.reserve('registration',reg);const before=f.db.prepare('SELECT SUM(used) AS n FROM budget').get().n;await f.reserve('registration',{...reg,network:'fresh'});assert.equal(f.db.prepare('SELECT SUM(used) AS n FROM budget').get().n,before);});
test('new window after expiry',async t=>{const f=fixture(t);for(let i=0;i<3;i++)await f.reserve('registration',reg);f.advance(3600000);assert.equal(await f.reserve('registration',reg),true);assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM budget').get().n,2);});
test('verification separate from registration quota',async t=>{const f=fixture(t);for(let i=0;i<3;i++)await f.reserve('registration',reg);for(let i=0;i<5;i++)assert.equal(await f.reserve('verify',reg),true);assert.equal(await f.reserve('verify',reg),false);});
test('session write cap',async t=>{const f=fixture(t);for(let i=0;i<15;i++)assert.equal(await f.reserve('save',s),true);assert.equal(await f.second('save',s),false);});
test('rotating session does not bypass lead cap',async t=>{const f=fixture(t);for(let i=0;i<30;i++)assert.equal(await f.reserve('save',{...s,session:'session'+i}),true);assert.equal(await f.reserve('save',{...s,session:'session31'}),false);});
test('recovery has separate budget',async t=>{const f=fixture(t);for(let i=0;i<15;i++)await f.reserve('save',s);assert.equal(await f.reserve('recover',s),true);});
test('no plaintext identity in persisted bucket keys',async t=>{const f=fixture(t);await f.reserve('registration',reg);for(const r of f.db.prepare('SELECT key FROM budget').all())assert.match(r.key,/^[0-9a-f]{64}$/);});
test('missing identity does not reserve',async t=>{const f=fixture(t);await assert.rejects(()=>f.reserve('registration',{email:reg.email}));assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM budget').get().n,0);});
test('unsupported operation rejected',async t=>{const f=fixture(t);await assert.rejects(()=>f.reserve('unknown',reg));});
test('store outage propagates and never admits',async()=>{const r=createBudget({key:'synthetic-not-a-production-key-000000',store:{reserveAll(){throw Error('offline');}}});await assert.rejects(()=>r('registration',reg));});
test('invalid store response fails closed',async()=>{const r=createBudget({key:'synthetic-not-a-production-key-000000',store:{reserveAll(){return undefined;}}});await assert.rejects(()=>r('registration',reg));});
test('missing key fails closed',()=>assert.throws(()=>createBudget({key:'',store:{}})));
