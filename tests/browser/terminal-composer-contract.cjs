'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..','..'),web=path.resolve(process.argv[2]||path.join(root,'studio-source','web'));
const manifest=JSON.parse(fs.readFileSync(path.join(web,'release.json'))),source=fs.readFileSync(path.join(web,manifest.module),'utf8').replace(/\r\n/g,'\n');
function extract(name){
  const pattern=new RegExp('^  (?:async )?function '+name+'\\([^\\n]*','m');
  const m=source.match(pattern);assert(m,'Missing actual function '+name);
  const start=m.index,line=m[0];
  if(line.endsWith('}'))return line;
  const end=source.indexOf('\n  }',start);assert(end>start);return source.slice(start,end+4);
}
const actual=['syncCancelButtons','canGenerateIntoCanvas','layerSwitchBlocked','forgetActiveRender','recoverRender','recoverReceipt'].map(extract).join('\n');
const setup=`
const receiptPrefix='receipt-';
let activeRender=null,queueJobs=[],serverQueue=[],restoreLiveView=null,activeMode='generate';
let editInferenceReady=true,generationReady=true,workspaceReady=true,backgroundMode=false,emptyLayer=null;
let compositionBusy=false,editorCommitting=false,committingLayer=false,bgBusy=false,bgCorrection=false,bgOpeningCorrection=false,samBusy=false,selectedLayerId=null,hasMask=false,layerMaskMode=false;
let docState={history:[]}; const workflowStatus={generate:{rendering:false},edit:{rendering:false}};
const controls=new Map(),receipts=new Set(),notifications=[];let saved=0,drawn=0,shown=0,fetches=0;
const $=id=>{if(!controls.has(id)){const label={nodeValue:''}; controls.set(id,{disabled:false,hidden:false,querySelector(){return {lastChild:label}},setAttribute(k,v){this[k]=v},label});}return controls.get(id)};
const localStorage={removeItem(k){receipts.delete(k)}};
function compLayers(){return []}function preparing(){return false}function pendingLayerEdit(){return false}function readOutpaint(){return false}function unreadyText(){return 'unready'}
function saveQueue(){saved++}function drawQueue(){drawn++}
function renderStatus(){syncCancelButtons()} // Real stage rendering is exercised by the Chromium gate.
function setStatus(s){notifications.push(s)}function generationStatus(s){notifications.push(s)}function queueNotice(s){notifications.push(s)}
function revealRestoredStage(){}function openRenderPreview(){return Promise.resolve(null)}
function saveDraft(){}function previousBatch(){return []}function createRenderResult(i){return {uri:i.image_data,historyId:i.history_id}}function updatePreview(){}function setRenderCaption(){}function renderHistory(){}
async function showRenderBatch(){shown++}async function loadSavedHistory(){}
let payload;async function fetch(){fetches++;return {ok:true,status:200,json:async()=>payload}}async function pollReceipt(){return payload}
function snapshot(){return {disabled:$('generate-btn').disabled,label:$('generate-btn')['aria-label'],queue:queueJobs.map(x=>x.id),server:serverQueue.map(x=>x.id),receipts:[...receipts],saved,drawn,shown,fetches,notifications,active:activeRender?.id??null}}
async function scenario(s){
  let job={id:'one',mode:s.mode||'generate',request:{}};
  queueJobs=[job,...(s.other?[{id:'other',mode:'generate',request:{}}]:[])];serverQueue=queueJobs.map(x=>({id:x.id,state:'running'}));
  receipts.add('receipt-one');if(s.other)receipts.add('receipt-other');
  payload={finished:true,state:'finished',outcome:s.outcome,images:s.outcome==='completed'?[{history_id:'a'.repeat(32),image_data:'/local/history/'+'a'.repeat(32)+'/image/0'}]:[],...(s.outcome==='cancelled'?{cancelled:true}:s.outcome==='failed'?{error:'Synthetic failure'}:{})};
  if(s.kind==='receipt'||s.kind==='tool'){syncCancelButtons();await recoverReceipt(job,Promise.resolve());}
  else if(s.kind==='forget'){activeRender=s.active?{id:'other',mode:'edit'}:null;syncCancelButtons();forgetActiveRender(job)}
  else await recoverRender(job,Promise.resolve());
  return snapshot()
}
`;
const cases=[
{title:'held generate cancellation',outcome:'cancelled'},
{title:'settled generate completion',outcome:'completed'},
{title:'generate failure',outcome:'failed'},
{title:'reconnected receipt completion',kind:'receipt',outcome:'completed'},
{title:'reconnected receipt cancellation',kind:'receipt',outcome:'cancelled'},
{title:'reconnected receipt failure',kind:'receipt',outcome:'failed'},
{title:'background terminal receipt',kind:'tool',mode:'background',outcome:'cancelled'},
{title:'upscale terminal receipt',kind:'tool',mode:'upscale',outcome:'completed'},
{title:'unrelated queued job remains blocked',outcome:'cancelled',other:true},
{title:'active unrelated job remains blocked',kind:'forget',active:true,outcome:'completed'}
];
(async()=>{let failed=0;for(const s of cases){const ctx=vm.createContext({AbortController,AbortSignal,setTimeout,console});vm.runInContext(setup+'\n'+actual,ctx);try{const result=JSON.parse(JSON.stringify(await vm.runInContext('scenario('+JSON.stringify(s)+')',ctx)));assert(!result.queue.includes('one'));assert(!result.receipts.includes('receipt-one'));assert.equal(result.disabled,!!(s.other||s.active),'composer disabled incorrectly');assert.equal(result.label,s.other||s.active?'Queue':'Generate');if(s.other){assert.deepEqual(result.queue,['other']);assert.deepEqual(result.receipts,['receipt-other'])}console.log('PASS '+s.title,JSON.stringify(result))}catch(e){failed++;console.log('FAIL '+s.title+': '+e.message)}}
console.log(JSON.stringify({total:cases.length,passed:cases.length-failed,failed,module:manifest.module}));process.exitCode=failed?1:0})().catch(e=>{console.error(e);process.exitCode=2});

