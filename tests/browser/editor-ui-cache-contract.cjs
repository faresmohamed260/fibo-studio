'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','..'),web=path.resolve(process.argv[2]||path.join(root,'studio-source','web'));
const moduleName=fs.readFileSync(path.join(web,'studio.html'),'utf8').match(/\/(studio-app\.[a-f0-9]{16,64}\.mjs)/)[1];
const source=fs.readFileSync(path.join(web,moduleName),'utf8');
function slice(a,b){const start=source.indexOf(a),end=source.indexOf(b,start);assert(start>=0&&end>start,'Missing candidate cache source boundary');return source.slice(start,end)}
const actual=slice('const effectImageCache=','function drawCover(');
function fixture(){
 const decodes=[],pending=[];
 class Image {decode(){decodes.push(this.src);let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});pending.push({uri:this.src,resolve,reject});return promise}}
 const c=vm.createContext({Image,console});vm.runInContext(actual+'\nglobalThis.run=effectImage;',c);
 async function complete(uri){const p=c.run(uri);const c1=pending.findLast(x=>x.uri===uri);c1.resolve();return p}
 return {run:c.run,complete,decodes,pending};
}
const tests=[
 ['concurrent requests share a decode',async f=>{const a=f.run('one'),b=f.run('one');assert.equal(f.decodes.length,1);f.pending[0].resolve();assert.equal(await a,await b)}],
 ['overflow evicts only the oldest entry',async f=>{for(let i=0;i<14;i++)await f.complete('i'+i);const before=f.decodes.length;await f.complete('i7');assert.equal(f.decodes.length,before,'middle entry decoded again');await f.complete('i0');assert.equal(f.decodes.length,before+1,'oldest entry was not evicted')}],
 ['cache hits update least-recently-used order',async f=>{for(let i=0;i<13;i++)await f.complete('i'+i);await f.complete('i0');await f.complete('i13');const n=f.decodes.length;await f.complete('i0');assert.equal(f.decodes.length,n,'recently used entry evicted');await f.complete('i1');assert.equal(f.decodes.length,n+1)}],
 ['failed decode can be retried',async f=>{const a=f.run('bad');const blocked=assert.rejects(a,/broken/);f.pending[0].reject(Error('broken'));await blocked;await f.complete('bad');assert.equal(f.decodes.length,2)}],
 ['late rejection cannot erase newer same-key entry',async f=>{const old=f.run('x');const blocked=assert.rejects(old,/old/);for(let i=0;i<13;i++)await f.complete('i'+i);await f.complete('x');const n=f.decodes.length;f.pending[0].reject(Error('old'));await blocked;await f.complete('x');assert.equal(f.decodes.length,n,'old rejected promise deleted replacement')}],
 ['cache remains bounded across multiple overflow cycles',async f=>{for(let i=0;i<40;i++)await f.complete('i'+i);const n=f.decodes.length;await f.complete('i39');assert.equal(f.decodes.length,n);await f.complete('i38');assert.equal(f.decodes.length,n);await f.complete('i0');assert.equal(f.decodes.length,n+1)}],
];
(async()=>{let failed=0;for(const [name,test] of tests){try{await test(fixture());console.log('PASS '+name)}catch(e){failed++;console.log('FAIL '+name+': '+e.message)}}console.log(JSON.stringify({module:moduleName,total:tests.length,passed:tests.length-failed,failed}));process.exitCode=failed?1:0})().catch(e=>{console.error(e);process.exitCode=2});
