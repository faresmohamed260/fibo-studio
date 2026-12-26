
'use strict';

const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const args = process.argv.slice(2);
const root = path.resolve(__dirname, '..');
const web = path.resolve(args.includes('--web') ? args[args.indexOf('--web') + 1] : path.join(root, 'studio-source', 'web'));
const baseline = path.resolve(args.includes('--baseline') ? args[args.indexOf('--baseline') + 1] : path.join(root, 'tests', 'visual', 'web'));
const artifacts = path.resolve(args.includes('--artifacts') ? args[args.indexOf('--artifacts') + 1] : path.join(root, 'runtime', 'visual-qa'));
const write = args.includes('--record-baseline');
if (write && !args.includes('--reviewed')) throw Error('Baseline recording requires --reviewed. Inspect candidate screenshots first.');
const photo=fs.readFileSync(path.join(root,'tests','visual','fixtures','studio-bicycle.jpg'));
const qaProjectId='c'.repeat(32);
let savedProject=null,projectReads=0,projectWrites=0,failProjectRead=false;
let uploadCount=0,libraryFixture=false,keyConfigured=true,keyManage=true,lanEnabled=false;
const generatedJobs=new Map(), runHistory='b'.repeat(32);
const librarySource='a'.repeat(32)+'.png';
const chrome = process.env.FIBO_QA_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const pageSource = fs.readFileSync(path.join(web, 'studio.html'), 'utf8');
const entryTag = pageSource.match(/<script type="module" src="\/(studio-app\.[a-f0-9]{16,64}\.mjs)(?:\?[^"]+)?"><\/script>/);
assert(entryTag, 'Studio HTML does not link a versioned entry module');
const moduleName = entryTag[1];
const views = [['wide',1260,820], ['compact',820,620]];
const sleep = ms => new Promise(r => setTimeout(r,ms));
const staticServer = http.createServer((req,res)=>{
  const name=new URL(req.url,'http://127.0.0.1').pathname;
  if(name==='/local/projects/studio'&&req.method==='POST'){
    let raw='';req.setEncoding('utf8');req.on('data',s=>raw+=s);req.on('end',()=>{
      const {name,snapshot}=JSON.parse(raw);projectWrites++;
      savedProject={id:qaProjectId,name,revision:1,snapshot};
      res.writeHead(201,{'Content-Type':'application/json'}).end(JSON.stringify({id:qaProjectId,name,revision:1}));
    });return;
  }
  if(name==='/local/projects/'+qaProjectId+'/studio'){
    if(req.method!=='GET'){projectWrites++;res.writeHead(405).end();return;}
    projectReads++;
    res.writeHead(failProjectRead?503:200,{'Content-Type':'application/json'}).end(JSON.stringify(failProjectRead?{error:'Saved version is unavailable.'}:savedProject));return;
  }
  if(name==='/local/upload/'+'d'.repeat(32)+'.png'&&req.method==='GET'){
    res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'}).end(fs.readFileSync(path.join(web,'example_images','edit_portrait.jpg')));return;
  }
  if(name==='/local/settings/network'){
    const status=()=>({can_manage:keyManage,enabled:lanEnabled,status:keyManage?(lanEnabled?'no-private-lan':'local'):'host-only',url:null});
    if(req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(status()));return}
    let raw='';req.setEncoding('utf8');req.on('data',s=>raw+=s);req.on('end',()=>{
      if(!keyManage){res.writeHead(403).end();return}
      lanEnabled=JSON.parse(raw).enabled===true;
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(status()));
    });return;
  }

  if(name==='/local/settings/gemini-key'){
    const reply=(code,error)=>res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      .end(JSON.stringify({configured:keyConfigured,can_manage:keyManage,...(error?{error}:{})}));
    if(req.method==='GET'){reply(200);return}
    let raw='';req.setEncoding('utf8');req.on('data',part=>raw+=part);req.on('end',()=>{
      const body=JSON.parse(raw);
      if(!keyManage){reply(403,'Manage on WANDA.');return}
      if(body.action==='remove'){keyConfigured=false;reply(200);return}
      if(body.action==='save'&&body.key==='qa-accepted-gemini-key'){keyConfigured=true;reply(200);return}
      reply(422,'Google did not accept this key.');
    });return;
  }

  if(name==='/gradio_api/upload'&&req.method==='POST'){
    req.resume();req.once('end',()=>res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify([String(++uploadCount).padStart(32,'0')+'.png'])));return;
  }
  if((name==='/local/generate'||name==='/local/edit')&&req.method==='POST'){
    let raw='';req.setEncoding('utf8');req.on('data',part=>raw+=part);req.on('end',()=>{
      const job=JSON.parse(raw);generatedJobs.set(job.job_id,job);
      res.writeHead(202,{'Content-Type':'application/json'}).end(JSON.stringify({id:job.job_id,state:'running'}));
    });return;
  }
  if(name.startsWith('/local/cancel/')&&req.method==='POST'){
    const job=generatedJobs.get(name.split('/').at(-1));
    if(!job){res.writeHead(404).end();return;}
    job.qaCancelled=true;
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({cancelled:true}));return;
  }
  if(name.startsWith('/local/render/')&&generatedJobs.has(name.split('/').at(-1))){
    const job=generatedJobs.get(name.split('/').at(-1)),cancelled=job.instruction==='QA cancelled'||job.qaCancelled===true;
    if(job.instruction==='QA hold rendering'&&!cancelled){
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({finished:false,state:'running',images:[]}));return;
    }
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({finished:true,state:'finished',outcome:cancelled?'cancelled':'completed',cancelled,images:cancelled?[]:[{image_data:'/local/history/'+runHistory+'/image/0',history_id:runHistory,filename:'qa-result.png',seed:42,transparent:false}]}));return;
  }
  if(name==='/local/history/'+runHistory+'/source/0'||name==='/local/assets/qa-bicycle/source'){
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({source:librarySource}));return;
  }
  if(name==='/qa/library-fixture'&&req.method==='GET'){libraryFixture=true;res.writeHead(204).end();return;}
  if(libraryFixture&&name==='/local/assets'&&req.method==='GET'){
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify([{id:'qa-bicycle',name:'Library bicycle',filename:'bicycle.png',source:librarySource,width:640,height:426,updated:'2026-12-18T00:00:00Z'}]));return;
  }
  if((name.startsWith('/local/history/'+runHistory+'/image/')||name.startsWith('/local/history/'+runHistory+'/thumb/')||name==='/fixture.jpg'||name==='/local/assets/qa-bicycle/thumb'||/^\/local\/upload\/[0-9a-f]{32}\.png$/.test(name))&&req.method==='GET'){
    res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'}).end(photo);return;
  }
  if(name==='/qa/key-remote'||name==='/qa/key-local'){keyManage=name.endsWith('-local');res.writeHead(204).end();return;}
  if(req.method!=='GET'){res.writeHead(405).end();return;}
  if(name==='/'||name==='/'+moduleName){
    const file=name==='/'?'studio.html':moduleName;
    res.writeHead(200,{'Content-Type':file.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});
    res.end(fs.readFileSync(path.join(web,file)));return;
  }
  res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(name==='/health'?JSON.stringify({edit_ready:true,generation_ready:true,loaded:false,vgl_writers:{off:true,qwen:true,gemini:true}}):name==='/local/queue'?JSON.stringify({jobs:[...generatedJobs].filter(([id,j])=>j.instruction==='QA hold rendering'&&!j.qaCancelled).map(([id,j])=>({id,state:'running',cancelling:false,completed:0}))}):'[]');
});
function runKey(c,key,code,n){
  return c('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode:n})
    .then(()=>c('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:n}));
}
async function main(){
  for(const file of ['studio.html',moduleName])assert(fs.existsSync(path.join(web,file)),'Candidate missing '+file);
  fs.mkdirSync(artifacts,{recursive:true});
  let profile,proc,ws;
  try{
    await new Promise((r,j)=>{staticServer.once('error',j);staticServer.listen(0,'127.0.0.1',r)});
    const url='http://127.0.0.1:'+staticServer.address().port+'/';
    profile=fs.mkdtempSync(path.join(os.tmpdir(),'fibo-visual-'));
    proc=spawn(chrome,['--headless=new','--disable-gpu','--no-first-run','--disable-background-networking','--disable-component-update','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--force-color-profile=srgb','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
    const startup=new Promise((_,reject)=>proc.once('error',reject));
    const portFile=path.join(profile,'DevToolsActivePort');
    for(let i=0;i<100&&!fs.existsSync(portFile);i++)await Promise.race([sleep(100),startup]);
    assert(fs.existsSync(portFile),'Headless Chrome did not start');
    const port=fs.readFileSync(portFile,'utf8').split('\n')[0].trim();
    const page=(await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json())).find(t=>t.type==='page');
    assert(page,'Chrome did not expose a test page');
    ws=new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
    let seq=0;const pending=new Map(),errors=[];
    ws.onmessage=({data})=>{
      const m=JSON.parse(data);
      if(m.id&&pending.has(m.id)){const q=pending.get(m.id);pending.delete(m.id);m.error?q.reject(Error(q.method+": "+m.error.message)):q.resolve(m.result);}
      else if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    };
    const call=(method,params={})=>new Promise((resolve,reject)=>{
      const id=++seq;
      const timer=setTimeout(()=>{if(pending.delete(id))reject(Error(method+' timed out'));},8000);timer.unref();
      pending.set(id,{resolve,reject,method});ws.send(JSON.stringify({id,method,params}));
    });
    const ev=async expression=>{
      const z=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(z.exceptionDetails)throw Error(z.exceptionDetails.exception?.description||z.exceptionDetails.text);
      return z.result.value;
    };
    const wait=async e=>{for(let i=0;i<80;i++){let x;try{x=await ev(e);}catch(error){if(!/Inspected target navigated or closed|Execution context was destroyed|Cannot find context/i.test(error.message))throw error;}if(x)return x;await sleep(100)}throw Error('Condition not met: '+e+' state='+JSON.stringify(await ev('({url:location.href,body:document.body?.innerText.slice(0,400),nav:!!document.getElementById("nav-settings"),scripts:[...document.scripts].map(s=>s.src)})'))+' errors='+JSON.stringify(errors))};
    const reloadPage=async params=>{const origin=await ev('performance.timeOrigin');await call('Page.reload',params);await wait('performance.timeOrigin!=='+origin+'&&document.readyState==="complete"');};
    const click=async (id,selector=false)=>{
      const r=await ev("(()=>{const r=document."+(selector?"querySelector(":"getElementById(")+JSON.stringify(id)+").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',x:r.x,y:r.y,clickCount:1});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',x:r.x,y:r.y,clickCount:1});
    };
    await call('Page.enable');await call('Runtime.enable');
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await call('Page.navigate',{url});
    await wait("Boolean(document.getElementById('nav-settings')?.onclick)");
    if (args.includes('--runtime-release-contract')) return await require('./qa-runtime-release-contract.cjs')({call,ev,wait,click,hasHeldJob:()=>[...generatedJobs.values()].some(job=>job.instruction==='QA hold rendering')});
    if (args.includes('--editor-ui-contract')) return await require('./qa-editor-ui-contract.cjs')({call,ev,wait,click,reloadPage,artifacts,web,moduleName,generatedJobs,errors});
    if (args.includes('--edit-state-contract')) return await require('./qa-edit-state-contract.cjs')({call,ev,wait,click,artifacts});
    await ev("localStorage.setItem('fibo-shell-nav-collapsed','true');localStorage.removeItem('fibo-prompt-processing-v1')");
    await reloadPage({ignoreCache:true});
    await wait("Boolean(document.getElementById('nav-settings')?.onclick)");
    await click('nav-settings');
    await wait("document.body.dataset.workspaceView==='settings'");
    assert.equal(await ev("document.querySelectorAll('#settings-pane select').length"),0,'Regression: a native select was used in Settings');
    const compare=async (ref,actual)=>{
      if(ref.equals(actual))return {changed:0,total:0,different:false};
      const expression='('+async function(a,b){
        async function pixels(s){const im=await createImageBitmap(await(await fetch('data:image/png;base64,'+s)).blob());const ctx=new OffscreenCanvas(im.width,im.height).getContext('2d');ctx.drawImage(im,0,0);return [im.width,im.height,ctx.getImageData(0,0,im.width,im.height).data]}
        const [aw,ah,ap]=await pixels(a),[bw,bh,bp]=await pixels(b);
        if(aw!==bw||ah!==bh)return {different:true,aw,ah,bw,bh};
        let changed=0;
        for(let i=0;i<ap.length;i+=4){if(Math.max(Math.abs(ap[i]-bp[i]),Math.abs(ap[i+1]-bp[i+1]),Math.abs(ap[i+2]-bp[i+2]))>8)changed++}
        return {changed,total:aw*ah,different:changed>Math.max(12,Math.floor(aw*ah*.00025))};
      }+')('+JSON.stringify(ref.toString('base64'))+','+JSON.stringify(actual.toString('base64'))+')';
      return ev(expression);
    };
    const openInspector=async()=>{
      if(await ev("!document.getElementById('add-image-layer').getClientRects().length")){
        await click('open-workspace-inspector');
        await wait("document.getElementById('studio-history').matches(':popover-open')");
      }
    };
    const addBlank=async(keyboard=false)=>{
      await openInspector();
      if(keyboard){
        await ev("document.getElementById('add-image-layer').focus()");
        await call('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,text:' '});
        await call('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
      }else await click('add-image-layer');
      await wait("!!document.querySelector('#workspace-layer-list [data-selected][data-layer-role=empty]')&&!document.getElementById('generate-inputs').hidden");
    };
    const closeInspector=async()=>ev("document.getElementById('studio-history').matches(':popover-open')&&document.getElementById('studio-history').hidePopover()");
    const problems=[],captures=[];
    const capture=async (name,width,height=425,keepPointer=false)=>{
      await ev("document.fonts.ready.then(()=>true)");
      if(!keepPointer)await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});
      await sleep(175);
      const shot=await call('Page.captureScreenshot',{format:'png',clip:{x:0,y:0,width,height,scale:1}});
      const buf=Buffer.from(shot.data,'base64'),to=path.join(artifacts,name+'.png');
      fs.writeFileSync(to,buf);captures.push([name,buf]);
      if(write)return;
      const ref=path.join(baseline,name+'.png');
      if(!fs.existsSync(ref)){problems.push('Missing baseline '+name);return}
      const diff=await compare(fs.readFileSync(ref),buf);
      if(diff.different)problems.push(name+' '+JSON.stringify(diff));
    };
    const transformCheck=async()=>{
      const lid='d'.repeat(32),src=lid+'.png',docs={width:2172,height:2896,manual:false};
      const shape={x:728,y:916,w:720,h:1064,angle:0};
      const placement="JSON.parse(sessionStorage.getItem('fibo-workspace-layers-v2')||'{}').layers?.[0]?.placement";
      const canvasState="JSON.parse(sessionStorage.getItem('fibo-workspace-layers-v2')||'{}').canvas";
      const zoomLabel="document.getElementById('editor-zoom-level')?.textContent.trim()";
      const outline="document.getElementById('layer-transform-outline')";
      const ready=outline+"?.getBoundingClientRect().width>0&&!"+outline+".hidden&&document.getElementById('source-img').complete";
      const seed=async (angle,base=shape)=>{
        const layer={id:lid,path:src,name:'QA Portrait',width:481,height:640,visible:true,placement:{...base,angle}};
        const state={layers:[layer],selected:lid,counter:1,canvas:docs};
        const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:"sessionStorage.clear();sessionStorage.setItem('fibo-screen-v1',JSON.stringify({view:'studio',inspector:'layers'}));sessionStorage.setItem('fibo-workspace-layers-v2',"+JSON.stringify(JSON.stringify(state))+");"});
        await reloadPage({ignoreCache:true});
        await wait("document.body?.dataset.workspaceView==='studio'&&"+ready);
        await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
        await ev(`(()=>{const proto=HTMLCanvasElement.prototype,original=proto.toBlob;
          window.transformEncodes=0;proto.toBlob=function(...args){window.transformEncodes++;return original.apply(this,args);};return true;})()`);
      };
      const zoom35=async()=>{
        const zoom=await ev(`(()=>{
          const stage=document.getElementById('preview-stage'),slider=document.getElementById('editor-zoom-slider'),fit=stage.clientWidth/2172;
          const min=Math.min(1,.25/fit),max=Math.min(16,Math.max(4,1/fit));
          slider.value=Math.round(1000*Math.log((.35/fit)/min)/Math.log(max/min));
          slider.dispatchEvent(new Event('input',{bubbles:true}));
          return min*Math.pow(max/min,Number(slider.value)/1000);
        })()`);
        await wait(zoomLabel+"==='35%'&&Math.abs(Number(document.getElementById('preview-stage').style.getPropertyValue('--editor-zoom'))-"+zoom+")<.000001");
      };
      const anchor=(t,sx,sy)=>{
        const rad=t.angle*Math.PI/180,c=Math.cos(rad),s=Math.sin(rad);
        return {x:t.x+t.w/2-sx*t.w/2*c+sy*t.h/2*s,y:t.y+t.h/2-sx*t.w/2*s-sy*t.h/2*c};
      };
      const pos=async id=>ev(`(()=>{
        const o=document.getElementById('layer-transform-outline'),b=o.querySelector('[data-transform="'+${JSON.stringify(id)}+'"]'),r=b.getBoundingClientRect(),g=document.getElementById('composition-canvas').getBoundingClientRect();
        const x=r.left+r.width/2,y=r.top+r.height/2;
        return {x,y,hit:document.elementFromPoint(x,y)===b,scaleX:g.width/2172,scaleY:g.height/2896};
      })()`);
      const dragStart=async p=>call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,x:p.x,y:p.y});
      const pointer=async(type,p)=>call('Input.dispatchMouseEvent',{type,button:'left',buttons:type==='mouseMoved'?1:0,clickCount:1,x:p.x,y:p.y});
      const outlineAlignment=async t=>ev(`((t)=>{
        const o=document.getElementById('layer-transform-outline'),s=getComputedStyle(o),stage=document.getElementById('preview-stage').getBoundingClientRect(),g=document.getElementById('composition-canvas').getBoundingClientRect();
        const w=g.width*t.w/2172,h=g.height*t.h/2896;
        return Math.abs(parseFloat(s.left)-(g.left-stage.left+g.width*t.x/2172))<1&&Math.abs(parseFloat(s.top)-(g.top-stage.top+g.height*t.y/2896))<1&&Math.abs(parseFloat(s.width)-w)<1&&Math.abs(parseFloat(s.height)-h)<1&&(parseFloat(s.rotate)||0)===t.angle;
      })(${JSON.stringify(t)})`);
      for(const [view,width,height,angle] of [['wide',1600,1040,0],['rotated',1600,1040,28],['compact',820,620,0]]){
        await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
        await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
        await seed(angle);
        for(const [key,sx,sy] of [['nw',-1,-1],['ne',1,-1],['sw',-1,1],['se',1,1]]){
          if(view!=='compact')await zoom35();
          await wait(ready);
          const before=await ev(placement),a=anchor(before,sx,sy),start=await pos(key);
          assert(start.hit,view+' '+key+' is not interactive');
          assert(await outlineAlignment(before),view+' '+key+' outline is offset at start');
          await dragStart(start);
          await pointer('mouseMoved',start);
          const f=await pos(key);
          assert(Math.hypot(f.x-start.x,f.y-start.y)<1,view+' '+key+' jumped on pickup');
          const r=before.angle*Math.PI/180,ux=sx*before.w*.22,uy=sy*before.h*.22;
          const finish={x:start.x+(ux*Math.cos(r)-uy*Math.sin(r))*start.scaleX,y:start.y+(ux*Math.sin(r)+uy*Math.cos(r))*start.scaleY};
          await pointer('mouseMoved',finish);
          const tracking=await pos(key);
          assert(Math.hypot(tracking.x-finish.x,tracking.y-finish.y)<1.5,view+' '+key+' missed pointer during proportional drag');
          await pointer('mouseReleased',finish);
          await wait(placement+"?.w>"+(before.w+20));
          const t=await ev(placement),b=anchor(t,sx,sy);
          assert(Math.hypot(a.x-b.x,a.y-b.y)<.01,view+' '+key+' opposite corner moved');
          assert(Math.abs(t.w/before.w-1.22)<.005&&Math.abs(t.w/t.h-before.w/before.h)<.001,view+' '+key+' wrong resize');
          assert(await outlineAlignment(t),view+' '+key+' final outline does not match rendered geometry');
          if(key==='se'&&view!=='rotated'){
            await ev("document.getElementById('queue-notice').hidden=true");
            await capture(view+'-layer-transform',width,height);
          }
          await ev("document.getElementById('layer-undo').click()");
          await wait(placement+"?.w==="+before.w);
          assert.deepEqual(await ev(placement),before,view+' Undo did not restore exact placement');
          if(key==='se'){
            await ev("document.getElementById('layer-redo').click()");
            await wait(placement+"?.w==="+t.w);
            assert.deepEqual(await ev(placement),t,view+' Redo did not restore exact placement');
            await ev("document.getElementById('layer-undo').click()");
            await wait(placement+"?.w==="+before.w);
          }
        }
      }
      // Match the reported full-size portrait at 35%, not just a small layer.
      for(const [view,width,height] of [['wide',1707,1360],['compact',820,700]]){
        await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
        await seed(0,{x:0,y:0,w:2172,h:2896});
        if(view==='wide')await zoom35();
        const before=await ev(placement),start=await pos('nw');
        assert(start.hit,'Full portrait left handle must start within reach');
        const finish={x:start.x-before.w*.43*start.scaleX,y:start.y-before.h*.43*start.scaleY};
        await dragStart(start);
        const live=()=>ev(`(()=>{
          const stage=document.getElementById('preview-stage'),canvas=document.getElementById('composition-canvas'),
            r=document.getElementById('layer-transform-outline').getBoundingClientRect(),b=canvas.getBoundingClientRect();
          return {x:r.x,y:r.y,w:r.width,h:r.height,
            camera:[b.left,b.top,b.width,b.height,stage.style.getPropertyValue('--editor-zoom')],
            bleed:!!document.getElementById('layer-transform-bleed'),canvasVisible:getComputedStyle(canvas).opacity==='1'};
        })()`);
        const initial=await live();let prev=initial;
        for(let i=1;i<=10;i++){
          const pt={x:start.x+(finish.x-start.x)*i/10,y:start.y+(finish.y-start.y)*i/10};
          await pointer('mouseMoved',pt);
          const frame=await live(),handle=await pos('nw');
          assert(frame.w>prev.w&&frame.h>prev.h,'Corner must scale continuously');
          assert(Math.hypot(handle.x-pt.x,handle.y-pt.y)<1.5,'Handle lost its pointer');
          assert.deepEqual(frame.camera,initial.camera,'Canvas or view moved during transform');
          assert(!frame.bleed&&frame.canvasVisible,'Artwork must be rendered only by the document canvas');
          prev=frame;
        }
        await pointer('mouseMoved',{x:(start.x+finish.x)/2,y:(start.y+finish.y)/2});
        assert((await live()).w<prev.w,'Layer did not shrink on reverse drag');
        await pointer('mouseMoved',finish);
        assert.deepEqual(await live(),prev,'Reversing and returning must not drift');
        await pointer('mouseReleased',finish);
        await wait(placement+"?.w>"+before.w*1.3);
        const t=await ev(placement);
        assert.deepEqual(await live(),prev,'Releasing the pointer must not reposition the view');
        assert.deepEqual(await ev(canvasState),docs,'Transform must not resize the document');
        assert(Math.hypot(t.x+t.w-before.w,t.y+t.h-before.h)<.01,'Full portrait opposite corner shifted');
        assert(await outlineAlignment(t),'Frame moved away from artwork geometry');
        await ev("document.getElementById('queue-notice').hidden=true");
        await ev('document.activeElement?.blur()');
        await ev("document.getElementById('layer-undo').click()");
        await wait(placement+"?.w==="+before.w);
        assert.deepEqual(await ev(placement),before,'Overflow Undo did not restore exact placement');
        await ev("document.getElementById('editor-fit').click()");
        await wait("getComputedStyle(document.getElementById('composition-canvas')).transform==='none'");
        // Match the screenshot: narrowing a full-width layer reveals
        // transparency rather than changing the size of the document.
        const inner=await pos('w'),inward={x:inner.x+before.w*.20*inner.scaleX,y:inner.y};
        const fixed=(await live()).camera;
        await dragStart(inner);
        await pointer('mouseMoved',inward);
        await wait("(()=>{const c=document.getElementById('composition-canvas'),d=c.getContext('2d'); return d.getImageData(c.width*.1,c.height*.5,1,1).data[3]===0&&d.getImageData(c.width*.6,c.height*.5,1,1).data[3]===255})()");
        assert.deepEqual((await live()).camera,fixed,'Inward drag changed the viewport');
        await pointer('mouseReleased',inward);
        await wait(placement+"?.w<"+before.w*.85);
        assert.deepEqual(await ev(canvasState),docs,'Transparency must not resize the canvas');
        await ev("document.getElementById('layer-undo').click()");
        await wait(placement+"?.w==="+before.w);
        assert.deepEqual(await ev(placement),before,'Undo did not restore the full-width layer');
        const side=await pos('w'),sideFinish={x:side.x-before.w*.20*side.scaleX,y:side.y};
        await dragStart(side);
        let sideLive=await live();
        const startSide=sideLive;
        for(let i=1;i<=6;i++){
          await pointer('mouseMoved',{x:side.x+(sideFinish.x-side.x)*i/6,y:side.y});
          const frame=await live();
          assert(frame.w/frame.h>sideLive.w/sideLive.h,'Side handle did not stretch during the drag');
          assert.deepEqual(frame.camera,startSide.camera,'Canvas moved during side drag');
          assert(!frame.bleed&&frame.canvasVisible,'The document canvas should clip layer pixels');
          sideLive=frame;
        }
        assert(sideLive.w/sideLive.h>startSide.w/startSide.h*1.15);
        await ev("document.getElementById('queue-notice').hidden=true");
        await capture(view+'-overflow-layer-transform',width,height,true);
        await pointer('mouseReleased',sideFinish);
        await wait(placement+"?.w>"+before.w*1.15);
        const sidePlacement=await ev(placement);
        assert.deepEqual(await ev(canvasState),docs,'Side stretch changed document size');
        assert.deepEqual(await live(),sideLive,'Side-handle view jumped at release');
        assert(sidePlacement.h===before.h&&sidePlacement.w>before.w*1.15,'Side handle must stretch only its axis');
        assert(Math.abs(sidePlacement.x+sidePlacement.w-before.w)<.01&&Math.abs(sidePlacement.y+sidePlacement.h/2-before.h/2)<.01,'Side handle lost its opposing midpoint');

      }
      const priorUploads=uploadCount;
      await seed(0);
      const start=await pos('se'),before=await ev(placement),end={x:start.x+25,y:start.y+30};
      await dragStart(start);await pointer('mouseMoved',end);await pointer('mouseReleased',end);
      await wait(placement+"?.w>"+before.w);
      const placed=await ev(placement);
      assert.equal(await ev('window.transformEncodes'),0,'Transform encoded image bytes');
      assert.equal(uploadCount,priorUploads,'Transform uploaded replacement pixels');
      const source="JSON.parse(sessionStorage.getItem('fibo-workspace-layers-v2')).layers[0].path";
      assert.equal(await ev(source),src,'Transform replaced its original media');
      await reloadPage({ignoreCache:true});
      await wait(ready);
      assert.deepEqual(await ev(placement),placed,'Transform did not survive reload');
      assert.equal(await ev(source),src,'Reload changed the original media');
      console.log('Layer transform passed: all four corners at 35%, rotated and upright; compact Fit; exact anchor, pointer, Undo and Redo.');
    };
    if(args.includes('--transform-only')){await transformCheck();if(!write&&problems.length)throw Error('VISUAL GATE BLOCKED: '+problems.join('; '));return;}
    const assertMenu=async (id,checked,disabled)=>{
      const e=await ev("(()=>{const m=document.getElementById("+JSON.stringify(id+'-menu')+"),b=document.getElementById("+JSON.stringify(id)+"),r=m.getBoundingClientRect();return {popup:m.matches(':popover-open.ds-popup[data-popup=menu]'),checked:m.querySelector('[aria-checked=true]')?.textContent,disabled:m.querySelectorAll('button:disabled').length,inside:r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,active:document.activeElement?.textContent,expanded:b.getAttribute('aria-expanded'),surface:getComputedStyle(m).backgroundColor,focus:getComputedStyle(document.activeElement).outlineStyle};})()");
      assert(e.popup&&e.inside&&e.expanded==='true'&&e.surface!=='rgba(0, 0, 0, 0)','Not a visible Studio popup: '+JSON.stringify(e));
      assert.equal(e.checked,checked);assert.equal(e.active,checked);assert.equal(e.disabled,disabled);
      return e;
    };
    for(const [size,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await ev("document.activeElement?.blur()");await capture(size+'-settings',width);
      await ev("document.getElementById('studio-settings-vgl').focus()");
      await runKey(call,'ArrowDown','ArrowDown',40);
      await wait("document.getElementById('studio-settings-vgl').getAttribute('aria-expanded')==='true'");
      const prompt=await assertMenu('studio-settings-vgl','Local Qwen (VGL)',0);
      assert.notEqual(prompt.focus,'none','Keyboard focus indicator is missing');
            await capture(size+'-prompt-open-keyboard',width);
      await wait("Boolean([...document.querySelectorAll('#studio-settings-vgl-menu button')].find(b=>b.textContent.includes('Gemini')&&!b.disabled))");
      await ev("[...document.querySelectorAll('#studio-settings-vgl-menu button')].find(b=>b.textContent.includes('Gemini')).click()");
      await wait("localStorage.getItem('fibo-prompt-processing-v1')==='gemini-cloud' && document.getElementById('studio-settings-vgl-value').textContent.includes('Gemini')");
      await wait("document.getElementById('settings-pane').innerText.includes('sends prompts')");
      await click('studio-settings-vgl');
      await wait("document.querySelector('#studio-settings-vgl-menu [aria-checked=true]').textContent.includes('Gemini')");
      await capture(size+'-gemini-selected',width);
      await reloadPage();
      await wait("Boolean(document.getElementById('nav-settings')?.onclick)");
      await click('nav-settings');
      await wait("document.getElementById('studio-settings-vgl-value')?.textContent.includes('Gemini')");
      await click('studio-settings-vgl');
      await wait("document.querySelector('#studio-settings-vgl-menu [aria-checked=true]')?.textContent.includes('Gemini')");
      await ev("[...document.querySelectorAll('#studio-settings-vgl-menu button')].find(b=>b.textContent.includes('Local Qwen')).click()");
      await click('studio-settings-vgl');
      await runKey(call,'Escape','Escape',27);
      await wait("document.activeElement?.id==='studio-settings-vgl' && !document.getElementById('studio-settings-vgl-menu').matches(':popover-open')");
      await click('studio-settings-edit-model');
      await wait("document.getElementById('studio-settings-edit-model').getAttribute('aria-expanded')==='true'");
      await assertMenu('studio-settings-edit-model','FIBO 2 Edit Turbo',2);
      await capture(size+'-model-open-disabled',width);
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',x:100,y:490,clickCount:1});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',x:100,y:490,clickCount:1});
      await wait("!document.getElementById('studio-settings-edit-model-menu').matches(':popover-open')");
      await click('studio-key-manage');
      await wait("document.activeElement?.id==='studio-key-input'&&document.activeElement.type==='password'&&!document.activeElement.value&&document.getElementById('studio-key-save').disabled");
      assert(await ev("getComputedStyle(document.activeElement).outlineStyle!=='none'"),'Key field needs keyboard focus');
      await capture(size+'-gemini-key-entry',width,535);
      await runKey(call,'Escape','Escape',27);
      await wait("document.activeElement?.id==='studio-key-manage'&&!document.getElementById('studio-key-input')");
      await click('studio-key-manage');
      await call('Input.insertText',{text:'qa-rejected-gemini-key'});
      await click('studio-key-save');
      await wait("document.getElementById('studio-key-notice').textContent.includes('did not accept')&&document.getElementById('studio-key-status').textContent==='Configured'");
      await capture(size+'-gemini-key-error',width,535);
      await ev("document.querySelector('#studio-key-form button[type=button]').click()");
      await click('studio-key-remove');
      await wait("document.getElementById('studio-key-confirm-remove')?.getClientRects().length>0");
      await capture(size+'-gemini-key-remove',width,535);
      await click('studio-key-confirm-remove');
      await wait("document.getElementById('studio-key-status').textContent==='Not configured'&&document.getElementById('studio-key-manage').textContent==='Add key'");
      await click('studio-key-manage');
      await call('Input.insertText',{text:'qa-accepted-gemini-key'});
      await click('studio-key-save');
      await wait("document.getElementById('studio-key-notice').textContent==='Key verified and saved.'&&!document.getElementById('studio-key-input')");
      await ev("fetch('/qa/key-remote')");
      await reloadPage();
      await wait("Boolean(document.getElementById('nav-settings')?.onclick)");
      await click('nav-settings');
      await wait("document.getElementById('studio-key-status')?.textContent.includes('Manage on WANDA')");
      assert.equal(await ev("!!document.getElementById('studio-key-manage')"),false);
      await capture(size+'-gemini-key-remote',width);
      await ev("fetch('/qa/key-local')");
      await reloadPage();
      await wait("Boolean(document.getElementById('nav-settings')?.onclick)");
      await click('nav-settings');
      await wait("document.getElementById('studio-key-status')?.textContent==='Configured'");
      await wait("document.getElementById('studio-settings-lan')?.getClientRects().length>0");
      await sleep(450);
      await ev("document.getElementById('studio-settings-lan').scrollIntoView({block:'nearest'})");
      let lanOpen=false;
      for(let i=0;i<3&&!lanOpen;i++){
        await ev("document.getElementById('studio-settings-lan').focus()");
        await runKey(call,'ArrowDown','ArrowDown',40);
        await sleep(170);
        lanOpen=await ev("document.getElementById('studio-settings-lan-menu').matches(':popover-open')");
      }
      assert(lanOpen,'Keyboard could not open the local network chooser');
      await assertMenu('studio-settings-lan','Off',0);
      await capture(size+'-network-open',width,600);
      await ev("[...document.querySelectorAll('#studio-settings-lan-menu button')].find(b=>b.textContent==='On').click()");
      await wait("document.getElementById('studio-network-status').textContent.includes('No eligible private network')");
      await capture(size+'-network-fallback',width,600);
      await click('studio-settings-lan');
      await wait("document.getElementById('studio-settings-lan-menu').matches(':popover-open')");
      await ev("[...document.querySelectorAll('#studio-settings-lan-menu button')].find(b=>b.textContent==='Off').click()");
      await wait("document.getElementById('studio-network-status').textContent==='Studio is only available on this computer.'");


    }
    // Let the restored workspace finish resize work before entering a new popup.
    await sleep(450);
    let finalKeyboardFocus=false;
    for(let i=0;i<3&&!finalKeyboardFocus;i++){
      await ev("(()=>{const m=document.getElementById('studio-settings-vgl-menu');if(m.matches(':popover-open'))m.hidePopover();document.getElementById('studio-settings-vgl').focus()})()");
      await runKey(call,'ArrowDown','ArrowDown',40);
      await sleep(140);
      if(!await ev("document.getElementById('studio-settings-vgl-menu').matches(':popover-open')"))continue;
      await runKey(call,'End','End',35);
      await sleep(75);
      finalKeyboardFocus=await ev("document.activeElement?.textContent==='Direct prompt (no VGL)'");
    }
    assert(finalKeyboardFocus,'Keyboard could not focus Direct prompt');
    await runKey(call,' ','Space',32);
    await wait("localStorage.getItem('fibo-prompt-processing-v1')==='off'");
    await reloadPage({ignoreCache:true});
    await wait("document.getElementById('studio-settings-vgl-value')?.textContent==='Direct prompt (no VGL)'");
    await click('nav-studio');
    await wait("document.body.dataset.workspaceView==='studio'");
    for(const [size,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await wait("document.getElementById('empty-stage-hint')?.getBoundingClientRect().width>0");
      assert.equal(await ev("document.getElementById('empty-stage-hint').textContent"),'Drop an image here');
      assert.equal(await ev("document.querySelectorAll('#empty-stage-entry button,#empty-stage-entry [role=button],#empty-stage-entry [tabindex]').length"),0,'Empty canvas must not present a button');
      const shape=await ev(`(()=>{const css=id=>getComputedStyle(document.getElementById(id));
        const primary=document.querySelector('#project-save[data-variant=primary].ds-button');
        return {primary:!!primary,saveRadius:css('project-save').borderTopLeftRadius,newRadius:css('project-start').borderTopLeftRadius,
          closeRadius:css('project-pause').borderTopLeftRadius,panelRadius:css('project-workspace-bar').borderTopLeftRadius,
          popupRadius:css('project-menu').borderTopLeftRadius};})()`);
      assert(shape.primary&&parseFloat(shape.saveRadius)>100&&parseFloat(shape.newRadius)<20&&shape.newRadius===shape.closeRadius,JSON.stringify(shape));
      assert.equal(shape.panelRadius,'0px','The Studio toolbar divider stays straight'); assert(parseFloat(shape.popupRadius)>0,'Menu corners stay rounded');
      await ev("document.activeElement?.blur()");
      await capture(size+'-studio-empty',width,height);
      const aspectOrder=await ev("(()=>{const prompt=document.getElementById('generation-prompt'),aspect=document.getElementById('aspect-trigger');return {after:!!(prompt.compareDocumentPosition(aspect)&Node.DOCUMENT_POSITION_FOLLOWING),visible:!!aspect.getClientRects().length,below:aspect.getBoundingClientRect().top>=prompt.getBoundingClientRect().bottom};})()");
      assert(aspectOrder.after&&(!aspectOrder.visible||aspectOrder.below),'Aspect ratio must follow the prompt visually and in tab order');
      assert(await ev("(()=>{const rect=e=>e.getBoundingClientRect(),get=id=>document.getElementById(id),t=get('aspect-trigger'),r=rect(t),p=rect(get('generation-prompt')),l=rect(get('aspect-label')),i=rect(t.querySelector('.aspect-trigger-shape')),v=rect(get('aspect-value')),d=rect(get('aspect-dimensions')),c=rect(t.lastElementChild);return get('aspect-value').textContent==='1:1'&&r.left<l.left&&l.right<=i.left&&i.left-l.right<=12&&i.width===14&&i.right<=v.left&&v.right<=d.left&&d.right<c.left&&c.right<=r.right-4&&Math.abs(r.left-p.left)<2&&Math.abs(r.right-p.right)<2&&getComputedStyle(t).fontVariantNumeric==='tabular-nums'&&getComputedStyle(t).borderTopWidth==='1px'&&get('aspect-dimensions').textContent.match(/1024.*1024/)})()"),'Full-width ratio dropdown has a single left-aligned group and a trailing chevron');
      assert(await ev("(()=>{const p=document.getElementById('studio-history'),h=document.getElementById('react-inspector-heading'),o=document.getElementById('open-workspace-inspector');return p.hasAttribute('popover')?o.textContent.includes('Assets & Layers'):!h.getClientRects().length})()"),'Docked sidebar omits combined heading; compact opener keeps its label');
      const stageRatio=(w,h)=>"(()=>{const r=document.getElementById('preview-stage').getBoundingClientRect();return r.width>0&&r.height>0&&Math.abs(r.width/r.height-"+(w/h)+")<.015})()";
      if(aspectOrder.visible){
        await click('aspect-trigger');
        await wait("document.getElementById('aspect-menu').matches(':popover-open[data-positioned]')");
        assert(await ev("(()=>{const r=document.getElementById('aspect-menu').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()"));
        await capture(size+'-studio-aspect-open',width,height);
        await click('[data-aspect-choice="4:3"]',true);
        await wait("document.getElementById('generation-aspect').value==='4:3'&&document.getElementById('aspect-dimensions').textContent.match(/1152.*864/)&&!document.getElementById('aspect-menu').matches(':popover-open')");
        assert(await ev("(()=>{const t=document.getElementById('aspect-trigger');return parseFloat(t.style.getPropertyValue('--aspect-icon-width'))>parseFloat(t.style.getPropertyValue('--aspect-icon-height'))})()"),'Landscape preset updates the shape');
        await wait(stageRatio(1152,864));
        await ev("document.activeElement.blur()");
        await capture(size+'-studio-empty-landscape',width,height);
        await click('aspect-trigger');
        await wait("document.getElementById('aspect-menu').matches(':popover-open[data-positioned]')");
        await click('[data-aspect-choice="9:16"]',true);
        await wait("document.getElementById('aspect-value').textContent==='9:16'&&!document.getElementById('aspect-menu').matches(':popover-open')");
        assert(await ev("(()=>{const t=document.getElementById('aspect-trigger');return parseFloat(t.style.getPropertyValue('--aspect-icon-width'))<parseFloat(t.style.getPropertyValue('--aspect-icon-height'))})()"),'Portrait preset updates the shape');
        await wait(stageRatio(720,1280));
        await click('aspect-trigger');
        await wait("document.getElementById('aspect-menu').matches(':popover-open[data-positioned]')");
        await click('[data-aspect-choice="custom"]',true);
        await ev("(()=>{for(const [id,value] of [['generation-width',1280],['generation-height',800]]){const e=document.getElementById(id);e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}))}})()");
        await wait(stageRatio(1280,800));
        await click('aspect-trigger');
        await wait("document.getElementById('aspect-menu').matches(':popover-open[data-positioned]')");
        await click('[data-aspect-choice="1:1"]',true);
        await wait("document.getElementById('generation-aspect').value==='1:1'&&!document.getElementById('aspect-menu').matches(':popover-open')");
        await ev("document.activeElement.blur()");
      }

      assert(await ev("!document.getElementById('generate-inputs').hidden&&document.getElementById('edit-inputs').hidden&&!document.querySelector('#workspace-layer-list [data-layer-id]')"));
      assert(await ev("!document.getElementById('add-layer-menu')&&!document.getElementById('add-image-layer').hasAttribute('aria-haspopup')"));
      await addBlank(true);
      assert.equal(await ev("document.querySelectorAll('#workspace-layer-list [data-layer-id]').length"),1);
      assert.equal(await ev("document.activeElement.id"),'generation-prompt');
      await capture(size+'-studio-blank-layer',width,height);
      await ev("document.getElementById('layer-undo').click()");
      await wait("!document.querySelector('#workspace-layer-list [data-layer-id]')&&!document.getElementById('generate-inputs').hidden");
      await closeInspector();
      const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:"for(const key of ['fibo-workspace-layers-v2','fibo-studio-workspace','fibo-studio-draft-edit','fibo-studio-draft-generate'])sessionStorage.removeItem(key)"});
      await reloadPage({ignoreCache:true});
      await wait("Boolean(document.getElementById('nav-studio')?.onclick)");
      await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
      if(await ev("document.body.dataset.workspaceView!=='studio'"))await click('nav-studio');
      await wait("document.body.dataset.workspaceView==='studio'");
      await click('project-workspace-more');
      await wait("document.getElementById('project-menu').matches(':popover-open')");
      assert(await ev("document.querySelectorAll('#project-menu .ds-menu-item').length>=2"));
      await capture(size+'-studio-project-menu',width,425);
      await runKey(call,'Escape','Escape',27);
      await wait("!document.getElementById('project-menu').matches(':popover-open')");
      await sleep(220); // Let the dismissed popover finish its toggle event before hovering.
      const rail=await ev("(()=>{const r=document.getElementById('nav-library').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',pointerType:'mouse',...rail});
      await wait("document.querySelectorAll('[role=tooltip]:popover-open').length===1&&document.getElementById('workspace-tooltip').textContent==='Library'");
      await capture(size+'-studio-tooltip',width,425,true);
      await runKey(call,'Escape','Escape',27);
      await wait("!document.getElementById('workspace-tooltip').matches(':popover-open')");
    }
    for(const [id,screen] of [['nav-home','home'],['nav-library','library']]){
      await click(id);
      await wait("document.body.dataset.workspaceView==="+JSON.stringify(screen));
      for(const [size,width,height] of views){
        await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
        await capture(size+'-'+screen,width,425);
      }
    }
    await click('nav-studio');
    await wait("document.body.dataset.workspaceView==='studio'");
    await openInspector();
    await ev("document.getElementById('project-asset-from-library').click()");
    await wait("document.getElementById('project-library-picker').open");
    await wait("!document.querySelector('#project-library-grid[aria-busy=true]')");
    await capture('compact-studio-library-dialog',820,620);
    await runKey(call,'Escape','Escape',27);
    await wait("!document.getElementById('project-library-picker').open");
    await closeInspector();
    await ev("document.activeElement?.blur()");
    await ev("(async()=>{const b=await (await fetch('/fixture.jpg')).blob(),dt=new DataTransfer();dt.items.add(new File([b],'Bicycle.jpg',{type:'image/jpeg'}));dt.items.add(new File([b],'Bicycle reference.jpg',{type:'image/jpeg'}));window.qaFileDrag=dt;return true})()");
    const fileDrag=(type,relation)=>ev("(()=>{const stage=document.getElementById('preview-stage');stage.dispatchEvent(new DragEvent("+JSON.stringify(type)+",{bubbles:true,cancelable:true,dataTransfer:window.qaFileDrag,relatedTarget:"+(relation?"document.getElementById("+JSON.stringify(relation)+")":"null")+"}));return stage.classList.contains('drag-over')})()");
    for(const [size,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      assert.equal(await fileDrag('dragenter'),true,'No drag feedback on enter');
      assert.equal(await fileDrag('dragleave','empty-stage-entry'),true,'Drag indicator disappeared between children');
      const visual=await ev("(()=>{const stage=document.getElementById('preview-stage'),entry=document.getElementById('empty-stage-entry'),icon=entry.querySelector('svg.studio-drop-feedback'),s=getComputedStyle(icon),a=entry.getBoundingClientRect(),b=icon.getBoundingClientRect();return {icon:s.display,width:b.width,height:b.height,centered:Math.abs(a.x+a.width/2-b.x-b.width/2)<1&&Math.abs(a.y+a.height/2-b.y-b.height/2)<1,stageOutline:getComputedStyle(stage).outlineStyle,edge:getComputedStyle(entry,'::before').borderTopStyle,border:s.borderTopStyle,iconFill:s.backgroundColor,stageFill:getComputedStyle(entry).backgroundColor,hint:getComputedStyle(document.getElementById('empty-stage-hint')).display};})()");
      assert.deepEqual(visual,{icon:'block',width:64,height:64,centered:true,stageOutline:'none',edge:'none',border:'none',
        iconFill:'rgba(0, 0, 0, 0)',stageFill:'rgba(255, 255, 255, 0.1)',hint:'none'});
      await ev("document.activeElement?.blur()");
      await capture(size+'-studio-image-drag-over',width,height);
      assert.equal(await fileDrag('dragleave'),false,'Drag indicator stuck after leaving');
    }
    assert.equal(await fileDrag('dragover'),true);
    assert.equal(await fileDrag('drop'),false,'Drag indicator stuck after drop');
    await wait("document.querySelectorAll('#workspace-layer-list .input-tile[data-layer-id]').length===2");
    await wait("!document.getElementById('empty-stage-entry').getClientRects().length");
    assert.equal(uploadCount,2);
    for(const [size,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await capture(size+'-studio-photo-and-layers',width,height);
    }
    for(const [size,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      assert.equal(await ev("document.querySelectorAll('#editor-mode-bar [data-editor-mode=smart-select]').length"),0);
      await click('#editor-mode-bar [data-editor-mode="mask"]',true);
      await wait("!document.getElementById('mask-inputs').hidden&&!!document.querySelector('[data-mask-tool=brush][aria-pressed=true]')");
      await click('#mask-panel-fields [data-mask-tool="eraser"]',true);
      await wait("!!document.querySelector('#mask-panel-fields [data-mask-tool=eraser][aria-pressed=true]')");
      await click('#mask-panel-fields [data-mask-tool="object"]',true);
      await wait("document.querySelector('[data-mask-tool=object][aria-pressed=true]')&&document.querySelector('#editor-mode-bar [data-editor-mode=mask][aria-pressed=true]')&&!document.getElementById('sam-controls').hidden");
      await ev("document.activeElement?.blur()");
      await capture(size+'-studio-mask-smart-selection',width,height);
      await click('#editor-mode-bar [data-editor-mode="mask"]',true);
      assert(await ev("!!document.querySelector('[data-mask-tool=object][aria-pressed=true]')"),'Mask must keep the current subtool while open');
      assert(await ev("document.getElementById('mask-finish').hidden"),'Temporary mask has no Done button');
      await runKey(call,'Escape','Escape',27);
      await wait("document.getElementById('mask-inputs').hidden");
      assert(await ev("document.getElementById('edit-action-scope').hidden&&!document.querySelector('#selection-summary,#selection-clear')"),'Selection UI has no duplicate card or target row');
      await click('#editor-mode-bar [data-editor-mode="mask"]',true);
      await click('#mask-panel-fields [data-mask-tool="brush"]',true);
      const pick=await ev("(()=>{const s=document.getElementById('preview-stage').getBoundingClientRect();return {x:Math.round(s.left+s.width/2),y:Math.round(s.top+s.height/2)}})()");
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...pick});
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:pick.x+12,y:pick.y+8});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:pick.x+12,y:pick.y+8});
      await wait("!document.getElementById('mask-clear').disabled");
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
      const maskZoom=await ev(`(async () => {
        const canvas=document.getElementById('mask-canvas'),stage=document.getElementById('preview-stage');
        const cursor=document.getElementById('mask-brush-outline');
        const w=canvas.width,h=canvas.height,r=stage.getBoundingClientRect(),logicalWidth=canvas.offsetWidth;
        const nativeBounds=Element.prototype.getBoundingClientRect;
        const ctx=canvas.getContext('2d'),clear=ctx.clearRect;
        let paints=0,rectReads=0,previous=performance.now();
        const reads=()=>{rectReads++;return nativeBounds.call(canvas);};
        const stageReads=()=>{rectReads++;return nativeBounds.call(stage);};
        const samples=[],errors=[],gaps=[];
        canvas.getBoundingClientRect=reads;stage.getBoundingClientRect=stageReads;
        ctx.clearRect=function(...args){paints++;return clear.apply(this,args);};
        try {
          for(let i=0;i<20;i++){
            const x=r.x+r.width/2+((i%4)-1)*3,y=r.y+r.height/2+((i%3)-1)*4;
            canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-18,clientX:x,clientY:y,cancelable:true}));
            canvas.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',pointerId:1,clientX:x,clientY:y}));
            await new Promise(requestAnimationFrame);
            const c=nativeBounds.call(cursor),now=performance.now();
            samples.push(+stage.style.getPropertyValue('--mask-zoom'));
            errors.push(cursor.hidden?999:Math.hypot(c.left+c.width/2-x,c.top+c.height/2-y));
            gaps.push(now-previous);previous=now;
          }
          await new Promise(r=>setTimeout(r,290));
          return {paints,rectReads,same:canvas.width===w&&canvas.height===h&&canvas.offsetWidth===logicalWidth,
            zoom:+stage.style.getPropertyValue('--mask-zoom'),samples,maxError:Math.max(...errors),gaps};
        } finally {delete canvas.getBoundingClientRect;delete stage.getBoundingClientRect;ctx.clearRect=clear;}
      })()`);
      assert(maskZoom.same&&maskZoom.paints===0,'Wheel zoom must not resize or redraw the selection bitmap: '+JSON.stringify(maskZoom));
      assert(maskZoom.rectReads<=2,'Zoom and pointer movement must not repeatedly measure layout: '+JSON.stringify(maskZoom));
      assert(maskZoom.maxError<1.75,'Brush ring must track the moving pointer during zoom: '+JSON.stringify(maskZoom));
      assert(maskZoom.samples.filter(z=>z>1&&z<1.51).length>=12&&maskZoom.samples.every((z,i)=>!i||z>=maskZoom.samples[i-1]),'Sustained wheel input must keep zoom moving without backtracking');
      assert(Math.abs(maskZoom.zoom-Math.exp(360/850))<.001,'Mask wheel must land at the accumulated trackpad delta');
      console.log(size+' mask zoom trace: '+JSON.stringify({frames:maskZoom.samples.length,rectReads:maskZoom.rectReads,redraws:maskZoom.paints,maxPointerError:maskZoom.maxError,medianFrameMs:[...maskZoom.gaps].sort((a,b)=>a-b)[10]}));
      assert(await ev(`(() => {
        const c=document.getElementById('mask-canvas'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
        return a.some((v,i)=>i%4===3&&v>=128);
      })()`),'Selection stays visible through zoom');
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await click('editor-fit');
      await click('instruction');
      const kept="document.getElementById('mask-inputs').hidden&&!document.getElementById('tool-clear-mask').disabled";
      await wait(kept);
      await click('#editor-mode-bar [data-editor-mode="mask"]',true);
      await click('#editor-mode-bar [data-editor-mode="select"]',true);
      await wait(kept);
      const original=await ev("document.querySelector('#workspace-layer-list [data-selected]').dataset.layerId");
      await click('#editor-mode-bar [data-editor-mode="mask"]',true);
      await addBlank();
      await wait("document.getElementById('mask-inputs').hidden&&!document.getElementById('generate-inputs').hidden");
      assert(await ev("document.getElementById('tool-clear-mask').disabled"),'Blank layer did not inherit the selection');
      const added=await ev("document.querySelector('#workspace-layer-list [data-selected]').dataset.layerId");
      await openInspector();
      await click('#workspace-layer-list [data-layer-id="'+original+'"] .input-slot',true);
      await wait(kept);
      await click('tool-clear-mask');
      await wait("document.getElementById('tool-clear-mask').disabled");
      await openInspector();
      await ev("Array.from(document.querySelectorAll('#workspace-layer-list [data-layer-id]')).find(row=>row.dataset.layerId==="+JSON.stringify(added)+").querySelector('.input-remove').click()");
      await wait("document.querySelectorAll('#workspace-layer-list .input-tile[data-layer-id]').length===2");
      await closeInspector();
      await ev("document.activeElement?.blur()");
    }
    for(const [size,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      assert.equal(await ev("document.querySelectorAll('[data-editor-mode=paint],[data-editor-mode=erase],[data-editor-mode=sample],#editor-color,#editor-size').length"),0);
      assert(await ev("(()=>{const h=document.getElementById('editor-hand'),f=document.getElementById('editor-fit'),r=h.getBoundingClientRect(),n=h.closest('#editor-navigation').getBoundingClientRect();return h.nextElementSibling===f&&!h.disabled&&r.width>0&&r.left>=n.left&&r.right<=Math.min(n.right,innerWidth)})()"),'Hand stays visible beside zoom');
      const sourceBeforePan=await ev("document.getElementById('source-img').src");
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
      const zoomBurst=await ev(`(async () => {
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const stage=document.getElementById('preview-stage'),slider=document.getElementById('editor-zoom-slider');
        const ctx=document.getElementById('composition-canvas').getContext('2d'),clear=ctx.clearRect;
        let draws=0;
        ctx.clearRect=function(...args){draws++;return clear.apply(this,args);};
        const before=stage.style.getPropertyValue('--editor-zoom');
        try {
          for(let i=0;i<24;i++){slider.value=650+i*10;slider.dispatchEvent(new Event('input',{bubbles:true}));}
          const immediate=stage.style.getPropertyValue('--editor-zoom');
          const samples=[];
          const start=performance.now();
          do {
            await new Promise(requestAnimationFrame);
            samples.push(+stage.style.getPropertyValue('--editor-zoom'));
            assertSliderValue();
          }while(performance.now()-start<125);
          function assertSliderValue(){if(Number(slider.value)!==880)throw Error('Zoom must not pull the slider thumb backward');}
          return {draws,before,immediate,after:stage.style.getPropertyValue('--editor-zoom'),samples,value:Number(slider.value)};
        }finally{ctx.clearRect=clear;}
      })()`);
      assert.equal(zoomBurst.immediate,zoomBurst.before,'Slider updates are batched to the next paint');
      assert(zoomBurst.after!==zoomBurst.before&&Math.abs(zoomBurst.value-880)<=1,'Slider applies the latest value');
      assert(zoomBurst.samples.some(z=>z>+zoomBurst.before&&z<+zoomBurst.after),'Slider eases between scales: '+JSON.stringify(zoomBurst.samples));
      assert.equal(zoomBurst.draws,0,'Zoom must not redraw the layer composition');
      await click('editor-fit');
      const wheel=await ev(`(() => {const r=document.getElementById('preview-stage').getBoundingClientRect();return {x:Math.round(r.x+r.width*.6),y:Math.round(r.y+r.height*.55)}})()`);
      await call('Input.dispatchMouseEvent',{type:'mouseWheel',deltaX:0,deltaY:-120,...wheel});
      await wait("Math.abs(+document.getElementById('preview-stage').style.getPropertyValue('--editor-zoom')-Math.exp(120/850))<.00001");
      const wheelPan=await ev("parseFloat(document.getElementById('preview-stage').style.getPropertyValue('--editor-pan-x'))");
      assert(wheelPan<0,'Main canvas wheel keeps the image under the cursor');
      await click('editor-fit');
      const buttonZoom=await ev(`(async()=>{
        const stage=document.getElementById('preview-stage'),read=()=>+stage.style.getPropertyValue('--editor-zoom');
        const samples=[read()];
        document.getElementById('editor-zoom-in').click();
        const start=performance.now();
        do{await new Promise(requestAnimationFrame);samples.push(read());}while(performance.now()-start<170);
        return samples;
      })()`);
      assert(new Set(buttonZoom.filter(z=>z>1&&z<Math.SQRT2)).size>=2,'Zoom in must pass through intermediate scales');
      assert(buttonZoom.every((z,i)=>!i||z>=buttonZoom[i-1]),'Zoom in must never snap back');
      assert.equal(buttonZoom.at(-1),Math.SQRT2,'Zoom in lands exactly on its target');
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await click('editor-fit');
      const reduced=await ev(`(()=>{document.getElementById('editor-zoom-in').click();return +document.getElementById('preview-stage').style.getPropertyValue('--editor-zoom')})()`);
      assert.equal(reduced,Math.SQRT2,'Reduced motion must skip zoom interpolation');
      await click('editor-hand');
      await wait("document.getElementById('editor-hand').getAttribute('aria-pressed')==='true'&&document.getElementById('preview-stage').hasAttribute('data-editor-zoomed')");
      await ev("document.activeElement?.blur()");
      await wait("document.getElementById('queue-notice').hidden");
      await capture(size+'-studio-hand-active',width,height);
      const mouse=await ev("(()=>{const r=document.getElementById('preview-stage').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}})()");
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...mouse});
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:mouse.x+24,y:mouse.y+16});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:mouse.x+24,y:mouse.y+16});
      assert(await ev("parseFloat(document.getElementById('preview-stage').style.getPropertyValue('--editor-pan-x'))>0"),'Hand must drag the zoomed view');
      assert.equal(await ev("document.getElementById('source-img').src"),sourceBeforePan);
      assert.equal(uploadCount,2,'Navigation must not write an edit');
      await click('editor-hand');
      await click('editor-fit');
      await wait("!document.getElementById('preview-stage').hasAttribute('data-editor-zoomed')");
      await ev("document.activeElement?.blur()");

    }
    const panelSelector=side=>'.workspace-resize-handle.'+side;
    const panelWidth=side=>ev('document.querySelector('+JSON.stringify(panelSelector(side))+').parentElement.getBoundingClientRect().width');
    const dragPanel=async(side,dx)=>{
      const r=await ev('(()=>{const r=document.querySelector('+JSON.stringify(panelSelector(side))+').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+Math.min(190,r.height/2)}})()');
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...r});
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:r.x+dx,y:r.y});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,x:r.x+dx,y:r.y});
    };
    for(const width of [1440,1600]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:820,deviceScaleFactor:1,mobile:false});
      for(const side of ['left','right']){
        const sign=side==='left'?1:-1, initial=await panelWidth(side);
        assert(Math.abs(initial-Math.min(width*.24,360))<1,side+' default changed');
        await dragPanel(side,-75*sign);
        assert(Math.abs(await panelWidth(side)-initial)<1,side+' dragged below default');
        await dragPanel(side,34*sign);
        assert((await panelWidth(side))>initial+20,side+' cannot widen');
        await dragPanel(side,-125*sign);
        assert(Math.abs(await panelWidth(side)-initial)<1,side+' dragged past default after widening');
        await ev('document.querySelector('+JSON.stringify(panelSelector(side))+').focus()');
        await runKey(call,side==='left'?'ArrowLeft':'ArrowRight',side==='left'?'ArrowLeft':'ArrowRight',side==='left'?37:39);
        assert(Math.abs(await panelWidth(side)-initial)<1,side+' keyboard narrowed below default');
      }
    }
    await ev("localStorage.setItem('fibo-panel-left','205');localStorage.setItem('fibo-panel-right','240')");
    await reloadPage({ignoreCache:true});
    await wait("Boolean(document.querySelector('.workspace-resize-handle.right'))");
    if(await ev("document.body.dataset.workspaceView!=='studio'"))await click('nav-studio');
    await wait("document.body.dataset.workspaceView==='studio'");
    for(const side of ['left','right'])assert(Math.abs(await panelWidth(side)-360)<1,'Stored undersized '+side+' panel bypassed its minimum');
    console.log('Panel resize passed: pointer, keyboard and saved widths.');
    const snapshot="JSON.parse(sessionStorage.getItem('fibo-workspace-layers-v2'))";
    const canvas=()=>ev(snapshot+"?.canvas");
    const imageCount=snapshot+".layers.filter(l=>l.path&&!l.referenceOnly).length";
    const fixtureSize=await ev("(async()=>{const i=new Image();i.src='/fixture.jpg';await i.decode();return {width:i.naturalWidth,height:i.naturalHeight,manual:false}})()");
    assert.deepEqual(await canvas(),fixtureSize,'Initial drop does not fit the first image');
    const removeTopImage=()=>ev("document.querySelector('#workspace-layer-list .input-tile[data-layer-id] .input-remove').click()");
    await removeTopImage();
    await wait(imageCount+"===1");
    assert.deepEqual(await canvas(),fixtureSize,'Removing one of two images resized the canvas');
    await removeTopImage();
    await wait(imageCount+"===0");
    assert.equal(await canvas(),null,'Removing the last image retained an automatic canvas size');
    await click('layer-undo');await wait(imageCount+"===1");
    assert.deepEqual(await canvas(),fixtureSize,'Undo failed to restore the canvas size');
    await click('layer-redo');await wait(imageCount+"===0");
    assert.equal(await canvas(),null,'Redo failed to clear the automatic canvas size');

    const reloadWithEmptyCanvas=async size=>{
      const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:"sessionStorage.setItem('fibo-workspace-layers-v2',JSON.stringify({layers:[],selected:null,counter:0,canvas:"+JSON.stringify(size)+"}));sessionStorage.removeItem('fibo-studio-draft-edit')"});
      await reloadPage({ignoreCache:true});
      await wait("Boolean(document.getElementById('nav-studio')?.onclick)");
      await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
      if(await ev("document.body.dataset.workspaceView!=='studio'"))await click('nav-studio');
      await wait("!document.getElementById('empty-stage-entry').hidden");
      assert.deepEqual(await canvas(),size,'Saved empty canvas fixture did not load');
      await ev("(async()=>{const b=await (await fetch('/fixture.jpg')).blob(),dt=new DataTransfer();dt.items.add(new File([b],'Bicycle.jpg',{type:'image/jpeg'}));window.qaFileDrag=dt;return true})()");
    };
    const previous={width:2172,height:2896,manual:false};
    await reloadWithEmptyCanvas(previous);
    await fileDrag('drop');await wait(imageCount+"===1");
    assert.deepEqual(await canvas(),fixtureSize,'A first drop reused stale auto-sized canvas dimensions');
    await click('layer-undo');await wait(imageCount+"===0");
    assert.deepEqual(await canvas(),previous,'Undo did not restore the pre-import canvas state');
    await click('layer-redo');await wait(imageCount+"===1");
    assert.deepEqual(await canvas(),fixtureSize,'Redo did not restore the image-sized canvas');
    const fixed={width:2172,height:2896,manual:true};
    await reloadWithEmptyCanvas(fixed);
    await fileDrag('drop');await wait(imageCount+"===1");
    assert.deepEqual(await canvas(),fixed,'A first drop overrode an intentionally sized canvas');
    await removeTopImage();await wait(imageCount+"===0");
    assert.deepEqual(await canvas(),fixed,'Removing the last image cleared an intentionally sized canvas');

    const rows=snapshot+".layers.filter(l=>!l.referenceOnly)", selected=snapshot+".selected";
    const composer=mode=>"!document.getElementById('"+mode+"-inputs').hidden";
    await reloadWithEmptyCanvas(previous);
    await addBlank();
    const uploadId=await ev(selected);
    await ev("(()=>{const f=document.getElementById('file-input');f.files=window.qaFileDrag.files;f.dispatchEvent(new Event('change'))})()");
    await wait(imageCount+"===1&&"+composer('edit'));
    assert.equal(await ev(selected),uploadId,'Upload replaced the original layer ID');
    assert.deepEqual(await canvas(),fixtureSize,'Upload reused stale canvas dimensions');
    await addBlank();
    const dropId=await ev(selected);
    const visibleRatio=await ev("(()=>{const r=document.getElementById('preview-stage').getBoundingClientRect();return r.width/r.height})()");
    await click('aspect-trigger');
    await wait("document.getElementById('aspect-menu').matches(':popover-open[data-positioned]')");
    await click('[data-aspect-choice="9:16"]',true);
    await wait("document.getElementById('aspect-value').textContent==='9:16'");
    assert.equal(await ev("(()=>{const r=document.getElementById('preview-stage').getBoundingClientRect();return r.width/r.height})()"),visibleRatio,'A generation preset resized the existing artwork');
    assert.deepEqual(await canvas(),fixtureSize,'A generation preset rewrote document dimensions');
    await ev("document.getElementById('generation-prompt').textContent='Keep this draft in undo'");
    await ev("(async()=>{const b=await (await fetch('/fixture.jpg')).blob(),dt=new DataTransfer();dt.items.add(new File([b],'Second Bicycle.jpg',{type:'image/jpeg'}));window.qaFileDrag=dt;return true})()");
    assert.equal(await fileDrag('dragenter'),true);
    await fileDrag('drop');
    await wait(imageCount+"===2&&"+composer('edit'));
    assert.equal(await ev(selected),dropId,'Drop must fill the selected blank even when it has a prompt');
    assert.equal(await ev(rows+".length"),2);
    assert.deepEqual(await canvas(),fixtureSize);
    await click('layer-undo');await wait(imageCount+"===1&&"+composer('generate'));
    assert.match(await ev("document.getElementById('generation-prompt').textContent"),/Keep this draft/);
    await click('layer-redo');await wait(imageCount+"===2&&"+composer('edit'));
    await click('layer-undo');await wait(imageCount+"===1&&"+composer('generate'));
    await openInspector();
    await click('#workspace-layer-list [data-layer-id="'+uploadId+'"] .input-slot',true);
    await wait(composer('edit'));
    await openInspector();
    await click('#workspace-layer-list [data-layer-id="'+dropId+'"] .input-slot',true);
    await wait(composer('generate'));
    await closeInspector();

    const submit=async prompt=>{
      await wait("!document.getElementById('generate-btn').disabled");
      await ev("document.getElementById('generation-prompt').textContent="+JSON.stringify(prompt));
      await ev("document.getElementById('generate-form').requestSubmit()");
    };
    await reloadWithEmptyCanvas(previous);
    const noPendingTile=async()=>{
      await wait("document.getElementById('preview-stage').getAttribute('aria-busy')==='true'&&!document.getElementById('stage-operation').hidden&&!document.getElementById('stage-operation-cancel').hidden");
      assert(await ev("document.getElementById('batch-carousel').hidden&&!document.getElementById('batch-carousel').childElementCount"),'An unfinished render must not add a tile or reserve space below the canvas');
    };
    const cancelHeld=async()=>{
      const cancellationCount=[...generatedJobs.values()].filter(j=>j.qaCancelled).length;
      await click('stage-operation-cancel');
      await wait("document.getElementById('preview-stage').getAttribute('aria-busy')!=='true'");
      assert.equal([...generatedJobs.values()].filter(j=>j.qaCancelled).length,cancellationCount+1,'The stage Cancel must reach the render API');
    };
    await submit('QA hold rendering');
    await noPendingTile();
    await cancelHeld();
    assert.equal(await ev(rows+".length"),0,'Cancellation leaves the empty document empty');
    await submit('QA cancelled');
    await wait("!document.getElementById('generate-btn').disabled");
    assert.equal(await ev(rows+".length"),0,'Cancelled first generation must not create a layer');
    await submit('QA first image');
    await wait(imageCount+"===1&&"+composer('edit'));
    assert.equal(await ev(rows+".length"),1);
    assert.deepEqual(await canvas(),fixtureSize,'First generation did not fit the image');

    await click('layer-undo');await wait(rows+".length===0&&"+composer('generate'));
    assert.deepEqual(await canvas(),previous);
    await click('layer-redo');await wait(imageCount+"===1&&"+composer('edit'));
    await addBlank();
    const generatedId=await ev(selected);
    await submit('QA fill blank');
    await wait(imageCount+"===2&&"+composer('edit'));
    assert.equal(await ev(selected),generatedId,'Generation replaced the selected blank ID');
    assert.equal(await ev(rows+".length"),2);
    assert.deepEqual(await canvas(),fixtureSize);
    await click('layer-undo');await wait(imageCount+"===1&&"+composer('generate'));
    await click('layer-redo');await wait(imageCount+"===2&&"+composer('edit'));
    await reloadWithEmptyCanvas(fixed);
    await submit('QA manual size');
    await wait(imageCount+"===1&&"+composer('edit'));
    assert.deepEqual(await canvas(),fixed,'Generation overrode manual size');
    await ev("fetch('/qa/library-fixture').then(r=>r.ok)");
    await reloadWithEmptyCanvas(previous);
    await click('nav-library');await wait("!!document.querySelector('.library-asset-card button[aria-haspopup=menu]')");
    await ev("document.querySelector('.library-asset-card button[aria-haspopup=menu]').click()");
    const libraryCanvasAction="Array.from(document.querySelectorAll('#asset-more-menu .ds-menu-item')).find(e=>e.textContent.trim()==='Add as canvas layer')";
    await wait("Boolean("+libraryCanvasAction+")");
    await ev(libraryCanvasAction+".click()");
    await wait(imageCount+"===1&&"+composer('edit'));
    assert.deepEqual(await canvas(),fixtureSize,'Library import reused stale canvas dimensions');
    await wait("document.getElementById('project-canvas-info').textContent.trim().startsWith('640')");
    const shot=await call('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(artifacts,'canvas-sizing-verified.png'),Buffer.from(shot.data,'base64'));
    const editSource=await ev(rows+"[0].path");
    await ev("document.getElementById('instruction').textContent='QA hold rendering'");
    await ev("document.getElementById('run-btn').click()");
    await noPendingTile();
    await ev("document.activeElement?.blur()");
    for(const [size,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await noPendingTile();
      await capture(size+'-studio-edit-rendering',width,height);
    }
    await cancelHeld();
    assert.equal(await ev(rows+"[0].path"),editSource,'Cancelled edit must not replace the layer');

    console.log('Blank layer flow passed: keyboard and pointer, composer switching, photo drops, offline render fixture, upload, Library, manual sizing and undo/redo.');

    // Use the same 640×426 photo as the manual Windows Photos comparison.
    const cropBox=sel=>ev("(()=>{const r=document.querySelector("+JSON.stringify(sel)+").getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()");
    const cropRect=()=>cropBox('#layer-crop-outline');
    const cropHandle=side=>'[data-crop-handle="'+side+'"]';
    const cropImage=()=>cropBox('#composition-canvas');
    const centerOf=r=>({x:r.x+r.w/2,y:r.y+r.h/2});
    const cropActive="!document.getElementById('layer-crop-outline').hidden";
    const cropBackdrop=()=>ev("getComputedStyle(document.getElementById('preview-stage')).backgroundImage");
    const cropSize=()=>ev("document.getElementById('crop-dimensions').textContent.match(/[0-9]+/g).map(Number)");
    const dragCrop=async(from,to)=>{
      await call('Input.dispatchMouseEvent',{type:'mousePressed',...from,button:'left',buttons:1,clickCount:1});
      for(let i=1;i<=5;i++)await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:from.x+(to.x-from.x)*i/5,y:from.y+(to.y-from.y)*i/5,button:'left',buttons:1});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',...to,button:'left',buttons:0,clickCount:1});
    };
    const sameFrame=(a,b)=>Object.keys(a).every(k=>Math.abs(a[k]-b[k])<1);
    const sameCenter=(a,b)=>Object.keys(centerOf(a)).every(k=>Math.abs(centerOf(a)[k]-centerOf(b)[k])<1);
    const cropClick=selector=>ev("document.querySelector("+JSON.stringify(selector)+").click()");
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
    for(const [view,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      await cropClick('[data-editor-mode=crop]');await wait(cropActive);
      const layout=await ev(`(()=>{
        const presets=document.querySelector('#crop-ratio-grid'),tiles=[...presets.querySelectorAll('button')],rotate=document.querySelector('.crop-transform-grid'),buttons=[...rotate.querySelectorAll('button')];
        return {
          columns:getComputedStyle(presets).gridTemplateColumns.split(' ').length,
          rotationRow:getComputedStyle(rotate).gridTemplateColumns.split(' ').length,
          position:tiles.slice(12,17).map(b=>b.dataset.cropRatio),
          count:tiles.length,
          allPresetIcons:tiles.every(b=>!!b.querySelector('svg')),
          iconActions:buttons.every(b=>!!b.getAttribute('aria-label')&&b.textContent.trim()===''&&!!b.querySelector('svg')),
          socialGrid:!!document.querySelector('#crop-social-grid'),
          active:tiles.filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.dataset.cropRatio),
          ticks:document.querySelectorAll('.crop-straighten-ticks i').length
        }
      })()`);
      assert.deepEqual(layout,{columns:4,rotationRow:4,position:['7:5','1:2','2:1','ig-story','ig-post'],count:22,allPresetIcons:true,iconActions:true,socialGrid:false,active:['free'],ticks:7},view+' Photos-style crop panel layout');
      const start=await cropRect(),image=await cropImage(),c=centerOf(start);
      const stage=await cropBox('#preview-stage');
      assert(sameFrame(start,stage)&&sameFrame(image,stage),view+' full Crop must line up with the canvas edges');
      await dragCrop(c,{x:c.x+24,y:c.y+16});
      assert.deepEqual(await cropSize(),[640,426],view+' dragging a full image drew a new frame');
      assert(sameFrame(await cropRect(),start),view+' full-frame pan moved frame');
      await call('Input.dispatchMouseEvent',{type:'mouseWheel',x:c.x+10,y:c.y-10,deltaX:0,deltaY:-240});
      await sleep(240);
      const zoomFrame=await cropRect(),zoomSize=await cropSize(),zoomImage=await cropImage();
      assert(sameFrame(start,zoomFrame),view+' wheel moved crop frame');
      assert(zoomImage.w>image.w*1.09&&zoomSize[0]>=574&&zoomSize[0]<=580&&zoomSize[1]>=382&&zoomSize[1]<=386,view+' wheel did not zoom the image under the frame: '+JSON.stringify({image,zoomImage,zoomSize}));
      await dragCrop(c,{x:c.x+9,y:c.y+8});
      const panImage=await cropImage(),panFrame=await cropRect();
      assert(sameFrame(zoomFrame,panFrame),view+' pan moved crop frame');
      assert(Math.abs(panImage.x-zoomImage.x-9)<1&&Math.abs(panImage.y-zoomImage.y-8)<1,view+' photo did not track pointer during pan');
      assert.deepEqual(await cropSize(),zoomSize,view+' pan changed crop dimensions');
      const edge=centerOf(await cropBox(cropHandle('e')));
      await dragCrop(edge,{x:edge.x-34,y:edge.y});
      const edgeFrame=await cropRect(),edgeSize=await cropSize();
      assert.equal(await cropBackdrop(),'none',view+' crop showed checkerboard around the photo after moving a handle');
      assert(await ev(`(()=>{
        const stage=document.getElementById('preview-stage'),frame=document.getElementById('layer-crop-outline');
        return getComputedStyle(stage).backgroundColor==='rgba(0, 0, 0, 0)'&&
          getComputedStyle(stage,'::before').clipPath.startsWith('polygon(evenodd,')&&
          !getComputedStyle(frame).boxShadow.includes('6000px');
      })()`),view+' the crop shade or backdrop still covers empty stage space');
      assert(edgeSize[0]<zoomSize[0]&&edgeSize[1]===zoomSize[1]&&sameCenter(edgeFrame,start),view+' Photos-style edge resize did not recenter or changed the wrong axis');
      const corner=centerOf(await cropBox(cropHandle('se'))),before=await cropImage();
      await dragCrop(corner,{x:corner.x-32,y:corner.y-28});
      const cornerSize=await cropSize(),after=await cropImage();
      assert(cornerSize[0]<edgeSize[0]&&cornerSize[1]<edgeSize[1]&&after.w>before.w*1.04&&sameCenter(await cropRect(),start),view+' corner resize failed to recenter and refit');
      await cropClick('#editor-zoom-in');await sleep(240);
      assert(await ev(cropActive),view+' zoom button exited Crop');
      const sliderSize=await cropSize();
      assert(sliderSize[0]<cornerSize[0],view+' zoom button did not adjust aperture contents');
      await ev("(()=>{const s=document.getElementById('editor-zoom-slider');s.value=Number(s.value)+80;s.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
      await sleep(240);
      assert(await ev(cropActive),view+' zoom slider exited Crop');
      const afterSlider=await cropSize();assert(afterSlider[0]<sliderSize[0],view+' slider did not zoom');
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});
      await call('Input.dispatchKeyEvent',{type:'keyUp',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});
      await wait("document.getElementById('crop-dimensions').textContent.startsWith("+JSON.stringify(sliderSize[0]+" × ")+")");
      await cropClick('#editor-fit');
      assert.deepEqual(await cropSize(),sliderSize,view+' Fit rewrote the crop');
      await ev("document.body.focus()");
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});
      await call('Input.dispatchKeyEvent',{type:'keyUp',key:'z',code:'KeyZ',windowsVirtualKeyCode:90,modifiers:2});
      await wait("document.getElementById('crop-dimensions').textContent.startsWith("+JSON.stringify(cornerSize[0]+" × ")+")");
      const morph=await ev(`(async()=>{
        const frame=document.querySelector('#layer-crop-outline'),photo=document.querySelector('#composition-canvas');
        const box=()=>{const f=frame.getBoundingClientRect(),i=photo.getBoundingClientRect();return {w:f.width,h:f.height,covered:f.left>=i.left-1&&f.top>=i.top-1&&f.right<=i.right+1&&f.bottom<=i.bottom+1}};
        const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        const choose=id=>document.querySelector('[data-crop-ratio="'+id+'"]').click();
        const start=box();choose('1:1');const initial=box();
        const samples=[];
        for(let i=0;i<4;i++){await nextFrame();samples.push(box());}
        const beforeRetarget=box();choose('9:16');const afterRetarget=box();
        await new Promise(resolve=>setTimeout(resolve,250));const end=box();
        return {start,initial,samples,beforeRetarget,afterRetarget,end};
      })()`);
      assert(Math.abs(morph.start.w-morph.initial.w)<1&&Math.abs(morph.start.h-morph.initial.h)<1,view+' ratio snapped at start');
      assert(morph.samples.some(f=>Math.abs(f.h-morph.start.h)>2||Math.abs(f.w-morph.start.w)>2),view+' ratio has no intermediate frames');
      assert(Math.abs(morph.beforeRetarget.w-morph.afterRetarget.w)<1&&Math.abs(morph.beforeRetarget.h-morph.afterRetarget.h)<1,view+' rapid preset change jumped');
      assert([morph.start,...morph.samples,morph.end].every(f=>f.covered)&&Math.abs(morph.end.w/morph.end.h-9/16)<.01,view+' mid-morph exposed empty pixels or missed target');
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await cropClick('[data-crop-ratio="1:1"]');
      const squareSize=await cropSize(),squareFrame=await cropRect();
      assert.equal(squareSize[0],squareSize[1],view+' square preset did not lock the ratio');
      assert(Math.abs(squareFrame.w-squareFrame.h)<1,view+' reduced-motion did not snap to the correct ratio');
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
      const turnMotion=await ev(`(async()=>{
        const stage=document.querySelector('#preview-stage'),frame=document.querySelector('#layer-crop-outline'),photo=stage.querySelector('.crop-turn-preview');
        const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
        const end=async()=>{for(let i=0;i<60&&stage.hasAttribute('data-crop-turn-motion');i++)await next()};
        const action=id=>document.querySelector('[data-crop-action="'+id+'"]').click();
        const choose=id=>document.querySelector('[data-crop-ratio="'+id+'"]').click();
        const sample=()=>{
          const visible=stage.hasAttribute('data-crop-turn-motion'),r=frame.getBoundingClientRect(),t=stage.getBoundingClientRect();
          if(!visible)return {visible,w:r.width,h:r.height};
          const m=new DOMMatrixReadOnly(getComputedStyle(photo).transform),inv=m.inverse();
          const ring=[...photo.style.clipPath.matchAll(/(-?[\\d.]+(?:e-?\\d+)?)px (-?[\\d.]+(?:e-?\\d+)?)px/gi)].map(v=>[Number(v[1]),Number(v[2])]);
          const corners=[[r.left,r.top],[r.right,r.top],[r.right,r.bottom],[r.left,r.bottom]];
          const covered=ring.length===4&&corners.every(([x,y])=>{
            const p=inv.transformPoint(new DOMPoint(x-t.left,y-t.top)),sign=ring.map(([a,b],i)=>{
              const [c,d]=ring[(i+1)%4],dx=c-a,dy=d-b;
              return (dx*(p.y-b)-dy*(p.x-a))/Math.hypot(dx,dy)*Math.hypot(m.a,m.b);
            });
            return sign.every(n=>n>=-1)||sign.every(n=>n<=1);
          });
          return {visible,covered,angle:Math.atan2(m.b,m.a)*180/Math.PI,w:r.width,h:r.height};
        };
        choose('original');await new Promise(resolve=>setTimeout(resolve,240));
        const start=sample();
        action('right');const initial=sample(),samples=[];
        for(let i=0;i<5;i++){await next();samples.push(sample());}
        const before=sample();action('left');const after=sample();
        await end();const reversed=sample();
        action('right');await next();await next();choose('9:16');
        const mixed=sample();await end();const finished=sample();
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));document.querySelector('[data-editor-mode=crop]').click();choose('1:1');
        await new Promise(resolve=>setTimeout(resolve,240));
        return {start,initial,samples,before,after,reversed,mixed,finished};
      })()`);
      assert(turnMotion.initial.visible&&Math.abs(turnMotion.initial.angle)<.1&&Math.abs(turnMotion.start.w-turnMotion.initial.w)<1,view+' rotation snapped at start');
      assert(turnMotion.samples.some(f=>f.angle>8&&f.angle<88&&Math.abs(f.w-turnMotion.start.w)>1),view+' rotation and frame have no intermediate motion');
      assert([turnMotion.initial,...turnMotion.samples,turnMotion.before,turnMotion.after,turnMotion.mixed].every(f=>f.covered),view+' rotation exposed outside-photo pixels: '+JSON.stringify(turnMotion));
      assert(Math.abs(turnMotion.before.angle-turnMotion.after.angle)<.1&&Math.abs(turnMotion.before.w-turnMotion.after.w)<1,view+' reversing rotation jumped');
      assert(!turnMotion.reversed.visible&&Math.abs(turnMotion.reversed.w-turnMotion.start.w)<1&&Math.abs(turnMotion.reversed.h-turnMotion.start.h)<1,view+' reverse rotation missed its original frame');
      assert(!turnMotion.finished.visible&&Math.abs(turnMotion.finished.w/turnMotion.finished.h-9/16)<.01,view+' rotate then select ratio missed target');
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      const instant=await ev(`(()=>{
        const stage=document.querySelector('#preview-stage'),size=()=>document.getElementById('crop-dimensions').textContent;
        document.querySelector('[data-crop-ratio="original"]').click();
        const before=size();document.querySelector('[data-crop-action="right"]').click();
        const after=size(),animated=stage.hasAttribute('data-crop-turn-motion');
        document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));document.querySelector('[data-editor-mode=crop]').click();document.querySelector('[data-crop-ratio="1:1"]').click();
        return {before,after,animated};
      })()`);
      assert(!instant.animated&&instant.before!==instant.after,view+' reduced motion did not apply rotation immediately');
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
      const screenshot=await call('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(path.join(artifacts,view+'-photos-crop-verified.png'),Buffer.from(screenshot.data,'base64'));
      await runKey(call,'Escape','Escape',27);await wait('!('+cropActive+')');
      assert.deepEqual(await canvas(),fixtureSize,view+' Escape committed a crop');
      assert.notEqual(await cropBackdrop(),'none',view+' crop changed the normal transparency preview');
      assert.equal(await ev(rows+"[0].path"),editSource,view+' navigating Crop modified source media');
      console.log('Photos Crop '+view+': '+[...zoomSize].join('×')+' after wheel, fixed frame on drag, handles recenter/refit, zoom buttons, undo, Esc.');
    }

    const cropResetOriginal=await ev(rows+"[0]"),cropResetOriginalSize=await canvas();
    await cropClick('[data-editor-mode=crop]');await wait(cropActive);
    await cropClick('[data-crop-ratio="1:1"]');
    const commitFrom=centerOf(await cropBox(cropHandle('se')));
    await dragCrop(commitFrom,{x:commitFrom.x-24,y:commitFrom.y-24});
    const [savedWidth,savedHeight]=await cropSize();
    // Blocking the image endpoint must not block a local geometry commit.
    const startCropHandoffProbe=()=>{
      const canvas=document.getElementById('composition-canvas'),ctx=canvas.getContext('2d');
      const fetchOriginal=window.fetch,encode=HTMLCanvasElement.prototype.toBlob;
      const clear=ctx.clearRect,draw=ctx.drawImage;
      const info={uploads:0,encodes:0,blankFrames:0};
      let blank=false,raf=0;
      ctx.clearRect=function(...args){blank=true;return clear.apply(this,args)};
      ctx.drawImage=function(...args){const value=draw.apply(this,args);blank=false;return value};
      window.fetch=function(input,init){
        if(String(input).includes('/gradio_api/upload')){info.uploads++;return Promise.reject(Error('Crop must not upload'));}
        return fetchOriginal(input,init);
      };
      HTMLCanvasElement.prototype.toBlob=function(...args){info.encodes++;return encode.apply(this,args);};
      const frame=()=>{if(blank&&!canvas.hidden)info.blankFrames++;raf=requestAnimationFrame(frame);};
      raf=requestAnimationFrame(frame);
      window.stopCropHandoffProbe=()=>{
        cancelAnimationFrame(raf);
        window.fetch=fetchOriginal;HTMLCanvasElement.prototype.toBlob=encode;
        ctx.clearRect=clear;ctx.drawImage=draw;
        return info;
      };
    };
    await ev('('+startCropHandoffProbe.toString()+')()');
    await cropClick('[data-editor-mode=select]');
    await wait('!('+cropActive+')&&'+rows+"[0].cropRecipe?.steps.length===1");
    await sleep(300);
    const cropHandoff=await ev("window.stopCropHandoffProbe()");
    console.log('Crop handoff trace: '+JSON.stringify(cropHandoff));
    assert.equal(await ev(rows+"[0].path"),editSource,'Crop replaced source media');
    assert.deepEqual(cropHandoff,{uploads:0,encodes:0,blankFrames:0},'Crop handoff used pixels or flashed blank');
    assert.deepEqual(await canvas(),{width:savedWidth,height:savedHeight,manual:false},'Commit did not save the dimensions shown in Crop');
    assert(await ev("!document.getElementById('project-revert').disabled&&document.getElementById('project-revert').getAttribute('aria-label')==='Reset selected layer'&&!document.getElementById('crop-reset')"));
    await call('Emulation.setDeviceMetricsOverride',{width:1260,height:820,deviceScaleFactor:1,mobile:false});
    const croppedResetFixture=await ev(snapshot);
    await click('project-save');
    await wait("document.getElementById('asset-dialog').open");
    await call('Input.insertText',{text:'Layer Reset QA'});
    await click('asset-dialog-submit');
    await wait("document.getElementById('project-current-name').textContent==='Layer Reset QA'&&!document.getElementById('project-revert').disabled");
    const savedTarget=savedProject.snapshot.workspace.layers.find(l=>l.id===savedProject.snapshot.workspace.selected);
    const other={id:'8'.repeat(32),path:savedTarget.path,name:'Other layer',opacity:63,placement:{x:5,y:5,w:80,h:90,angle:0}};
    const reference={id:'9'.repeat(32),path:savedTarget.path,name:'Keep reference',referenceOnly:true,width:640,height:426};
    const fixedCanvas={width:savedWidth+10,height:savedHeight+20,manual:true};
    const alter=l=>({...l,cropRecipe:undefined,path:'f'.repeat(32)+'.png',working:null,name:'Edited target',opacity:47,placement:{x:23,y:19,w:180,h:240,angle:12}});
    const resetTitle='Reset selected layer';
    const allLayers=snapshot+".layers";
    const seedReset=async(target,initial)=>{
      const state={layers:[target,other,reference],selected:target.id,canvas:fixedCanvas,counter:3};
      const source="sessionStorage.setItem('fibo-workspace-layers-v2',"+JSON.stringify(JSON.stringify(state))+");"+
        "sessionStorage.setItem('fibo-layer-initial-v1',"+JSON.stringify(JSON.stringify({[target.id]:initial}))+");"+
        "sessionStorage.removeItem('fibo-local-crop-draft-v1');";
      const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source});
      await reloadPage({ignoreCache:true});
      await wait("document.readyState==='complete'&&document.getElementById('project-revert')?.onclick&&!document.getElementById('project-revert').disabled&&"+rows+"[0].name==='Edited target'");
      await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
    };
    const menuReset=async(label)=>{
      const trigger="document.getElementById('project-workspace-more')";
      const open="document.getElementById('project-menu').matches(':popover-open')";
      // Background project-list refreshes can close the menu immediately.
      // Wait for the real trigger to open it and for it to stay open.
      for(let attempt=0;attempt<5;attempt++){
        if(!await ev(open)){
          await wait(trigger+"?.getBoundingClientRect().width>0&&!"+trigger+".disabled");
          await ev(trigger+".click()");
        }
        await sleep(200);
        if(await ev(open))break;
      }
      await wait(open);
      const expr="[...document.querySelectorAll('#project-menu button')].find(b=>b.textContent.trim()==="+JSON.stringify(label)+")";
      assert(await ev("(()=>{const b="+expr+";return b&&!b.disabled})()"),'Missing project menu action: '+label);
      return expr;
    };
    for(const [view,width,height] of views){
      await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
      // Compact exercises a newly added layer in a saved project. It has
      // no saved counterpart, so its checkpoint is its initial blank state.
      const initial=view==='wide'?savedTarget:{id:'7'.repeat(32),name:'New layer',path:null};
      await seedReset(alter({...initial,path:savedTarget.path}),initial);
      const before=await ev(allLayers),undoBefore=await ev(snapshot+".history.undo"),reads=projectReads,writes=projectWrites,uploads=uploadCount;
      const doReset=async()=>{
        if(view==='wide'){
          assert(await ev("(()=>{const r=document.getElementById('project-revert');return r.previousElementSibling.id==='layer-redo'&&r.getAttribute('aria-label')==='Reset selected layer'&&!!r.querySelector('svg path')})()"));
          await click('project-revert');
        }else await ev((await menuReset(resetTitle))+".click()");
      };
      if(view==='wide'){
        failProjectRead=true;await doReset();
        await wait("document.getElementById('queue-notice').textContent==='Saved version is unavailable.'");
        failProjectRead=false;
        assert.deepEqual(await ev(allLayers),before,'A failed read changed layers');
        await ev("document.getElementById('queue-notice').hidden=true");
        await capture('wide-layer-reset-toolbar',width,height,true);
      }else{
        const expr=await menuReset(resetTitle);
        assert(await ev(expr+".previousElementSibling?.textContent.trim()==='Redo layer edit'"));
        await runKey(call,'ArrowDown','ArrowDown',40);
        await runKey(call,'ArrowUp','ArrowUp',38);
        await wait("document.activeElement===document.querySelector('#project-menu button')&&document.activeElement.matches(':focus-visible')");
        const first=await ev("(()=>{const r=document.querySelector('#project-menu button').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
        await call('Input.dispatchMouseEvent',{type:'mouseMoved',...first});
        await capture('compact-layer-reset-menu',width,height,true);
        await runKey(call,'Escape','Escape',27);
        await wait("!document.getElementById('project-menu').matches(':popover-open')");
      }
      await doReset();
      await wait(rows+"[0].name==="+JSON.stringify(initial.name));
      const after=await ev(allLayers);
      assert.equal(after[0].id,initial.id);
      assert.equal(after[0].path,initial.path,'Reset restored the wrong media');
      assert.deepEqual(after[0].placement,initial.placement,'Reset restored the wrong placement');
      assert.equal(after[0].opacity,initial.opacity,'Reset restored the wrong opacity');
      assert.deepEqual(after.slice(1),before.slice(1),'Reset changed another layer or asset');
      assert.deepEqual(await canvas(),fixedCanvas,'Reset changed document dimensions');
      assert.equal(await ev(selected),initial.id);
      assert.equal(projectReads,reads+(view==='wide'?2:1));
      assert.equal(projectWrites,writes);assert.equal(uploadCount,uploads);
      assert(!await ev("document.getElementById('asset-dialog').open"),'Layer reset opened a dialog');
      assert.deepEqual(await ev(snapshot+".history.undo"),undoBefore,'Reset added an Undo step');
      assert(await ev("document.getElementById('layer-undo').disabled"),'Reset enabled Undo in an empty history');
      await ev("document.getElementById('queue-notice').hidden=true");
      const revert=await menuReset('Revert project to saved');
      const point=await ev("(()=>{const r=("+revert+").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()");
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point});
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point});
      await wait("document.querySelector('#asset-dialog[open] #asset-dialog-title')?.textContent==='Revert project to saved?'");
      await capture(view+'-revert-to-saved-dialog',width,height,true);
      assert.equal(await ev("document.activeElement.id"),'asset-dialog-cancel');
      await runKey(call,'Escape','Escape',27);
      await wait("!document.getElementById('asset-dialog').open");
      assert.deepEqual(await ev(allLayers),after,'Cancelling project revert changed layers');
      assert.equal(projectWrites,writes);assert.equal(uploadCount,uploads);
    }
    await ev((await menuReset('Revert project to saved'))+".click()");
    await wait("document.querySelector('#asset-dialog[open] #asset-dialog-title')?.textContent==='Revert project to saved?'");
    await click('asset-dialog-submit');
    await wait(rows+".length==="+savedProject.snapshot.workspace.layers.filter(l=>!l.referenceOnly).length+"&&"+selected+"==="+JSON.stringify(savedTarget.id));
    // An entirely unsaved workspace also stays intact when resetting.
    await ev("sessionStorage.removeItem('fibo-active-project-v1')");
    const initial={id:'6'.repeat(32),name:'Initial photo',path:savedTarget.path};
    await seedReset(alter(initial),initial);
    const noSave=[projectReads,projectWrites,uploadCount];
    await ev((await menuReset(resetTitle))+".click()");
    await wait(rows+"[0].name==='Initial photo'");
    assert.equal(await ev(allLayers+".length"),3);
    assert.deepEqual(await canvas(),fixedCanvas);
    assert.deepEqual([projectReads,projectWrites,uploadCount],noSave);
    await addBlank();
    await closeInspector();
    const added=await ev(selected);
    const checkpoint=await ev("JSON.parse(sessionStorage.getItem('fibo-layer-initial-v1')||'{}')["+JSON.stringify(added)+"]");
    assert(checkpoint?.id===added&&checkpoint.path===null,'Add layer did not register its initial checkpoint');
    // Reopen the real committed single-image crop, without a saved project.
    // The old Reset restored the original pixels inside the cropped canvas.
    await call('Emulation.setDeviceMetricsOverride',{width:1260,height:820,deviceScaleFactor:1,mobile:false});
    const reopenCroppedFixture=async()=>{
      const {identifier:cropTest}=await call('Page.addScriptToEvaluateOnNewDocument',{source:
        "sessionStorage.removeItem('fibo-active-project-v1');sessionStorage.removeItem('fibo-local-crop-draft-v1');"+
        "sessionStorage.setItem('fibo-workspace-layers-v2',"+JSON.stringify(JSON.stringify(croppedResetFixture))+");"+
        "sessionStorage.setItem('fibo-layer-initial-v1',"+JSON.stringify(JSON.stringify({[cropResetOriginal.id]:cropResetOriginal}))+");"});
      await reloadPage({ignoreCache:true});
      await wait("document.getElementById('project-revert')?.onclick&&!document.getElementById('project-revert').disabled&&"+rows+"[0].path==="+JSON.stringify(croppedResetFixture.layers.find(l=>l.id===croppedResetFixture.selected).path));
      await call('Page.removeScriptToEvaluateOnNewDocument',{identifier:cropTest});
      await wait("document.getElementById('source-img').complete&&document.getElementById('source-img').naturalWidth>0");
    };
    assert.notEqual(croppedResetFixture.canvas.width,cropResetOriginalSize.width,'Fixture did not resize on crop');
    for(const reopenCrop of [false,true]){
      await reopenCroppedFixture();
      assert.equal((await ev(rows)).length,1,'Fixture is not a single image');
      const croppedUndo=await ev(snapshot+".history.undo");
      assert(croppedUndo.at(-1)?.label==='Crop','Fixture lost the real crop history');
      if(reopenCrop){
        await cropClick('[data-editor-mode=crop]');await wait(cropActive);
        await cropClick('[data-crop-ratio="1:1"]');
      }
      await click('project-revert');
      await wait("!("+cropActive+")&&"+rows+"[0].path==="+JSON.stringify(cropResetOriginal.path)+"&&!"+rows+"[0].cropRecipe&&document.getElementById('source-img').complete");
      assert.deepEqual(await canvas(),croppedResetFixture.canvas,'Reset changed the document canvas (Crop open: '+reopenCrop+')');
      assert(!(await ev(snapshot+".history.undo")).some(e=>e.label==='Crop'),'Reset left a stale Crop undo');
      const baseLabel=await ev("document.getElementById('project-canvas-info').textContent");
      assert(baseLabel.includes(String(croppedResetFixture.canvas.width))&&baseLabel.includes(String(croppedResetFixture.canvas.height)),'Toolbar did not show preserved canvas dimensions');
    }
    console.log('Layer reset passed: crop canvas and other layers/assets retained; reset does not enter Undo.');
    const testA={...cropResetOriginal,name:"History fixture A",opacity:100,working:null};
    const testB={...other,opacity:100};
    const documentWith=(a,b)=>({layers:[a,b],selected:a.id,canvas:fixedCanvas,counter:2});
    const resetHistoryEntry=(label,a,b)=>({label,state:documentWith(a,b)});
    const testA20={...testA,opacity:20},testB30={...testB,opacity:30};
    const historySeed=async(a,b,undo=[],redo=[],initial=testA)=>{
      const state={...documentWith(a,b),history:{undo,redo}};
      const source="sessionStorage.removeItem('fibo-active-project-v1');sessionStorage.removeItem('fibo-local-crop-draft-v1');"
        +"sessionStorage.setItem('fibo-workspace-layers-v2',"+JSON.stringify(JSON.stringify(state))+");"
        +"sessionStorage.setItem('fibo-layer-initial-v1',"+JSON.stringify(JSON.stringify({[a.id]:initial,[b.id]:testB}))+");";
      const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source});
      await reloadPage({ignoreCache:true});
      await wait("document.getElementById('project-revert')?.onclick&&document.getElementById('project-revert').disabled==="+Boolean(a.locked)+"&&document.getElementById('source-img').naturalWidth>0");
      await call('Page.removeScriptToEvaluateOnNewDocument',{identifier});
    };
    const opacity=async()=>ev(rows+".map(l=>l.opacity??100)");
    const undoA=resetHistoryEntry('Opacity A',testA,testB);
    const undoB=resetHistoryEntry('Opacity B',testA20,testB);
    await historySeed(testA20,testB30,[undoA,undoB]);
    await click('project-revert');
    await wait(rows+"[0].opacity===100");
    assert.deepEqual((await ev(snapshot+".history.undo")).map(e=>e.label),["Opacity B"]);
    await click('layer-undo');await wait(rows+"[1].opacity===100");
    assert.deepEqual(await opacity(),[100,100],'Undo on B resurrected the reset edit on A');
    await click('layer-redo');await wait(rows+"[1].opacity===30");
    assert.deepEqual(await opacity(),[100,30],'Redo on B changed the reset layer A');
    await click('layer-undo');await wait(rows+"[1].opacity===100");
    await click('project-revert');
    await wait("document.getElementById('queue-notice').textContent==='This layer is already at its reset point.'");
    await click('layer-redo');await wait(rows+"[1].opacity===30");
    assert.deepEqual(await opacity(),[100,30],'No-op Reset cleared unrelated Redo');
    await historySeed(testA20,testB,[undoA],[resetHistoryEntry("Opacity B",testA20,testB30)]);
    await click('project-revert');await wait(rows+"[0].opacity===100");
    await click('layer-redo');await wait(rows+"[1].opacity===30");
    assert.deepEqual(await opacity(),[100,30],'Changed Reset cleared unrelated Redo');
    await historySeed(testA20,testB,[undoA]);
    await cropClick('[data-editor-mode=crop]');await wait(cropActive);
    await cropClick('[data-crop-ratio="1:1"]');
    await click('project-revert');await wait("!("+cropActive+")&&"+rows+"[0].opacity===100");
    assert.deepEqual(await canvas(),fixedCanvas,'Reset during Crop resized the document');
    assert.equal(await ev("sessionStorage.getItem('fibo-local-crop-draft-v1')"),null,'Reset left a persistent crop draft');
    await historySeed(testA20,testB,[undoA]);
    await cropClick('[data-editor-mode=mask]');
    await wait("!document.getElementById('mask-panel-title').closest('[hidden]')");
    await ev("document.getElementById('mask-invert').click()");
    await click('project-revert');
    await wait("!!document.getElementById('mask-panel-title').closest('[hidden]')&&"+rows+"[0].opacity===100");
    assert.deepEqual(await canvas(),fixedCanvas,'Reset during Mask resized the document');
    assert.equal(await ev("sessionStorage.getItem('fibo-studio-mask-draft')"),null,'Reset left a persistent mask draft');
    await historySeed({...testA20,locked:true},testB,[undoA]);
    assert.equal(await ev("document.getElementById('project-revert').getAttribute('aria-label')"),"Unlock the layer to reset it");
    await ev("document.getElementById('project-revert').click()");
    assert.deepEqual(await opacity(),[20,100],'Disabled Reset modified a locked layer');
    await call('Emulation.setDeviceMetricsOverride',{width:820,height:620,deviceScaleFactor:1,mobile:false});
    await ev("document.getElementById('project-workspace-more').click()");
    await wait("!!document.querySelector('#project-menu:popover-open')");
    assert(await ev("[...document.querySelectorAll('#project-menu button')].some(b=>b.disabled&&b.textContent.trim()==='Unlock the layer to reset it')"),'Compact menu did not explain locked Reset');
    await runKey(call,'Escape','Escape',27);
    await call('Emulation.setDeviceMetricsOverride',{width:1260,height:820,deviceScaleFactor:1,mobile:false});
    await click('layer-undo');await wait("!document.getElementById('project-revert').disabled");
    assert.equal(await ev("document.getElementById('project-revert').getAttribute('aria-label')"),"Reset selected layer");
    console.log('History regression passed: cross-layer Undo/Redo, preserved Redo, Crop and Mask drafts, and locked Reset.');
    await transformCheck();
    assert.deepEqual(errors,[]);
    if(write){
      if(fs.existsSync(baseline)&&fs.readdirSync(baseline).some(e=>e.endsWith('.png'))&&!args.includes('--replace'))throw Error('Existing baseline not replaced; use --replace only after visual review.');
      fs.mkdirSync(baseline,{recursive:true});
      for(const [name,data] of captures)fs.writeFileSync(path.join(baseline,name+'.png'),data);
      console.log('Recorded '+captures.length+' Settings, Studio, Home and Library baselines after visual review.');
    }else{
      const expected=fs.readdirSync(baseline).filter(n=>n.endsWith('.png')).sort();
      const actual=captures.map(([name])=>name+'.png').sort();
      assert.deepEqual(actual,expected,'Full approved screenshot inventory must be exercised, without duplicates.');
      if(problems.length)throw Error('VISUAL GATE BLOCKED: '+problems.join('; ')+'\nCandidate screenshots: '+artifacts);
      console.log('VISUAL GATE PASSED: '+captures.length+' screenshots; shared controls, keyboard focus, menus, tooltips, persistence and canvas drops passed.');
    }
  }finally{
    // On Windows the launcher can exit before its de-elevated Chrome child.
    if(ws?.readyState===WebSocket.OPEN){
      try{ws.send(JSON.stringify({id:2147483647,method:'Browser.close'}));}catch{}
      for(let i=0;i<14&&ws.readyState===WebSocket.OPEN;i++)await sleep(100);
    }
    if(profile&&process.platform==='win32'){
      const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
      const command=[
        '$profileArg = [regex]::Escape($env:FIBO_QA_OWN_PROFILE)',
        '$matched = @(Get-CimInstance Win32_Process | Where-Object {$_.CommandLine -match $profileArg -and $_.Name -eq "chrome.exe"})',
        'foreach($p in ($matched | Where-Object {$_.CommandLine -match "--headless=new" -and $_.CommandLine -notmatch "--type="})){ & "$env:SystemRoot\\System32\\taskkill.exe" /PID $p.ProcessId /T /F *> $null }',
        'foreach($p in (Get-CimInstance Win32_Process | Where-Object {$_.CommandLine -match $profileArg -and $_.Name -eq "chrome.exe"})){ Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop }',
      ].join('; ');
      const done=spawnSync(ps,['-NoProfile','-NonInteractive','-Command',command],{windowsHide:true,encoding:'utf8',timeout:12000,env:{...process.env,FIBO_QA_OWN_PROFILE:profile}});
      if(done.error||done.status!==0)console.warn('QA browser cleanup:',done.error?.message||done.stderr?.trim()||done.status);
    }else if(proc?.pid&&proc.exitCode===null&&proc.signalCode===null){
      proc.kill();
    }
    ws?.close();
    staticServer.closeAllConnections(); staticServer.close();
    if(profile){await sleep(250);try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3})}catch{}}
  }
}
main().then(()=>process.exit(0),error=>{console.error(error.stack);process.exit(1)});
