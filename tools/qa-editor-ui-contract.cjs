'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
module.exports=async ({call,ev,wait,click,reloadPage,artifacts,web,moduleName,generatedJobs,errors})=>{
 const source=fs.readFileSync(path.join(web,moduleName),'utf8');
 function slice(a,b){let i=source.indexOf(a),j=source.indexOf(b,i);assert(i>=0&&j>i,'Source boundary unavailable: '+a);return source.slice(i,j)}
 const cropCode=slice('function layerPixelSize(','function commitLayerCrop(')+slice('function applyCropTransform(','function canvasCropTransform(')+slice('const cropThumbnails=','const preparedCropInputs=');
 const maskCode=slice('function layerMaskRaster(','async function startCompositionMask(');
 const results=[];
 async function test(name,fn){try{const proof=await fn();results.push({name,passed:true,proof});console.log('PASS '+name+' '+JSON.stringify(proof??null))}catch(e){results.push({name,passed:false,error:e.message});console.log('FAIL '+name+': '+e.message)}}
 const browserFunction=async (fn,args)=>ev('('+fn.toString()+')('+args.map(x=>JSON.stringify(x)).join(',')+')');
 const id='d'.repeat(32),ref='9'.repeat(32);
 const layer={id,path:id+'.png',name:'QA Portrait',width:481,height:640,visible:true,placement:{x:0,y:0,w:481,h:640,angle:0}};
 const reference={id:ref,path:id+'.png',name:'QA reference',referenceOnly:true,width:481,height:640};
 async function seed(layers,selected){
  const state={layers,selected,counter:layers.length,canvas:{width:481,height:640,manual:false}};
  const script='sessionStorage.clear();sessionStorage.setItem("fibo-screen-v1",JSON.stringify({view:"studio",inspector:"layers"}));sessionStorage.setItem("fibo-workspace-layers-v2",'+JSON.stringify(JSON.stringify(state))+');';
  const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:script});
  try{await reloadPage({ignoreCache:true});await wait("document.body?.dataset.workspaceView==='studio'&&!!document.querySelector('#workspace-layer-list [data-selected]')")}finally{await call('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
 }
 const cropProof=await browserFunction(async function(code){
  const delay=ms=>new Promise(r=>setTimeout(r,ms));
  function data(a,b){const c=document.createElement('canvas');c.width=64;c.height=32;const x=c.getContext('2d');x.fillStyle=a;x.fillRect(0,0,32,32);x.fillStyle=b;x.fillRect(32,0,32,32);return c.toDataURL()}
  async function create(src){const i=new Image();i.src=src;await i.decode();return i}
  const a=data('red','blue'),b=data('lime','yellow'),imA=await create(a),imB=await create(b);
  const recipe={version:1,steps:[{x:0,y:0,w:32,h:32,turn:0,angle:0,flipX:false,flipY:false}]};
  const crop={path:'a',width:64,height:32,cropRecipe:recipe};
  const setup=new Function('compImage',code+';return syncCropThumbnail');
  function fixture(){const pending=[],requests=[];const fn=setup((key)=>{requests.push(key);let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});pending.push({key,resolve,reject});return {promise}});return {fn,pending,requests}}
  async function flush(){await delay(50)}
  async function pixel(url){const i=await create(url);const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d');x.drawImage(i,0,0);return {width:i.width,rgba:[...x.getImageData(4,4,1,1).data]}}
  const out={};
  {const f=fixture(),el=document.createElement('img');f.fn(el,crop,a);out.pendingOriginal=el.getAttribute('src')===a;f.pending[0].resolve(imA);await flush();out.crop=await pixel(el.src);f.fn(el,{...crop,cropRecipe:structuredClone(recipe)},a);out.equalRecipeRequestCount=f.requests.length;out.equalRecipeFlashesOriginal=el.getAttribute('src')===a;for(const p of f.pending)p.resolve(imA);await flush()}
  {const f=fixture(),el=document.createElement('img');f.fn(el,crop,a);f.pending[0].resolve(imA);await flush();f.fn(el,{...crop,path:'b'},b);out.sourceChangedRequests=f.requests.slice();for(const p of f.pending)p.resolve(p.key==='b'?imB:imA);await flush();out.newSource=await pixel(el.src)}
  {const f=fixture(),el=document.createElement('img');f.fn(el,crop,a);f.fn(el,{path:'b'},b);f.pending[0].resolve(imA);await flush();out.recycledSafe=el.getAttribute('src')===b}
  {const f=fixture(),el=document.createElement('img');f.fn(el,crop,a);f.pending[0].reject(Error('synthetic failure'));await flush();f.fn(el,{...crop},a);out.retryRequests=f.requests.length;for(const p of f.pending)p.resolve(imA);await flush()}
  return out;
 },[cropCode]);
 await test('crop pending never displays original',()=>assert.equal(cropProof.pendingOriginal,false));
 await test('crop rendered exact expected geometry and pixel',()=>assert.deepEqual(cropProof.crop,{width:32,rgba:[255,0,0,255]}));
 await test('equal recipe clone reuses correct thumbnail',()=>{assert.equal(cropProof.equalRecipeRequestCount,1);assert.equal(cropProof.equalRecipeFlashesOriginal,false)});
 await test('new source with same recipe produces new pixels',()=>{assert.deepEqual(cropProof.sourceChangedRequests,['a','b']);assert.deepEqual(cropProof.newSource,{width:32,rgba:[0,255,0,255]})});
 await test('recycled row ignores late result',()=>assert.equal(cropProof.recycledSafe,true));
 await test('failed crop decode retries',()=>assert.equal(cropProof.retryRequests,2));
 fs.writeFileSync(path.join(artifacts,'crop-proof.json'),JSON.stringify(cropProof,null,2));

 const mask=await browserFunction(function(code){
  const vals={radius:0,sourceWidth:128,kind:'half'};
  const $=()=>({value:String(vals.radius)});
  function paintMask(ctx,w,h){ctx.fillStyle='white';if(vals.kind==='full')ctx.fillRect(0,0,w,h);else if(vals.kind==='inverted')ctx.fillRect(w/2,0,w/2,h);else ctx.fillRect(0,0,w/2,h)}
  const f=new Function('$','paintMask','layerPixelSize','editorLayer','editorImage',code+';return layerMaskRaster')($,paintMask,()=>({width:vals.sourceWidth}),()=>null,()=>null);
  function measure(radius,kind,scale=1){vals.radius=radius;vals.kind=kind;const w=128*scale,h=64*scale,c=f(w,h),d=c.getContext('2d').getImageData(0,0,w,h).data;const alpha=(x,y)=>d[(y*w+x)*4+3];return {edge:alpha(0,0),left:alpha(w/2-1,Math.floor(h/2)),right:alpha(w/2,Math.floor(h/2)),far:alpha(w-1,h-1),band:[...Array(w)].map((_,x)=>alpha(x,Math.floor(h/2)))}}
  return {hard:measure(0,'half'),soft:measure(20,'half'),full:measure(20,'full'),invert:measure(20,'inverted'),scaled:measure(20,'half',0.5)};
 },[maskCode]);
 await test('layer visibility mask zero feather retains hard pixels',()=>{assert.equal(mask.hard.left,255);assert.equal(mask.hard.right,0)});
 await test('layer visibility mask feather softens only near edge',()=>{assert.equal(mask.soft.edge,255);assert.equal(mask.soft.far,0);assert(mask.soft.left<255&&mask.soft.right>0&&mask.soft.left>=mask.soft.right)});
 await test('full layer mask edge remains opaque at nonzero feather',()=>{assert(mask.full.band.every(x=>x===255));assert.equal(mask.full.edge,255);assert.equal(mask.full.far,255)});
 await test('invert and preview scale keep intended mask orientation',()=>{assert.equal(mask.invert.edge,0);assert.equal(mask.invert.far,255);assert(mask.scaled.left>=mask.scaled.right&&mask.scaled.right>0);assert(mask.scaled.band.filter(x=>x>0&&x<255).length < mask.soft.band.filter(x=>x>0&&x<255).length)});
 fs.writeFileSync(path.join(artifacts,'layer-mask-proof.json'),JSON.stringify(mask,null,2));
 async function ctrl(key,n,shift=false){const modifiers=2|(shift?8:0);await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code:'Key'+key.toUpperCase(),windowsVirtualKeyCode:n,modifiers});await call('Input.dispatchKeyEvent',{type:'keyUp',key,code:'Key'+key.toUpperCase(),windowsVirtualKeyCode:n,modifiers})}
 async function key(key,code,n){await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key,code,windowsVirtualKeyCode:n});await call('Input.dispatchKeyEvent',{type:'keyUp',key,code,windowsVirtualKeyCode:n})}
 await call('Emulation.setDeviceMetricsOverride',{width:1260,height:820,deviceScaleFactor:1,mobile:false});
 async function pasteTest(target){
  await wait("document.getElementById("+JSON.stringify(target)+")?.getBoundingClientRect().width>0");
  await call('Page.bringToFront');await call('Emulation.setFocusEmulationEnabled',{enabled:true});await wait('document.hasFocus()');
  const origin=await ev('location.origin');
  await call('Browser.grantPermissions',{origin,permissions:['clipboardReadWrite','clipboardSanitizedWrite']});
  await ev('(()=>{const e=document.getElementById('+JSON.stringify(target)+');e.focus();e.replaceChildren(document.createTextNode("ABCD"));const r=document.createRange();r.setStart(e.firstChild,1);r.setEnd(e.firstChild,3);const s=getSelection();s.removeAllRanges();s.addRange(r);window.__qaPaste=[];e.addEventListener("paste",x=>__qaPaste.push(x.isTrusted),{once:true,capture:true});})()');
  const fragment='<b>literal</b> α\nsecond';
  await ev('navigator.clipboard.write([new ClipboardItem({"text/plain":new Blob(['+JSON.stringify(fragment)+'],{type:"text/plain"}),"text/html":new Blob(["<b>HTML</b>"],{type:"text/html"})})])');
  await ctrl('v',86);await wait('window.__qaPaste?.length===1');
  const proof=await ev('(()=>{const e=document.getElementById('+JSON.stringify(target)+');return {trusted:__qaPaste[0],text:e.innerText,hasHtml:!!e.querySelector("b"),selection:getSelection()?.anchorNode?.textContent}})()');
  assert.equal(proof.trusted,true);assert.equal(proof.hasHtml,false);assert.equal(proof.text,'A'+fragment+'D');
  await ctrl('z',90);await wait('document.getElementById('+JSON.stringify(target)+').innerText==="ABCD"');
  await ctrl('y',89);await wait('document.getElementById('+JSON.stringify(target)+').innerText==='+JSON.stringify('A'+fragment+'D'));
  return proof;
 }
 await test('Edit trusted paste replaces selection and has native Undo/Redo',async()=>{await seed([layer,reference],id);return pasteTest('instruction')});
 await test('Edit mention keyboard selects valid asset and preserves text history',async()=>{
  await seed([layer,reference],id);await ev('(()=>{const e=document.getElementById("instruction");e.focus();e.replaceChildren();})()');
  await call('Input.insertText',{text:'Use @QA reference'});await wait('!document.getElementById("layer-mentions").hidden&&!!document.querySelector("#layer-mentions [role=option]")');
  const option=await ev('document.querySelector("#layer-mentions [role=option]").getAttribute("aria-selected")');assert.equal(option,'true');
  await key('Enter','Enter',13);await wait('document.querySelector("#instruction .image-tag")?.dataset.target==='+JSON.stringify(ref));
  await ctrl('z',90);await wait('!document.querySelector("#instruction .image-tag")&&document.getElementById("instruction").innerText.includes("@QA reference")');
  await ctrl('y',89);await wait('document.querySelector("#instruction .image-tag")?.dataset.target==='+JSON.stringify(ref));
 });
 await test('Generate trusted paste replaces selection and has native Undo/Redo',async()=>{const blank={id:'e'.repeat(32),name:'Blank',visible:true};await seed([blank],blank.id);return pasteTest('generation-prompt')});

 await test('rename visible focus contrast at least 3:1',async()=>{
  await seed([layer,reference],id);await ev('document.querySelector("#workspace-layer-list .layer-name").focus()');await key("F2","F2",113);await wait('!!document.querySelector("#workspace-layer-list .layer-name[data-renaming]")');const proof=await ev('(()=>{const n=document.querySelector("#workspace-layer-list .layer-name[data-renaming]");if(!n||document.activeElement!==n)throw Error("rename focus missing");const s=getComputedStyle(n),rgb=s=>s.match(/[\\d.]+/g).map(Number);const bg=rgb(s.backgroundColor),fg=rgb(s.outlineColor),a=fg[3]??1;const blended=fg.slice(0,3).map((v,i)=>v*a+bg[i]*(1-a));const l=vs=>vs.slice(0,3).map(v=>{const s=v/255;return s<=.04045?s/12.92:Math.pow((s+.055)/1.055,2.4)}).reduce((v,c,i)=>v+c*[.2126,.7152,.0722][i],0);return {bg,fg,ratio:(Math.max(l(bg),l(blended))+.05)/(Math.min(l(bg),l(blended))+.05),style:s.outlineStyle,width:s.outlineWidth};})()');
  fs.writeFileSync(path.join(artifacts,'rename-contrast.json'),JSON.stringify(proof,null,2));assert(proof.style!=='none'&&proof.ratio>=3,'computed rename contrast '+proof.ratio.toFixed(2)+':1');return proof;
 });
 await test('Settings selection survives reload and resolves writer',async()=>{
  await seed([layer,reference],id);for(const [mode,label] of [['gemini-cloud','Gemini'],['off','Direct prompt'],['qwen','Local']]){
   await ev('document.getElementById("nav-settings").click()');await wait("document.body.dataset.workspaceView==='settings'");await click('studio-settings-vgl');
   await ev('[...document.querySelectorAll("#studio-settings-vgl-menu button")].find(b=>b.textContent.includes('+JSON.stringify(label)+')&&!b.disabled).click()');
   await wait('localStorage.getItem("fibo-prompt-processing-v1")==='+JSON.stringify(mode));
   await reloadPage({ignoreCache:true});await wait('document.getElementById("studio-settings-vgl-value")?.textContent.includes('+JSON.stringify(label)+')');
  }
 });
 const selectionCode=slice('function captureSelectionRaster(','async function uploadSelectionRaster(')+slice('function updateFeatherPreview(','$("mask-feather").oninput');
 await test('AI selection binary raster and preview feather are source-coordinate truthful',async()=>{
  return browserFunction(function(code){
   const values={radius:20},maskCanvas=document.createElement('canvas'),label={},surface={width:64};
   const $=id=>id==='mask-feather'?{value:String(values.radius)}:id==='mask-feather-value'?label:{};
   function paint(ctx,w,h){ctx.fillStyle='rgba(255,255,255,0.49)';ctx.fillRect(0,0,w/2,h);ctx.fillStyle='rgba(255,255,255,0.51)';ctx.fillRect(w/2,0,w/2,h)}
   const f=new Function('$','layerPixelSize','editorLayer','editorImage','hasMask','paintMask','maskCanvas','maskSurface','bgCorrection',code+';return {captureSelectionRaster,updateFeatherPreview}')($,()=>({width:128,height:64}),()=>null,()=>null,true,paint,maskCanvas,surface,false);
   const out=f.captureSelectionRaster();f.updateFeatherPreview();const d=out.getContext('2d').getImageData(0,0,128,64).data;
   const pixels=[d[0],d[3],d[64*4],d[64*4+3]],filter=maskCanvas.style.filter;
   if(out.width!==128||out.height!==64||pixels.join(',')!=='0,255,255,255'||Math.abs(parseFloat(filter.slice(5))-20/6)>0.001||label.textContent!=='20 px')throw Error(JSON.stringify({pixels,filter,label}));
   return {pixels,filter,label:label.textContent};
  },[selectionCode]);
 });
 async function actualWriterRequest(mode,target){
  const blank={id:'e'.repeat(32),name:'Blank',visible:true};
  const instruction='QA writer '+mode+' '+target;
  await seed(target==='edit'?[layer,reference]:[blank],target==='edit'?id:blank.id);
  await ev('localStorage.setItem("fibo-prompt-processing-v1",'+JSON.stringify(mode)+')');await reloadPage({ignoreCache:true});
  const input=target==='edit'?'instruction':'generation-prompt',button=target==='edit'?'run-btn':'generate-btn';
  await wait('document.getElementById('+JSON.stringify(button)+')?.getBoundingClientRect().width>0&&!document.getElementById('+JSON.stringify(button)+').disabled');
  await ev('document.getElementById('+JSON.stringify(input)+').textContent='+JSON.stringify(instruction));
  if(target==='edit')await ev('document.getElementById("run-btn").click()');else await ev('document.getElementById("generate-form").requestSubmit()');
  for(let i=0;i<80;i++){const found=[...generatedJobs.values()].find(x=>x.instruction===instruction);if(found){assert.equal(found.vgl_writer,mode);return {mode,target,writer:found.vgl_writer}}await new Promise(r=>setTimeout(r,100))}
  throw Error('No matching render received by synthetic API');
 }
 for(const mode of ['qwen','gemini-cloud','off'])for(const target of ['edit','generate'])await test('Actual '+target+' request selects '+mode,()=>actualWriterRequest(mode,target));

 await test('background tool preview survives effect switches and revisit',async()=>{
  await seed([layer,reference],id);await call('Emulation.setFocusEmulationEnabled',{enabled:true});
  const open=async()=>{await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'3',code:'Digit3',windowsVirtualKeyCode:51,modifiers:1});await call('Input.dispatchKeyEvent',{type:'keyUp',key:'3',code:'Digit3',windowsVirtualKeyCode:51,modifiers:1})};
  const visible='document.body.classList.contains("background-mode")&&[...document.querySelectorAll("#bg-effect-options canvas")].some(c=>c.width>0&&c.getContext("2d").getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data[3]===255)';
  await open();await wait(visible);
  const first=await ev('document.querySelector("#bg-effect-options [data-bg-effect=remove] canvas").toDataURL()');
  const selections=await ev('[...document.querySelectorAll("#bg-effect-options [data-bg-effect]")].map(b=>b.dataset.bgEffect)');
  assert(selections.length>=2);for(const mode of selections){const selector='#bg-effect-options [data-bg-effect="'+mode+'"]';await ev('document.querySelector('+JSON.stringify(selector)+').click()');await wait('document.querySelector('+JSON.stringify(selector)+').getAttribute("aria-pressed")==="true"')}
  await open();await wait('!document.body.classList.contains("background-mode")');await open();await wait(visible);
  const revisit=await ev('document.querySelector("#bg-effect-options [data-bg-effect=remove] canvas").toDataURL()');
  assert.equal(revisit,first);return {selections,identicalThumbnail:true};
 });

 await test('reference limit remains enforced through keyboard mention insertion',async()=>{
  const refs=['1','2','3','4'].map(n=>({...reference,id:n.repeat(32),name:'Asset '+n}));
  await seed([layer,...refs],id);
  for(let i=1;i<=4;i++){
   await ev('document.getElementById("instruction").focus()');
   await call('Input.insertText',{text:' @Asset '+i});
   await wait('!document.getElementById("layer-mentions").hidden&&!!document.querySelector("#layer-mentions [role=option]")');
   await key('Enter','Enter',13);
   if(i<4)await wait('document.querySelectorAll("#instruction .image-tag").length==='+i);
  }
  assert.equal(await ev('document.querySelectorAll("#instruction .image-tag").length'),3);
 });
 await test('wide compact and touch style ownership evidence',async()=>{
  await seed([layer,reference],id);const snapshots=[];
  for(const [width,height,touch] of [[1260,820,false],[820,620,false],[820,620,true]]){
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:touch});await call('Emulation.setTouchEmulationEnabled',{enabled:touch});
   const sample=await ev('(()=>{const root=getComputedStyle(document.documentElement),body=getComputedStyle(document.body);return {tokens:["--surface-panel","--surface-popover","--surface-border","--surface-radius","--surface-shadow"].map(k=>[k,root.getPropertyValue(k).trim(),body.getPropertyValue(k).trim()]),move:getComputedStyle(document.getElementById("move-options")).display,coarse:matchMedia("(pointer:coarse)").matches,missingNames:[...document.querySelectorAll("#layers-pane button")].filter(b=>b.getClientRects().length&&!b.textContent.trim()&&!b.getAttribute("aria-label")&&!b.title).length}})()');
   assert.equal(sample.move,'none');assert.equal(sample.missingNames,0);assert.deepEqual(sample.tokens.map(row=>row.slice(1)),["#252525","#2b2b2b","#ffffff25","22px","0 18px 54px #0008"].map(value=>[value,value]));if(touch)assert(sample.coarse);snapshots.push({width,height,touch,...sample})
  }
  fs.writeFileSync(path.join(artifacts,'style-ownership.json'),JSON.stringify(snapshots,null,2));
  await call('Emulation.setTouchEmulationEnabled',{enabled:false});await call('Emulation.setDeviceMetricsOverride',{width:1260,height:820,deviceScaleFactor:1,mobile:false});return snapshots;
 });

 await test('legacy edit and generation drafts retain real content but cannot override writer setting',async()=>{
  const blank={id:'e'.repeat(32),name:'Legacy blank',visible:true,draft:{aspect:'1:1',fields:{'generation-prompt':'Legacy prompt preserved','generation-vgl-writer':'off','generation-steps':'4','generation-seed':'42','generation-image-count':'1'}}};
  await seed([blank],blank.id);await ev('localStorage.setItem("fibo-prompt-processing-v1","gemini-cloud")');await reloadPage({ignoreCache:true});
  await wait('document.getElementById("generation-prompt").innerText.includes("Legacy prompt preserved")');
  assert.equal(await ev('localStorage.getItem("fibo-prompt-processing-v1")'),'gemini-cloud');
  await seed([layer,reference],id);
  const editDraft={source:id+'.png',instruction:'Legacy edit preserved',stableInstruction:'Legacy edit preserved',fields:{'vgl-writer':'off','seed':'42','steps':'4','image-count':'1'}};
  const {identifier}=await call('Page.addScriptToEvaluateOnNewDocument',{source:'sessionStorage.setItem("fibo-studio-draft-edit",'+JSON.stringify(JSON.stringify(editDraft))+');'});
  try{await reloadPage({ignoreCache:true});await wait("document.body?.dataset.workspaceView==='studio'")}finally{await call('Page.removeScriptToEvaluateOnNewDocument',{identifier})}
  await wait('document.getElementById("instruction").innerText.includes("Legacy edit preserved")');assert.equal(await ev('localStorage.getItem("fibo-prompt-processing-v1")'),'gemini-cloud');
  return {writer:'gemini-cloud',legacyFieldsIgnored:true};
 });
 await test('crop retry clears actual failed composition decode only for the source',async()=>{
  const compositionCode=slice('function compImage(','function compPlacement(');
  return browserFunction(async function(code,compCode){
   const surface=document.createElement('canvas');surface.width=64;surface.height=32;surface.getContext('2d').fillRect(0,0,64,32);
   let attempts=0;
   function MockImage(){const img=new window.Image();const decode=img.decode.bind(img);img.decode=()=>++attempts===1?Promise.reject(Error('once')):decode();return img}
   const compositionImages=new Map(),compositionMasks=new Map();
   const f=new Function('compositionImages','compositionMasks','draftUploadUrl','scheduleCompositionRender','Image',compCode+code+';return syncCropThumbnail')(compositionImages,compositionMasks,()=>surface.toDataURL(),()=>{},MockImage);
   const element=document.createElement('img'),layer={path:'a',width:64,height:32,cropRecipe:{version:1,steps:[{x:0,y:0,w:32,h:32,turn:0,angle:0,flipX:false,flipY:false}]}};
   f(element,layer,surface.toDataURL());await new Promise(r=>setTimeout(r,60));f(element,layer,surface.toDataURL());await new Promise(r=>setTimeout(r,60));
   const im=new window.Image();im.src=element.src;await im.decode();if(attempts!==2||im.naturalWidth!==32)throw Error('actual composition decoder did not retry correct crop: '+JSON.stringify({attempts,width:im.naturalWidth}));
   return {attempts,width:im.naturalWidth};
  },[cropCode,compositionCode]);
 });
 await test('crop thumbnail retained entries are bounded',async()=>{
  return browserFunction(async function(code){
   const canvas=document.createElement('canvas');canvas.width=64;canvas.height=32;const img=new Image();img.src=canvas.toDataURL();await img.decode();
   const fun=new Function('compImage',code+';return {sync:syncCropThumbnail,count:()=>cropThumbnails.size}')(()=>({promise:Promise.resolve(img)}));
   const recipe={version:1,steps:[{x:0,y:0,w:32,h:32,turn:0,angle:0,flipX:false,flipY:false}]};
   for(let i=0;i<70;i++)fun.sync(document.createElement('img'),{path:String(i),width:64,height:32,cropRecipe:recipe},img.src);
   await new Promise(r=>setTimeout(r,100));const count=fun.count();if(count>64||count<1)throw Error('retained cache size '+count);return {count};
  },[cropCode]);
 });

 await test('no browser uncaught exceptions',()=>assert.deepEqual(errors,[]));
 const report={module:moduleName,total:results.length,passed:results.filter(x=>x.passed).length,failed:results.filter(x=>!x.passed).length,results};
 fs.writeFileSync(path.join(artifacts,'editor-ui-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));if(report.failed)throw Error(report.failed+' editor UI acceptance cases failed');
};
