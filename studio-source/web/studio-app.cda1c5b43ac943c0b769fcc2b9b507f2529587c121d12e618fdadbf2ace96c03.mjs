/** State-only editing policies. The Studio UI supplies IO and applies model changes. */
function createEditorHistory({ historyValue, compositionHistoryContent }) {
  function resetLayerHistory(stack,origin,target,canvas){
    // Preserve unrelated document fields and layer additions/deletions. Rewrite the
    // target only where it exists, so crossing an old state can't recover its edits.
    const fits=(snapshot)=>{
      const layers=snapshot.layers.filter(l=>!l.referenceOnly);
      const l=layers[0],c=snapshot.canvas;
      return layers.length===1&&l.id===target.id&&l.path&&!l.placement&&c?.manual===false&&
        c.width===l.width&&c.height===l.height;
    };
    let previous=origin,rebased={...origin,canvas,layers:origin.layers.map(l=>l.id===target.id?target:l)};
    const kept=[];
    for(let i=stack.length-1;i>=0;i--){
      const entry=stack[i],snapshot=entry.state;
      const carryCanvas=historyValue(snapshot.canvas||null)===historyValue(previous.canvas||null)||
        (fits(previous)&&fits(snapshot));
      const state={...snapshot,canvas:carryCanvas?rebased.canvas:snapshot.canvas,
        layers:snapshot.layers.map(l=>l.id===target.id?structuredClone(target):l)};
      if(compositionHistoryContent(state)!==compositionHistoryContent(rebased))kept.push({...entry,state});
      previous=snapshot;rebased=state;
    }
    return kept.reverse();
  }
  function step(from,to,current){
    const effect=compositionHistoryContent(current);
    let entry=from.pop(),pruned=false;
    while(entry&&compositionHistoryContent(entry.state)===effect){pruned=true;entry=from.pop();}
    if(entry)to.push({label:entry.label,state:current});
    return {entry,pruned};
  }
  function record(undo,redo,label,state){undo.push({label,state});redo.length=0;}
  return {record,step,resetLayer:resetLayerHistory};
}
async function persistEditorSnapshot({snapshot,project,title,materialize,request,json}){
  await materialize(snapshot);
  return title!==undefined
    ?request("/studio",json("POST",{name:title,snapshot}))
    :request("/"+project.id+"/studio",json("PUT",{expected_revision:project.revision,snapshot}));
}

function createDocumentCommands({ snapshot, content, record }) {
  return {
    commit(label, apply) {
      const before = snapshot();
      apply();
      if (content(before) === content(snapshot())) return false;
      record(label, before);
      return true;
    },
    // The history owner has already decided how to change the stacks for
    // Undo, Redo and Layer Reset. Applying those states must not record again.
    applyHistory(apply) { apply(); },
    hydrate(apply) { apply(); },
    // A saved path replaces the transient ID for the same pixels, not an edit.
    applyPersistedReference(apply) { apply(); },
  };
}
// Start the current layout and its controls within a single browser task.
function studioPromptProcessing(){
  try{const saved=localStorage.getItem("fibo-prompt-processing-v1");return ["off","gemini-cloud"].includes(saved)?saved:"qwen"}catch{return "qwen"}
}
const layout = document.getElementById("studio-layout");
const workspaceNodes = Array.from(layout.content.childNodes);
try {
  document.body.append(layout.content);

(()=>{var M0=Object.create;var Eo=Object.defineProperty;var N0=Object.getOwnPropertyDescriptor;var E0=Object.getOwnPropertyNames;var T0=Object.getPrototypeOf,O0=Object.prototype.hasOwnProperty;var Wt=(l,t)=>()=>{try{return t||l((t={exports:{}}).exports,t),t.exports}catch(a){throw t=0,a}};var C0=(l,t,a,e)=>{if(t&&typeof t=="object"||typeof t=="function")for(let n of E0(t))!O0.call(l,n)&&n!==a&&Eo(l,n,{get:()=>t[n],enumerable:!(e=N0(t,n))||e.enumerable});return l};var El=(l,t,a)=>(a=l!=null?M0(T0(l)):{},C0(t||!l||!l.__esModule?Eo(a,"default",{value:l,enumerable:!0}):a,l));var qo=Wt(_=>{"use strict";var Hi=Symbol.for("react.transitional.element"),x0=Symbol.for("react.portal"),D0=Symbol.for("react.fragment"),B0=Symbol.for("react.strict_mode"),_0=Symbol.for("react.profiler"),U0=Symbol.for("react.consumer"),H0=Symbol.for("react.context"),j0=Symbol.for("react.forward_ref"),q0=Symbol.for("react.suspense"),Y0=Symbol.for("react.memo"),Do=Symbol.for("react.lazy"),G0=Symbol.for("react.activity"),To=Symbol.iterator;function L0(l){return l===null||typeof l!="object"?null:(l=To&&l[To]||l["@@iterator"],typeof l=="function"?l:null)}var Bo={isMounted:function(){return!1},enqueueForceUpdate:function(){},enqueueReplaceState:function(){},enqueueSetState:function(){}},_o=Object.assign,Uo={};function Wa(l,t,a){this.props=l,this.context=t,this.refs=Uo,this.updater=a||Bo}Wa.prototype.isReactComponent={};Wa.prototype.setState=function(l,t){if(typeof l!="object"&&typeof l!="function"&&l!=null)throw Error("takes an object of state variables to update or a function which returns an object of state variables.");this.updater.enqueueSetState(this,l,t,"setState")};Wa.prototype.forceUpdate=function(l){this.updater.enqueueForceUpdate(this,l,"forceUpdate")};function Ho(){}Ho.prototype=Wa.prototype;function ji(l,t,a){this.props=l,this.context=t,this.refs=Uo,this.updater=a||Bo}var qi=ji.prototype=new Ho;qi.constructor=ji;_o(qi,Wa.prototype);qi.isPureReactComponent=!0;var Oo=Array.isArray;function Ui(){}var al={H:null,A:null,T:null,S:null},jo=Object.prototype.hasOwnProperty;function Yi(l,t,a){var e=a.ref;return{$$typeof:Hi,type:l,key:t,ref:e!==void 0?e:null,props:a}}function Z0(l,t){return Yi(l.type,t,l.props)}function Gi(l){return typeof l=="object"&&l!==null&&l.$$typeof===Hi}function V0(l){var t={"=":"=0",":":"=2"};return"$"+l.replace(/[=:]/g,function(a){return t[a]})}var Co=/\/+/g;function _i(l,t){return typeof l=="object"&&l!==null&&l.key!=null?V0(""+l.key):t.toString(36)}function Q0(l){switch(l.status){case"fulfilled":return l.value;case"rejected":throw l.reason;default:switch(typeof l.status=="string"?l.then(Ui,Ui):(l.status="pending",l.then(function(t){l.status==="pending"&&(l.status="fulfilled",l.value=t)},function(t){l.status==="pending"&&(l.status="rejected",l.reason=t)})),l.status){case"fulfilled":return l.value;case"rejected":throw l.reason}}throw l}function Ja(l,t,a,e,n){var u=typeof l;(u==="undefined"||u==="boolean")&&(l=null);var i=!1;if(l===null)i=!0;else switch(u){case"bigint":case"string":case"number":i=!0;break;case"object":switch(l.$$typeof){case Hi:case x0:i=!0;break;case Do:return i=l._init,Ja(i(l._payload),t,a,e,n)}}if(i)return n=n(l),i=e===""?"."+_i(l,0):e,Oo(n)?(a="",i!=null&&(a=i.replace(Co,"$&/")+"/"),Ja(n,t,a,"",function(d){return d})):n!=null&&(Gi(n)&&(n=Z0(n,a+(n.key==null||l&&l.key===n.key?"":(""+n.key).replace(Co,"$&/")+"/")+i)),t.push(n)),1;i=0;var c=e===""?".":e+":";if(Oo(l))for(var f=0;f<l.length;f++)e=l[f],u=c+_i(e,f),i+=Ja(e,t,a,u,n);else if(f=L0(l),typeof f=="function")for(l=f.call(l),f=0;!(e=l.next()).done;)e=e.value,u=c+_i(e,f++),i+=Ja(e,t,a,u,n);else if(u==="object"){if(typeof l.then=="function")return Ja(Q0(l),t,a,e,n);throw t=String(l),Error("Objects are not valid as a React child (found: "+(t==="[object Object]"?"object with keys {"+Object.keys(l).join(", ")+"}":t)+"). If you meant to render a collection of children, use an array instead.")}return i}function In(l,t,a){if(l==null)return l;var e=[],n=0;return Ja(l,e,"","",function(u){return t.call(a,u,n++)}),e}function X0(l){if(l._status===-1){var t=l._result;t=t(),t.then(function(a){(l._status===0||l._status===-1)&&(l._status=1,l._result=a)},function(a){(l._status===0||l._status===-1)&&(l._status=2,l._result=a)}),l._status===-1&&(l._status=0,l._result=t)}if(l._status===1)return l._result.default;throw l._result}var xo=typeof reportError=="function"?reportError:function(l){if(typeof window=="object"&&typeof window.ErrorEvent=="function"){var t=new window.ErrorEvent("error",{bubbles:!0,cancelable:!0,message:typeof l=="object"&&l!==null&&typeof l.message=="string"?String(l.message):String(l),error:l});if(!window.dispatchEvent(t))return}else if(typeof process=="object"&&typeof process.emit=="function"){process.emit("uncaughtException",l);return}console.error(l)},k0={map:In,forEach:function(l,t,a){In(l,function(){t.apply(this,arguments)},a)},count:function(l){var t=0;return In(l,function(){t++}),t},toArray:function(l){return In(l,function(t){return t})||[]},only:function(l){if(!Gi(l))throw Error("React.Children.only expected to receive a single React element child.");return l}};_.Activity=G0;_.Children=k0;_.Component=Wa;_.Fragment=D0;_.Profiler=_0;_.PureComponent=ji;_.StrictMode=B0;_.Suspense=q0;_.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE=al;_.__COMPILER_RUNTIME={__proto__:null,c:function(l){return al.H.useMemoCache(l)}};_.cache=function(l){return function(){return l.apply(null,arguments)}};_.cacheSignal=function(){return null};_.cloneElement=function(l,t,a){if(l==null)throw Error("The argument must be a React element, but you passed "+l+".");var e=_o({},l.props),n=l.key;if(t!=null)for(u in t.key!==void 0&&(n=""+t.key),t)!jo.call(t,u)||u==="key"||u==="__self"||u==="__source"||u==="ref"&&t.ref===void 0||(e[u]=t[u]);var u=arguments.length-2;if(u===1)e.children=a;else if(1<u){for(var i=Array(u),c=0;c<u;c++)i[c]=arguments[c+2];e.children=i}return Yi(l.type,n,e)};_.createContext=function(l){return l={$$typeof:H0,_currentValue:l,_currentValue2:l,_threadCount:0,Provider:null,Consumer:null},l.Provider=l,l.Consumer={$$typeof:U0,_context:l},l};_.createElement=function(l,t,a){var e,n={},u=null;if(t!=null)for(e in t.key!==void 0&&(u=""+t.key),t)jo.call(t,e)&&e!=="key"&&e!=="__self"&&e!=="__source"&&(n[e]=t[e]);var i=arguments.length-2;if(i===1)n.children=a;else if(1<i){for(var c=Array(i),f=0;f<i;f++)c[f]=arguments[f+2];n.children=c}if(l&&l.defaultProps)for(e in i=l.defaultProps,i)n[e]===void 0&&(n[e]=i[e]);return Yi(l,u,n)};_.createRef=function(){return{current:null}};_.forwardRef=function(l){return{$$typeof:j0,render:l}};_.isValidElement=Gi;_.lazy=function(l){return{$$typeof:Do,_payload:{_status:-1,_result:l},_init:X0}};_.memo=function(l,t){return{$$typeof:Y0,type:l,compare:t===void 0?null:t}};_.startTransition=function(l){var t=al.T,a={};al.T=a;try{var e=l(),n=al.S;n!==null&&n(a,e),typeof e=="object"&&e!==null&&typeof e.then=="function"&&e.then(Ui,xo)}catch(u){xo(u)}finally{t!==null&&a.types!==null&&(t.types=a.types),al.T=t}};_.unstable_useCacheRefresh=function(){return al.H.useCacheRefresh()};_.use=function(l){return al.H.use(l)};_.useActionState=function(l,t,a){return al.H.useActionState(l,t,a)};_.useCallback=function(l,t){return al.H.useCallback(l,t)};_.useContext=function(l){return al.H.useContext(l)};_.useDebugValue=function(){};_.useDeferredValue=function(l,t){return al.H.useDeferredValue(l,t)};_.useEffect=function(l,t){return al.H.useEffect(l,t)};_.useEffectEvent=function(l){return al.H.useEffectEvent(l)};_.useId=function(){return al.H.useId()};_.useImperativeHandle=function(l,t,a){return al.H.useImperativeHandle(l,t,a)};_.useInsertionEffect=function(l,t){return al.H.useInsertionEffect(l,t)};_.useLayoutEffect=function(l,t){return al.H.useLayoutEffect(l,t)};_.useMemo=function(l,t){return al.H.useMemo(l,t)};_.useOptimistic=function(l,t){return al.H.useOptimistic(l,t)};_.useReducer=function(l,t,a){return al.H.useReducer(l,t,a)};_.useRef=function(l){return al.H.useRef(l)};_.useState=function(l){return al.H.useState(l)};_.useSyncExternalStore=function(l,t,a){return al.H.useSyncExternalStore(l,t,a)};_.useTransition=function(){return al.H.useTransition()};_.version="19.2.7"});var zl=Wt(($p,Yo)=>{"use strict";Yo.exports=qo()});var lr=Wt(fl=>{"use strict";function wi(l,t){var a=l.length;l.push(t);l:for(;0<a;){var e=a-1>>>1,n=l[e];if(0<tu(n,t))l[e]=t,l[a]=n,a=e;else break l}}function yt(l){return l.length===0?null:l[0]}function eu(l){if(l.length===0)return null;var t=l[0],a=l.pop();if(a!==t){l[0]=a;l:for(var e=0,n=l.length,u=n>>>1;e<u;){var i=2*(e+1)-1,c=l[i],f=i+1,d=l[f];if(0>tu(c,a))f<n&&0>tu(d,c)?(l[e]=d,l[f]=a,e=f):(l[e]=c,l[i]=a,e=i);else if(f<n&&0>tu(d,a))l[e]=d,l[f]=a,e=f;else break l}}return t}function tu(l,t){var a=l.sortIndex-t.sortIndex;return a!==0?a:l.id-t.id}fl.unstable_now=void 0;typeof performance=="object"&&typeof performance.now=="function"?(ws=performance,fl.unstable_now=function(){return ws.now()}):(Qi=Date,Ks=Qi.now(),fl.unstable_now=function(){return Qi.now()-Ks});var ws,Qi,Ks,Ot=[],Ft=[],hh=1,lt=null,Bl=3,Ki=!1,Fe=!1,$e=!1,Ji=!1,Fs=typeof setTimeout=="function"?setTimeout:null,$s=typeof clearTimeout=="function"?clearTimeout:null,Js=typeof setImmediate<"u"?setImmediate:null;function au(l){for(var t=yt(Ft);t!==null;){if(t.callback===null)eu(Ft);else if(t.startTime<=l)eu(Ft),t.sortIndex=t.expirationTime,wi(Ot,t);else break;t=yt(Ft)}}function Wi(l){if($e=!1,au(l),!Fe)if(yt(Ot)!==null)Fe=!0,ae||(ae=!0,te());else{var t=yt(Ft);t!==null&&Fi(Wi,t.startTime-l)}}var ae=!1,Ie=-1,Is=5,Ps=-1;function Rs(){return Ji?!0:!(fl.unstable_now()-Ps<Is)}function Xi(){if(Ji=!1,ae){var l=fl.unstable_now();Ps=l;var t=!0;try{l:{Fe=!1,$e&&($e=!1,$s(Ie),Ie=-1),Ki=!0;var a=Bl;try{t:{for(au(l),lt=yt(Ot);lt!==null&&!(lt.expirationTime>l&&Rs());){var e=lt.callback;if(typeof e=="function"){lt.callback=null,Bl=lt.priorityLevel;var n=e(lt.expirationTime<=l);if(l=fl.unstable_now(),typeof n=="function"){lt.callback=n,au(l),t=!0;break t}lt===yt(Ot)&&eu(Ot),au(l)}else eu(Ot);lt=yt(Ot)}if(lt!==null)t=!0;else{var u=yt(Ft);u!==null&&Fi(Wi,u.startTime-l),t=!1}}break l}finally{lt=null,Bl=a,Ki=!1}t=void 0}}finally{t?te():ae=!1}}}var te;typeof Js=="function"?te=function(){Js(Xi)}:typeof MessageChannel<"u"?(ki=new MessageChannel,Ws=ki.port2,ki.port1.onmessage=Xi,te=function(){Ws.postMessage(null)}):te=function(){Fs(Xi,0)};var ki,Ws;function Fi(l,t){Ie=Fs(function(){l(fl.unstable_now())},t)}fl.unstable_IdlePriority=5;fl.unstable_ImmediatePriority=1;fl.unstable_LowPriority=4;fl.unstable_NormalPriority=3;fl.unstable_Profiling=null;fl.unstable_UserBlockingPriority=2;fl.unstable_cancelCallback=function(l){l.callback=null};fl.unstable_forceFrameRate=function(l){0>l||125<l?console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported"):Is=0<l?Math.floor(1e3/l):5};fl.unstable_getCurrentPriorityLevel=function(){return Bl};fl.unstable_next=function(l){switch(Bl){case 1:case 2:case 3:var t=3;break;default:t=Bl}var a=Bl;Bl=t;try{return l()}finally{Bl=a}};fl.unstable_requestPaint=function(){Ji=!0};fl.unstable_runWithPriority=function(l,t){switch(l){case 1:case 2:case 3:case 4:case 5:break;default:l=3}var a=Bl;Bl=l;try{return t()}finally{Bl=a}};fl.unstable_scheduleCallback=function(l,t,a){var e=fl.unstable_now();switch(typeof a=="object"&&a!==null?(a=a.delay,a=typeof a=="number"&&0<a?e+a:e):a=e,l){case 1:var n=-1;break;case 2:n=250;break;case 5:n=1073741823;break;case 4:n=1e4;break;default:n=5e3}return n=a+n,l={id:hh++,callback:t,priorityLevel:l,startTime:a,expirationTime:n,sortIndex:-1},a>e?(l.sortIndex=a,wi(Ft,l),yt(Ot)===null&&l===yt(Ft)&&($e?($s(Ie),Ie=-1):$e=!0,Fi(Wi,a-e))):(l.sortIndex=n,wi(Ot,l),Fe||Ki||(Fe=!0,ae||(ae=!0,te()))),l};fl.unstable_shouldYield=Rs;fl.unstable_wrapCallback=function(l){var t=Bl;return function(){var a=Bl;Bl=t;try{return l.apply(this,arguments)}finally{Bl=a}}}});var ar=Wt((_y,tr)=>{"use strict";tr.exports=lr()});var nr=Wt(Ul=>{"use strict";var vh=zl();function er(l){var t="https://react.dev/errors/"+l;if(1<arguments.length){t+="?args[]="+encodeURIComponent(arguments[1]);for(var a=2;a<arguments.length;a++)t+="&args[]="+encodeURIComponent(arguments[a])}return"Minified React error #"+l+"; visit "+t+" for the full message or use the non-minified dev environment for full errors and additional helpful warnings."}function $t(){}var _l={d:{f:$t,r:function(){throw Error(er(522))},D:$t,C:$t,L:$t,m:$t,X:$t,S:$t,M:$t},p:0,findDOMNode:null},ph=Symbol.for("react.portal");function yh(l,t,a){var e=3<arguments.length&&arguments[3]!==void 0?arguments[3]:null;return{$$typeof:ph,key:e==null?null:""+e,children:l,containerInfo:t,implementation:a}}var Pe=vh.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;function nu(l,t){if(l==="font")return"";if(typeof t=="string")return t==="use-credentials"?t:""}Ul.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE=_l;Ul.createPortal=function(l,t){var a=2<arguments.length&&arguments[2]!==void 0?arguments[2]:null;if(!t||t.nodeType!==1&&t.nodeType!==9&&t.nodeType!==11)throw Error(er(299));return yh(l,t,null,a)};Ul.flushSync=function(l){var t=Pe.T,a=_l.p;try{if(Pe.T=null,_l.p=2,l)return l()}finally{Pe.T=t,_l.p=a,_l.d.f()}};Ul.preconnect=function(l,t){typeof l=="string"&&(t?(t=t.crossOrigin,t=typeof t=="string"?t==="use-credentials"?t:"":void 0):t=null,_l.d.C(l,t))};Ul.prefetchDNS=function(l){typeof l=="string"&&_l.d.D(l)};Ul.preinit=function(l,t){if(typeof l=="string"&&t&&typeof t.as=="string"){var a=t.as,e=nu(a,t.crossOrigin),n=typeof t.integrity=="string"?t.integrity:void 0,u=typeof t.fetchPriority=="string"?t.fetchPriority:void 0;a==="style"?_l.d.S(l,typeof t.precedence=="string"?t.precedence:void 0,{crossOrigin:e,integrity:n,fetchPriority:u}):a==="script"&&_l.d.X(l,{crossOrigin:e,integrity:n,fetchPriority:u,nonce:typeof t.nonce=="string"?t.nonce:void 0})}};Ul.preinitModule=function(l,t){if(typeof l=="string")if(typeof t=="object"&&t!==null){if(t.as==null||t.as==="script"){var a=nu(t.as,t.crossOrigin);_l.d.M(l,{crossOrigin:a,integrity:typeof t.integrity=="string"?t.integrity:void 0,nonce:typeof t.nonce=="string"?t.nonce:void 0})}}else t==null&&_l.d.M(l)};Ul.preload=function(l,t){if(typeof l=="string"&&typeof t=="object"&&t!==null&&typeof t.as=="string"){var a=t.as,e=nu(a,t.crossOrigin);_l.d.L(l,a,{crossOrigin:e,integrity:typeof t.integrity=="string"?t.integrity:void 0,nonce:typeof t.nonce=="string"?t.nonce:void 0,type:typeof t.type=="string"?t.type:void 0,fetchPriority:typeof t.fetchPriority=="string"?t.fetchPriority:void 0,referrerPolicy:typeof t.referrerPolicy=="string"?t.referrerPolicy:void 0,imageSrcSet:typeof t.imageSrcSet=="string"?t.imageSrcSet:void 0,imageSizes:typeof t.imageSizes=="string"?t.imageSizes:void 0,media:typeof t.media=="string"?t.media:void 0})}};Ul.preloadModule=function(l,t){if(typeof l=="string")if(t){var a=nu(t.as,t.crossOrigin);_l.d.m(l,{as:typeof t.as=="string"&&t.as!=="script"?t.as:void 0,crossOrigin:a,integrity:typeof t.integrity=="string"?t.integrity:void 0})}else _l.d.m(l)};Ul.requestFormReset=function(l){_l.d.r(l)};Ul.unstable_batchedUpdates=function(l,t){return l(t)};Ul.useFormState=function(l,t,a){return Pe.H.useFormState(l,t,a)};Ul.useFormStatus=function(){return Pe.H.useHostTransitionStatus()};Ul.version="19.2.7"});var $i=Wt((Hy,ir)=>{"use strict";function ur(){if(!(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__>"u"||typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE!="function"))try{__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(ur)}catch(l){console.error(l)}}ur(),ir.exports=nr()});var g0=Wt(xi=>{"use strict";var Sl=ar(),_d=zl(),gh=$i();function A(l){var t="https://react.dev/errors/"+l;if(1<arguments.length){t+="?args[]="+encodeURIComponent(arguments[1]);for(var a=2;a<arguments.length;a++)t+="&args[]="+encodeURIComponent(arguments[a])}return"Minified React error #"+l+"; visit "+t+" for the full message or use the non-minified dev environment for full errors and additional helpful warnings."}function Ud(l){return!(!l||l.nodeType!==1&&l.nodeType!==9&&l.nodeType!==11)}function Ln(l){var t=l,a=l;if(l.alternate)for(;t.return;)t=t.return;else{l=t;do t=l,(t.flags&4098)!==0&&(a=t.return),l=t.return;while(l)}return t.tag===3?a:null}function Hd(l){if(l.tag===13){var t=l.memoizedState;if(t===null&&(l=l.alternate,l!==null&&(t=l.memoizedState)),t!==null)return t.dehydrated}return null}function jd(l){if(l.tag===31){var t=l.memoizedState;if(t===null&&(l=l.alternate,l!==null&&(t=l.memoizedState)),t!==null)return t.dehydrated}return null}function cr(l){if(Ln(l)!==l)throw Error(A(188))}function bh(l){var t=l.alternate;if(!t){if(t=Ln(l),t===null)throw Error(A(188));return t!==l?null:l}for(var a=l,e=t;;){var n=a.return;if(n===null)break;var u=n.alternate;if(u===null){if(e=n.return,e!==null){a=e;continue}break}if(n.child===u.child){for(u=n.child;u;){if(u===a)return cr(n),l;if(u===e)return cr(n),t;u=u.sibling}throw Error(A(188))}if(a.return!==e.return)a=n,e=u;else{for(var i=!1,c=n.child;c;){if(c===a){i=!0,a=n,e=u;break}if(c===e){i=!0,e=n,a=u;break}c=c.sibling}if(!i){for(c=u.child;c;){if(c===a){i=!0,a=u,e=n;break}if(c===e){i=!0,e=u,a=n;break}c=c.sibling}if(!i)throw Error(A(189))}}if(a.alternate!==e)throw Error(A(190))}if(a.tag!==3)throw Error(A(188));return a.stateNode.current===a?l:t}function qd(l){var t=l.tag;if(t===5||t===26||t===27||t===6)return l;for(l=l.child;l!==null;){if(t=qd(l),t!==null)return t;l=l.sibling}return null}var il=Object.assign,Sh=Symbol.for("react.element"),uu=Symbol.for("react.transitional.element"),cn=Symbol.for("react.portal"),fe=Symbol.for("react.fragment"),Yd=Symbol.for("react.strict_mode"),Dc=Symbol.for("react.profiler"),Gd=Symbol.for("react.consumer"),jt=Symbol.for("react.context"),Tf=Symbol.for("react.forward_ref"),Bc=Symbol.for("react.suspense"),_c=Symbol.for("react.suspense_list"),Of=Symbol.for("react.memo"),It=Symbol.for("react.lazy"),Uc=Symbol.for("react.activity"),zh=Symbol.for("react.memo_cache_sentinel"),fr=Symbol.iterator;function Re(l){return l===null||typeof l!="object"?null:(l=fr&&l[fr]||l["@@iterator"],typeof l=="function"?l:null)}var Ah=Symbol.for("react.client.reference");function Hc(l){if(l==null)return null;if(typeof l=="function")return l.$$typeof===Ah?null:l.displayName||l.name||null;if(typeof l=="string")return l;switch(l){case fe:return"Fragment";case Dc:return"Profiler";case Yd:return"StrictMode";case Bc:return"Suspense";case _c:return"SuspenseList";case Uc:return"Activity"}if(typeof l=="object")switch(l.$$typeof){case cn:return"Portal";case jt:return l.displayName||"Context";case Gd:return(l._context.displayName||"Context")+".Consumer";case Tf:var t=l.render;return l=l.displayName,l||(l=t.displayName||t.name||"",l=l!==""?"ForwardRef("+l+")":"ForwardRef"),l;case Of:return t=l.displayName||null,t!==null?t:Hc(l.type)||"Memo";case It:t=l._payload,l=l._init;try{return Hc(l(t))}catch{}}return null}var fn=Array.isArray,B=_d.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,J=gh.__DOM_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,_a={pending:!1,data:null,method:null,action:null},jc=[],oe=-1;function At(l){return{current:l}}function Nl(l){0>oe||(l.current=jc[oe],jc[oe]=null,oe--)}function tl(l,t){oe++,jc[oe]=l.current,l.current=t}var zt=At(null),En=At(null),fa=At(null),Gu=At(null);function Lu(l,t){switch(tl(fa,t),tl(En,l),tl(zt,null),t.nodeType){case 9:case 11:l=(l=t.documentElement)&&(l=l.namespaceURI)?vd(l):0;break;default:if(l=t.tagName,t=t.namespaceURI)t=vd(t),l=n0(t,l);else switch(l){case"svg":l=1;break;case"math":l=2;break;default:l=0}}Nl(zt),tl(zt,l)}function Oe(){Nl(zt),Nl(En),Nl(fa)}function qc(l){l.memoizedState!==null&&tl(Gu,l);var t=zt.current,a=n0(t,l.type);t!==a&&(tl(En,l),tl(zt,a))}function Zu(l){En.current===l&&(Nl(zt),Nl(En)),Gu.current===l&&(Nl(Gu),qn._currentValue=_a)}var Ii,or;function Ca(l){if(Ii===void 0)try{throw Error()}catch(a){var t=a.stack.trim().match(/\n( *(at )?)/);Ii=t&&t[1]||"",or=-1<a.stack.indexOf(`
    at`)?" (<anonymous>)":-1<a.stack.indexOf("@")?"@unknown:0:0":""}return`
`+Ii+l+or}var Pi=!1;function Ri(l,t){if(!l||Pi)return"";Pi=!0;var a=Error.prepareStackTrace;Error.prepareStackTrace=void 0;try{var e={DetermineComponentFrameRoot:function(){try{if(t){var S=function(){throw Error()};if(Object.defineProperty(S.prototype,"props",{set:function(){throw Error()}}),typeof Reflect=="object"&&Reflect.construct){try{Reflect.construct(S,[])}catch(p){var v=p}Reflect.construct(l,[],S)}else{try{S.call()}catch(p){v=p}l.call(S.prototype)}}else{try{throw Error()}catch(p){v=p}(S=l())&&typeof S.catch=="function"&&S.catch(function(){})}}catch(p){if(p&&v&&typeof p.stack=="string")return[p.stack,v.stack]}return[null,null]}};e.DetermineComponentFrameRoot.displayName="DetermineComponentFrameRoot";var n=Object.getOwnPropertyDescriptor(e.DetermineComponentFrameRoot,"name");n&&n.configurable&&Object.defineProperty(e.DetermineComponentFrameRoot,"name",{value:"DetermineComponentFrameRoot"});var u=e.DetermineComponentFrameRoot(),i=u[0],c=u[1];if(i&&c){var f=i.split(`
`),d=c.split(`
`);for(n=e=0;e<f.length&&!f[e].includes("DetermineComponentFrameRoot");)e++;for(;n<d.length&&!d[n].includes("DetermineComponentFrameRoot");)n++;if(e===f.length||n===d.length)for(e=f.length-1,n=d.length-1;1<=e&&0<=n&&f[e]!==d[n];)n--;for(;1<=e&&0<=n;e--,n--)if(f[e]!==d[n]){if(e!==1||n!==1)do if(e--,n--,0>n||f[e]!==d[n]){var y=`
`+f[e].replace(" at new "," at ");return l.displayName&&y.includes("<anonymous>")&&(y=y.replace("<anonymous>",l.displayName)),y}while(1<=e&&0<=n);break}}}finally{Pi=!1,Error.prepareStackTrace=a}return(a=l?l.displayName||l.name:"")?Ca(a):""}function Mh(l,t){switch(l.tag){case 26:case 27:case 5:return Ca(l.type);case 16:return Ca("Lazy");case 13:return l.child!==t&&t!==null?Ca("Suspense Fallback"):Ca("Suspense");case 19:return Ca("SuspenseList");case 0:case 15:return Ri(l.type,!1);case 11:return Ri(l.type.render,!1);case 1:return Ri(l.type,!0);case 31:return Ca("Activity");default:return""}}function sr(l){try{var t="",a=null;do t+=Mh(l,a),a=l,l=l.return;while(l);return t}catch(e){return`
Error generating stack: `+e.message+`
`+e.stack}}var Yc=Object.prototype.hasOwnProperty,Cf=Sl.unstable_scheduleCallback,lc=Sl.unstable_cancelCallback,Nh=Sl.unstable_shouldYield,Eh=Sl.unstable_requestPaint,Wl=Sl.unstable_now,Th=Sl.unstable_getCurrentPriorityLevel,Ld=Sl.unstable_ImmediatePriority,Zd=Sl.unstable_UserBlockingPriority,Vu=Sl.unstable_NormalPriority,Oh=Sl.unstable_LowPriority,Vd=Sl.unstable_IdlePriority,Ch=Sl.log,xh=Sl.unstable_setDisableYieldValue,Zn=null,Fl=null;function ea(l){if(typeof Ch=="function"&&xh(l),Fl&&typeof Fl.setStrictMode=="function")try{Fl.setStrictMode(Zn,l)}catch{}}var $l=Math.clz32?Math.clz32:_h,Dh=Math.log,Bh=Math.LN2;function _h(l){return l>>>=0,l===0?32:31-(Dh(l)/Bh|0)|0}var iu=256,cu=262144,fu=4194304;function xa(l){var t=l&42;if(t!==0)return t;switch(l&-l){case 1:return 1;case 2:return 2;case 4:return 4;case 8:return 8;case 16:return 16;case 32:return 32;case 64:return 64;case 128:return 128;case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:return l&261888;case 262144:case 524288:case 1048576:case 2097152:return l&3932160;case 4194304:case 8388608:case 16777216:case 33554432:return l&62914560;case 67108864:return 67108864;case 134217728:return 134217728;case 268435456:return 268435456;case 536870912:return 536870912;case 1073741824:return 0;default:return l}}function mi(l,t,a){var e=l.pendingLanes;if(e===0)return 0;var n=0,u=l.suspendedLanes,i=l.pingedLanes;l=l.warmLanes;var c=e&134217727;return c!==0?(e=c&~u,e!==0?n=xa(e):(i&=c,i!==0?n=xa(i):a||(a=c&~l,a!==0&&(n=xa(a))))):(c=e&~u,c!==0?n=xa(c):i!==0?n=xa(i):a||(a=e&~l,a!==0&&(n=xa(a)))),n===0?0:t!==0&&t!==n&&(t&u)===0&&(u=n&-n,a=t&-t,u>=a||u===32&&(a&4194048)!==0)?t:n}function Vn(l,t){return(l.pendingLanes&~(l.suspendedLanes&~l.pingedLanes)&t)===0}function Uh(l,t){switch(l){case 1:case 2:case 4:case 8:case 64:return t+250;case 16:case 32:case 128:case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:case 262144:case 524288:case 1048576:case 2097152:return t+5e3;case 4194304:case 8388608:case 16777216:case 33554432:return-1;case 67108864:case 134217728:case 268435456:case 536870912:case 1073741824:return-1;default:return-1}}function Qd(){var l=fu;return fu<<=1,(fu&62914560)===0&&(fu=4194304),l}function tc(l){for(var t=[],a=0;31>a;a++)t.push(l);return t}function Qn(l,t){l.pendingLanes|=t,t!==268435456&&(l.suspendedLanes=0,l.pingedLanes=0,l.warmLanes=0)}function Hh(l,t,a,e,n,u){var i=l.pendingLanes;l.pendingLanes=a,l.suspendedLanes=0,l.pingedLanes=0,l.warmLanes=0,l.expiredLanes&=a,l.entangledLanes&=a,l.errorRecoveryDisabledLanes&=a,l.shellSuspendCounter=0;var c=l.entanglements,f=l.expirationTimes,d=l.hiddenUpdates;for(a=i&~a;0<a;){var y=31-$l(a),S=1<<y;c[y]=0,f[y]=-1;var v=d[y];if(v!==null)for(d[y]=null,y=0;y<v.length;y++){var p=v[y];p!==null&&(p.lane&=-536870913)}a&=~S}e!==0&&Xd(l,e,0),u!==0&&n===0&&l.tag!==0&&(l.suspendedLanes|=u&~(i&~t))}function Xd(l,t,a){l.pendingLanes|=t,l.suspendedLanes&=~t;var e=31-$l(t);l.entangledLanes|=t,l.entanglements[e]=l.entanglements[e]|1073741824|a&261930}function kd(l,t){var a=l.entangledLanes|=t;for(l=l.entanglements;a;){var e=31-$l(a),n=1<<e;n&t|l[e]&t&&(l[e]|=t),a&=~n}}function wd(l,t){var a=t&-t;return a=(a&42)!==0?1:xf(a),(a&(l.suspendedLanes|t))!==0?0:a}function xf(l){switch(l){case 2:l=1;break;case 8:l=4;break;case 32:l=16;break;case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:case 262144:case 524288:case 1048576:case 2097152:case 4194304:case 8388608:case 16777216:case 33554432:l=128;break;case 268435456:l=134217728;break;default:l=0}return l}function Df(l){return l&=-l,2<l?8<l?(l&134217727)!==0?32:268435456:8:2}function Kd(){var l=J.p;return l!==0?l:(l=window.event,l===void 0?32:v0(l.type))}function rr(l,t){var a=J.p;try{return J.p=l,t()}finally{J.p=a}}var za=Math.random().toString(36).slice(2),Ol="__reactFiber$"+za,Vl="__reactProps$"+za,Ge="__reactContainer$"+za,Gc="__reactEvents$"+za,jh="__reactListeners$"+za,qh="__reactHandles$"+za,dr="__reactResources$"+za,Xn="__reactMarker$"+za;function Bf(l){delete l[Ol],delete l[Vl],delete l[Gc],delete l[jh],delete l[qh]}function se(l){var t=l[Ol];if(t)return t;for(var a=l.parentNode;a;){if(t=a[Ge]||a[Ol]){if(a=t.alternate,t.child!==null||a!==null&&a.child!==null)for(l=Sd(l);l!==null;){if(a=l[Ol])return a;l=Sd(l)}return t}l=a,a=l.parentNode}return null}function Le(l){if(l=l[Ol]||l[Ge]){var t=l.tag;if(t===5||t===6||t===13||t===31||t===26||t===27||t===3)return l}return null}function on(l){var t=l.tag;if(t===5||t===26||t===27||t===6)return l.stateNode;throw Error(A(33))}function Se(l){var t=l[dr];return t||(t=l[dr]={hoistableStyles:new Map,hoistableScripts:new Map}),t}function Ml(l){l[Xn]=!0}var Jd=new Set,Wd={};function Qa(l,t){Ce(l,t),Ce(l+"Capture",t)}function Ce(l,t){for(Wd[l]=t,l=0;l<t.length;l++)Jd.add(t[l])}var Yh=RegExp("^[:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD][:A-Z_a-z\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD\\-.0-9\\u00B7\\u0300-\\u036F\\u203F-\\u2040]*$"),mr={},hr={};function Gh(l){return Yc.call(hr,l)?!0:Yc.call(mr,l)?!1:Yh.test(l)?hr[l]=!0:(mr[l]=!0,!1)}function Mu(l,t,a){if(Gh(t))if(a===null)l.removeAttribute(t);else{switch(typeof a){case"undefined":case"function":case"symbol":l.removeAttribute(t);return;case"boolean":var e=t.toLowerCase().slice(0,5);if(e!=="data-"&&e!=="aria-"){l.removeAttribute(t);return}}l.setAttribute(t,""+a)}}function ou(l,t,a){if(a===null)l.removeAttribute(t);else{switch(typeof a){case"undefined":case"function":case"symbol":case"boolean":l.removeAttribute(t);return}l.setAttribute(t,""+a)}}function Ct(l,t,a,e){if(e===null)l.removeAttribute(a);else{switch(typeof e){case"undefined":case"function":case"symbol":case"boolean":l.removeAttribute(a);return}l.setAttributeNS(t,a,""+e)}}function at(l){switch(typeof l){case"bigint":case"boolean":case"number":case"string":case"undefined":return l;case"object":return l;default:return""}}function Fd(l){var t=l.type;return(l=l.nodeName)&&l.toLowerCase()==="input"&&(t==="checkbox"||t==="radio")}function Lh(l,t,a){var e=Object.getOwnPropertyDescriptor(l.constructor.prototype,t);if(!l.hasOwnProperty(t)&&typeof e<"u"&&typeof e.get=="function"&&typeof e.set=="function"){var n=e.get,u=e.set;return Object.defineProperty(l,t,{configurable:!0,get:function(){return n.call(this)},set:function(i){a=""+i,u.call(this,i)}}),Object.defineProperty(l,t,{enumerable:e.enumerable}),{getValue:function(){return a},setValue:function(i){a=""+i},stopTracking:function(){l._valueTracker=null,delete l[t]}}}}function Lc(l){if(!l._valueTracker){var t=Fd(l)?"checked":"value";l._valueTracker=Lh(l,t,""+l[t])}}function $d(l){if(!l)return!1;var t=l._valueTracker;if(!t)return!0;var a=t.getValue(),e="";return l&&(e=Fd(l)?l.checked?"true":"false":l.value),l=e,l!==a?(t.setValue(l),!0):!1}function Qu(l){if(l=l||(typeof document<"u"?document:void 0),typeof l>"u")return null;try{return l.activeElement||l.body}catch{return l.body}}var Zh=/[\n"\\]/g;function ut(l){return l.replace(Zh,function(t){return"\\"+t.charCodeAt(0).toString(16)+" "})}function Zc(l,t,a,e,n,u,i,c){l.name="",i!=null&&typeof i!="function"&&typeof i!="symbol"&&typeof i!="boolean"?l.type=i:l.removeAttribute("type"),t!=null?i==="number"?(t===0&&l.value===""||l.value!=t)&&(l.value=""+at(t)):l.value!==""+at(t)&&(l.value=""+at(t)):i!=="submit"&&i!=="reset"||l.removeAttribute("value"),t!=null?Vc(l,i,at(t)):a!=null?Vc(l,i,at(a)):e!=null&&l.removeAttribute("value"),n==null&&u!=null&&(l.defaultChecked=!!u),n!=null&&(l.checked=n&&typeof n!="function"&&typeof n!="symbol"),c!=null&&typeof c!="function"&&typeof c!="symbol"&&typeof c!="boolean"?l.name=""+at(c):l.removeAttribute("name")}function Id(l,t,a,e,n,u,i,c){if(u!=null&&typeof u!="function"&&typeof u!="symbol"&&typeof u!="boolean"&&(l.type=u),t!=null||a!=null){if(!(u!=="submit"&&u!=="reset"||t!=null)){Lc(l);return}a=a!=null?""+at(a):"",t=t!=null?""+at(t):a,c||t===l.value||(l.value=t),l.defaultValue=t}e=e??n,e=typeof e!="function"&&typeof e!="symbol"&&!!e,l.checked=c?l.checked:!!e,l.defaultChecked=!!e,i!=null&&typeof i!="function"&&typeof i!="symbol"&&typeof i!="boolean"&&(l.name=i),Lc(l)}function Vc(l,t,a){t==="number"&&Qu(l.ownerDocument)===l||l.defaultValue===""+a||(l.defaultValue=""+a)}function ze(l,t,a,e){if(l=l.options,t){t={};for(var n=0;n<a.length;n++)t["$"+a[n]]=!0;for(a=0;a<l.length;a++)n=t.hasOwnProperty("$"+l[a].value),l[a].selected!==n&&(l[a].selected=n),n&&e&&(l[a].defaultSelected=!0)}else{for(a=""+at(a),t=null,n=0;n<l.length;n++){if(l[n].value===a){l[n].selected=!0,e&&(l[n].defaultSelected=!0);return}t!==null||l[n].disabled||(t=l[n])}t!==null&&(t.selected=!0)}}function Pd(l,t,a){if(t!=null&&(t=""+at(t),t!==l.value&&(l.value=t),a==null)){l.defaultValue!==t&&(l.defaultValue=t);return}l.defaultValue=a!=null?""+at(a):""}function Rd(l,t,a,e){if(t==null){if(e!=null){if(a!=null)throw Error(A(92));if(fn(e)){if(1<e.length)throw Error(A(93));e=e[0]}a=e}a==null&&(a=""),t=a}a=at(t),l.defaultValue=a,e=l.textContent,e===a&&e!==""&&e!==null&&(l.value=e),Lc(l)}function xe(l,t){if(t){var a=l.firstChild;if(a&&a===l.lastChild&&a.nodeType===3){a.nodeValue=t;return}}l.textContent=t}var Vh=new Set("animationIterationCount aspectRatio borderImageOutset borderImageSlice borderImageWidth boxFlex boxFlexGroup boxOrdinalGroup columnCount columns flex flexGrow flexPositive flexShrink flexNegative flexOrder gridArea gridRow gridRowEnd gridRowSpan gridRowStart gridColumn gridColumnEnd gridColumnSpan gridColumnStart fontWeight lineClamp lineHeight opacity order orphans scale tabSize widows zIndex zoom fillOpacity floodOpacity stopOpacity strokeDasharray strokeDashoffset strokeMiterlimit strokeOpacity strokeWidth MozAnimationIterationCount MozBoxFlex MozBoxFlexGroup MozLineClamp msAnimationIterationCount msFlex msZoom msFlexGrow msFlexNegative msFlexOrder msFlexPositive msFlexShrink msGridColumn msGridColumnSpan msGridRow msGridRowSpan WebkitAnimationIterationCount WebkitBoxFlex WebKitBoxFlexGroup WebkitBoxOrdinalGroup WebkitColumnCount WebkitColumns WebkitFlex WebkitFlexGrow WebkitFlexPositive WebkitFlexShrink WebkitLineClamp".split(" "));function vr(l,t,a){var e=t.indexOf("--")===0;a==null||typeof a=="boolean"||a===""?e?l.setProperty(t,""):t==="float"?l.cssFloat="":l[t]="":e?l.setProperty(t,a):typeof a!="number"||a===0||Vh.has(t)?t==="float"?l.cssFloat=a:l[t]=(""+a).trim():l[t]=a+"px"}function lm(l,t,a){if(t!=null&&typeof t!="object")throw Error(A(62));if(l=l.style,a!=null){for(var e in a)!a.hasOwnProperty(e)||t!=null&&t.hasOwnProperty(e)||(e.indexOf("--")===0?l.setProperty(e,""):e==="float"?l.cssFloat="":l[e]="");for(var n in t)e=t[n],t.hasOwnProperty(n)&&a[n]!==e&&vr(l,n,e)}else for(var u in t)t.hasOwnProperty(u)&&vr(l,u,t[u])}function _f(l){if(l.indexOf("-")===-1)return!1;switch(l){case"annotation-xml":case"color-profile":case"font-face":case"font-face-src":case"font-face-uri":case"font-face-format":case"font-face-name":case"missing-glyph":return!1;default:return!0}}var Qh=new Map([["acceptCharset","accept-charset"],["htmlFor","for"],["httpEquiv","http-equiv"],["crossOrigin","crossorigin"],["accentHeight","accent-height"],["alignmentBaseline","alignment-baseline"],["arabicForm","arabic-form"],["baselineShift","baseline-shift"],["capHeight","cap-height"],["clipPath","clip-path"],["clipRule","clip-rule"],["colorInterpolation","color-interpolation"],["colorInterpolationFilters","color-interpolation-filters"],["colorProfile","color-profile"],["colorRendering","color-rendering"],["dominantBaseline","dominant-baseline"],["enableBackground","enable-background"],["fillOpacity","fill-opacity"],["fillRule","fill-rule"],["floodColor","flood-color"],["floodOpacity","flood-opacity"],["fontFamily","font-family"],["fontSize","font-size"],["fontSizeAdjust","font-size-adjust"],["fontStretch","font-stretch"],["fontStyle","font-style"],["fontVariant","font-variant"],["fontWeight","font-weight"],["glyphName","glyph-name"],["glyphOrientationHorizontal","glyph-orientation-horizontal"],["glyphOrientationVertical","glyph-orientation-vertical"],["horizAdvX","horiz-adv-x"],["horizOriginX","horiz-origin-x"],["imageRendering","image-rendering"],["letterSpacing","letter-spacing"],["lightingColor","lighting-color"],["markerEnd","marker-end"],["markerMid","marker-mid"],["markerStart","marker-start"],["overlinePosition","overline-position"],["overlineThickness","overline-thickness"],["paintOrder","paint-order"],["panose-1","panose-1"],["pointerEvents","pointer-events"],["renderingIntent","rendering-intent"],["shapeRendering","shape-rendering"],["stopColor","stop-color"],["stopOpacity","stop-opacity"],["strikethroughPosition","strikethrough-position"],["strikethroughThickness","strikethrough-thickness"],["strokeDasharray","stroke-dasharray"],["strokeDashoffset","stroke-dashoffset"],["strokeLinecap","stroke-linecap"],["strokeLinejoin","stroke-linejoin"],["strokeMiterlimit","stroke-miterlimit"],["strokeOpacity","stroke-opacity"],["strokeWidth","stroke-width"],["textAnchor","text-anchor"],["textDecoration","text-decoration"],["textRendering","text-rendering"],["transformOrigin","transform-origin"],["underlinePosition","underline-position"],["underlineThickness","underline-thickness"],["unicodeBidi","unicode-bidi"],["unicodeRange","unicode-range"],["unitsPerEm","units-per-em"],["vAlphabetic","v-alphabetic"],["vHanging","v-hanging"],["vIdeographic","v-ideographic"],["vMathematical","v-mathematical"],["vectorEffect","vector-effect"],["vertAdvY","vert-adv-y"],["vertOriginX","vert-origin-x"],["vertOriginY","vert-origin-y"],["wordSpacing","word-spacing"],["writingMode","writing-mode"],["xmlnsXlink","xmlns:xlink"],["xHeight","x-height"]]),Xh=/^[\u0000-\u001F ]*j[\r\n\t]*a[\r\n\t]*v[\r\n\t]*a[\r\n\t]*s[\r\n\t]*c[\r\n\t]*r[\r\n\t]*i[\r\n\t]*p[\r\n\t]*t[\r\n\t]*:/i;function Nu(l){return Xh.test(""+l)?"javascript:throw new Error('React has blocked a javascript: URL as a security precaution.')":l}function qt(){}var Qc=null;function Uf(l){return l=l.target||l.srcElement||window,l.correspondingUseElement&&(l=l.correspondingUseElement),l.nodeType===3?l.parentNode:l}var re=null,Ae=null;function pr(l){var t=Le(l);if(t&&(l=t.stateNode)){var a=l[Vl]||null;l:switch(l=t.stateNode,t.type){case"input":if(Zc(l,a.value,a.defaultValue,a.defaultValue,a.checked,a.defaultChecked,a.type,a.name),t=a.name,a.type==="radio"&&t!=null){for(a=l;a.parentNode;)a=a.parentNode;for(a=a.querySelectorAll('input[name="'+ut(""+t)+'"][type="radio"]'),t=0;t<a.length;t++){var e=a[t];if(e!==l&&e.form===l.form){var n=e[Vl]||null;if(!n)throw Error(A(90));Zc(e,n.value,n.defaultValue,n.defaultValue,n.checked,n.defaultChecked,n.type,n.name)}}for(t=0;t<a.length;t++)e=a[t],e.form===l.form&&$d(e)}break l;case"textarea":Pd(l,a.value,a.defaultValue);break l;case"select":t=a.value,t!=null&&ze(l,!!a.multiple,t,!1)}}}var ac=!1;function tm(l,t,a){if(ac)return l(t,a);ac=!0;try{var e=l(t);return e}finally{if(ac=!1,(re!==null||Ae!==null)&&(Ei(),re&&(t=re,l=Ae,Ae=re=null,pr(t),l)))for(t=0;t<l.length;t++)pr(l[t])}}function Tn(l,t){var a=l.stateNode;if(a===null)return null;var e=a[Vl]||null;if(e===null)return null;a=e[t];l:switch(t){case"onClick":case"onClickCapture":case"onDoubleClick":case"onDoubleClickCapture":case"onMouseDown":case"onMouseDownCapture":case"onMouseMove":case"onMouseMoveCapture":case"onMouseUp":case"onMouseUpCapture":case"onMouseEnter":(e=!e.disabled)||(l=l.type,e=!(l==="button"||l==="input"||l==="select"||l==="textarea")),l=!e;break l;default:l=!1}if(l)return null;if(a&&typeof a!="function")throw Error(A(231,t,typeof a));return a}var Vt=!(typeof window>"u"||typeof window.document>"u"||typeof window.document.createElement>"u"),Xc=!1;if(Vt)try{ee={},Object.defineProperty(ee,"passive",{get:function(){Xc=!0}}),window.addEventListener("test",ee,ee),window.removeEventListener("test",ee,ee)}catch{Xc=!1}var ee,na=null,Hf=null,Eu=null;function am(){if(Eu)return Eu;var l,t=Hf,a=t.length,e,n="value"in na?na.value:na.textContent,u=n.length;for(l=0;l<a&&t[l]===n[l];l++);var i=a-l;for(e=1;e<=i&&t[a-e]===n[u-e];e++);return Eu=n.slice(l,1<e?1-e:void 0)}function Tu(l){var t=l.keyCode;return"charCode"in l?(l=l.charCode,l===0&&t===13&&(l=13)):l=t,l===10&&(l=13),32<=l||l===13?l:0}function su(){return!0}function yr(){return!1}function Ql(l){function t(a,e,n,u,i){this._reactName=a,this._targetInst=n,this.type=e,this.nativeEvent=u,this.target=i,this.currentTarget=null;for(var c in l)l.hasOwnProperty(c)&&(a=l[c],this[c]=a?a(u):u[c]);return this.isDefaultPrevented=(u.defaultPrevented!=null?u.defaultPrevented:u.returnValue===!1)?su:yr,this.isPropagationStopped=yr,this}return il(t.prototype,{preventDefault:function(){this.defaultPrevented=!0;var a=this.nativeEvent;a&&(a.preventDefault?a.preventDefault():typeof a.returnValue!="unknown"&&(a.returnValue=!1),this.isDefaultPrevented=su)},stopPropagation:function(){var a=this.nativeEvent;a&&(a.stopPropagation?a.stopPropagation():typeof a.cancelBubble!="unknown"&&(a.cancelBubble=!0),this.isPropagationStopped=su)},persist:function(){},isPersistent:su}),t}var Xa={eventPhase:0,bubbles:0,cancelable:0,timeStamp:function(l){return l.timeStamp||Date.now()},defaultPrevented:0,isTrusted:0},hi=Ql(Xa),kn=il({},Xa,{view:0,detail:0}),kh=Ql(kn),ec,nc,ln,vi=il({},kn,{screenX:0,screenY:0,clientX:0,clientY:0,pageX:0,pageY:0,ctrlKey:0,shiftKey:0,altKey:0,metaKey:0,getModifierState:jf,button:0,buttons:0,relatedTarget:function(l){return l.relatedTarget===void 0?l.fromElement===l.srcElement?l.toElement:l.fromElement:l.relatedTarget},movementX:function(l){return"movementX"in l?l.movementX:(l!==ln&&(ln&&l.type==="mousemove"?(ec=l.screenX-ln.screenX,nc=l.screenY-ln.screenY):nc=ec=0,ln=l),ec)},movementY:function(l){return"movementY"in l?l.movementY:nc}}),gr=Ql(vi),wh=il({},vi,{dataTransfer:0}),Kh=Ql(wh),Jh=il({},kn,{relatedTarget:0}),uc=Ql(Jh),Wh=il({},Xa,{animationName:0,elapsedTime:0,pseudoElement:0}),Fh=Ql(Wh),$h=il({},Xa,{clipboardData:function(l){return"clipboardData"in l?l.clipboardData:window.clipboardData}}),Ih=Ql($h),Ph=il({},Xa,{data:0}),br=Ql(Ph),Rh={Esc:"Escape",Spacebar:" ",Left:"ArrowLeft",Up:"ArrowUp",Right:"ArrowRight",Down:"ArrowDown",Del:"Delete",Win:"OS",Menu:"ContextMenu",Apps:"ContextMenu",Scroll:"ScrollLock",MozPrintableKey:"Unidentified"},lv={8:"Backspace",9:"Tab",12:"Clear",13:"Enter",16:"Shift",17:"Control",18:"Alt",19:"Pause",20:"CapsLock",27:"Escape",32:" ",33:"PageUp",34:"PageDown",35:"End",36:"Home",37:"ArrowLeft",38:"ArrowUp",39:"ArrowRight",40:"ArrowDown",45:"Insert",46:"Delete",112:"F1",113:"F2",114:"F3",115:"F4",116:"F5",117:"F6",118:"F7",119:"F8",120:"F9",121:"F10",122:"F11",123:"F12",144:"NumLock",145:"ScrollLock",224:"Meta"},tv={Alt:"altKey",Control:"ctrlKey",Meta:"metaKey",Shift:"shiftKey"};function av(l){var t=this.nativeEvent;return t.getModifierState?t.getModifierState(l):(l=tv[l])?!!t[l]:!1}function jf(){return av}var ev=il({},kn,{key:function(l){if(l.key){var t=Rh[l.key]||l.key;if(t!=="Unidentified")return t}return l.type==="keypress"?(l=Tu(l),l===13?"Enter":String.fromCharCode(l)):l.type==="keydown"||l.type==="keyup"?lv[l.keyCode]||"Unidentified":""},code:0,location:0,ctrlKey:0,shiftKey:0,altKey:0,metaKey:0,repeat:0,locale:0,getModifierState:jf,charCode:function(l){return l.type==="keypress"?Tu(l):0},keyCode:function(l){return l.type==="keydown"||l.type==="keyup"?l.keyCode:0},which:function(l){return l.type==="keypress"?Tu(l):l.type==="keydown"||l.type==="keyup"?l.keyCode:0}}),nv=Ql(ev),uv=il({},vi,{pointerId:0,width:0,height:0,pressure:0,tangentialPressure:0,tiltX:0,tiltY:0,twist:0,pointerType:0,isPrimary:0}),Sr=Ql(uv),iv=il({},kn,{touches:0,targetTouches:0,changedTouches:0,altKey:0,metaKey:0,ctrlKey:0,shiftKey:0,getModifierState:jf}),cv=Ql(iv),fv=il({},Xa,{propertyName:0,elapsedTime:0,pseudoElement:0}),ov=Ql(fv),sv=il({},vi,{deltaX:function(l){return"deltaX"in l?l.deltaX:"wheelDeltaX"in l?-l.wheelDeltaX:0},deltaY:function(l){return"deltaY"in l?l.deltaY:"wheelDeltaY"in l?-l.wheelDeltaY:"wheelDelta"in l?-l.wheelDelta:0},deltaZ:0,deltaMode:0}),rv=Ql(sv),dv=il({},Xa,{newState:0,oldState:0}),mv=Ql(dv),hv=[9,13,27,32],qf=Vt&&"CompositionEvent"in window,dn=null;Vt&&"documentMode"in document&&(dn=document.documentMode);var vv=Vt&&"TextEvent"in window&&!dn,em=Vt&&(!qf||dn&&8<dn&&11>=dn),zr=" ",Ar=!1;function nm(l,t){switch(l){case"keyup":return hv.indexOf(t.keyCode)!==-1;case"keydown":return t.keyCode!==229;case"keypress":case"mousedown":case"focusout":return!0;default:return!1}}function um(l){return l=l.detail,typeof l=="object"&&"data"in l?l.data:null}var de=!1;function pv(l,t){switch(l){case"compositionend":return um(t);case"keypress":return t.which!==32?null:(Ar=!0,zr);case"textInput":return l=t.data,l===zr&&Ar?null:l;default:return null}}function yv(l,t){if(de)return l==="compositionend"||!qf&&nm(l,t)?(l=am(),Eu=Hf=na=null,de=!1,l):null;switch(l){case"paste":return null;case"keypress":if(!(t.ctrlKey||t.altKey||t.metaKey)||t.ctrlKey&&t.altKey){if(t.char&&1<t.char.length)return t.char;if(t.which)return String.fromCharCode(t.which)}return null;case"compositionend":return em&&t.locale!=="ko"?null:t.data;default:return null}}var gv={color:!0,date:!0,datetime:!0,"datetime-local":!0,email:!0,month:!0,number:!0,password:!0,range:!0,search:!0,tel:!0,text:!0,time:!0,url:!0,week:!0};function Mr(l){var t=l&&l.nodeName&&l.nodeName.toLowerCase();return t==="input"?!!gv[l.type]:t==="textarea"}function im(l,t,a,e){re?Ae?Ae.push(e):Ae=[e]:re=e,t=ii(t,"onChange"),0<t.length&&(a=new hi("onChange","change",null,a,e),l.push({event:a,listeners:t}))}var mn=null,On=null;function bv(l){t0(l,0)}function pi(l){var t=on(l);if($d(t))return l}function Nr(l,t){if(l==="change")return t}var cm=!1;Vt&&(Vt?(du="oninput"in document,du||(ic=document.createElement("div"),ic.setAttribute("oninput","return;"),du=typeof ic.oninput=="function"),ru=du):ru=!1,cm=ru&&(!document.documentMode||9<document.documentMode));var ru,du,ic;function Er(){mn&&(mn.detachEvent("onpropertychange",fm),On=mn=null)}function fm(l){if(l.propertyName==="value"&&pi(On)){var t=[];im(t,On,l,Uf(l)),tm(bv,t)}}function Sv(l,t,a){l==="focusin"?(Er(),mn=t,On=a,mn.attachEvent("onpropertychange",fm)):l==="focusout"&&Er()}function zv(l){if(l==="selectionchange"||l==="keyup"||l==="keydown")return pi(On)}function Av(l,t){if(l==="click")return pi(t)}function Mv(l,t){if(l==="input"||l==="change")return pi(t)}function Nv(l,t){return l===t&&(l!==0||1/l===1/t)||l!==l&&t!==t}var Pl=typeof Object.is=="function"?Object.is:Nv;function Cn(l,t){if(Pl(l,t))return!0;if(typeof l!="object"||l===null||typeof t!="object"||t===null)return!1;var a=Object.keys(l),e=Object.keys(t);if(a.length!==e.length)return!1;for(e=0;e<a.length;e++){var n=a[e];if(!Yc.call(t,n)||!Pl(l[n],t[n]))return!1}return!0}function Tr(l){for(;l&&l.firstChild;)l=l.firstChild;return l}function Or(l,t){var a=Tr(l);l=0;for(var e;a;){if(a.nodeType===3){if(e=l+a.textContent.length,l<=t&&e>=t)return{node:a,offset:t-l};l=e}l:{for(;a;){if(a.nextSibling){a=a.nextSibling;break l}a=a.parentNode}a=void 0}a=Tr(a)}}function om(l,t){return l&&t?l===t?!0:l&&l.nodeType===3?!1:t&&t.nodeType===3?om(l,t.parentNode):"contains"in l?l.contains(t):l.compareDocumentPosition?!!(l.compareDocumentPosition(t)&16):!1:!1}function sm(l){l=l!=null&&l.ownerDocument!=null&&l.ownerDocument.defaultView!=null?l.ownerDocument.defaultView:window;for(var t=Qu(l.document);t instanceof l.HTMLIFrameElement;){try{var a=typeof t.contentWindow.location.href=="string"}catch{a=!1}if(a)l=t.contentWindow;else break;t=Qu(l.document)}return t}function Yf(l){var t=l&&l.nodeName&&l.nodeName.toLowerCase();return t&&(t==="input"&&(l.type==="text"||l.type==="search"||l.type==="tel"||l.type==="url"||l.type==="password")||t==="textarea"||l.contentEditable==="true")}var Ev=Vt&&"documentMode"in document&&11>=document.documentMode,me=null,kc=null,hn=null,wc=!1;function Cr(l,t,a){var e=a.window===a?a.document:a.nodeType===9?a:a.ownerDocument;wc||me==null||me!==Qu(e)||(e=me,"selectionStart"in e&&Yf(e)?e={start:e.selectionStart,end:e.selectionEnd}:(e=(e.ownerDocument&&e.ownerDocument.defaultView||window).getSelection(),e={anchorNode:e.anchorNode,anchorOffset:e.anchorOffset,focusNode:e.focusNode,focusOffset:e.focusOffset}),hn&&Cn(hn,e)||(hn=e,e=ii(kc,"onSelect"),0<e.length&&(t=new hi("onSelect","select",null,t,a),l.push({event:t,listeners:e}),t.target=me)))}function Oa(l,t){var a={};return a[l.toLowerCase()]=t.toLowerCase(),a["Webkit"+l]="webkit"+t,a["Moz"+l]="moz"+t,a}var he={animationend:Oa("Animation","AnimationEnd"),animationiteration:Oa("Animation","AnimationIteration"),animationstart:Oa("Animation","AnimationStart"),transitionrun:Oa("Transition","TransitionRun"),transitionstart:Oa("Transition","TransitionStart"),transitioncancel:Oa("Transition","TransitionCancel"),transitionend:Oa("Transition","TransitionEnd")},cc={},rm={};Vt&&(rm=document.createElement("div").style,"AnimationEvent"in window||(delete he.animationend.animation,delete he.animationiteration.animation,delete he.animationstart.animation),"TransitionEvent"in window||delete he.transitionend.transition);function ka(l){if(cc[l])return cc[l];if(!he[l])return l;var t=he[l],a;for(a in t)if(t.hasOwnProperty(a)&&a in rm)return cc[l]=t[a];return l}var dm=ka("animationend"),mm=ka("animationiteration"),hm=ka("animationstart"),Tv=ka("transitionrun"),Ov=ka("transitionstart"),Cv=ka("transitioncancel"),vm=ka("transitionend"),pm=new Map,Kc="abort auxClick beforeToggle cancel canPlay canPlayThrough click close contextMenu copy cut drag dragEnd dragEnter dragExit dragLeave dragOver dragStart drop durationChange emptied encrypted ended error gotPointerCapture input invalid keyDown keyPress keyUp load loadedData loadedMetadata loadStart lostPointerCapture mouseDown mouseMove mouseOut mouseOver mouseUp paste pause play playing pointerCancel pointerDown pointerMove pointerOut pointerOver pointerUp progress rateChange reset resize seeked seeking stalled submit suspend timeUpdate touchCancel touchEnd touchStart volumeChange scroll toggle touchMove waiting wheel".split(" ");Kc.push("scrollEnd");function mt(l,t){pm.set(l,t),Qa(t,[l])}var Xu=typeof reportError=="function"?reportError:function(l){if(typeof window=="object"&&typeof window.ErrorEvent=="function"){var t=new window.ErrorEvent("error",{bubbles:!0,cancelable:!0,message:typeof l=="object"&&l!==null&&typeof l.message=="string"?String(l.message):String(l),error:l});if(!window.dispatchEvent(t))return}else if(typeof process=="object"&&typeof process.emit=="function"){process.emit("uncaughtException",l);return}console.error(l)},tt=[],ve=0,Gf=0;function yi(){for(var l=ve,t=Gf=ve=0;t<l;){var a=tt[t];tt[t++]=null;var e=tt[t];tt[t++]=null;var n=tt[t];tt[t++]=null;var u=tt[t];if(tt[t++]=null,e!==null&&n!==null){var i=e.pending;i===null?n.next=n:(n.next=i.next,i.next=n),e.pending=n}u!==0&&ym(a,n,u)}}function gi(l,t,a,e){tt[ve++]=l,tt[ve++]=t,tt[ve++]=a,tt[ve++]=e,Gf|=e,l.lanes|=e,l=l.alternate,l!==null&&(l.lanes|=e)}function Lf(l,t,a,e){return gi(l,t,a,e),ku(l)}function wa(l,t){return gi(l,null,null,t),ku(l)}function ym(l,t,a){l.lanes|=a;var e=l.alternate;e!==null&&(e.lanes|=a);for(var n=!1,u=l.return;u!==null;)u.childLanes|=a,e=u.alternate,e!==null&&(e.childLanes|=a),u.tag===22&&(l=u.stateNode,l===null||l._visibility&1||(n=!0)),l=u,u=u.return;return l.tag===3?(u=l.stateNode,n&&t!==null&&(n=31-$l(a),l=u.hiddenUpdates,e=l[n],e===null?l[n]=[t]:e.push(t),t.lane=a|536870912),u):null}function ku(l){if(50<Mn)throw Mn=0,hf=null,Error(A(185));for(var t=l.return;t!==null;)l=t,t=l.return;return l.tag===3?l.stateNode:null}var pe={};function xv(l,t,a,e){this.tag=l,this.key=a,this.sibling=this.child=this.return=this.stateNode=this.type=this.elementType=null,this.index=0,this.refCleanup=this.ref=null,this.pendingProps=t,this.dependencies=this.memoizedState=this.updateQueue=this.memoizedProps=null,this.mode=e,this.subtreeFlags=this.flags=0,this.deletions=null,this.childLanes=this.lanes=0,this.alternate=null}function Kl(l,t,a,e){return new xv(l,t,a,e)}function Zf(l){return l=l.prototype,!(!l||!l.isReactComponent)}function Gt(l,t){var a=l.alternate;return a===null?(a=Kl(l.tag,t,l.key,l.mode),a.elementType=l.elementType,a.type=l.type,a.stateNode=l.stateNode,a.alternate=l,l.alternate=a):(a.pendingProps=t,a.type=l.type,a.flags=0,a.subtreeFlags=0,a.deletions=null),a.flags=l.flags&65011712,a.childLanes=l.childLanes,a.lanes=l.lanes,a.child=l.child,a.memoizedProps=l.memoizedProps,a.memoizedState=l.memoizedState,a.updateQueue=l.updateQueue,t=l.dependencies,a.dependencies=t===null?null:{lanes:t.lanes,firstContext:t.firstContext},a.sibling=l.sibling,a.index=l.index,a.ref=l.ref,a.refCleanup=l.refCleanup,a}function gm(l,t){l.flags&=65011714;var a=l.alternate;return a===null?(l.childLanes=0,l.lanes=t,l.child=null,l.subtreeFlags=0,l.memoizedProps=null,l.memoizedState=null,l.updateQueue=null,l.dependencies=null,l.stateNode=null):(l.childLanes=a.childLanes,l.lanes=a.lanes,l.child=a.child,l.subtreeFlags=0,l.deletions=null,l.memoizedProps=a.memoizedProps,l.memoizedState=a.memoizedState,l.updateQueue=a.updateQueue,l.type=a.type,t=a.dependencies,l.dependencies=t===null?null:{lanes:t.lanes,firstContext:t.firstContext}),l}function Ou(l,t,a,e,n,u){var i=0;if(e=l,typeof l=="function")Zf(l)&&(i=1);else if(typeof l=="string")i=_p(l,a,zt.current)?26:l==="html"||l==="head"||l==="body"?27:5;else l:switch(l){case Uc:return l=Kl(31,a,t,n),l.elementType=Uc,l.lanes=u,l;case fe:return Ua(a.children,n,u,t);case Yd:i=8,n|=24;break;case Dc:return l=Kl(12,a,t,n|2),l.elementType=Dc,l.lanes=u,l;case Bc:return l=Kl(13,a,t,n),l.elementType=Bc,l.lanes=u,l;case _c:return l=Kl(19,a,t,n),l.elementType=_c,l.lanes=u,l;default:if(typeof l=="object"&&l!==null)switch(l.$$typeof){case jt:i=10;break l;case Gd:i=9;break l;case Tf:i=11;break l;case Of:i=14;break l;case It:i=16,e=null;break l}i=29,a=Error(A(130,l===null?"null":typeof l,"")),e=null}return t=Kl(i,a,t,n),t.elementType=l,t.type=e,t.lanes=u,t}function Ua(l,t,a,e){return l=Kl(7,l,e,t),l.lanes=a,l}function fc(l,t,a){return l=Kl(6,l,null,t),l.lanes=a,l}function bm(l){var t=Kl(18,null,null,0);return t.stateNode=l,t}function oc(l,t,a){return t=Kl(4,l.children!==null?l.children:[],l.key,t),t.lanes=a,t.stateNode={containerInfo:l.containerInfo,pendingChildren:null,implementation:l.implementation},t}var xr=new WeakMap;function it(l,t){if(typeof l=="object"&&l!==null){var a=xr.get(l);return a!==void 0?a:(t={value:l,source:t,stack:sr(t)},xr.set(l,t),t)}return{value:l,source:t,stack:sr(t)}}var ye=[],ge=0,wu=null,xn=0,et=[],nt=0,ya=null,gt=1,bt="";function Ut(l,t){ye[ge++]=xn,ye[ge++]=wu,wu=l,xn=t}function Sm(l,t,a){et[nt++]=gt,et[nt++]=bt,et[nt++]=ya,ya=l;var e=gt;l=bt;var n=32-$l(e)-1;e&=~(1<<n),a+=1;var u=32-$l(t)+n;if(30<u){var i=n-n%5;u=(e&(1<<i)-1).toString(32),e>>=i,n-=i,gt=1<<32-$l(t)+n|a<<n|e,bt=u+l}else gt=1<<u|a<<n|e,bt=l}function Vf(l){l.return!==null&&(Ut(l,1),Sm(l,1,0))}function Qf(l){for(;l===wu;)wu=ye[--ge],ye[ge]=null,xn=ye[--ge],ye[ge]=null;for(;l===ya;)ya=et[--nt],et[nt]=null,bt=et[--nt],et[nt]=null,gt=et[--nt],et[nt]=null}function zm(l,t){et[nt++]=gt,et[nt++]=bt,et[nt++]=ya,gt=t.id,bt=t.overflow,ya=l}var Cl=null,ul=null,Q=!1,oa=null,ct=!1,Jc=Error(A(519));function ga(l){var t=Error(A(418,1<arguments.length&&arguments[1]!==void 0&&arguments[1]?"text":"HTML",""));throw Dn(it(t,l)),Jc}function Dr(l){var t=l.stateNode,a=l.type,e=l.memoizedProps;switch(t[Ol]=l,t[Vl]=e,a){case"dialog":G("cancel",t),G("close",t);break;case"iframe":case"object":case"embed":G("load",t);break;case"video":case"audio":for(a=0;a<Hn.length;a++)G(Hn[a],t);break;case"source":G("error",t);break;case"img":case"image":case"link":G("error",t),G("load",t);break;case"details":G("toggle",t);break;case"input":G("invalid",t),Id(t,e.value,e.defaultValue,e.checked,e.defaultChecked,e.type,e.name,!0);break;case"select":G("invalid",t);break;case"textarea":G("invalid",t),Rd(t,e.value,e.defaultValue,e.children)}a=e.children,typeof a!="string"&&typeof a!="number"&&typeof a!="bigint"||t.textContent===""+a||e.suppressHydrationWarning===!0||e0(t.textContent,a)?(e.popover!=null&&(G("beforetoggle",t),G("toggle",t)),e.onScroll!=null&&G("scroll",t),e.onScrollEnd!=null&&G("scrollend",t),e.onClick!=null&&(t.onclick=qt),t=!0):t=!1,t||ga(l,!0)}function Br(l){for(Cl=l.return;Cl;)switch(Cl.tag){case 5:case 31:case 13:ct=!1;return;case 27:case 3:ct=!0;return;default:Cl=Cl.return}}function ne(l){if(l!==Cl)return!1;if(!Q)return Br(l),Q=!0,!1;var t=l.tag,a;if((a=t!==3&&t!==27)&&((a=t===5)&&(a=l.type,a=!(a!=="form"&&a!=="button")||bf(l.type,l.memoizedProps)),a=!a),a&&ul&&ga(l),Br(l),t===13){if(l=l.memoizedState,l=l!==null?l.dehydrated:null,!l)throw Error(A(317));ul=bd(l)}else if(t===31){if(l=l.memoizedState,l=l!==null?l.dehydrated:null,!l)throw Error(A(317));ul=bd(l)}else t===27?(t=ul,Aa(l.type)?(l=Mf,Mf=null,ul=l):ul=t):ul=Cl?ot(l.stateNode.nextSibling):null;return!0}function Ya(){ul=Cl=null,Q=!1}function sc(){var l=oa;return l!==null&&(Ll===null?Ll=l:Ll.push.apply(Ll,l),oa=null),l}function Dn(l){oa===null?oa=[l]:oa.push(l)}var Wc=At(null),Ka=null,Yt=null;function Rt(l,t,a){tl(Wc,t._currentValue),t._currentValue=a}function Lt(l){l._currentValue=Wc.current,Nl(Wc)}function Fc(l,t,a){for(;l!==null;){var e=l.alternate;if((l.childLanes&t)!==t?(l.childLanes|=t,e!==null&&(e.childLanes|=t)):e!==null&&(e.childLanes&t)!==t&&(e.childLanes|=t),l===a)break;l=l.return}}function $c(l,t,a,e){var n=l.child;for(n!==null&&(n.return=l);n!==null;){var u=n.dependencies;if(u!==null){var i=n.child;u=u.firstContext;l:for(;u!==null;){var c=u;u=n;for(var f=0;f<t.length;f++)if(c.context===t[f]){u.lanes|=a,c=u.alternate,c!==null&&(c.lanes|=a),Fc(u.return,a,l),e||(i=null);break l}u=c.next}}else if(n.tag===18){if(i=n.return,i===null)throw Error(A(341));i.lanes|=a,u=i.alternate,u!==null&&(u.lanes|=a),Fc(i,a,l),i=null}else i=n.child;if(i!==null)i.return=n;else for(i=n;i!==null;){if(i===l){i=null;break}if(n=i.sibling,n!==null){n.return=i.return,i=n;break}i=i.return}n=i}}function Ze(l,t,a,e){l=null;for(var n=t,u=!1;n!==null;){if(!u){if((n.flags&524288)!==0)u=!0;else if((n.flags&262144)!==0)break}if(n.tag===10){var i=n.alternate;if(i===null)throw Error(A(387));if(i=i.memoizedProps,i!==null){var c=n.type;Pl(n.pendingProps.value,i.value)||(l!==null?l.push(c):l=[c])}}else if(n===Gu.current){if(i=n.alternate,i===null)throw Error(A(387));i.memoizedState.memoizedState!==n.memoizedState.memoizedState&&(l!==null?l.push(qn):l=[qn])}n=n.return}l!==null&&$c(t,l,a,e),t.flags|=262144}function Ku(l){for(l=l.firstContext;l!==null;){if(!Pl(l.context._currentValue,l.memoizedValue))return!0;l=l.next}return!1}function Ga(l){Ka=l,Yt=null,l=l.dependencies,l!==null&&(l.firstContext=null)}function xl(l){return Am(Ka,l)}function mu(l,t){return Ka===null&&Ga(l),Am(l,t)}function Am(l,t){var a=t._currentValue;if(t={context:t,memoizedValue:a,next:null},Yt===null){if(l===null)throw Error(A(308));Yt=t,l.dependencies={lanes:0,firstContext:t},l.flags|=524288}else Yt=Yt.next=t;return a}var Dv=typeof AbortController<"u"?AbortController:function(){var l=[],t=this.signal={aborted:!1,addEventListener:function(a,e){l.push(e)}};this.abort=function(){t.aborted=!0,l.forEach(function(a){return a()})}},Bv=Sl.unstable_scheduleCallback,_v=Sl.unstable_NormalPriority,yl={$$typeof:jt,Consumer:null,Provider:null,_currentValue:null,_currentValue2:null,_threadCount:0};function Xf(){return{controller:new Dv,data:new Map,refCount:0}}function wn(l){l.refCount--,l.refCount===0&&Bv(_v,function(){l.controller.abort()})}var vn=null,Ic=0,De=0,Me=null;function Uv(l,t){if(vn===null){var a=vn=[];Ic=0,De=vo(),Me={status:"pending",value:void 0,then:function(e){a.push(e)}}}return Ic++,t.then(_r,_r),t}function _r(){if(--Ic===0&&vn!==null){Me!==null&&(Me.status="fulfilled");var l=vn;vn=null,De=0,Me=null;for(var t=0;t<l.length;t++)(0,l[t])()}}function Hv(l,t){var a=[],e={status:"pending",value:null,reason:null,then:function(n){a.push(n)}};return l.then(function(){e.status="fulfilled",e.value=t;for(var n=0;n<a.length;n++)(0,a[n])(t)},function(n){for(e.status="rejected",e.reason=n,n=0;n<a.length;n++)(0,a[n])(void 0)}),e}var Ur=B.S;B.S=function(l,t){q1=Wl(),typeof t=="object"&&t!==null&&typeof t.then=="function"&&Uv(l,t),Ur!==null&&Ur(l,t)};var Ha=At(null);function kf(){var l=Ha.current;return l!==null?l:ll.pooledCache}function Cu(l,t){t===null?tl(Ha,Ha.current):tl(Ha,t.pool)}function Mm(){var l=kf();return l===null?null:{parent:yl._currentValue,pool:l}}var Ve=Error(A(460)),wf=Error(A(474)),bi=Error(A(542)),Ju={then:function(){}};function Hr(l){return l=l.status,l==="fulfilled"||l==="rejected"}function Nm(l,t,a){switch(a=l[a],a===void 0?l.push(t):a!==t&&(t.then(qt,qt),t=a),t.status){case"fulfilled":return t.value;case"rejected":throw l=t.reason,qr(l),l;default:if(typeof t.status=="string")t.then(qt,qt);else{if(l=ll,l!==null&&100<l.shellSuspendCounter)throw Error(A(482));l=t,l.status="pending",l.then(function(e){if(t.status==="pending"){var n=t;n.status="fulfilled",n.value=e}},function(e){if(t.status==="pending"){var n=t;n.status="rejected",n.reason=e}})}switch(t.status){case"fulfilled":return t.value;case"rejected":throw l=t.reason,qr(l),l}throw ja=t,Ve}}function Da(l){try{var t=l._init;return t(l._payload)}catch(a){throw a!==null&&typeof a=="object"&&typeof a.then=="function"?(ja=a,Ve):a}}var ja=null;function jr(){if(ja===null)throw Error(A(459));var l=ja;return ja=null,l}function qr(l){if(l===Ve||l===bi)throw Error(A(483))}var Ne=null,Bn=0;function hu(l){var t=Bn;return Bn+=1,Ne===null&&(Ne=[]),Nm(Ne,l,t)}function tn(l,t){t=t.props.ref,l.ref=t!==void 0?t:null}function vu(l,t){throw t.$$typeof===Sh?Error(A(525)):(l=Object.prototype.toString.call(t),Error(A(31,l==="[object Object]"?"object with keys {"+Object.keys(t).join(", ")+"}":l)))}function Em(l){function t(r,s){if(l){var h=r.deletions;h===null?(r.deletions=[s],r.flags|=16):h.push(s)}}function a(r,s){if(!l)return null;for(;s!==null;)t(r,s),s=s.sibling;return null}function e(r){for(var s=new Map;r!==null;)r.key!==null?s.set(r.key,r):s.set(r.index,r),r=r.sibling;return s}function n(r,s){return r=Gt(r,s),r.index=0,r.sibling=null,r}function u(r,s,h){return r.index=h,l?(h=r.alternate,h!==null?(h=h.index,h<s?(r.flags|=67108866,s):h):(r.flags|=67108866,s)):(r.flags|=1048576,s)}function i(r){return l&&r.alternate===null&&(r.flags|=67108866),r}function c(r,s,h,z){return s===null||s.tag!==6?(s=fc(h,r.mode,z),s.return=r,s):(s=n(s,h),s.return=r,s)}function f(r,s,h,z){var x=h.type;return x===fe?y(r,s,h.props.children,z,h.key):s!==null&&(s.elementType===x||typeof x=="object"&&x!==null&&x.$$typeof===It&&Da(x)===s.type)?(s=n(s,h.props),tn(s,h),s.return=r,s):(s=Ou(h.type,h.key,h.props,null,r.mode,z),tn(s,h),s.return=r,s)}function d(r,s,h,z){return s===null||s.tag!==4||s.stateNode.containerInfo!==h.containerInfo||s.stateNode.implementation!==h.implementation?(s=oc(h,r.mode,z),s.return=r,s):(s=n(s,h.children||[]),s.return=r,s)}function y(r,s,h,z,x){return s===null||s.tag!==7?(s=Ua(h,r.mode,z,x),s.return=r,s):(s=n(s,h),s.return=r,s)}function S(r,s,h){if(typeof s=="string"&&s!==""||typeof s=="number"||typeof s=="bigint")return s=fc(""+s,r.mode,h),s.return=r,s;if(typeof s=="object"&&s!==null){switch(s.$$typeof){case uu:return h=Ou(s.type,s.key,s.props,null,r.mode,h),tn(h,s),h.return=r,h;case cn:return s=oc(s,r.mode,h),s.return=r,s;case It:return s=Da(s),S(r,s,h)}if(fn(s)||Re(s))return s=Ua(s,r.mode,h,null),s.return=r,s;if(typeof s.then=="function")return S(r,hu(s),h);if(s.$$typeof===jt)return S(r,mu(r,s),h);vu(r,s)}return null}function v(r,s,h,z){var x=s!==null?s.key:null;if(typeof h=="string"&&h!==""||typeof h=="number"||typeof h=="bigint")return x!==null?null:c(r,s,""+h,z);if(typeof h=="object"&&h!==null){switch(h.$$typeof){case uu:return h.key===x?f(r,s,h,z):null;case cn:return h.key===x?d(r,s,h,z):null;case It:return h=Da(h),v(r,s,h,z)}if(fn(h)||Re(h))return x!==null?null:y(r,s,h,z,null);if(typeof h.then=="function")return v(r,s,hu(h),z);if(h.$$typeof===jt)return v(r,s,mu(r,h),z);vu(r,h)}return null}function p(r,s,h,z,x){if(typeof z=="string"&&z!==""||typeof z=="number"||typeof z=="bigint")return r=r.get(h)||null,c(s,r,""+z,x);if(typeof z=="object"&&z!==null){switch(z.$$typeof){case uu:return r=r.get(z.key===null?h:z.key)||null,f(s,r,z,x);case cn:return r=r.get(z.key===null?h:z.key)||null,d(s,r,z,x);case It:return z=Da(z),p(r,s,h,z,x)}if(fn(z)||Re(z))return r=r.get(h)||null,y(s,r,z,x,null);if(typeof z.then=="function")return p(r,s,h,hu(z),x);if(z.$$typeof===jt)return p(r,s,h,mu(s,z),x);vu(s,z)}return null}function M(r,s,h,z){for(var x=null,k=null,O=s,H=s=0,Z=null;O!==null&&H<h.length;H++){O.index>H?(Z=O,O=null):Z=O.sibling;var w=v(r,O,h[H],z);if(w===null){O===null&&(O=Z);break}l&&O&&w.alternate===null&&t(r,O),s=u(w,s,H),k===null?x=w:k.sibling=w,k=w,O=Z}if(H===h.length)return a(r,O),Q&&Ut(r,H),x;if(O===null){for(;H<h.length;H++)O=S(r,h[H],z),O!==null&&(s=u(O,s,H),k===null?x=O:k.sibling=O,k=O);return Q&&Ut(r,H),x}for(O=e(O);H<h.length;H++)Z=p(O,r,H,h[H],z),Z!==null&&(l&&Z.alternate!==null&&O.delete(Z.key===null?H:Z.key),s=u(Z,s,H),k===null?x=Z:k.sibling=Z,k=Z);return l&&O.forEach(function(Jt){return t(r,Jt)}),Q&&Ut(r,H),x}function T(r,s,h,z){if(h==null)throw Error(A(151));for(var x=null,k=null,O=s,H=s=0,Z=null,w=h.next();O!==null&&!w.done;H++,w=h.next()){O.index>H?(Z=O,O=null):Z=O.sibling;var Jt=v(r,O,w.value,z);if(Jt===null){O===null&&(O=Z);break}l&&O&&Jt.alternate===null&&t(r,O),s=u(Jt,s,H),k===null?x=Jt:k.sibling=Jt,k=Jt,O=Z}if(w.done)return a(r,O),Q&&Ut(r,H),x;if(O===null){for(;!w.done;H++,w=h.next())w=S(r,w.value,z),w!==null&&(s=u(w,s,H),k===null?x=w:k.sibling=w,k=w);return Q&&Ut(r,H),x}for(O=e(O);!w.done;H++,w=h.next())w=p(O,r,H,w.value,z),w!==null&&(l&&w.alternate!==null&&O.delete(w.key===null?H:w.key),s=u(w,s,H),k===null?x=w:k.sibling=w,k=w);return l&&O.forEach(function(A0){return t(r,A0)}),Q&&Ut(r,H),x}function Y(r,s,h,z){if(typeof h=="object"&&h!==null&&h.type===fe&&h.key===null&&(h=h.props.children),typeof h=="object"&&h!==null){switch(h.$$typeof){case uu:l:{for(var x=h.key;s!==null;){if(s.key===x){if(x=h.type,x===fe){if(s.tag===7){a(r,s.sibling),z=n(s,h.props.children),z.return=r,r=z;break l}}else if(s.elementType===x||typeof x=="object"&&x!==null&&x.$$typeof===It&&Da(x)===s.type){a(r,s.sibling),z=n(s,h.props),tn(z,h),z.return=r,r=z;break l}a(r,s);break}else t(r,s);s=s.sibling}h.type===fe?(z=Ua(h.props.children,r.mode,z,h.key),z.return=r,r=z):(z=Ou(h.type,h.key,h.props,null,r.mode,z),tn(z,h),z.return=r,r=z)}return i(r);case cn:l:{for(x=h.key;s!==null;){if(s.key===x)if(s.tag===4&&s.stateNode.containerInfo===h.containerInfo&&s.stateNode.implementation===h.implementation){a(r,s.sibling),z=n(s,h.children||[]),z.return=r,r=z;break l}else{a(r,s);break}else t(r,s);s=s.sibling}z=oc(h,r.mode,z),z.return=r,r=z}return i(r);case It:return h=Da(h),Y(r,s,h,z)}if(fn(h))return M(r,s,h,z);if(Re(h)){if(x=Re(h),typeof x!="function")throw Error(A(150));return h=x.call(h),T(r,s,h,z)}if(typeof h.then=="function")return Y(r,s,hu(h),z);if(h.$$typeof===jt)return Y(r,s,mu(r,h),z);vu(r,h)}return typeof h=="string"&&h!==""||typeof h=="number"||typeof h=="bigint"?(h=""+h,s!==null&&s.tag===6?(a(r,s.sibling),z=n(s,h),z.return=r,r=z):(a(r,s),z=fc(h,r.mode,z),z.return=r,r=z),i(r)):a(r,s)}return function(r,s,h,z){try{Bn=0;var x=Y(r,s,h,z);return Ne=null,x}catch(O){if(O===Ve||O===bi)throw O;var k=Kl(29,O,null,r.mode);return k.lanes=z,k.return=r,k}}}var La=Em(!0),Tm=Em(!1),Pt=!1;function Kf(l){l.updateQueue={baseState:l.memoizedState,firstBaseUpdate:null,lastBaseUpdate:null,shared:{pending:null,lanes:0,hiddenCallbacks:null},callbacks:null}}function Pc(l,t){l=l.updateQueue,t.updateQueue===l&&(t.updateQueue={baseState:l.baseState,firstBaseUpdate:l.firstBaseUpdate,lastBaseUpdate:l.lastBaseUpdate,shared:l.shared,callbacks:null})}function sa(l){return{lane:l,tag:0,payload:null,callback:null,next:null}}function ra(l,t,a){var e=l.updateQueue;if(e===null)return null;if(e=e.shared,(K&2)!==0){var n=e.pending;return n===null?t.next=t:(t.next=n.next,n.next=t),e.pending=t,t=ku(l),ym(l,null,a),t}return gi(l,e,t,a),ku(l)}function pn(l,t,a){if(t=t.updateQueue,t!==null&&(t=t.shared,(a&4194048)!==0)){var e=t.lanes;e&=l.pendingLanes,a|=e,t.lanes=a,kd(l,a)}}function rc(l,t){var a=l.updateQueue,e=l.alternate;if(e!==null&&(e=e.updateQueue,a===e)){var n=null,u=null;if(a=a.firstBaseUpdate,a!==null){do{var i={lane:a.lane,tag:a.tag,payload:a.payload,callback:null,next:null};u===null?n=u=i:u=u.next=i,a=a.next}while(a!==null);u===null?n=u=t:u=u.next=t}else n=u=t;a={baseState:e.baseState,firstBaseUpdate:n,lastBaseUpdate:u,shared:e.shared,callbacks:e.callbacks},l.updateQueue=a;return}l=a.lastBaseUpdate,l===null?a.firstBaseUpdate=t:l.next=t,a.lastBaseUpdate=t}var Rc=!1;function yn(){if(Rc){var l=Me;if(l!==null)throw l}}function gn(l,t,a,e){Rc=!1;var n=l.updateQueue;Pt=!1;var u=n.firstBaseUpdate,i=n.lastBaseUpdate,c=n.shared.pending;if(c!==null){n.shared.pending=null;var f=c,d=f.next;f.next=null,i===null?u=d:i.next=d,i=f;var y=l.alternate;y!==null&&(y=y.updateQueue,c=y.lastBaseUpdate,c!==i&&(c===null?y.firstBaseUpdate=d:c.next=d,y.lastBaseUpdate=f))}if(u!==null){var S=n.baseState;i=0,y=d=f=null,c=u;do{var v=c.lane&-536870913,p=v!==c.lane;if(p?(V&v)===v:(e&v)===v){v!==0&&v===De&&(Rc=!0),y!==null&&(y=y.next={lane:0,tag:c.tag,payload:c.payload,callback:null,next:null});l:{var M=l,T=c;v=t;var Y=a;switch(T.tag){case 1:if(M=T.payload,typeof M=="function"){S=M.call(Y,S,v);break l}S=M;break l;case 3:M.flags=M.flags&-65537|128;case 0:if(M=T.payload,v=typeof M=="function"?M.call(Y,S,v):M,v==null)break l;S=il({},S,v);break l;case 2:Pt=!0}}v=c.callback,v!==null&&(l.flags|=64,p&&(l.flags|=8192),p=n.callbacks,p===null?n.callbacks=[v]:p.push(v))}else p={lane:v,tag:c.tag,payload:c.payload,callback:c.callback,next:null},y===null?(d=y=p,f=S):y=y.next=p,i|=v;if(c=c.next,c===null){if(c=n.shared.pending,c===null)break;p=c,c=p.next,p.next=null,n.lastBaseUpdate=p,n.shared.pending=null}}while(!0);y===null&&(f=S),n.baseState=f,n.firstBaseUpdate=d,n.lastBaseUpdate=y,u===null&&(n.shared.lanes=0),Sa|=i,l.lanes=i,l.memoizedState=S}}function Om(l,t){if(typeof l!="function")throw Error(A(191,l));l.call(t)}function Cm(l,t){var a=l.callbacks;if(a!==null)for(l.callbacks=null,l=0;l<a.length;l++)Om(a[l],t)}var Be=At(null),Wu=At(0);function Yr(l,t){l=wt,tl(Wu,l),tl(Be,t),wt=l|t.baseLanes}function lf(){tl(Wu,wt),tl(Be,Be.current)}function Jf(){wt=Wu.current,Nl(Be),Nl(Wu)}var Rl=At(null),ft=null;function la(l){var t=l.alternate;tl(ml,ml.current&1),tl(Rl,l),ft===null&&(t===null||Be.current!==null||t.memoizedState!==null)&&(ft=l)}function tf(l){tl(ml,ml.current),tl(Rl,l),ft===null&&(ft=l)}function xm(l){l.tag===22?(tl(ml,ml.current),tl(Rl,l),ft===null&&(ft=l)):ta(l)}function ta(){tl(ml,ml.current),tl(Rl,Rl.current)}function wl(l){Nl(Rl),ft===l&&(ft=null),Nl(ml)}var ml=At(0);function Fu(l){for(var t=l;t!==null;){if(t.tag===13){var a=t.memoizedState;if(a!==null&&(a=a.dehydrated,a===null||zf(a)||Af(a)))return t}else if(t.tag===19&&(t.memoizedProps.revealOrder==="forwards"||t.memoizedProps.revealOrder==="backwards"||t.memoizedProps.revealOrder==="unstable_legacy-backwards"||t.memoizedProps.revealOrder==="together")){if((t.flags&128)!==0)return t}else if(t.child!==null){t.child.return=t,t=t.child;continue}if(t===l)break;for(;t.sibling===null;){if(t.return===null||t.return===l)return null;t=t.return}t.sibling.return=t.return,t=t.sibling}return null}var Qt=0,U=null,P=null,vl=null,$u=!1,Ee=!1,Za=!1,Iu=0,_n=0,Te=null,jv=0;function rl(){throw Error(A(321))}function Wf(l,t){if(t===null)return!1;for(var a=0;a<t.length&&a<l.length;a++)if(!Pl(l[a],t[a]))return!1;return!0}function Ff(l,t,a,e,n,u){return Qt=u,U=t,t.memoizedState=null,t.updateQueue=null,t.lanes=0,B.H=l===null||l.memoizedState===null?i1:io,Za=!1,u=a(e,n),Za=!1,Ee&&(u=Bm(t,a,e,n)),Dm(l),u}function Dm(l){B.H=Un;var t=P!==null&&P.next!==null;if(Qt=0,vl=P=U=null,$u=!1,_n=0,Te=null,t)throw Error(A(300));l===null||gl||(l=l.dependencies,l!==null&&Ku(l)&&(gl=!0))}function Bm(l,t,a,e){U=l;var n=0;do{if(Ee&&(Te=null),_n=0,Ee=!1,25<=n)throw Error(A(301));if(n+=1,vl=P=null,l.updateQueue!=null){var u=l.updateQueue;u.lastEffect=null,u.events=null,u.stores=null,u.memoCache!=null&&(u.memoCache.index=0)}B.H=c1,u=t(a,e)}while(Ee);return u}function qv(){var l=B.H,t=l.useState()[0];return t=typeof t.then=="function"?Kn(t):t,l=l.useState()[0],(P!==null?P.memoizedState:null)!==l&&(U.flags|=1024),t}function $f(){var l=Iu!==0;return Iu=0,l}function If(l,t,a){t.updateQueue=l.updateQueue,t.flags&=-2053,l.lanes&=~a}function Pf(l){if($u){for(l=l.memoizedState;l!==null;){var t=l.queue;t!==null&&(t.pending=null),l=l.next}$u=!1}Qt=0,vl=P=U=null,Ee=!1,_n=Iu=0,Te=null}function Hl(){var l={memoizedState:null,baseState:null,baseQueue:null,queue:null,next:null};return vl===null?U.memoizedState=vl=l:vl=vl.next=l,vl}function hl(){if(P===null){var l=U.alternate;l=l!==null?l.memoizedState:null}else l=P.next;var t=vl===null?U.memoizedState:vl.next;if(t!==null)vl=t,P=l;else{if(l===null)throw U.alternate===null?Error(A(467)):Error(A(310));P=l,l={memoizedState:P.memoizedState,baseState:P.baseState,baseQueue:P.baseQueue,queue:P.queue,next:null},vl===null?U.memoizedState=vl=l:vl=vl.next=l}return vl}function Si(){return{lastEffect:null,events:null,stores:null,memoCache:null}}function Kn(l){var t=_n;return _n+=1,Te===null&&(Te=[]),l=Nm(Te,l,t),t=U,(vl===null?t.memoizedState:vl.next)===null&&(t=t.alternate,B.H=t===null||t.memoizedState===null?i1:io),l}function zi(l){if(l!==null&&typeof l=="object"){if(typeof l.then=="function")return Kn(l);if(l.$$typeof===jt)return xl(l)}throw Error(A(438,String(l)))}function Rf(l){var t=null,a=U.updateQueue;if(a!==null&&(t=a.memoCache),t==null){var e=U.alternate;e!==null&&(e=e.updateQueue,e!==null&&(e=e.memoCache,e!=null&&(t={data:e.data.map(function(n){return n.slice()}),index:0})))}if(t==null&&(t={data:[],index:0}),a===null&&(a=Si(),U.updateQueue=a),a.memoCache=t,a=t.data[t.index],a===void 0)for(a=t.data[t.index]=Array(l),e=0;e<l;e++)a[e]=zh;return t.index++,a}function Xt(l,t){return typeof t=="function"?t(l):t}function xu(l){var t=hl();return lo(t,P,l)}function lo(l,t,a){var e=l.queue;if(e===null)throw Error(A(311));e.lastRenderedReducer=a;var n=l.baseQueue,u=e.pending;if(u!==null){if(n!==null){var i=n.next;n.next=u.next,u.next=i}t.baseQueue=n=u,e.pending=null}if(u=l.baseState,n===null)l.memoizedState=u;else{t=n.next;var c=i=null,f=null,d=t,y=!1;do{var S=d.lane&-536870913;if(S!==d.lane?(V&S)===S:(Qt&S)===S){var v=d.revertLane;if(v===0)f!==null&&(f=f.next={lane:0,revertLane:0,gesture:null,action:d.action,hasEagerState:d.hasEagerState,eagerState:d.eagerState,next:null}),S===De&&(y=!0);else if((Qt&v)===v){d=d.next,v===De&&(y=!0);continue}else S={lane:0,revertLane:d.revertLane,gesture:null,action:d.action,hasEagerState:d.hasEagerState,eagerState:d.eagerState,next:null},f===null?(c=f=S,i=u):f=f.next=S,U.lanes|=v,Sa|=v;S=d.action,Za&&a(u,S),u=d.hasEagerState?d.eagerState:a(u,S)}else v={lane:S,revertLane:d.revertLane,gesture:d.gesture,action:d.action,hasEagerState:d.hasEagerState,eagerState:d.eagerState,next:null},f===null?(c=f=v,i=u):f=f.next=v,U.lanes|=S,Sa|=S;d=d.next}while(d!==null&&d!==t);if(f===null?i=u:f.next=c,!Pl(u,l.memoizedState)&&(gl=!0,y&&(a=Me,a!==null)))throw a;l.memoizedState=u,l.baseState=i,l.baseQueue=f,e.lastRenderedState=u}return n===null&&(e.lanes=0),[l.memoizedState,e.dispatch]}function dc(l){var t=hl(),a=t.queue;if(a===null)throw Error(A(311));a.lastRenderedReducer=l;var e=a.dispatch,n=a.pending,u=t.memoizedState;if(n!==null){a.pending=null;var i=n=n.next;do u=l(u,i.action),i=i.next;while(i!==n);Pl(u,t.memoizedState)||(gl=!0),t.memoizedState=u,t.baseQueue===null&&(t.baseState=u),a.lastRenderedState=u}return[u,e]}function _m(l,t,a){var e=U,n=hl(),u=Q;if(u){if(a===void 0)throw Error(A(407));a=a()}else a=t();var i=!Pl((P||n).memoizedState,a);if(i&&(n.memoizedState=a,gl=!0),n=n.queue,to(jm.bind(null,e,n,l),[l]),n.getSnapshot!==t||i||vl!==null&&vl.memoizedState.tag&1){if(e.flags|=2048,_e(9,{destroy:void 0},Hm.bind(null,e,n,a,t),null),ll===null)throw Error(A(349));u||(Qt&127)!==0||Um(e,t,a)}return a}function Um(l,t,a){l.flags|=16384,l={getSnapshot:t,value:a},t=U.updateQueue,t===null?(t=Si(),U.updateQueue=t,t.stores=[l]):(a=t.stores,a===null?t.stores=[l]:a.push(l))}function Hm(l,t,a,e){t.value=a,t.getSnapshot=e,qm(t)&&Ym(l)}function jm(l,t,a){return a(function(){qm(t)&&Ym(l)})}function qm(l){var t=l.getSnapshot;l=l.value;try{var a=t();return!Pl(l,a)}catch{return!0}}function Ym(l){var t=wa(l,2);t!==null&&Zl(t,l,2)}function af(l){var t=Hl();if(typeof l=="function"){var a=l;if(l=a(),Za){ea(!0);try{a()}finally{ea(!1)}}}return t.memoizedState=t.baseState=l,t.queue={pending:null,lanes:0,dispatch:null,lastRenderedReducer:Xt,lastRenderedState:l},t}function Gm(l,t,a,e){return l.baseState=a,lo(l,P,typeof e=="function"?e:Xt)}function Yv(l,t,a,e,n){if(Mi(l))throw Error(A(485));if(l=t.action,l!==null){var u={payload:n,action:l,next:null,isTransition:!0,status:"pending",value:null,reason:null,listeners:[],then:function(i){u.listeners.push(i)}};B.T!==null?a(!0):u.isTransition=!1,e(u),a=t.pending,a===null?(u.next=t.pending=u,Lm(t,u)):(u.next=a.next,t.pending=a.next=u)}}function Lm(l,t){var a=t.action,e=t.payload,n=l.state;if(t.isTransition){var u=B.T,i={};B.T=i;try{var c=a(n,e),f=B.S;f!==null&&f(i,c),Gr(l,t,c)}catch(d){ef(l,t,d)}finally{u!==null&&i.types!==null&&(u.types=i.types),B.T=u}}else try{u=a(n,e),Gr(l,t,u)}catch(d){ef(l,t,d)}}function Gr(l,t,a){a!==null&&typeof a=="object"&&typeof a.then=="function"?a.then(function(e){Lr(l,t,e)},function(e){return ef(l,t,e)}):Lr(l,t,a)}function Lr(l,t,a){t.status="fulfilled",t.value=a,Zm(t),l.state=a,t=l.pending,t!==null&&(a=t.next,a===t?l.pending=null:(a=a.next,t.next=a,Lm(l,a)))}function ef(l,t,a){var e=l.pending;if(l.pending=null,e!==null){e=e.next;do t.status="rejected",t.reason=a,Zm(t),t=t.next;while(t!==e)}l.action=null}function Zm(l){l=l.listeners;for(var t=0;t<l.length;t++)(0,l[t])()}function Vm(l,t){return t}function Zr(l,t){if(Q){var a=ll.formState;if(a!==null){l:{var e=U;if(Q){if(ul){t:{for(var n=ul,u=ct;n.nodeType!==8;){if(!u){n=null;break t}if(n=ot(n.nextSibling),n===null){n=null;break t}}u=n.data,n=u==="F!"||u==="F"?n:null}if(n){ul=ot(n.nextSibling),e=n.data==="F!";break l}}ga(e)}e=!1}e&&(t=a[0])}}return a=Hl(),a.memoizedState=a.baseState=t,e={pending:null,lanes:0,dispatch:null,lastRenderedReducer:Vm,lastRenderedState:t},a.queue=e,a=e1.bind(null,U,e),e.dispatch=a,e=af(!1),u=uo.bind(null,U,!1,e.queue),e=Hl(),n={state:t,dispatch:null,action:l,pending:null},e.queue=n,a=Yv.bind(null,U,n,u,a),n.dispatch=a,e.memoizedState=l,[t,a,!1]}function Vr(l){var t=hl();return Qm(t,P,l)}function Qm(l,t,a){if(t=lo(l,t,Vm)[0],l=xu(Xt)[0],typeof t=="object"&&t!==null&&typeof t.then=="function")try{var e=Kn(t)}catch(i){throw i===Ve?bi:i}else e=t;t=hl();var n=t.queue,u=n.dispatch;return a!==t.memoizedState&&(U.flags|=2048,_e(9,{destroy:void 0},Gv.bind(null,n,a),null)),[e,u,l]}function Gv(l,t){l.action=t}function Qr(l){var t=hl(),a=P;if(a!==null)return Qm(t,a,l);hl(),t=t.memoizedState,a=hl();var e=a.queue.dispatch;return a.memoizedState=l,[t,e,!1]}function _e(l,t,a,e){return l={tag:l,create:a,deps:e,inst:t,next:null},t=U.updateQueue,t===null&&(t=Si(),U.updateQueue=t),a=t.lastEffect,a===null?t.lastEffect=l.next=l:(e=a.next,a.next=l,l.next=e,t.lastEffect=l),l}function Xm(){return hl().memoizedState}function Du(l,t,a,e){var n=Hl();U.flags|=l,n.memoizedState=_e(1|t,{destroy:void 0},a,e===void 0?null:e)}function Ai(l,t,a,e){var n=hl();e=e===void 0?null:e;var u=n.memoizedState.inst;P!==null&&e!==null&&Wf(e,P.memoizedState.deps)?n.memoizedState=_e(t,u,a,e):(U.flags|=l,n.memoizedState=_e(1|t,u,a,e))}function Xr(l,t){Du(8390656,8,l,t)}function to(l,t){Ai(2048,8,l,t)}function Lv(l){U.flags|=4;var t=U.updateQueue;if(t===null)t=Si(),U.updateQueue=t,t.events=[l];else{var a=t.events;a===null?t.events=[l]:a.push(l)}}function km(l){var t=hl().memoizedState;return Lv({ref:t,nextImpl:l}),function(){if((K&2)!==0)throw Error(A(440));return t.impl.apply(void 0,arguments)}}function wm(l,t){return Ai(4,2,l,t)}function Km(l,t){return Ai(4,4,l,t)}function Jm(l,t){if(typeof t=="function"){l=l();var a=t(l);return function(){typeof a=="function"?a():t(null)}}if(t!=null)return l=l(),t.current=l,function(){t.current=null}}function Wm(l,t,a){a=a!=null?a.concat([l]):null,Ai(4,4,Jm.bind(null,t,l),a)}function ao(){}function Fm(l,t){var a=hl();t=t===void 0?null:t;var e=a.memoizedState;return t!==null&&Wf(t,e[1])?e[0]:(a.memoizedState=[l,t],l)}function $m(l,t){var a=hl();t=t===void 0?null:t;var e=a.memoizedState;if(t!==null&&Wf(t,e[1]))return e[0];if(e=l(),Za){ea(!0);try{l()}finally{ea(!1)}}return a.memoizedState=[e,t],e}function eo(l,t,a){return a===void 0||(Qt&1073741824)!==0&&(V&261930)===0?l.memoizedState=t:(l.memoizedState=a,l=G1(),U.lanes|=l,Sa|=l,a)}function Im(l,t,a,e){return Pl(a,t)?a:Be.current!==null?(l=eo(l,a,e),Pl(l,t)||(gl=!0),l):(Qt&42)===0||(Qt&1073741824)!==0&&(V&261930)===0?(gl=!0,l.memoizedState=a):(l=G1(),U.lanes|=l,Sa|=l,t)}function Pm(l,t,a,e,n){var u=J.p;J.p=u!==0&&8>u?u:8;var i=B.T,c={};B.T=c,uo(l,!1,t,a);try{var f=n(),d=B.S;if(d!==null&&d(c,f),f!==null&&typeof f=="object"&&typeof f.then=="function"){var y=Hv(f,e);bn(l,t,y,Il(l))}else bn(l,t,e,Il(l))}catch(S){bn(l,t,{then:function(){},status:"rejected",reason:S},Il())}finally{J.p=u,i!==null&&c.types!==null&&(i.types=c.types),B.T=i}}function Zv(){}function nf(l,t,a,e){if(l.tag!==5)throw Error(A(476));var n=Rm(l).queue;Pm(l,n,t,_a,a===null?Zv:function(){return l1(l),a(e)})}function Rm(l){var t=l.memoizedState;if(t!==null)return t;t={memoizedState:_a,baseState:_a,baseQueue:null,queue:{pending:null,lanes:0,dispatch:null,lastRenderedReducer:Xt,lastRenderedState:_a},next:null};var a={};return t.next={memoizedState:a,baseState:a,baseQueue:null,queue:{pending:null,lanes:0,dispatch:null,lastRenderedReducer:Xt,lastRenderedState:a},next:null},l.memoizedState=t,l=l.alternate,l!==null&&(l.memoizedState=t),t}function l1(l){var t=Rm(l);t.next===null&&(t=l.alternate.memoizedState),bn(l,t.next.queue,{},Il())}function no(){return xl(qn)}function t1(){return hl().memoizedState}function a1(){return hl().memoizedState}function Vv(l){for(var t=l.return;t!==null;){switch(t.tag){case 24:case 3:var a=Il();l=sa(a);var e=ra(t,l,a);e!==null&&(Zl(e,t,a),pn(e,t,a)),t={cache:Xf()},l.payload=t;return}t=t.return}}function Qv(l,t,a){var e=Il();a={lane:e,revertLane:0,gesture:null,action:a,hasEagerState:!1,eagerState:null,next:null},Mi(l)?n1(t,a):(a=Lf(l,t,a,e),a!==null&&(Zl(a,l,e),u1(a,t,e)))}function e1(l,t,a){var e=Il();bn(l,t,a,e)}function bn(l,t,a,e){var n={lane:e,revertLane:0,gesture:null,action:a,hasEagerState:!1,eagerState:null,next:null};if(Mi(l))n1(t,n);else{var u=l.alternate;if(l.lanes===0&&(u===null||u.lanes===0)&&(u=t.lastRenderedReducer,u!==null))try{var i=t.lastRenderedState,c=u(i,a);if(n.hasEagerState=!0,n.eagerState=c,Pl(c,i))return gi(l,t,n,0),ll===null&&yi(),!1}catch{}if(a=Lf(l,t,n,e),a!==null)return Zl(a,l,e),u1(a,t,e),!0}return!1}function uo(l,t,a,e){if(e={lane:2,revertLane:vo(),gesture:null,action:e,hasEagerState:!1,eagerState:null,next:null},Mi(l)){if(t)throw Error(A(479))}else t=Lf(l,a,e,2),t!==null&&Zl(t,l,2)}function Mi(l){var t=l.alternate;return l===U||t!==null&&t===U}function n1(l,t){Ee=$u=!0;var a=l.pending;a===null?t.next=t:(t.next=a.next,a.next=t),l.pending=t}function u1(l,t,a){if((a&4194048)!==0){var e=t.lanes;e&=l.pendingLanes,a|=e,t.lanes=a,kd(l,a)}}var Un={readContext:xl,use:zi,useCallback:rl,useContext:rl,useEffect:rl,useImperativeHandle:rl,useLayoutEffect:rl,useInsertionEffect:rl,useMemo:rl,useReducer:rl,useRef:rl,useState:rl,useDebugValue:rl,useDeferredValue:rl,useTransition:rl,useSyncExternalStore:rl,useId:rl,useHostTransitionStatus:rl,useFormState:rl,useActionState:rl,useOptimistic:rl,useMemoCache:rl,useCacheRefresh:rl};Un.useEffectEvent=rl;var i1={readContext:xl,use:zi,useCallback:function(l,t){return Hl().memoizedState=[l,t===void 0?null:t],l},useContext:xl,useEffect:Xr,useImperativeHandle:function(l,t,a){a=a!=null?a.concat([l]):null,Du(4194308,4,Jm.bind(null,t,l),a)},useLayoutEffect:function(l,t){return Du(4194308,4,l,t)},useInsertionEffect:function(l,t){Du(4,2,l,t)},useMemo:function(l,t){var a=Hl();t=t===void 0?null:t;var e=l();if(Za){ea(!0);try{l()}finally{ea(!1)}}return a.memoizedState=[e,t],e},useReducer:function(l,t,a){var e=Hl();if(a!==void 0){var n=a(t);if(Za){ea(!0);try{a(t)}finally{ea(!1)}}}else n=t;return e.memoizedState=e.baseState=n,l={pending:null,lanes:0,dispatch:null,lastRenderedReducer:l,lastRenderedState:n},e.queue=l,l=l.dispatch=Qv.bind(null,U,l),[e.memoizedState,l]},useRef:function(l){var t=Hl();return l={current:l},t.memoizedState=l},useState:function(l){l=af(l);var t=l.queue,a=e1.bind(null,U,t);return t.dispatch=a,[l.memoizedState,a]},useDebugValue:ao,useDeferredValue:function(l,t){var a=Hl();return eo(a,l,t)},useTransition:function(){var l=af(!1);return l=Pm.bind(null,U,l.queue,!0,!1),Hl().memoizedState=l,[!1,l]},useSyncExternalStore:function(l,t,a){var e=U,n=Hl();if(Q){if(a===void 0)throw Error(A(407));a=a()}else{if(a=t(),ll===null)throw Error(A(349));(V&127)!==0||Um(e,t,a)}n.memoizedState=a;var u={value:a,getSnapshot:t};return n.queue=u,Xr(jm.bind(null,e,u,l),[l]),e.flags|=2048,_e(9,{destroy:void 0},Hm.bind(null,e,u,a,t),null),a},useId:function(){var l=Hl(),t=ll.identifierPrefix;if(Q){var a=bt,e=gt;a=(e&~(1<<32-$l(e)-1)).toString(32)+a,t="_"+t+"R_"+a,a=Iu++,0<a&&(t+="H"+a.toString(32)),t+="_"}else a=jv++,t="_"+t+"r_"+a.toString(32)+"_";return l.memoizedState=t},useHostTransitionStatus:no,useFormState:Zr,useActionState:Zr,useOptimistic:function(l){var t=Hl();t.memoizedState=t.baseState=l;var a={pending:null,lanes:0,dispatch:null,lastRenderedReducer:null,lastRenderedState:null};return t.queue=a,t=uo.bind(null,U,!0,a),a.dispatch=t,[l,t]},useMemoCache:Rf,useCacheRefresh:function(){return Hl().memoizedState=Vv.bind(null,U)},useEffectEvent:function(l){var t=Hl(),a={impl:l};return t.memoizedState=a,function(){if((K&2)!==0)throw Error(A(440));return a.impl.apply(void 0,arguments)}}},io={readContext:xl,use:zi,useCallback:Fm,useContext:xl,useEffect:to,useImperativeHandle:Wm,useInsertionEffect:wm,useLayoutEffect:Km,useMemo:$m,useReducer:xu,useRef:Xm,useState:function(){return xu(Xt)},useDebugValue:ao,useDeferredValue:function(l,t){var a=hl();return Im(a,P.memoizedState,l,t)},useTransition:function(){var l=xu(Xt)[0],t=hl().memoizedState;return[typeof l=="boolean"?l:Kn(l),t]},useSyncExternalStore:_m,useId:t1,useHostTransitionStatus:no,useFormState:Vr,useActionState:Vr,useOptimistic:function(l,t){var a=hl();return Gm(a,P,l,t)},useMemoCache:Rf,useCacheRefresh:a1};io.useEffectEvent=km;var c1={readContext:xl,use:zi,useCallback:Fm,useContext:xl,useEffect:to,useImperativeHandle:Wm,useInsertionEffect:wm,useLayoutEffect:Km,useMemo:$m,useReducer:dc,useRef:Xm,useState:function(){return dc(Xt)},useDebugValue:ao,useDeferredValue:function(l,t){var a=hl();return P===null?eo(a,l,t):Im(a,P.memoizedState,l,t)},useTransition:function(){var l=dc(Xt)[0],t=hl().memoizedState;return[typeof l=="boolean"?l:Kn(l),t]},useSyncExternalStore:_m,useId:t1,useHostTransitionStatus:no,useFormState:Qr,useActionState:Qr,useOptimistic:function(l,t){var a=hl();return P!==null?Gm(a,P,l,t):(a.baseState=l,[l,a.queue.dispatch])},useMemoCache:Rf,useCacheRefresh:a1};c1.useEffectEvent=km;function mc(l,t,a,e){t=l.memoizedState,a=a(e,t),a=a==null?t:il({},t,a),l.memoizedState=a,l.lanes===0&&(l.updateQueue.baseState=a)}var uf={enqueueSetState:function(l,t,a){l=l._reactInternals;var e=Il(),n=sa(e);n.payload=t,a!=null&&(n.callback=a),t=ra(l,n,e),t!==null&&(Zl(t,l,e),pn(t,l,e))},enqueueReplaceState:function(l,t,a){l=l._reactInternals;var e=Il(),n=sa(e);n.tag=1,n.payload=t,a!=null&&(n.callback=a),t=ra(l,n,e),t!==null&&(Zl(t,l,e),pn(t,l,e))},enqueueForceUpdate:function(l,t){l=l._reactInternals;var a=Il(),e=sa(a);e.tag=2,t!=null&&(e.callback=t),t=ra(l,e,a),t!==null&&(Zl(t,l,a),pn(t,l,a))}};function kr(l,t,a,e,n,u,i){return l=l.stateNode,typeof l.shouldComponentUpdate=="function"?l.shouldComponentUpdate(e,u,i):t.prototype&&t.prototype.isPureReactComponent?!Cn(a,e)||!Cn(n,u):!0}function wr(l,t,a,e){l=t.state,typeof t.componentWillReceiveProps=="function"&&t.componentWillReceiveProps(a,e),typeof t.UNSAFE_componentWillReceiveProps=="function"&&t.UNSAFE_componentWillReceiveProps(a,e),t.state!==l&&uf.enqueueReplaceState(t,t.state,null)}function Va(l,t){var a=t;if("ref"in t){a={};for(var e in t)e!=="ref"&&(a[e]=t[e])}if(l=l.defaultProps){a===t&&(a=il({},a));for(var n in l)a[n]===void 0&&(a[n]=l[n])}return a}function f1(l){Xu(l)}function o1(l){console.error(l)}function s1(l){Xu(l)}function Pu(l,t){try{var a=l.onUncaughtError;a(t.value,{componentStack:t.stack})}catch(e){setTimeout(function(){throw e})}}function Kr(l,t,a){try{var e=l.onCaughtError;e(a.value,{componentStack:a.stack,errorBoundary:t.tag===1?t.stateNode:null})}catch(n){setTimeout(function(){throw n})}}function cf(l,t,a){return a=sa(a),a.tag=3,a.payload={element:null},a.callback=function(){Pu(l,t)},a}function r1(l){return l=sa(l),l.tag=3,l}function d1(l,t,a,e){var n=a.type.getDerivedStateFromError;if(typeof n=="function"){var u=e.value;l.payload=function(){return n(u)},l.callback=function(){Kr(t,a,e)}}var i=a.stateNode;i!==null&&typeof i.componentDidCatch=="function"&&(l.callback=function(){Kr(t,a,e),typeof n!="function"&&(da===null?da=new Set([this]):da.add(this));var c=e.stack;this.componentDidCatch(e.value,{componentStack:c!==null?c:""})})}function Xv(l,t,a,e,n){if(a.flags|=32768,e!==null&&typeof e=="object"&&typeof e.then=="function"){if(t=a.alternate,t!==null&&Ze(t,a,n,!0),a=Rl.current,a!==null){switch(a.tag){case 31:case 13:return ft===null?ei():a.alternate===null&&dl===0&&(dl=3),a.flags&=-257,a.flags|=65536,a.lanes=n,e===Ju?a.flags|=16384:(t=a.updateQueue,t===null?a.updateQueue=new Set([e]):t.add(e),Nc(l,e,n)),!1;case 22:return a.flags|=65536,e===Ju?a.flags|=16384:(t=a.updateQueue,t===null?(t={transitions:null,markerInstances:null,retryQueue:new Set([e])},a.updateQueue=t):(a=t.retryQueue,a===null?t.retryQueue=new Set([e]):a.add(e)),Nc(l,e,n)),!1}throw Error(A(435,a.tag))}return Nc(l,e,n),ei(),!1}if(Q)return t=Rl.current,t!==null?((t.flags&65536)===0&&(t.flags|=256),t.flags|=65536,t.lanes=n,e!==Jc&&(l=Error(A(422),{cause:e}),Dn(it(l,a)))):(e!==Jc&&(t=Error(A(423),{cause:e}),Dn(it(t,a))),l=l.current.alternate,l.flags|=65536,n&=-n,l.lanes|=n,e=it(e,a),n=cf(l.stateNode,e,n),rc(l,n),dl!==4&&(dl=2)),!1;var u=Error(A(520),{cause:e});if(u=it(u,a),An===null?An=[u]:An.push(u),dl!==4&&(dl=2),t===null)return!0;e=it(e,a),a=t;do{switch(a.tag){case 3:return a.flags|=65536,l=n&-n,a.lanes|=l,l=cf(a.stateNode,e,l),rc(a,l),!1;case 1:if(t=a.type,u=a.stateNode,(a.flags&128)===0&&(typeof t.getDerivedStateFromError=="function"||u!==null&&typeof u.componentDidCatch=="function"&&(da===null||!da.has(u))))return a.flags|=65536,n&=-n,a.lanes|=n,n=r1(n),d1(n,l,a,e),rc(a,n),!1}a=a.return}while(a!==null);return!1}var co=Error(A(461)),gl=!1;function Tl(l,t,a,e){t.child=l===null?Tm(t,null,a,e):La(t,l.child,a,e)}function Jr(l,t,a,e,n){a=a.render;var u=t.ref;if("ref"in e){var i={};for(var c in e)c!=="ref"&&(i[c]=e[c])}else i=e;return Ga(t),e=Ff(l,t,a,i,u,n),c=$f(),l!==null&&!gl?(If(l,t,n),kt(l,t,n)):(Q&&c&&Vf(t),t.flags|=1,Tl(l,t,e,n),t.child)}function Wr(l,t,a,e,n){if(l===null){var u=a.type;return typeof u=="function"&&!Zf(u)&&u.defaultProps===void 0&&a.compare===null?(t.tag=15,t.type=u,m1(l,t,u,e,n)):(l=Ou(a.type,null,e,t,t.mode,n),l.ref=t.ref,l.return=t,t.child=l)}if(u=l.child,!fo(l,n)){var i=u.memoizedProps;if(a=a.compare,a=a!==null?a:Cn,a(i,e)&&l.ref===t.ref)return kt(l,t,n)}return t.flags|=1,l=Gt(u,e),l.ref=t.ref,l.return=t,t.child=l}function m1(l,t,a,e,n){if(l!==null){var u=l.memoizedProps;if(Cn(u,e)&&l.ref===t.ref)if(gl=!1,t.pendingProps=e=u,fo(l,n))(l.flags&131072)!==0&&(gl=!0);else return t.lanes=l.lanes,kt(l,t,n)}return ff(l,t,a,e,n)}function h1(l,t,a,e){var n=e.children,u=l!==null?l.memoizedState:null;if(l===null&&t.stateNode===null&&(t.stateNode={_visibility:1,_pendingMarkers:null,_retryCache:null,_transitions:null}),e.mode==="hidden"){if((t.flags&128)!==0){if(u=u!==null?u.baseLanes|a:a,l!==null){for(e=t.child=l.child,n=0;e!==null;)n=n|e.lanes|e.childLanes,e=e.sibling;e=n&~u}else e=0,t.child=null;return Fr(l,t,u,a,e)}if((a&536870912)!==0)t.memoizedState={baseLanes:0,cachePool:null},l!==null&&Cu(t,u!==null?u.cachePool:null),u!==null?Yr(t,u):lf(),xm(t);else return e=t.lanes=536870912,Fr(l,t,u!==null?u.baseLanes|a:a,a,e)}else u!==null?(Cu(t,u.cachePool),Yr(t,u),ta(t),t.memoizedState=null):(l!==null&&Cu(t,null),lf(),ta(t));return Tl(l,t,n,a),t.child}function sn(l,t){return l!==null&&l.tag===22||t.stateNode!==null||(t.stateNode={_visibility:1,_pendingMarkers:null,_retryCache:null,_transitions:null}),t.sibling}function Fr(l,t,a,e,n){var u=kf();return u=u===null?null:{parent:yl._currentValue,pool:u},t.memoizedState={baseLanes:a,cachePool:u},l!==null&&Cu(t,null),lf(),xm(t),l!==null&&Ze(l,t,e,!0),t.childLanes=n,null}function Bu(l,t){return t=Ru({mode:t.mode,children:t.children},l.mode),t.ref=l.ref,l.child=t,t.return=l,t}function $r(l,t,a){return La(t,l.child,null,a),l=Bu(t,t.pendingProps),l.flags|=2,wl(t),t.memoizedState=null,l}function kv(l,t,a){var e=t.pendingProps,n=(t.flags&128)!==0;if(t.flags&=-129,l===null){if(Q){if(e.mode==="hidden")return l=Bu(t,e),t.lanes=536870912,sn(null,l);if(tf(t),(l=ul)?(l=i0(l,ct),l=l!==null&&l.data==="&"?l:null,l!==null&&(t.memoizedState={dehydrated:l,treeContext:ya!==null?{id:gt,overflow:bt}:null,retryLane:536870912,hydrationErrors:null},a=bm(l),a.return=t,t.child=a,Cl=t,ul=null)):l=null,l===null)throw ga(t);return t.lanes=536870912,null}return Bu(t,e)}var u=l.memoizedState;if(u!==null){var i=u.dehydrated;if(tf(t),n)if(t.flags&256)t.flags&=-257,t=$r(l,t,a);else if(t.memoizedState!==null)t.child=l.child,t.flags|=128,t=null;else throw Error(A(558));else if(gl||Ze(l,t,a,!1),n=(a&l.childLanes)!==0,gl||n){if(e=ll,e!==null&&(i=wd(e,a),i!==0&&i!==u.retryLane))throw u.retryLane=i,wa(l,i),Zl(e,l,i),co;ei(),t=$r(l,t,a)}else l=u.treeContext,ul=ot(i.nextSibling),Cl=t,Q=!0,oa=null,ct=!1,l!==null&&zm(t,l),t=Bu(t,e),t.flags|=4096;return t}return l=Gt(l.child,{mode:e.mode,children:e.children}),l.ref=t.ref,t.child=l,l.return=t,l}function _u(l,t){var a=t.ref;if(a===null)l!==null&&l.ref!==null&&(t.flags|=4194816);else{if(typeof a!="function"&&typeof a!="object")throw Error(A(284));(l===null||l.ref!==a)&&(t.flags|=4194816)}}function ff(l,t,a,e,n){return Ga(t),a=Ff(l,t,a,e,void 0,n),e=$f(),l!==null&&!gl?(If(l,t,n),kt(l,t,n)):(Q&&e&&Vf(t),t.flags|=1,Tl(l,t,a,n),t.child)}function Ir(l,t,a,e,n,u){return Ga(t),t.updateQueue=null,a=Bm(t,e,a,n),Dm(l),e=$f(),l!==null&&!gl?(If(l,t,u),kt(l,t,u)):(Q&&e&&Vf(t),t.flags|=1,Tl(l,t,a,u),t.child)}function Pr(l,t,a,e,n){if(Ga(t),t.stateNode===null){var u=pe,i=a.contextType;typeof i=="object"&&i!==null&&(u=xl(i)),u=new a(e,u),t.memoizedState=u.state!==null&&u.state!==void 0?u.state:null,u.updater=uf,t.stateNode=u,u._reactInternals=t,u=t.stateNode,u.props=e,u.state=t.memoizedState,u.refs={},Kf(t),i=a.contextType,u.context=typeof i=="object"&&i!==null?xl(i):pe,u.state=t.memoizedState,i=a.getDerivedStateFromProps,typeof i=="function"&&(mc(t,a,i,e),u.state=t.memoizedState),typeof a.getDerivedStateFromProps=="function"||typeof u.getSnapshotBeforeUpdate=="function"||typeof u.UNSAFE_componentWillMount!="function"&&typeof u.componentWillMount!="function"||(i=u.state,typeof u.componentWillMount=="function"&&u.componentWillMount(),typeof u.UNSAFE_componentWillMount=="function"&&u.UNSAFE_componentWillMount(),i!==u.state&&uf.enqueueReplaceState(u,u.state,null),gn(t,e,u,n),yn(),u.state=t.memoizedState),typeof u.componentDidMount=="function"&&(t.flags|=4194308),e=!0}else if(l===null){u=t.stateNode;var c=t.memoizedProps,f=Va(a,c);u.props=f;var d=u.context,y=a.contextType;i=pe,typeof y=="object"&&y!==null&&(i=xl(y));var S=a.getDerivedStateFromProps;y=typeof S=="function"||typeof u.getSnapshotBeforeUpdate=="function",c=t.pendingProps!==c,y||typeof u.UNSAFE_componentWillReceiveProps!="function"&&typeof u.componentWillReceiveProps!="function"||(c||d!==i)&&wr(t,u,e,i),Pt=!1;var v=t.memoizedState;u.state=v,gn(t,e,u,n),yn(),d=t.memoizedState,c||v!==d||Pt?(typeof S=="function"&&(mc(t,a,S,e),d=t.memoizedState),(f=Pt||kr(t,a,f,e,v,d,i))?(y||typeof u.UNSAFE_componentWillMount!="function"&&typeof u.componentWillMount!="function"||(typeof u.componentWillMount=="function"&&u.componentWillMount(),typeof u.UNSAFE_componentWillMount=="function"&&u.UNSAFE_componentWillMount()),typeof u.componentDidMount=="function"&&(t.flags|=4194308)):(typeof u.componentDidMount=="function"&&(t.flags|=4194308),t.memoizedProps=e,t.memoizedState=d),u.props=e,u.state=d,u.context=i,e=f):(typeof u.componentDidMount=="function"&&(t.flags|=4194308),e=!1)}else{u=t.stateNode,Pc(l,t),i=t.memoizedProps,y=Va(a,i),u.props=y,S=t.pendingProps,v=u.context,d=a.contextType,f=pe,typeof d=="object"&&d!==null&&(f=xl(d)),c=a.getDerivedStateFromProps,(d=typeof c=="function"||typeof u.getSnapshotBeforeUpdate=="function")||typeof u.UNSAFE_componentWillReceiveProps!="function"&&typeof u.componentWillReceiveProps!="function"||(i!==S||v!==f)&&wr(t,u,e,f),Pt=!1,v=t.memoizedState,u.state=v,gn(t,e,u,n),yn();var p=t.memoizedState;i!==S||v!==p||Pt||l!==null&&l.dependencies!==null&&Ku(l.dependencies)?(typeof c=="function"&&(mc(t,a,c,e),p=t.memoizedState),(y=Pt||kr(t,a,y,e,v,p,f)||l!==null&&l.dependencies!==null&&Ku(l.dependencies))?(d||typeof u.UNSAFE_componentWillUpdate!="function"&&typeof u.componentWillUpdate!="function"||(typeof u.componentWillUpdate=="function"&&u.componentWillUpdate(e,p,f),typeof u.UNSAFE_componentWillUpdate=="function"&&u.UNSAFE_componentWillUpdate(e,p,f)),typeof u.componentDidUpdate=="function"&&(t.flags|=4),typeof u.getSnapshotBeforeUpdate=="function"&&(t.flags|=1024)):(typeof u.componentDidUpdate!="function"||i===l.memoizedProps&&v===l.memoizedState||(t.flags|=4),typeof u.getSnapshotBeforeUpdate!="function"||i===l.memoizedProps&&v===l.memoizedState||(t.flags|=1024),t.memoizedProps=e,t.memoizedState=p),u.props=e,u.state=p,u.context=f,e=y):(typeof u.componentDidUpdate!="function"||i===l.memoizedProps&&v===l.memoizedState||(t.flags|=4),typeof u.getSnapshotBeforeUpdate!="function"||i===l.memoizedProps&&v===l.memoizedState||(t.flags|=1024),e=!1)}return u=e,_u(l,t),e=(t.flags&128)!==0,u||e?(u=t.stateNode,a=e&&typeof a.getDerivedStateFromError!="function"?null:u.render(),t.flags|=1,l!==null&&e?(t.child=La(t,l.child,null,n),t.child=La(t,null,a,n)):Tl(l,t,a,n),t.memoizedState=u.state,l=t.child):l=kt(l,t,n),l}function Rr(l,t,a,e){return Ya(),t.flags|=256,Tl(l,t,a,e),t.child}var hc={dehydrated:null,treeContext:null,retryLane:0,hydrationErrors:null};function vc(l){return{baseLanes:l,cachePool:Mm()}}function pc(l,t,a){return l=l!==null?l.childLanes&~a:0,t&&(l|=Jl),l}function v1(l,t,a){var e=t.pendingProps,n=!1,u=(t.flags&128)!==0,i;if((i=u)||(i=l!==null&&l.memoizedState===null?!1:(ml.current&2)!==0),i&&(n=!0,t.flags&=-129),i=(t.flags&32)!==0,t.flags&=-33,l===null){if(Q){if(n?la(t):ta(t),(l=ul)?(l=i0(l,ct),l=l!==null&&l.data!=="&"?l:null,l!==null&&(t.memoizedState={dehydrated:l,treeContext:ya!==null?{id:gt,overflow:bt}:null,retryLane:536870912,hydrationErrors:null},a=bm(l),a.return=t,t.child=a,Cl=t,ul=null)):l=null,l===null)throw ga(t);return Af(l)?t.lanes=32:t.lanes=536870912,null}var c=e.children;return e=e.fallback,n?(ta(t),n=t.mode,c=Ru({mode:"hidden",children:c},n),e=Ua(e,n,a,null),c.return=t,e.return=t,c.sibling=e,t.child=c,e=t.child,e.memoizedState=vc(a),e.childLanes=pc(l,i,a),t.memoizedState=hc,sn(null,e)):(la(t),of(t,c))}var f=l.memoizedState;if(f!==null&&(c=f.dehydrated,c!==null)){if(u)t.flags&256?(la(t),t.flags&=-257,t=yc(l,t,a)):t.memoizedState!==null?(ta(t),t.child=l.child,t.flags|=128,t=null):(ta(t),c=e.fallback,n=t.mode,e=Ru({mode:"visible",children:e.children},n),c=Ua(c,n,a,null),c.flags|=2,e.return=t,c.return=t,e.sibling=c,t.child=e,La(t,l.child,null,a),e=t.child,e.memoizedState=vc(a),e.childLanes=pc(l,i,a),t.memoizedState=hc,t=sn(null,e));else if(la(t),Af(c)){if(i=c.nextSibling&&c.nextSibling.dataset,i)var d=i.dgst;i=d,e=Error(A(419)),e.stack="",e.digest=i,Dn({value:e,source:null,stack:null}),t=yc(l,t,a)}else if(gl||Ze(l,t,a,!1),i=(a&l.childLanes)!==0,gl||i){if(i=ll,i!==null&&(e=wd(i,a),e!==0&&e!==f.retryLane))throw f.retryLane=e,wa(l,e),Zl(i,l,e),co;zf(c)||ei(),t=yc(l,t,a)}else zf(c)?(t.flags|=192,t.child=l.child,t=null):(l=f.treeContext,ul=ot(c.nextSibling),Cl=t,Q=!0,oa=null,ct=!1,l!==null&&zm(t,l),t=of(t,e.children),t.flags|=4096);return t}return n?(ta(t),c=e.fallback,n=t.mode,f=l.child,d=f.sibling,e=Gt(f,{mode:"hidden",children:e.children}),e.subtreeFlags=f.subtreeFlags&65011712,d!==null?c=Gt(d,c):(c=Ua(c,n,a,null),c.flags|=2),c.return=t,e.return=t,e.sibling=c,t.child=e,sn(null,e),e=t.child,c=l.child.memoizedState,c===null?c=vc(a):(n=c.cachePool,n!==null?(f=yl._currentValue,n=n.parent!==f?{parent:f,pool:f}:n):n=Mm(),c={baseLanes:c.baseLanes|a,cachePool:n}),e.memoizedState=c,e.childLanes=pc(l,i,a),t.memoizedState=hc,sn(l.child,e)):(la(t),a=l.child,l=a.sibling,a=Gt(a,{mode:"visible",children:e.children}),a.return=t,a.sibling=null,l!==null&&(i=t.deletions,i===null?(t.deletions=[l],t.flags|=16):i.push(l)),t.child=a,t.memoizedState=null,a)}function of(l,t){return t=Ru({mode:"visible",children:t},l.mode),t.return=l,l.child=t}function Ru(l,t){return l=Kl(22,l,null,t),l.lanes=0,l}function yc(l,t,a){return La(t,l.child,null,a),l=of(t,t.pendingProps.children),l.flags|=2,t.memoizedState=null,l}function ld(l,t,a){l.lanes|=t;var e=l.alternate;e!==null&&(e.lanes|=t),Fc(l.return,t,a)}function gc(l,t,a,e,n,u){var i=l.memoizedState;i===null?l.memoizedState={isBackwards:t,rendering:null,renderingStartTime:0,last:e,tail:a,tailMode:n,treeForkCount:u}:(i.isBackwards=t,i.rendering=null,i.renderingStartTime=0,i.last=e,i.tail=a,i.tailMode=n,i.treeForkCount=u)}function p1(l,t,a){var e=t.pendingProps,n=e.revealOrder,u=e.tail;e=e.children;var i=ml.current,c=(i&2)!==0;if(c?(i=i&1|2,t.flags|=128):i&=1,tl(ml,i),Tl(l,t,e,a),e=Q?xn:0,!c&&l!==null&&(l.flags&128)!==0)l:for(l=t.child;l!==null;){if(l.tag===13)l.memoizedState!==null&&ld(l,a,t);else if(l.tag===19)ld(l,a,t);else if(l.child!==null){l.child.return=l,l=l.child;continue}if(l===t)break l;for(;l.sibling===null;){if(l.return===null||l.return===t)break l;l=l.return}l.sibling.return=l.return,l=l.sibling}switch(n){case"forwards":for(a=t.child,n=null;a!==null;)l=a.alternate,l!==null&&Fu(l)===null&&(n=a),a=a.sibling;a=n,a===null?(n=t.child,t.child=null):(n=a.sibling,a.sibling=null),gc(t,!1,n,a,u,e);break;case"backwards":case"unstable_legacy-backwards":for(a=null,n=t.child,t.child=null;n!==null;){if(l=n.alternate,l!==null&&Fu(l)===null){t.child=n;break}l=n.sibling,n.sibling=a,a=n,n=l}gc(t,!0,a,null,u,e);break;case"together":gc(t,!1,null,null,void 0,e);break;default:t.memoizedState=null}return t.child}function kt(l,t,a){if(l!==null&&(t.dependencies=l.dependencies),Sa|=t.lanes,(a&t.childLanes)===0)if(l!==null){if(Ze(l,t,a,!1),(a&t.childLanes)===0)return null}else return null;if(l!==null&&t.child!==l.child)throw Error(A(153));if(t.child!==null){for(l=t.child,a=Gt(l,l.pendingProps),t.child=a,a.return=t;l.sibling!==null;)l=l.sibling,a=a.sibling=Gt(l,l.pendingProps),a.return=t;a.sibling=null}return t.child}function fo(l,t){return(l.lanes&t)!==0?!0:(l=l.dependencies,!!(l!==null&&Ku(l)))}function wv(l,t,a){switch(t.tag){case 3:Lu(t,t.stateNode.containerInfo),Rt(t,yl,l.memoizedState.cache),Ya();break;case 27:case 5:qc(t);break;case 4:Lu(t,t.stateNode.containerInfo);break;case 10:Rt(t,t.type,t.memoizedProps.value);break;case 31:if(t.memoizedState!==null)return t.flags|=128,tf(t),null;break;case 13:var e=t.memoizedState;if(e!==null)return e.dehydrated!==null?(la(t),t.flags|=128,null):(a&t.child.childLanes)!==0?v1(l,t,a):(la(t),l=kt(l,t,a),l!==null?l.sibling:null);la(t);break;case 19:var n=(l.flags&128)!==0;if(e=(a&t.childLanes)!==0,e||(Ze(l,t,a,!1),e=(a&t.childLanes)!==0),n){if(e)return p1(l,t,a);t.flags|=128}if(n=t.memoizedState,n!==null&&(n.rendering=null,n.tail=null,n.lastEffect=null),tl(ml,ml.current),e)break;return null;case 22:return t.lanes=0,h1(l,t,a,t.pendingProps);case 24:Rt(t,yl,l.memoizedState.cache)}return kt(l,t,a)}function y1(l,t,a){if(l!==null)if(l.memoizedProps!==t.pendingProps)gl=!0;else{if(!fo(l,a)&&(t.flags&128)===0)return gl=!1,wv(l,t,a);gl=(l.flags&131072)!==0}else gl=!1,Q&&(t.flags&1048576)!==0&&Sm(t,xn,t.index);switch(t.lanes=0,t.tag){case 16:l:{var e=t.pendingProps;if(l=Da(t.elementType),t.type=l,typeof l=="function")Zf(l)?(e=Va(l,e),t.tag=1,t=Pr(null,t,l,e,a)):(t.tag=0,t=ff(null,t,l,e,a));else{if(l!=null){var n=l.$$typeof;if(n===Tf){t.tag=11,t=Jr(null,t,l,e,a);break l}else if(n===Of){t.tag=14,t=Wr(null,t,l,e,a);break l}}throw t=Hc(l)||l,Error(A(306,t,""))}}return t;case 0:return ff(l,t,t.type,t.pendingProps,a);case 1:return e=t.type,n=Va(e,t.pendingProps),Pr(l,t,e,n,a);case 3:l:{if(Lu(t,t.stateNode.containerInfo),l===null)throw Error(A(387));e=t.pendingProps;var u=t.memoizedState;n=u.element,Pc(l,t),gn(t,e,null,a);var i=t.memoizedState;if(e=i.cache,Rt(t,yl,e),e!==u.cache&&$c(t,[yl],a,!0),yn(),e=i.element,u.isDehydrated)if(u={element:e,isDehydrated:!1,cache:i.cache},t.updateQueue.baseState=u,t.memoizedState=u,t.flags&256){t=Rr(l,t,e,a);break l}else if(e!==n){n=it(Error(A(424)),t),Dn(n),t=Rr(l,t,e,a);break l}else for(l=t.stateNode.containerInfo,l.nodeType===9?l=l.body:l=l.nodeName==="HTML"?l.ownerDocument.body:l,ul=ot(l.firstChild),Cl=t,Q=!0,oa=null,ct=!0,a=Tm(t,null,e,a),t.child=a;a;)a.flags=a.flags&-3|4096,a=a.sibling;else{if(Ya(),e===n){t=kt(l,t,a);break l}Tl(l,t,e,a)}t=t.child}return t;case 26:return _u(l,t),l===null?(a=Ad(t.type,null,t.pendingProps,null))?t.memoizedState=a:Q||(a=t.type,l=t.pendingProps,e=ci(fa.current).createElement(a),e[Ol]=t,e[Vl]=l,Dl(e,a,l),Ml(e),t.stateNode=e):t.memoizedState=Ad(t.type,l.memoizedProps,t.pendingProps,l.memoizedState),null;case 27:return qc(t),l===null&&Q&&(e=t.stateNode=c0(t.type,t.pendingProps,fa.current),Cl=t,ct=!0,n=ul,Aa(t.type)?(Mf=n,ul=ot(e.firstChild)):ul=n),Tl(l,t,t.pendingProps.children,a),_u(l,t),l===null&&(t.flags|=4194304),t.child;case 5:return l===null&&Q&&((n=e=ul)&&(e=bp(e,t.type,t.pendingProps,ct),e!==null?(t.stateNode=e,Cl=t,ul=ot(e.firstChild),ct=!1,n=!0):n=!1),n||ga(t)),qc(t),n=t.type,u=t.pendingProps,i=l!==null?l.memoizedProps:null,e=u.children,bf(n,u)?e=null:i!==null&&bf(n,i)&&(t.flags|=32),t.memoizedState!==null&&(n=Ff(l,t,qv,null,null,a),qn._currentValue=n),_u(l,t),Tl(l,t,e,a),t.child;case 6:return l===null&&Q&&((l=a=ul)&&(a=Sp(a,t.pendingProps,ct),a!==null?(t.stateNode=a,Cl=t,ul=null,l=!0):l=!1),l||ga(t)),null;case 13:return v1(l,t,a);case 4:return Lu(t,t.stateNode.containerInfo),e=t.pendingProps,l===null?t.child=La(t,null,e,a):Tl(l,t,e,a),t.child;case 11:return Jr(l,t,t.type,t.pendingProps,a);case 7:return Tl(l,t,t.pendingProps,a),t.child;case 8:return Tl(l,t,t.pendingProps.children,a),t.child;case 12:return Tl(l,t,t.pendingProps.children,a),t.child;case 10:return e=t.pendingProps,Rt(t,t.type,e.value),Tl(l,t,e.children,a),t.child;case 9:return n=t.type._context,e=t.pendingProps.children,Ga(t),n=xl(n),e=e(n),t.flags|=1,Tl(l,t,e,a),t.child;case 14:return Wr(l,t,t.type,t.pendingProps,a);case 15:return m1(l,t,t.type,t.pendingProps,a);case 19:return p1(l,t,a);case 31:return kv(l,t,a);case 22:return h1(l,t,a,t.pendingProps);case 24:return Ga(t),e=xl(yl),l===null?(n=kf(),n===null&&(n=ll,u=Xf(),n.pooledCache=u,u.refCount++,u!==null&&(n.pooledCacheLanes|=a),n=u),t.memoizedState={parent:e,cache:n},Kf(t),Rt(t,yl,n)):((l.lanes&a)!==0&&(Pc(l,t),gn(t,null,null,a),yn()),n=l.memoizedState,u=t.memoizedState,n.parent!==e?(n={parent:e,cache:e},t.memoizedState=n,t.lanes===0&&(t.memoizedState=t.updateQueue.baseState=n),Rt(t,yl,e)):(e=u.cache,Rt(t,yl,e),e!==n.cache&&$c(t,[yl],a,!0))),Tl(l,t,t.pendingProps.children,a),t.child;case 29:throw t.pendingProps}throw Error(A(156,t.tag))}function xt(l){l.flags|=4}function bc(l,t,a,e,n){if((t=(l.mode&32)!==0)&&(t=!1),t){if(l.flags|=16777216,(n&335544128)===n)if(l.stateNode.complete)l.flags|=8192;else if(V1())l.flags|=8192;else throw ja=Ju,wf}else l.flags&=-16777217}function td(l,t){if(t.type!=="stylesheet"||(t.state.loading&4)!==0)l.flags&=-16777217;else if(l.flags|=16777216,!s0(t))if(V1())l.flags|=8192;else throw ja=Ju,wf}function pu(l,t){t!==null&&(l.flags|=4),l.flags&16384&&(t=l.tag!==22?Qd():536870912,l.lanes|=t,Ue|=t)}function an(l,t){if(!Q)switch(l.tailMode){case"hidden":t=l.tail;for(var a=null;t!==null;)t.alternate!==null&&(a=t),t=t.sibling;a===null?l.tail=null:a.sibling=null;break;case"collapsed":a=l.tail;for(var e=null;a!==null;)a.alternate!==null&&(e=a),a=a.sibling;e===null?t||l.tail===null?l.tail=null:l.tail.sibling=null:e.sibling=null}}function nl(l){var t=l.alternate!==null&&l.alternate.child===l.child,a=0,e=0;if(t)for(var n=l.child;n!==null;)a|=n.lanes|n.childLanes,e|=n.subtreeFlags&65011712,e|=n.flags&65011712,n.return=l,n=n.sibling;else for(n=l.child;n!==null;)a|=n.lanes|n.childLanes,e|=n.subtreeFlags,e|=n.flags,n.return=l,n=n.sibling;return l.subtreeFlags|=e,l.childLanes=a,t}function Kv(l,t,a){var e=t.pendingProps;switch(Qf(t),t.tag){case 16:case 15:case 0:case 11:case 7:case 8:case 12:case 9:case 14:return nl(t),null;case 1:return nl(t),null;case 3:return a=t.stateNode,e=null,l!==null&&(e=l.memoizedState.cache),t.memoizedState.cache!==e&&(t.flags|=2048),Lt(yl),Oe(),a.pendingContext&&(a.context=a.pendingContext,a.pendingContext=null),(l===null||l.child===null)&&(ne(t)?xt(t):l===null||l.memoizedState.isDehydrated&&(t.flags&256)===0||(t.flags|=1024,sc())),nl(t),null;case 26:var n=t.type,u=t.memoizedState;return l===null?(xt(t),u!==null?(nl(t),td(t,u)):(nl(t),bc(t,n,null,e,a))):u?u!==l.memoizedState?(xt(t),nl(t),td(t,u)):(nl(t),t.flags&=-16777217):(l=l.memoizedProps,l!==e&&xt(t),nl(t),bc(t,n,l,e,a)),null;case 27:if(Zu(t),a=fa.current,n=t.type,l!==null&&t.stateNode!=null)l.memoizedProps!==e&&xt(t);else{if(!e){if(t.stateNode===null)throw Error(A(166));return nl(t),null}l=zt.current,ne(t)?Dr(t,l):(l=c0(n,e,a),t.stateNode=l,xt(t))}return nl(t),null;case 5:if(Zu(t),n=t.type,l!==null&&t.stateNode!=null)l.memoizedProps!==e&&xt(t);else{if(!e){if(t.stateNode===null)throw Error(A(166));return nl(t),null}if(u=zt.current,ne(t))Dr(t,u);else{var i=ci(fa.current);switch(u){case 1:u=i.createElementNS("http://www.w3.org/2000/svg",n);break;case 2:u=i.createElementNS("http://www.w3.org/1998/Math/MathML",n);break;default:switch(n){case"svg":u=i.createElementNS("http://www.w3.org/2000/svg",n);break;case"math":u=i.createElementNS("http://www.w3.org/1998/Math/MathML",n);break;case"script":u=i.createElement("div"),u.innerHTML="<script><\/script>",u=u.removeChild(u.firstChild);break;case"select":u=typeof e.is=="string"?i.createElement("select",{is:e.is}):i.createElement("select"),e.multiple?u.multiple=!0:e.size&&(u.size=e.size);break;default:u=typeof e.is=="string"?i.createElement(n,{is:e.is}):i.createElement(n)}}u[Ol]=t,u[Vl]=e;l:for(i=t.child;i!==null;){if(i.tag===5||i.tag===6)u.appendChild(i.stateNode);else if(i.tag!==4&&i.tag!==27&&i.child!==null){i.child.return=i,i=i.child;continue}if(i===t)break l;for(;i.sibling===null;){if(i.return===null||i.return===t)break l;i=i.return}i.sibling.return=i.return,i=i.sibling}t.stateNode=u;l:switch(Dl(u,n,e),n){case"button":case"input":case"select":case"textarea":e=!!e.autoFocus;break l;case"img":e=!0;break l;default:e=!1}e&&xt(t)}}return nl(t),bc(t,t.type,l===null?null:l.memoizedProps,t.pendingProps,a),null;case 6:if(l&&t.stateNode!=null)l.memoizedProps!==e&&xt(t);else{if(typeof e!="string"&&t.stateNode===null)throw Error(A(166));if(l=fa.current,ne(t)){if(l=t.stateNode,a=t.memoizedProps,e=null,n=Cl,n!==null)switch(n.tag){case 27:case 5:e=n.memoizedProps}l[Ol]=t,l=!!(l.nodeValue===a||e!==null&&e.suppressHydrationWarning===!0||e0(l.nodeValue,a)),l||ga(t,!0)}else l=ci(l).createTextNode(e),l[Ol]=t,t.stateNode=l}return nl(t),null;case 31:if(a=t.memoizedState,l===null||l.memoizedState!==null){if(e=ne(t),a!==null){if(l===null){if(!e)throw Error(A(318));if(l=t.memoizedState,l=l!==null?l.dehydrated:null,!l)throw Error(A(557));l[Ol]=t}else Ya(),(t.flags&128)===0&&(t.memoizedState=null),t.flags|=4;nl(t),l=!1}else a=sc(),l!==null&&l.memoizedState!==null&&(l.memoizedState.hydrationErrors=a),l=!0;if(!l)return t.flags&256?(wl(t),t):(wl(t),null);if((t.flags&128)!==0)throw Error(A(558))}return nl(t),null;case 13:if(e=t.memoizedState,l===null||l.memoizedState!==null&&l.memoizedState.dehydrated!==null){if(n=ne(t),e!==null&&e.dehydrated!==null){if(l===null){if(!n)throw Error(A(318));if(n=t.memoizedState,n=n!==null?n.dehydrated:null,!n)throw Error(A(317));n[Ol]=t}else Ya(),(t.flags&128)===0&&(t.memoizedState=null),t.flags|=4;nl(t),n=!1}else n=sc(),l!==null&&l.memoizedState!==null&&(l.memoizedState.hydrationErrors=n),n=!0;if(!n)return t.flags&256?(wl(t),t):(wl(t),null)}return wl(t),(t.flags&128)!==0?(t.lanes=a,t):(a=e!==null,l=l!==null&&l.memoizedState!==null,a&&(e=t.child,n=null,e.alternate!==null&&e.alternate.memoizedState!==null&&e.alternate.memoizedState.cachePool!==null&&(n=e.alternate.memoizedState.cachePool.pool),u=null,e.memoizedState!==null&&e.memoizedState.cachePool!==null&&(u=e.memoizedState.cachePool.pool),u!==n&&(e.flags|=2048)),a!==l&&a&&(t.child.flags|=8192),pu(t,t.updateQueue),nl(t),null);case 4:return Oe(),l===null&&po(t.stateNode.containerInfo),nl(t),null;case 10:return Lt(t.type),nl(t),null;case 19:if(Nl(ml),e=t.memoizedState,e===null)return nl(t),null;if(n=(t.flags&128)!==0,u=e.rendering,u===null)if(n)an(e,!1);else{if(dl!==0||l!==null&&(l.flags&128)!==0)for(l=t.child;l!==null;){if(u=Fu(l),u!==null){for(t.flags|=128,an(e,!1),l=u.updateQueue,t.updateQueue=l,pu(t,l),t.subtreeFlags=0,l=a,a=t.child;a!==null;)gm(a,l),a=a.sibling;return tl(ml,ml.current&1|2),Q&&Ut(t,e.treeForkCount),t.child}l=l.sibling}e.tail!==null&&Wl()>ti&&(t.flags|=128,n=!0,an(e,!1),t.lanes=4194304)}else{if(!n)if(l=Fu(u),l!==null){if(t.flags|=128,n=!0,l=l.updateQueue,t.updateQueue=l,pu(t,l),an(e,!0),e.tail===null&&e.tailMode==="hidden"&&!u.alternate&&!Q)return nl(t),null}else 2*Wl()-e.renderingStartTime>ti&&a!==536870912&&(t.flags|=128,n=!0,an(e,!1),t.lanes=4194304);e.isBackwards?(u.sibling=t.child,t.child=u):(l=e.last,l!==null?l.sibling=u:t.child=u,e.last=u)}return e.tail!==null?(l=e.tail,e.rendering=l,e.tail=l.sibling,e.renderingStartTime=Wl(),l.sibling=null,a=ml.current,tl(ml,n?a&1|2:a&1),Q&&Ut(t,e.treeForkCount),l):(nl(t),null);case 22:case 23:return wl(t),Jf(),e=t.memoizedState!==null,l!==null?l.memoizedState!==null!==e&&(t.flags|=8192):e&&(t.flags|=8192),e?(a&536870912)!==0&&(t.flags&128)===0&&(nl(t),t.subtreeFlags&6&&(t.flags|=8192)):nl(t),a=t.updateQueue,a!==null&&pu(t,a.retryQueue),a=null,l!==null&&l.memoizedState!==null&&l.memoizedState.cachePool!==null&&(a=l.memoizedState.cachePool.pool),e=null,t.memoizedState!==null&&t.memoizedState.cachePool!==null&&(e=t.memoizedState.cachePool.pool),e!==a&&(t.flags|=2048),l!==null&&Nl(Ha),null;case 24:return a=null,l!==null&&(a=l.memoizedState.cache),t.memoizedState.cache!==a&&(t.flags|=2048),Lt(yl),nl(t),null;case 25:return null;case 30:return null}throw Error(A(156,t.tag))}function Jv(l,t){switch(Qf(t),t.tag){case 1:return l=t.flags,l&65536?(t.flags=l&-65537|128,t):null;case 3:return Lt(yl),Oe(),l=t.flags,(l&65536)!==0&&(l&128)===0?(t.flags=l&-65537|128,t):null;case 26:case 27:case 5:return Zu(t),null;case 31:if(t.memoizedState!==null){if(wl(t),t.alternate===null)throw Error(A(340));Ya()}return l=t.flags,l&65536?(t.flags=l&-65537|128,t):null;case 13:if(wl(t),l=t.memoizedState,l!==null&&l.dehydrated!==null){if(t.alternate===null)throw Error(A(340));Ya()}return l=t.flags,l&65536?(t.flags=l&-65537|128,t):null;case 19:return Nl(ml),null;case 4:return Oe(),null;case 10:return Lt(t.type),null;case 22:case 23:return wl(t),Jf(),l!==null&&Nl(Ha),l=t.flags,l&65536?(t.flags=l&-65537|128,t):null;case 24:return Lt(yl),null;case 25:return null;default:return null}}function g1(l,t){switch(Qf(t),t.tag){case 3:Lt(yl),Oe();break;case 26:case 27:case 5:Zu(t);break;case 4:Oe();break;case 31:t.memoizedState!==null&&wl(t);break;case 13:wl(t);break;case 19:Nl(ml);break;case 10:Lt(t.type);break;case 22:case 23:wl(t),Jf(),l!==null&&Nl(Ha);break;case 24:Lt(yl)}}function Jn(l,t){try{var a=t.updateQueue,e=a!==null?a.lastEffect:null;if(e!==null){var n=e.next;a=n;do{if((a.tag&l)===l){e=void 0;var u=a.create,i=a.inst;e=u(),i.destroy=e}a=a.next}while(a!==n)}}catch(c){F(t,t.return,c)}}function ba(l,t,a){try{var e=t.updateQueue,n=e!==null?e.lastEffect:null;if(n!==null){var u=n.next;e=u;do{if((e.tag&l)===l){var i=e.inst,c=i.destroy;if(c!==void 0){i.destroy=void 0,n=t;var f=a,d=c;try{d()}catch(y){F(n,f,y)}}}e=e.next}while(e!==u)}}catch(y){F(t,t.return,y)}}function b1(l){var t=l.updateQueue;if(t!==null){var a=l.stateNode;try{Cm(t,a)}catch(e){F(l,l.return,e)}}}function S1(l,t,a){a.props=Va(l.type,l.memoizedProps),a.state=l.memoizedState;try{a.componentWillUnmount()}catch(e){F(l,t,e)}}function Sn(l,t){try{var a=l.ref;if(a!==null){switch(l.tag){case 26:case 27:case 5:var e=l.stateNode;break;case 30:e=l.stateNode;break;default:e=l.stateNode}typeof a=="function"?l.refCleanup=a(e):a.current=e}}catch(n){F(l,t,n)}}function St(l,t){var a=l.ref,e=l.refCleanup;if(a!==null)if(typeof e=="function")try{e()}catch(n){F(l,t,n)}finally{l.refCleanup=null,l=l.alternate,l!=null&&(l.refCleanup=null)}else if(typeof a=="function")try{a(null)}catch(n){F(l,t,n)}else a.current=null}function z1(l){var t=l.type,a=l.memoizedProps,e=l.stateNode;try{l:switch(t){case"button":case"input":case"select":case"textarea":a.autoFocus&&e.focus();break l;case"img":a.src?e.src=a.src:a.srcSet&&(e.srcset=a.srcSet)}}catch(n){F(l,l.return,n)}}function Sc(l,t,a){try{var e=l.stateNode;mp(e,l.type,a,t),e[Vl]=t}catch(n){F(l,l.return,n)}}function A1(l){return l.tag===5||l.tag===3||l.tag===26||l.tag===27&&Aa(l.type)||l.tag===4}function zc(l){l:for(;;){for(;l.sibling===null;){if(l.return===null||A1(l.return))return null;l=l.return}for(l.sibling.return=l.return,l=l.sibling;l.tag!==5&&l.tag!==6&&l.tag!==18;){if(l.tag===27&&Aa(l.type)||l.flags&2||l.child===null||l.tag===4)continue l;l.child.return=l,l=l.child}if(!(l.flags&2))return l.stateNode}}function sf(l,t,a){var e=l.tag;if(e===5||e===6)l=l.stateNode,t?(a.nodeType===9?a.body:a.nodeName==="HTML"?a.ownerDocument.body:a).insertBefore(l,t):(t=a.nodeType===9?a.body:a.nodeName==="HTML"?a.ownerDocument.body:a,t.appendChild(l),a=a._reactRootContainer,a!=null||t.onclick!==null||(t.onclick=qt));else if(e!==4&&(e===27&&Aa(l.type)&&(a=l.stateNode,t=null),l=l.child,l!==null))for(sf(l,t,a),l=l.sibling;l!==null;)sf(l,t,a),l=l.sibling}function li(l,t,a){var e=l.tag;if(e===5||e===6)l=l.stateNode,t?a.insertBefore(l,t):a.appendChild(l);else if(e!==4&&(e===27&&Aa(l.type)&&(a=l.stateNode),l=l.child,l!==null))for(li(l,t,a),l=l.sibling;l!==null;)li(l,t,a),l=l.sibling}function M1(l){var t=l.stateNode,a=l.memoizedProps;try{for(var e=l.type,n=t.attributes;n.length;)t.removeAttributeNode(n[0]);Dl(t,e,a),t[Ol]=l,t[Vl]=a}catch(u){F(l,l.return,u)}}var Ht=!1,pl=!1,Ac=!1,ad=typeof WeakSet=="function"?WeakSet:Set,Al=null;function Wv(l,t){if(l=l.containerInfo,yf=ri,l=sm(l),Yf(l)){if("selectionStart"in l)var a={start:l.selectionStart,end:l.selectionEnd};else l:{a=(a=l.ownerDocument)&&a.defaultView||window;var e=a.getSelection&&a.getSelection();if(e&&e.rangeCount!==0){a=e.anchorNode;var n=e.anchorOffset,u=e.focusNode;e=e.focusOffset;try{a.nodeType,u.nodeType}catch{a=null;break l}var i=0,c=-1,f=-1,d=0,y=0,S=l,v=null;t:for(;;){for(var p;S!==a||n!==0&&S.nodeType!==3||(c=i+n),S!==u||e!==0&&S.nodeType!==3||(f=i+e),S.nodeType===3&&(i+=S.nodeValue.length),(p=S.firstChild)!==null;)v=S,S=p;for(;;){if(S===l)break t;if(v===a&&++d===n&&(c=i),v===u&&++y===e&&(f=i),(p=S.nextSibling)!==null)break;S=v,v=S.parentNode}S=p}a=c===-1||f===-1?null:{start:c,end:f}}else a=null}a=a||{start:0,end:0}}else a=null;for(gf={focusedElem:l,selectionRange:a},ri=!1,Al=t;Al!==null;)if(t=Al,l=t.child,(t.subtreeFlags&1028)!==0&&l!==null)l.return=t,Al=l;else for(;Al!==null;){switch(t=Al,u=t.alternate,l=t.flags,t.tag){case 0:if((l&4)!==0&&(l=t.updateQueue,l=l!==null?l.events:null,l!==null))for(a=0;a<l.length;a++)n=l[a],n.ref.impl=n.nextImpl;break;case 11:case 15:break;case 1:if((l&1024)!==0&&u!==null){l=void 0,a=t,n=u.memoizedProps,u=u.memoizedState,e=a.stateNode;try{var M=Va(a.type,n);l=e.getSnapshotBeforeUpdate(M,u),e.__reactInternalSnapshotBeforeUpdate=l}catch(T){F(a,a.return,T)}}break;case 3:if((l&1024)!==0){if(l=t.stateNode.containerInfo,a=l.nodeType,a===9)Sf(l);else if(a===1)switch(l.nodeName){case"HEAD":case"HTML":case"BODY":Sf(l);break;default:l.textContent=""}}break;case 5:case 26:case 27:case 6:case 4:case 17:break;default:if((l&1024)!==0)throw Error(A(163))}if(l=t.sibling,l!==null){l.return=t.return,Al=l;break}Al=t.return}}function N1(l,t,a){var e=a.flags;switch(a.tag){case 0:case 11:case 15:Bt(l,a),e&4&&Jn(5,a);break;case 1:if(Bt(l,a),e&4)if(l=a.stateNode,t===null)try{l.componentDidMount()}catch(i){F(a,a.return,i)}else{var n=Va(a.type,t.memoizedProps);t=t.memoizedState;try{l.componentDidUpdate(n,t,l.__reactInternalSnapshotBeforeUpdate)}catch(i){F(a,a.return,i)}}e&64&&b1(a),e&512&&Sn(a,a.return);break;case 3:if(Bt(l,a),e&64&&(l=a.updateQueue,l!==null)){if(t=null,a.child!==null)switch(a.child.tag){case 27:case 5:t=a.child.stateNode;break;case 1:t=a.child.stateNode}try{Cm(l,t)}catch(i){F(a,a.return,i)}}break;case 27:t===null&&e&4&&M1(a);case 26:case 5:Bt(l,a),t===null&&e&4&&z1(a),e&512&&Sn(a,a.return);break;case 12:Bt(l,a);break;case 31:Bt(l,a),e&4&&O1(l,a);break;case 13:Bt(l,a),e&4&&C1(l,a),e&64&&(l=a.memoizedState,l!==null&&(l=l.dehydrated,l!==null&&(a=ep.bind(null,a),zp(l,a))));break;case 22:if(e=a.memoizedState!==null||Ht,!e){t=t!==null&&t.memoizedState!==null||pl,n=Ht;var u=pl;Ht=e,(pl=t)&&!u?_t(l,a,(a.subtreeFlags&8772)!==0):Bt(l,a),Ht=n,pl=u}break;case 30:break;default:Bt(l,a)}}function E1(l){var t=l.alternate;t!==null&&(l.alternate=null,E1(t)),l.child=null,l.deletions=null,l.sibling=null,l.tag===5&&(t=l.stateNode,t!==null&&Bf(t)),l.stateNode=null,l.return=null,l.dependencies=null,l.memoizedProps=null,l.memoizedState=null,l.pendingProps=null,l.stateNode=null,l.updateQueue=null}var ol=null,Gl=!1;function Dt(l,t,a){for(a=a.child;a!==null;)T1(l,t,a),a=a.sibling}function T1(l,t,a){if(Fl&&typeof Fl.onCommitFiberUnmount=="function")try{Fl.onCommitFiberUnmount(Zn,a)}catch{}switch(a.tag){case 26:pl||St(a,t),Dt(l,t,a),a.memoizedState?a.memoizedState.count--:a.stateNode&&(a=a.stateNode,a.parentNode.removeChild(a));break;case 27:pl||St(a,t);var e=ol,n=Gl;Aa(a.type)&&(ol=a.stateNode,Gl=!1),Dt(l,t,a),Nn(a.stateNode),ol=e,Gl=n;break;case 5:pl||St(a,t);case 6:if(e=ol,n=Gl,ol=null,Dt(l,t,a),ol=e,Gl=n,ol!==null)if(Gl)try{(ol.nodeType===9?ol.body:ol.nodeName==="HTML"?ol.ownerDocument.body:ol).removeChild(a.stateNode)}catch(u){F(a,t,u)}else try{ol.removeChild(a.stateNode)}catch(u){F(a,t,u)}break;case 18:ol!==null&&(Gl?(l=ol,yd(l.nodeType===9?l.body:l.nodeName==="HTML"?l.ownerDocument.body:l,a.stateNode),Ye(l)):yd(ol,a.stateNode));break;case 4:e=ol,n=Gl,ol=a.stateNode.containerInfo,Gl=!0,Dt(l,t,a),ol=e,Gl=n;break;case 0:case 11:case 14:case 15:ba(2,a,t),pl||ba(4,a,t),Dt(l,t,a);break;case 1:pl||(St(a,t),e=a.stateNode,typeof e.componentWillUnmount=="function"&&S1(a,t,e)),Dt(l,t,a);break;case 21:Dt(l,t,a);break;case 22:pl=(e=pl)||a.memoizedState!==null,Dt(l,t,a),pl=e;break;default:Dt(l,t,a)}}function O1(l,t){if(t.memoizedState===null&&(l=t.alternate,l!==null&&(l=l.memoizedState,l!==null))){l=l.dehydrated;try{Ye(l)}catch(a){F(t,t.return,a)}}}function C1(l,t){if(t.memoizedState===null&&(l=t.alternate,l!==null&&(l=l.memoizedState,l!==null&&(l=l.dehydrated,l!==null))))try{Ye(l)}catch(a){F(t,t.return,a)}}function Fv(l){switch(l.tag){case 31:case 13:case 19:var t=l.stateNode;return t===null&&(t=l.stateNode=new ad),t;case 22:return l=l.stateNode,t=l._retryCache,t===null&&(t=l._retryCache=new ad),t;default:throw Error(A(435,l.tag))}}function yu(l,t){var a=Fv(l);t.forEach(function(e){if(!a.has(e)){a.add(e);var n=np.bind(null,l,e);e.then(n,n)}})}function ql(l,t){var a=t.deletions;if(a!==null)for(var e=0;e<a.length;e++){var n=a[e],u=l,i=t,c=i;l:for(;c!==null;){switch(c.tag){case 27:if(Aa(c.type)){ol=c.stateNode,Gl=!1;break l}break;case 5:ol=c.stateNode,Gl=!1;break l;case 3:case 4:ol=c.stateNode.containerInfo,Gl=!0;break l}c=c.return}if(ol===null)throw Error(A(160));T1(u,i,n),ol=null,Gl=!1,u=n.alternate,u!==null&&(u.return=null),n.return=null}if(t.subtreeFlags&13886)for(t=t.child;t!==null;)x1(t,l),t=t.sibling}var dt=null;function x1(l,t){var a=l.alternate,e=l.flags;switch(l.tag){case 0:case 11:case 14:case 15:ql(t,l),Yl(l),e&4&&(ba(3,l,l.return),Jn(3,l),ba(5,l,l.return));break;case 1:ql(t,l),Yl(l),e&512&&(pl||a===null||St(a,a.return)),e&64&&Ht&&(l=l.updateQueue,l!==null&&(e=l.callbacks,e!==null&&(a=l.shared.hiddenCallbacks,l.shared.hiddenCallbacks=a===null?e:a.concat(e))));break;case 26:var n=dt;if(ql(t,l),Yl(l),e&512&&(pl||a===null||St(a,a.return)),e&4){var u=a!==null?a.memoizedState:null;if(e=l.memoizedState,a===null)if(e===null)if(l.stateNode===null){l:{e=l.type,a=l.memoizedProps,n=n.ownerDocument||n;t:switch(e){case"title":u=n.getElementsByTagName("title")[0],(!u||u[Xn]||u[Ol]||u.namespaceURI==="http://www.w3.org/2000/svg"||u.hasAttribute("itemprop"))&&(u=n.createElement(e),n.head.insertBefore(u,n.querySelector("head > title"))),Dl(u,e,a),u[Ol]=l,Ml(u),e=u;break l;case"link":var i=Nd("link","href",n).get(e+(a.href||""));if(i){for(var c=0;c<i.length;c++)if(u=i[c],u.getAttribute("href")===(a.href==null||a.href===""?null:a.href)&&u.getAttribute("rel")===(a.rel==null?null:a.rel)&&u.getAttribute("title")===(a.title==null?null:a.title)&&u.getAttribute("crossorigin")===(a.crossOrigin==null?null:a.crossOrigin)){i.splice(c,1);break t}}u=n.createElement(e),Dl(u,e,a),n.head.appendChild(u);break;case"meta":if(i=Nd("meta","content",n).get(e+(a.content||""))){for(c=0;c<i.length;c++)if(u=i[c],u.getAttribute("content")===(a.content==null?null:""+a.content)&&u.getAttribute("name")===(a.name==null?null:a.name)&&u.getAttribute("property")===(a.property==null?null:a.property)&&u.getAttribute("http-equiv")===(a.httpEquiv==null?null:a.httpEquiv)&&u.getAttribute("charset")===(a.charSet==null?null:a.charSet)){i.splice(c,1);break t}}u=n.createElement(e),Dl(u,e,a),n.head.appendChild(u);break;default:throw Error(A(468,e))}u[Ol]=l,Ml(u),e=u}l.stateNode=e}else Ed(n,l.type,l.stateNode);else l.stateNode=Md(n,e,l.memoizedProps);else u!==e?(u===null?a.stateNode!==null&&(a=a.stateNode,a.parentNode.removeChild(a)):u.count--,e===null?Ed(n,l.type,l.stateNode):Md(n,e,l.memoizedProps)):e===null&&l.stateNode!==null&&Sc(l,l.memoizedProps,a.memoizedProps)}break;case 27:ql(t,l),Yl(l),e&512&&(pl||a===null||St(a,a.return)),a!==null&&e&4&&Sc(l,l.memoizedProps,a.memoizedProps);break;case 5:if(ql(t,l),Yl(l),e&512&&(pl||a===null||St(a,a.return)),l.flags&32){n=l.stateNode;try{xe(n,"")}catch(M){F(l,l.return,M)}}e&4&&l.stateNode!=null&&(n=l.memoizedProps,Sc(l,n,a!==null?a.memoizedProps:n)),e&1024&&(Ac=!0);break;case 6:if(ql(t,l),Yl(l),e&4){if(l.stateNode===null)throw Error(A(162));e=l.memoizedProps,a=l.stateNode;try{a.nodeValue=e}catch(M){F(l,l.return,M)}}break;case 3:if(ju=null,n=dt,dt=fi(t.containerInfo),ql(t,l),dt=n,Yl(l),e&4&&a!==null&&a.memoizedState.isDehydrated)try{Ye(t.containerInfo)}catch(M){F(l,l.return,M)}Ac&&(Ac=!1,D1(l));break;case 4:e=dt,dt=fi(l.stateNode.containerInfo),ql(t,l),Yl(l),dt=e;break;case 12:ql(t,l),Yl(l);break;case 31:ql(t,l),Yl(l),e&4&&(e=l.updateQueue,e!==null&&(l.updateQueue=null,yu(l,e)));break;case 13:ql(t,l),Yl(l),l.child.flags&8192&&l.memoizedState!==null!=(a!==null&&a.memoizedState!==null)&&(Ni=Wl()),e&4&&(e=l.updateQueue,e!==null&&(l.updateQueue=null,yu(l,e)));break;case 22:n=l.memoizedState!==null;var f=a!==null&&a.memoizedState!==null,d=Ht,y=pl;if(Ht=d||n,pl=y||f,ql(t,l),pl=y,Ht=d,Yl(l),e&8192)l:for(t=l.stateNode,t._visibility=n?t._visibility&-2:t._visibility|1,n&&(a===null||f||Ht||pl||Ba(l)),a=null,t=l;;){if(t.tag===5||t.tag===26){if(a===null){f=a=t;try{if(u=f.stateNode,n)i=u.style,typeof i.setProperty=="function"?i.setProperty("display","none","important"):i.display="none";else{c=f.stateNode;var S=f.memoizedProps.style,v=S!=null&&S.hasOwnProperty("display")?S.display:null;c.style.display=v==null||typeof v=="boolean"?"":(""+v).trim()}}catch(M){F(f,f.return,M)}}}else if(t.tag===6){if(a===null){f=t;try{f.stateNode.nodeValue=n?"":f.memoizedProps}catch(M){F(f,f.return,M)}}}else if(t.tag===18){if(a===null){f=t;try{var p=f.stateNode;n?gd(p,!0):gd(f.stateNode,!1)}catch(M){F(f,f.return,M)}}}else if((t.tag!==22&&t.tag!==23||t.memoizedState===null||t===l)&&t.child!==null){t.child.return=t,t=t.child;continue}if(t===l)break l;for(;t.sibling===null;){if(t.return===null||t.return===l)break l;a===t&&(a=null),t=t.return}a===t&&(a=null),t.sibling.return=t.return,t=t.sibling}e&4&&(e=l.updateQueue,e!==null&&(a=e.retryQueue,a!==null&&(e.retryQueue=null,yu(l,a))));break;case 19:ql(t,l),Yl(l),e&4&&(e=l.updateQueue,e!==null&&(l.updateQueue=null,yu(l,e)));break;case 30:break;case 21:break;default:ql(t,l),Yl(l)}}function Yl(l){var t=l.flags;if(t&2){try{for(var a,e=l.return;e!==null;){if(A1(e)){a=e;break}e=e.return}if(a==null)throw Error(A(160));switch(a.tag){case 27:var n=a.stateNode,u=zc(l);li(l,u,n);break;case 5:var i=a.stateNode;a.flags&32&&(xe(i,""),a.flags&=-33);var c=zc(l);li(l,c,i);break;case 3:case 4:var f=a.stateNode.containerInfo,d=zc(l);sf(l,d,f);break;default:throw Error(A(161))}}catch(y){F(l,l.return,y)}l.flags&=-3}t&4096&&(l.flags&=-4097)}function D1(l){if(l.subtreeFlags&1024)for(l=l.child;l!==null;){var t=l;D1(t),t.tag===5&&t.flags&1024&&t.stateNode.reset(),l=l.sibling}}function Bt(l,t){if(t.subtreeFlags&8772)for(t=t.child;t!==null;)N1(l,t.alternate,t),t=t.sibling}function Ba(l){for(l=l.child;l!==null;){var t=l;switch(t.tag){case 0:case 11:case 14:case 15:ba(4,t,t.return),Ba(t);break;case 1:St(t,t.return);var a=t.stateNode;typeof a.componentWillUnmount=="function"&&S1(t,t.return,a),Ba(t);break;case 27:Nn(t.stateNode);case 26:case 5:St(t,t.return),Ba(t);break;case 22:t.memoizedState===null&&Ba(t);break;case 30:Ba(t);break;default:Ba(t)}l=l.sibling}}function _t(l,t,a){for(a=a&&(t.subtreeFlags&8772)!==0,t=t.child;t!==null;){var e=t.alternate,n=l,u=t,i=u.flags;switch(u.tag){case 0:case 11:case 15:_t(n,u,a),Jn(4,u);break;case 1:if(_t(n,u,a),e=u,n=e.stateNode,typeof n.componentDidMount=="function")try{n.componentDidMount()}catch(d){F(e,e.return,d)}if(e=u,n=e.updateQueue,n!==null){var c=e.stateNode;try{var f=n.shared.hiddenCallbacks;if(f!==null)for(n.shared.hiddenCallbacks=null,n=0;n<f.length;n++)Om(f[n],c)}catch(d){F(e,e.return,d)}}a&&i&64&&b1(u),Sn(u,u.return);break;case 27:M1(u);case 26:case 5:_t(n,u,a),a&&e===null&&i&4&&z1(u),Sn(u,u.return);break;case 12:_t(n,u,a);break;case 31:_t(n,u,a),a&&i&4&&O1(n,u);break;case 13:_t(n,u,a),a&&i&4&&C1(n,u);break;case 22:u.memoizedState===null&&_t(n,u,a),Sn(u,u.return);break;case 30:break;default:_t(n,u,a)}t=t.sibling}}function oo(l,t){var a=null;l!==null&&l.memoizedState!==null&&l.memoizedState.cachePool!==null&&(a=l.memoizedState.cachePool.pool),l=null,t.memoizedState!==null&&t.memoizedState.cachePool!==null&&(l=t.memoizedState.cachePool.pool),l!==a&&(l!=null&&l.refCount++,a!=null&&wn(a))}function so(l,t){l=null,t.alternate!==null&&(l=t.alternate.memoizedState.cache),t=t.memoizedState.cache,t!==l&&(t.refCount++,l!=null&&wn(l))}function rt(l,t,a,e){if(t.subtreeFlags&10256)for(t=t.child;t!==null;)B1(l,t,a,e),t=t.sibling}function B1(l,t,a,e){var n=t.flags;switch(t.tag){case 0:case 11:case 15:rt(l,t,a,e),n&2048&&Jn(9,t);break;case 1:rt(l,t,a,e);break;case 3:rt(l,t,a,e),n&2048&&(l=null,t.alternate!==null&&(l=t.alternate.memoizedState.cache),t=t.memoizedState.cache,t!==l&&(t.refCount++,l!=null&&wn(l)));break;case 12:if(n&2048){rt(l,t,a,e),l=t.stateNode;try{var u=t.memoizedProps,i=u.id,c=u.onPostCommit;typeof c=="function"&&c(i,t.alternate===null?"mount":"update",l.passiveEffectDuration,-0)}catch(f){F(t,t.return,f)}}else rt(l,t,a,e);break;case 31:rt(l,t,a,e);break;case 13:rt(l,t,a,e);break;case 23:break;case 22:u=t.stateNode,i=t.alternate,t.memoizedState!==null?u._visibility&2?rt(l,t,a,e):zn(l,t):u._visibility&2?rt(l,t,a,e):(u._visibility|=2,ie(l,t,a,e,(t.subtreeFlags&10256)!==0||!1)),n&2048&&oo(i,t);break;case 24:rt(l,t,a,e),n&2048&&so(t.alternate,t);break;default:rt(l,t,a,e)}}function ie(l,t,a,e,n){for(n=n&&((t.subtreeFlags&10256)!==0||!1),t=t.child;t!==null;){var u=l,i=t,c=a,f=e,d=i.flags;switch(i.tag){case 0:case 11:case 15:ie(u,i,c,f,n),Jn(8,i);break;case 23:break;case 22:var y=i.stateNode;i.memoizedState!==null?y._visibility&2?ie(u,i,c,f,n):zn(u,i):(y._visibility|=2,ie(u,i,c,f,n)),n&&d&2048&&oo(i.alternate,i);break;case 24:ie(u,i,c,f,n),n&&d&2048&&so(i.alternate,i);break;default:ie(u,i,c,f,n)}t=t.sibling}}function zn(l,t){if(t.subtreeFlags&10256)for(t=t.child;t!==null;){var a=l,e=t,n=e.flags;switch(e.tag){case 22:zn(a,e),n&2048&&oo(e.alternate,e);break;case 24:zn(a,e),n&2048&&so(e.alternate,e);break;default:zn(a,e)}t=t.sibling}}var rn=8192;function ue(l,t,a){if(l.subtreeFlags&rn)for(l=l.child;l!==null;)_1(l,t,a),l=l.sibling}function _1(l,t,a){switch(l.tag){case 26:ue(l,t,a),l.flags&rn&&l.memoizedState!==null&&Up(a,dt,l.memoizedState,l.memoizedProps);break;case 5:ue(l,t,a);break;case 3:case 4:var e=dt;dt=fi(l.stateNode.containerInfo),ue(l,t,a),dt=e;break;case 22:l.memoizedState===null&&(e=l.alternate,e!==null&&e.memoizedState!==null?(e=rn,rn=16777216,ue(l,t,a),rn=e):ue(l,t,a));break;default:ue(l,t,a)}}function U1(l){var t=l.alternate;if(t!==null&&(l=t.child,l!==null)){t.child=null;do t=l.sibling,l.sibling=null,l=t;while(l!==null)}}function en(l){var t=l.deletions;if((l.flags&16)!==0){if(t!==null)for(var a=0;a<t.length;a++){var e=t[a];Al=e,j1(e,l)}U1(l)}if(l.subtreeFlags&10256)for(l=l.child;l!==null;)H1(l),l=l.sibling}function H1(l){switch(l.tag){case 0:case 11:case 15:en(l),l.flags&2048&&ba(9,l,l.return);break;case 3:en(l);break;case 12:en(l);break;case 22:var t=l.stateNode;l.memoizedState!==null&&t._visibility&2&&(l.return===null||l.return.tag!==13)?(t._visibility&=-3,Uu(l)):en(l);break;default:en(l)}}function Uu(l){var t=l.deletions;if((l.flags&16)!==0){if(t!==null)for(var a=0;a<t.length;a++){var e=t[a];Al=e,j1(e,l)}U1(l)}for(l=l.child;l!==null;){switch(t=l,t.tag){case 0:case 11:case 15:ba(8,t,t.return),Uu(t);break;case 22:a=t.stateNode,a._visibility&2&&(a._visibility&=-3,Uu(t));break;default:Uu(t)}l=l.sibling}}function j1(l,t){for(;Al!==null;){var a=Al;switch(a.tag){case 0:case 11:case 15:ba(8,a,t);break;case 23:case 22:if(a.memoizedState!==null&&a.memoizedState.cachePool!==null){var e=a.memoizedState.cachePool.pool;e!=null&&e.refCount++}break;case 24:wn(a.memoizedState.cache)}if(e=a.child,e!==null)e.return=a,Al=e;else l:for(a=l;Al!==null;){e=Al;var n=e.sibling,u=e.return;if(E1(e),e===a){Al=null;break l}if(n!==null){n.return=u,Al=n;break l}Al=u}}}var $v={getCacheForType:function(l){var t=xl(yl),a=t.data.get(l);return a===void 0&&(a=l(),t.data.set(l,a)),a},cacheSignal:function(){return xl(yl).controller.signal}},Iv=typeof WeakMap=="function"?WeakMap:Map,K=0,ll=null,L=null,V=0,W=0,kl=null,ua=!1,Qe=!1,ro=!1,wt=0,dl=0,Sa=0,qa=0,mo=0,Jl=0,Ue=0,An=null,Ll=null,rf=!1,Ni=0,q1=0,ti=1/0,ai=null,da=null,bl=0,ma=null,He=null,Zt=0,df=0,mf=null,Y1=null,Mn=0,hf=null;function Il(){return(K&2)!==0&&V!==0?V&-V:B.T!==null?vo():Kd()}function G1(){if(Jl===0)if((V&536870912)===0||Q){var l=cu;cu<<=1,(cu&3932160)===0&&(cu=262144),Jl=l}else Jl=536870912;return l=Rl.current,l!==null&&(l.flags|=32),Jl}function Zl(l,t,a){(l===ll&&(W===2||W===9)||l.cancelPendingCommit!==null)&&(je(l,0),ia(l,V,Jl,!1)),Qn(l,a),((K&2)===0||l!==ll)&&(l===ll&&((K&2)===0&&(qa|=a),dl===4&&ia(l,V,Jl,!1)),Mt(l))}function L1(l,t,a){if((K&6)!==0)throw Error(A(327));var e=!a&&(t&127)===0&&(t&l.expiredLanes)===0||Vn(l,t),n=e?lp(l,t):Mc(l,t,!0),u=e;do{if(n===0){Qe&&!e&&ia(l,t,0,!1);break}else{if(a=l.current.alternate,u&&!Pv(a)){n=Mc(l,t,!1),u=!1;continue}if(n===2){if(u=t,l.errorRecoveryDisabledLanes&u)var i=0;else i=l.pendingLanes&-536870913,i=i!==0?i:i&536870912?536870912:0;if(i!==0){t=i;l:{var c=l;n=An;var f=c.current.memoizedState.isDehydrated;if(f&&(je(c,i).flags|=256),i=Mc(c,i,!1),i!==2){if(ro&&!f){c.errorRecoveryDisabledLanes|=u,qa|=u,n=4;break l}u=Ll,Ll=n,u!==null&&(Ll===null?Ll=u:Ll.push.apply(Ll,u))}n=i}if(u=!1,n!==2)continue}}if(n===1){je(l,0),ia(l,t,0,!0);break}l:{switch(e=l,u=n,u){case 0:case 1:throw Error(A(345));case 4:if((t&4194048)!==t)break;case 6:ia(e,t,Jl,!ua);break l;case 2:Ll=null;break;case 3:case 5:break;default:throw Error(A(329))}if((t&62914560)===t&&(n=Ni+300-Wl(),10<n)){if(ia(e,t,Jl,!ua),mi(e,0,!0)!==0)break l;Zt=t,e.timeoutHandle=u0(ed.bind(null,e,a,Ll,ai,rf,t,Jl,qa,Ue,ua,u,"Throttled",-0,0),n);break l}ed(e,a,Ll,ai,rf,t,Jl,qa,Ue,ua,u,null,-0,0)}}break}while(!0);Mt(l)}function ed(l,t,a,e,n,u,i,c,f,d,y,S,v,p){if(l.timeoutHandle=-1,S=t.subtreeFlags,S&8192||(S&16785408)===16785408){S={stylesheets:null,count:0,imgCount:0,imgBytes:0,suspenseyImages:[],waitingForImages:!0,waitingForViewTransition:!1,unsuspend:qt},_1(t,u,S);var M=(u&62914560)===u?Ni-Wl():(u&4194048)===u?q1-Wl():0;if(M=Hp(S,M),M!==null){Zt=u,l.cancelPendingCommit=M(ud.bind(null,l,t,u,a,e,n,i,c,f,y,S,null,v,p)),ia(l,u,i,!d);return}}ud(l,t,u,a,e,n,i,c,f)}function Pv(l){for(var t=l;;){var a=t.tag;if((a===0||a===11||a===15)&&t.flags&16384&&(a=t.updateQueue,a!==null&&(a=a.stores,a!==null)))for(var e=0;e<a.length;e++){var n=a[e],u=n.getSnapshot;n=n.value;try{if(!Pl(u(),n))return!1}catch{return!1}}if(a=t.child,t.subtreeFlags&16384&&a!==null)a.return=t,t=a;else{if(t===l)break;for(;t.sibling===null;){if(t.return===null||t.return===l)return!0;t=t.return}t.sibling.return=t.return,t=t.sibling}}return!0}function ia(l,t,a,e){t&=~mo,t&=~qa,l.suspendedLanes|=t,l.pingedLanes&=~t,e&&(l.warmLanes|=t),e=l.expirationTimes;for(var n=t;0<n;){var u=31-$l(n),i=1<<u;e[u]=-1,n&=~i}a!==0&&Xd(l,a,t)}function Ei(){return(K&6)===0?(Wn(0,!1),!1):!0}function ho(){if(L!==null){if(W===0)var l=L.return;else l=L,Yt=Ka=null,Pf(l),Ne=null,Bn=0,l=L;for(;l!==null;)g1(l.alternate,l),l=l.return;L=null}}function je(l,t){var a=l.timeoutHandle;a!==-1&&(l.timeoutHandle=-1,pp(a)),a=l.cancelPendingCommit,a!==null&&(l.cancelPendingCommit=null,a()),Zt=0,ho(),ll=l,L=a=Gt(l.current,null),V=t,W=0,kl=null,ua=!1,Qe=Vn(l,t),ro=!1,Ue=Jl=mo=qa=Sa=dl=0,Ll=An=null,rf=!1,(t&8)!==0&&(t|=t&32);var e=l.entangledLanes;if(e!==0)for(l=l.entanglements,e&=t;0<e;){var n=31-$l(e),u=1<<n;t|=l[n],e&=~u}return wt=t,yi(),a}function Z1(l,t){U=null,B.H=Un,t===Ve||t===bi?(t=jr(),W=3):t===wf?(t=jr(),W=4):W=t===co?8:t!==null&&typeof t=="object"&&typeof t.then=="function"?6:1,kl=t,L===null&&(dl=1,Pu(l,it(t,l.current)))}function V1(){var l=Rl.current;return l===null?!0:(V&4194048)===V?ft===null:(V&62914560)===V||(V&536870912)!==0?l===ft:!1}function Q1(){var l=B.H;return B.H=Un,l===null?Un:l}function X1(){var l=B.A;return B.A=$v,l}function ei(){dl=4,ua||(V&4194048)!==V&&Rl.current!==null||(Qe=!0),(Sa&134217727)===0&&(qa&134217727)===0||ll===null||ia(ll,V,Jl,!1)}function Mc(l,t,a){var e=K;K|=2;var n=Q1(),u=X1();(ll!==l||V!==t)&&(ai=null,je(l,t)),t=!1;var i=dl;l:do try{if(W!==0&&L!==null){var c=L,f=kl;switch(W){case 8:ho(),i=6;break l;case 3:case 2:case 9:case 6:Rl.current===null&&(t=!0);var d=W;if(W=0,kl=null,be(l,c,f,d),a&&Qe){i=0;break l}break;default:d=W,W=0,kl=null,be(l,c,f,d)}}Rv(),i=dl;break}catch(y){Z1(l,y)}while(!0);return t&&l.shellSuspendCounter++,Yt=Ka=null,K=e,B.H=n,B.A=u,L===null&&(ll=null,V=0,yi()),i}function Rv(){for(;L!==null;)k1(L)}function lp(l,t){var a=K;K|=2;var e=Q1(),n=X1();ll!==l||V!==t?(ai=null,ti=Wl()+500,je(l,t)):Qe=Vn(l,t);l:do try{if(W!==0&&L!==null){t=L;var u=kl;t:switch(W){case 1:W=0,kl=null,be(l,t,u,1);break;case 2:case 9:if(Hr(u)){W=0,kl=null,nd(t);break}t=function(){W!==2&&W!==9||ll!==l||(W=7),Mt(l)},u.then(t,t);break l;case 3:W=7;break l;case 4:W=5;break l;case 7:Hr(u)?(W=0,kl=null,nd(t)):(W=0,kl=null,be(l,t,u,7));break;case 5:var i=null;switch(L.tag){case 26:i=L.memoizedState;case 5:case 27:var c=L;if(i?s0(i):c.stateNode.complete){W=0,kl=null;var f=c.sibling;if(f!==null)L=f;else{var d=c.return;d!==null?(L=d,Ti(d)):L=null}break t}}W=0,kl=null,be(l,t,u,5);break;case 6:W=0,kl=null,be(l,t,u,6);break;case 8:ho(),dl=6;break l;default:throw Error(A(462))}}tp();break}catch(y){Z1(l,y)}while(!0);return Yt=Ka=null,B.H=e,B.A=n,K=a,L!==null?0:(ll=null,V=0,yi(),dl)}function tp(){for(;L!==null&&!Nh();)k1(L)}function k1(l){var t=y1(l.alternate,l,wt);l.memoizedProps=l.pendingProps,t===null?Ti(l):L=t}function nd(l){var t=l,a=t.alternate;switch(t.tag){case 15:case 0:t=Ir(a,t,t.pendingProps,t.type,void 0,V);break;case 11:t=Ir(a,t,t.pendingProps,t.type.render,t.ref,V);break;case 5:Pf(t);default:g1(a,t),t=L=gm(t,wt),t=y1(a,t,wt)}l.memoizedProps=l.pendingProps,t===null?Ti(l):L=t}function be(l,t,a,e){Yt=Ka=null,Pf(t),Ne=null,Bn=0;var n=t.return;try{if(Xv(l,n,t,a,V)){dl=1,Pu(l,it(a,l.current)),L=null;return}}catch(u){if(n!==null)throw L=n,u;dl=1,Pu(l,it(a,l.current)),L=null;return}t.flags&32768?(Q||e===1?l=!0:Qe||(V&536870912)!==0?l=!1:(ua=l=!0,(e===2||e===9||e===3||e===6)&&(e=Rl.current,e!==null&&e.tag===13&&(e.flags|=16384))),w1(t,l)):Ti(t)}function Ti(l){var t=l;do{if((t.flags&32768)!==0){w1(t,ua);return}l=t.return;var a=Kv(t.alternate,t,wt);if(a!==null){L=a;return}if(t=t.sibling,t!==null){L=t;return}L=t=l}while(t!==null);dl===0&&(dl=5)}function w1(l,t){do{var a=Jv(l.alternate,l);if(a!==null){a.flags&=32767,L=a;return}if(a=l.return,a!==null&&(a.flags|=32768,a.subtreeFlags=0,a.deletions=null),!t&&(l=l.sibling,l!==null)){L=l;return}L=l=a}while(l!==null);dl=6,L=null}function ud(l,t,a,e,n,u,i,c,f){l.cancelPendingCommit=null;do Oi();while(bl!==0);if((K&6)!==0)throw Error(A(327));if(t!==null){if(t===l.current)throw Error(A(177));if(u=t.lanes|t.childLanes,u|=Gf,Hh(l,a,u,i,c,f),l===ll&&(L=ll=null,V=0),He=t,ma=l,Zt=a,df=u,mf=n,Y1=e,(t.subtreeFlags&10256)!==0||(t.flags&10256)!==0?(l.callbackNode=null,l.callbackPriority=0,up(Vu,function(){return $1(),null})):(l.callbackNode=null,l.callbackPriority=0),e=(t.flags&13878)!==0,(t.subtreeFlags&13878)!==0||e){e=B.T,B.T=null,n=J.p,J.p=2,i=K,K|=4;try{Wv(l,t,a)}finally{K=i,J.p=n,B.T=e}}bl=1,K1(),J1(),W1()}}function K1(){if(bl===1){bl=0;var l=ma,t=He,a=(t.flags&13878)!==0;if((t.subtreeFlags&13878)!==0||a){a=B.T,B.T=null;var e=J.p;J.p=2;var n=K;K|=4;try{x1(t,l);var u=gf,i=sm(l.containerInfo),c=u.focusedElem,f=u.selectionRange;if(i!==c&&c&&c.ownerDocument&&om(c.ownerDocument.documentElement,c)){if(f!==null&&Yf(c)){var d=f.start,y=f.end;if(y===void 0&&(y=d),"selectionStart"in c)c.selectionStart=d,c.selectionEnd=Math.min(y,c.value.length);else{var S=c.ownerDocument||document,v=S&&S.defaultView||window;if(v.getSelection){var p=v.getSelection(),M=c.textContent.length,T=Math.min(f.start,M),Y=f.end===void 0?T:Math.min(f.end,M);!p.extend&&T>Y&&(i=Y,Y=T,T=i);var r=Or(c,T),s=Or(c,Y);if(r&&s&&(p.rangeCount!==1||p.anchorNode!==r.node||p.anchorOffset!==r.offset||p.focusNode!==s.node||p.focusOffset!==s.offset)){var h=S.createRange();h.setStart(r.node,r.offset),p.removeAllRanges(),T>Y?(p.addRange(h),p.extend(s.node,s.offset)):(h.setEnd(s.node,s.offset),p.addRange(h))}}}}for(S=[],p=c;p=p.parentNode;)p.nodeType===1&&S.push({element:p,left:p.scrollLeft,top:p.scrollTop});for(typeof c.focus=="function"&&c.focus(),c=0;c<S.length;c++){var z=S[c];z.element.scrollLeft=z.left,z.element.scrollTop=z.top}}ri=!!yf,gf=yf=null}finally{K=n,J.p=e,B.T=a}}l.current=t,bl=2}}function J1(){if(bl===2){bl=0;var l=ma,t=He,a=(t.flags&8772)!==0;if((t.subtreeFlags&8772)!==0||a){a=B.T,B.T=null;var e=J.p;J.p=2;var n=K;K|=4;try{N1(l,t.alternate,t)}finally{K=n,J.p=e,B.T=a}}bl=3}}function W1(){if(bl===4||bl===3){bl=0,Eh();var l=ma,t=He,a=Zt,e=Y1;(t.subtreeFlags&10256)!==0||(t.flags&10256)!==0?bl=5:(bl=0,He=ma=null,F1(l,l.pendingLanes));var n=l.pendingLanes;if(n===0&&(da=null),Df(a),t=t.stateNode,Fl&&typeof Fl.onCommitFiberRoot=="function")try{Fl.onCommitFiberRoot(Zn,t,void 0,(t.current.flags&128)===128)}catch{}if(e!==null){t=B.T,n=J.p,J.p=2,B.T=null;try{for(var u=l.onRecoverableError,i=0;i<e.length;i++){var c=e[i];u(c.value,{componentStack:c.stack})}}finally{B.T=t,J.p=n}}(Zt&3)!==0&&Oi(),Mt(l),n=l.pendingLanes,(a&261930)!==0&&(n&42)!==0?l===hf?Mn++:(Mn=0,hf=l):Mn=0,Wn(0,!1)}}function F1(l,t){(l.pooledCacheLanes&=t)===0&&(t=l.pooledCache,t!=null&&(l.pooledCache=null,wn(t)))}function Oi(){return K1(),J1(),W1(),$1()}function $1(){if(bl!==5)return!1;var l=ma,t=df;df=0;var a=Df(Zt),e=B.T,n=J.p;try{J.p=32>a?32:a,B.T=null,a=mf,mf=null;var u=ma,i=Zt;if(bl=0,He=ma=null,Zt=0,(K&6)!==0)throw Error(A(331));var c=K;if(K|=4,H1(u.current),B1(u,u.current,i,a),K=c,Wn(0,!1),Fl&&typeof Fl.onPostCommitFiberRoot=="function")try{Fl.onPostCommitFiberRoot(Zn,u)}catch{}return!0}finally{J.p=n,B.T=e,F1(l,t)}}function id(l,t,a){t=it(a,t),t=cf(l.stateNode,t,2),l=ra(l,t,2),l!==null&&(Qn(l,2),Mt(l))}function F(l,t,a){if(l.tag===3)id(l,l,a);else for(;t!==null;){if(t.tag===3){id(t,l,a);break}else if(t.tag===1){var e=t.stateNode;if(typeof t.type.getDerivedStateFromError=="function"||typeof e.componentDidCatch=="function"&&(da===null||!da.has(e))){l=it(a,l),a=r1(2),e=ra(t,a,2),e!==null&&(d1(a,e,t,l),Qn(e,2),Mt(e));break}}t=t.return}}function Nc(l,t,a){var e=l.pingCache;if(e===null){e=l.pingCache=new Iv;var n=new Set;e.set(t,n)}else n=e.get(t),n===void 0&&(n=new Set,e.set(t,n));n.has(a)||(ro=!0,n.add(a),l=ap.bind(null,l,t,a),t.then(l,l))}function ap(l,t,a){var e=l.pingCache;e!==null&&e.delete(t),l.pingedLanes|=l.suspendedLanes&a,l.warmLanes&=~a,ll===l&&(V&a)===a&&(dl===4||dl===3&&(V&62914560)===V&&300>Wl()-Ni?(K&2)===0&&je(l,0):mo|=a,Ue===V&&(Ue=0)),Mt(l)}function I1(l,t){t===0&&(t=Qd()),l=wa(l,t),l!==null&&(Qn(l,t),Mt(l))}function ep(l){var t=l.memoizedState,a=0;t!==null&&(a=t.retryLane),I1(l,a)}function np(l,t){var a=0;switch(l.tag){case 31:case 13:var e=l.stateNode,n=l.memoizedState;n!==null&&(a=n.retryLane);break;case 19:e=l.stateNode;break;case 22:e=l.stateNode._retryCache;break;default:throw Error(A(314))}e!==null&&e.delete(t),I1(l,a)}function up(l,t){return Cf(l,t)}var ni=null,ce=null,vf=!1,ui=!1,Ec=!1,ca=0;function Mt(l){l!==ce&&l.next===null&&(ce===null?ni=ce=l:ce=ce.next=l),ui=!0,vf||(vf=!0,cp())}function Wn(l,t){if(!Ec&&ui){Ec=!0;do for(var a=!1,e=ni;e!==null;){if(!t)if(l!==0){var n=e.pendingLanes;if(n===0)var u=0;else{var i=e.suspendedLanes,c=e.pingedLanes;u=(1<<31-$l(42|l)+1)-1,u&=n&~(i&~c),u=u&201326741?u&201326741|1:u?u|2:0}u!==0&&(a=!0,cd(e,u))}else u=V,u=mi(e,e===ll?u:0,e.cancelPendingCommit!==null||e.timeoutHandle!==-1),(u&3)===0||Vn(e,u)||(a=!0,cd(e,u));e=e.next}while(a);Ec=!1}}function ip(){P1()}function P1(){ui=vf=!1;var l=0;ca!==0&&vp()&&(l=ca);for(var t=Wl(),a=null,e=ni;e!==null;){var n=e.next,u=R1(e,t);u===0?(e.next=null,a===null?ni=n:a.next=n,n===null&&(ce=a)):(a=e,(l!==0||(u&3)!==0)&&(ui=!0)),e=n}bl!==0&&bl!==5||Wn(l,!1),ca!==0&&(ca=0)}function R1(l,t){for(var a=l.suspendedLanes,e=l.pingedLanes,n=l.expirationTimes,u=l.pendingLanes&-62914561;0<u;){var i=31-$l(u),c=1<<i,f=n[i];f===-1?((c&a)===0||(c&e)!==0)&&(n[i]=Uh(c,t)):f<=t&&(l.expiredLanes|=c),u&=~c}if(t=ll,a=V,a=mi(l,l===t?a:0,l.cancelPendingCommit!==null||l.timeoutHandle!==-1),e=l.callbackNode,a===0||l===t&&(W===2||W===9)||l.cancelPendingCommit!==null)return e!==null&&e!==null&&lc(e),l.callbackNode=null,l.callbackPriority=0;if((a&3)===0||Vn(l,a)){if(t=a&-a,t===l.callbackPriority)return t;switch(e!==null&&lc(e),Df(a)){case 2:case 8:a=Zd;break;case 32:a=Vu;break;case 268435456:a=Vd;break;default:a=Vu}return e=l0.bind(null,l),a=Cf(a,e),l.callbackPriority=t,l.callbackNode=a,t}return e!==null&&e!==null&&lc(e),l.callbackPriority=2,l.callbackNode=null,2}function l0(l,t){if(bl!==0&&bl!==5)return l.callbackNode=null,l.callbackPriority=0,null;var a=l.callbackNode;if(Oi()&&l.callbackNode!==a)return null;var e=V;return e=mi(l,l===ll?e:0,l.cancelPendingCommit!==null||l.timeoutHandle!==-1),e===0?null:(L1(l,e,t),R1(l,Wl()),l.callbackNode!=null&&l.callbackNode===a?l0.bind(null,l):null)}function cd(l,t){if(Oi())return null;L1(l,t,!0)}function cp(){yp(function(){(K&6)!==0?Cf(Ld,ip):P1()})}function vo(){if(ca===0){var l=De;l===0&&(l=iu,iu<<=1,(iu&261888)===0&&(iu=256)),ca=l}return ca}function fd(l){return l==null||typeof l=="symbol"||typeof l=="boolean"?null:typeof l=="function"?l:Nu(""+l)}function od(l,t){var a=t.ownerDocument.createElement("input");return a.name=t.name,a.value=t.value,l.id&&a.setAttribute("form",l.id),t.parentNode.insertBefore(a,t),l=new FormData(l),a.parentNode.removeChild(a),l}function fp(l,t,a,e,n){if(t==="submit"&&a&&a.stateNode===n){var u=fd((n[Vl]||null).action),i=e.submitter;i&&(t=(t=i[Vl]||null)?fd(t.formAction):i.getAttribute("formAction"),t!==null&&(u=t,i=null));var c=new hi("action","action",null,e,n);l.push({event:c,listeners:[{instance:null,listener:function(){if(e.defaultPrevented){if(ca!==0){var f=i?od(n,i):new FormData(n);nf(a,{pending:!0,data:f,method:n.method,action:u},null,f)}}else typeof u=="function"&&(c.preventDefault(),f=i?od(n,i):new FormData(n),nf(a,{pending:!0,data:f,method:n.method,action:u},u,f))},currentTarget:n}]})}}for(gu=0;gu<Kc.length;gu++)bu=Kc[gu],sd=bu.toLowerCase(),rd=bu[0].toUpperCase()+bu.slice(1),mt(sd,"on"+rd);var bu,sd,rd,gu;mt(dm,"onAnimationEnd");mt(mm,"onAnimationIteration");mt(hm,"onAnimationStart");mt("dblclick","onDoubleClick");mt("focusin","onFocus");mt("focusout","onBlur");mt(Tv,"onTransitionRun");mt(Ov,"onTransitionStart");mt(Cv,"onTransitionCancel");mt(vm,"onTransitionEnd");Ce("onMouseEnter",["mouseout","mouseover"]);Ce("onMouseLeave",["mouseout","mouseover"]);Ce("onPointerEnter",["pointerout","pointerover"]);Ce("onPointerLeave",["pointerout","pointerover"]);Qa("onChange","change click focusin focusout input keydown keyup selectionchange".split(" "));Qa("onSelect","focusout contextmenu dragend focusin keydown keyup mousedown mouseup selectionchange".split(" "));Qa("onBeforeInput",["compositionend","keypress","textInput","paste"]);Qa("onCompositionEnd","compositionend focusout keydown keypress keyup mousedown".split(" "));Qa("onCompositionStart","compositionstart focusout keydown keypress keyup mousedown".split(" "));Qa("onCompositionUpdate","compositionupdate focusout keydown keypress keyup mousedown".split(" "));var Hn="abort canplay canplaythrough durationchange emptied encrypted ended error loadeddata loadedmetadata loadstart pause play playing progress ratechange resize seeked seeking stalled suspend timeupdate volumechange waiting".split(" "),op=new Set("beforetoggle cancel close invalid load scroll scrollend toggle".split(" ").concat(Hn));function t0(l,t){t=(t&4)!==0;for(var a=0;a<l.length;a++){var e=l[a],n=e.event;e=e.listeners;l:{var u=void 0;if(t)for(var i=e.length-1;0<=i;i--){var c=e[i],f=c.instance,d=c.currentTarget;if(c=c.listener,f!==u&&n.isPropagationStopped())break l;u=c,n.currentTarget=d;try{u(n)}catch(y){Xu(y)}n.currentTarget=null,u=f}else for(i=0;i<e.length;i++){if(c=e[i],f=c.instance,d=c.currentTarget,c=c.listener,f!==u&&n.isPropagationStopped())break l;u=c,n.currentTarget=d;try{u(n)}catch(y){Xu(y)}n.currentTarget=null,u=f}}}}function G(l,t){var a=t[Gc];a===void 0&&(a=t[Gc]=new Set);var e=l+"__bubble";a.has(e)||(a0(t,l,2,!1),a.add(e))}function Tc(l,t,a){var e=0;t&&(e|=4),a0(a,l,e,t)}var Su="_reactListening"+Math.random().toString(36).slice(2);function po(l){if(!l[Su]){l[Su]=!0,Jd.forEach(function(a){a!=="selectionchange"&&(op.has(a)||Tc(a,!1,l),Tc(a,!0,l))});var t=l.nodeType===9?l:l.ownerDocument;t===null||t[Su]||(t[Su]=!0,Tc("selectionchange",!1,t))}}function a0(l,t,a,e){switch(v0(t)){case 2:var n=Yp;break;case 8:n=Gp;break;default:n=So}a=n.bind(null,t,a,l),n=void 0,!Xc||t!=="touchstart"&&t!=="touchmove"&&t!=="wheel"||(n=!0),e?n!==void 0?l.addEventListener(t,a,{capture:!0,passive:n}):l.addEventListener(t,a,!0):n!==void 0?l.addEventListener(t,a,{passive:n}):l.addEventListener(t,a,!1)}function Oc(l,t,a,e,n){var u=e;if((t&1)===0&&(t&2)===0&&e!==null)l:for(;;){if(e===null)return;var i=e.tag;if(i===3||i===4){var c=e.stateNode.containerInfo;if(c===n)break;if(i===4)for(i=e.return;i!==null;){var f=i.tag;if((f===3||f===4)&&i.stateNode.containerInfo===n)return;i=i.return}for(;c!==null;){if(i=se(c),i===null)return;if(f=i.tag,f===5||f===6||f===26||f===27){e=u=i;continue l}c=c.parentNode}}e=e.return}tm(function(){var d=u,y=Uf(a),S=[];l:{var v=pm.get(l);if(v!==void 0){var p=hi,M=l;switch(l){case"keypress":if(Tu(a)===0)break l;case"keydown":case"keyup":p=nv;break;case"focusin":M="focus",p=uc;break;case"focusout":M="blur",p=uc;break;case"beforeblur":case"afterblur":p=uc;break;case"click":if(a.button===2)break l;case"auxclick":case"dblclick":case"mousedown":case"mousemove":case"mouseup":case"mouseout":case"mouseover":case"contextmenu":p=gr;break;case"drag":case"dragend":case"dragenter":case"dragexit":case"dragleave":case"dragover":case"dragstart":case"drop":p=Kh;break;case"touchcancel":case"touchend":case"touchmove":case"touchstart":p=cv;break;case dm:case mm:case hm:p=Fh;break;case vm:p=ov;break;case"scroll":case"scrollend":p=kh;break;case"wheel":p=rv;break;case"copy":case"cut":case"paste":p=Ih;break;case"gotpointercapture":case"lostpointercapture":case"pointercancel":case"pointerdown":case"pointermove":case"pointerout":case"pointerover":case"pointerup":p=Sr;break;case"toggle":case"beforetoggle":p=mv}var T=(t&4)!==0,Y=!T&&(l==="scroll"||l==="scrollend"),r=T?v!==null?v+"Capture":null:v;T=[];for(var s=d,h;s!==null;){var z=s;if(h=z.stateNode,z=z.tag,z!==5&&z!==26&&z!==27||h===null||r===null||(z=Tn(s,r),z!=null&&T.push(jn(s,z,h))),Y)break;s=s.return}0<T.length&&(v=new p(v,M,null,a,y),S.push({event:v,listeners:T}))}}if((t&7)===0){l:{if(v=l==="mouseover"||l==="pointerover",p=l==="mouseout"||l==="pointerout",v&&a!==Qc&&(M=a.relatedTarget||a.fromElement)&&(se(M)||M[Ge]))break l;if((p||v)&&(v=y.window===y?y:(v=y.ownerDocument)?v.defaultView||v.parentWindow:window,p?(M=a.relatedTarget||a.toElement,p=d,M=M?se(M):null,M!==null&&(Y=Ln(M),T=M.tag,M!==Y||T!==5&&T!==27&&T!==6)&&(M=null)):(p=null,M=d),p!==M)){if(T=gr,z="onMouseLeave",r="onMouseEnter",s="mouse",(l==="pointerout"||l==="pointerover")&&(T=Sr,z="onPointerLeave",r="onPointerEnter",s="pointer"),Y=p==null?v:on(p),h=M==null?v:on(M),v=new T(z,s+"leave",p,a,y),v.target=Y,v.relatedTarget=h,z=null,se(y)===d&&(T=new T(r,s+"enter",M,a,y),T.target=h,T.relatedTarget=Y,z=T),Y=z,p&&M)t:{for(T=sp,r=p,s=M,h=0,z=r;z;z=T(z))h++;z=0;for(var x=s;x;x=T(x))z++;for(;0<h-z;)r=T(r),h--;for(;0<z-h;)s=T(s),z--;for(;h--;){if(r===s||s!==null&&r===s.alternate){T=r;break t}r=T(r),s=T(s)}T=null}else T=null;p!==null&&dd(S,v,p,T,!1),M!==null&&Y!==null&&dd(S,Y,M,T,!0)}}l:{if(v=d?on(d):window,p=v.nodeName&&v.nodeName.toLowerCase(),p==="select"||p==="input"&&v.type==="file")var k=Nr;else if(Mr(v))if(cm)k=Mv;else{k=zv;var O=Sv}else p=v.nodeName,!p||p.toLowerCase()!=="input"||v.type!=="checkbox"&&v.type!=="radio"?d&&_f(d.elementType)&&(k=Nr):k=Av;if(k&&(k=k(l,d))){im(S,k,a,y);break l}O&&O(l,v,d),l==="focusout"&&d&&v.type==="number"&&d.memoizedProps.value!=null&&Vc(v,"number",v.value)}switch(O=d?on(d):window,l){case"focusin":(Mr(O)||O.contentEditable==="true")&&(me=O,kc=d,hn=null);break;case"focusout":hn=kc=me=null;break;case"mousedown":wc=!0;break;case"contextmenu":case"mouseup":case"dragend":wc=!1,Cr(S,a,y);break;case"selectionchange":if(Ev)break;case"keydown":case"keyup":Cr(S,a,y)}var H;if(qf)l:{switch(l){case"compositionstart":var Z="onCompositionStart";break l;case"compositionend":Z="onCompositionEnd";break l;case"compositionupdate":Z="onCompositionUpdate";break l}Z=void 0}else de?nm(l,a)&&(Z="onCompositionEnd"):l==="keydown"&&a.keyCode===229&&(Z="onCompositionStart");Z&&(em&&a.locale!=="ko"&&(de||Z!=="onCompositionStart"?Z==="onCompositionEnd"&&de&&(H=am()):(na=y,Hf="value"in na?na.value:na.textContent,de=!0)),O=ii(d,Z),0<O.length&&(Z=new br(Z,l,null,a,y),S.push({event:Z,listeners:O}),H?Z.data=H:(H=um(a),H!==null&&(Z.data=H)))),(H=vv?pv(l,a):yv(l,a))&&(Z=ii(d,"onBeforeInput"),0<Z.length&&(O=new br("onBeforeInput","beforeinput",null,a,y),S.push({event:O,listeners:Z}),O.data=H)),fp(S,l,d,a,y)}t0(S,t)})}function jn(l,t,a){return{instance:l,listener:t,currentTarget:a}}function ii(l,t){for(var a=t+"Capture",e=[];l!==null;){var n=l,u=n.stateNode;if(n=n.tag,n!==5&&n!==26&&n!==27||u===null||(n=Tn(l,a),n!=null&&e.unshift(jn(l,n,u)),n=Tn(l,t),n!=null&&e.push(jn(l,n,u))),l.tag===3)return e;l=l.return}return[]}function sp(l){if(l===null)return null;do l=l.return;while(l&&l.tag!==5&&l.tag!==27);return l||null}function dd(l,t,a,e,n){for(var u=t._reactName,i=[];a!==null&&a!==e;){var c=a,f=c.alternate,d=c.stateNode;if(c=c.tag,f!==null&&f===e)break;c!==5&&c!==26&&c!==27||d===null||(f=d,n?(d=Tn(a,u),d!=null&&i.unshift(jn(a,d,f))):n||(d=Tn(a,u),d!=null&&i.push(jn(a,d,f)))),a=a.return}i.length!==0&&l.push({event:t,listeners:i})}var rp=/\r\n?/g,dp=/\u0000|\uFFFD/g;function md(l){return(typeof l=="string"?l:""+l).replace(rp,`
`).replace(dp,"")}function e0(l,t){return t=md(t),md(l)===t}function I(l,t,a,e,n,u){switch(a){case"children":typeof e=="string"?t==="body"||t==="textarea"&&e===""||xe(l,e):(typeof e=="number"||typeof e=="bigint")&&t!=="body"&&xe(l,""+e);break;case"className":ou(l,"class",e);break;case"tabIndex":ou(l,"tabindex",e);break;case"dir":case"role":case"viewBox":case"width":case"height":ou(l,a,e);break;case"style":lm(l,e,u);break;case"data":if(t!=="object"){ou(l,"data",e);break}case"src":case"href":if(e===""&&(t!=="a"||a!=="href")){l.removeAttribute(a);break}if(e==null||typeof e=="function"||typeof e=="symbol"||typeof e=="boolean"){l.removeAttribute(a);break}e=Nu(""+e),l.setAttribute(a,e);break;case"action":case"formAction":if(typeof e=="function"){l.setAttribute(a,"javascript:throw new Error('A React form was unexpectedly submitted. If you called form.submit() manually, consider using form.requestSubmit() instead. If you\\'re trying to use event.stopPropagation() in a submit event handler, consider also calling event.preventDefault().')");break}else typeof u=="function"&&(a==="formAction"?(t!=="input"&&I(l,t,"name",n.name,n,null),I(l,t,"formEncType",n.formEncType,n,null),I(l,t,"formMethod",n.formMethod,n,null),I(l,t,"formTarget",n.formTarget,n,null)):(I(l,t,"encType",n.encType,n,null),I(l,t,"method",n.method,n,null),I(l,t,"target",n.target,n,null)));if(e==null||typeof e=="symbol"||typeof e=="boolean"){l.removeAttribute(a);break}e=Nu(""+e),l.setAttribute(a,e);break;case"onClick":e!=null&&(l.onclick=qt);break;case"onScroll":e!=null&&G("scroll",l);break;case"onScrollEnd":e!=null&&G("scrollend",l);break;case"dangerouslySetInnerHTML":if(e!=null){if(typeof e!="object"||!("__html"in e))throw Error(A(61));if(a=e.__html,a!=null){if(n.children!=null)throw Error(A(60));l.innerHTML=a}}break;case"multiple":l.multiple=e&&typeof e!="function"&&typeof e!="symbol";break;case"muted":l.muted=e&&typeof e!="function"&&typeof e!="symbol";break;case"suppressContentEditableWarning":case"suppressHydrationWarning":case"defaultValue":case"defaultChecked":case"innerHTML":case"ref":break;case"autoFocus":break;case"xlinkHref":if(e==null||typeof e=="function"||typeof e=="boolean"||typeof e=="symbol"){l.removeAttribute("xlink:href");break}a=Nu(""+e),l.setAttributeNS("http://www.w3.org/1999/xlink","xlink:href",a);break;case"contentEditable":case"spellCheck":case"draggable":case"value":case"autoReverse":case"externalResourcesRequired":case"focusable":case"preserveAlpha":e!=null&&typeof e!="function"&&typeof e!="symbol"?l.setAttribute(a,""+e):l.removeAttribute(a);break;case"inert":case"allowFullScreen":case"async":case"autoPlay":case"controls":case"default":case"defer":case"disabled":case"disablePictureInPicture":case"disableRemotePlayback":case"formNoValidate":case"hidden":case"loop":case"noModule":case"noValidate":case"open":case"playsInline":case"readOnly":case"required":case"reversed":case"scoped":case"seamless":case"itemScope":e&&typeof e!="function"&&typeof e!="symbol"?l.setAttribute(a,""):l.removeAttribute(a);break;case"capture":case"download":e===!0?l.setAttribute(a,""):e!==!1&&e!=null&&typeof e!="function"&&typeof e!="symbol"?l.setAttribute(a,e):l.removeAttribute(a);break;case"cols":case"rows":case"size":case"span":e!=null&&typeof e!="function"&&typeof e!="symbol"&&!isNaN(e)&&1<=e?l.setAttribute(a,e):l.removeAttribute(a);break;case"rowSpan":case"start":e==null||typeof e=="function"||typeof e=="symbol"||isNaN(e)?l.removeAttribute(a):l.setAttribute(a,e);break;case"popover":G("beforetoggle",l),G("toggle",l),Mu(l,"popover",e);break;case"xlinkActuate":Ct(l,"http://www.w3.org/1999/xlink","xlink:actuate",e);break;case"xlinkArcrole":Ct(l,"http://www.w3.org/1999/xlink","xlink:arcrole",e);break;case"xlinkRole":Ct(l,"http://www.w3.org/1999/xlink","xlink:role",e);break;case"xlinkShow":Ct(l,"http://www.w3.org/1999/xlink","xlink:show",e);break;case"xlinkTitle":Ct(l,"http://www.w3.org/1999/xlink","xlink:title",e);break;case"xlinkType":Ct(l,"http://www.w3.org/1999/xlink","xlink:type",e);break;case"xmlBase":Ct(l,"http://www.w3.org/XML/1998/namespace","xml:base",e);break;case"xmlLang":Ct(l,"http://www.w3.org/XML/1998/namespace","xml:lang",e);break;case"xmlSpace":Ct(l,"http://www.w3.org/XML/1998/namespace","xml:space",e);break;case"is":Mu(l,"is",e);break;case"innerText":case"textContent":break;default:(!(2<a.length)||a[0]!=="o"&&a[0]!=="O"||a[1]!=="n"&&a[1]!=="N")&&(a=Qh.get(a)||a,Mu(l,a,e))}}function pf(l,t,a,e,n,u){switch(a){case"style":lm(l,e,u);break;case"dangerouslySetInnerHTML":if(e!=null){if(typeof e!="object"||!("__html"in e))throw Error(A(61));if(a=e.__html,a!=null){if(n.children!=null)throw Error(A(60));l.innerHTML=a}}break;case"children":typeof e=="string"?xe(l,e):(typeof e=="number"||typeof e=="bigint")&&xe(l,""+e);break;case"onScroll":e!=null&&G("scroll",l);break;case"onScrollEnd":e!=null&&G("scrollend",l);break;case"onClick":e!=null&&(l.onclick=qt);break;case"suppressContentEditableWarning":case"suppressHydrationWarning":case"innerHTML":case"ref":break;case"innerText":case"textContent":break;default:if(!Wd.hasOwnProperty(a))l:{if(a[0]==="o"&&a[1]==="n"&&(n=a.endsWith("Capture"),t=a.slice(2,n?a.length-7:void 0),u=l[Vl]||null,u=u!=null?u[a]:null,typeof u=="function"&&l.removeEventListener(t,u,n),typeof e=="function")){typeof u!="function"&&u!==null&&(a in l?l[a]=null:l.hasAttribute(a)&&l.removeAttribute(a)),l.addEventListener(t,e,n);break l}a in l?l[a]=e:e===!0?l.setAttribute(a,""):Mu(l,a,e)}}}function Dl(l,t,a){switch(t){case"div":case"span":case"svg":case"path":case"a":case"g":case"p":case"li":break;case"img":G("error",l),G("load",l);var e=!1,n=!1,u;for(u in a)if(a.hasOwnProperty(u)){var i=a[u];if(i!=null)switch(u){case"src":e=!0;break;case"srcSet":n=!0;break;case"children":case"dangerouslySetInnerHTML":throw Error(A(137,t));default:I(l,t,u,i,a,null)}}n&&I(l,t,"srcSet",a.srcSet,a,null),e&&I(l,t,"src",a.src,a,null);return;case"input":G("invalid",l);var c=u=i=n=null,f=null,d=null;for(e in a)if(a.hasOwnProperty(e)){var y=a[e];if(y!=null)switch(e){case"name":n=y;break;case"type":i=y;break;case"checked":f=y;break;case"defaultChecked":d=y;break;case"value":u=y;break;case"defaultValue":c=y;break;case"children":case"dangerouslySetInnerHTML":if(y!=null)throw Error(A(137,t));break;default:I(l,t,e,y,a,null)}}Id(l,u,c,f,d,i,n,!1);return;case"select":G("invalid",l),e=i=u=null;for(n in a)if(a.hasOwnProperty(n)&&(c=a[n],c!=null))switch(n){case"value":u=c;break;case"defaultValue":i=c;break;case"multiple":e=c;default:I(l,t,n,c,a,null)}t=u,a=i,l.multiple=!!e,t!=null?ze(l,!!e,t,!1):a!=null&&ze(l,!!e,a,!0);return;case"textarea":G("invalid",l),u=n=e=null;for(i in a)if(a.hasOwnProperty(i)&&(c=a[i],c!=null))switch(i){case"value":e=c;break;case"defaultValue":n=c;break;case"children":u=c;break;case"dangerouslySetInnerHTML":if(c!=null)throw Error(A(91));break;default:I(l,t,i,c,a,null)}Rd(l,e,n,u);return;case"option":for(f in a)a.hasOwnProperty(f)&&(e=a[f],e!=null)&&(f==="selected"?l.selected=e&&typeof e!="function"&&typeof e!="symbol":I(l,t,f,e,a,null));return;case"dialog":G("beforetoggle",l),G("toggle",l),G("cancel",l),G("close",l);break;case"iframe":case"object":G("load",l);break;case"video":case"audio":for(e=0;e<Hn.length;e++)G(Hn[e],l);break;case"image":G("error",l),G("load",l);break;case"details":G("toggle",l);break;case"embed":case"source":case"link":G("error",l),G("load",l);case"area":case"base":case"br":case"col":case"hr":case"keygen":case"meta":case"param":case"track":case"wbr":case"menuitem":for(d in a)if(a.hasOwnProperty(d)&&(e=a[d],e!=null))switch(d){case"children":case"dangerouslySetInnerHTML":throw Error(A(137,t));default:I(l,t,d,e,a,null)}return;default:if(_f(t)){for(y in a)a.hasOwnProperty(y)&&(e=a[y],e!==void 0&&pf(l,t,y,e,a,void 0));return}}for(c in a)a.hasOwnProperty(c)&&(e=a[c],e!=null&&I(l,t,c,e,a,null))}function mp(l,t,a,e){switch(t){case"div":case"span":case"svg":case"path":case"a":case"g":case"p":case"li":break;case"input":var n=null,u=null,i=null,c=null,f=null,d=null,y=null;for(p in a){var S=a[p];if(a.hasOwnProperty(p)&&S!=null)switch(p){case"checked":break;case"value":break;case"defaultValue":f=S;default:e.hasOwnProperty(p)||I(l,t,p,null,e,S)}}for(var v in e){var p=e[v];if(S=a[v],e.hasOwnProperty(v)&&(p!=null||S!=null))switch(v){case"type":u=p;break;case"name":n=p;break;case"checked":d=p;break;case"defaultChecked":y=p;break;case"value":i=p;break;case"defaultValue":c=p;break;case"children":case"dangerouslySetInnerHTML":if(p!=null)throw Error(A(137,t));break;default:p!==S&&I(l,t,v,p,e,S)}}Zc(l,i,c,f,d,y,u,n);return;case"select":p=i=c=v=null;for(u in a)if(f=a[u],a.hasOwnProperty(u)&&f!=null)switch(u){case"value":break;case"multiple":p=f;default:e.hasOwnProperty(u)||I(l,t,u,null,e,f)}for(n in e)if(u=e[n],f=a[n],e.hasOwnProperty(n)&&(u!=null||f!=null))switch(n){case"value":v=u;break;case"defaultValue":c=u;break;case"multiple":i=u;default:u!==f&&I(l,t,n,u,e,f)}t=c,a=i,e=p,v!=null?ze(l,!!a,v,!1):!!e!=!!a&&(t!=null?ze(l,!!a,t,!0):ze(l,!!a,a?[]:"",!1));return;case"textarea":p=v=null;for(c in a)if(n=a[c],a.hasOwnProperty(c)&&n!=null&&!e.hasOwnProperty(c))switch(c){case"value":break;case"children":break;default:I(l,t,c,null,e,n)}for(i in e)if(n=e[i],u=a[i],e.hasOwnProperty(i)&&(n!=null||u!=null))switch(i){case"value":v=n;break;case"defaultValue":p=n;break;case"children":break;case"dangerouslySetInnerHTML":if(n!=null)throw Error(A(91));break;default:n!==u&&I(l,t,i,n,e,u)}Pd(l,v,p);return;case"option":for(var M in a)v=a[M],a.hasOwnProperty(M)&&v!=null&&!e.hasOwnProperty(M)&&(M==="selected"?l.selected=!1:I(l,t,M,null,e,v));for(f in e)v=e[f],p=a[f],e.hasOwnProperty(f)&&v!==p&&(v!=null||p!=null)&&(f==="selected"?l.selected=v&&typeof v!="function"&&typeof v!="symbol":I(l,t,f,v,e,p));return;case"img":case"link":case"area":case"base":case"br":case"col":case"embed":case"hr":case"keygen":case"meta":case"param":case"source":case"track":case"wbr":case"menuitem":for(var T in a)v=a[T],a.hasOwnProperty(T)&&v!=null&&!e.hasOwnProperty(T)&&I(l,t,T,null,e,v);for(d in e)if(v=e[d],p=a[d],e.hasOwnProperty(d)&&v!==p&&(v!=null||p!=null))switch(d){case"children":case"dangerouslySetInnerHTML":if(v!=null)throw Error(A(137,t));break;default:I(l,t,d,v,e,p)}return;default:if(_f(t)){for(var Y in a)v=a[Y],a.hasOwnProperty(Y)&&v!==void 0&&!e.hasOwnProperty(Y)&&pf(l,t,Y,void 0,e,v);for(y in e)v=e[y],p=a[y],!e.hasOwnProperty(y)||v===p||v===void 0&&p===void 0||pf(l,t,y,v,e,p);return}}for(var r in a)v=a[r],a.hasOwnProperty(r)&&v!=null&&!e.hasOwnProperty(r)&&I(l,t,r,null,e,v);for(S in e)v=e[S],p=a[S],!e.hasOwnProperty(S)||v===p||v==null&&p==null||I(l,t,S,v,e,p)}function hd(l){switch(l){case"css":case"script":case"font":case"img":case"image":case"input":case"link":return!0;default:return!1}}function hp(){if(typeof performance.getEntriesByType=="function"){for(var l=0,t=0,a=performance.getEntriesByType("resource"),e=0;e<a.length;e++){var n=a[e],u=n.transferSize,i=n.initiatorType,c=n.duration;if(u&&c&&hd(i)){for(i=0,c=n.responseEnd,e+=1;e<a.length;e++){var f=a[e],d=f.startTime;if(d>c)break;var y=f.transferSize,S=f.initiatorType;y&&hd(S)&&(f=f.responseEnd,i+=y*(f<c?1:(c-d)/(f-d)))}if(--e,t+=8*(u+i)/(n.duration/1e3),l++,10<l)break}}if(0<l)return t/l/1e6}return navigator.connection&&(l=navigator.connection.downlink,typeof l=="number")?l:5}var yf=null,gf=null;function ci(l){return l.nodeType===9?l:l.ownerDocument}function vd(l){switch(l){case"http://www.w3.org/2000/svg":return 1;case"http://www.w3.org/1998/Math/MathML":return 2;default:return 0}}function n0(l,t){if(l===0)switch(t){case"svg":return 1;case"math":return 2;default:return 0}return l===1&&t==="foreignObject"?0:l}function bf(l,t){return l==="textarea"||l==="noscript"||typeof t.children=="string"||typeof t.children=="number"||typeof t.children=="bigint"||typeof t.dangerouslySetInnerHTML=="object"&&t.dangerouslySetInnerHTML!==null&&t.dangerouslySetInnerHTML.__html!=null}var Cc=null;function vp(){var l=window.event;return l&&l.type==="popstate"?l===Cc?!1:(Cc=l,!0):(Cc=null,!1)}var u0=typeof setTimeout=="function"?setTimeout:void 0,pp=typeof clearTimeout=="function"?clearTimeout:void 0,pd=typeof Promise=="function"?Promise:void 0,yp=typeof queueMicrotask=="function"?queueMicrotask:typeof pd<"u"?function(l){return pd.resolve(null).then(l).catch(gp)}:u0;function gp(l){setTimeout(function(){throw l})}function Aa(l){return l==="head"}function yd(l,t){var a=t,e=0;do{var n=a.nextSibling;if(l.removeChild(a),n&&n.nodeType===8)if(a=n.data,a==="/$"||a==="/&"){if(e===0){l.removeChild(n),Ye(t);return}e--}else if(a==="$"||a==="$?"||a==="$~"||a==="$!"||a==="&")e++;else if(a==="html")Nn(l.ownerDocument.documentElement);else if(a==="head"){a=l.ownerDocument.head,Nn(a);for(var u=a.firstChild;u;){var i=u.nextSibling,c=u.nodeName;u[Xn]||c==="SCRIPT"||c==="STYLE"||c==="LINK"&&u.rel.toLowerCase()==="stylesheet"||a.removeChild(u),u=i}}else a==="body"&&Nn(l.ownerDocument.body);a=n}while(a);Ye(t)}function gd(l,t){var a=l;l=0;do{var e=a.nextSibling;if(a.nodeType===1?t?(a._stashedDisplay=a.style.display,a.style.display="none"):(a.style.display=a._stashedDisplay||"",a.getAttribute("style")===""&&a.removeAttribute("style")):a.nodeType===3&&(t?(a._stashedText=a.nodeValue,a.nodeValue=""):a.nodeValue=a._stashedText||""),e&&e.nodeType===8)if(a=e.data,a==="/$"){if(l===0)break;l--}else a!=="$"&&a!=="$?"&&a!=="$~"&&a!=="$!"||l++;a=e}while(a)}function Sf(l){var t=l.firstChild;for(t&&t.nodeType===10&&(t=t.nextSibling);t;){var a=t;switch(t=t.nextSibling,a.nodeName){case"HTML":case"HEAD":case"BODY":Sf(a),Bf(a);continue;case"SCRIPT":case"STYLE":continue;case"LINK":if(a.rel.toLowerCase()==="stylesheet")continue}l.removeChild(a)}}function bp(l,t,a,e){for(;l.nodeType===1;){var n=a;if(l.nodeName.toLowerCase()!==t.toLowerCase()){if(!e&&(l.nodeName!=="INPUT"||l.type!=="hidden"))break}else if(e){if(!l[Xn])switch(t){case"meta":if(!l.hasAttribute("itemprop"))break;return l;case"link":if(u=l.getAttribute("rel"),u==="stylesheet"&&l.hasAttribute("data-precedence"))break;if(u!==n.rel||l.getAttribute("href")!==(n.href==null||n.href===""?null:n.href)||l.getAttribute("crossorigin")!==(n.crossOrigin==null?null:n.crossOrigin)||l.getAttribute("title")!==(n.title==null?null:n.title))break;return l;case"style":if(l.hasAttribute("data-precedence"))break;return l;case"script":if(u=l.getAttribute("src"),(u!==(n.src==null?null:n.src)||l.getAttribute("type")!==(n.type==null?null:n.type)||l.getAttribute("crossorigin")!==(n.crossOrigin==null?null:n.crossOrigin))&&u&&l.hasAttribute("async")&&!l.hasAttribute("itemprop"))break;return l;default:return l}}else if(t==="input"&&l.type==="hidden"){var u=n.name==null?null:""+n.name;if(n.type==="hidden"&&l.getAttribute("name")===u)return l}else return l;if(l=ot(l.nextSibling),l===null)break}return null}function Sp(l,t,a){if(t==="")return null;for(;l.nodeType!==3;)if((l.nodeType!==1||l.nodeName!=="INPUT"||l.type!=="hidden")&&!a||(l=ot(l.nextSibling),l===null))return null;return l}function i0(l,t){for(;l.nodeType!==8;)if((l.nodeType!==1||l.nodeName!=="INPUT"||l.type!=="hidden")&&!t||(l=ot(l.nextSibling),l===null))return null;return l}function zf(l){return l.data==="$?"||l.data==="$~"}function Af(l){return l.data==="$!"||l.data==="$?"&&l.ownerDocument.readyState!=="loading"}function zp(l,t){var a=l.ownerDocument;if(l.data==="$~")l._reactRetry=t;else if(l.data!=="$?"||a.readyState!=="loading")t();else{var e=function(){t(),a.removeEventListener("DOMContentLoaded",e)};a.addEventListener("DOMContentLoaded",e),l._reactRetry=e}}function ot(l){for(;l!=null;l=l.nextSibling){var t=l.nodeType;if(t===1||t===3)break;if(t===8){if(t=l.data,t==="$"||t==="$!"||t==="$?"||t==="$~"||t==="&"||t==="F!"||t==="F")break;if(t==="/$"||t==="/&")return null}}return l}var Mf=null;function bd(l){l=l.nextSibling;for(var t=0;l;){if(l.nodeType===8){var a=l.data;if(a==="/$"||a==="/&"){if(t===0)return ot(l.nextSibling);t--}else a!=="$"&&a!=="$!"&&a!=="$?"&&a!=="$~"&&a!=="&"||t++}l=l.nextSibling}return null}function Sd(l){l=l.previousSibling;for(var t=0;l;){if(l.nodeType===8){var a=l.data;if(a==="$"||a==="$!"||a==="$?"||a==="$~"||a==="&"){if(t===0)return l;t--}else a!=="/$"&&a!=="/&"||t++}l=l.previousSibling}return null}function c0(l,t,a){switch(t=ci(a),l){case"html":if(l=t.documentElement,!l)throw Error(A(452));return l;case"head":if(l=t.head,!l)throw Error(A(453));return l;case"body":if(l=t.body,!l)throw Error(A(454));return l;default:throw Error(A(451))}}function Nn(l){for(var t=l.attributes;t.length;)l.removeAttributeNode(t[0]);Bf(l)}var st=new Map,zd=new Set;function fi(l){return typeof l.getRootNode=="function"?l.getRootNode():l.nodeType===9?l:l.ownerDocument}var Kt=J.d;J.d={f:Ap,r:Mp,D:Np,C:Ep,L:Tp,m:Op,X:xp,S:Cp,M:Dp};function Ap(){var l=Kt.f(),t=Ei();return l||t}function Mp(l){var t=Le(l);t!==null&&t.tag===5&&t.type==="form"?l1(t):Kt.r(l)}var Xe=typeof document>"u"?null:document;function f0(l,t,a){var e=Xe;if(e&&typeof t=="string"&&t){var n=ut(t);n='link[rel="'+l+'"][href="'+n+'"]',typeof a=="string"&&(n+='[crossorigin="'+a+'"]'),zd.has(n)||(zd.add(n),l={rel:l,crossOrigin:a,href:t},e.querySelector(n)===null&&(t=e.createElement("link"),Dl(t,"link",l),Ml(t),e.head.appendChild(t)))}}function Np(l){Kt.D(l),f0("dns-prefetch",l,null)}function Ep(l,t){Kt.C(l,t),f0("preconnect",l,t)}function Tp(l,t,a){Kt.L(l,t,a);var e=Xe;if(e&&l&&t){var n='link[rel="preload"][as="'+ut(t)+'"]';t==="image"&&a&&a.imageSrcSet?(n+='[imagesrcset="'+ut(a.imageSrcSet)+'"]',typeof a.imageSizes=="string"&&(n+='[imagesizes="'+ut(a.imageSizes)+'"]')):n+='[href="'+ut(l)+'"]';var u=n;switch(t){case"style":u=qe(l);break;case"script":u=ke(l)}st.has(u)||(l=il({rel:"preload",href:t==="image"&&a&&a.imageSrcSet?void 0:l,as:t},a),st.set(u,l),e.querySelector(n)!==null||t==="style"&&e.querySelector(Fn(u))||t==="script"&&e.querySelector($n(u))||(t=e.createElement("link"),Dl(t,"link",l),Ml(t),e.head.appendChild(t)))}}function Op(l,t){Kt.m(l,t);var a=Xe;if(a&&l){var e=t&&typeof t.as=="string"?t.as:"script",n='link[rel="modulepreload"][as="'+ut(e)+'"][href="'+ut(l)+'"]',u=n;switch(e){case"audioworklet":case"paintworklet":case"serviceworker":case"sharedworker":case"worker":case"script":u=ke(l)}if(!st.has(u)&&(l=il({rel:"modulepreload",href:l},t),st.set(u,l),a.querySelector(n)===null)){switch(e){case"audioworklet":case"paintworklet":case"serviceworker":case"sharedworker":case"worker":case"script":if(a.querySelector($n(u)))return}e=a.createElement("link"),Dl(e,"link",l),Ml(e),a.head.appendChild(e)}}}function Cp(l,t,a){Kt.S(l,t,a);var e=Xe;if(e&&l){var n=Se(e).hoistableStyles,u=qe(l);t=t||"default";var i=n.get(u);if(!i){var c={loading:0,preload:null};if(i=e.querySelector(Fn(u)))c.loading=5;else{l=il({rel:"stylesheet",href:l,"data-precedence":t},a),(a=st.get(u))&&yo(l,a);var f=i=e.createElement("link");Ml(f),Dl(f,"link",l),f._p=new Promise(function(d,y){f.onload=d,f.onerror=y}),f.addEventListener("load",function(){c.loading|=1}),f.addEventListener("error",function(){c.loading|=2}),c.loading|=4,Hu(i,t,e)}i={type:"stylesheet",instance:i,count:1,state:c},n.set(u,i)}}}function xp(l,t){Kt.X(l,t);var a=Xe;if(a&&l){var e=Se(a).hoistableScripts,n=ke(l),u=e.get(n);u||(u=a.querySelector($n(n)),u||(l=il({src:l,async:!0},t),(t=st.get(n))&&go(l,t),u=a.createElement("script"),Ml(u),Dl(u,"link",l),a.head.appendChild(u)),u={type:"script",instance:u,count:1,state:null},e.set(n,u))}}function Dp(l,t){Kt.M(l,t);var a=Xe;if(a&&l){var e=Se(a).hoistableScripts,n=ke(l),u=e.get(n);u||(u=a.querySelector($n(n)),u||(l=il({src:l,async:!0,type:"module"},t),(t=st.get(n))&&go(l,t),u=a.createElement("script"),Ml(u),Dl(u,"link",l),a.head.appendChild(u)),u={type:"script",instance:u,count:1,state:null},e.set(n,u))}}function Ad(l,t,a,e){var n=(n=fa.current)?fi(n):null;if(!n)throw Error(A(446));switch(l){case"meta":case"title":return null;case"style":return typeof a.precedence=="string"&&typeof a.href=="string"?(t=qe(a.href),a=Se(n).hoistableStyles,e=a.get(t),e||(e={type:"style",instance:null,count:0,state:null},a.set(t,e)),e):{type:"void",instance:null,count:0,state:null};case"link":if(a.rel==="stylesheet"&&typeof a.href=="string"&&typeof a.precedence=="string"){l=qe(a.href);var u=Se(n).hoistableStyles,i=u.get(l);if(i||(n=n.ownerDocument||n,i={type:"stylesheet",instance:null,count:0,state:{loading:0,preload:null}},u.set(l,i),(u=n.querySelector(Fn(l)))&&!u._p&&(i.instance=u,i.state.loading=5),st.has(l)||(a={rel:"preload",as:"style",href:a.href,crossOrigin:a.crossOrigin,integrity:a.integrity,media:a.media,hrefLang:a.hrefLang,referrerPolicy:a.referrerPolicy},st.set(l,a),u||Bp(n,l,a,i.state))),t&&e===null)throw Error(A(528,""));return i}if(t&&e!==null)throw Error(A(529,""));return null;case"script":return t=a.async,a=a.src,typeof a=="string"&&t&&typeof t!="function"&&typeof t!="symbol"?(t=ke(a),a=Se(n).hoistableScripts,e=a.get(t),e||(e={type:"script",instance:null,count:0,state:null},a.set(t,e)),e):{type:"void",instance:null,count:0,state:null};default:throw Error(A(444,l))}}function qe(l){return'href="'+ut(l)+'"'}function Fn(l){return'link[rel="stylesheet"]['+l+"]"}function o0(l){return il({},l,{"data-precedence":l.precedence,precedence:null})}function Bp(l,t,a,e){l.querySelector('link[rel="preload"][as="style"]['+t+"]")?e.loading=1:(t=l.createElement("link"),e.preload=t,t.addEventListener("load",function(){return e.loading|=1}),t.addEventListener("error",function(){return e.loading|=2}),Dl(t,"link",a),Ml(t),l.head.appendChild(t))}function ke(l){return'[src="'+ut(l)+'"]'}function $n(l){return"script[async]"+l}function Md(l,t,a){if(t.count++,t.instance===null)switch(t.type){case"style":var e=l.querySelector('style[data-href~="'+ut(a.href)+'"]');if(e)return t.instance=e,Ml(e),e;var n=il({},a,{"data-href":a.href,"data-precedence":a.precedence,href:null,precedence:null});return e=(l.ownerDocument||l).createElement("style"),Ml(e),Dl(e,"style",n),Hu(e,a.precedence,l),t.instance=e;case"stylesheet":n=qe(a.href);var u=l.querySelector(Fn(n));if(u)return t.state.loading|=4,t.instance=u,Ml(u),u;e=o0(a),(n=st.get(n))&&yo(e,n),u=(l.ownerDocument||l).createElement("link"),Ml(u);var i=u;return i._p=new Promise(function(c,f){i.onload=c,i.onerror=f}),Dl(u,"link",e),t.state.loading|=4,Hu(u,a.precedence,l),t.instance=u;case"script":return u=ke(a.src),(n=l.querySelector($n(u)))?(t.instance=n,Ml(n),n):(e=a,(n=st.get(u))&&(e=il({},a),go(e,n)),l=l.ownerDocument||l,n=l.createElement("script"),Ml(n),Dl(n,"link",e),l.head.appendChild(n),t.instance=n);case"void":return null;default:throw Error(A(443,t.type))}else t.type==="stylesheet"&&(t.state.loading&4)===0&&(e=t.instance,t.state.loading|=4,Hu(e,a.precedence,l));return t.instance}function Hu(l,t,a){for(var e=a.querySelectorAll('link[rel="stylesheet"][data-precedence],style[data-precedence]'),n=e.length?e[e.length-1]:null,u=n,i=0;i<e.length;i++){var c=e[i];if(c.dataset.precedence===t)u=c;else if(u!==n)break}u?u.parentNode.insertBefore(l,u.nextSibling):(t=a.nodeType===9?a.head:a,t.insertBefore(l,t.firstChild))}function yo(l,t){l.crossOrigin==null&&(l.crossOrigin=t.crossOrigin),l.referrerPolicy==null&&(l.referrerPolicy=t.referrerPolicy),l.title==null&&(l.title=t.title)}function go(l,t){l.crossOrigin==null&&(l.crossOrigin=t.crossOrigin),l.referrerPolicy==null&&(l.referrerPolicy=t.referrerPolicy),l.integrity==null&&(l.integrity=t.integrity)}var ju=null;function Nd(l,t,a){if(ju===null){var e=new Map,n=ju=new Map;n.set(a,e)}else n=ju,e=n.get(a),e||(e=new Map,n.set(a,e));if(e.has(l))return e;for(e.set(l,null),a=a.getElementsByTagName(l),n=0;n<a.length;n++){var u=a[n];if(!(u[Xn]||u[Ol]||l==="link"&&u.getAttribute("rel")==="stylesheet")&&u.namespaceURI!=="http://www.w3.org/2000/svg"){var i=u.getAttribute(t)||"";i=l+i;var c=e.get(i);c?c.push(u):e.set(i,[u])}}return e}function Ed(l,t,a){l=l.ownerDocument||l,l.head.insertBefore(a,t==="title"?l.querySelector("head > title"):null)}function _p(l,t,a){if(a===1||t.itemProp!=null)return!1;switch(l){case"meta":case"title":return!0;case"style":if(typeof t.precedence!="string"||typeof t.href!="string"||t.href==="")break;return!0;case"link":if(typeof t.rel!="string"||typeof t.href!="string"||t.href===""||t.onLoad||t.onError)break;return t.rel==="stylesheet"?(l=t.disabled,typeof t.precedence=="string"&&l==null):!0;case"script":if(t.async&&typeof t.async!="function"&&typeof t.async!="symbol"&&!t.onLoad&&!t.onError&&t.src&&typeof t.src=="string")return!0}return!1}function s0(l){return!(l.type==="stylesheet"&&(l.state.loading&3)===0)}function Up(l,t,a,e){if(a.type==="stylesheet"&&(typeof e.media!="string"||matchMedia(e.media).matches!==!1)&&(a.state.loading&4)===0){if(a.instance===null){var n=qe(e.href),u=t.querySelector(Fn(n));if(u){t=u._p,t!==null&&typeof t=="object"&&typeof t.then=="function"&&(l.count++,l=oi.bind(l),t.then(l,l)),a.state.loading|=4,a.instance=u,Ml(u);return}u=t.ownerDocument||t,e=o0(e),(n=st.get(n))&&yo(e,n),u=u.createElement("link"),Ml(u);var i=u;i._p=new Promise(function(c,f){i.onload=c,i.onerror=f}),Dl(u,"link",e),a.instance=u}l.stylesheets===null&&(l.stylesheets=new Map),l.stylesheets.set(a,t),(t=a.state.preload)&&(a.state.loading&3)===0&&(l.count++,a=oi.bind(l),t.addEventListener("load",a),t.addEventListener("error",a))}}var xc=0;function Hp(l,t){return l.stylesheets&&l.count===0&&qu(l,l.stylesheets),0<l.count||0<l.imgCount?function(a){var e=setTimeout(function(){if(l.stylesheets&&qu(l,l.stylesheets),l.unsuspend){var u=l.unsuspend;l.unsuspend=null,u()}},6e4+t);0<l.imgBytes&&xc===0&&(xc=62500*hp());var n=setTimeout(function(){if(l.waitingForImages=!1,l.count===0&&(l.stylesheets&&qu(l,l.stylesheets),l.unsuspend)){var u=l.unsuspend;l.unsuspend=null,u()}},(l.imgBytes>xc?50:800)+t);return l.unsuspend=a,function(){l.unsuspend=null,clearTimeout(e),clearTimeout(n)}}:null}function oi(){if(this.count--,this.count===0&&(this.imgCount===0||!this.waitingForImages)){if(this.stylesheets)qu(this,this.stylesheets);else if(this.unsuspend){var l=this.unsuspend;this.unsuspend=null,l()}}}var si=null;function qu(l,t){l.stylesheets=null,l.unsuspend!==null&&(l.count++,si=new Map,t.forEach(jp,l),si=null,oi.call(l))}function jp(l,t){if(!(t.state.loading&4)){var a=si.get(l);if(a)var e=a.get(null);else{a=new Map,si.set(l,a);for(var n=l.querySelectorAll("link[data-precedence],style[data-precedence]"),u=0;u<n.length;u++){var i=n[u];(i.nodeName==="LINK"||i.getAttribute("media")!=="not all")&&(a.set(i.dataset.precedence,i),e=i)}e&&a.set(null,e)}n=t.instance,i=n.getAttribute("data-precedence"),u=a.get(i)||e,u===e&&a.set(null,n),a.set(i,n),this.count++,e=oi.bind(this),n.addEventListener("load",e),n.addEventListener("error",e),u?u.parentNode.insertBefore(n,u.nextSibling):(l=l.nodeType===9?l.head:l,l.insertBefore(n,l.firstChild)),t.state.loading|=4}}var qn={$$typeof:jt,Provider:null,Consumer:null,_currentValue:_a,_currentValue2:_a,_threadCount:0};function qp(l,t,a,e,n,u,i,c,f){this.tag=1,this.containerInfo=l,this.pingCache=this.current=this.pendingChildren=null,this.timeoutHandle=-1,this.callbackNode=this.next=this.pendingContext=this.context=this.cancelPendingCommit=null,this.callbackPriority=0,this.expirationTimes=tc(-1),this.entangledLanes=this.shellSuspendCounter=this.errorRecoveryDisabledLanes=this.expiredLanes=this.warmLanes=this.pingedLanes=this.suspendedLanes=this.pendingLanes=0,this.entanglements=tc(0),this.hiddenUpdates=tc(null),this.identifierPrefix=e,this.onUncaughtError=n,this.onCaughtError=u,this.onRecoverableError=i,this.pooledCache=null,this.pooledCacheLanes=0,this.formState=f,this.incompleteTransitions=new Map}function r0(l,t,a,e,n,u,i,c,f,d,y,S){return l=new qp(l,t,a,i,f,d,y,S,c),t=1,u===!0&&(t|=24),u=Kl(3,null,null,t),l.current=u,u.stateNode=l,t=Xf(),t.refCount++,l.pooledCache=t,t.refCount++,u.memoizedState={element:e,isDehydrated:a,cache:t},Kf(u),l}function d0(l){return l?(l=pe,l):pe}function m0(l,t,a,e,n,u){n=d0(n),e.context===null?e.context=n:e.pendingContext=n,e=sa(t),e.payload={element:a},u=u===void 0?null:u,u!==null&&(e.callback=u),a=ra(l,e,t),a!==null&&(Zl(a,l,t),pn(a,l,t))}function Td(l,t){if(l=l.memoizedState,l!==null&&l.dehydrated!==null){var a=l.retryLane;l.retryLane=a!==0&&a<t?a:t}}function bo(l,t){Td(l,t),(l=l.alternate)&&Td(l,t)}function h0(l){if(l.tag===13||l.tag===31){var t=wa(l,67108864);t!==null&&Zl(t,l,67108864),bo(l,67108864)}}function Od(l){if(l.tag===13||l.tag===31){var t=Il();t=xf(t);var a=wa(l,t);a!==null&&Zl(a,l,t),bo(l,t)}}var ri=!0;function Yp(l,t,a,e){var n=B.T;B.T=null;var u=J.p;try{J.p=2,So(l,t,a,e)}finally{J.p=u,B.T=n}}function Gp(l,t,a,e){var n=B.T;B.T=null;var u=J.p;try{J.p=8,So(l,t,a,e)}finally{J.p=u,B.T=n}}function So(l,t,a,e){if(ri){var n=Nf(e);if(n===null)Oc(l,t,e,di,a),Cd(l,e);else if(Zp(n,l,t,a,e))e.stopPropagation();else if(Cd(l,e),t&4&&-1<Lp.indexOf(l)){for(;n!==null;){var u=Le(n);if(u!==null)switch(u.tag){case 3:if(u=u.stateNode,u.current.memoizedState.isDehydrated){var i=xa(u.pendingLanes);if(i!==0){var c=u;for(c.pendingLanes|=2,c.entangledLanes|=2;i;){var f=1<<31-$l(i);c.entanglements[1]|=f,i&=~f}Mt(u),(K&6)===0&&(ti=Wl()+500,Wn(0,!1))}}break;case 31:case 13:c=wa(u,2),c!==null&&Zl(c,u,2),Ei(),bo(u,2)}if(u=Nf(e),u===null&&Oc(l,t,e,di,a),u===n)break;n=u}n!==null&&e.stopPropagation()}else Oc(l,t,e,null,a)}}function Nf(l){return l=Uf(l),zo(l)}var di=null;function zo(l){if(di=null,l=se(l),l!==null){var t=Ln(l);if(t===null)l=null;else{var a=t.tag;if(a===13){if(l=Hd(t),l!==null)return l;l=null}else if(a===31){if(l=jd(t),l!==null)return l;l=null}else if(a===3){if(t.stateNode.current.memoizedState.isDehydrated)return t.tag===3?t.stateNode.containerInfo:null;l=null}else t!==l&&(l=null)}}return di=l,null}function v0(l){switch(l){case"beforetoggle":case"cancel":case"click":case"close":case"contextmenu":case"copy":case"cut":case"auxclick":case"dblclick":case"dragend":case"dragstart":case"drop":case"focusin":case"focusout":case"input":case"invalid":case"keydown":case"keypress":case"keyup":case"mousedown":case"mouseup":case"paste":case"pause":case"play":case"pointercancel":case"pointerdown":case"pointerup":case"ratechange":case"reset":case"resize":case"seeked":case"submit":case"toggle":case"touchcancel":case"touchend":case"touchstart":case"volumechange":case"change":case"selectionchange":case"textInput":case"compositionstart":case"compositionend":case"compositionupdate":case"beforeblur":case"afterblur":case"beforeinput":case"blur":case"fullscreenchange":case"focus":case"hashchange":case"popstate":case"select":case"selectstart":return 2;case"drag":case"dragenter":case"dragexit":case"dragleave":case"dragover":case"mousemove":case"mouseout":case"mouseover":case"pointermove":case"pointerout":case"pointerover":case"scroll":case"touchmove":case"wheel":case"mouseenter":case"mouseleave":case"pointerenter":case"pointerleave":return 8;case"message":switch(Th()){case Ld:return 2;case Zd:return 8;case Vu:case Oh:return 32;case Vd:return 268435456;default:return 32}default:return 32}}var Ef=!1,ha=null,va=null,pa=null,Yn=new Map,Gn=new Map,aa=[],Lp="mousedown mouseup touchcancel touchend touchstart auxclick dblclick pointercancel pointerdown pointerup dragend dragstart drop compositionend compositionstart keydown keypress keyup input textInput copy cut paste click change contextmenu reset".split(" ");function Cd(l,t){switch(l){case"focusin":case"focusout":ha=null;break;case"dragenter":case"dragleave":va=null;break;case"mouseover":case"mouseout":pa=null;break;case"pointerover":case"pointerout":Yn.delete(t.pointerId);break;case"gotpointercapture":case"lostpointercapture":Gn.delete(t.pointerId)}}function nn(l,t,a,e,n,u){return l===null||l.nativeEvent!==u?(l={blockedOn:t,domEventName:a,eventSystemFlags:e,nativeEvent:u,targetContainers:[n]},t!==null&&(t=Le(t),t!==null&&h0(t)),l):(l.eventSystemFlags|=e,t=l.targetContainers,n!==null&&t.indexOf(n)===-1&&t.push(n),l)}function Zp(l,t,a,e,n){switch(t){case"focusin":return ha=nn(ha,l,t,a,e,n),!0;case"dragenter":return va=nn(va,l,t,a,e,n),!0;case"mouseover":return pa=nn(pa,l,t,a,e,n),!0;case"pointerover":var u=n.pointerId;return Yn.set(u,nn(Yn.get(u)||null,l,t,a,e,n)),!0;case"gotpointercapture":return u=n.pointerId,Gn.set(u,nn(Gn.get(u)||null,l,t,a,e,n)),!0}return!1}function p0(l){var t=se(l.target);if(t!==null){var a=Ln(t);if(a!==null){if(t=a.tag,t===13){if(t=Hd(a),t!==null){l.blockedOn=t,rr(l.priority,function(){Od(a)});return}}else if(t===31){if(t=jd(a),t!==null){l.blockedOn=t,rr(l.priority,function(){Od(a)});return}}else if(t===3&&a.stateNode.current.memoizedState.isDehydrated){l.blockedOn=a.tag===3?a.stateNode.containerInfo:null;return}}}l.blockedOn=null}function Yu(l){if(l.blockedOn!==null)return!1;for(var t=l.targetContainers;0<t.length;){var a=Nf(l.nativeEvent);if(a===null){a=l.nativeEvent;var e=new a.constructor(a.type,a);Qc=e,a.target.dispatchEvent(e),Qc=null}else return t=Le(a),t!==null&&h0(t),l.blockedOn=a,!1;t.shift()}return!0}function xd(l,t,a){Yu(l)&&a.delete(t)}function Vp(){Ef=!1,ha!==null&&Yu(ha)&&(ha=null),va!==null&&Yu(va)&&(va=null),pa!==null&&Yu(pa)&&(pa=null),Yn.forEach(xd),Gn.forEach(xd)}function zu(l,t){l.blockedOn===t&&(l.blockedOn=null,Ef||(Ef=!0,Sl.unstable_scheduleCallback(Sl.unstable_NormalPriority,Vp)))}var Au=null;function Dd(l){Au!==l&&(Au=l,Sl.unstable_scheduleCallback(Sl.unstable_NormalPriority,function(){Au===l&&(Au=null);for(var t=0;t<l.length;t+=3){var a=l[t],e=l[t+1],n=l[t+2];if(typeof e!="function"){if(zo(e||a)===null)continue;break}var u=Le(a);u!==null&&(l.splice(t,3),t-=3,nf(u,{pending:!0,data:n,method:a.method,action:e},e,n))}}))}function Ye(l){function t(f){return zu(f,l)}ha!==null&&zu(ha,l),va!==null&&zu(va,l),pa!==null&&zu(pa,l),Yn.forEach(t),Gn.forEach(t);for(var a=0;a<aa.length;a++){var e=aa[a];e.blockedOn===l&&(e.blockedOn=null)}for(;0<aa.length&&(a=aa[0],a.blockedOn===null);)p0(a),a.blockedOn===null&&aa.shift();if(a=(l.ownerDocument||l).$$reactFormReplay,a!=null)for(e=0;e<a.length;e+=3){var n=a[e],u=a[e+1],i=n[Vl]||null;if(typeof u=="function")i||Dd(a);else if(i){var c=null;if(u&&u.hasAttribute("formAction")){if(n=u,i=u[Vl]||null)c=i.formAction;else if(zo(n)!==null)continue}else c=i.action;typeof c=="function"?a[e+1]=c:(a.splice(e,3),e-=3),Dd(a)}}}function y0(){function l(u){u.canIntercept&&u.info==="react-transition"&&u.intercept({handler:function(){return new Promise(function(i){return n=i})},focusReset:"manual",scroll:"manual"})}function t(){n!==null&&(n(),n=null),e||setTimeout(a,20)}function a(){if(!e&&!navigation.transition){var u=navigation.currentEntry;u&&u.url!=null&&navigation.navigate(u.url,{state:u.getState(),info:"react-transition",history:"replace"})}}if(typeof navigation=="object"){var e=!1,n=null;return navigation.addEventListener("navigate",l),navigation.addEventListener("navigatesuccess",t),navigation.addEventListener("navigateerror",t),setTimeout(a,100),function(){e=!0,navigation.removeEventListener("navigate",l),navigation.removeEventListener("navigatesuccess",t),navigation.removeEventListener("navigateerror",t),n!==null&&(n(),n=null)}}}function Ao(l){this._internalRoot=l}Ci.prototype.render=Ao.prototype.render=function(l){var t=this._internalRoot;if(t===null)throw Error(A(409));var a=t.current,e=Il();m0(a,e,l,t,null,null)};Ci.prototype.unmount=Ao.prototype.unmount=function(){var l=this._internalRoot;if(l!==null){this._internalRoot=null;var t=l.containerInfo;m0(l.current,2,null,l,null,null),Ei(),t[Ge]=null}};function Ci(l){this._internalRoot=l}Ci.prototype.unstable_scheduleHydration=function(l){if(l){var t=Kd();l={blockedOn:null,target:l,priority:t};for(var a=0;a<aa.length&&t!==0&&t<aa[a].priority;a++);aa.splice(a,0,l),a===0&&p0(l)}};var Bd=_d.version;if(Bd!=="19.2.7")throw Error(A(527,Bd,"19.2.7"));J.findDOMNode=function(l){var t=l._reactInternals;if(t===void 0)throw typeof l.render=="function"?Error(A(188)):(l=Object.keys(l).join(","),Error(A(268,l)));return l=bh(t),l=l!==null?qd(l):null,l=l===null?null:l.stateNode,l};var Qp={bundleType:0,version:"19.2.7",rendererPackageName:"react-dom",currentDispatcherRef:B,reconcilerVersion:"19.2.7"};if(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__<"u"&&(un=__REACT_DEVTOOLS_GLOBAL_HOOK__,!un.isDisabled&&un.supportsFiber))try{Zn=un.inject(Qp),Fl=un}catch{}var un;xi.createRoot=function(l,t){if(!Ud(l))throw Error(A(299));var a=!1,e="",n=f1,u=o1,i=s1;return t!=null&&(t.unstable_strictMode===!0&&(a=!0),t.identifierPrefix!==void 0&&(e=t.identifierPrefix),t.onUncaughtError!==void 0&&(n=t.onUncaughtError),t.onCaughtError!==void 0&&(u=t.onCaughtError),t.onRecoverableError!==void 0&&(i=t.onRecoverableError)),t=r0(l,1,!1,null,null,a,e,null,n,u,i,y0),l[Ge]=t.current,po(l),new Ao(t)};xi.hydrateRoot=function(l,t,a){if(!Ud(l))throw Error(A(299));var e=!1,n="",u=f1,i=o1,c=s1,f=null;return a!=null&&(a.unstable_strictMode===!0&&(e=!0),a.identifierPrefix!==void 0&&(n=a.identifierPrefix),a.onUncaughtError!==void 0&&(u=a.onUncaughtError),a.onCaughtError!==void 0&&(i=a.onCaughtError),a.onRecoverableError!==void 0&&(c=a.onRecoverableError),a.formState!==void 0&&(f=a.formState)),t=r0(l,1,!0,t,a??null,e,n,f,u,i,c,y0),t.context=d0(null),a=t.current,e=Il(),e=xf(e),n=sa(e),n.callback=null,ra(a,n,e),a=e,t.current.lanes=a,Qn(t,a),Mt(t),l[Ge]=t.current,po(l),new Ci(t)};xi.version="19.2.7"});var z0=Wt((qy,S0)=>{"use strict";function b0(){if(!(typeof __REACT_DEVTOOLS_GLOBAL_HOOK__>"u"||typeof __REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE!="function"))try{__REACT_DEVTOOLS_GLOBAL_HOOK__.checkDCE(b0)}catch(l){console.error(l)}}b0(),S0.exports=g0()});var m=El(zl());function Fa({direction:l}){let t=l==="left"||l==="center"||l==="right",a={left:5,center:12,right:19,top:5,middle:12,bottom:19}[l],e={left:[5,5],center:[7,8.75],right:[9,12.5],top:[5,5],middle:[7,8.75],bottom:[9,12.5]}[l];return m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:t?`M${a} 3.5v17`:`M3.5 ${a}h17`}),[0,1].map(n=>m.default.createElement("rect",{key:n,x:t?e[n]:n?14:5.5,y:t?n?14:5.5:e[n],width:t?n?6.5:10:4.5,height:t?4.5:n?6.5:10,rx:"1.25"})))}var Go={menu:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{className:"glyph-fill",x:"3.5",y:"4.5",width:"17",height:"15",rx:"3"}),m.default.createElement("path",{d:"M9 5v14"}),m.default.createElement("path",{className:"glyph-chevron",d:"m15.5 9.5-2.5 2.5 2.5 2.5"})),home:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{className:"glyph-fill",d:"m4 9.6 6.5-5.3a2.4 2.4 0 0 1 3 0L20 9.6V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z"}),m.default.createElement("path",{className:"glyph-detail",d:"M9.25 20v-5.25A1.75 1.75 0 0 1 11 13h2a1.75 1.75 0 0 1 1.75 1.75V20"})),studio:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{className:"glyph-fill",x:"3.5",y:"4.5",width:"17",height:"15",rx:"3"}),m.default.createElement("path",{d:"m4 16 4.25-4.25a1 1 0 0 1 1.42 0L13 15.1l1.5-1.5a1 1 0 0 1 1.42 0L20 17.7"}),m.default.createElement("path",{className:"glyph-detail",d:"M15.7 6.5c.35 1.55.9 2.15 2.5 2.5-1.6.35-2.15.95-2.5 2.5-.35-1.55-.9-2.15-2.5-2.5 1.6-.35 2.15-.95 2.5-2.5Z"})),library:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{className:"glyph-detail",d:"M7.5 3.75h10.75a2.5 2.5 0 0 1 2.5 2.5V16.5"}),m.default.createElement("rect",{className:"glyph-fill",x:"3.25",y:"7.25",width:"14",height:"13",rx:"2.6"}),m.default.createElement("path",{d:"m4 17.5 3.6-3.6a1 1 0 0 1 1.4 0l2.1 2.1 1.35-1.35a1 1 0 0 1 1.4 0l2.9 2.9"}),m.default.createElement("circle",{cx:"12.9",cy:"10.9",r:"1",fill:"currentColor",stroke:"none"})),queue:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{className:"glyph-fill",x:"4",y:"4",width:"16",height:"16",rx:"3"}),m.default.createElement("path",{className:"glyph-detail",d:"M10 8h6M10 12h6M10 16h6"}),m.default.createElement("path",{d:"M7.3 8h.1m-.1 4h.1m-.1 4h.1"})),shortcuts:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{className:"glyph-fill",x:"3",y:"5.5",width:"18",height:"13",rx:"3"}),m.default.createElement("path",{className:"glyph-detail",d:"M6.8 9.6h.1m3.4 0h.1m3.5 0h.1m3.3 0h.1M6.8 14.3h.1m3.4 0h3.4m3.5 0h.1"})),history:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{className:"glyph-fill",d:"M4.4 10a7.85 7.85 0 1 1 2.5 7.9"}),m.default.createElement("path",{d:"M4 5.7v5h5"}),m.default.createElement("path",{className:"glyph-detail",d:"M12 8v4.2l3 1.8"})),close:m.default.createElement("path",{d:"m6.5 6.5 11 11m0-11-11 11"}),render:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M11 3.4c.85 4.15 2.45 5.75 6.6 6.6-4.15.85-5.75 2.45-6.6 6.6-.85-4.15-2.45-5.75-6.6-6.6 4.15-.85 5.75-2.45 6.6-6.6Z"}),m.default.createElement("path",{d:"M18.5 13.5v5m-2.5-2.5h5"})),plus:m.default.createElement("path",{d:"M6 12h12m-6-6v12"}),settings:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M4.5 7.5h4m4 0h7M4.5 16.5h7m4 0h4"}),m.default.createElement("circle",{cx:"10.5",cy:"7.5",r:"2"}),m.default.createElement("circle",{cx:"13.5",cy:"16.5",r:"2"})),arrow:m.default.createElement("path",{d:"M12 19V5.5m-5 5 5-5 5 5"}),down:m.default.createElement("path",{d:"M12 5v13.5m-5-5 5 5 5-5"}),chevron:m.default.createElement("path",{d:"m7.5 10 4.5 4.5 4.5-4.5"}),chevronLeft:m.default.createElement("path",{d:"m14.5 6.5-5.5 5.5 5.5 5.5"}),chevronRight:m.default.createElement("path",{d:"m9 6.5 5.5 5.5L9 17.5"}),folder:m.default.createElement("path",{d:"M3.5 7A2.5 2.5 0 0 1 6 4.5h4.1a2 2 0 0 1 1.4.6l1.7 1.7H18A2.5 2.5 0 0 1 20.5 9v8A2.5 2.5 0 0 1 18 19.5H6A2.5 2.5 0 0 1 3.5 17z"}),upload:m.default.createElement("path",{d:"M12 15V4.5m-4.1 4.2L12 4.5l4.1 4.2M4.5 15v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"}),download:m.default.createElement("path",{d:"M12 4.5V15m-4.1-4.2L12 15l4.1-4.2M4.5 15v2.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V15"}),copy:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"8",y:"8",width:"12",height:"12",rx:"2.7"}),m.default.createElement("path",{d:"M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"})),rename:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"m6 14.8 9.5-9.5a2.2 2.2 0 0 1 3.1 3.1l-9.5 9.5-4.2 1.15L6 14.8Z"}),m.default.createElement("path",{d:"m13.9 6.9 3.1 3.1"})),trash:m.default.createElement("path",{d:"M4 6.8h16M9 6.8V5.3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1.5M6 7l.8 11.1a2 2 0 0 0 2 1.9h6.4a2 2 0 0 0 2-1.9L18 7m-8 4v5m4-5v5"}),eye:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M3.15 11.3c2.4-3.5 5.35-5.1 8.85-5.1s6.45 1.6 8.85 5.1a1.2 1.2 0 0 1 0 1.4c-2.4 3.5-5.35 5.1-8.85 5.1s-6.45-1.6-8.85-5.1a1.2 1.2 0 0 1 0-1.4Z"}),m.default.createElement("circle",{cx:"12",cy:"12",r:"2.65"})),layers:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"m4.2 8.5 6.7-3.8a2.25 2.25 0 0 1 2.2 0l6.7 3.8a.9.9 0 0 1 0 1.6l-6.7 3.8a2.25 2.25 0 0 1-2.2 0l-6.7-3.8a.9.9 0 0 1 0-1.6Z"}),m.default.createElement("path",{d:"m4.5 13.5 6.4 3.6a2.25 2.25 0 0 0 2.2 0l6.4-3.6m-15 3.3 6.4 3.6a2.25 2.25 0 0 0 2.2 0l6.4-3.6"})),favorite:m.default.createElement("path",{d:"M20.6 8.8c0-2.45-1.9-4.3-4.3-4.3-1.75 0-3.3.9-4.3 2.45-1-1.55-2.55-2.45-4.3-2.45-2.4 0-4.3 1.85-4.3 4.3 0 4.05 4.3 7.4 8.6 10.65 4.3-3.25 8.6-6.6 8.6-10.65Z"}),check:m.default.createElement("path",{d:"m5.5 12.3 4.05 4.05 8.8-9"}),brush:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"m9.75 12.9 7.2-8.1a2 2 0 1 1 2.95 2.7l-7.25 8.15m-1.75-3.9 2.9 2.8"}),m.default.createElement("path",{d:"M9.4 13.7c-2.65-.25-3.7 1.4-3.9 3.4-.13 1.2-.7 2.1-1.6 2.85 1.7.25 4.6-.1 6.05-1.45 1.35-1.25 1-3.55-.55-4.8Z"})),erase:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"m4.2 13.4 7.95-8.15a2 2 0 0 1 2.85 0l4 4.1a2 2 0 0 1 0 2.8l-6.6 6.75H8l-3.8-3.8a1.2 1.2 0 0 1 0-1.7Z"}),m.default.createElement("path",{d:"m8 9.5 7.05 7.05M12.4 18.9H20.5"})),revert:m.default.createElement("path",{d:"M3 11a9 9 0 1 1 2.5 7.3M3 5v6h6"}),undo:m.default.createElement("path",{d:"M8.5 5.25 4 9.75l4.5 4.5M4.6 9.75H15a4.5 4.5 0 0 1 0 9h-3.4"}),redo:m.default.createElement("path",{d:"m15.5 5.25 4.5 4.5-4.5 4.5m3.9-4.5H9a4.5 4.5 0 0 0 0 9h3.4"}),select:m.default.createElement("path",{d:"M5 4.2 19.6 12l-6.5 1.35-3 5.95L5 4.2Z"}),crop:m.default.createElement("path",{d:"M6.8 3.5v11.7a2 2 0 0 0 2 2h11.7M3.5 6.8h11.7a2 2 0 0 1 2 2v11.7"}),expand:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M8 4H6a2 2 0 0 0-2 2v2m12-4h2a2 2 0 0 1 2 2v2M4 16v2a2 2 0 0 0 2 2h2m8 0h2a2 2 0 0 0 2-2v-2"}),m.default.createElement("path",{d:"M9 9h6v6H9z",strokeDasharray:"1.8 2.1"})),mask:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"4",y:"4",width:"16",height:"16",rx:"3",strokeDasharray:"2.25 3"}),m.default.createElement("path",{d:"M7.5 15.5c1.2-2.6 3.1-1.7 4.6-3.6 1.05-1.35 2.35-3.15 4.4-2.95-.35 2.4-1.95 7.35-6.2 7.35a4.3 4.3 0 0 1-2.8-.8Z"})),sample:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"m12.25 7.25 4.5 4.5m-2.8-6.2 1.5-1.5a2.75 2.75 0 0 1 3.9 3.9l-1.5 1.5m-5.35-1.1-6.4 6.4a2.2 2.2 0 0 0-.62 1.2l-.55 3.25 3.25-.55a2.2 2.2 0 0 0 1.2-.62l6.4-6.4"})),hand:m.default.createElement("path",{d:"M8.5 12.6V6.7a1.35 1.35 0 0 1 2.7 0V5a1.35 1.35 0 0 1 2.7 0v1.45a1.35 1.35 0 0 1 2.7 0v2a1.35 1.35 0 0 1 2.7 0v5.7a6.2 6.2 0 0 1-6.2 6.2h-.9c-2.25 0-3.65-1.25-4.75-2.6l-2.75-3.4a1.6 1.6 0 0 1 2.45-2.05l1.35 1.4m2.7-7v4.05m2.7-4.3v4.3m2.7-2.3v2.3"}),background:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"3.9",y:"4.4",width:"16.2",height:"15.2",rx:"2.75"}),m.default.createElement("path",{d:"M7.25 16a4.75 4.75 0 0 1 9.5 0Z"}),m.default.createElement("circle",{cx:"12",cy:"8.5",r:"1.85"}),m.default.createElement("path",{d:"M6.7 7.15h.1m10.4 0h.1"})),upscale:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"4.1",y:"10.1",width:"9.8",height:"9.8",rx:"2.05"}),m.default.createElement("path",{d:"M11.5 4.1h6.35a2.05 2.05 0 0 1 2.05 2.05V12.5m-4.35-4.05 4-4"})),fit:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"3.5",y:"5",width:"17",height:"14",rx:"2.7"}),m.default.createElement("path",{d:"M9.25 9H7.5v1.75m7.25-1.75h1.75v1.75m0 2.5V15h-1.75m-5.5 0H7.5v-1.75"})),zoomOut:m.default.createElement(m.default.Fragment,null,m.default.createElement("circle",{cx:"10.25",cy:"10.25",r:"5.75"}),m.default.createElement("path",{d:"m14.45 14.45 4.55 4.55M7.9 10.25h4.7"})),zoomIn:m.default.createElement(m.default.Fragment,null,m.default.createElement("circle",{cx:"10.25",cy:"10.25",r:"5.75"}),m.default.createElement("path",{d:"m14.45 14.45 4.55 4.55M7.9 10.25h4.7m-2.35-2.35v4.7"})),fullscreen:m.default.createElement("path",{d:"M4 8.5V6a2 2 0 0 1 2-2h2.5m7 0H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5m-7 0H6a2 2 0 0 1-2-2v-2.5"}),auto:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M9 4H6a2 2 0 0 0-2 2v3m16 6v3a2 2 0 0 1-2 2h-3"}),m.default.createElement("path",{d:"m8 7.7 11.15 5.5-4.9 1.2-2.25 4.65L8 7.7Z"})),transform:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M7.75 5.5h8.5m2.25 2.25v8.5m-2.25 2.25h-8.5M5.5 16.25v-8.5"}),[[3.5,3.5],[16.5,3.5],[3.5,16.5],[16.5,16.5]].map(([l,t])=>m.default.createElement("rect",{key:l+":"+t,x:l,y:t,width:"4",height:"4",rx:"1"}))),alignLeft:m.default.createElement(Fa,{direction:"left"}),alignCenter:m.default.createElement(Fa,{direction:"center"}),alignRight:m.default.createElement(Fa,{direction:"right"}),alignTop:m.default.createElement(Fa,{direction:"top"}),alignMiddle:m.default.createElement(Fa,{direction:"middle"}),alignBottom:m.default.createElement(Fa,{direction:"bottom"}),align:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M5.5 4.5v15"}),m.default.createElement("rect",{x:"9",y:"6",width:"9.5",height:"4.5",rx:"1.2"}),m.default.createElement("rect",{x:"9",y:"13.5",width:"6",height:"4.5",rx:"1.2"})),snap:m.default.createElement("path",{d:"M4.5 6.5a2 2 0 0 1 4 0v6a3.5 3.5 0 0 0 7 0v-6a2 2 0 0 1 4 0v6a7.5 7.5 0 0 1-15 0v-6Zm0 2.75h4m7 0h4"}),save:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"M6 4h10.6L20 7.4V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"}),m.default.createElement("path",{d:"M8.5 4v4.5a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V4M8 20v-4.75A1.25 1.25 0 0 1 9.25 14h5.5A1.25 1.25 0 0 1 16 15.25V20"})),exit:m.default.createElement("path",{d:"M13.5 4.5h4.25A2.25 2.25 0 0 1 20 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25H13.5m-3.2-3.8 3.7-3.7-3.7-3.7M4 12h10"}),bookmark:m.default.createElement("path",{d:"M7 4.5h10a1.75 1.75 0 0 1 1.75 1.75v13.5L12 15.4l-6.75 4.35V6.25A1.75 1.75 0 0 1 7 4.5Z"}),minus:m.default.createElement("path",{d:"M6 12h12"}),back:m.default.createElement("path",{d:"M19 12H5.5m5-5-5 5 5 5"}),sort:m.default.createElement("path",{d:"M4.5 7h15m-15 5h10.5m-10.5 5h6"}),lock:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"5.5",y:"10",width:"13",height:"10.25",rx:"2.5"}),m.default.createElement("path",{d:"M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10m-3.5 4.5v1.75"})),unlock:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"5.5",y:"10",width:"13",height:"10.25",rx:"2.5"}),m.default.createElement("path",{d:"M8.5 10V7.5a3.5 3.5 0 0 1 6.5-1.8m-3 8.8v1.75"})),positionLock:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"5.5",y:"10",width:"13",height:"10.25",rx:"2.5"}),m.default.createElement("path",{d:"M8.5 10V7.5a3.5 3.5 0 0 1 7 0V10m-3.5 3.1v4.1m-2.05-2.05h4.1"})),eyeOff:m.default.createElement(m.default.Fragment,null,m.default.createElement("path",{d:"m4.5 4.5 15 15M10 6.4c.65-.1 1.3-.2 2-.2 3.5 0 6.45 1.6 8.85 5.1a1.2 1.2 0 0 1 0 1.4 17.6 17.6 0 0 1-2.15 2.55M15.3 17.35c-1.03.3-2.14.45-3.3.45-3.5 0-6.45-1.6-8.85-5.1a1.2 1.2 0 0 1 0-1.4 15.9 15.9 0 0 1 3.25-3.15M10.05 10.15a2.65 2.65 0 0 0 3.8 3.8"})),more:m.default.createElement("path",{d:"M6.5 12h.01m5.49 0h.01m5.49 0h.01",strokeWidth:"3"}),grip:m.default.createElement("path",{d:"M9 6h.01m5.99 0h.01M9 12h.01m5.99 0h.01M9 18h.01m5.99 0h.01",strokeWidth:"2.35"}),info:m.default.createElement(m.default.Fragment,null,m.default.createElement("circle",{cx:"12",cy:"12",r:"8"}),m.default.createElement("path",{d:"M12 11v5m0-8h.01"})),addImage:m.default.createElement(m.default.Fragment,null,m.default.createElement("rect",{x:"3.5",y:"4.5",width:"17",height:"15",rx:"3"}),m.default.createElement("path",{d:"M4.3 15.9 8 12.2l4.4 4.4m.8-6.6h4.7m-2.35-2.35v4.7"}))},we=l=>Object.hasOwn(Go,l);function R({name:l,className:t,width:a,height:e=a,children:n,...u}){return m.default.createElement("svg",{className:t,width:a,height:e,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",...u},Go[l]??n)}var $=El(zl()),$a=(...l)=>l.filter(Boolean).join(" ");function cl({variant:l="secondary",className:t,type:a="button",children:e,buttonRef:r,...n}){return $.default.createElement("button",{...n,ref:r,type:a,className:$a("ds-button",t),"data-variant":l},e)}function w0(){return $.default.createElement("svg",{width:"18",height:"18",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round","aria-hidden":"true"},$.default.createElement("path",{d:"m6 6 12 12M18 6 6 18"}))}function Ia({label:l="Close",...t}){return $.default.createElement(cl,{...t,variant:"icon","aria-label":l,title:l},$.default.createElement(w0,null))}function Xl({title:l,id:t,description:a,descriptionId:e,actions:n,close:u,children:i,className:c="",as:f="header",heading:d="h2",variant:y="modal",copyId:S}){return $.default.createElement(f,{className:$a("ds-header",c),"data-variant":y},$.default.createElement("div",{className:"ds-heading",id:S},$.default.createElement(d,{className:"ds-title",id:t},l),(a!=null||e)&&$.default.createElement("p",{className:"ds-description",id:e},a),i),(n||u)&&$.default.createElement("div",{className:"ds-header-actions"},n,u&&$.default.createElement(Ia,{...u})))}function Nt({className:l="",as:t="footer",status:a,children:e}){return $.default.createElement(t,{className:$a("ds-footer",l)},a&&$.default.createElement("div",{className:"ds-footer-status"},a),$.default.createElement("div",{className:"ds-footer-actions"},e))}function Pa({className:l="",...t}){return $.default.createElement("input",{...t,className:$a("ds-field",l),type:"search",autoComplete:"off"})}function Pn({className:l,icon:t,selected:a,children:e,...n}){return $.default.createElement("button",{...n,type:"button",className:$a("ds-menu-item",l),"data-current":a||void 0},t&&$.default.createElement("span",{className:"ds-menu-icon"},t),$.default.createElement("span",{className:"ds-menu-label"},e),a&&$.default.createElement("span",{className:"ds-menu-check","aria-hidden":"true"},$.default.createElement("svg",{viewBox:"0 0 16 16",width:"16",height:"16",fill:"none",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round"},$.default.createElement("path",{d:"m3 8 3 3 7-7"}))))}function Ra({name:l,src:t,selected:a,label:e=!0,children:n,className:u,...i}){return $.default.createElement("button",{...i,type:"button",className:$a("ds-image-tile",u),title:l,"aria-pressed":a},$.default.createElement("img",{src:t||void 0,alt:"",hidden:!t,draggable:!1,loading:"lazy",decoding:"async",onError:c=>c.currentTarget.setAttribute("data-unavailable",""),onLoad:c=>c.currentTarget.removeAttribute("data-unavailable")}),a!==void 0&&$.default.createElement("span",{className:"ds-tile-check","aria-hidden":"true"},$.default.createElement("svg",{viewBox:"0 0 16 16",width:"16",height:"16",fill:"none",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round"},$.default.createElement("path",{d:"m3 8 3 3 7-7"}))),n,e&&$.default.createElement("span",{className:"ds-tile-caption"},l))}function Rn(l){return!Number.isFinite(l)||l<0?"Size unavailable":l<1024?l+" B":l<1048576?(l/1024).toFixed(1)+" KB":(l/1048576).toFixed(1)+" MB"}var o=El(zl());var b=El(zl());function E({icon:l,label:t,iconClass:a,children:e,type:n="button",variant:v="plain",...u}){return b.default.createElement(cl,{type:n,variant:v,"aria-label":t,...u},l&&b.default.createElement(R,{name:l,className:a}),e)}function Ma({icon:l,label:t,text:a,children:e,...n}){return b.default.createElement(E,{icon:l,iconClass:"nav-glyph",label:t,...n},a&&b.default.createElement("span",{className:l==="queue"?"queue-label":void 0},a),e)}function Lo(){return b.default.createElement(b.default.Fragment,null,b.default.createElement(Ma,{id:"sidebar-collapse",icon:"menu",text:"Menu",label:"Collapse sidebar","aria-expanded":"true"}),b.default.createElement(Ma,{id:"nav-home",icon:"home",text:"Home",label:"Home","aria-current":"page"}),b.default.createElement(Ma,{id:"nav-studio",icon:"studio",text:"Studio",label:"Studio"}),b.default.createElement(Ma,{id:"nav-library",icon:"library",text:"Library",label:"Library"}),b.default.createElement(Ma,{id:"nav-settings",icon:"settings",text:"Settings",label:"Settings"}),b.default.createElement("div",{className:"nav-utility-group"},b.default.createElement(Ma,{id:"open-queue",icon:"queue",text:"Queue",label:"Render queue menu",popoverTarget:"queue-menu","aria-keyshortcuts":"Q"},b.default.createElement("span",{id:"queue-menu-count","aria-hidden":"true",hidden:!0})),b.default.createElement(Ma,{id:"open-shortcuts",icon:"shortcuts",text:"Shortcuts",label:"Keyboard shortcuts","aria-haspopup":"dialog","aria-keyshortcuts":"Alt+/"})))}var K0={edit:{upload:"Upload source image",run:"run-btn",shortcut:"edit-shortcut",cancel:"cancel-render",text:"Edit image"},generate:{upload:"Open layers",run:"generate-btn",shortcut:"generation-shortcut",cancel:"generation-cancel-render",text:"Generate"},background:{upload:"Upload source images",run:"bg-run",shortcut:"background-shortcut",text:"Remove background"}};function Zo({mode:l}){let t=K0[l],a=l==="background";return b.default.createElement(b.default.Fragment,null,b.default.createElement(E,{type:l==="generate"?"submit":"button",label:a?t.text:"Generate",className:"generate-action",variant:"primary",id:t.run,disabled:a,"aria-keyshortcuts":"Control+Enter Meta+Enter"},b.default.createElement("span",null,!a&&b.default.createElement(R,{name:"render"}),l==="edit"?b.default.createElement("span",{id:"edit-run-label"},t.text):t.text),b.default.createElement("kbd",{id:t.shortcut,"aria-hidden":"true"},"Ctrl + Enter")),t.cancel&&b.default.createElement("button",{type:"button",id:t.cancel,className:"cancel-render",hidden:!0},"Cancel"))}function Qo(){return b.default.createElement(b.default.Fragment,null,b.default.createElement(Xl,{id:"project-preview-title",descriptionId:"project-preview-meta",close:{id:"project-preview-close",label:"Close preview"}}),b.default.createElement("div",{className:"project-preview-stage"},b.default.createElement("img",{id:"project-preview-image",alt:"",hidden:!0}),b.default.createElement("p",{id:"project-preview-empty"},"No image in this project yet.")),b.default.createElement(Nt,null,b.default.createElement(cl,{id:"project-preview-open",variant:"primary"},"Open project")))}function ht(l){return b.default.createElement(E,{...l,className:"liv-button"+(l.className?" "+l.className:"")})}function J0(){return b.default.createElement("aside",{id:"liv-details","aria-label":"Image details",hidden:!0},b.default.createElement("div",{className:"liv-details-heading"},b.default.createElement("h3",null,"Image details"),b.default.createElement(ht,{id:"liv-details-close",title:"Close details",label:"Close details"})),b.default.createElement("dl",null,[["Name","name"],["Collection","kind"],["Dimensions","size"],["File size","bytes"],["Format","format"],["Modified","date"]].map(([t,a])=>b.default.createElement("div",{key:t},b.default.createElement("dt",null,t),b.default.createElement("dd",{id:a?"liv-detail-"+a:void 0},a?null:"PNG")))))}function W0(){return b.default.createElement("div",{className:"liv-zoom"},b.default.createElement(ht,{id:"liv-minus",label:"Zoom out",title:"Zoom out"}),b.default.createElement("span",{id:"liv-zoom-value"},"100%"),b.default.createElement(ht,{id:"liv-plus",label:"Zoom in",title:"Zoom in"}),b.default.createElement("span",{className:"liv-divider","aria-hidden":"true"}),b.default.createElement(ht,{id:"liv-fit",label:"Fit image",title:"Fit to screen"}),b.default.createElement(ht,{id:"liv-actual",label:"Actual size",title:"Actual size (100%)"},"100%"))}function Xo(){return b.default.createElement(b.default.Fragment,null,b.default.createElement("header",{className:"liv-header"},b.default.createElement("div",{className:"liv-title"},b.default.createElement("div",{className:"liv-title-line"},b.default.createElement("h2",{id:"liv-name"},"Image"),b.default.createElement("span",{id:"liv-kind"})),b.default.createElement("p",{id:"liv-meta"})),b.default.createElement("div",{className:"liv-actions"},b.default.createElement(ht,{id:"liv-info",label:"Image details",title:"Image details","aria-expanded":"false","aria-controls":"liv-details"}),b.default.createElement(ht,{id:"liv-favorite",label:"Add to favorites","aria-pressed":"false"}),b.default.createElement("a",{className:"liv-button",id:"liv-download","aria-label":"Download image",title:"Download image"}),b.default.createElement(ht,{id:"liv-add",label:"Add to project assets",title:"Add to project assets"}),b.default.createElement("span",{className:"liv-divider","aria-hidden":"true"}),b.default.createElement(Ia,{className:"liv-button",id:"liv-close",label:"Close viewer",autoFocus:!0}))),b.default.createElement("div",{className:"liv-body"},b.default.createElement("div",{className:"liv-main"},b.default.createElement("div",{id:"liv-scroll",tabIndex:0,"aria-label":"Image preview"},b.default.createElement("div",{id:"liv-image-wrap"},b.default.createElement("img",{id:"liv-thumb",alt:"","aria-hidden":"true"}),b.default.createElement("img",{id:"liv-full",alt:""}))),b.default.createElement(ht,{className:"liv-arrow",id:"liv-prev",label:"Previous image",title:"Previous image (Left arrow)"}),b.default.createElement(ht,{className:"liv-arrow",id:"liv-next",label:"Next image",title:"Next image (Right arrow)"}),b.default.createElement("div",{id:"liv-status",hidden:!0},b.default.createElement("span",{id:"liv-status-text",role:"status"}),b.default.createElement(cl,{id:"liv-retry",hidden:!0},"Retry"))),b.default.createElement(J0,null)),b.default.createElement("footer",{className:"liv-footer"},b.default.createElement("div",{className:"liv-position"},b.default.createElement("span",{id:"liv-counter"}),b.default.createElement("span",{className:"liv-key-hint"},"Scroll to zoom \xB7 Drag to pan")),b.default.createElement(W0,null),b.default.createElement("div",{className:"liv-footer-right"},b.default.createElement("span",{className:"liv-key-hint"},"Esc to close"))))}function ko({prefix:l,title:t,subtitleId:a}){return b.default.createElement(Xl,{className:"album-modal-head",id:l+"-title",title:t,descriptionId:a,close:{id:l+"-x",className:"album-close"}})}function wo({prefix:l,label:t}){return b.default.createElement("div",{className:"album-search"},b.default.createElement(Pa,{id:l+"-search",placeholder:t,"aria-label":t}))}function Ko({prefix:l,action:t,submit:a=!1}){return b.default.createElement(Nt,{className:"album-picker-actions",status:b.default.createElement("span",{id:l+"-count"})},b.default.createElement(cl,{id:l+"-cancel"},"Cancel"),b.default.createElement(cl,{id:l+"-submit",variant:"primary",type:a?"submit":"button"},t))}function Jo(){return b.default.createElement("form",{id:"album-picker-form"},b.default.createElement(ko,{prefix:"album-picker",title:"Add to album",subtitleId:"album-picker-message"}),b.default.createElement("div",{className:"album-modal-body ds-dialog-body"},b.default.createElement(wo,{prefix:"album-picker",label:"Search albums"}),b.default.createElement("div",{id:"album-picker-list"}),b.default.createElement(E,{icon:"plus",id:"album-picker-new"},b.default.createElement("span",null,"Create new album")),b.default.createElement("div",{id:"album-picker-create",hidden:!0},b.default.createElement("label",{htmlFor:"album-picker-name"},"New album name"),b.default.createElement("input",{className:"ds-field",id:"album-picker-name",maxLength:120,placeholder:"Album name"}))),b.default.createElement(Ko,{prefix:"album-picker",action:"Add",submit:!0}))}function Wo(){return b.default.createElement(b.default.Fragment,null,b.default.createElement(ko,{prefix:"album-image",title:"Add images",subtitleId:"album-image-subtitle"}),b.default.createElement("div",{className:"album-image-tools ds-dialog-body"},b.default.createElement(wo,{prefix:"album-image",label:"Search images"}),b.default.createElement(cl,{id:"album-image-all"},"Select all")),b.default.createElement("div",{id:"album-image-filters",role:"group","aria-label":"Image source"},[["all","All images"],["favorites","Favorites"],["upload","Uploads"],["output","Outputs"],["saved","Saved"]].map(([t,a])=>b.default.createElement(E,{key:t,"data-filter":t,"aria-pressed":t==="all"},a)),b.default.createElement("span",{id:"album-image-available"})),b.default.createElement("div",{id:"album-image-grid"}),b.default.createElement(Ko,{prefix:"album-image",action:"Add images"}))}function Fo({entries:l,onClear:t,onRestore:a,onRemove:e}){return b.default.createElement(b.default.Fragment,null,b.default.createElement("div",{className:"recents-heading"},b.default.createElement("strong",null,"Recent prompts"),b.default.createElement(E,{className:"recents-clear",hidden:!l.length,onClick:t},"Clear all")),l.length?b.default.createElement("div",{className:"recents-list"},l.map(({text:n,label:u},i)=>b.default.createElement("div",{className:"recents-row",key:n},b.default.createElement(E,{className:"recents-choice",onClick:()=>a(n)},u),b.default.createElement(E,{className:"recents-remove",icon:"close",title:"Delete recent prompt",label:"Delete recent prompt: "+n,onClick:()=>e(i)})))):b.default.createElement("p",null,"Submitted prompts will appear here."))}function $o({options:l,onChoose:t}){return l.map(({label:a,value:e,disabled:n,selected:u})=>b.default.createElement(Pn,{key:a,disabled:n,selected:u,"aria-pressed":u,onClick:()=>t(e)},a))}function Po({id:l,label:t,controlId:a,className:e=""}){return o.default.createElement("label",{className:"asset-search "+e,id:a},o.default.createElement("svg",{width:"17",height:"17",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round","aria-hidden":"true"},o.default.createElement("circle",{cx:"11",cy:"11",r:"7"}),o.default.createElement("path",{d:"m16 16 4 4"})),o.default.createElement("input",{type:"search",id:l,placeholder:t,"aria-label":t}))}var F0=[["all","All"],["favorites","Favorites"],["albums","Albums"],["saved","Saved"],["upload","Uploads"],["output","Outputs"],["recent","History"]];function Ro(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"library-asset-header"},o.default.createElement("div",{className:"library-title-block"},o.default.createElement("h2",null,"Assets")),o.default.createElement("div",{className:"asset-toolbar",id:"asset-toolbar"},o.default.createElement(cl,{id:"asset-upload",variant:"primary"},o.default.createElement(R,{name:"plus"}),o.default.createElement("span",null,"Upload images")),o.default.createElement("input",{type:"file",id:"asset-file",accept:"image/*",multiple:!0,hidden:!0}))),o.default.createElement("div",{className:"asset-gallery-controls"},o.default.createElement("div",{className:"asset-switch",role:"group","aria-label":"Asset collection"},F0.map(([l,t])=>o.default.createElement(E,{key:l,id:"asset-show-"+l,"aria-pressed":l==="all"},t,l!=="recent"&&o.default.createElement(o.default.Fragment,null," ",o.default.createElement("span",{id:"asset-count-"+l}))))),o.default.createElement(Po,{id:"asset-search",label:"Search images",controlId:"asset-search-control"}),o.default.createElement("div",{id:"asset-collection-meta"},o.default.createElement("p",{id:"asset-status",role:"status","aria-live":"polite"}),o.default.createElement(cl,{id:"asset-refresh-retry",hidden:!0},"Retry"))))}function ls(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("span",{id:"asset-selection-count",role:"status"},"0 selected"),[["asset-select-all","Select all",!0],["asset-batch-album","Add to album",!1],["asset-batch-unalbum","Remove from album",!0],["asset-batch-download","Download",!1],["asset-batch-delete","Delete",!1]].map(([t,a,e])=>o.default.createElement(E,{key:t,id:t,hidden:e},a)),o.default.createElement(E,{icon:"close",id:"asset-selection-close",label:"Exit selection",title:"Exit selection"}))}function ts(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"project-filter-group",role:"group","aria-label":"Filter projects"},o.default.createElement(E,{id:"project-filter-all","aria-pressed":"true"},"All projects"),o.default.createElement(E,{id:"project-filter-recent","aria-pressed":"false",title:"Updated in the last 30 days"},"Recent"),o.default.createElement(E,{id:"project-trash-toggle","aria-pressed":"false"},"Trash")),o.default.createElement("div",{id:"project-toolbar",className:"project-buttons"},o.default.createElement(E,{id:"project-sort",label:"Sort projects","aria-haspopup":"menu","aria-expanded":"false"})),o.default.createElement("span",{id:"library-project-status",role:"status","aria-live":"polite"}))}function as(){return o.default.createElement(o.default.Fragment,null,o.default.createElement(Po,{id:"project-search",label:"Search projects",controlId:"project-search-control",className:"project-search"}),o.default.createElement(cl,{id:"project-new",variant:"primary"},o.default.createElement(R,{name:"plus"}),o.default.createElement("span",null,"New project")))}function $0({id:l,label:t,initial:a,min:e,max:n,step:u,description:i}){return o.default.createElement("label",{className:"field"},t,o.default.createElement("input",{id:l,"aria-describedby":i,type:"number",defaultValue:a,min:e,max:n,step:u,required:!0}))}function es(){return o.default.createElement(o.default.Fragment,null,["Width","Height"].map(l=>o.default.createElement($0,{key:l,id:"generation-"+l.toLowerCase(),label:l,min:256,max:1536,step:16,initial:1024,description:"generation-size-hint"})),o.default.createElement("p",{id:"generation-size-hint"}))}function I0({id:l,label:t,min:a,max:e,initial:n}){return o.default.createElement("div",{className:"field"},o.default.createElement("label",{htmlFor:l},t),o.default.createElement("div",{className:"image-count-stepper",role:"group","aria-label":"Number of "+t.toLowerCase()},o.default.createElement(E,{id:l+"-minus",label:"Decrease "+t.toLowerCase(),disabled:n===a},"\u2212"),o.default.createElement("input",{type:"number",id:l,min:a,max:e,step:1,defaultValue:n,readOnly:!0,hidden:!0,"aria-hidden":"true",tabIndex:-1}),o.default.createElement("span",{id:l+"-display",className:"image-count-value","aria-live":"polite"},n),o.default.createElement(E,{id:l+"-plus",label:"Increase "+t.toLowerCase(),disabled:n===e},"+")))}function ns({mode:l}){let t=l==="edit"?"":"generation-";return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"field"},o.default.createElement("label",{htmlFor:t+"seed"},"Seed"),o.default.createElement("div",{className:"seed-entry"},o.default.createElement("input",{type:"number",id:t+"seed",required:l!=="edit",defaultValue:42,min:1,max:2147483647}),o.default.createElement("label",{className:"seed-dice",title:"Randomize seed each time"},o.default.createElement("input",{type:"checkbox",id:t+"randomize","aria-label":"Randomize seed each time",defaultChecked:!0}),o.default.createElement("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round","aria-hidden":"true"},o.default.createElement("rect",{x:"4",y:"4",width:"16",height:"16",rx:"4"}),o.default.createElement("path",{d:"M8 8h.1m3.9 4h.1m3.9 4h.1m-.1-8h.1m-8.1 8h.1"}))))),o.default.createElement(I0,{id:t+"image-count",label:"Images",min:1,max:4,initial:1}),o.default.createElement("label",{className:"field steps-field",htmlFor:t+"steps"},o.default.createElement("span",{className:"steps-label"},"Steps ",o.default.createElement("output",{htmlFor:t+"steps",id:t+"steps-val"},"4")),o.default.createElement("input",{type:"range",id:t+"steps",min:1,max:8,defaultValue:4})))}// Crop presets share one grid, in the same order as the Photos reference.
var cropPresets=[
  ["free","free","Freeform","free"],["original","original","Original","photo"],["1:1","1:1","Square"],
  ...["9:16","16:9","4:5","5:4","3:4","4:3","2:3","3:2","5:7","7:5","1:2","2:1"].map(value=>[value,value,value.replace(":"," : ")]),
  ["ig-story","9:16","Instagram story","instagram"],["ig-post","4:5","Instagram post","instagram"],
  ["fb-post","1200:630","Facebook post","facebook"],["x-cover","3:1","X cover","x"],
  ["youtube","16:9","YouTube","youtube"],["li-cover","4:1","LinkedIn cover","linkedin"],
  ["li-post","1200:627","LinkedIn post","linkedin"]
];
function cropControlIcon(name,value){
  const h=o.default.createElement;
  const rect=(x,y,width,height,rx=2)=>h("rect",{x,y,width,height,rx});
  const line=d=>h("path",{d});
  const filled=d=>h("path",{d,fill:"currentColor",stroke:"none"});
  let content;
  switch(name){
    case "free":content=h(o.default.Fragment,null,line("M7 3H4a1 1 0 0 0-1 1v3m10-4h3a1 1 0 0 1 1 1v3m0 6v3a1 1 0 0 1-1 1h-3"),rect(3,9,9,8,1.5),line("m4 15 2.5-2.5L10 16"));break;
    case "photo":content=h(o.default.Fragment,null,rect(2.5,2.5,15,15),h("circle",{cx:13,cy:7,r:1.6}),line("m3 15 4.5-5 8 7"));break;
    case "left":
    case "right":content=h("g",{transform:name==="right"?"translate(20 0) scale(-1 1)":undefined},line("M7 7h6a3 3 0 0 1 0 6h-2M7 7l2.8-2.8M7 7l2.8 2.8M3 12v5h13L3 12Z"));break;
    case "flip-x":
    case "flip-y":content=h("g",{transform:name==="flip-y"?"rotate(-90 10 10)":undefined},filled("M8 3v14H1z"),line("M10 3v14m2-13 7 13h-7Z"));break;
    case "instagram":content=h(o.default.Fragment,null,rect(2.5,2.5,15,15,4),h("circle",{cx:10,cy:10,r:3.3}),h("circle",{cx:14.6,cy:5.5,r:.8,fill:"currentColor",stroke:"none"}));break;
    case "facebook":content=filled("M10 2a8 8 0 1 0 0 16v-6H8V9.7h2V8c0-2 1.2-3.2 3-3.2.8 0 1.6.1 1.6.1v2H13.5c-1 0-1.2.5-1.2 1.1v1.7h2.1l-.4 2.3h-1.7v5.7A8 8 0 0 0 10 2Z");break;
    case "x":content=h(o.default.Fragment,null,line("M3 17 17 3"),h("path",{d:"M3 3h4l10 14h-4Z",fill:"var(--crop-icon-knockout,#242424)",strokeWidth:1.15}));break;
    case "youtube":content=filled("M2 6.5C2.4 4.5 4 4 10 4s7.6.5 8 2.5a28 28 0 0 1 0 7C17.6 15.5 16 16 10 16s-7.6-.5-8-2.5a28 28 0 0 1 0-7ZM8.4 7.2v5.6l5-2.8Z");break;
    case "linkedin":content=h("path",{fill:"currentColor",stroke:"none",fillRule:"evenodd",d:"M4 2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm1.1 6v7h2.2V8Zm1.1-3.3a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4ZM9 8v7h2.2v-3.8c0-1.6 2.6-1.6 2.6 0V15H16v-4.2c0-3-3.3-3.5-4.8-1.8V8Z"});break;
    default:{
      const [w,h]=value.split(":").map(Number),size=Math.max(w,h),width=Math.max(5,15*w/size),height=Math.max(5,15*h/size);
      content=rect((20-width)/2,(20-height)/2,width,height,1.7);
    }
  }
  return h("svg",{className:"crop-control-icon",viewBox:"0 0 20 20",fill:"none",stroke:"currentColor",strokeWidth:1.3,strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",focusable:"false"},content);
}
function is(){
  const h=o.default.createElement;
  const rotations=[["left","Rotate 90° left"],["right","Rotate 90° right"],["flip-x","Flip horizontally"],["flip-y","Flip vertically"]];
  return h(o.default.Fragment,null,
    h("div",{className:"crop-straighten"},
      h("label",{htmlFor:"crop-straighten"},h("span",null,"Straighten"),h("output",{id:"crop-angle-value"},"0°")),
      h("input",{type:"range",id:"crop-straighten",min:-45,max:45,step:.1,defaultValue:0}),
      h("div",{className:"crop-straighten-ticks","aria-hidden":"true"},...Array.from({length:7},(_,i)=>h("i",{key:i})))),
    h("div",{className:"crop-section"},h("h3",null,"Rotate"),
      h("div",{className:"crop-transform-grid",role:"group","aria-label":"Rotate and flip"},rotations.map(([action,label])=>
        h(E,{key:action,"data-crop-action":action,label,title:label},cropControlIcon(action))))),
    h("div",{className:"crop-section"},h("h3",null,"Aspect ratio"),
      h("div",{id:"crop-ratio-grid",role:"group","aria-label":"Aspect ratio presets"},cropPresets.map(([id,value,label,icon])=>
        h(E,{key:id,"data-crop-ratio":id,"data-ratio-value":value,"aria-pressed":id==="free",
          title:icon&&id!=="free"&&id!=="original"?label+" · "+value:undefined},
          cropControlIcon(icon,value),h("span",null,label)))))
  );
}
function cs(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("span",{id:"editor-context-label"}),o.default.createElement(E,{id:"editor-apply",hidden:!0},"Apply"),o.default.createElement(E,{id:"editor-cancel"},"Cancel"))}function Ke({id:l,label:t,min:a,max:e,initial:n,output:u=n,title:i,disabled:c=!1,children:f}){return o.default.createElement("label",{className:"field steps-field",htmlFor:l,title:i},o.default.createElement("span",{className:"steps-label"},t," ",o.default.createElement("output",{id:l+"-val",htmlFor:l},u)),o.default.createElement("input",{type:"range",id:l,min:a,max:e,step:1,defaultValue:n,disabled:c}),f)}function fs({id:l,label:t,items:a,data:e,selected:n,children:u}){return o.default.createElement("div",{id:l,className:"ai-segments",role:"group","aria-label":t},a.map(([i,c,f])=>o.default.createElement(E,{key:i,["data-"+e]:i,"aria-pressed":i===n,label:f,title:f},c)),u)}function os(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{id:"bg-effect-options",role:"group","aria-label":"Background treatment"},["Remove","Blur","Replace"].map(l=>{let t=l.toLowerCase();return o.default.createElement(E,{key:t,"data-bg-effect":t,"aria-pressed":t==="remove"},o.default.createElement("span",{className:"bg-effect-visual bg-effect-"+t},o.default.createElement("canvas",{width:100,height:72})),o.default.createElement("span",null,l))})),o.default.createElement("div",{id:"bg-detection-status",role:"status"},"Detecting background\u2026"),o.default.createElement("div",{id:"bg-blur-settings",hidden:!0},o.default.createElement("label",{className:"field steps-field",htmlFor:"bg-blur-strength"},o.default.createElement("span",{className:"steps-label"},"Blur intensity ",o.default.createElement("output",{id:"bg-blur-value",htmlFor:"bg-blur-strength"},"50%")),o.default.createElement("input",{id:"bg-blur-strength",type:"range",min:0,max:100,defaultValue:50}))),o.default.createElement("div",{id:"bg-replace-settings",hidden:!0},o.default.createElement("div",{className:"bg-replace-color-row"},o.default.createElement("label",{htmlFor:"bg-replace-color"},"Background color"),o.default.createElement("input",{type:"color",id:"bg-replace-color",defaultValue:"#ffffff"})),o.default.createElement(E,{id:"bg-replace-asset"},"Choose image asset"),o.default.createElement("div",{className:"bg-replace-file-row"},o.default.createElement("span",{id:"bg-replace-name"},"Solid color"),o.default.createElement(E,{id:"bg-replace-clear",hidden:!0},"Use color"))),o.default.createElement("div",{id:"bg-selection-actions",hidden:!0},o.default.createElement("div",{className:"ai-section-label"},"Selection"),o.default.createElement("div",{className:"bg-selection-buttons"},o.default.createElement(E,{id:"bg-selection-toggle","aria-pressed":"true"},"Show selection"),o.default.createElement(E,{id:"bg-edit-mask"},"Edit mask")),o.default.createElement(E,{id:"bg-reset-selection"},"Reset selection")))}function ss(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"ai-refine-heading"},o.default.createElement("div",{className:"ai-section-label"},"Edge refinement"),o.default.createElement(E,{id:"ai-reset"},"Reset")),o.default.createElement(Ke,{id:"bg-threshold",label:"Threshold",min:0,max:100,initial:0,output:"Auto",title:"Auto preserves the original soft matte. A percentage applies a hard foreground cutoff."}),o.default.createElement(Ke,{id:"bg-edge-expand",label:"Shrink / Expand",min:-20,max:20,initial:0,output:"0 px",title:"Negative values erode the foreground; positive values expand it."}),o.default.createElement(Ke,{id:"bg-edge-softness",label:"Feather",min:0,max:20,initial:0,output:"0 px",title:"Gaussian blur radius in source-image pixels."}),o.default.createElement("details",{className:"ai-advanced"},o.default.createElement("summary",null,"Advanced settings"),o.default.createElement("label",{className:"checkbox"},o.default.createElement("input",{type:"checkbox",id:"bg-fill-holes"})," Fill internal holes"),o.default.createElement(Ke,{id:"bg-max-hole",label:"Maximum hole size",min:1,max:25,initial:5,output:"5%",title:"Maximum enclosed hole area as a percentage of the whole image.",disabled:!0})))}function rs(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"field"},o.default.createElement("span",null,"Scale"),o.default.createElement("select",{id:"upscale-factor",defaultValue:"2",hidden:!0},o.default.createElement("option",{value:"1"},"1\xD7 \u2014 Enhance"),o.default.createElement("option",{value:"2"},"2\xD7"),o.default.createElement("option",{value:"4"},"4\xD7")),o.default.createElement(fs,{id:"ai-scale-options",label:"Upscale factor",data:"scale",selected:"2",items:[["1","Enhance only"],["2","2\xD7"],["4","4\xD7"]]})),o.default.createElement(Ke,{id:"upscale-creativity",label:"Creativity",min:0,max:8,initial:4},o.default.createElement("span",{className:"ai-range-labels"},o.default.createElement("span",null,"Faithful"),o.default.createElement("span",null,"Creative"))))}function ds(){return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"ai-preview-switch"},o.default.createElement(E,{id:"ai-mask-view","aria-pressed":"false"},"View mask"),o.default.createElement(E,{id:"ai-mask-remove",hidden:!0},"Restore original")),o.default.createElement("div",{className:"ai-section-label"},"Preview background"),o.default.createElement(fs,{id:"ai-preview-colors",label:"Preview background",data:"bg-preview",selected:"transparent",items:[["transparent","\u25A7","Transparent"],["#ffffff","White","White"],["#000000","Black","Black"]]},o.default.createElement("input",{type:"color",id:"ai-custom-bg",title:"Custom preview background","aria-label":"Custom preview background"})))}function ms({options:l,onChoose:t,onPreview:a}){return l.map(({id:e,label:n,summary:u,size:i,disabled:c})=>o.default.createElement(E,{key:e,label:n,"data-aspect-choice":e,className:"aspect-row",disabled:c,onPointerEnter:()=>a(e),onFocus:()=>a(e),onClick:()=>t(e)},o.default.createElement("strong",null,u),o.default.createElement("small",null,i)))}function hs({mode:l}){let t=l==="edit",a=t?"instruction":"generation-prompt",e=t?"prompt-recents":"generation-recents",n=t?"recents-menu":"generation-recents-menu";return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"instruction-heading"},o.default.createElement("span",{id:a+"-label"},"Prompt"),o.default.createElement("details",{className:"prompt-recents",id:e},o.default.createElement("summary",{"aria-label":"Recent prompts",title:"Recent prompts"},o.default.createElement(R,{name:"history"})),o.default.createElement("div",{className:"recents-menu ds-popup",id:n}))),o.default.createElement("div",{id:a,className:"prompt-editor","data-empty":"true",contentEditable:!0,spellCheck:!0,role:"textbox","aria-multiline":"true","aria-labelledby":a+"-label","aria-placeholder":"Describe the result you want\u2026"}))}function vs(){return o.default.createElement(o.default.Fragment,null,o.default.createElement(E,{id:"project-library-link",title:"Open Projects library",label:"Open Projects library"},o.default.createElement("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},o.default.createElement("path",{d:"M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"}))),o.default.createElement("div",{className:"project-identity-copy"},o.default.createElement("span",null,"Projects /"),o.default.createElement("strong",{id:"project-current-name"},"Unsaved workspace")),o.default.createElement("span",{id:"project-current-state"},"Draft"))}function ps(){return o.default.createElement(o.default.Fragment,null,o.default.createElement(Xl,{as:"div",copyId:"library-heading-group",id:"history-heading",title:"Assets",variant:"screen",actions:o.default.createElement("div",{id:"library-page-actions",hidden:!0})},o.default.createElement("span",{id:"library-tab-assets","aria-selected":"true",hidden:!0},"Library")),o.default.createElement(E,{className:"inspector-close",popoverTarget:"studio-history",popoverTargetAction:"hide",label:"Close Assets & Layers"},o.default.createElement(R,{name:"close"})))}function ys(){return[["layers","Layers"],["assets","Assets"]].map(([l,t],a)=>o.default.createElement(E,{key:l,id:"tab-"+l,role:"tab","aria-selected":!a,"aria-controls":l+"-pane",tabIndex:a?-1:0},t))}function Li({name:l,children:t,actions:a}){return o.default.createElement(o.default.Fragment,null,o.default.createElement("div",{className:"project-pane-title"},o.default.createElement("strong",null,l),t),a&&o.default.createElement("div",{className:"project-pane-actions"},a))}function gs(){let l=t=>o.default.createElement("svg",{viewBox:"0 0 24 24",width:"17",height:"17",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round","aria-hidden":"true"},t);return o.default.createElement(Li,{name:"Assets",actions:o.default.createElement(o.default.Fragment,null,o.default.createElement(E,{id:"project-asset-from-library","aria-haspopup":"dialog","aria-controls":"project-library-picker",title:"Manage project assets",label:"Manage project assets from Library"},l(o.default.createElement(o.default.Fragment,null,o.default.createElement("rect",{x:"3",y:"4",width:"18",height:"16",rx:"3"}),o.default.createElement("path",{d:"m5 16 4-4 3 3 3-4 4 5M8 9h.01"})))),o.default.createElement(E,{id:"project-asset-upload",title:"Upload images",label:"Upload project assets"},l(o.default.createElement("path",{d:"M12 16V3m-5 5 5-5 5 5M4 17v3h16v-3"}))),o.default.createElement("input",{id:"project-asset-files",type:"file",accept:"image/*",multiple:!0,hidden:!0}))},o.default.createElement("span",{id:"project-assets-count"},"0"))}var N=El(zl());var j=El(zl());function bs(){return j.default.createElement(j.default.Fragment,null,j.default.createElement(Xl,{title:"Canvas size",id:"composition-size-heading"}),j.default.createElement("form",{id:"composition-size-form"},j.default.createElement("div",{className:"ds-dialog-body"},["width","height"].map(l=>j.default.createElement("label",{key:l},l[0].toUpperCase()+l.slice(1)," (px)",j.default.createElement("input",{className:"ds-field",id:"composition-"+l,type:"number",min:1,max:16384,required:!0,"aria-describedby":"composition-size-help composition-size-error"}))),j.default.createElement("p",{id:"composition-size-help"},"Up to 16,384 px per side and 64 MP total."),j.default.createElement("p",{id:"composition-size-error",role:"alert"})),j.default.createElement(Nt,{as:"div"},j.default.createElement(cl,{id:"composition-size-close"},"Cancel"),j.default.createElement(cl,{id:"composition-size-confirm",variant:"primary",type:"submit"},"Resize canvas"))))}var th={studio:{name:"Studio",items:[["Generate / Remove background","ctrl:Enter"],["Add layer","alt:1"],["Focus prompt","alt:P"],["Toggle Recent prompts when focused","Enter"," / ","Space"],["Upload image","alt:U"],["Open / close render queue menu","Q"],["Cancel current render","alt:X"],["Open / close shortcuts","alt:/"," / ","Esc"]]},history:{name:"History and batches",after:["Left and right browse History when there\u2019s a single image. Both lists wrap at the ends.","While rendering a batch, use left and right to switch between finished images and the live preview as they become available."],items:[["Previous / next History item","\u2191"," ","\u2193"],["Previous / next batch image","\u2190"," ","\u2192"]]},stage:{name:"Image stage",before:"Click the image or tab to the stage first.",items:[["Open or edit mask","M"],["Before / After","C"],["Download image","D"],["Download batch individually","Shift + D"],["Exit comparison","Esc"],["Close the mobile image viewer","Esc"]]},mask:{name:"Mask editor",items:[["Brush (Restore) / Eraser / Fill","B"," ","E"," ","F"],["Select color / Hand","I"," ","H"],["Temporarily pan","Hold Space"],["Zoom in / out / reset","+"," or ","="," / ","\u2212"," / ","0"],["Undo stroke","ctrl:Z"],["Redo stroke","ctrl:Shift + Z"," or ","ctrl:Y"],["Background mask preview","V"],["Exit tool without applying","Esc"]]}};function ah({value:l}){return l.startsWith("ctrl:")?j.default.createElement("kbd",{"data-platform-key":l.slice(5)},"Ctrl + ",l.slice(5)):l.startsWith("alt:")?j.default.createElement("kbd",{"data-alt-key":l.slice(4)},"Alt + ",l.slice(4)):l.trim()===l?j.default.createElement("kbd",null,l):l}function Ss(){return j.default.createElement(j.default.Fragment,null,j.default.createElement(Xl,{title:"Keyboard shortcuts",id:"shortcut-heading",className:"shortcut-heading",actions:j.default.createElement("form",{method:"dialog"},j.default.createElement(Ia,{id:"shortcut-close",type:"submit",label:"Close keyboard shortcuts",autoFocus:!0}))}),j.default.createElement("div",{className:"shortcut-groups ds-dialog-body"},Object.entries(th).map(([l,{name:t,before:a,after:e,items:n}])=>j.default.createElement("section",{key:l,"aria-labelledby":"shortcuts-"+l},j.default.createElement("h3",{id:"shortcuts-"+l},t),a&&j.default.createElement("p",null,a),j.default.createElement("dl",null,n.map(([u,...i])=>j.default.createElement("div",{key:u},j.default.createElement("dt",null,u),j.default.createElement("dd",null,i.map((c,f)=>j.default.createElement(ah,{key:f,value:c})))))),e?.map(u=>j.default.createElement("p",{key:u},u))))))}function zs(){return j.default.createElement(j.default.Fragment,null,j.default.createElement(Xl,{id:"bg-asset-title",title:"Choose replacement image",close:{id:"bg-asset-close"}}),j.default.createElement("div",{className:"ds-dialog-body"},j.default.createElement(Pa,{id:"bg-asset-search",placeholder:"Search images","aria-label":"Search Library images"}),j.default.createElement("div",{id:"bg-asset-grid"}),j.default.createElement("div",{id:"bg-asset-feedback",className:"ds-feedback-host"}),j.default.createElement("div",{id:"bg-asset-status",role:"status"})))}function As({choices:l,busy:t,onSelect:a}){return l.map(({id:e,name:n,url:u})=>j.default.createElement(Ra,{key:e,name:n,src:u,disabled:t,onClick:()=>a(e)}))}var g=El(zl());function le({name:l,width:t}){return g.default.createElement(R,{name:l,width:t})}function Ms(){return g.default.createElement(g.default.Fragment,null,g.default.createElement("span",{className:"mask-control",id:"mask-control",hidden:!0},g.default.createElement(E,{id:"tool-brush",title:"Paint a mask on the source image",label:"Paint mask"},g.default.createElement("span",{id:"mask-button-label"},"Mask"),g.default.createElement(le,{name:"brush",width:19}))),g.default.createElement(E,{id:"tool-correct-cutout",hidden:!0},"Correct cutout"),g.default.createElement("span",{id:"mask-reference-hint",hidden:!0},"The mask applies only to the source image."),g.default.createElement("div",{id:"edit-variant-actions",role:"group","aria-label":"Last layer edit",hidden:!0},g.default.createElement(E,{id:"variant-compare"},"Compare edit"),g.default.createElement(E,{id:"variant-keep",title:"Keep the original as a hidden layer and put this edit on a new layer"},"Keep as new layer")),g.default.createElement("span",{id:"mask-status",hidden:!0},"Selection active"),g.default.createElement(E,{id:"mask-review-toggle","aria-pressed":"false",hidden:!0},"Show overlay"),g.default.createElement(E,{id:"return-live",hidden:!0},"Live preview"),g.default.createElement(E,{id:"tool-clear-mask",hidden:!0,title:"Clear mask",label:"Clear mask"},g.default.createElement(le,{name:"erase",width:19}),"Clear"),g.default.createElement(E,{id:"split-toggle","aria-pressed":"false",title:"Compare before and after",hidden:!0},"Before / After"))}function Ea({id:l,label:t,value:a,min:e,max:n,step:u,suffix:i="",wrapper:c,associate:f=!0,...d}){return g.default.createElement("label",{id:c,...d},t," ",g.default.createElement("input",{id:l,type:"range",min:e,max:n,step:u,defaultValue:a}),g.default.createElement("output",{htmlFor:f?l:void 0,id:l+"-value"},a+i))}function Na({mode:l,children:t,title:a}){return g.default.createElement(E,{"data-mask-tool":l,"aria-pressed":l==="brush",title:a},t)}function eh(){return g.default.createElement("div",{id:"sam-controls",hidden:!0},g.default.createElement(E,{id:"sam-positive","aria-pressed":"true"},"+ Include"),g.default.createElement(E,{id:"sam-negative","aria-pressed":"false"},"\u2212 Exclude"),g.default.createElement(E,{id:"sam-operation","aria-pressed":"false",title:"Toggle adding or subtracting a selected region"},"Add"),g.default.createElement(E,{id:"sam-new",title:"Finish refining this region and select another"},"New region"),g.default.createElement(Ea,{id:"sam-grow",label:"Grow",min:-32,max:32,step:1,value:0,suffix:" px",associate:!1}),g.default.createElement(Ea,{id:"sam-smooth",label:"Smooth",min:0,max:12,step:1,value:0,associate:!1}),g.default.createElement("output",{id:"sam-status","aria-live":"polite"},"Click a color region"))}function Ns(){return g.default.createElement(g.default.Fragment,null,g.default.createElement(Na,{mode:"brush"},"Brush"),g.default.createElement(Na,{mode:"object",title:"Select a connected region of similar color"},"Smart Selection"),g.default.createElement(Na,{mode:"box",title:"Select a region by color within a box"},"Box selection"),g.default.createElement(eh,null),g.default.createElement(Na,{mode:"eraser"},"Eraser"),g.default.createElement(Na,{mode:"fill",title:"Select a connected area of similar color"},"Fill"),g.default.createElement(Na,{mode:"color",title:"Select similar colors throughout the image"},"Select color"),g.default.createElement(Ea,{id:"mask-size",label:"Size",min:4,max:250,value:24,wrapper:"mask-size-control"}),g.default.createElement(E,{id:"mask-shape",title:"Switch between round and square brush tips"},"Round"),g.default.createElement(Ea,{id:"bg-brush-hardness",label:"Hardness",min:0,max:100,value:80,suffix:"%",wrapper:"bg-brush-hardness-control",associate:!1,hidden:!0}),g.default.createElement(Ea,{id:"mask-tolerance",label:"Tolerance",min:0,max:100,value:20,suffix:"%",wrapper:"mask-tolerance-control",hidden:!0}),g.default.createElement(Ea,{id:"mask-feather",label:"Feather",min:0,max:64,step:1,value:8,suffix:" px",wrapper:"mask-feather-control",title:"Soft transition radius in source-image pixels"}),g.default.createElement(Ea,{id:"mask-overlay",label:"Overlay",min:10,max:90,value:52,suffix:"%"}),g.default.createElement(E,{id:"mask-undo",label:"Undo",title:"Undo (Ctrl or Cmd + Z)"},g.default.createElement(le,{name:"undo"})),g.default.createElement(E,{id:"mask-redo",label:"Redo",title:"Redo (Ctrl or Cmd + Shift + Z)"},g.default.createElement(le,{name:"redo"})),g.default.createElement(E,{id:"bg-mask-preview","aria-pressed":"false",hidden:!0},"Mask preview"),g.default.createElement(E,{id:"bg-mask-cancel",hidden:!0},"Cancel"),g.default.createElement(E,{id:"mask-invert"},"Invert"),g.default.createElement(E,{id:"mask-clear"},"Clear"),g.default.createElement("span",{className:"mask-zoom-controls",role:"group","aria-label":"Mask zoom"},g.default.createElement(E,{id:"mask-zoom-out",label:"Zoom out"},"\u2212"),g.default.createElement(E,{id:"mask-zoom-reset",title:"Reset zoom"},"100%"),g.default.createElement(E,{id:"mask-zoom-in",label:"Zoom in"},"+"),g.default.createElement(Na,{mode:"pan",title:"Drag to pan the zoomed image"},"Hand")))}var nh=[["select","Select","Select and transform (V)","select"],["crop","Crop","Crop the whole canvas","crop"],["expand","Expand","Generative expand","expand"],["mask","Mask","Select an edit area","mask"]];function Et({label:l,glyph:t,width:a,...e}){return g.default.createElement(E,{...e},g.default.createElement(R,{name:t,width:a}),g.default.createElement("span",null,l))}function Es(){return g.default.createElement(g.default.Fragment,null,g.default.createElement("span",{className:"editor-bar-label"},"Edit"),nh.map(([l,t,a,e])=>g.default.createElement(Et,{key:l,"data-editor-mode":l,"aria-pressed":l==="select",label:t,title:a,"aria-label":l==="crop"?"Crop canvas":void 0,glyph:e})),g.default.createElement("div",{id:"editor-ai-group",role:"group","aria-label":"AI image operations"},g.default.createElement(Et,{id:"mode-background","aria-label":"Background","aria-pressed":"false",hidden:!0,label:"Background",title:"Edit background of the selected layer",width:19,glyph:"background"}),g.default.createElement(Et,{id:"mode-upscale","aria-pressed":"false",hidden:!0,label:"Upscale",title:"Resize the selected layer with CPU resampling",width:19,glyph:"upscale"})),g.default.createElement(Et,{id:"studio-more-tools",label:"More","aria-label":"More tools","aria-haspopup":"menu","aria-controls":"studio-tools-menu","aria-expanded":"false",glyph:"more"}),g.default.createElement("div",{id:"studio-tools-menu",className:"ds-popup","data-popup":"menu",role:"menu","aria-label":"More editing tools",popover:"auto"}))}function vt({glyph:l,label:t,children:a,...e}){return g.default.createElement(E,{...e,label:t,title:t},a,g.default.createElement(R,{name:l}))}function Ts(){return g.default.createElement(g.default.Fragment,null,g.default.createElement("div",{className:"editor-nav-left"},g.default.createElement("span",{id:"editor-tool-target",className:"editor-nav-format",hidden:!0}),g.default.createElement("span",{id:"editor-image-format",className:"editor-nav-format"}),g.default.createElement("span",{id:"editor-image-dimensions",className:"editor-nav-dimensions"}),g.default.createElement("span",{id:"editor-image-bytes",className:"editor-nav-bytes"})),g.default.createElement("div",{className:"editor-nav-right"},g.default.createElement(vt,{id:"editor-hand","aria-pressed":"false","aria-label":"Hand",label:"Pan canvas",glyph:"hand"}),g.default.createElement(vt,{id:"editor-fit",label:"Fit canvas to view",glyph:"fit"}),g.default.createElement(vt,{id:"editor-zoom-level",label:"Zoom presets",popoverTarget:"editor-zoom-menu",glyph:"chevron"},g.default.createElement("span",null,"100%")),g.default.createElement(vt,{id:"editor-zoom-out",label:"Zoom out",glyph:"zoomOut"}),g.default.createElement("input",{type:"range",id:"editor-zoom-slider","aria-label":"Image zoom",min:0,max:1e3,step:1,defaultValue:0}),g.default.createElement(vt,{id:"editor-zoom-in",label:"Zoom in",glyph:"zoomIn"}),g.default.createElement("span",{className:"editor-nav-separator"}),g.default.createElement(vt,{id:"editor-fullscreen",label:"Fullscreen canvas","aria-pressed":"false",glyph:"fullscreen"})))}function Os(){return g.default.createElement(g.default.Fragment,null,g.default.createElement(Et,{id:"project-start",title:"Start a new project","aria-label":"New project",label:"New project",glyph:"plus"}),g.default.createElement("div",{id:"workspace-history-actions",role:"group","aria-label":"Document history"},g.default.createElement(E,{id:"layer-undo",label:"Undo layer edit",title:"Undo layer edit (Ctrl+Z)",disabled:!0},g.default.createElement(le,{name:"undo",width:16})),g.default.createElement(E,{id:"layer-redo",label:"Redo layer edit",title:"Redo layer edit (Ctrl+Shift+Z)",disabled:!0},g.default.createElement(le,{name:"redo",width:16})),g.default.createElement(E,{id:"project-revert",label:"Reset selected layer",title:"Reset selected layer",disabled:!0},g.default.createElement(le,{name:"revert",width:16}))),g.default.createElement("div",{id:"move-top-controls",role:"group","aria-label":"Select tool options",hidden:!0},g.default.createElement(vt,{id:"move-auto-button",label:"Auto-select layer","aria-pressed":"true",glyph:"auto"}),g.default.createElement(vt,{id:"move-transform-button",label:"Show transform controls","aria-pressed":"true",glyph:"transform"}),g.default.createElement(vt,{id:"move-align-button",label:"Align layer","aria-haspopup":"menu","aria-expanded":"false",glyph:"align"}),g.default.createElement(vt,{id:"move-snap-button",label:"Snap to canvas and layers","aria-pressed":"true",glyph:"snap"})),g.default.createElement("div",{id:"workspace-bar-spacer"}),g.default.createElement(E,{id:"project-save",variant:"primary",label:"Save project",title:"Save project"},g.default.createElement(R,{name:"save"}),g.default.createElement("span",{className:"save-project-full"},"Save project"),g.default.createElement("span",{className:"save-project-short"},"Save")),g.default.createElement(Et,{id:"project-pause",label:"Save & close","aria-label":"Save and close project",title:"Save and return to Home",glyph:"exit"}),g.default.createElement(Et,{id:"open-workspace-inspector",label:"Assets & Layers",glyph:"layers",popoverTarget:"studio-history","aria-controls":"studio-history","aria-expanded":"false"}),g.default.createElement(Et,{id:"studio-output-button",label:"Output","aria-label":"Image output",title:"Save or export an image","aria-haspopup":"menu","aria-expanded":"false","aria-controls":"studio-output-menu",hidden:!0,glyph:"download"}),g.default.createElement("div",{id:"studio-output-menu",className:"ds-popup","data-popup":"menu",role:"menu","aria-label":"Image output",popover:"auto"}),g.default.createElement("div",{id:"workspace-export-actions",role:"group","aria-label":"Save and export images"},g.default.createElement(vt,{id:"save-current-asset",label:"Save image to Library",hidden:!0,glyph:"bookmark"},g.default.createElement("span",null,"Save to Library")),g.default.createElement("a",{id:"download-result",href:"","aria-label":"Export canvas",title:"Export canvas",hidden:!0},g.default.createElement(R,{name:"download"}),g.default.createElement("span",null,"Export PNG")),g.default.createElement("a",{id:"download-batch",title:"Download all batch images individually",hidden:!0},"Download batch")),g.default.createElement(E,{id:"project-workspace-more",label:"Project actions","aria-haspopup":"menu","aria-expanded":"false",title:"Project actions"},g.default.createElement(R,{name:"more"})),g.default.createElement(E,{id:"project-canvas-info",title:"Resize canvas",label:"Resize canvas",hidden:!0}))}function Cs(){return g.default.createElement(g.default.Fragment,null,g.default.createElement("span",{className:"operation-spinner","aria-hidden":"true"}),g.default.createElement("span",{className:"operation-copy"},g.default.createElement("span",{id:"stage-operation-phase"}),g.default.createElement("span",{id:"stage-operation-detail"})),g.default.createElement("progress",{id:"stage-operation-progress","aria-label":"Sampling progress",hidden:!0}),g.default.createElement(E,{id:"stage-operation-cancel",className:"icon-button",hidden:!0},"Cancel"),g.default.createElement("details",{className:"operation-details"},g.default.createElement("summary",{"aria-label":"Processing details"},"Details"),g.default.createElement("span",{id:"stage-operation-time"})))}var X=El(zl());function xs({title:l,message:t,initial:a,action:e,secondary:n,onConfirm:u,onCancel:i}){let c=a!==null,[f,d]=(0,X.useState)(a??"");return X.default.createElement("form",{id:"asset-dialog-form",onSubmit:y=>{y.preventDefault();let S=f.trim();(!c||S)&&u(c?S:!0)}},X.default.createElement(Xl,{title:l,id:"asset-dialog-title",description:t,descriptionId:"asset-dialog-message"}),c&&X.default.createElement("div",{className:"ds-dialog-body"},X.default.createElement("input",{className:"ds-field",id:"asset-dialog-name",maxLength:120,"aria-label":l.toLowerCase().includes("project")?"Project name":l.toLowerCase().includes("album")?"Album name":"Image name",required:!0,value:f,onChange:y=>d(y.target.value)})),X.default.createElement(Nt,{className:"asset-dialog-actions",as:"div"},X.default.createElement(cl,{id:"asset-dialog-cancel",onClick:i},"Cancel"),n&&X.default.createElement(cl,{id:"asset-dialog-secondary",variant:"danger",onClick:()=>u("discard")},n),X.default.createElement(cl,{variant:["Delete","Discard","Revert"].includes(e)?"danger":"primary",type:"submit",id:"asset-dialog-submit",disabled:c&&!f.trim()},e)))}function Ds(){return X.default.createElement(X.default.Fragment,null,X.default.createElement(Xl,{className:"project-library-head",id:"project-library-title",title:"Choose project assets",descriptionId:"project-library-description",description:"Check images to add them. Uncheck to remove them from this project only.",close:{id:"project-library-close",className:"project-library-button",label:"Close Library picker"}}),X.default.createElement("div",{className:"project-library-body ds-dialog-body",id:"project-library-scroll"},X.default.createElement("div",{className:"project-library-tools"},X.default.createElement(Pa,{id:"project-library-search","aria-label":"Search Library images",placeholder:"Search images"})),X.default.createElement("p",{id:"project-library-message",role:"status"}),X.default.createElement("div",{id:"project-library-grid","aria-label":"Library images"}),X.default.createElement("div",{id:"project-library-feedback",className:"ds-feedback-host"}),X.default.createElement(cl,{id:"project-library-more",hidden:!0},"Show more")),X.default.createElement(Nt,{className:"project-library-foot",status:X.default.createElement("p",{id:"project-library-count","aria-live":"polite"},"0 selected")},X.default.createElement(cl,{id:"project-library-cancel"},"Cancel"),X.default.createElement(cl,{id:"project-library-add",variant:"primary",disabled:!0},"Apply changes")))}function Bs({name:l,before:t,after:a,onClose:e}){return X.default.createElement(X.default.Fragment,null,X.default.createElement(Xl,{title:"Compare layer edit",id:"variant-compare-title",description:l,close:{label:"Close comparison",onClick:e}}),X.default.createElement("div",{className:"ds-dialog-body variant-comparison"},[["Before",t],["After",a]].map(([n,u])=>X.default.createElement("figure",{key:n},X.default.createElement("figcaption",null,n),X.default.createElement("img",{src:u,alt:n+" edit"})))),X.default.createElement(Nt,null,X.default.createElement(cl,{onClick:e},"Done")))}var pt=El(zl());var _s={album:"folder",delete:"trash",preview:"eye",up:"arrow",restore:"history",spark:"render",add:"plus",reference:"layers","transform-reset":"transform",mask:"mask","mask-toggle":"eye","mask-invert":"mask","mask-remove":"trash"},uh={"Align left":"alignLeft","Align horizontal center":"alignCenter","Align right":"alignRight","Align top":"alignTop","Align vertical center":"alignMiddle","Align bottom":"alignBottom",Unlocked:"unlock","Lock position":"positionLock","Lock all":"lock"};function ih({kind:l}){if(!l)return null;let t=_s[l]||l;return pt.default.createElement(R,{name:t,width:18},!we(t)&&pt.default.createElement("path",{d:l}))}function ch({markup:l}){return pt.default.createElement("svg",{width:"18",height:"18",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true",dangerouslySetInnerHTML:{__html:l}})}function Zi(l){l.dataset.menuNavigation||(l.dataset.menuNavigation="true",l.addEventListener("keydown",t=>{if(t.target.closest("select,input,textarea"))return;let a=l.hasAttribute("data-align-grid"),e=[...l.querySelectorAll(".ds-menu-item:not(:disabled)")];if(!e.length||!["ArrowUp","ArrowDown","Home","End",...a?["ArrowLeft","ArrowRight"]:[]].includes(t.key))return;let n=e.indexOf(document.activeElement),u=t.key==="ArrowUp"?a?-3:-1:t.key==="ArrowDown"?a?3:1:t.key==="ArrowLeft"?-1:1,i=t.key==="Home"?0:t.key==="End"?e.length-1:n<0?u<0?e.length-1:0:(n+u+e.length)%e.length;t.preventDefault(),t.stopImmediatePropagation(),e[i]?.focus({preventScroll:!0})},!0))}function Us({items:l,variant:t,onClose:a}){return l.map(({icon:e,markup:n,key:u,label:i,action:c,danger:f,checked:d,selected:y,separated:S,multiple:v,disabled:p,field:M})=>{if(M)return pt.default.createElement("label",{key:u,className:"ds-menu-field"},i,pt.default.createElement("select",{"aria-label":M.ariaLabel,defaultValue:M.value,disabled:p,onChange:s=>M.change(s.target.value)},M.options.map(([s,h])=>pt.default.createElement("option",{value:s,key:s},h))));let T=e||(we(_s[u]||u)?u:t==="matrix"||t==="layer"?uh[i]:void 0),Y=t==="asset",r=Y?["asset-menu-item",y?"is-favorite":"",S?"asset-menu-separated":""].filter(Boolean).join(" "):f?"project-danger":void 0;return pt.default.createElement(Pn,{key:u||i,"data-action":u,title:t==="matrix"?i:void 0,"aria-label":t==="matrix"?i:void 0,className:r,role:d===void 0?"menuitem":v?"menuitemcheckbox":"menuitemradio","aria-checked":d,"data-separated":S&&!Y?"":void 0,"data-danger":f?"":void 0,icon:T?pt.default.createElement(ih,{kind:T}):n&&pt.default.createElement(ch,{markup:n}),selected:d,disabled:p,onClick:()=>{a(),c()}},i)})}var Ta=El(zl());function Hs({entries:l,onCancel:t}){return l.map(({id:a,title:e,mode:n,progress:u,tile:i,running:c,disabled:f,action:d})=>Ta.default.createElement("li",{className:"queue-job",key:a},Ta.default.createElement("span",{className:"queue-tile batch-pending"+(c?" is-running":""),"aria-hidden":"true"},i),Ta.default.createElement("div",null,Ta.default.createElement("strong",{title:e},e),Ta.default.createElement("small",{title:n+" \xB7 "+u},u),Ta.default.createElement("button",{type:"button","data-queue-job":a,"aria-label":d+" "+e,disabled:f,onClick:()=>t(a)},d))))}var sl=El(zl());function fh({promise:l}){let[t,a]=(0,sl.useState)(null);return(0,sl.useEffect)(()=>{let e=!0;return a(null),Promise.resolve(l).then(n=>{e&&a(n||null)},()=>{}),()=>{e=!1}},[l]),sl.default.createElement("img",{alt:"",src:t||void 0})}function Vi({kind:l}){return sl.default.createElement("svg",{viewBox:"0 0 24 24",width:"16",height:"16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},{batch:sl.default.createElement(sl.default.Fragment,null,sl.default.createElement("rect",{x:"6",y:"3",width:"15",height:"15",rx:"2"}),sl.default.createElement("path",{d:"M3 7v12a2 2 0 0 0 2 2h12"})),save:sl.default.createElement("path",{d:"M5 4h14v16l-7-5-7 5z"}),delete:sl.default.createElement("path",{d:"M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v5m4-5v5"})}[l])}function js({entries:l,ops:t}){return l.map(({id:a,result:e,label:n,removeLabel:u})=>sl.default.createElement("div",{className:"history-card",key:a},sl.default.createElement("button",{type:"button",className:"history-chip",title:n,"aria-label":n,onClick:()=>t.select(e)},sl.default.createElement(fh,{promise:e.thumbnail}),e.batch&&sl.default.createElement("span",{className:"history-stack","aria-hidden":"true"},sl.default.createElement(Vi,{kind:"batch"}))),sl.default.createElement("button",{type:"button",className:"history-asset-save",title:"Save as asset","aria-label":"Save as asset",onClick:i=>{t.save(e,i.currentTarget)}},sl.default.createElement(Vi,{kind:"save"})),e.historyId&&sl.default.createElement("button",{type:"button",className:"history-remove",title:u,"aria-label":u,onClick:i=>{t.remove(e,i.currentTarget)}},sl.default.createElement(Vi,{kind:"delete"}))))}var el=El(zl());function qs(){return el.default.createElement(el.default.Fragment,null,el.default.createElement("button",{type:"button",className:"input-slot"},el.default.createElement("img",{alt:"",draggable:!1,hidden:!0})),el.default.createElement("button",{type:"button",className:"layer-mask-thumbnail",hidden:!0},el.default.createElement("img",{alt:"",draggable:!1})),el.default.createElement("button",{type:"button",className:"empty-layer-thumb layer-upload-box","aria-label":"Upload image"},el.default.createElement(R,{name:"addImage",width:24})),el.default.createElement("span",{className:"tile-tag layer-name",tabIndex:0,title:"Double-click to rename"}),el.default.createElement("div",{className:"layer-meta"},el.default.createElement("span",{className:"layer-role"}),el.default.createElement("span",{className:"layer-dimensions"})),el.default.createElement("button",{className:"input-remove",type:"button","aria-label":"Remove layer"},el.default.createElement(R,{name:"close",width:12})),el.default.createElement("button",{type:"button",className:"layer-lock"}),el.default.createElement("button",{type:"button",className:"layer-visibility"}),el.default.createElement("label",{className:"layer-opacity"},el.default.createElement("span",{className:"layer-opacity-label"},"Opacity"),el.default.createElement("input",{type:"range",min:"0",max:"100",step:"1",defaultValue:100,title:"Layer preview opacity"}),el.default.createElement("output",null,"100%")),el.default.createElement("button",{type:"button",className:"layer-actions","aria-label":"Layer actions",title:"Layer actions","aria-haspopup":"menu","aria-controls":"layer-action-menu","aria-expanded":"false"},el.default.createElement(R,{name:"more",width:17})),el.default.createElement("button",{className:"layer-drag-handle",type:"button",title:"Drag to reorder \xB7 Alt + \u2191 / \u2193","aria-label":"Reorder layer"},el.default.createElement(R,{name:"grip",width:16,height:18})))}var jl=El(zl());var Ys={search:"m21 21-4-4M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",error:"M12 8v5m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",empty:"M4 5h16v14H4zM4 15h5l1 2h4l1-2h5"};function Tt({title:l,hint:t,kind:a="empty",compact:e,className:n,action:u,announce:i=!1}){return jl.default.createElement("div",{className:["ds-feedback",n].filter(Boolean).join(" "),"data-feedback":a,"data-compact":e||void 0},jl.default.createElement("div",{className:"ds-feedback-copy",role:i?"status":void 0},jl.default.createElement("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.6",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},jl.default.createElement("path",{d:Ys[a]||Ys.empty})),jl.default.createElement("h3",null,l),t&&jl.default.createElement("p",null,t)),u&&jl.default.createElement(cl,{id:u.id,onClick:u.run},u.label))}function lu({label:l,compact:t}){return jl.default.createElement("div",{className:"ds-feedback-loading","data-feedback":"loading","data-compact":t||void 0},jl.default.createElement("p",{role:"status"},l),jl.default.createElement("div",{className:"ds-feedback-skeleton","aria-hidden":"true"},jl.default.createElement("span",null),jl.default.createElement("span",null),jl.default.createElement("span",null)))}var C=El(zl()),oh={more:C.default.createElement(C.default.Fragment,null,C.default.createElement("circle",{cx:"5",cy:"12",r:"1",fill:"currentColor"}),C.default.createElement("circle",{cx:"12",cy:"12",r:"1",fill:"currentColor"}),C.default.createElement("circle",{cx:"19",cy:"12",r:"1",fill:"currentColor"})),favorite:C.default.createElement("path",{d:"M20.8 8.5c0-2.6-2-4.4-4.5-4.4-1.8 0-3.3 1-4.3 2.5-1-1.5-2.5-2.5-4.3-2.5-2.6 0-4.5 1.8-4.5 4.4 0 4.3 4.5 7.8 8.8 11.2 4.3-3.4 8.8-6.9 8.8-11.2Z"}),album:C.default.createElement(C.default.Fragment,null,C.default.createElement("rect",{x:"3",y:"5",width:"18",height:"14",rx:"2"}),C.default.createElement("path",{d:"M12 8v8m-4-4h8"})),check:C.default.createElement("path",{d:"m5 12 4 4L19 6"})};function We({kind:l}){return C.default.createElement("svg",{width:"18",height:"18",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},oh[l])}function Je({kind:l,label:t,className:a,...e}){return C.default.createElement("button",{type:"button",className:"asset-icon-button "+a,title:t,"aria-label":t,...e},C.default.createElement(We,{kind:l}))}function Gs({assets:l,empty:t,ops:a,busy:e,selecting:n}){return l.length?l.map(u=>C.default.createElement(sh,{key:u.id,asset:u,ops:a,selecting:n,busy:e})):C.default.createElement(Tt,{className:"asset-empty",...t,action:t.action||(t.add?{label:"Add images",run:a.albumPicker}:null)})}function sh({asset:l,ops:t,busy:a,selecting:e}){let n=(0,C.useRef)(null),[u,i]=(0,C.useState)(!1),{id:c,name:f,kind:d,filename:y,width:S,height:v,bytes:p,url:M,favorite:T,selected:Y}=l,r=Math.max(.28,Math.min(5,S/v||1)),s=()=>e?t.select(c):t.view(c);return C.default.createElement("article",{className:"library-asset-card","data-asset-id":c,"data-selected":Y?"":void 0,"data-aspect":r,style:{aspectRatio:r},onClick:h=>{h.target.closest("button,a")||s()}},C.default.createElement("img",{src:M,alt:f,width:S,height:v,loading:"lazy",decoding:"async",tabIndex:0,role:"button","aria-label":"View "+f,onKeyDown:h=>{(h.key==="Enter"||h.key===" ")&&(h.preventDefault(),h.stopPropagation(),s())}}),C.default.createElement("div",{className:"library-asset-actions"},C.default.createElement(Je,{kind:"favorite",label:T?"Remove from favorites":"Add to favorites",className:"asset-favorite-toggle","aria-pressed":T,disabled:a||u,onClick:async()=>{if(!(a||u)){i(!0);try{await t.favorite(c)}finally{i(!1)}}}}),C.default.createElement(Je,{kind:"album",label:"Add to album",className:"asset-album-toggle",disabled:a,onClick:()=>t.album(c)}),C.default.createElement(Je,{kind:"more",label:"More actions",className:"asset-more",ref:n,"aria-haspopup":"menu","aria-expanded":"false","aria-controls":"asset-more-menu",disabled:a,onClick:()=>t.menu(c,n.current)})),C.default.createElement("div",{className:"asset-info"},C.default.createElement("h3",{title:y||f},f),C.default.createElement("p",null,(d==="saved"?"Saved":d==="upload"?"Upload":"Output")+" \xB7 "+S+" \xD7 "+v+" \xB7 "+Rn(p))),C.default.createElement(Je,{kind:"check",label:"Select "+f,className:"asset-select-check","aria-pressed":Y,disabled:a,onClick:()=>t.select(c)}),T&&C.default.createElement("span",{className:"asset-favorite-mark",title:"Favorite","aria-label":"Favorite"},C.default.createElement(We,{kind:"favorite"})))}function Ls({covers:l,small:t=!1}){return C.default.createElement("div",{className:"album-art"+(t?" album-art-small":""),"data-covers":l.length},l.length?l.map(a=>C.default.createElement("img",{key:a,src:a,alt:"",loading:"lazy",decoding:"async"})):C.default.createElement(We,{kind:"album"}),!t&&l.length>0&&Array.from({length:3-l.length},(a,e)=>C.default.createElement("span",{key:"fill"+e,className:"album-art-placeholder","aria-hidden":"true"})))}function rh({album:l,open:t,menu:a}){let e=(0,C.useRef)(null);return C.default.createElement("article",{className:"album-board","data-album-id":l.id},C.default.createElement("button",{type:"button",className:"album-board-open","aria-label":"Open album "+l.name,onClick:()=>t(l.id)},C.default.createElement(Ls,{covers:l.covers}),C.default.createElement("h3",null,l.name),C.default.createElement("p",null,l.count," ",l.count===1?"image":"images")),C.default.createElement(Je,{kind:"more",label:"Album options",className:"album-board-more",ref:e,"aria-haspopup":"menu","aria-expanded":"false",onClick:()=>a(l.id,e.current)}))}function Zs({albums:l,ops:t}){return C.default.createElement(C.default.Fragment,null,l.map(a=>C.default.createElement(rh,{key:a.id,album:a,open:t.open,menu:t.menu})),C.default.createElement("button",{type:"button",className:"album-board-create",onClick:t.create},C.default.createElement(We,{kind:"album"}),C.default.createElement("span",null,"Create album")))}function Vs({albums:l,empty:t,toggle:a}){return l.length?l.map(e=>C.default.createElement("button",{type:"button",className:"album-picker-row","data-album-id":e.id,key:e.id,"aria-pressed":e.selected,disabled:e.already,onClick:()=>a(e.id)},C.default.createElement(Ls,{covers:e.covers,small:!0}),C.default.createElement("div",null,C.default.createElement("strong",null,e.name),C.default.createElement("small",null,e.already?"Already added":e.count+" images")),C.default.createElement("span",{className:"album-check","aria-hidden":"true"},C.default.createElement(We,{kind:"check"})))):C.default.createElement(Tt,{compact:!0,className:"album-picker-empty",title:t})}function Qs({items:l,empty:t,toggle:a}){return l.length?l.map(e=>C.default.createElement(Ra,{key:e.id,className:"album-image-choice","data-asset-id":e.id,"aria-label":"Select "+e.name,name:e.name,src:e.url,selected:e.selected,onClick:()=>a(e.id)})):C.default.createElement(Tt,{compact:!0,title:t})}var q=El(zl()),dh={folder:q.default.createElement("path",{d:"M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"}),more:q.default.createElement(q.default.Fragment,null,q.default.createElement("circle",{cx:"5",cy:"12",r:"1"}),q.default.createElement("circle",{cx:"12",cy:"12",r:"1"}),q.default.createElement("circle",{cx:"19",cy:"12",r:"1"})),add:q.default.createElement("path",{d:"M12 5v14M5 12h14"}),trash:q.default.createElement("path",{d:"M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"})};function Xs({name:l}){return q.default.createElement("svg",{viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},dh[l])}function ks({mode:l,records:t=[],empty:a,trash:e,ops:n,notice:u}){if(l==="loading")return q.default.createElement(lu,{label:"Loading projects\u2026"});if(l==="reset")return null;let i=u?q.default.createElement(Tt,{...u}):null;return t.length?q.default.createElement(q.default.Fragment,null,i,t.map(c=>q.default.createElement(mh,{key:c.id+":"+c.revision+":"+e,project:c,trash:e,ops:n}))):q.default.createElement(q.default.Fragment,null,i,q.default.createElement(Tt,{className:"project-no-results project-empty",...a,action:a.action||(a.create?{label:"New project",run:n.create}:null)}))}function mh({project:l,trash:t,ops:a}){let[e,n]=(0,q.useState)(null),[u,i]=(0,q.useState)(!1),[c,f]=(0,q.useState)(!1),d=(0,q.useRef)(null),y=l.name||"Untitled project",S=t?"trash":l.studio_workspace?"saved":"legacy",v=a.info;(0,q.useEffect)(()=>{if(t)return;let T=!0;return v(l).then(Y=>{T&&n(Y)}),()=>{T=!1}},[v,l.id,l.revision,t]);let p=a.date(l),M=e?.count;return q.default.createElement("article",{className:"library-project-card","data-project-id":l.id},q.default.createElement("button",{type:"button",className:"project-open","aria-label":(t?"Actions for ":l.studio_workspace?"Open ":"Preview ")+y,onClick:()=>t?a.menu(l,d.current):l.studio_workspace?a.open(l):a.preview(l)},q.default.createElement("div",{className:"project-art"+(u?" has-image":"")},q.default.createElement(Xs,{name:"folder"}),q.default.createElement("div",{className:"project-card-details"},q.default.createElement("div",{className:"project-name-row"},q.default.createElement("h3",{title:y},y)),q.default.createElement("div",{className:"project-card-meta"},q.default.createElement("p",null,M==null?p:M+(M===1?" layer \xB7 ":" layers \xB7 ")+p),q.default.createElement("span",{className:"project-format","data-format":S},t?"In Trash":l.studio_workspace?"Saved":"Older format")),!t&&!l.studio_workspace&&q.default.createElement("span",{className:"project-legacy-note"},"Preview only")),e?.thumb&&!c&&q.default.createElement("img",{alt:"",src:e.thumb,decoding:"async",loading:"lazy",onLoad:()=>i(!0),onError:()=>{i(!1),f(!0)}}))),q.default.createElement("button",{ref:d,type:"button",className:"project-card-more","aria-label":"Options for "+y,"aria-haspopup":"menu","aria-expanded":"false",onClick:()=>a.menu(l,d.current)},q.default.createElement(Xs,{name:"more"})))}var No=El(z0()),Bi=El($i()),Di=new WeakMap;function D(l,t){let a=Di.get(l);a||(a=(0,No.createRoot)(l),Di.set(l,a)),(0,Bi.flushSync)(()=>a.render(t))}function Xp({src:l}){return N.default.createElement("img",{src:l||void 0,hidden:!l,alt:"",draggable:!1,loading:"lazy",decoding:"async",onError:t=>t.currentTarget.setAttribute("data-unavailable",""),onLoad:t=>t.currentTarget.removeAttribute("data-unavailable")})}function kp({kind:l}){return N.default.createElement(R,{name:l,width:18})}function wp({asset:l,onToggle:t,busy:a}){let{id:e,name:n,original:u,selected:i,url:c}=l;return N.default.createElement(Ra,{className:"project-library-choice",name:n,src:c,"data-asset-id":e,"aria-label":n+(u?", current project asset":""),selected:i,"data-removing":u&&!i?"":void 0,disabled:a,onClick:()=>t(e)},N.default.createElement("span",{className:"project-library-added",hidden:!u},i?"In project":"Will remove"))}function Kp({asset:l,ops:t}){let{id:a,name:e,url:n,blocked:u,locked:i}=l,[c,f]=(0,N.useState)(null),d=(0,N.useRef)(null),y=(0,N.useRef)(null),S=(0,N.useRef)(null),v=(0,N.useRef)(null),p=(0,N.useRef)(!1);(0,N.useLayoutEffect)(()=>{t.wireDrop(y.current,a)},[a]),(0,N.useLayoutEffect)(()=>{c!==null&&!p.current&&document.activeElement!==d.current&&(d.current?.focus(),d.current?.select())},[c]);function M(){u||(p.current=!1,f(e))}function T(r,s){p.current||(p.current=!0,f(null),r&&t.rename(a,c),s&&requestAnimationFrame(()=>v.current?.focus({preventScroll:!0})))}function Y(r){c===null&&(r.preventDefault(),t.menu(a,S.current,r.type==="contextmenu"?r.nativeEvent:void 0))}return N.default.createElement("div",{ref:y,className:"input-tile","data-layer-id":a,"data-layer-role":"reference",onContextMenu:Y,onKeyDown:r=>{(r.key==="ContextMenu"||r.shiftKey&&r.key==="F10")&&Y(r)}},N.default.createElement("button",{ref:S,className:"input-slot",type:"button","aria-label":"Insert @"+e+" into prompt",title:"Insert @"+e+" into prompt",disabled:u,onClick:()=>t.mention(a)},N.default.createElement(Xp,{src:n})),c===null?N.default.createElement("button",{ref:v,className:"layer-name",type:"button",title:"Rename "+e,"aria-label":"Rename "+e,disabled:u,onClick:M,onKeyDown:r=>{r.key==="F2"&&(r.preventDefault(),M())}},e):N.default.createElement("input",{className:"layer-name","data-renaming":"",ref:d,"aria-label":"Rename "+e,value:c,maxLength:120,onChange:r=>f(r.target.value),onBlur:()=>T(!0,!1),onKeyDown:r=>{(r.key==="Enter"||r.key==="Escape")&&(r.preventDefault(),r.stopPropagation(),T(r.key==="Enter",!0))}}),N.default.createElement("button",{className:"input-remove",type:"button","aria-label":"Remove "+e+" from project",title:"Remove from project",disabled:u||i,onClick:()=>t.remove(a)},N.default.createElement(kp,{kind:"close"})))}var Mo=new Map;function Jp(l,t){if(!we(l))return"";let a=l+":"+t;if(!Mo.has(a)){let e=document.createElement("div"),n=(0,No.createRoot)(e);(0,Bi.flushSync)(()=>n.render(N.default.createElement(R,{name:l,width:t}))),Mo.set(a,e.innerHTML),n.unmount()}return Mo.get(a)}


function StudioSettingRow({id,title,value,options,onChange}){
  const react=N.default,e=react.createElement;
  const trigger=react.useRef(null),popup=react.useRef(null);
  const labelId=id+"-label",valueId=id+"-value",menuId=id+"-menu";
  const choices=()=>Array.from(popup.current.querySelectorAll("button:not(:disabled)"));
  const isOpen=()=>popup.current.matches(":popover-open");
  const close=restore=>{if(isOpen())popup.current.hidePopover();if(restore)trigger.current.focus({preventScroll:true})};
  const open=last=>{
    const button=trigger.current,menu=popup.current,rect=button.getBoundingClientRect();
    menu.style.width=Math.min(Math.max(rect.width,220),innerWidth-16)+"px";
    menu.style.left=Math.max(8,Math.min(rect.right-parseFloat(menu.style.width),innerWidth-8-parseFloat(menu.style.width)))+"px";
    menu.style.top=rect.bottom+5+"px";
    try{menu.showPopover({source:button})}catch{menu.showPopover()}
    const height=menu.getBoundingClientRect().height;
    if(rect.bottom+5+height>innerHeight-8)menu.style.top=Math.max(8,rect.top-height-5)+"px";
    const items=choices();
    (last?items.at(-1):items.find(x=>x.getAttribute("aria-checked")==="true")||items[0])?.focus({preventScroll:true});
  };
  react.useEffect(()=>{
    const resize=()=>{if(popup.current?.matches(":popover-open"))popup.current.hidePopover()};
    window.addEventListener("resize",resize);
    return()=>window.removeEventListener("resize",resize);
  },[]);
  const menuKeys=ev=>{
    if(ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();close(true);return}
    if(ev.key==="Tab"){close(true);return}
    if(!["ArrowDown","ArrowUp","Home","End"].includes(ev.key))return;
    ev.preventDefault();
    const items=choices(),i=items.indexOf(document.activeElement);
    const next=ev.key==="Home"?0:ev.key==="End"?items.length-1:(i+(ev.key==="ArrowDown"?1:-1)+items.length)%items.length;
    items[next]?.focus({preventScroll:true});
  };
  return e("div",{className:"studio-settings-row"},
    e("span",{className:"studio-settings-label",id:labelId},title),
    e(cl,{id,buttonRef:trigger,variant:"choice",className:"ds-field studio-settings-select",
      "aria-haspopup":"menu","aria-expanded":"false","aria-controls":menuId,"aria-labelledby":labelId+" "+valueId,
      onClick:()=>isOpen()?close(true):open(false),
      onKeyDown:ev=>{if(ev.key==="ArrowDown"||ev.key==="ArrowUp"){ev.preventDefault();if(!isOpen())open(ev.key==="ArrowUp")}}},
      e("span",{id:valueId},options.find(x=>x[0]===value)?.[1]||value),
      e(R,{name:"chevron",width:15})),
    e("div",{id:menuId,ref:popup,popover:"auto",role:"menu","aria-labelledby":labelId,
      className:"ds-popup studio-settings-options","data-popup":"menu",onKeyDown:menuKeys,
      onToggle:ev=>trigger.current?.setAttribute("aria-expanded",String(ev.currentTarget.matches(":popover-open")))},
      options.map(([key,text,disabled])=>e(Pn,{key,disabled:Boolean(disabled),role:"menuitemradio",
        tabIndex:-1,selected:value===key,"aria-checked":String(value===key),
        onClick:()=>{if(value!==key)onChange(key);close(true)}},text))));
}
function StudioGeminiKey({state,setState}){
  const r=N.default,e=r.createElement;
  const [mode,setMode]=r.useState(""),[key,setKey]=r.useState(""),[busy,setBusy]=r.useState(false),[notice,setNotice]=r.useState("");
  const input=r.useRef(null),manage=r.useRef(null),cancelRemove=r.useRef(null);
  const close=()=>{setMode("");setKey("");requestAnimationFrame(()=>manage.current?.focus())};
  const open=next=>{setNotice("");setKey("");setMode(next)};
  const escape=ev=>{if(ev.key==="Escape"&&!busy){ev.preventDefault();close()}};
  r.useEffect(()=>{if(mode==="save")input.current?.focus();if(mode==="remove")cancelRemove.current?.focus()},[mode]);
  const update=async action=>{
    setBusy(true);setNotice("");
    try{
      const res=await fetch("/local/settings/gemini-key",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(action==="save"?{action,key:key.trim()}:{action})});
      const body=await res.json();
      if(!res.ok){setNotice(body.error||"Could not update the API key.");return}
      setState(body);close();setNotice(action==="save"?"Key verified and saved.":"Gemini key removed.");
    }catch{setNotice("Could not reach Studio. Try again.")}
    finally{setBusy(false)}
  };
  return e(r.Fragment,null,
    e("div",{className:"studio-settings-row studio-key-row"},
      e("div",null,e("span",{className:"studio-settings-label"},"Gemini API key"),
        e("div",{id:"studio-key-status",className:"studio-key-caption"},
          !state?"Checking…":state.configured===undefined?"Status unavailable":(state.configured?"Configured":"Not configured")+(state.can_manage?"":" · Manage on WANDA"))),
      state?.can_manage&&e("div",{className:"studio-key-actions"},
        e(cl,{id:"studio-key-manage",buttonRef:manage,onClick:()=>open("save"),disabled:busy,"aria-expanded":mode==="save","aria-controls":"studio-key-form"},state.configured?"Replace":"Add key"),
        state.configured&&e(cl,{id:"studio-key-remove",variant:"plain",onClick:()=>open("remove"),disabled:busy,"aria-expanded":mode==="remove","aria-controls":"studio-key-form"},"Remove"))),
    e("div",{id:"studio-key-form",hidden:!mode&&!notice,className:"studio-key-form"},
      mode==="save"&&e("form",{onSubmit:ev=>{ev.preventDefault();if(!busy&&key.trim())update("save")},onKeyDown:escape},
        e("label",{htmlFor:"studio-key-input",className:"studio-settings-label"},"New Gemini API key"),
        e("input",{id:"studio-key-input",ref:input,className:"ds-field studio-key-input",type:"password",autoComplete:"new-password",autoCapitalize:"none",spellCheck:false,maxLength:200,required:true,disabled:busy,value:key,onChange:ev=>setKey(ev.target.value)}),
        e("div",{className:"studio-key-actions"},e(cl,{variant:"plain",disabled:busy,onClick:close},"Cancel"),
          e(cl,{id:"studio-key-save",variant:"primary",type:"submit",disabled:busy||!key.trim()},busy?"Testing…":"Save and test"))),
      mode==="remove"&&e("div",{onKeyDown:escape},e("p",{className:"studio-key-caption"},"Gemini will be unavailable until you add a new key."),
        e("div",{className:"studio-key-actions"},e(cl,{variant:"plain",buttonRef:cancelRemove,disabled:busy,onClick:close},"Cancel"),
          e(cl,{id:"studio-key-confirm-remove",variant:"destructive",disabled:busy,onClick:()=>update("remove")},busy?"Removing…":"Remove key"))),
      e("p",{id:"studio-key-notice",role:"status",className:"studio-key-caption"},notice)));
}

function StudioNetworkSettings(){
  const r=N.default,e=r.createElement;
  const [info,setInfo]=r.useState(null),[busy,setBusy]=r.useState(false),[error,setError]=r.useState("");
  const prevent=r.useRef(false),revision=r.useRef(0);
  r.useEffect(()=>{
    const control=new AbortController();
    const check=async()=>{
      if(prevent.current)return;
      const stamp=revision.current;
      try{
        const reply=await fetch("/local/settings/network",{signal:control.signal});
        if(reply.ok){const data=await reply.json();if(stamp===revision.current&&!prevent.current&&!control.signal.aborted)setInfo(data)}
      }catch{}
    };
    check();const timer=setInterval(check,2000);
    return()=>{control.abort();clearInterval(timer)};
  },[]);
  const update=async value=>{
    if(prevent.current||!info?.can_manage)return;
    prevent.current=true;revision.current++;setBusy(true);setError("");
    try{
      const res=await fetch("/local/settings/network",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled:value==="on"})});
      const next=await res.json();
      if(!res.ok){setError(next.error||"Could not update network access.");return}
      setInfo(next);
    }catch{setError("Could not reach Studio. Try again.")}
    finally{setBusy(false);prevent.current=false}
  };
  const value=info?.enabled?"on":"off";
  const detail=busy?"Saving…":!info?"Checking network settings…":!info.can_manage?"Change this setting on the Studio host.":
    info.url?info.url:info.status==="checking"?"Detecting your private network…":
    info.status==="no-private-lan"?"No eligible private network. Studio is only available on this computer.":
    info.status==="listen-failed"?"Sharing could not start. Studio is only available on this computer.":
    "Studio is only available on this computer.";
  return e("section",{className:"studio-settings-group","aria-labelledby":"settings-network"},
    e("h3",{id:"settings-network"},"Local network"),
    e("div",{className:"studio-settings-card"},info?.can_manage?
      e(StudioSettingRow,{id:"studio-settings-lan",title:"Allow access from my local network",value,
        options:[["off","Off",busy],["on","On",busy]],onChange:update}):
      e("div",{className:"studio-settings-row"},e("span",{className:"studio-settings-label"},"Allow access from my local network"),
        e("span",{className:"studio-key-caption"},info?(info.enabled?"On":"Off"):"Checking…"))),
    e("p",{id:"studio-network-status",className:"studio-settings-feedback",role:"status"},error||detail));
}

function StudioSettings(){
  const e=N.default.createElement;
  const [writer,setWriter]=N.default.useState(studioPromptProcessing);
  const [feedback,setFeedback]=N.default.useState("");
  const [geminiKey,setGeminiKey]=N.default.useState(null);
  const geminiReady=geminiKey?.configured===true;
  N.default.useEffect(()=>{
    const controller=new AbortController();
    fetch("/local/settings/gemini-key",{signal:controller.signal}).then(response=>response.ok?response.json():null)
      .then(info=>setGeminiKey(info||{})).catch(()=>{if(!controller.signal.aborted)setGeminiKey({})});
    return()=>controller.abort();
  },[]);
  const change=value=>{
    if(!["qwen","off","gemini-cloud"].includes(value)||value==="gemini-cloud"&&!geminiReady)return;
    try{
      localStorage.setItem("fibo-prompt-processing-v1",value);
      setWriter(value);
      setFeedback("Saved. Applies to the next job.");
    }catch{
      setFeedback("Could not save this setting.");
    }
  };
  return e(N.default.Fragment,null,e("section",{className:"studio-settings-group","aria-labelledby":"settings-model-processing"},
    e("h3",{id:"settings-model-processing"},"Models & processing"),
    e("p",{className:"studio-settings-feedback"},"Gemini sends prompts, source images, references and masks to Google when used. Image rendering stays on WANDA."),
    e("div",{className:"studio-settings-card"},
      e(StudioSettingRow,{id:"studio-settings-edit-model",title:"Edit model",value:"fibo2",
        options:[["fibo2","FIBO 2 Edit Turbo"],["klein9","FLUX.2 Klein 9B (unavailable)",true],["klein4","FLUX.2 Klein 4B (unavailable)",true]],onChange:()=>{}}),
      e(StudioSettingRow,{id:"studio-settings-vgl",title:"Prompt processing",value:writer,
        options:[["qwen","Local Qwen (VGL)"],["gemini-cloud","Gemini (Google cloud)",!geminiReady],["off","Direct prompt (no VGL)"]],onChange:change}),
      e(StudioGeminiKey,{state:geminiKey,setState:setGeminiKey})),

    e("p",{className:"studio-settings-feedback",role:"status"},feedback)),e(StudioNetworkSettings));
}
window.StudioReact={settings:l=>D(l,N.default.createElement(StudioSettings,null)),glyphMarkup:Jp,feedback:(l,t)=>D(l,t?t.kind==="loading"?N.default.createElement(lu,{...t}):N.default.createElement(Tt,{...t}):null),projectIdentity:l=>D(l,N.default.createElement(vs,null)),inspectorHeading:l=>D(l,N.default.createElement(ps,null)),inspectorTabs:l=>D(l,N.default.createElement(ys,null)),assetPaneHeading:l=>D(l,N.default.createElement(gs,null)),layersPaneHeading:l=>D(l,N.default.createElement(Li,{name:"Layers"})),formatBytes:Rn,backgroundEffects:l=>D(l,N.default.createElement(os,null)),backgroundRefine:l=>D(l,N.default.createElement(ss,null)),upscaleSettings:l=>D(l,N.default.createElement(rs,null)),aiPreviewSettings:l=>D(l,N.default.createElement(ds,null)),aspectChoices:(l,t)=>D(l,N.default.createElement(ms,{...t})),libraryControls:l=>D(l,N.default.createElement(Ro,null)),selectionActions:l=>D(l,N.default.createElement(ls,null)),projectFilters:l=>D(l,N.default.createElement(ts,null)),projectTools:l=>D(l,N.default.createElement(as,null)),composerSettings:(l,t)=>D(l,N.default.createElement(ns,{mode:t})),promptField:(l,t)=>D(l,N.default.createElement(hs,{mode:t})),customImageSize:l=>D(l,N.default.createElement(es,null)),cropControls:l=>D(l,N.default.createElement(is,null)),editorContext:l=>D(l,N.default.createElement(cs,null)),canvasSize:l=>D(l,N.default.createElement(bs,null)),shortcuts:l=>D(l,N.default.createElement(Ss,null)),replacementPicker:l=>D(l,N.default.createElement(zs,null)),replacementChoices:(l,t)=>D(l,N.default.createElement(As,{...t})),workspaceBar:l=>D(l,N.default.createElement(Os,null)),stageOperation:l=>D(l,N.default.createElement(Cs,null)),canvasView:l=>D(l,N.default.createElement(Ts,null)),promptRecents:(l,t)=>D(l,N.default.createElement(Fo,{...t})),zoomPresets:(l,t)=>{D(l,N.default.createElement($o,{...t})),Zi(l)},albumPicker:l=>D(l,N.default.createElement(Jo,null)),albumImagePicker:l=>D(l,N.default.createElement(Wo,null)),albumBoards:(l,t)=>D(l,N.default.createElement(Zs,{...t})),albumChoices:(l,t)=>D(l,N.default.createElement(Vs,{...t})),albumImageGrid:(l,t)=>D(l,N.default.createElement(Qs,{...t})),editingModeBar:l=>D(l,N.default.createElement(Es,null)),stageTools:l=>D(l,N.default.createElement(Ms,null)),maskTools:l=>D(l,N.default.createElement(Ns,null)),composer:(l,t)=>D(l,N.default.createElement(Zo,{mode:t})),navigation:l=>D(l,N.default.createElement(Lo,null)),libraryViewer:l=>D(l,N.default.createElement(Xo,null)),projectPreview:l=>D(l,N.default.createElement(Qo,null)),pickerShell:l=>D(l,N.default.createElement(Ds,null)),editComparison:(l,t)=>D(l,N.default.createElement(Bs,{...t})),confirm:(l,{requestKey:t,...a})=>D(l,N.default.createElement(xs,{key:t,...a})),menu:(l,t)=>{D(l,N.default.createElement(Us,{...t})),Zi(l)},queue:(l,t)=>D(l,N.default.createElement(Hs,{...t})),history:(l,t)=>D(l,N.default.createElement(js,{...t})),layer:l=>D(l,N.default.createElement(qs,null)),release:l=>{let t=Di.get(l);t&&((0,Bi.flushSync)(()=>t.unmount()),Di.delete(l))},library:(l,t)=>D(l,N.default.createElement(Gs,{...t})),projects:(l,t)=>D(l,N.default.createElement(ks,{...t})),picker:(l,t,a,e)=>D(l,t.map(n=>N.default.createElement(wp,{key:n.id,asset:n,onToggle:a,busy:e}))),references:(l,t,a)=>D(l,t.map(e=>N.default.createElement(Kp,{key:e.id,asset:e,ops:a})))};})();
/*! Bundled license information:

react/cjs/react.production.js:
  (**
   * @license React
   * react.production.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)

scheduler/cjs/scheduler.production.js:
  (**
   * @license React
   * scheduler.production.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)

react-dom/cjs/react-dom.production.js:
  (**
   * @license React
   * react-dom.production.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)

react-dom/cjs/react-dom-client.production.js:
  (**
   * @license React
   * react-dom-client.production.js
   *
   * Copyright (c) Meta Platforms, Inc. and affiliates.
   *
   * This source code is licensed under the MIT license found in the
   * LICENSE file in the root directory of this source tree.
   *)
*/
;

StudioReact.navigation(document.getElementById("workspace-nav"));
StudioReact.settings(document.getElementById("settings-pane"));
StudioReact.libraryViewer(document.getElementById("library-image-viewer"));
StudioReact.projectPreview(document.getElementById("project-preview"));
StudioReact.albumPicker(document.getElementById("album-picker"));
StudioReact.albumImagePicker(document.getElementById("album-image-picker"));
StudioReact.canvasSize(document.getElementById("composition-size-dialog"));
StudioReact.shortcuts(document.getElementById("shortcut-dialog"));
StudioReact.replacementPicker(document.getElementById("bg-asset-picker"));
StudioReact.composer(document.getElementById("edit-composer-actions"),"edit");
StudioReact.composer(document.getElementById("generate-composer-actions"),"generate");
StudioReact.composer(document.getElementById("background-composer-actions"),"background");
StudioReact.stageTools(document.getElementById("stage-tools"));
StudioReact.maskTools(document.getElementById("mask-tools"));
StudioReact.editingModeBar(document.getElementById("editor-mode-bar"));
StudioReact.workspaceBar(document.getElementById("project-workspace-bar"));
StudioReact.stageOperation(document.getElementById("stage-operation"));
;

StudioReact.canvasView(document.getElementById("editor-navigation"));
;

StudioReact.libraryControls(document.getElementById("react-library-controls"));
StudioReact.projectIdentity(document.getElementById("project-identity"));
StudioReact.inspectorHeading(document.getElementById("react-inspector-heading"));
StudioReact.inspectorTabs(document.getElementById("inspector-tabs"));
StudioReact.assetPaneHeading(document.getElementById("project-assets-pane-react-title"));
StudioReact.layersPaneHeading(document.getElementById("layers-pane-react-title"));
StudioReact.backgroundEffects(document.getElementById("bg-effect-panel"));
StudioReact.upscaleSettings(document.getElementById("upscale-settings"));
StudioReact.backgroundRefine(document.getElementById("bg-settings"));
StudioReact.aiPreviewSettings(document.getElementById("ai-preview-settings"));
StudioReact.selectionActions(document.getElementById("asset-batch-toolbar"));
StudioReact.projectFilters(document.getElementById("library-project-actions"));
StudioReact.projectTools(document.getElementById("project-gallery-tools"));
StudioReact.editorContext(document.getElementById("editor-context-bar"));
StudioReact.customImageSize(document.getElementById("generation-custom-size"));
StudioReact.cropControls(document.getElementById("crop-settings-content"));
StudioReact.composerSettings(document.getElementById("react-edit-settings"),"edit");
StudioReact.composerSettings(document.getElementById("react-generate-settings"),"generate");
StudioReact.promptField(document.getElementById("instruction-react-host"),"edit");
StudioReact.promptField(document.getElementById("generation-prompt-react-host"),"generate");
;

(()=>{
 const $=id=>document.getElementById(id);
 const panel=$("studio-history"),collapse=$("sidebar-collapse"),assetsTab=$("tab-assets"),layersTab=$("tab-layers");
 let inspector="layers",view="home",requestVersion=0;
 try{const saved=JSON.parse(sessionStorage.getItem("fibo-screen-v1")||"{}");if(["assets","layers"].includes(saved.inspector))inspector=saved.inspector;if(["home","studio","library","settings"].includes(saved.view))view=saved.view==="library"&&saved.libraryTab==="projects"?"home":saved.view;}catch{}
 function persistScreen(){try{sessionStorage.setItem("fibo-screen-v1",JSON.stringify({view,inspector}))}catch{}}
 function selectTabs(tabs,name){for(const [key,b] of tabs){b.setAttribute("aria-selected",String(key===name));b.tabIndex=key===name?0:-1;}}
 function applyTabs(){
 const inStudio=view==="studio",showAssets=view==="library",showProjects=view==="home",showSettings=view==="settings";
 $("inspector-tabs").hidden=true;
 selectTabs([["assets",assetsTab],["layers",layersTab]],"layers");
 $("history-heading").textContent=showSettings?"Settings":showProjects?"Home":showAssets?"Library":"Assets & Layers";
 $("assets-pane").setAttribute("aria-labelledby","history-heading");
 $("assets-pane").hidden=!showAssets;
 $("project-assets-pane").hidden=!inStudio;
 $("layers-pane").hidden=!inStudio;
 $("projects-pane").hidden=!showProjects;
 $("settings-pane").hidden=!showSettings;
 const pageActions=$("library-page-actions");
 document.body.toggleAttribute("data-project-library",showProjects);pageActions.hidden=inStudio||showSettings;
 if(!showAssets){
  if($("asset-toolbar").parentNode!==document.querySelector(".library-asset-header"))document.querySelector(".library-asset-header").append($("asset-toolbar"));
  if($("asset-search-control").parentNode!==document.querySelector(".asset-gallery-controls"))document.querySelector(".asset-gallery-controls").append($("asset-search-control"));
 }
 if(!showProjects)$("project-gallery-tools").append($("project-search-control"),$("project-new"));
 if(showAssets)pageActions.append($("asset-search-control"),$("asset-toolbar"));
 if(showProjects)pageActions.append($("project-search-control"),$("project-new"));
}
 function studioTab(name){inspector="layers";applyTabs();persistScreen();}
 function wireTabs(tabs,select){
   tabs.forEach(([key,b],i)=>{
     b.onclick=()=>select(key);
     b.addEventListener("keydown",e=>{
       if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
       e.preventDefault();const j=e.key==="Home"?0:e.key==="End"?tabs.length-1:(i+(e.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
       select(tabs[j][0]);tabs[j][1].focus();
     });
   });
 }
 wireTabs([["layers",layersTab],["assets",assetsTab]],studioTab);
 const projectIcons={
   folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
   more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
   eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
   copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
   close:'<path d="m6 6 12 12M18 6 6 18"/>',
   sort:'<path d="M4 6h16M4 12h11M4 18h6"/>',
   add:'<path d="M12 5v14M5 12h14"/>',
   rename:'<path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15z"/>',
   trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>',
   restore:'<path d="M3 12a9 9 0 1 1 3 7M3 12V5m0 7h7"/>'
 };
 const projectIcon=k=>StudioReact.glyphMarkup(({add:"plus",restore:"history"})[k]||k)||'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+projectIcons[k]+'</svg>';
 let projectRecords=[],projectOrder=0,projectMenuAnchor=null,projectPreviewToken=0,projectTrash=false,projectFilter="all";
 const projectDetails=new Map(),projectSortNames=["Recently updated","Name A–Z","Oldest updated"];
 function projectDate(p){const d=new Date(p.updated);return Number.isNaN(d.valueOf())?"Saved project":new Intl.DateTimeFormat(undefined,{dateStyle:"medium"}).format(d);}
 function projectInfo(p){
   const key=p.id+":"+p.revision;if(projectDetails.has(key))return projectDetails.get(key);
   const promise=fetch("/local/projects/"+p.id+(p.studio_workspace?"/studio":""),{cache:"no-store",signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error("Project unavailable");return r.json();}).then(d=>{
     if(p.studio_workspace){const w=d.snapshot.workspace,layers=w.layers,source=layers.find(l=>l.id===w.selected&&l.path)||layers.find(l=>l.path);const filename=source?.path,valid=typeof filename==="string"&&/^[a-f0-9]{32}\.png$/.test(filename);return {count:layers.length,thumb:valid?"/local/assets/existing/upload/"+encodeURIComponent(filename)+"/thumb":null,image:valid?"/local/upload/"+encodeURIComponent(filename):null};}
     const layers=d.document?.layers||[];const image=layers.length?"/local/projects/"+p.id+"/composite?revision="+p.revision:null;return {count:layers.length,thumb:image,image};
   }).catch(()=>{projectDetails.delete(key);return {count:null,thumb:null,image:null};});projectDetails.set(key,promise);return promise;
 }
 function projectOpen(p){window.dispatchEvent(new CustomEvent("fibo-open-project",{detail:p.id}));}
 function closeProjectMenu(restore=false){const menu=$("project-menu"),anchor=projectMenuAnchor;if(menu.matches(":popover-open"))menu.hidePopover();if(anchor)anchor.setAttribute("aria-expanded","false");projectMenuAnchor=null;if(restore)anchor?.focus({preventScroll:true});}
 $("project-menu").addEventListener("toggle",()=>{if(!$("project-menu").matches(":popover-open")&&projectMenuAnchor){projectMenuAnchor.setAttribute("aria-expanded","false");projectMenuAnchor=null;}});
 function openProjectMenu(p,anchor){
   if(projectMenuAnchor===anchor){closeProjectMenu();return;}closeProjectMenu();projectMenuAnchor=anchor;anchor.setAttribute("aria-expanded","true");const menu=$("project-menu");const items=[];
   const item=(icon,label,action,danger=false)=>items.push({icon,label,action,danger});
   const action=(kind)=>window.dispatchEvent(new CustomEvent("fibo-project-action",{detail:{action:kind,project:p}}));
   if(projectTrash){item("restore","Restore project",()=>action("restore"));}
   else {
     if(p.studio_workspace)item("folder","Open project",()=>projectOpen(p));
     item("eye","Preview project",()=>previewProject(p));
     item("rename","Rename project",()=>action("rename"));
     item("copy","Duplicate project",()=>action("duplicate"));
     item("trash","Delete project",()=>action("trash"),true);
   }
   StudioReact.menu(menu,{items,onClose:()=>closeProjectMenu(true)});
   menu.showPopover();const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+"px";menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,r.bottom+6))+"px";menu.firstElementChild?.focus();
 }
 $("project-menu").addEventListener("keydown",e=>{const b=[...$("project-menu").querySelectorAll("button")],i=b.indexOf(document.activeElement);if(["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();b[(i+(e.key==="ArrowDown"?1:-1)+b.length)%b.length]?.focus();}});
 async function previewProject(p){
   const token=++projectPreviewToken,d=$("project-preview"),im=$("project-preview-image"),empty=$("project-preview-empty");$("project-preview-title").textContent=p.name;$("project-preview-meta").textContent=projectDate(p)+(p.studio_workspace?"":" · Older format · Preview only");im.hidden=true;im.removeAttribute("src");empty.hidden=false;empty.textContent="Loading preview…";$("project-preview-open").hidden=!p.studio_workspace;$("project-preview-open").onclick=()=>{d.close();projectOpen(p);};d.showModal();
   const info=await projectInfo(p);if(token!==projectPreviewToken||!d.open)return;
   empty.textContent="No image preview available.";if(info.image){im.onload=()=>{if(token===projectPreviewToken&&d.open){im.hidden=false;empty.hidden=true;}};im.onerror=()=>{im.hidden=true;empty.hidden=false;empty.textContent="Preview unavailable.";};im.alt=p.name;im.src=info.image;}
 }
 $("project-preview-close").innerHTML=projectIcon("close");$("project-preview-close").onclick=()=>$("project-preview").close();$("project-preview").addEventListener("close",()=>{++projectPreviewToken;$("project-preview-image").removeAttribute("src");});
 $("project-workspace-more").onclick=()=>{
   const anchor=$("project-workspace-more"),menu=$("project-menu");
   if(projectMenuAnchor===anchor){closeProjectMenu();return;}
   closeProjectMenu();projectMenuAnchor=anchor;anchor.setAttribute("aria-expanded","true");const items=[];
   let current=null;window.dispatchEvent(new CustomEvent("fibo-project-current",{detail:p=>current=p}));
   const item=(icon,label,action,danger=false)=>items.push({icon,label,action,danger});
   const act=action=>window.dispatchEvent(new CustomEvent("fibo-project-action",{detail:{action,project:current}}));
   const compact=matchMedia("(min-width: 761px) and (max-width: 1180px)").matches;
   const wide=matchMedia("(min-width: 1181px)").matches;
   const bar=$("project-workspace-bar");
   const tightTools=wide&&bar.hasAttribute("data-tight-tools");
   const tightMeta=wide&&bar.hasAttribute("data-tight-meta");
   const tightHistory=wide&&bar.hasAttribute("data-tight-history");
   if(compact||tightTools||tightMeta||tightHistory){
     const extra=(id,icon,label,opts={})=>{
       const control=$(id);
       if(!control.hidden)items.push({icon,label,disabled:control.disabled,action:()=>control.click(),...opts});
     };
     if(compact||tightHistory)extra("project-start","plus","New project");
     if(compact||tightMeta){
       extra("project-pause","exit","Save and close");
       extra("project-canvas-info","expand","Resize canvas");
     }
     if(compact||tightHistory){
       extra("layer-undo","undo","Undo layer edit",{separated:true});
       extra("layer-redo","redo","Redo layer edit");
       extra("project-revert","revert",$("project-revert").getAttribute("aria-label")||"Reset selected layer");
     }
     if((compact||tightTools)&&!$("move-top-controls").hidden){
       extra("move-auto-button","auto","Auto-select layer",{separated:true,multiple:true,checked:$("move-auto-button").getAttribute("aria-pressed")==="true"});
       extra("move-transform-button","transform","Show transform controls",{multiple:true,checked:$("move-transform-button").getAttribute("aria-pressed")==="true"});
       extra("move-align-button","align","Align layer");
       extra("move-snap-button","snap","Snap to canvas and layers",{multiple:true,checked:$("move-snap-button").getAttribute("aria-pressed")==="true"});
     }
     items.push({icon:"folder",label:"Open projects",separated:true,action:()=>$("project-library-link").click()});
   }else item("folder","Open projects",()=>$("project-library-link").click());
   if(current){item("rename","Rename project",()=>act("rename"));item("copy","Save as copy",()=>window.dispatchEvent(new Event("fibo-project-save-copy")));}
   if(current)item("revert","Revert project to saved",()=>window.dispatchEvent(new Event("fibo-project-revert")),true);
   item("close","Discard changes & close",()=>window.dispatchEvent(new Event("fibo-project-discard")),true);
   if(current)item("trash","Delete project",()=>act("trash"),true);
   StudioReact.menu(menu,{items,onClose:()=>closeProjectMenu(true)});
   menu.showPopover({source:anchor});const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+"px";menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,r.bottom+6))+"px";menu.firstElementChild?.focus();
 };
 function renderProjects(){
   closeProjectMenu();
   if(projectReadPhase!=="ready")return;
   const search=$("project-search").value.trim().toLowerCase(),cutoff=Date.now()-30*86400000;
   const records=projectRecords.filter(p=>p.name.toLowerCase().includes(search)&&(projectFilter!=="recent"||Date.parse(p.updated)>=cutoff));
   records.sort((a,b)=>projectOrder===1?a.name.localeCompare(b.name):projectOrder===2?a.updated.localeCompare(b.updated):b.updated.localeCompare(a.updated));
   $("projects-pane").toggleAttribute("data-no-projects",!projectRecords.length&&!search&&projectFilter==="all");
   StudioReact.projects($("library-project-list"),{
     mode:"results",records,trash:projectTrash,notice:projectWarmFailed?{title:"Could not refresh projects",hint:"Showing the last loaded projects.",kind:"error",compact:true,action:retryProjects()}:null,
     empty:{
       title:search?"No matching projects":projectTrash?"Trash is empty":projectFilter==="recent"?"No recent projects":"Start your first project",
       hint:search?"Try a different project name.":projectTrash?"Deleted and archived projects appear here. You can restore them.":projectFilter==="recent"?"Projects updated in the last 30 days appear here.":"Save your images, layers and settings together in a workspace.",
       kind:search?"search":"empty",action:search?projectClearSearch():null,create:!search&&!projectTrash&&projectFilter==="all"
     },
     ops:{info:projectInfo,date:projectDate,open:projectOpen,preview:previewProject,menu:openProjectMenu,create:()=>$("project-new").click()}
   });
   $("project-section-title").textContent=projectTrash?"Trash":projectFilter==="recent"?"Recent projects":"All projects";
   $("library-project-status").textContent=records.length+" project"+(records.length===1?"":"s")+(search?" found":"");
   for(const [key,id] of [["all","project-filter-all"],["recent","project-filter-recent"],["trash","project-trash-toggle"]])$(id).setAttribute("aria-pressed",String(projectFilter===key));
   $("project-new").hidden=projectTrash;
   $("project-sort").innerHTML=projectIcon("sort")+"<span>"+projectSortNames[projectOrder]+"</span>";
 }
 function setProjectFilter(filter){
   const wasTrash=projectTrash;projectFilter=filter;projectTrash=filter==="trash";$("project-search").value="";$("project-search").placeholder=projectTrash?"Search Trash":"Search projects";
   for(const [key,id] of [["all","project-filter-all"],["recent","project-filter-recent"],["trash","project-trash-toggle"]])$(id).setAttribute("aria-pressed",String(filter===key));
   $("project-new").hidden=projectTrash;$("project-section-title").textContent=projectTrash?"Trash":filter==="recent"?"Recent projects":"All projects";
   if(wasTrash!==projectTrash){projectReadPhase="loading";projectWarmFailed=false;projectRecords=[];StudioReact.projects($("library-project-list"),{mode:"reset"});void loadProjects();}else renderProjects();
 }
 $("project-filter-all").onclick=()=>setProjectFilter("all");
 $("project-filter-recent").onclick=()=>setProjectFilter("recent");
 $("project-trash-toggle").onclick=()=>setProjectFilter(projectTrash?"all":"trash");
 $("project-search").oninput=renderProjects;
 $("project-sort").onclick=()=>{
   const anchor=$("project-sort"),menu=$("project-menu");if(projectMenuAnchor===anchor){closeProjectMenu();return;}closeProjectMenu();projectMenuAnchor=anchor;anchor.setAttribute("aria-expanded","true");
   StudioReact.menu(menu,{items:projectSortNames.map((label,i)=>({label,checked:i===projectOrder,action:()=>{projectOrder=i;renderProjects();anchor.focus();}})),onClose:()=>closeProjectMenu(true)});
   menu.showPopover();const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.left))+"px";menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,r.bottom+6))+"px";menu.querySelector('[aria-checked="true"]')?.focus();
 };
 $("project-sort").innerHTML=projectIcon("sort")+"<span>"+projectSortNames[0]+"</span>";
 let projectReadPhase="loading",projectWarmFailed=false;
 function retryProjects(){return {id:"library-project-retry",label:"Retry",run:()=>{$("project-search").focus({preventScroll:true});void loadProjects();}};}
 function projectClearSearch(){return {label:"Clear search",run:()=>{const field=$("project-search");field.value="";renderProjects();field.focus({preventScroll:true});}};}
 async function loadProjects(){
   const version=++requestVersion,status=$("library-project-status"),list=$("library-project-list");
   status.textContent="Loading projects…";list.setAttribute("aria-busy","true");
   const warm=projectReadPhase==="ready";projectWarmFailed=false;
   if(warm)renderProjects();else {projectReadPhase="loading";StudioReact.projects(list,{mode:"loading"});}
   status.textContent=warm?"Refreshing projects…":"Loading projects…";
   try{
     const res=await fetch("/local/projects/studio"+(projectTrash?"?archived=true":""),{cache:"no-store",signal:AbortSignal.timeout(10000)});
     if(!res.ok)throw Error("Could not load projects.");
     const projects=await res.json();if(!Array.isArray(projects))throw Error("Invalid project list.");
     if(version!==requestVersion)return;
     projectReadPhase="ready";projectRecords=projects.map(p=>({...p,studio_workspace:Boolean(p.studio_workspace)}));renderProjects();
   }catch(error){if(version!==requestVersion)return;
     if(warm){projectWarmFailed=true;renderProjects();status.textContent="Could not refresh projects.";return;}
     projectReadPhase="error";
     StudioReact.projects(list,{mode:"results",empty:{kind:"error",title:"Could not load projects",hint:"Try again to see your saved work.",action:retryProjects()}});
     status.textContent="Could not load projects.";}
   finally{if(version===requestVersion)list.setAttribute("aria-busy","false");}
 }

 window.addEventListener("fibo-projects-changed",()=>{if(view==="home")void loadProjects();});
 function setCollapsed(v){document.body.toggleAttribute("data-nav-collapsed",v);collapse.setAttribute("aria-expanded",String(!v));collapse.setAttribute("aria-label",v?"Expand sidebar":"Collapse sidebar");try{localStorage.setItem("fibo-shell-nav-collapsed",String(v))}catch{}}
 let collapsed=true;try{collapsed=localStorage.getItem("fibo-shell-nav-collapsed")!=="false"}catch{};setCollapsed(collapsed);
 collapse.onclick=()=>setCollapsed(!document.body.hasAttribute("data-nav-collapsed"));
 const rail=$("workspace-nav");
 let navPressed=null;
 function releaseNavPress(){if(navPressed){navPressed.removeAttribute("data-nav-pressed");navPressed=null;}}
 for(const button of rail.querySelectorAll("button"))
   button.addEventListener("pointerdown",()=>{releaseNavPress();navPressed=button;button.setAttribute("data-nav-pressed","");});
 for(const type of ["pointerup","pointercancel","dragstart"])document.addEventListener(type,releaseNavPress,true);
 window.addEventListener("blur",releaseNavPress);
 function show(name){
   view=name;document.body.dataset.workspaceView=name;persistScreen();
   for(const key of ["home","studio","library","settings"]){const b=$("nav-"+key);if(key===name)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")}
   if(panel.matches(":popover-open"))panel.hidePopover();
   panel.toggleAttribute("popover",matchMedia("(max-width: 1180px)").matches&&name==="studio");
   applyTabs();window.dispatchEvent(new Event("fibo-library-view-changed"));
   if(name==="home")void loadProjects();
   requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")));
 }
 $("nav-home").onclick=()=>show("home");$("nav-studio").onclick=()=>show("studio");$("nav-library").onclick=()=>show("library");$("nav-settings").onclick=()=>show("settings");
 // Keep the clicked card mounted until its existing result handler has run.
 $("history-strip").addEventListener("click",e=>{if(view==="library"&&e.target.closest(".history-chip"))queueMicrotask(()=>show("studio"))});
 show(view);
})();
;

// One tooltip for React and legacy controls, including controls created after startup.
(() => {
  const tip=document.getElementById('workspace-tooltip');
  const controls='button, a[href], summary, [role=button]';
  const namedAreas='#workspace-nav,#project-workspace-bar,#stage-tools,#editor-mode-bar,#editor-navigation,#project-assets-pane,#layers-pane,#project-library-picker,#image-viewer,#library-image-viewer,#asset-grid,#library-project-list,.ds-dialog,.instruction-heading';
  const storedTitles=new WeakMap();
  const seenLabels=new WeakMap();
  const clean=s=>s?.trim().replace(/\s+/g,' ')||'';
  let target=null, showTimer, hideTimer;
  function adoptTitle(el){
    if(!el.matches(controls)&&!el.closest(namedAreas)&&!el.matches('#project-current-name'))return;
    if(!el.hasAttribute('title'))return;
    const title=clean(el.getAttribute('title'));
    if(title&&el.matches(controls)&&!el.hasAttribute('aria-label')&&!el.hasAttribute('aria-labelledby')&&!clean(el.textContent))el.setAttribute('aria-label',title);
    storedTitles.set(el,title);seenLabels.set(el,clean(el.getAttribute('aria-label')));
    if(title)el.setAttribute('data-studio-tip-owner','');
    el.removeAttribute('title');
  }
  function scan(node){
    if(!(node instanceof Element)||node===tip)return;
    adoptTitle(node);
    node.querySelectorAll('[title]').forEach(adoptTitle);
  }
  scan(document.body);
  new MutationObserver(records=>{
    for(const m of records){
      if(m.type==='attributes')adoptTitle(m.target);
      else for(const node of m.addedNodes)scan(node);
    }
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['title']});
  function label(el){
    const explicit=clean(el.dataset.tooltip);
    const aria=clean(el.getAttribute('aria-label'));
    const originalTitle=storedTitles.get(el);
    return explicit||(seenLabels.get(el)===aria&&originalTitle)||((el.closest(namedAreas)||originalTitle)?aria||originalTitle:'');
  }
  function from(node){
    const el=node instanceof Element&&node.closest(controls+', [data-studio-tip-owner]');
    return el&&label(el)&&el;
  }
  function hide(){
    clearTimeout(showTimer);clearTimeout(hideTimer);target=null;
    tip.removeAttribute('data-visible');
    if(tip.matches(':popover-open'))tip.hidePopover();
  }
  function render(el){
    const name=label(el);
    if(target!==el||!name||!el.isConnected||!el.getClientRects().length||el.getAttribute('aria-expanded')==='true'&&!el.matches('#sidebar-collapse'))return;
    const parent=el.closest('dialog[open], [popover]:popover-open')||document.body;
    if(tip.parentElement!==parent)parent.append(tip);
    tip.textContent=name;
    // Manual top-layer content does not alter dialog focus or close an open menu.
    tip.style.left='0px';tip.style.top='0px';tip.showPopover();
    const r=el.getBoundingClientRect(), w=tip.offsetWidth,h=tip.offsetHeight;
    const rail=!!el.closest('#workspace-nav')&&matchMedia('(min-width:761px)').matches;
    const dock=!!el.closest('#stage-tools,#editor-mode-bar')&&matchMedia('(min-width:761px)').matches;
    const gap=7,safe=8, vw=document.documentElement.clientWidth, vh=document.documentElement.clientHeight;
    let x=r.left+(r.width-w)/2,y=r.bottom+gap, side='bottom';
    if((rail||dock)&&r.right+gap+w<=vw-safe){
      x=r.right+gap;y=r.top+(r.height-h)/2;side='right';
    }else if(y+h>vh-safe){y=r.top-gap-h;side='top'}
    tip.style.left=Math.round(Math.max(safe,Math.min(vw-w-safe,x)))+'px';
    tip.style.top=Math.round(Math.max(safe,Math.min(vh-h-safe,y)))+'px';
    tip.dataset.placement=side;tip.setAttribute('data-visible','');
  }
  function schedule(el){
    clearTimeout(hideTimer);
    if(target===el)return;
    hide();target=el;showTimer=setTimeout(()=>render(el),350);
  }
  function delayHide(){clearTimeout(hideTimer);hideTimer=setTimeout(hide,140)}
  document.addEventListener('pointerover',e=>{
    if(e.pointerType!=='mouse')return;
    if(tip.contains(e.target)){clearTimeout(hideTimer);return}
    const el=from(e.target);if(el)schedule(el);
  });
  document.addEventListener('pointerout',e=>{
    if(e.pointerType!=='mouse'||!target)return;
    if((target.contains(e.target)||tip.contains(e.target))&&!target.contains(e.relatedTarget)&&!tip.contains(e.relatedTarget))delayHide();
  });
  document.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible')){const el=from(e.target);if(el)schedule(el);}});
  document.addEventListener('focusout',e=>{if(target?.contains(e.target))hide()});
  document.addEventListener('keydown',e=>{
    // Escape dismisses the tip without swallowing the editor or dialog shortcut.
    if(e.key==='Escape')hide();
  },true);
  for(const type of ['pointerdown','scroll','toggle'])document.addEventListener(type,e=>{if(e.target!==tip)hide()},true);
  window.addEventListener('resize',hide);window.addEventListener('blur',hide);
})();
;

// GENERATED from src/pixel_policy.py; release pin verification checks exact policy.
const PIXEL_POLICY={"generate":{"minimum":256,"pixels":1572864,"side":1536,"stride":16},"legacy":{"minimum":1,"pixels":32000000,"side":16384,"stride":1},"modern":{"minimum":1,"pixels":64000000,"side":16384,"stride":1},"outpaintTile":{"minimum":256,"pixels":1048576,"side":1536,"stride":16},"uploadBytes":25165824,"upscale":{"minimum":1,"pixels":32000000,"side":16384,"stride":1}};
const validPixelSize=(w,h,b=PIXEL_POLICY.modern)=>Number.isInteger(w)&&Number.isInteger(h)&&w>=b.minimum&&h>=b.minimum&&w<=b.side&&h<=b.side&&w%b.stride===0&&h%b.stride===0&&w*h<=b.pixels;
const pixelLimitMessage=(w,h,b,label)=>label+": "+w+" × "+h+" does not meet the limit of "+b.pixels.toLocaleString("en-US")+" pixels ("+(b.pixels/1000000)+" MP), "+b.minimum+"–"+b.side.toLocaleString("en-US")+" px per side"+(b.stride>1?", multiples of "+b.stride:"")+".";
const uploadLimitMessage="Image upload exceeds "+PIXEL_POLICY.uploadBytes/1024/1024+" MiB.";
const $ = (id) => document.getElementById(id);
  document.addEventListener("dragstart", event => event.preventDefault(), true);
  // Prevent browser navigation from files dropped outside a supported upload target.
  document.addEventListener("dragover", event => event.preventDefault());
  document.addEventListener("drop", event => event.preventDefault());

  const imageCountIds = ["image-count", "generation-image-count"];
  function setImageCount(id, value) {
    const input = $(id), number = Number(value);
    input.value = String(Number.isFinite(number) ? Math.max(1, Math.min(4, Math.round(number))) : 1);
    $(id + "-display").textContent = input.value;
    $(id + "-minus").disabled = input.disabled || input.valueAsNumber <= 1;
    $(id + "-plus").disabled = input.disabled || input.valueAsNumber >= 4;
  }
  for (const id of imageCountIds) {
    const input = $(id);
    for (const [suffix, step] of [["-minus", -1], ["-plus", 1]]) {
      $(id + suffix).onclick = () => {
        if (input.disabled) return;
        setImageCount(id, input.valueAsNumber + step);
        input.dispatchEvent(new Event("input", {bubbles:true}));
        input.dispatchEvent(new Event("change", {bubbles:true}));
      };
    }
    new MutationObserver(() => setImageCount(id, input.value)).observe(input,{attributes:true,attributeFilter:["disabled"]});
    setImageCount(id, 1);
  }

  const state = { sourcePath: null, refPaths: { 2: null, 3: null, 4: null } };
  const docState = { result: null, history: [] };
  let pendingStageSelection = null;
  let activeMode = "edit";
  let emptyLayer=null, committingLayer=false;
  let workspaceLayers=[],selectedLayerId=null,workspaceReady=false,switchingLayers=false,layerCounter=0;
  let compositionSize=null,compositionUndo=[],compositionRedo=[],layerMaskMode=false,compositionBusy=false;
  let layerMaskOpening=false,layerMaskBefore=null,layerResetPending=false;
  const pendingLayerMasks=new Map();
  let maskSequence=0,waitingMaskEdits=0;
  const currentPendingMask=layer=>pendingLayerMasks.get(layer?.pendingMaskId);
  const historyLayers=entries=>entries.flatMap(e=>e.state.layers);
  const allMaskLayers=()=>[...workspaceLayers,...historyLayers(compositionUndo),...historyLayers(compositionRedo)];
  const pendingMaskKey="fibo-unfinished-layer-masks-v1";
  const hasPendingLayerMask=()=>workspaceLayers.some(l=>currentPendingMask(l));
  function stripUnrestorableMask(l){delete l.pendingMaskId;return l;}
  function visibleSnapshotLayers(snapshot){return snapshot.layers.filter(l=>!l.referenceOnly&&l.path&&l.visible!==false);}
  function releaseObsoleteLayerMasks(){
    const active=new Set(allMaskLayers().map(l=>l.pendingMaskId));
    for(const id of pendingLayerMasks.keys())if(!active.has(id))pendingLayerMasks.delete(id);
  }
  const temporarySelections=new Map();
  const layerOpacityDrafts=new WeakMap();
  let editorReady=false,editorMode="select",editorPending=null,editorGesture=null,editorCommitting=false,editorZoom=1,editorPan={x:0,y:0},editorHand=false,editorSelected=true;
  let editorNudgeTimer=null;
  const localCropDraftKey="fibo-local-crop-draft-v1";

  const layerById=id=>workspaceLayers.find(layer=>layer.id===id);
  function nextLayerName(){
    const used=new Set(workspaceLayers.map(layer=>layer.name.trim().toLowerCase()));
    let number=1;
    while(used.has("layer "+number))number++;
    return "Layer "+number;
  }
  const newLayerId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,"0")).join("");
  const outpaintSides = ["left","top","right","bottom"];
  let outpaintDrag = null; let outpaintAnchor = null;
  let workingCanvas = null;
  let overlapDrag = null;
  const defaultOverlap=192;
  let activeRender = null;
  let layerCommit=null,ppeState=null,ppeTimer=null;
  let generationReady = false, runtimeCapabilitiesKnown=false, editInferenceReady=false;
  let generationAvailabilityRequest = 0, readinessPending=false, backgroundReady=null, readinessReasons={};
  const unreadyText = mode => readinessReasons[mode] || "GPU inference is not connected.";
  function updateEffectAvailability(){
    if(!backgroundMode||bgBusy)return;
    const mode=upscaleMode?"upscale":"background";
    const message=upscaleMode?!upscaleReady?unreadyText(mode):"":backgroundReady===false&&!aiPreview?unreadyText(mode):"";
    if(!bgStatus||bgStatus===effectAvailabilityMessage)bgStatus=message;
    effectAvailabilityMessage=message;
  }
  let effectAvailabilityMessage="";

  const backgroundTab = $("mode-background");
  let backgroundMode = false;
  let upscaleMode = false;
  const upscaleTab = $("mode-upscale");
  let upscaleReady = false;
  async function checkUpscaleReady(){
    await updateGenerationAvailability();
    if(upscaleMode&&upscaleReady&&!bgBusy)void fetch("/local/upscale/prepare",{method:"POST"}).catch(()=>{});
  }
  let aiPreview=null,aiRaw=null,aiPreviewColor="transparent",aiAppliedSettings=null,aiMaskSource=null,aiExistingMask=null;
  let bgEffect="remove",bgShowSelection=true,bgReplacementPath=null,bgReplacementName="",bgDetectedRaw=null,bgPreviewKey="",bgPreviewVersion=0,bgAssetBusy=false,bgAssetApply=null,bgError="",inspectPrevious=null;
  let bgSource=[],bgUrl=null,bgBusy=false,bgStatus="",bgCorrection=null,bgOpeningCorrection=false,toolOrigin=null,toolPreviousResult=null,toolLayerId=null,toolOperation=null;
  async function showBackgroundMode(upscale=false,correct=false) {
    if (activeMode!=="edit" || !currentLayerRevision() || pendingLayerEdit(selectedLayerId) || workflowStatus.edit.busy || preparing("edit") || bgBusy || bgCorrection || bgOpeningCorrection) return;
    if(aiPreview&&!correct){queueNotice("Apply or discard the preview first.");return;}
    if(editorLayer()?.locked||editorPending)return;
    if(backgroundMode && upscaleMode===upscale && !correct){leaveBackgroundMode();updatePreview();return;}
    if(!backgroundMode && !await leaveMaskForTool())return;
    if(!backgroundMode&&readOutpaint())resetOutpaint(false);
    if(!backgroundMode){
      for(const id of ["bg-threshold","bg-edge-expand","bg-edge-softness","bg-max-hole"]){const input=$(id);input.value=input.defaultValue;input.dispatchEvent(new Event("input"));}$("bg-fill-holes").checked=false;$("bg-max-hole").disabled=true;
      bgEffect="remove";bgShowSelection=true;bgReplacementPath=null;bgReplacementName="";bgDetectedRaw=null;$("bg-blur-strength").value="50";$("bg-replace-color").value="#ffffff";
      aiPreviewColor="transparent";for(const b of $("ai-preview-colors").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.bgPreview==="transparent"));
      saveDraft("edit");toolOrigin=currentLayerRevision();toolLayerId=selectedLayerId;toolPreviousResult=docState.result;
      if(bgUrl)URL.revokeObjectURL(bgUrl);bgUrl=null;
      bgSource=[{path:toolOrigin,name:layerById(toolLayerId)?.name||"Selected layer"}];
      const url=draftUploadUrl(toolOrigin);
      $("bg-original").src=url;$("bg-thumbnail").src=url;$("bg-thumbnail").hidden=false;
      $("bg-tile").classList.add("has-image");$("bg-clear").hidden=false;
      $("bg-count").textContent="Current layer image";
    }
    upscaleMode=upscale;
    backgroundMode=true;
    document.body.classList.add("background-mode");
    document.body.classList.toggle("upscale-mode",upscale);
    $("canvas-tool-title").textContent=(upscale?"Resize image":"Background")+(editorLayer()?.name?" · "+editorLayer().name:"");
    $("upscale-summary").hidden=!upscale;
    $("bg-settings").hidden=true;
    $("upscale-settings").hidden=!upscale;
    bgStatus="";bgError="";
    if(upscale)void checkUpscaleReady();
    $("background-inputs").hidden=false;
    $("bg-effect-panel").hidden=upscale;
    $("edit-inputs").hidden=$("generate-inputs").hidden=true;
    backgroundTab.setAttribute("aria-pressed",String(!upscale));
    upscaleTab.setAttribute("aria-pressed",String(upscale));
    if(!correct)showResultImage(null);
    if(!upscale&&!correct){
      const mask=editorLayer()?.working?.backgroundMask;
      if(mask&&mask.path===toolOrigin){
        aiExistingMask=mask;aiMaskSource=mask.source;aiPreview=mask.result;aiRaw=mask.raw;bgDetectedRaw=mask.detected||mask.raw;
        const effect=mask.effect||{mode:"remove"};bgEffect=effect.mode||"remove";bgShowSelection=false;bgReplacementPath=effect.replacement||null;bgReplacementName=effect.name||"";$("bg-blur-strength").value=String(effect.strength??50);$("bg-replace-color").value=effect.color||"#ffffff";
        const settings=mask.settings;
        for(const [id,key] of Object.entries(bgSettingsFields)){$(id).value=settings[key];$(id).dispatchEvent(new Event("input"));}
        $("bg-fill-holes").checked=settings.fill_holes;$("bg-max-hole").value=settings.max_hole_size;$("bg-max-hole").dispatchEvent(new Event("input"));$("bg-max-hole").disabled=!settings.fill_holes;
        aiAppliedSettings=JSON.stringify(backgroundSettings());bgStatus="Edit existing mask · no GPU inference";showResultImage(aiPreview);
      }
    }
    updatePreview();
    if(!upscale&&!correct&&!aiPreview&&toolOrigin){
      const layer=toolLayerId;
      queueMicrotask(()=>{if(backgroundMode&&!upscaleMode&&!bgBusy&&!aiPreview&&toolLayerId===layer&&!$("bg-run").disabled)$("bg-run").click();});
    }
  }
  function leaveBackgroundMode(restore=true){
    if(!backgroundMode)return;
    const previous=toolPreviousResult;bgError="";
    if(inspectPrevious){({zoom:editorZoom,pan:editorPan,hand:editorHand}=inspectPrevious);inspectPrevious=null;}
    clearAiMaskView();hideBackgroundEffectPreview();bgDetectedRaw=null;aiMaskSource=null;aiExistingMask=null;backgroundMode=false;upscaleMode=false;aiPreview=null;aiRaw=null;aiAppliedSettings=null;aiPreviewColor="transparent";
    previewStage.style.removeProperty("--ai-preview-color");previewStage.removeAttribute("data-ai-preview-color");
    toolOrigin=null;toolLayerId=null;toolPreviousResult=null;
    document.body.classList.remove("background-mode","upscale-mode");$("background-inputs").hidden=true;
    backgroundTab.setAttribute("aria-pressed","false");upscaleTab.setAttribute("aria-pressed","false");
    $(activeMode+"-inputs").hidden=false;

    if(restore)showResultImage(previous);
    renderStatus();
  }
  const readyStatus = { text: "Ready when you are.", busy: false };
  const workflowStatus = { edit: readyStatus, generate: readyStatus };

  const preparingInputs = new Set();
  function preparing(mode) {
    const status = workflowStatus[mode];
    return preparingInputs.has(mode) || (status.busy && !status.rendering);
  }

  async function uploadFile(file,internal=false) {
    if(file.size>PIXEL_POLICY.uploadBytes)throw Error(uploadLimitMessage);
    const form = new FormData();
    form.append("files", file);
    const resp = await fetch(internal==="mask"?"/local/project-media/mask":"/gradio_api/upload"+(internal?"?purpose=layer":""), { method: "POST", body: form });
    if (!resp.ok){const body=await resp.json().catch(()=>({}));throw Error(body.error||`Upload failed (${resp.status})`);}
    const paths = await resp.json();
    return Array.isArray(paths) ? paths[0] : paths;
  }

  function renderStatus() {
    const { text, busy, rendering } = workflowStatus[activeMode];
    const idle = text === readyStatus.text;
    $("statusbar").dataset.visible = String(!rendering && !idle && !/^Done(?:\s|$)/.test(text));
    $("status").textContent = idle ? "" : text;
    $("preview-progress").textContent = rendering ? text : "";
    if (!activeRender) {
      clearRenderFrame();
    }
    updatePreview();

    syncLayerPanel();
    syncCancelButtons();
  }

  function setStatus(text, busy = false, rendering = busy) {
    workflowStatus.edit = text === "Idle" ? readyStatus : { text, busy, rendering };
    renderStatus();
  }

  // ---------- uploads ----------
  let uploadTarget = "source";
  const inputTiles = new Map(
    Array.from(document.querySelectorAll(".input-tile[data-image-target]"), (tile) => [tile.dataset.imageTarget, tile])
  );
  const promptEditor = $("instruction");
  new MutationObserver(() => {
    promptEditor.dataset.empty = String(!promptEditor.textContent.trim());
  }).observe(promptEditor, { childList: true, characterData: true, subtree: true });
  let promptSelection = null;
  const layerNames = {};

  const defaultLayerName = target => "Layer " + (target === "source" ? 1 : target);
  const layerName = target => layerById(target)?.name || layerNames[target] || defaultLayerName(target);
  const mentionLabel = target => workspaceReady&&!internalTag(target)?"@Missing asset":"@" + layerName(target);
  const internalTag = target => workspaceReady?(layerById(target)?.referenceOnly&&layerById(target)?.path?"available":null):imageTag(target);
  function referencedLayerIds(){
    return [...new Set([...promptEditor.querySelectorAll(".image-tag")].map(chip=>chip.dataset.target))].filter(id=>layerById(id)?.referenceOnly&&layerById(id)?.path).slice(0,3);
  }
  function requestLayerIds(){
    const source=layerById(selectedLayerId);
    if(!source?.path)return [];
    return [source.id,...referencedLayerIds()];
  }
  function requestTag(target){
    if(!workspaceReady)return imageTag(target);
    const i=requestLayerIds().indexOf(target);return i<0?null:"<image_"+(i+1)+">";
  }
  function syncRequestRefs(){
    if(!workspaceReady)return;
    const ids=requestLayerIds();
    for(let i=2;i<=4;i++)state.refPaths[i]=layerById(ids[i-1])?.path||null;
  }
  function promptTargets(editor) {
    return editor === promptEditor ? (workspaceReady?workspaceLayers.filter(layer=>layer.referenceOnly&&layer.path).map(layer=>layer.id):[...inputTiles.keys()].filter(key=>imageTag(key))) : [];
  }
  function makeMention(target) {
    const chip=document.createElement("span");chip.className="image-tag";chip.contentEditable="false";
    chip.dataset.target=target;chip.textContent=mentionLabel(target);return chip;
  }
  function serializePrompt(editor,stable=false) {
    function visit(node){
      if(node.nodeType===Node.TEXT_NODE)return node.data;
      if(node.nodeType!==Node.ELEMENT_NODE)return "";
      if(node.classList.contains("image-tag"))return stable&&workspaceReady?"<layer_"+node.dataset.target+">":requestTag(node.dataset.target)||"<image_0>";
      if(node.tagName==="BR")return "\n";
      let text="";
      for(const child of node.childNodes){
        const block=child.nodeType===Node.ELEMENT_NODE&&["DIV","P"].includes(child.tagName);
        if(block&&text&&!text.endsWith("\n"))text+="\n";
        text+=visit(child);
        if(block&&!text.endsWith("\n"))text+="\n";
      }
      return text;
    }
    return visit(editor).replaceAll("\u00a0"," ").trim();
  }
  function restoreNamedPrompt(editor,text){
    const targets=workspaceReady&&editor===promptEditor?requestLayerIds():promptTargets(editor),fragment=document.createDocumentFragment();
    for(const part of String(text||"").split(/(<image_\d+>|<layer_[a-f0-9]{32}>)/g)){
      const m=part.match(/^<image_(\d+)>$/),l=part.match(/^<layer_([a-f0-9]{32})>$/);
      const target=l&&workspaceReady&&editor===promptEditor?l[1]:m&&targets[Number(m[1])-1];
      fragment.append(target?makeMention(target):document.createTextNode(part));
    }
    if(fragment.lastChild?.nodeType===Node.TEXT_NODE&&!fragment.lastChild.data&&fragment.lastChild.previousSibling?.classList?.contains("image-tag"))fragment.lastChild.data=" ";
    else if(fragment.lastChild?.classList?.contains("image-tag"))fragment.append(document.createTextNode(" "));
    editor.replaceChildren(fragment);
    editor.dataset.empty=String(!editor.textContent.trim());
    if(editor===promptEditor){promptSelection=null;refreshMentions(editor);}
  }
  function refreshMentions(editor){
    for(const chip of editor.querySelectorAll(".image-tag")){
      const target=chip.dataset.target,tag=internalTag(target);
      chip.classList.toggle("missing",!tag);
      chip.title=tag?"Reference asset":"This asset is no longer available.";
      if(chip.textContent!==mentionLabel(target))chip.textContent=mentionLabel(target);
    }
  }
  function promptChanged(editor){
    editor.dispatchEvent(new Event("input",{bubbles:true}));
    editor.dataset.empty=String(!editor.textContent.trim());

    saveDraft(editor===promptEditor?"edit":"generate");
  }

  function imageTag(target) {
    const active = [...inputTiles.keys()].filter((key) => key === "source" ? state.sourcePath : state.refPaths[key]);
    const index = active.indexOf(target);
    return index < 0 ? null : "<image_" + (index + 1) + ">";
  }

  function readInstruction() {
    return serializePrompt(promptEditor);
  }

  function wirePromptRecents(key, details, menu, read, restore) {
    function readSaved() {
      try {
        const saved = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(saved)) return saved.filter(value => typeof value === "string").slice(0, 8);
      } catch {}
      return [];
    }
    let recent = readSaved();
    const summary = details.querySelector("summary");

    function save() {
      try { localStorage.setItem(key, JSON.stringify(recent)); } catch {}
      if (details.open) render();
    }

    function render(){
      const editor=key==="fibo-edit-instruction-recents"?promptEditor:generationPrompt,targets=promptTargets(editor);
      StudioReact.promptRecents(menu,{
        entries:recent.map(text=>({text,label:text.replace(/<layer_([a-f0-9]{32})>/g,(tag,id)=>mentionLabel(id)).replace(/<image_(\d+)>/g,(tag,n)=>!workspaceReady&&targets[Number(n)-1]?mentionLabel(targets[Number(n)-1]):"@Missing asset")})),
        onClear:()=>{recent=[];save();summary.focus();},
        onRestore:text=>{restore(text);details.open=false;},
        onRemove:index=>{recent.splice(index,1);save();const buttons=menu.querySelectorAll(".recents-remove");(buttons[Math.min(index,buttons.length-1)]??summary).focus();}
      });
    }

    details.addEventListener("toggle", () => { if (details.open) render(); });
    document.addEventListener("click", event => {
      if (details.open && !details.contains(event.target)) details.open = false;
    }, true);
    window.addEventListener("storage", event => {
      if (event.key !== key && event.key !== null) return;
      recent = readSaved();
      if (details.open) render();
    });
    return (recorded) => {
      const prompt = typeof recorded==="string"?recorded:read();
      if (!prompt) return;
      recent = [prompt, ...recent.filter(value => value !== prompt)].slice(0, 8);
      save();
    };
  }

  const rememberEdit = wirePromptRecents("fibo-edit-instruction-recents", $("prompt-recents"), $("recents-menu"), ()=>serializePrompt(promptEditor,true), (text) => {
    const restored=workspaceReady?text.replace(/<image_\d+>/g,"<layer_00000000000000000000000000000000>"):text;
    restoreNamedPrompt(promptEditor,restored);promptEditor.focus();promptChanged(promptEditor);

  });


  const generationPrompt = $("generation-prompt");
  new MutationObserver(()=>generationPrompt.dataset.empty=String(!generationPrompt.textContent.trim())).observe(generationPrompt,{childList:true,characterData:true,subtree:true});
  const rememberGeneration = wirePromptRecents("fibo-generation-prompt-recents", $("generation-recents"), $("generation-recents-menu"),
    () => serializePrompt(generationPrompt), (text) => {
      restoreNamedPrompt(generationPrompt,text);generationPrompt.focus();promptChanged(generationPrompt);

    });

  const isMac = /Mac/.test(navigator.platform);
  const commandKey = isMac ? "⌘" : "Ctrl";
  $("edit-shortcut").textContent = $("generation-shortcut").textContent = $("background-shortcut").textContent = commandKey + " + Enter";
  for (const hint of document.querySelectorAll("[data-platform-key]")) {
    hint.textContent = commandKey + " + " + hint.dataset.platformKey;
  }
  if (isMac) {
    for (const hint of document.querySelectorAll("[data-alt-key]")) {
      hint.textContent = "Option + " + hint.dataset.altKey;
    }
  }

  function syncImageTags() {
    for (const [target, tile] of inputTiles) {
      const tag = imageTag(target);
      const slot = tile.querySelector(".input-slot");
      const badge = tile.querySelector(".tile-tag");
      badge.hidden = !tag;
      if(!badge.hasAttribute("data-renaming"))badge.textContent = tag ? layerName(target) : "";
      const label = tag ? "Insert " + mentionLabel(target) + " into prompt" : "Choose image layer";
      slot.title = label;
      slot.setAttribute("aria-label", label);
    }
    refreshMentions(promptEditor);

  }

  function rememberPromptSelection() {
    const selection = window.getSelection();
    if (selection.rangeCount && promptEditor.contains(selection.getRangeAt(0).commonAncestorContainer)) {
      promptSelection = selection.getRangeAt(0).cloneRange();
    }
  }

  // Chromium's native editing transaction keeps prompt history independent of
  // document history. Direct Range mutation does not preserve that Undo stack.
  // Keep the deprecated API at this single, capability-checked boundary until
  // a supported replacement passes the real keyboard/clipboard tests.
  function insertPromptContent(command,value){
    if(command!=="insertText"&&command!=="insertHTML")return false;
    try{
      if(document.queryCommandSupported(command)&&document.execCommand(command,false,value))return true;
    }catch{}
    queueNotice("This browser could not insert the prompt content. Try again or enter it directly.");
    return false;
  }
  function pastePlainPrompt(event){
    event.preventDefault();
    const text=event.clipboardData?.getData("text/plain");
    if(text)insertPromptContent("insertText",text);
  }
  const rememberedRanges=new Map();
  function insertMention(editor,target,range=null){
    if(!internalTag(target))return;
    if(workspaceReady&&editor===promptEditor){
      const ids=requestLayerIds();
      if(!ids.includes(target)&&ids.length>=4){queueNotice("FIBO supports four input images including the canvas. Remove a reference first.");return;}
      if(readOutpaint()){queueNotice("Clear the expansion before adding a reference.");return;}
    }
    if(!range)range=editor===promptEditor?promptSelection:rememberedRanges.get(editor);
    if(!range||!editor.contains(range.commonAncestorContainer)){range=document.createRange();range.selectNodeContents(editor);range.collapse(false);}
    editor.focus();const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    if(!insertPromptContent("insertHTML",makeMention(target).outerHTML+"&nbsp;"))return;
    rememberPromptSelection();promptChanged(editor);
  }
  function insertImageTag(target){insertMention(promptEditor,target);}
  document.addEventListener("selectionchange",()=>{
    const selection=getSelection();
    if(selection.rangeCount&&generationPrompt.contains(selection.getRangeAt(0).commonAncestorContainer))rememberedRanges.set(generationPrompt,selection.getRangeAt(0).cloneRange());
  });
  generationPrompt.addEventListener("paste",pastePlainPrompt);
  generationPrompt.addEventListener("drop",event=>event.preventDefault());

  // Autocomplete is anchored at the caret and only lists actual uploaded layers.
  const mentionMenu=document.createElement("div");mentionMenu.id="layer-mentions";mentionMenu.hidden=true;mentionMenu.setAttribute("role","listbox");mentionMenu.setAttribute("aria-label","Project asset suggestions");document.body.append(mentionMenu);
  let mentionState=null;
  function closeMentions(){mentionMenu.hidden=true;mentionState=null;for(const editor of [promptEditor,generationPrompt]){editor.setAttribute("aria-expanded","false");editor.removeAttribute("aria-activedescendant");}}
  function chooseMention(index){
    const m=mentionState;if(!m||!m.options[index])return;
    closeMentions();insertMention(m.editor,m.options[index],m.range);
  }
  function activeSuggestion(index){
    if(!mentionState)return;
    const options=[...mentionMenu.querySelectorAll("[role=option]")];if(!options.length)return;
    mentionState.index=(index+options.length)%options.length;
    options.forEach((option,i)=>option.setAttribute("aria-selected",String(i===mentionState.index)));
    const active=options[mentionState.index];mentionState.editor.setAttribute("aria-activedescendant",active.id);active.scrollIntoView({block:"nearest"});
  }
  function showMentions(editor){
    if(document.activeElement!==editor)return closeMentions();
    const selection=getSelection();if(!selection.rangeCount||!selection.isCollapsed)return closeMentions();
    const caret=selection.getRangeAt(0),node=caret.startContainer;
    if(!editor.contains(node)||node.nodeType!==Node.TEXT_NODE||node.parentElement.closest(".image-tag"))return closeMentions();
    const prefix=node.data.slice(0,caret.startOffset),m=prefix.match(/(?:^|\s)@([^@\n]{0,120})$/);
    if(!m)return closeMentions();
    const query=m[1].toLocaleLowerCase(),options=promptTargets(editor).filter(target=>layerName(target).toLocaleLowerCase().includes(query));
    if(!options.length&&query.includes(" "))return closeMentions();
    const range=caret.cloneRange();range.setStart(node,caret.startOffset-m[1].length-1);
    mentionState={editor,range,options,index:0};
    mentionMenu.replaceChildren();
    if(!options.length){const empty=document.createElement("div");empty.className="mention-empty";empty.setAttribute("role","status");empty.textContent=promptTargets(editor).length?"No matching assets":"Add an image under Assets to reference it here.";mentionMenu.append(empty);}
    for(const [index,target] of options.entries()){
      const option=document.createElement("button");option.type="button";option.tabIndex=-1;option.id="layer-mention-option-"+index;option.setAttribute("role","option");
      const image=workspaceReady?{src:draftUploadUrl(layerById(target)?.path)}:inputTiles.get(target).querySelector("img");
      const thumb=document.createElement("img");thumb.src=image.src;thumb.alt="";
      const name=document.createElement("span");name.textContent=layerName(target);option.append(thumb,name);
      option.onpointerdown=e=>e.preventDefault();option.onclick=()=>chooseMention(index);mentionMenu.append(option);
    }
    mentionMenu.hidden=false;editor.setAttribute("aria-expanded","true");
    const rect=caret.getBoundingClientRect(),box=editor.getBoundingClientRect(),width=Math.min(260,box.width);
    mentionMenu.style.width=width+"px";
    mentionMenu.style.left=Math.max(8,Math.min(rect.left||box.left,innerWidth-width-8))+"px";
    const bottom=rect.bottom||box.top+24,height=mentionMenu.offsetHeight;
    mentionMenu.style.top=Math.max(8,bottom+height+8<=innerHeight?bottom+5:(rect.top||box.top)-height-5)+"px";
    activeSuggestion(0);
  }
  for(const editor of [promptEditor]){
    editor.setAttribute("aria-autocomplete","list");editor.setAttribute("aria-controls",mentionMenu.id);editor.setAttribute("aria-expanded","false");
    editor.addEventListener("input",()=>showMentions(editor));
    function placeBesideChip(chip,after){
      const range=document.createRange(),sibling=after?chip.nextSibling:chip.previousSibling;
      if(sibling?.nodeType===Node.TEXT_NODE){
        const offset=after?(sibling.data.startsWith(" ")?1:0):sibling.length;
        range.setStart(sibling,offset);
      }else if(after)range.setStartAfter(chip);
      else range.setStartBefore(chip);
      range.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    }
    editor.addEventListener("click",event=>{
      const chip=event.target.closest(".image-tag"),selection=getSelection();
      if(chip&&selection.isCollapsed&&!event.shiftKey){
        const rect=chip.getBoundingClientRect();placeBesideChip(chip,event.clientX>=rect.left+rect.width/2);
      }
      showMentions(editor);
    });
    editor.addEventListener("keydown",event=>{
      if(event.key!=="End"||event.shiftKey||event.altKey)return;
      const selection=getSelection(),parent=selection.anchorNode?.parentElement;
      const chip=(selection.anchorNode?.nodeType===Node.ELEMENT_NODE?selection.anchorNode:parent)?.closest(".image-tag");
      if(chip&&editor.contains(chip)){event.preventDefault();placeBesideChip(chip,true);}
    });
    editor.addEventListener("keydown",event=>{
      if(!mentionState||mentionState.editor!==editor)return;
      if(event.key==="Escape"){event.preventDefault();event.stopPropagation();closeMentions();}
      else if(["ArrowDown","ArrowUp"].includes(event.key)&&mentionState.options.length){event.preventDefault();event.stopPropagation();activeSuggestion(mentionState.index+(event.key==="ArrowDown"?1:-1));}
      else if(event.key==="Enter"&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&mentionState.options.length){event.preventDefault();event.stopPropagation();chooseMention(mentionState.index);}
    });
    editor.addEventListener("blur",()=>closeMentions());
  }
  document.addEventListener("pointerdown",event=>{if(mentionState&&!mentionState.editor.contains(event.target)&&!mentionMenu.contains(event.target))closeMentions();});
  window.addEventListener("resize",closeMentions);
  // Rename in place; names travel with the layer when slots are compacted.
  function wireLayerRename(target,tile){
    const name=tile.querySelector(".tile-tag,.generation-layer-tag");
    name.classList.add("layer-name");name.removeAttribute("aria-hidden");
    const preview=tile.querySelector("img"),meta=document.createElement("div");
    meta.className="layer-meta";
    const role=document.createElement("span");role.className="layer-role";
    role.textContent=target==="source"?"Canvas":target==="inspiration"?"Inspiration":"Reference";
    const dimensions=document.createElement("span");dimensions.className="layer-dimensions";
    meta.append(role,dimensions);tile.append(meta);
    tile.dataset.layerRole=target==="source"?"canvas":target==="inspiration"?"inspiration":"reference";
    function syncDetails(){
      const ready=!preview.hidden&&preview.complete&&preview.naturalWidth>0&&preview.naturalHeight>0;
      dimensions.textContent=ready?preview.naturalWidth+" × "+preview.naturalHeight:"";
      dimensions.hidden=!ready;
      meta.hidden=preview.hidden||!preview.getAttribute("src");
    }
    preview.addEventListener("load",syncDetails);
    preview.addEventListener("error",syncDetails);
    new MutationObserver(syncDetails).observe(preview,{attributes:true,attributeFilter:["src","hidden"]});
    syncDetails();
    name.tabIndex=0;name.title="Double-click to rename";
    name.setAttribute("aria-label","Layer name. Double-click or press F2 to rename.");
    let editing=false,original="";
    function finish(commit){
      if(!editing)return;
      const proposed=name.textContent.replace(/[\r\n]+/g," ").trim().slice(0,120);
      editing=false;name.contentEditable="false";name.removeAttribute("data-renaming");
      name.textContent=original;
      if(commit&&proposed)layerNames[target]=proposed;
      syncImageTags();saveDraft("edit");
    }
    function begin(){
      if(editing||name.getAttribute("aria-disabled")==="true"||!internalTag(target))return;
      editing=true;original=layerName(target);name.textContent=original;name.contentEditable="plaintext-only";name.dataset.renaming="";
      name.focus();const range=document.createRange();range.selectNodeContents(name);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);
    }
    name.addEventListener("dblclick",event=>{event.preventDefault();event.stopPropagation();begin();});
    name.addEventListener("blur",()=>finish(true));
    name.addEventListener("keydown",event=>{
      if(!editing&&(event.key==="F2"||event.key==="Enter")){event.preventDefault();event.stopPropagation();begin();return;}
      if(!editing)return;
      event.stopPropagation();
      if(event.key==="Enter"||event.key==="Escape"){
        event.preventDefault();finish(event.key==="Enter");name.focus();
      }
    });
    name.addEventListener("beforeinput",event=>{
      if(event.inputType==="insertParagraph"||event.inputType==="insertLineBreak")event.preventDefault();
    });
  }
  for(const [target,tile] of inputTiles)wireLayerRename(target,tile);


  document.addEventListener("selectionchange", rememberPromptSelection);
  promptEditor.addEventListener("paste",pastePlainPrompt);
  promptEditor.addEventListener("drop", (event) => event.preventDefault());

  function pickFile(target) {
    if (workspaceReady?layerSwitchBlocked():$("run-btn").disabled) return;
    uploadTarget = target;
    $("file-input").click();
  }

  function setInputPreview(target, url, revokePrevious = true) {
    const tile = inputTiles.get(target);
    const preview = tile.querySelector("img");
    const previous = preview.getAttribute("src");
    if (url) preview.src = url;
    else preview.removeAttribute("src");
    preview.hidden = !url;
    tile.querySelector("span").hidden = Boolean(url);
    tile.querySelector(".input-remove").hidden = !url;
    tile.classList.toggle("has-image", Boolean(url));
    tile.querySelector(".input-slot").draggable = false;
    if (previous && revokePrevious) URL.revokeObjectURL(previous);
    syncImageTags();
    syncLayerPanel();
  }

  async function loadImage(file, target) {
    if(workspaceReady)return uploadWorkspaceImage(file,target);
    if ($("run-btn").disabled || (emptyLayer&&layerJobBusy())) return;
    const fillingEmpty=emptyLayer&&target===emptyLayer.id;
    preparingInputs.add("edit");
    renderStatus();
    try {
      const path = await uploadFile(file);
      const preview = URL.createObjectURL(file);
      if(fillingEmpty&&emptyLayer){
        await fillEmptyLayer(path,preview,null);return true;
      }
      const clearedMask = setUploadedImage(target, path, preview);

      if (clearedMask) queueNotice("Mask cleared. Masks require a single input image.");
      return true;
    } catch (err) {
      queueNotice(err.message || String(err));
    } finally {
      preparingInputs.delete("edit");
      renderStatus();
    }
  }

  function setUploadedImage(target, path, preview) {
    if (target === "source") {
      state.sourcePath = path;
      showSource(preview);
    } else {
      state.refPaths[target] = path;
      resetOutpaint(false);
    }
    const clearedMask = target !== "source" && (state.brushOn || maskActions.length > 0);
    if (clearedMask) clearMask();
    setInputPreview(target, preview);
    if(workspaceReady&&target==="source"&&!switchingLayers){
      documentCommands.commit("Set source image",()=>{
        let layer=layerById(selectedLayerId);
        if(!layer||!layer.path){layer={id:newLayerId(),name:nextLayerName(),path:null};workspaceLayers.push(layer);selectedLayerId=layer.id;emptyLayer=null;}
        delete layer.cropRecipe;layer.path=path;layer.working=null;delete layer.transparent;
      });
      persistWorkspaceLayers();syncRequestRefs();syncLayerPanel();
    }
    saveDraft("edit");
    return clearedMask;
  }

  function removeInput(target) {
    const previousTags=new Map([...inputTiles.keys()].map(key=>[key,imageTag(key)]));
    const removedTag=previousTags.get(target);
    const remaining=[...inputTiles.keys()].filter(key=>key!==target&&imageTag(key)).map(key=>({key,name:layerName(key),path:key==="source"?state.sourcePath:state.refPaths[key],preview:inputTiles.get(key).querySelector("img").getAttribute("src")}));
    const slots=[...inputTiles.keys()], mapping=new Map(remaining.map((image,i)=>[image.key,slots[i]]));
    // A layer removed by the user also removes its prompt references.
    for(const chip of promptEditor.querySelectorAll(".image-tag")){
      const key=chip.dataset.target;
      if(key===target)chip.remove();
      else if(mapping.has(key))chip.dataset.target=mapping.get(key);
    }
    if (target === "source") {
      state.sourcePath = null;
      workingCanvas = null;
      const img = $("source-img");
      img.hidden = true;
      img.onload = null;
      img.removeAttribute("src");
      resetOutpaint(false);

      clearMask();
      updatePreview();
    } else {
      state.refPaths[target] = null;
    }
    setInputPreview(target, null);
    for(const key of slots)delete layerNames[key];
    remaining.forEach((image,i)=>layerNames[slots[i]]=image.name);
    if(remaining.length){
      const sourceChanged=remaining[0].key!=="source";
      state.sourcePath=remaining[0].path;
      for(let i=1;i<slots.length;i++)state.refPaths[slots[i]]=remaining[i]?.path||null;
      if(sourceChanged)showSource(remaining[0].preview);
      for(let i=0;i<slots.length;i++)setInputPreview(slots[i],remaining[i]?.preview||null,false);
    }
    const remap=new Map(remaining.map((image,i)=>[previousTags.get(image.key),imageTag(slots[i])]));
    const walker=document.createTreeWalker(promptEditor,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){const node=walker.currentNode;if(!node.parentElement.closest(".image-tag"))node.data=node.data.replace(/<image_\d+>/g,tag=>tag===removedTag?"":remap.get(tag)||tag)}
    syncImageTags();

    saveDraft("edit");
  }

  function enableImageDrop(element, target) {
    const isStage=element.id==="preview-stage";
    const allowed=()=>!workflowStatus[activeMode].busy&&(!isStage||$("empty-stage-entry").hidden||canAddCanvasImages());
    const clear=()=>element.classList.remove("drag-over");
    const paint=(event)=>{
      event.preventDefault();
      const active=allowed()&&event.dataTransfer.types.includes("Files");
      event.dataTransfer.dropEffect=active?"copy":"none";
      element.classList.toggle("drag-over",active);
    };
    element.addEventListener("dragenter",paint);
    element.addEventListener("dragover",paint);
    element.addEventListener("dragleave",event=>{if(!element.contains(event.relatedTarget))clear();});
    if(isStage){
      window.addEventListener("dragend",clear);
      window.addEventListener("drop",clear);
      window.addEventListener("blur",clear);
    }
    element.addEventListener("drop", (event) => {
      event.preventDefault();
      clear();
      if(!allowed())return;
      const files = event.dataTransfer.files;
      if (!files.length) return;
      if (element.id === "preview-stage" && backgroundMode) return selectBackgroundFiles(files);
      if (element.id === "preview-stage" && (activeMode==="generate" || !$("empty-stage-entry").hidden)) return addCanvasFiles([...files]);
      if (files.length !== 1) {
        const report = activeMode === "edit" ? setStatus : generationStatus;
        report("Drop one image at a time.");
        return;
      }
      if (activeMode === "generate") return;
      return loadImage(files[0], target);
    });
  }


  for (const [target, tile] of inputTiles) {
    const slot = tile.querySelector(".input-slot");
    slot.addEventListener("pointerdown", rememberPromptSelection);
    slot.onclick = () => {
      if ($("run-btn").disabled) return;
      if (imageTag(target)) {
        if(activeMode==="generate"){if(layerJobBusy())return;setMode("edit");}
        if($("studio-history").matches(":popover-open")) $("studio-history").hidePopover();
        insertImageTag(target);
      }
      else pickFile(target);
    };
    tile.querySelector(".input-remove").onclick = () => {
      if ($("run-btn").disabled) return;
      removeInput(target);
      slot.focus();
      setStatus("Idle");
    };
    enableImageDrop(tile, target);
  }
  $("file-input").onchange = (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) return loadImage(file, uploadTarget);
  };
  enableImageDrop($("preview-stage"), "source");

  function showSource(preview) {
    workingCanvas = null;
    resetOutpaint(false);
    const img = $("source-img");
    img.onload = () => {
      sizeMaskCanvas();
      const layer=layerById(selectedLayerId);
      if(workspaceReady&&layer?.path&&layer.path===state.sourcePath&&!layer.referenceOnly&&img.currentSrc===img.src){
        let hydrated=false;
        documentCommands.hydrate(()=>{
          const {width,height}=layerPixelSize(layer,img);
          hydrated=ensureCompositionSize(width,height);
          if(typeof layer.transparent!=="boolean"){
            try{layer.transparent=imageHasAlpha(img);hydrated=true;}catch{}
          }
        });
        if(hydrated)persistWorkspaceLayers();
      }
      if(editorReady)updatePreview();
    };
    img.src = preview;
    img.hidden = false;

    clearMask();
    if (docState.result) showResultImage(null);
    updatePreview();
  }

  // ---------- masking ----------
  const maskCanvas = $("mask-canvas");
  const brushOutline = $("mask-brush-outline");
  const brushSize = $("mask-size");
  const maskStage = $("preview-stage");
  const mctx = maskCanvas.getContext("2d", { willReadFrequently: true });
  const maskTools = [...$("mask-tools").querySelectorAll("[data-mask-tool]")];
  const hasReferences = () => Object.values(state.refPaths).some(Boolean);
  let maskActions = [];
  let maskRevision = 0;
  let maskStep = 0;
  let maskTool = "brush";
  let samGroup=null, samBusy=false, samTicket=0, samDrag=null;
  const isSamTool=()=>maskTool==="object"||maskTool==="box";
  function resetSamGroup(){
    samTicket++;samGroup=null;samBusy=false;samDrag=null;
    $("sam-box").hidden=true;
    maskCanvas.removeAttribute("data-sam-busy");
    $("tool-finish-mask").disabled=false;
    $("sam-status").textContent="Click an area of similar color";
  }
  function samPoint(event){
    const p=brushPos(event);
    return [Math.max(0,Math.min(1,p.x)),Math.max(0,Math.min(1,p.y))];
  }
  function updateSamBox(a,b){
    const r=maskCanvas.getBoundingClientRect(),s=maskStage.getBoundingClientRect(),el=$("sam-box");
    Object.assign(el.style,{left:(r.left-s.left+Math.min(a[0],b[0])*r.width)+"px",top:(r.top-s.top+Math.min(a[1],b[1])*r.height)+"px",width:Math.abs(a[0]-b[0])*r.width+"px",height:Math.abs(a[1]-b[1])*r.height+"px"});
    el.hidden=false;
  }
  function newSamGroup(){
    const image=$("source-img"),base=document.createElement("canvas");
    const size=layerPixelSize(editorLayer(),image);base.width=size.width;base.height=size.height;
    paintMask(base.getContext("2d"),base.width,base.height);
    return {source:state.sourcePath,base,points:[],box:null,revision:maskRevision,subtract:$("sam-operation").getAttribute("aria-pressed")==="true"};
  }
  async function samSelect(point=null,box=null){
    if(samBusy||!state.brushOn||!isSamTool()||bgCorrection||!state.sourcePath)return;
    if(!samGroup||samGroup.source!==state.sourcePath||samGroup.revision!==maskRevision||box) samGroup=newSamGroup();
    const g=samGroup;
    const label=$("sam-negative").getAttribute("aria-pressed")==="true"?0:1;
    if(point && !label && !g.box && !g.points.some(p=>p[2])){$("sam-status").textContent="Include a color region first";return;}
    const points=point?[...g.points,[...point,label]]:g.points;
    const bounds=box||g.box;
    if(!points.length&&!bounds)return;
    if(points.length>64){$("sam-status").textContent="Start a new selection to continue";return;}
    const ticket=++samTicket, revision=maskRevision;
    samBusy=true;maskCanvas.setAttribute("data-sam-busy","");
    $("tool-finish-mask").disabled=true;syncCancelButtons();
    $("sam-status").textContent="Selecting…";
    try{
      const source=await materializeLayerInput(editorLayer(),g.source);
      if(ticket!==samTicket||state.sourcePath!==g.source)return;
      const response=await fetch("/local/segment",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source,points,box:bounds,grow:Number($("sam-grow").value),smooth:Number($("sam-smooth").value)}),signal:AbortSignal.timeout(60000)});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Color selection failed");
      const image=new Image();image.src=data.mask;await image.decode();
      if(ticket!==samTicket||state.sourcePath!==g.source||maskRevision!==revision||!state.brushOn||!isSamTool())return;
      const merged=document.createElement("canvas");merged.width=g.base.width;merged.height=g.base.height;
      const ctx=merged.getContext("2d");ctx.drawImage(g.base,0,0);
      ctx.globalCompositeOperation=g.subtract?"destination-out":"source-over";
      ctx.drawImage(image,0,0,merged.width,merged.height);
      ctx.globalCompositeOperation="source-over";
      // Each refinement becomes an undoable full selection snapshot, retaining
      // the mask that existed before this object was selected.
      commitMaskAction({type:"region",image:merged,replace:true});
      g.points=points;g.box=bounds;g.revision=maskRevision;
      $("sam-status").textContent=data.simulated?"Sample selected":(data.cached?"Refined":"Selected")+" · "+Math.round(data.total_ms)+" ms";
      saveMaskDraft();
    }catch(error){if(ticket===samTicket)$("sam-status").textContent=error.message||"Color selection failed";}
    finally{if(ticket===samTicket){samBusy=false;maskCanvas.removeAttribute("data-sam-busy");$("tool-finish-mask").disabled=false;syncCancelButtons();}}
  }
  $("sam-positive").onclick=()=>{$("sam-positive").setAttribute("aria-pressed","true");$("sam-negative").setAttribute("aria-pressed","false");};
  $("sam-negative").onclick=()=>{$("sam-positive").setAttribute("aria-pressed","false");$("sam-negative").setAttribute("aria-pressed","true");};
  $("sam-new").onclick=()=>{resetSamGroup();$("sam-positive").click();};
  $("sam-operation").onclick=()=>{
    resetSamGroup();
    const el=$("sam-operation"),subtract=el.getAttribute("aria-pressed")!=="true";
    el.setAttribute("aria-pressed",String(subtract));el.textContent=subtract?"Subtract":"Add";
    $("sam-positive").click();
  };
  for(const id of ["grow","smooth"]){
    const el=$("sam-"+id);
    el.oninput=()=>{$("sam-"+id+"-value").textContent=el.value+(id==="grow"?" px":"");};
    el.onchange=()=>{if(samGroup)void samSelect();};
  }
  let spacePanning = false;
  const isPanning = () => spacePanning || maskTool === "pan";

  function setSpacePanning(active) {
    spacePanning = active;
    maskCanvas.classList.toggle("pannable", isPanning());
    if (active) brushOutline.hidden = true;
  }
  let squareBrush = false;
  let hasMask = false;
  let drawingPointer = null;
  let reviewingMask = false;
  let maskZoom = 1;
  let maskPan = { x: 0, y: 0 };
  let panDrag = null;
  state.brushOn = false;

  function updateFeatherPreview(){
    const radius=Number($("mask-feather").value)||0;
    const nativeWidth=layerPixelSize(editorLayer(),$("source-img")).width;
    const scale=radius&&nativeWidth&&maskSurface?maskSurface.width/nativeWidth:0;
    // The viewport transform scales the feather along with the selection.
    maskCanvas.style.filter=bgCorrection||!scale?"":"blur("+(radius*scale/3)+"px)";
    $("mask-feather-value").textContent=radius+" px";
  }
  $("mask-feather").oninput=()=>{
    updateFeatherPreview();
    if(layerMaskMode)scheduleCompositionRender();else saveMaskDraft();
  };
  let maskSurface=null,maskScreenGeometry=null;
  let zoomSliderFrame=0,zoomSliderRequest=null,zoomMotionFrame=0,zoomMotion=null;
  function sizeMaskCanvas() {
    const img=bgCorrection?bgCorrection.original:$("source-img");
    if(maskCanvas.hidden||img.hidden||!img.naturalWidth)return;
    const bounds=maskStage.getBoundingClientRect();
    const scale=Math.min(bounds.width/img.naturalWidth,bounds.height/img.naturalHeight);
    if(!scale)return;
    const layer=compositionActive()&&!bgCorrection?editorLayer():null;
    const placed=layer?.path?compPlacement(layer,img):null;
    if(maskSurface?.placed&&!placed)compCanvas().style.removeProperty("transform");
    const sx=placed?bounds.width/compositionSize.width:scale,sy=placed?bounds.height/compositionSize.height:scale;
    const width=placed?placed.w*sx:img.naturalWidth*scale,height=placed?placed.h*sy:img.naturalHeight*scale;
    maskSurface={bounds,width,height,placed:!!placed,
      cx:placed?(placed.x+placed.w/2)*sx:bounds.width/2,
      cy:placed?(placed.y+placed.h/2)*sy:bounds.height/2,
      angle:placed?placed.angle:0,flipX:!!placed&&!!layer.flipX,flipY:!!placed&&!!layer.flipY};
    Object.assign(maskCanvas.style,{left:(maskSurface.cx-width/2)+"px",top:(maskSurface.cy-height/2)+"px",
      right:"auto",bottom:"auto",margin:"0",width:width+"px",height:height+"px"});
    updateFeatherPreview();
    paintMaskViewport();

    // Preview density does not depend on zoom. Export still uses the original image dimensions.
    const density=Math.min(2,Math.max(1,devicePixelRatio*1.5),Math.sqrt(2400000/(width*height)));
    const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density));
    if(maskCanvas.width===w&&maskCanvas.height===h)return;
    maskCanvas.width=w;maskCanvas.height=h;
    if(bgCorrection||hasMask||drawingPointer!==null)redrawMask();
  }
  function paintMaskViewport(){
    const m=maskSurface;
    if(!m)return;
    const dx=maskPan.x*m.width,dy=maskPan.y*m.height;
    const tx=(m.cx-m.bounds.width/2)*(maskZoom-1)+dx;
    const ty=(m.cy-m.bounds.height/2)*(maskZoom-1)+dy;
    const matrix="translate3d("+tx+"px,"+ty+"px,0) rotate("+m.angle+"deg) scale("
      +(m.flipX?-maskZoom:maskZoom)+","+(m.flipY?-maskZoom:maskZoom)+")";
    maskCanvas.style.transform=matrix;
    if(m.placed)compCanvas().style.transform="translate3d("+dx+"px,"+dy+"px,0) scale("+maskZoom+")";
    const geometry={x:m.bounds.left+m.cx+tx,y:m.bounds.top+m.cy+ty,w:m.width*maskZoom,h:m.height*maskZoom,angle:m.angle,flipX:m.flipX,flipY:m.flipY};
    maskScreenGeometry=geometry;
  }
  function resetMaskPlacement(){
    if(!maskSurface)return;
    const placed=maskSurface.placed;
    maskSurface=maskScreenGeometry=null;
    clearBrushPointer();
    for(const key of ["left","top","right","bottom","margin","width","height","transform"])maskCanvas.style.removeProperty(key);
    if(placed&&editorReady)compCanvas().style.removeProperty("transform");
  }
  function applyMaskView(brushing) {
    if(!brushing&&maskCanvas.hidden)resetMaskPlacement();
    const limit=(maskZoom-1)/2;
    maskPan.x=Math.max(-limit,Math.min(limit,maskPan.x));
    maskPan.y=Math.max(-limit,Math.min(limit,maskPan.y));
    maskStage.classList.toggle("mask-zoomed",brushing&&maskZoom>1);
    maskStage.style.setProperty("--mask-zoom",maskZoom);
    maskStage.style.setProperty("--mask-pan-x",maskPan.x*100+"%");
    maskStage.style.setProperty("--mask-pan-y",maskPan.y*100+"%");
    $("mask-zoom-out").disabled=maskZoom<=1;
    $("mask-zoom-in").disabled=maskZoom>=4;
    const pct=Math.round(maskZoom*100)+"%",label=$("mask-zoom-reset");
    if(label.textContent!==pct)label.textContent=pct;
    paintMaskViewport();
  }
  function zoomMask(value,event) {
    if(drawingPointer!==null||panDrag)return;
    if(!maskSurface)sizeMaskCanvas();
    if(!maskSurface)return;
    const zoom=Math.max(1,Math.min(4,value)),m=maskSurface;
    const x=event?(event.clientX-m.bounds.left-m.bounds.width/2)/m.width:0;
    const y=event?(event.clientY-m.bounds.top-m.bounds.height/2)/m.height:0;
    const scale=zoom/maskZoom;
    maskPan={x:x+(maskPan.x-x)*scale,y:y+(maskPan.y-y)*scale};
    maskZoom=zoom;
    applyMaskView(true);
  }

  $("mask-zoom-in").onclick = () => stepCanvasZoom(Math.SQRT2);
  $("mask-zoom-out").onclick = () => stepCanvasZoom(1/Math.SQRT2);
  $("mask-zoom-reset").onclick = () => void editorZoomTo(1);
  maskCanvas.addEventListener("wheel", canvasWheelZoom, { passive: false });

  function brushPos(event) {
    const g=maskScreenGeometry;
    if(!g)return {x:-1,y:-1};
    const a=-g.angle*Math.PI/180,x=event.clientX-g.x,y=event.clientY-g.y;
    return {x:.5+(x*Math.cos(a)-y*Math.sin(a))/g.w*(g.flipX?-1:1),
      y:.5+(x*Math.sin(a)+y*Math.cos(a))/g.h*(g.flipY?-1:1)};
  }

  function drawMaskStroke(ctx, width, height, action) {
    const [first, ...rest] = action.points;
    const size = action.width * width;
    const x = first.x * width;
    const y = first.y * height;
    if(action.hardness!==undefined&&action.hardness<100){
      const radius=Math.max(.5,size/2),hard=Math.max(0,Math.min(.999,action.hardness/100)),stamp=(px,py)=>{
        const gradient=ctx.createRadialGradient(px,py,0,px,py,radius);
        gradient.addColorStop(0,"#fff");gradient.addColorStop(hard,"#fff");gradient.addColorStop(1,"rgba(255,255,255,0)");
        ctx.fillStyle=gradient;ctx.fillRect(px-radius,py-radius,radius*2,radius*2);
      };
      stamp(x,y);let px=x,py=y;
      for(const pt of rest){const dx=pt.x*width-px,dy=pt.y*height-py,steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(1,radius*.28)));for(let j=1;j<=steps;j++)stamp(px+dx*j/steps,py+dy*j/steps);px+=dx;py+=dy;}
      ctx.fillStyle="#fff";return;
    }
    if (action.square) {
      const stamp = (px, py) => ctx.fillRect(px - size / 2, py - size / 2, size, size);
      stamp(x, y);
      let previousX = x;
      let previousY = y;
      for (const point of rest) {
        const dx = point.x * width - previousX;
        const dy = point.y * height - previousY;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (size / 4)));
        for (let step = 1; step <= steps; step++) stamp(previousX + dx * step / steps, previousY + dy * step / steps);
        previousX += dx;
        previousY += dy;
      }
      return;
    }
    ctx.beginPath();
    if (!rest.length) {
      ctx.arc(x, y, size / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.lineWidth = size;
    ctx.moveTo(x, y);
    for (const point of rest) ctx.lineTo(point.x * width, point.y * height);
    ctx.stroke();
  }

  function paintMask(ctx, width, height, actions=maskActions, step=maskStep) {
    ctx.save();
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = ctx.strokeStyle = "#fff";
    ctx.lineCap = ctx.lineJoin = "round";
    for (let i = 0; i < step; i++) {
      const action = actions[i];
      if (action.type === "full") {
        ctx.globalCompositeOperation="source-over";ctx.fillRect(0,0,width,height);
      } else if (action.type === "clear") {
        ctx.clearRect(0, 0, width, height);
      } else if (action.type === "invert") {
        ctx.globalCompositeOperation = "xor";
        ctx.fillRect(0, 0, width, height);
      } else if (action.type === "region") {
        if(action.replace)ctx.clearRect(0,0,width,height);
        ctx.globalCompositeOperation = "source-over";
        ctx.drawImage(action.image, 0, 0, width, height);
      } else {
        ctx.globalCompositeOperation = action.type === "eraser" ? "destination-out" : "source-over";
        drawMaskStroke(ctx, width, height, action);
      }
    }
    ctx.restore();
  }

  function redrawMask() {
    if(bgCorrection){
      const c=bgCorrection,w=maskCanvas.width,h=maskCanvas.height;
      paintMask(mctx,w,h,c.actions,c.step);
      if(c.preview){
        mctx.save();mctx.globalCompositeOperation="destination-over";mctx.fillStyle="#000";mctx.fillRect(0,0,w,h);mctx.restore();
      }else{
        // Reveal source pixels during correction and tint only the selected background.
        mctx.save();mctx.globalCompositeOperation="source-out";mctx.fillStyle="rgba(137,104,225,.42)";mctx.fillRect(0,0,w,h);mctx.globalCompositeOperation="destination-over";mctx.drawImage(c.original,0,0,w,h);mctx.restore();
      }
      return;
    }
    if(layerMaskMode)scheduleCompositionRender();
    paintMask(mctx, maskCanvas.width, maskCanvas.height);
    mctx.save();
    mctx.globalCompositeOperation = "source-in";
    mctx.fillStyle = "#b398ff";
    mctx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
    mctx.restore();
  }

  function syncMask() {
    if(bgCorrection){redrawMask();updatePreview();return;}
    maskRevision++;
    redrawMask();
    hasMask = maskStep > 0 && mctx.getImageData(0, 0, maskCanvas.width, maskCanvas.height).data.some((value, index) => index % 4 === 3 && value >= 128);
    $("layer-mask").hidden = !hasMask;
    if (hasMask) {
      const sample = document.createElement("canvas");
      sample.width = 48;
      sample.height = 48;
      const scale = Math.min(48 / maskCanvas.width, 48 / maskCanvas.height);
      const width = maskCanvas.width * scale;
      const height = maskCanvas.height * scale;
      sample.getContext("2d").drawImage(maskCanvas, (48 - width) / 2, (48 - height) / 2, width, height);
      const thumbnail = document.createElement("img");
      thumbnail.alt = "";
      thumbnail.src = sample.toDataURL();
      $("layer-mask-thumb").replaceChildren(thumbnail);
    } else {
      reviewingMask = false;
      mctx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
      $("layer-mask-thumb").replaceChildren();
    }
    updatePreview();
  }

  function addMaskAction(action) {
    if(bgCorrection){const c=bgCorrection;c.actions.splice(c.step,c.actions.length-c.step,action);c.step++;return;}
    maskActions.splice(maskStep, maskActions.length - maskStep, action);
    maskStep++;
  }

  function commitMaskAction(action) {
    if (drawingPointer !== null || layerMaskOpening || layerMaskMode&&compositionBusy) return;
    addMaskAction(action);
    syncMask();
  }

  function createMaskRegion(point, connected) {
    const source = $("source-img");
    const region = document.createElement("canvas");
    const size=layerPixelSize(editorLayer(),source);
    const width = region.width = size.width;
    const height = region.height = size.height;
    const ctx = region.getContext("2d", { willReadFrequently: true });
    drawLayerPixels(ctx,editorLayer()||{},source,0,0,width,height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const selection = ctx.createImageData(width, height);
    const x = Math.min(width - 1, Math.max(0, Math.floor(point.x * width)));
    const y = Math.min(height - 1, Math.max(0, Math.floor(point.y * height)));
    const start = y * width + x;
    const tolerance = $("mask-tolerance").valueAsNumber * 2.55;
    function select(index) {
      const offset = index * 4;
      const sample = start * 4;
      for (let channel = 0; channel < 4; channel++) {
        if (Math.abs(pixels[offset + channel] - pixels[sample + channel]) > tolerance) return false;
      }
      selection.data.fill(255, offset, offset + 4);
      return true;
    }

    if (connected) {
      const visited = new Uint8Array(width * height);
      const queue = new Int32Array(width * height);
      let length = 0;
      function visit(index) {
        if (visited[index]) return;
        visited[index] = 1;
        if (select(index)) queue[length++] = index;
      }
      visit(start);
      for (let head = 0; head < length; head++) {
        const index = queue[head];
        if (index % width > 0) visit(index - 1);
        if (index % width < width - 1) visit(index + 1);
        if (index >= width) visit(index - width);
        if (index < width * (height - 1)) visit(index + width);
      }
    } else {
      for (let index = 0; index < width * height; index++) select(index);
    }
    ctx.putImageData(selection, 0, 0);
    return region;
  }

  let brushPointer=null,brushFrame=0,strokeFrame=0;
  function clearBrushPointer(){
    brushPointer=null;
    cancelAnimationFrame(brushFrame);brushFrame=0;
    brushOutline.hidden=true;
  }
  function paintBrushPointer(){
    const event=brushPointer;
    const isBrush=!spacePanning&&(maskTool==="brush"||maskTool==="eraser");
    const point=event&&brushPos(event),inside=point&&point.x>=0&&point.x<1&&point.y>=0&&point.y<1;
    brushOutline.hidden=!event||!(state.brushOn||bgCorrection)||!isBrush||!inside||event.pointerType==="touch";
    if(brushOutline.hidden)return;
    const stage=maskSurface.bounds;
    const stroke=drawingPointer===event.pointerId?(bgCorrection?bgCorrection.actions[bgCorrection.step-1]:maskActions[maskStep-1]):null;
    const diameter=stroke?stroke.width*maskScreenGeometry.w:brushSize.valueAsNumber;
    brushOutline.style.transform="translate3d("+(event.clientX-stage.left-diameter/2)+"px,"+(event.clientY-stage.top-diameter/2)+"px,0)";
    const size=diameter+"px";
    if(brushOutline.style.width!==size)brushOutline.style.width=brushOutline.style.height=size;
    brushOutline.classList.toggle("square",stroke?.square??squareBrush);
  }
  function showBrushOutline(event){
    brushPointer=event;
    if(!brushFrame)brushFrame=requestAnimationFrame(()=>{brushFrame=0;paintBrushPointer();});
  }
  maskCanvas.addEventListener("pointerenter",showBrushOutline);
  for(const type of ["pointerleave","pointercancel"])maskCanvas.addEventListener(type,clearBrushPointer);

  maskCanvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drawingPointer !== null || bgCorrection?.saving || (layerMaskMode&&(compositionBusy||layerMaskOpening))) return;
    stopCanvasZoomMotion();
    if(!maskSurface)sizeMaskCanvas();
    if(!maskSurface)return;
    if (isPanning()) {
      if (panDrag || maskZoom === 1) return;
      panDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, start: { ...maskPan } };
      maskCanvas.setPointerCapture(event.pointerId);
      maskCanvas.classList.add("panning");
      return;
    }
    const point = brushPos(event);
    if(isSamTool()){
      if(bgCorrection||samBusy)return;
      if(maskTool==="box"){
        const p=samPoint(event);samDrag={id:event.pointerId,start:p};
        maskCanvas.setPointerCapture(event.pointerId);updateSamBox(p,p);
      }else void samSelect(samPoint(event));
      return;
    }
    if (maskTool === "fill" || maskTool === "color") {
      commitMaskAction({ type: "region", image: createMaskRegion(point, maskTool === "fill") });
      return;
    }
    drawingPointer = event.pointerId;
    maskCanvas.setPointerCapture(drawingPointer);
    addMaskAction({
      type: maskTool, square: squareBrush,
      width: brushSize.valueAsNumber / maskScreenGeometry.w,
      hardness:bgCorrection?Number($("bg-brush-hardness").value):undefined,
      points: [point],
    });
    redrawMask();
  });
  maskCanvas.addEventListener("pointermove", (event) => {
    if(samDrag?.id===event.pointerId){updateSamBox(samDrag.start,samPoint(event));return;}
    if (panDrag?.id === event.pointerId) {
      maskPan.x=panDrag.start.x+(event.clientX-panDrag.x)/maskSurface.width;
      maskPan.y=panDrag.start.y+(event.clientY-panDrag.y)/maskSurface.height;
      applyMaskView(true);
      return;
    }
    showBrushOutline(event);
    if (event.pointerId !== drawingPointer) return;
    const action=bgCorrection?bgCorrection.actions[bgCorrection.step-1]:maskActions[maskStep-1];
    const events=event.getCoalescedEvents?.();
    for(const sample of events?.length?events:[event])action.points.push(brushPos(sample));
    if(!strokeFrame)strokeFrame=requestAnimationFrame(()=>{strokeFrame=0;if(drawingPointer!==null)redrawMask();});
  });
  function finishStroke(event) {
    if(samDrag?.id===event.pointerId){
      const a=samDrag.start,b=samPoint(event);samDrag=null;$("sam-box").hidden=true;
      if(event.type==="pointerup"&&Math.abs(a[0]-b[0])>.005&&Math.abs(a[1]-b[1])>.005)
        void samSelect(null,[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])]);
      return;
    }
    if (panDrag?.id === event.pointerId) {
      panDrag = null;
      maskCanvas.classList.remove("panning");
      return;
    }
    if (event.pointerId !== drawingPointer) return;
    cancelAnimationFrame(strokeFrame);strokeFrame=0;
    drawingPointer = null;
    syncMask();
  }
  maskCanvas.addEventListener("pointerup", finishStroke);
  maskCanvas.addEventListener("pointercancel", finishStroke);
  maskCanvas.addEventListener("lostpointercapture", finishStroke);
  new ResizeObserver(()=>sizeMaskCanvas()).observe(maskStage);

  function setMaskMode(enabled) {
    if(enabled&&editorReady){editorMode="mask";editorHand=false;editorZoom=1;editorPan={x:0,y:0};}
    else if(editorMode==="mask")editorMode="select";
    state.brushOn = enabled;
    if (!enabled) {
      resetSamGroup();
      setSpacePanning(false);
      const pointer = panDrag?.id;
      panDrag = null;
      if (pointer != null && maskCanvas.hasPointerCapture(pointer)) maskCanvas.releasePointerCapture(pointer);
      maskCanvas.classList.remove("panning");
      maskZoom = 1;
      maskPan = { x: 0, y: 0 };
    }
    updatePreview();
  }

  function clearMask() {
    resetSamGroup();
    const pointer = drawingPointer;
    drawingPointer = null;
    if (pointer !== null && maskCanvas.hasPointerCapture(pointer)) maskCanvas.releasePointerCapture(pointer);
    maskActions = [];
    maskStep = 0;
    syncMask();
    setMaskMode(false);
  }

  function changeMaskStep(delta) {
    if(layerResetPending)return;
    if(bgCorrection){const c=bgCorrection;if(drawingPointer===null&&!c.saving&&c.step+delta>=1&&c.step+delta<=c.actions.length){c.step+=delta;syncMask();}return;}
    if (drawingPointer !== null || layerMaskMode&&compositionBusy || maskStep + delta < (layerMaskBefore?.step??0) || maskStep + delta > maskActions.length) return;
    maskStep += delta;
    syncMask();
  }

  for (const button of maskTools) {
    button.onclick = () => {
      if(bgCorrection && ["object","box"].includes(button.dataset.maskTool))return;
      if(maskTool!==button.dataset.maskTool && !(isSamTool()&&["object","box"].includes(button.dataset.maskTool)))resetSamGroup();
      maskTool = button.dataset.maskTool;
      $("sam-controls").hidden=!isSamTool();
      for (const choice of maskTools) choice.setAttribute("aria-pressed", String(choice === button));
      const pickingColor = maskTool === "fill" || maskTool === "color";
      $("mask-tolerance-control").hidden = !pickingColor;
      const panning = maskTool === "pan";
      maskCanvas.classList.toggle("pannable", isPanning());
      $("mask-size-control").hidden = $("mask-shape").hidden = pickingColor || panning || isSamTool();
      if(editorReady&&state.brushOn)syncEditorControls();
    };
  }
  $("mask-shape").onclick = () => {
    squareBrush = !squareBrush;
    $("mask-shape").textContent = squareBrush ? "Square" : "Round";
  };
  for (const setting of ["size", "tolerance", "overlay"]) {
    const slider = $("mask-" + setting);
    slider.oninput = () => {
      $("mask-" + setting + "-value").value = slider.value + (setting === "overlay" ? "%" : "");
      if (setting === "overlay") maskCanvas.style.setProperty("--mask-opacity", slider.valueAsNumber / 100);
    };
  }
  $("mask-undo").onclick = () => changeMaskStep(-1);
  $("mask-redo").onclick = () => changeMaskStep(1);
  $("mask-invert").onclick = () => commitMaskAction({ type: "invert" });
  $("mask-clear").onclick = () => commitMaskAction({ type: "clear" });

  $("tool-brush").onclick = () => {
    if(backgroundMode && !upscaleMode && docState.result?.mode==="background")return void startBackgroundCorrection();
    if (!state.sourcePath) return;
    reviewingMask = false;
    setMaskMode(true);
    setStatus("Idle");
    $("mask-panel-title").focus({ preventScroll: true });
  };
  $("tool-finish-mask").onclick = () => {
    if(layerMaskMode)return void commitCompositionMask();
    if(bgCorrection)return void applyCorrectedBackground();
  };
  promptEditor.addEventListener("focus",()=>{
    if(state.brushOn&&!layerMaskMode&&!bgCorrection&&drawingPointer===null)exitSelectionTool();
  });
  $("mask-exit-secondary").onclick=()=>{if(layerMaskMode)cancelCompositionMask();else if(bgCorrection&&!bgCorrection.saving){endBackgroundCorrection();leaveBackgroundMode();updatePreview();}};
  function exitSelectionTool(){
    reviewingMask=false;setMaskMode(false);saveMaskDraft();
  }
  async function leaveMaskForTool(){
    if(layerMaskOpening||drawingPointer!==null)return false;
    if(layerMaskMode){
      if(samBusy||samDrag)resetSamGroup();
      if(!await commitCompositionMask())return false;
    }
    if(state.brushOn)exitSelectionTool();
    else if(reviewingMask){reviewingMask=false;updatePreview();}
    return true;
  }


  $("mask-review-toggle").onclick = () => {
    reviewingMask = !reviewingMask;
    updatePreview();
  };
  $("tool-clear-mask").onclick = () => commitMaskAction({ type: "clear" });
  $("layer-mask-del").onclick = (event) => { event.stopPropagation(); commitMaskAction({ type: "clear" }); };

  function captureSelectionRaster() {
    if (!hasMask) return null;
    const img = $("source-img");
    const out = document.createElement("canvas");
    const size=layerPixelSize(editorLayer(),img);
    out.width = size.width;
    out.height = size.height;
    const ctx = out.getContext("2d");
    paintMask(ctx, out.width, out.height);
    const mask = ctx.getImageData(0, 0, out.width, out.height);
    for (let i = 0; i < mask.data.length; i += 4) {
      const pixel = mask.data[i + 3] >= 128 ? 255 : 0;
      mask.data[i] = mask.data[i + 1] = mask.data[i + 2] = pixel;
      mask.data[i + 3] = 255;
    }
    ctx.putImageData(mask, 0, 0);
    return out;
  }
  async function uploadSelectionRaster(out){
    if(!out)return null;
    const blob=await new Promise(resolve=>out.toBlob(resolve,"image/png"));
    if(!blob)throw Error("Could not encode the selection.");
    return uploadFile(blob,true);
  }

  // ---------- result navigation ----------
  async function makeThumbnail(uri) {
    const image = new Image();
    image.src = uri;
    try {
      await image.decode();
      const crop = Math.min(image.naturalWidth, image.naturalHeight);
      const side = Math.min(448, crop);
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = side;
      const context = canvas.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2,
        crop, crop, 0, 0, side, side);
      return canvas.toDataURL("image/webp", .90);
    } catch {
      return null;
    }
  }

  function resultThumbnail(result, className, label, select) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-current", String(result === docState.result));
    button.title = label;
    button.onclick = () => {
      select();
    };
    const img = document.createElement("img");
    img.alt = "";
    button.append(img);
    result.thumbnail.then(uri => { if (uri) img.src = uri; });
    return button;
  }

  const historyStrip = $("history-strip");

  function updateHistoryOverflow() {
    const above = historyStrip.scrollTop;
    const below = historyStrip.scrollHeight - historyStrip.clientHeight - above;
    historyStrip.style.setProperty("--history-overflow-top", Math.max(0, above) + "px");
    historyStrip.style.setProperty("--history-overflow-bottom", Math.max(0, below) + "px");
  }

  historyStrip.addEventListener("scroll", updateHistoryOverflow, { passive: true });
  new ResizeObserver(updateHistoryOverflow).observe(historyStrip);

  const reactHistoryHost=document.createElement("div");
  reactHistoryHost.style.display="contents";
  historyStrip.append(reactHistoryHost);
  const resultKeys=new WeakMap();
  let resultKey=0;
  function renderHistory() {
    const results=document.body.dataset.workspaceView==="library"?docState.history:docState.history.slice(0,8);
    StudioReact.history(reactHistoryHost,{entries:results.map(result=>{
      if(!resultKeys.has(result))resultKeys.set(result,++resultKey);
      const kind=result.mode==="upscale"?"upscale":result.mode==="background"?"background removal":result.mode==="edit"?"edit":"generation";
      const label=result.batch?"View "+kind+" batch, "+result.batch.length+" images":result.seed==null?"View previous "+kind:"View "+kind+" with seed "+result.seed;
      return {id:resultKeys.get(result),result,label,removeLabel:result.batch?"Delete cover image from disk":"Delete image from disk"};
    }),ops:{
      async select(result){
        if(workflowStatus[activeMode].busy)return;
        await selectHistoryImage(result);
      },
      save:saveResultAsset,remove:removeHistoryImage
    }});
    updateHistorySelection();
    updateHistoryOverflow();
  }

  window.addEventListener("fibo-library-view-changed",renderHistory);
  function selectedHistoryIndex(result = docState.result) {
    return docState.history.findIndex(cover => cover === result || cover.batch?.includes(result));
  }

  function selectHistoryImage(result) {
    return selectStageImage(result, () => !workflowStatus[activeMode].busy && selectedHistoryIndex(result) !== -1);
  }

  function wrappedIndex(current, direction, length) {
    if (current < 0) return direction > 0 ? 0 : length - 1;
    return (current + direction + length) % length;
  }

  function updateHistorySelection() {
    const selected = selectedHistoryIndex();
    $("history-strip").querySelectorAll(".history-chip").forEach((chip, index) => {
      chip.setAttribute("aria-current", String(index === selected));
    });
  }

  function stepHistory(direction) {
    const pending = selectedHistoryIndex(pendingStageSelection?.result);
    const index = wrappedIndex(pending === -1 ? selectedHistoryIndex() : pending, direction, docState.history.length);
    const result = docState.history[index];
    if (!result || workflowStatus[activeMode].busy) return;
    void selectHistoryImage(result);
    const chip = $("history-strip").querySelectorAll(".history-chip")[index];
    chip?.scrollIntoView({ block: "nearest", inline: "nearest" });
    chip?.focus({ preventScroll: true });
  }

  $("studio-history").addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        !event.target.closest(".history-chip")) return;
    handleImageArrows(event);
  });

  function handleImageArrows(event) {
    const key = event.key;
    const horizontal = key === "ArrowLeft" || key === "ArrowRight";
    if (!horizontal && key !== "ArrowUp" && key !== "ArrowDown") return false;
    const canBrowseBatch = horizontal && !batchCarousel.hidden && batchCarousel.childElementCount > 1;
    if (bgCorrection || bgOpeningCorrection || (backgroundMode && bgBusy)) return false;
    if (!canBrowseBatch && (!docState.history.length || workflowStatus[activeMode].busy)) return false;
    const direction = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
    event.preventDefault();
    if (canBrowseBatch) {
      stepBatch(direction);
    } else {
      stepHistory(direction);
    }
    return true;
  }

  $("reuse-settings").onclick = () => {
    const result = docState.result;
    if (!result?.request || workflowStatus[activeMode].busy) return;
    if(result.mode==="generate"&&!emptyLayer&&!beginEmptyLayer())return;
    setMode(result.mode);
    restoreRunSettings(result);
  };

  function restoreRunSettings({ mode, seed, request }) {
    if (mode === "generate") {
      restoreNamedPrompt(generationPrompt,request.instruction);
      $("generation-seed").value = seed;
      $("generation-randomize").checked = false;
      $("generation-steps").value = request.steps ?? 4;
      setImageCount("generation-image-count", request.image_count ?? 1);
      $("generation-steps").dispatchEvent(new Event("input"));
      const width = request.width ?? 1024;
      const height = request.height ?? 1024;
      const preset = [...aspectControl.options].find(option => !option.disabled &&
        Number(option.dataset.width) === width && Number(option.dataset.height) === height);
      aspectControl.value = preset?.value ?? "custom";
      aspectControl.dispatchEvent(new Event("change", { bubbles: true }));
      if (aspectControl.value === "custom") {
        [widthControl.value, heightControl.value] = [width, height];
        updateAspectTrigger();
      }
      $("generation-prompt").focus({ preventScroll: true });
    } else {
      for (const side of outpaintSides) $("outpaint-"+side).value = request.outpaint?.[side] ?? 0;
      for (const side of outpaintSides) $("overlap-"+side).value = request.outpaint_overlap?.[side] ?? defaultOverlap;
      $("overlap-mode").value=request.outpaint_overlap?.linked===false?"independent":"linked";
      $("mask-feather").value=request.mask_feather ?? 0;
      updateFeatherPreview();
      updateOutpaintDimensions();
      updatePreview();
      restoreNamedPrompt(promptEditor,request.instruction);
      promptSelection = null;
      $("seed").value = seed;
      $("randomize").checked = false;
      $("steps").value = request.steps ?? 4;
      setImageCount("image-count", request.image_count ?? 1);
      $("steps").dispatchEvent(new Event("input"));
      promptEditor.focus({ preventScroll: true });
    }
  }

  const savedRunUrl = id => "/local/history/" + id;

  let deletingHistory = false;

  async function removeHistoryImage(result, button) {
    if (!result?.historyId || deletingHistory) return;
    const notice = $("history-delete-status");
    notice.hidden = true;
    notice.textContent = "";
    deletingHistory = true;
    for (const trash of document.querySelectorAll(".batch-remove")) trash.disabled = true;
    button.disabled = true;
    try {
      const response = await fetch(savedRunUrl(result.historyId) + "/entry/" + encodeURIComponent(result.filename), { method: "DELETE" });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || "Could not delete this image from History.");
      }
      if (pendingStageSelection?.result === result) pendingStageSelection = null;
      const removedIndex = result.batch?.indexOf(result) ?? 0;
      const remaining = result.batch?.filter(image => image !== result) ?? [];
      const updatedBatch = remaining.length > 1 ? remaining : null;
      for (const image of remaining) image.batch = updatedBatch;
      const index = docState.history.findIndex(cover => cover.historyId === result.historyId);
      if (index !== -1) docState.history.splice(index, 1, ...remaining.slice(0, 1));
      if (docState.result === result) showResultImage(remaining[Math.min(removedIndex, remaining.length - 1)] ?? null);
      else updatePreview();
      renderHistory();
      if (!remaining.length) void loadSavedHistory();
    } catch (error) {
      notice.textContent = error.message;
      if (button.classList.contains("batch-remove")) queueNotice(error.message);
      notice.hidden = false;
    } finally {
      button.disabled = false;
      deletingHistory = false;
      updatePreview();
    }
  }

  async function loadSavedHistory() {
    try {
      const response = await fetch("/local/history", { cache: "no-store", signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error("Could not load saved History.");
      const runs = await response.json();
      const seen = new Set(docState.history.map(result => result.historyId));
      for (const run of runs) {
        if (seen.has(run.id)) continue;
        const base = savedRunUrl(run.id);
        const results = run.images.map((image, index) => ({
          uri: base + "/image/" + (image.index ?? index) + (image.revision ? "?v="+image.revision : ""),
          thumbnail: Promise.resolve(base + "/thumb/" + (image.index ?? index) + "?v="+(image.revision||"2")),
          revision: image.revision || "",
          filename: image.filename,
          seed: image.seed,
          request: image.settings ?? run.settings,
          mode: run.mode,
          sourcePath: (image.settings ?? run.settings).source ?? null,
          transparent:typeof image.transparent==="boolean"?image.transparent:(image.settings??run.settings).transparent,
          historyId: run.id,
        }));
        if (!results.length) continue;
        if (results.length > 1) for (const result of results) result.batch = results;
        docState.history.push(results[0]);
      }
      renderHistory();
    } catch (error) {
      console.warn("Could not load saved Studio History", error);
    }
  }

  async function openSavedInput(base, slot) {
    const response = await fetch(base + "/input/" + slot);
    if (!response.ok) throw new Error("The saved " + slot + " image is unavailable.");
    const url = URL.createObjectURL(await response.blob());
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      return { image, url };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  function restoreSavedMask(image,alpha=false) {
    if (!image) return;
    const region = document.createElement("canvas");
    region.width = image.naturalWidth||image.width;
    region.height = image.naturalHeight||image.height;
    const context = region.getContext("2d");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, region.width, region.height);
    if(!alpha)for (let i = 0; i < pixels.data.length; i += 4) pixels.data[i + 3] = pixels.data[i];
    context.putImageData(pixels, 0, 0);
    maskActions = [{ type: "region", image: region }];
    maskStep = 1;
    hasMask = reviewingMask = true;
    updatePreview();
    syncMask();
  }

  $("reopen-edit").onclick = async () => {
    const result = docState.result;
    if (result?.mode !== "edit" || !result.historyId || workflowStatus[activeMode].busy) return;
    setMode("edit");
    setStatus("Reopening saved edit…", true, false);
    const { request } = result;
    const base = savedRunUrl(result.historyId);
    const inputs = {};
    try {
      for (const slot of ["source", "ref2", "ref3", "ref4", "mask"]) {
        if (request[slot]) inputs[slot] = await openSavedInput(base, slot);
      }
      for (const target of inputTiles.keys()) {
        const slot = target === "source" ? "source" : "ref" + target;
        if (target === "source") state.sourcePath = request.source;
        else state.refPaths[target] = request[slot] ?? null;
        setInputPreview(target, inputs[slot]?.url ?? null);
      }
      if(workspaceReady)adoptHistoryInputs(request);
      showSource(inputs.source.url);
      restoreSavedMask(inputs.mask?.image);
      restoreRunSettings(result);
      if(workspaceReady){adoptHistoryInputs(result.request);saveDraft("edit");}
      setStatus("Idle");
    } catch (error) {
      for (const input of Object.values(inputs)) URL.revokeObjectURL(input.url);
      setStatus(error.message);
    } finally {
      if (inputs.mask) URL.revokeObjectURL(inputs.mask.url);
    }
  };

  const batchCarousel = $("batch-carousel");
  let displayedBatch = null;
  function updateBatchOverflow() {
    const remaining = batchCarousel.scrollWidth - batchCarousel.clientWidth - batchCarousel.scrollLeft;
    batchCarousel.toggleAttribute("data-overflow-start", batchCarousel.scrollLeft > 1);
    batchCarousel.toggleAttribute("data-overflow-end", remaining > 1);
  }

  function updateBatchCarousel(batch, job = null) {
    batchCarousel.hidden = !batch?.length;
    if (displayedBatch !== batch) {
      displayedBatch = batch;
      batchCarousel.replaceChildren();
      batchCarousel.scrollLeft = 0;
    }
    if (batch) {
      const chips = [...batchCarousel.querySelectorAll(".batch-chip")];
      batch.slice(chips.length).forEach((result, index) => {
        const label = "View batch image " + (chips.length + index + 1);
        const chip = resultThumbnail(result, "batch-chip", label, () => {
          if (workflowStatus[activeMode].busy && !activeRender?.visibleBatch.includes(result)) return;
          void selectStageImage(result, () => {
            if (!displayedBatch?.includes(result)) return false;
            if (activeRender?.visibleBatch.includes(result)) activeRender.inspecting = true;
            else if (workflowStatus[activeMode].busy) return false;
            return true;
          });
        });
        const card = document.createElement("div");
        card.className = "batch-card";
        card.append(chip);
        const trash = document.createElement("button");
        trash.type = "button";
        trash.className = "history-remove batch-remove";
        trash.title = "Delete this image from disk";
        trash.setAttribute("aria-label", "Delete batch image " + (chips.length + index + 1));
        trash.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 7V4h4v3M9 11v5m6-5v5M6 7l1 13h10l1-13"/></svg>';
        trash.onclick = () => {
          if (!trash.disabled && !deletingHistory) void removeHistoryImage(result, trash);
        };
        card.append(trash);
        batchCarousel.append(card);
      });
      batchCarousel.querySelectorAll(".batch-chip").forEach((chip, index) => {
        chip.setAttribute("aria-current", String(batch[index] === docState.result && (!job || job.inspecting)));
        const trash = chip.parentElement.querySelector(".batch-remove");
        trash.disabled = Boolean(job || activeRender || bgBusy || bgCorrection || bgOpeningCorrection || deletingHistory || !batch[index].historyId);
        trash.title = job || activeRender || bgBusy ? "Wait until rendering finishes" : "Delete this image from disk";
      });
    }
    updateBatchOverflow();
  }

  function scrollBatchSelection() {
    const chip = batchCarousel.querySelector('[aria-current="true"]');
    if (!chip) return;
    const bounds = batchCarousel.getBoundingClientRect();
    const selected = chip.getBoundingClientRect();
    if (selected.left < bounds.left) batchCarousel.scrollLeft += selected.left - bounds.left - 2;
    else if (selected.right > bounds.right) batchCarousel.scrollLeft += selected.right - bounds.right + 2;
  }

  batchCarousel.addEventListener("scroll", updateBatchOverflow, { passive: true });
  new ResizeObserver(updateBatchOverflow).observe(batchCarousel);
  function stepBatch(direction) {
    const chips = [...batchCarousel.querySelectorAll(".batch-chip")];
    const pending = displayedBatch?.indexOf(pendingStageSelection?.result) ?? -1;
    const current = pending === -1 ? chips.findIndex(chip => chip.getAttribute("aria-current") === "true") : pending;
    if (!chips.length) return;
    const index = wrappedIndex(current, direction, chips.length);
    chips[index].click();
    chips[index].focus({ preventScroll: true });
  }

  const shortcutsDialog = $("shortcut-dialog");
  const shortcutsButton = $("open-shortcuts");
  shortcutsButton.onclick = () => shortcutsDialog.showModal();

  function isOutsideShortcutDialog(event) {
    if (event.target !== shortcutsDialog) return false;
    const { left, right, top, bottom } = shortcutsDialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }
  let pressedOutsideShortcuts = false;
  shortcutsDialog.addEventListener("pointerdown", event => {
    pressedOutsideShortcuts = isOutsideShortcutDialog(event);
  });
  shortcutsDialog.addEventListener("click", event => {
    if (pressedOutsideShortcuts && isOutsideShortcutDialog(event)) shortcutsDialog.close();
    pressedOutsideShortcuts = false;
  });

  const stageKeys = new Map([
    ["m", $("tool-brush")], ["c", $("split-toggle")],
    ["d", $("download-result")],
  ]);
  const maskKeys = new Map([
    ["b", maskTools.find(button => button.dataset.maskTool === "brush")],
    ["e", maskTools.find(button => button.dataset.maskTool === "eraser")],
    ["f", maskTools.find(button => button.dataset.maskTool === "fill")],
    ["i", maskTools.find(button => button.dataset.maskTool === "color")],
    ["h", maskTools.find(button => button.dataset.maskTool === "pan")],
    ["+", $("mask-zoom-in")], ["=", $("mask-zoom-in")],
    ["-", $("mask-zoom-out")], ["0", $("mask-zoom-reset")],
  ]);
  for (const [key, control] of [...stageKeys, ...maskKeys]) {
    if (key !== "=") control.setAttribute("aria-keyshortcuts", key.toUpperCase());
  }
  $("mask-undo").setAttribute("aria-keyshortcuts", "Control+Z Meta+Z");
  $("mask-redo").setAttribute("aria-keyshortcuts", "Control+Shift+Z Meta+Shift+Z Control+Y Meta+Y");
  $("tool-finish-mask").setAttribute("aria-keyshortcuts", "Escape");
  $("bg-mask-preview").setAttribute("aria-keyshortcuts", "V");
  $("download-batch").setAttribute("aria-keyshortcuts", "Shift+D");
  batchCarousel.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowRight");

  function clickShortcut(event, control) {
    if ((!control?.getClientRects().length&&!(control?.closest("#workspace-export-actions")&&$("studio-output-button").getClientRects().length)) || control.disabled || control.closest("[hidden]") || control.getAttribute("aria-disabled") === "true") return;
    event.preventDefault();
    if (event.repeat && !["+", "=", "-"].includes(event.key)) return;
    control.click();
    return true;
  }

  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.isComposing || event.getModifierState("AltGraph")
        || shortcutsDialog.open || $("project-library-picker").open || document.querySelector(".aspect-menu:popover-open")) return;
    if(event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&event.code==="Digit4"){event.preventDefault();showBackgroundMode(true);upscaleTab.focus();return;}
    if(event.altKey&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&event.code==="Digit3"){event.preventDefault();if(!bgBusy&&!bgCorrection&&!bgOpeningCorrection){showBackgroundMode();backgroundTab.focus();}return;}
    const key = event.key.toLowerCase();
    const target = event.target;
    const editingField = target.closest?.("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role=slider]");
    const editing = !backgroundMode && activeMode === "edit";
    const busy = backgroundMode ? bgBusy || bgOpeningCorrection || Boolean(bgCorrection?.saving) : workflowStatus[activeMode].busy;
    const inputBusy = backgroundMode ? busy || Boolean(bgCorrection) : preparing(activeMode);
    const prompt = backgroundMode ? null : editing ? promptEditor : generationPrompt;
    const masking = backgroundMode ? Boolean(bgCorrection) : editing && state.brushOn;

    if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      switch (event.code) {
        case "Slash": clickShortcut(event, shortcutsButton); break;
        case "Digit1": {
          event.preventDefault();if(!event.repeat)$("add-image-layer").click();break;
        }
        case "KeyU":
          if (inputBusy) break;
          event.preventDefault();
          if (!event.repeat) {
            if (backgroundMode) $("bg-file").click();
            else if (editing) pickFile("source");
            else if(!layerSwitchBlocked())pickFile(emptyLayer?.id||"source");
          }
          break;
        case "KeyX": if(!backgroundMode)clickShortcut(event, $(editing ? "cancel-render" : "generation-cancel-render")); break;
        case "KeyP":
          if (inputBusy || !prompt) break;
          event.preventDefault();
          if (!event.repeat) prompt.focus();
          break;
      }
      return;
    }
    if (event.altKey) return;
    if (event.ctrlKey || event.metaKey) {
      if (key === "enter" && !event.shiftKey && (!editingField || editingField === prompt || backgroundMode)) {
        clickShortcut(event, $(backgroundMode ? (masking ? "tool-finish-mask" : aiPreview?"ai-apply":"bg-run") : editing ? "run-btn" : "generate-btn"));
      } else if (masking && !busy && !editingField && (key === "z" || key === "y")) {
        const redo=key==="y"||event.shiftKey;
        if(!$(redo?"mask-redo":"mask-undo").disabled){
          event.preventDefault();
          if(!event.repeat)changeMaskStep(redo?1:-1);
        }
      }
      return;
    }
    if (key === "q" && !event.shiftKey && !editingField && !masking && !event.repeat) {
      const openPanel = document.querySelector("[popover]:popover-open");
      const queueMenu = $("queue-menu");
      if (!openPanel || openPanel === queueMenu || openPanel === $("studio-history")) {
        event.preventDefault();
        queueMenu.togglePopover();
        return;
      }
    }
    if (!masking && !busy && !editingField && !event.shiftKey && !target.closest?.("[role=tablist], [popover]:popover-open")
        && handleImageArrows(event)) return;
    if ((!masking && !target.closest?.(".doc, #image-viewer")) || (editingField && key !== "escape")) return;
    if(event.shiftKey && key==="d" && !masking && !busy){clickShortcut(event,$("download-batch"));return;}
    if(event.shiftKey && key!=="+")return;
    if (key === "escape") {
      if(layerMaskMode){event.preventDefault();cancelCompositionMask();return;}
      if(bgCorrection){event.preventDefault();if(!bgCorrection.saving){endBackgroundCorrection();if(!aiPreview)leaveBackgroundMode();updatePreview();}return;}
      if(state.brushOn){event.preventDefault();exitSelectionTool();return;}
      clickShortcut(event, masking ? $("tool-finish-mask") : splitOn ? $("split-toggle") : null);
    } else if (masking) {
      if (busy) return;
      if (event.code === "Space") {
        event.preventDefault();
        if (!event.repeat && drawingPointer === null) setSpacePanning(true);
      } else {
        const control=backgroundMode&&key==="v"?$("bg-mask-preview"):maskKeys.get(key);
        if(["+","=","-","0"].includes(key)){
          event.preventDefault();
          if(key==="0")void editorZoomTo(1);else stepCanvasZoom(key==="-"?1/Math.SQRT2:Math.SQRT2);
        }else if(key==="h"&&!event.repeat){
          event.preventDefault();
          $("editor-hand").click();
        }else clickShortcut(event,control);
      }
    } else if (!busy) {
      clickShortcut(event, stageKeys.get(key));
    }
  });

  document.addEventListener("keyup", event => {
    if (event.code === "Space" && spacePanning) setSpacePanning(false);
  });
  window.addEventListener("blur", () => setSpacePanning(false));

  $("return-live").onclick = () => {
    if (!activeRender) return;
    pendingStageSelection = null;
    activeRender.inspecting = false;
    updatePreview();
    batchCarousel.focus({ preventScroll: true });
  };

  batchCarousel.addEventListener("wheel", event => {
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const available = batchCarousel.scrollWidth - batchCarousel.clientWidth;
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? batchCarousel.clientWidth : 1;
    const next = Math.max(0, Math.min(available, batchCarousel.scrollLeft + event.deltaY * scale));
    if (next === batchCarousel.scrollLeft) return;
    event.preventDefault();
    batchCarousel.scrollLeft = next;
  }, { passive: false });

  function pendingLayerEdit(id){
    return !!id&&Boolean(activeRender?.request?.layer_token===id||queueJobs.some(job=>job.request?.layer_token===id));
  }
  function currentLayerRevision(){
    const layer=layerById(selectedLayerId);
    if(!workspaceReady)return state.sourcePath;
    if(!layer?.path)return null;
    if(state.sourcePath!==layer.path){
      selectWorkspaceLayer(layer.id,true);
      queueNotice("Layer revision refreshed. Retry the operation.");
      return null;
    }
    return layer.path;
  }
  function imageHasAlpha(image){
    // Thumbnail inspection is only a display hint; server compositing always reads exact alpha.
    const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height;if(!w||!h)return false;
    const factor=Math.min(1,512/Math.max(w,h)),canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(w*factor));canvas.height=Math.max(1,Math.round(h*factor));
    const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(image,0,0,canvas.width,canvas.height);
    const bytes=ctx.getImageData(0,0,canvas.width,canvas.height).data;for(let i=3;i<bytes.length;i+=4)if(bytes[i]<255)return true;
    return false;
  }
  function syncCancelButtons() {
    for (const [mode, runId, cancelId] of [
      ["edit", "run-btn", "cancel-render"],
      ["generate", "generate-btn", "generation-cancel-render"],
    ]) {
      const active = activeRender?.mode === mode;
      const run = $(runId);
      const queued=activeRender||queueJobs.length||serverQueue.length;
      const label=mode==="edit"?(readOutpaint()?"Expand canvas":hasMask&&!layerMaskMode?"Edit selected area":"Edit image"):(queued?"Queue":"Generate");
      if(mode==="edit")$("edit-run-label").textContent=label;else run.querySelector("span").lastChild.nodeValue=label;
      run.setAttribute("aria-label",label);
      run.title=(mode==="edit"?editInferenceReady:generationReady)?label:unreadyText(mode);
      run.disabled = (mode==="edit" && !editInferenceReady) || preparing(mode) || (mode === "edit" && (samBusy||pendingLayerEdit(selectedLayerId)||bgBusy||bgCorrection||editorCommitting)) || (mode === "generate" && (!generationReady || !canGenerateIntoCanvas()));
      $(cancelId).hidden = !active;
      $(cancelId).disabled = Boolean(active && activeRender.cancelling);
      $(cancelId).textContent = active && activeRender.cancelling ? "Cancelling…" : "Cancel";
    }
  }

  async function cancelRender() {
    const job = activeRender;
    if (!job || job.cancelling) return;
    job.cancelling = true;
    syncCancelButtons();
    if (job.mode === activeMode && workflowStatus[job.mode].rendering) setRenderCaption("Cancelling…");
    if (!job.submitted) {
      job.controller.abort();
      return;
    }
    try {
      let response = await fetch("/local/cancel/" + job.id, { method: "POST" });
      if (response.status === 404 && activeRender === job) {
        await new Promise(resolve => setTimeout(resolve, 150));
        if (activeRender === job) response = await fetch("/local/cancel/" + job.id, { method: "POST" });
      }
      if (!response.ok && activeRender === job) throw new Error("Could not cancel the render.");
    } catch {
      if (activeRender !== job) return;
      job.cancelling = false;
      syncCancelButtons();
      setRenderCaption("Could not cancel. Try again.");
    }
  }
  $("cancel-render").onclick = $("generation-cancel-render").onclick = $("stage-operation-cancel").onclick = cancelRender;

  let splitOn = false;
  const previewStage = $("preview-stage");
  previewStage.addEventListener("click", event => {
    if (event.target === previewStage || event.target.matches("img, #mask-canvas")) {
      previewStage.focus({ preventScroll: true });
    }
  });
  const stageTools = $("stage-tools");
  function updateStageHighlight() {
    const actions = [...stageTools.querySelectorAll("button:not(:disabled), a[href]")]
      .filter(action => action.getClientRects().length);
    const hovered = matchMedia("(any-hover: hover)").matches && actions.find(action => action.matches(":hover"));
    const target = hovered || actions.find(action => action.matches(":focus-visible"))
      || actions.find(action => action.getAttribute("aria-pressed") === "true");
    stageTools.toggleAttribute("data-highlight", Boolean(target));
    if (!target) return;
    const bounds = stageTools.getBoundingClientRect();
    const item = target.getBoundingClientRect();
    stageTools.style.setProperty("--highlight-x", item.left - bounds.left + "px");
    stageTools.style.setProperty("--highlight-y", item.top - bounds.top + "px");
    stageTools.style.setProperty("--highlight-width", item.width + "px");
    stageTools.style.setProperty("--highlight-height", item.height + "px");
  }
  for (const type of ["pointerover", "pointerleave", "focusin", "focusout"]) {
    stageTools.addEventListener(type, () => requestAnimationFrame(updateStageHighlight));
  }
  new ResizeObserver(updateStageHighlight).observe(stageTools);
  const previewCard = previewStage.closest(".doc");
  function closeStageImage() {
    if ($("close-stage-image").hidden) return;
    pendingStageSelection = null;
    if (activeRender?.inspecting && workflowStatus[activeMode].rendering) {
      activeRender.inspecting = false;
      updatePreview();
    } else if (docState.result) {
      showResultImage(null);
    }
    else previewStage.focus({ preventScroll: true });
  }
  $("close-stage-image").onclick = closeStageImage;
  const liveImage = $("preview-live");
  let frameUrl = null;
  let frameSequence = 0;
  const previewBackdrop = $("preview-backdrop");

  for (const id of ["source-img", "bg-original", "result-img", "preview-live"]) {
    $(id).addEventListener("load", updatePreview);
  }

  function clearRenderFrame() {
    frameSequence++;
    liveImage.style.removeProperty("--preview-blur");
    if (!frameUrl) return;
    URL.revokeObjectURL(frameUrl);
    frameUrl = null;
    liveImage.removeAttribute("src");
  }

  function setRenderCaption(label) {
    if (activeRender && workflowStatus[activeRender.mode].rendering) {
      workflowStatus[activeRender.mode].text = label;
      if (activeRender.mode !== activeMode) return;
    }
    $("preview-progress").textContent = label;
    $("status").textContent = label;
    syncOperationFeedback();
  }

  async function openRenderPreview(job) {
    updatePreview();
    const { id, controller: { signal } } = job;
    const url = new URL("/local/preview/" + id, location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    const opened = await new Promise(resolve => {
      function finish(connected) {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        resolve(connected);
      }
      const abort = () => finish(false);
      const timer = setTimeout(abort, 125000);
      signal.addEventListener("abort", abort, { once: true });
      socket.onopen = () => finish(true);
      socket.onerror = () => finish(false);
    });
    if (!opened) { socket.close(); return null; }
    let samplerBlur = 90;
    socket.onmessage = ({data}) => {
      if (activeRender !== job || !workflowStatus[job.mode].rendering) return;
      if (typeof data === "string") {
        const event = JSON.parse(data);
        if (event.type === "batch_image") {
          if (job.recovering) return;
          const {index, image} = event.data;
          if (index === job.batch.length) {
            const result = createRenderResult(image, job.mode, job.request);
            job.batch.push(result);
            job.visibleBatch.push(result); const preload=new Image(); preload.src=result.uri; void preload.decode().catch(()=>{});
            updatePreview();
          }
          return;
        }
        if (job.cancelling) return;
        if (event.type === "outpaint_region") {
          setRenderCaption("Expanding region "+event.data.index+" of "+event.data.total+"…");
          return;
        }
        if (job.request.outpaint) return;
        const node = String(event.data?.node);
        if (event.type === "executing") {
          job.samplerProgress=null; if (node === "vgl") setRenderCaption("Refining your instructions…"); else if (["1","2","3"].includes(node)) setRenderCaption("Preparing the AI model…");
          else if (node === "5") setRenderCaption("Understanding your instructions…");
          else if (node === "6") setRenderCaption("Creating your image…");
          else if (node === "7" || node === "8") setRenderCaption("Finalizing your image…");
        } else if (event.type === "progress" && node === "6") {
          const { value, max } = event.data;
          if (!Number.isFinite(value) || !Number.isFinite(max) || max < 1) return;
          const samplerFraction = Math.max(0, Math.min(1, value / max)); job.samplerProgress={value,max};
          const blurFraction = max === 1 ? 1 : Math.max(0, Math.min(1, (value - 1) / (max - 1)));
          samplerBlur = 90 - 60 * blurFraction;
          const phase = samplerFraction <= .34 ? "Resolving shapes"
            : samplerFraction < .75 ? "Bringing out details" : "Refining details";
          setRenderCaption(phase + "…");
        }
        return;
      }
      if (job.cancelling || job.request.outpaint || job.request.mask || data.byteLength <= 8) return;
      const header = new DataView(data);
      const type = header.getUint32(4);
      if (header.getUint32(0) !== 1 || (type !== 1 && type !== 2)) return;
      const sequence = ++frameSequence;
      const blur = samplerBlur;
      const url = URL.createObjectURL(new Blob([data.slice(8)], {type: type === 1 ? "image/jpeg" : "image/png"}));
      const frame = new Image();
      frame.src = url;
      frame.decode().then(() => {
        if (sequence !== frameSequence || activeRender !== job || job.cancelling || !workflowStatus[job.mode].rendering) {
          URL.revokeObjectURL(url);
          return;
        }
        if (frameUrl) URL.revokeObjectURL(frameUrl);
        frameUrl = url;
        liveImage.style.setProperty("--preview-blur", blur.toFixed(2) + "px");
        liveImage.src = url;
      }, () => URL.revokeObjectURL(url));
    };
    return { id, close: () => socket.close() };
  }

  $("download-batch").onclick = event => {
    event.preventDefault();
    const batch=docState.result?.batch;
    if(!batch || batch.length<2 || $("download-batch").hidden)return;
    for(const image of batch){
      const link=document.createElement("a");
      link.href=image.uri;
      link.download=image.filename;
      link.hidden=true;
      document.body.append(link);
      link.click();
      link.remove();
    }
  };

  function setSplitView(active) {
    splitOn = active;
    $("split-toggle").classList.toggle("active", active);
    $("split-toggle").setAttribute("aria-pressed", String(active));
    $("split-wrap").hidden = !active;
    if (!active && document.documentElement.hasAttribute("data-split-dragging")) stopSplitDrag();
    updateStageHighlight();
    if (active) $("split-source").src = backgroundMode && ["background","upscale"].includes(docState.result?.mode) ? "/local/upload/"+docState.result.request.source : $("source-img").src;
    else $("split-source").removeAttribute("src");
  }

  function syncMaskPanel(brushing, correcting) {
    const panel = $("mask-inputs");
    panel.hidden = !brushing;
    const temporary=brushing&&!correcting&&!layerMaskMode;
    const host=temporary?$("edit-inputs").querySelector(".sidebar-scroll"):$("crop-inputs").parentElement;
    if(panel.parentElement!==host){if(temporary)host.append(panel);else host.insertBefore(panel,$("crop-inputs"));}
    $("mask-panel-title").textContent = layerMaskMode ? "Layer mask · "+(editorLayer()?.name||"") : correcting ? "Refine cutout" : "Select edit area";
    $("mask-mode-hint").hidden=!temporary;
    for (const [id, dest] of [["mask-tools", "mask-panel-fields"], ["mask-finish", "mask-panel-actions"]]) {
      const el=$(id); if(el.parentElement!==$(dest))$(dest).append(el);
    }
  }

  function updatePreview() {
    const editing = !backgroundMode && activeMode === "edit";
    const { busy, rendering } = backgroundMode ? {busy:bgBusy,rendering:false} : workflowStatus[activeMode];
    const source = backgroundMode ? (bgSource.length ? $("bg-original") : null) : editing && state.sourcePath ? $("source-img") : null;

    const correcting=Boolean(bgCorrection);
    const brushing = correcting || Boolean(editing && source && state.brushOn && !rendering);
    const result = docState.result;
    const showMaskReview = Boolean(editing && source && reviewingMask && !rendering);
    const inspectingBatch = Boolean(rendering && activeRender?.inspecting);
    const showLive = rendering && !inspectingBatch;
    const working = Boolean(editing && result && workingCanvas && workingCanvas.source===state.sourcePath &&
      workingCanvas.filename===result.filename && workingCanvas.historyId===result.historyId);
    const showResult = Boolean(result && !working && (!brushing || correcting) && !showMaskReview && !showLive && !(activeMode==="generate"&&!inspectingBatch));
    const showWorking = working && !brushing && !showMaskReview && !showLive;
    const regionalRender = Boolean(showLive && activeRender?.request?.outpaint);
    const regionalSource = regionalRender && source && (activeRender.request.source===state.sourcePath||(activeRender.request.canvas_edit?.anchor||activeRender.request.layer_source)===state.sourcePath);
    const canExpand = Boolean((editorMode==="expand"||readOutpaint()) && editing && source?.naturalWidth && !showResult && !rendering && !brushing && !hasReferences());
    const expansion = regionalSource ? activeRender.request.outpaint : canExpand ? readOutpaint() : null;
    const sourceTransparent=!!(layerById(selectedLayerId)?.transparent??workingCanvas?.transparent)&&!layerById(selectedLayerId)?.cropRecipe;
    const hasLiveFrame = Boolean(showLive && !regionalRender && frameUrl && liveImage.naturalWidth);
    if(hasLiveFrame&&sourceTransparent&&source?.src){
      liveImage.style.maskImage='url("'+source.src+'")';liveImage.style.maskSize="100% 100%";liveImage.style.maskRepeat="no-repeat";
    }else{liveImage.style.removeProperty("mask-image");liveImage.style.removeProperty("mask-size");liveImage.style.removeProperty("mask-repeat");}
    const img = showLive ? (regionalSource ? source : hasLiveFrame ? liveImage : source) : showResult ? $("result-img") : source;
    const dimensions = showLive ? source : img;

    const composed=compositionActive();
    const width = composed?compositionSize.width+(expansion?expansion.left+expansion.right:0):(dimensions?.naturalWidth || (!editing&&activeMode==="generate" ? Number($("generation-width").value)||1024 : rendering && !editing ? activeRender?.request.width : 3)) + (expansion ? expansion.left + expansion.right : 0);
    const height = composed?compositionSize.height+(expansion?expansion.top+expansion.bottom:0):(dimensions?.naturalHeight || (!editing&&activeMode==="generate" ? Number($("generation-height").value)||1024 : rendering && !editing ? activeRender?.request.height : 4)) + (expansion ? expansion.top + expansion.bottom : 0);
    const canvasInfo=$("project-canvas-info");
    if(canvasInfo){const known=Boolean(composed||dimensions?.naturalWidth||(!editing&&emptyLayer)||rendering&&!editing&&activeRender?.request.width);canvasInfo.hidden=!known;canvasInfo.textContent=known?width+" × "+height+" px":"";}
    const ratio = width / height;
    const aspect = Number.isFinite(ratio) && ratio > 0 ? ratio : .75;
    previewCard.style.setProperty("--preview-aspect", String(aspect));
    previewStage.toggleAttribute("data-portrait", aspect < 1);
    previewStage.toggleAttribute("data-outpaint", Boolean(expansion));
    previewStage.toggleAttribute("data-outpaint-render", regionalRender);
    $("outpaint-overlay").hidden = !canExpand;
    const original = $("source-img");
    if (expansion && img===original) {
      original.style.left = (100*expansion.left/width)+"%";
      original.style.top = (100*expansion.top/height)+"%";
      original.style.width = (100*original.naturalWidth/width)+"%";
      original.style.height = (100*original.naturalHeight/height)+"%";
    } else for (const key of ["left","top","width","height"]) original.style.removeProperty(key);
    if(canExpand && outpaintAnchor){
      previewStage.style.removeProperty("translate");previewStage.style.removeProperty("scale");
      const r=previewStage.getBoundingClientRect(),k=outpaintAnchor.k,v=expansion||{left:0,top:0};
      const factor=k*width/r.width;
      previewStage.style.transformOrigin="0 0";
      previewStage.style.scale=String(factor);
      previewStage.style.translate=(outpaintAnchor.x-r.left-v.left*k)+"px "+(outpaintAnchor.y-r.top-v.top*k)+"px";
    }else{
      previewStage.style.removeProperty("translate");previewStage.style.removeProperty("scale");previewStage.style.removeProperty("transform-origin");
      if(!canExpand)outpaintAnchor=null;
    }
    updateOutpaintDimensions();
    const canSplit = !correcting && showResult && !rendering && !result?.request?.outpaint && (backgroundMode ? ["background","upscale"].includes(result.mode) && Boolean(result.request?.source) : editing && Boolean(source) && result.sourcePath === state.sourcePath);
    if (splitOn && !canSplit) setSplitView(false);
    for (const id of ["source-img", "bg-original", "result-img", "preview-live"]) $(id).hidden = $(id) !== img;
    previewStage.toggleAttribute("data-transparent-result", composed||Boolean(showResult?(result?.transparent??result?.request?.transparent??result?.mode==="background"):sourceTransparent));
    maskCanvas.classList.toggle("reviewing", showMaskReview);
    maskCanvas.classList.toggle("correcting",correcting);
    previewStage.toggleAttribute("data-bg-correcting",correcting);
    maskCanvas.hidden = !brushing && !showMaskReview;
    maskStage.classList.toggle("mask-plane", !maskCanvas.hidden);
    const batchJob = rendering ? activeRender : null;
    updateBatchCarousel(batchJob?.visibleBatch ?? ((showResult || showWorking) && !correcting ? result.batch : null), batchJob);
    $("return-live").hidden = !inspectingBatch;
    $("history-actions").hidden = !result?.request || ["background","upscale"].includes(result.mode) || inspectingBatch;
    $("reuse-settings").disabled = busy;
    $("reopen-edit").hidden = result?.mode !== "edit" || !result.historyId;
    $("reopen-edit").disabled = busy;
    const downloadBatch = $("download-batch");
    const canDownloadBatch = (showResult || showWorking) && !correcting && !inspectingBatch && result.batch?.length > 1
      && result.historyId && result.batch.every(image => image.historyId === result.historyId);
    downloadBatch.hidden = !canDownloadBatch;
    if (canDownloadBatch) downloadBatch.href = result.batch[0].uri;
    else downloadBatch.removeAttribute("href");
    applyMaskView(brushing);
    if (!brushing) clearBrushPointer();
    if (!maskCanvas.hidden) sizeMaskCanvas();else resetMaskPlacement();
    $("instruction").setAttribute("aria-placeholder", expansion
      ? "Describe the expanded area (optional)…"
      : hasMask ? "Describe what to change in the masked area…" : "Describe the result you want…");
    const entryVisible=workspaceReady&&!composed&&!img&&!rendering&&!backgroundMode;
    $("empty-stage-entry").hidden=!entryVisible;
    $("empty-stage-hint").textContent="Drop an image here";
    previewStage.classList.toggle("is-empty", !composed&&!img&&!rendering);
    $("close-stage-image").hidden = !showResult || correcting || brushing || (busy && !inspectingBatch);
    $("preview-label").textContent = composed?"Composition":rendering ? "Generating" : showResult ? "Result" : source ? (brushing ? "Mask canvas" : working ? "Working canvas" : "Source preview") : "Canvas";
    $("preview-loading").hidden = !showLive;
    $("preview-shimmer").hidden = !showLive;
    previewBackdrop.hidden = composed||!showLive||Boolean(img);
    previewStage.setAttribute("aria-busy", String(Boolean(rendering)));
    const exportLink=$("download-result"),sourceExport=editing&&state.sourcePath&&draftUploadUrl(state.sourcePath);
    const exportUrl=(showResult||showWorking)&&result?.uri?result.uri:sourceExport;
    exportLink.hidden=(!exportUrl&&!hasDocumentCanvas())||correcting||inspectingBatch||showLive||brushing;
    if(hasDocumentCanvas()){exportLink.href="#";exportLink.download="Canvas.png";}
    else if(exportUrl){exportLink.href=exportUrl;exportLink.download=(showResult||showWorking)&&result?.filename?result.filename:state.sourcePath;}
    else exportLink.removeAttribute("href");
    $("save-current-asset").hidden=!(hasDocumentCanvas()||showResult||showWorking||editing&&state.sourcePath)||Boolean(busy||correcting||showLive||brushing);
    $("split-toggle").hidden = !canSplit;
    $("split-toggle").disabled = busy;
    const canShowMaskControls = Boolean(editing && source && !brushing && !rendering && !result?.inputPath);
    for(const button of maskTools.filter(b=>["object","box"].includes(b.dataset.maskTool)))button.hidden=correcting;
    $("sam-controls").hidden=correcting||!isSamTool();
    const canCorrect=backgroundMode && !upscaleMode && result?.mode==="background" && result.request?.source && result.historyId && !correcting;
    const canTools=activeMode==="edit" && Boolean(state.sourcePath) && !rendering && !correcting;
    for(const button of [backgroundTab,upscaleTab]){
      button.hidden=!canTools;button.disabled=busy||preparing("edit")||compositionBusy||layerMaskOpening||drawingPointer!==null;
    }
    $("canvas-tool-back").disabled=bgBusy||bgOpeningCorrection||correcting;
    $("tool-correct-cutout").hidden=!(editing&&showWorking&&result?.mode==="background"&&result.historyId&&!hasMask&&!expansion);
    $("tool-correct-cutout").disabled=busy||preparing("edit");
    $("mask-control").hidden = !canShowMaskControls && !canCorrect;
    const showMaskActions = brushing && (layerMaskMode || correcting);
    $("mask-panel-actions").hidden = !showMaskActions;
    $("mask-finish").hidden = !showMaskActions;
    $("mask-tools").hidden = !brushing;
    syncMaskPanel(brushing, correcting);
    $("mask-undo").disabled = layerResetPending || (correcting ? bgCorrection.step<=1 || bgCorrection.saving : maskStep <= (layerMaskBefore?.step??0));
    $("mask-redo").disabled = layerResetPending || (correcting ? bgCorrection.step===bgCorrection.actions.length || bgCorrection.saving : maskStep === maskActions.length);
    $("mask-clear").disabled = !hasMask;
    $("tool-finish-mask").disabled = busy || samBusy || Boolean(bgCorrection?.saving) || layerMaskOpening || layerMaskMode&&compositionBusy;
    $("tool-finish-mask").textContent=correcting?(bgCorrection.saving?"Applying…":"Apply to layer"):compositionBusy?"Applying…":"Exit layer mask";
    $("mask-exit-secondary").hidden=!(brushing&&(layerMaskMode||correcting));
    $("mask-exit-secondary").textContent=correcting?"Discard":"Cancel";
    $("mask-exit-secondary").disabled=Boolean(bgCorrection?.saving)||layerMaskMode&&compositionBusy;
    previewStage.toggleAttribute("data-editing-layer-mask",layerMaskMode);
    const selectionVisible=editing&&!layerMaskMode&&hasMask&&!rendering;

    const maskedReferences=selectionVisible&&(hasReferences()||referencedLayerIds().length>0);
    $("selection-reference-note").hidden=!maskedReferences;



    $("bg-mask-preview").hidden=!correcting;
    $("bg-mask-cancel").hidden=true;
    $("bg-mask-cancel").disabled=Boolean(bgCorrection?.saving);
    for(const el of [$("mask-invert"),$("mask-clear"),...maskTools.filter(b=>["fill","color"].includes(b.dataset.maskTool)), $("mask-overlay").parentElement,$("mask-feather-control")])el.hidden=correcting;
    if(layerMaskMode){$("mask-overlay").parentElement.hidden=true;$("mask-clear").hidden=true;for(const b of maskTools.filter(b=>["fill","color"].includes(b.dataset.maskTool)))b.hidden=true;}
    updateFeatherPreview();
    $("bg-brush-hardness-control").hidden=!correcting;
    if(correcting)$("mask-shape").hidden=true;
    maskTools.find(b=>b.dataset.maskTool==="brush").textContent=correcting?"Add subject":layerMaskMode?"Reveal":"Brush";
    maskTools.find(b=>b.dataset.maskTool==="eraser").textContent=correcting?"Subtract subject":layerMaskMode?"Hide":"Eraser";
    $("tool-brush").disabled = busy || bgOpeningCorrection || Boolean(canExpand && expansion);
    const maskLabel = hasMask ? "Edit mask" : "Mask";
    $("mask-button-label").textContent = canCorrect?"Correct mask":maskLabel;
    $("tool-brush").title = hasMask ? "Edit the existing mask" : "Paint a mask on the source image";
    $("tool-brush").setAttribute("aria-label", canCorrect?"Correct mask":hasMask ? "Edit mask" : "Paint mask");
    $("mask-reference-hint").hidden = true;
    $("mask-status").hidden = !canShowMaskControls || !hasMask;
    const reviewToggle = $("mask-review-toggle");
    reviewToggle.hidden = !canShowMaskControls || !hasMask;
    reviewToggle.disabled = busy;
    reviewToggle.setAttribute("aria-pressed", String(showMaskReview));
    reviewToggle.textContent = showMaskReview ? "Hide overlay" : "Show overlay";
    $("tool-clear-mask").disabled = busy || !hasMask;
    $("tool-clear-mask").hidden = !canShowMaskControls || !hasMask;
    updateStageHighlight();
    if(backgroundMode){
      syncAiPanel();
      updateEffectAvailability();
      $("statusbar").dataset.visible=String(Boolean(bgStatus));
      $("status").textContent=bgStatus;
      previewStage.setAttribute("aria-busy",String(bgBusy));
      const factor=Number($("upscale-factor").value), image=$("bg-original");
      const {width:w,height:h}=layerPixelSize(toolLayerId?layerById(toolLayerId):null,image),tooLarge=upscaleMode&&bgSource.length===1&&w>0&&h>0&&!validPixelSize(w*factor,h*factor,PIXEL_POLICY.upscale);
      if(upscaleMode){
        $("upscale-dimensions").textContent=bgSource.length===1&&w&&h?(w+" × "+h+" → "+w*factor+" × "+h*factor+(tooLarge?" · exceeds "+PIXEL_POLICY.upscale.pixels/1000000+" MP/side limit":"")):bgSource.length?(bgSource.length+" images · "+factor+"×"):"Choose source images";
        $("upscale-clear").hidden=true;
        $("ai-input-size").textContent=w&&h?w+" × "+h:"—";$("ai-output-size").textContent=w&&h?w*factor+" × "+h*factor:"—";$("ai-output-mp").textContent=w&&h?((w*h*factor*factor)/1000000).toFixed(1)+" MP"+(tooLarge?" · over limit":""):"";
        $("upscale-clear").disabled=bgBusy;
      }
      $("bg-run").disabled=!bgSource.length||bgBusy||correcting||bgOpeningCorrection||(upscaleMode&&(!upscaleReady||tooLarge))||(!upscaleMode&&!aiPreview&&backgroundReady===false)||!!aiPreview&&(upscaleMode||!aiRaw||JSON.stringify(backgroundSettings())===aiAppliedSettings);
      $("bg-run").querySelector("span").textContent=upscaleMode?(bgBusy?"Processing…":bgSource.length>1?"Upscale ("+bgSource.length+")":"Resize "+factor+"×"):(bgBusy?"Selecting background…":"Select solid background");
      if(aiPreview&&!upscaleMode)$("bg-run").querySelector("span").textContent="Refine edges";
      $("bg-run").setAttribute("aria-label",upscaleMode?"Enhance or upscale":aiPreview?"Refine edges":"Select solid background");
      $("bg-run").title=effectAvailabilityMessage||$("bg-run").getAttribute("aria-label");
    }
    if(aiPreview&&backgroundMode){$("save-current-asset").hidden=true;$("download-result").hidden=true;$("close-stage-image").hidden=true;}
    syncOperationFeedback();
    const effectLayer=backgroundMode?layerById(toolLayerId):null;
    syncStudioActionScope("effect-action-scope",effectLayer?"Layer: "+effectLayer.name:"",["bg-run","ai-apply"]);
    if(editorReady)syncEditorControls();
  }


  async function readResultFile(result) {
    const response = await fetch(result.uri);
    if (!response.ok) throw new Error("Could not read the image in view.");
    const blob = await response.blob();
    return new File([blob], result.filename, { type: blob.type });
  }

  function revealLayerImage(image){
    if(!image||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    image.animate([{opacity:.72,filter:"blur(5px)"},{opacity:1,filter:"blur(0px)"}],{duration:260,easing:"ease-out"});
  }
  function operationSnapshot(){
    if(!workspaceReady)return null;
    if(toolOperation)return {key:"tool:"+toolOperation.started,phase:toolOperation.phase,started:toolOperation.started,detail:toolOperation.detail||"Processing request · original image stays visible"};
    if(layerCommit)return {key:"commit:"+layerCommit.started,phase:layerCommit.phase,started:layerCommit.started,detail:"Preparing the finished image"};
    if(bgCorrection?.saving)return {key:"correction",phase:"Saving correction",detail:"Updating the cutout"};
    const job=activeRender||queueJobs.find(j=>j.request?.layer_token===selectedLayerId);
    if(job){
      const entry=serverQueue.find(j=>j.id===job.id);
      const running=entry?.state==="running"||workflowStatus[job.mode].rendering;
      const phase=job.cancelling?"Cancelling":!running?(entry?.state==="pending"?"Queued":"Submitting request"):(workflowStatus[job.mode].text===readyStatus.text?"Processing":workflowStatus[job.mode].text.replace(/…$/,""));
      return {key:job.id,phase,progress:job.cancelling?null:job.samplerProgress,cancel:Boolean(activeRender===job&&!job.cancelling),detail:job.cancelling?"Waiting for cancellation confirmation":running?"You can browse assets while this runs":entry?.state==="pending"?"Waiting for the GPU":"Waiting for server confirmation"};
    }
    if(preparingInputs.size)return {key:"prepare",phase:"Preparing request",detail:"Checking and preparing inputs"};
    return null;
  }
  function syncOperationFeedback(){
    const panel=$("stage-operation"),snapshot=operationSnapshot();
    if(!snapshot){
      if(ppeTimer!==null){clearInterval(ppeTimer);ppeTimer=null;}
      ppeState=null;panel.hidden=true;return;
    }
    const now=performance.now();
    if(!ppeState||ppeState.key!==snapshot.key)ppeState={key:snapshot.key,start:snapshot.started||now,last:now,phase:snapshot.phase,frame:frameSequence};
    if(ppeState.phase!==snapshot.phase||ppeState.frame!==frameSequence){ppeState.phase=snapshot.phase;ppeState.frame=frameSequence;ppeState.last=now;}
    const elapsed=Math.max(0,Math.floor((now-ppeState.start)/1000));
    const quiet=(now-ppeState.last)/1000;
    const detail=quiet>=60?"No recent update · you can wait or cancel if available":quiet>=30?"No new stage update yet":quiet>=15?"This stage may take a little longer":snapshot.detail; const progress=$("stage-operation-progress"); progress.hidden=!snapshot.progress; if(snapshot.progress){progress.max=snapshot.progress.max;progress.value=snapshot.progress.value;} $("stage-operation-cancel").hidden=!snapshot.cancel; panel.dataset.initial=String(elapsed<3);
    if($("stage-operation-phase").textContent!==snapshot.phase)$("stage-operation-phase").textContent=snapshot.phase;
    if($("stage-operation-detail").textContent!==detail)$("stage-operation-detail").textContent=detail;
    $("stage-operation-time").textContent=elapsed<60?elapsed+"s":Math.floor(elapsed/60)+"m "+elapsed%60+"s";
    panel.hidden=false;previewStage.setAttribute("aria-busy","true");
    $("preview-loading").hidden=true;
    if(ppeTimer===null)ppeTimer=setInterval(syncOperationFeedback,1000);
  }

  async function prepareWorkingSource(result) {
    const match = /^\/local\/history\/([0-9a-f]{32})\/image\/(\d+)$/.exec(new URL(result.uri,location.href).pathname);
    if (match) {
      const response = await fetch("/local/history/"+match[1]+"/source/"+match[2], {method:"POST",signal:AbortSignal.timeout(30000)});
      if(!response.ok) throw new Error("Could not prepare the working canvas ("+response.status+").");
      return (await response.json()).source;
    }
    return uploadFile(await readResultFile(result),true);
  }

  async function promoteWorkingCanvas(result, guard=()=>true, completedRequest=null, maskInfo=null) {
    if (!result || !guard()) return false;
    const targetId=selectedLayerId, originalPath=currentLayerRevision(),fitCanvas=hasDocumentCanvas()&&simpleCanvas();
    if(workspaceReady&&!originalPath)return false;
    if(result.historyId&&workingCanvas?.source===originalPath&&workingCanvas.filename===result.filename&&workingCanvas.historyId===result.historyId){
      showResultImage(result);return true;
    }
    const sameLayer=()=>guard()&&selectedLayerId===targetId&&state.sourcePath===originalPath&&(!workspaceReady||layerById(targetId)?.path===originalPath);
    preparingInputs.add("edit");
    const previousPhase=toolOperation?.phase,previousDetail=toolOperation?.detail;
    if(toolOperation){toolOperation.phase="Updating layer";toolOperation.detail="Preparing the finished image";}
    else layerCommit={id:targetId,phase:"Updating layer",started:performance.now()};
    renderStatus();
    try {
      const path=await prepareWorkingSource(result);
      if(!draftUploadUrl(path)) throw new Error("Invalid working canvas source.");
      const url=draftUploadUrl(path);
      const decoded=new Image(); decoded.src=url; await decoded.decode();
      if(!sameLayer())return false;
      // Clear only the completed prompt; preserve text typed for the next edit.
      const captureVariant=completedRequest&&result.mode==="edit"&&!completedRequest.outpaint&&workspaceReady;
      const originalLayer=captureVariant?layerById(targetId):null;
      const beforeEdit=originalLayer?JSON.parse(JSON.stringify(originalLayer)):null;
      if(beforeEdit){const {x,y,w,h,angle}=compPlacement(originalLayer);beforeEdit.placement={x,y,w,h,angle};}
      const resultTransparent=typeof result.transparent==="boolean"?result.transparent:imageHasAlpha(decoded);
      const label=result.mode==="background"?(result.request?.effect==="blur"?"Blur background":result.request?.effect==="replace"?"Replace background":"Remove background"):result.mode==="upscale"?"Upscale":result.request?.outpaint?"Expand":"AI edit";
      let layer;documentCommands.commit(label,()=>{switchingLayers=true;try{setUploadedImage("source",path,url);}finally{switchingLayers=false;}
      workingCanvas={source:path,filename:result.filename,historyId:result.historyId,transparent:resultTransparent};
      layer=layerById(targetId);
      if(maskInfo&&result.mode==="background")workingCanvas.backgroundMask={...maskInfo,path};
      if(layer){delete layer.cropRecipe;layer.path=path;layer.working=workingCanvas;layer.width=decoded.naturalWidth;layer.height=decoded.naturalHeight;layer.transparent=resultTransparent;if(fitCanvas&&(compositionSize.width!==layer.width||compositionSize.height!==layer.height)){delete layer.placement;compositionSize={width:layer.width,height:layer.height,manual:false};}}
      });if(beforeEdit&&layer&&path!==originalPath)lastLayerEdit={id:targetId,before:beforeEdit,after:path,beforeImage:beforeEdit.cropRecipe?completedRequest.source:beforeEdit.path};
      syncRequestRefs();refreshMentions(promptEditor);
      showResultImage(result);
      saveDraft("edit");persistWorkspaceLayers();syncLayerPanel();
      revealLayerImage($("source-img"));revealLayerImage(workspaceRows.get(targetId)?.querySelector("img"));
      return true;
    } catch(error) {
      queueNotice(error.message || "Could not prepare the working canvas.");
      return false;
    } finally {
      preparingInputs.delete("edit");
      layerCommit=null;
      if(toolOperation){toolOperation.phase=previousPhase||"Processing";toolOperation.detail=previousDetail;}
      renderStatus();
    }
  }

  async function useImageAsSource(result) {
    if (!result || workflowStatus[activeMode].busy) return;
    try {
      const file = await readResultFile(result);
      if (workflowStatus[activeMode].busy) return;
      setMode("edit");
      if (await (workspaceReady?uploadWorkspaceImage(file,selectedLayerId,true):loadImage(file,"source"))) {
        const tile = inputTiles.get("source");
        tile.querySelector(".input-slot").focus({ preventScroll: true });
        tile.classList.remove("source-received");
        requestAnimationFrame(() => requestAnimationFrame(() => tile.classList.add("source-received")));
      }
    } catch (error) {
      if (activeMode === "edit") setStatus(error.message);
      else generationStatus(error.message);
    }
  }

  $("split-toggle").onclick = () => {
    if ($("split-toggle").hidden) return;
    setSplitView(!splitOn);
    updatePreview();
  };

  const divider = $("split-divider"), splitWrap = $("split-wrap");
  let splitDrag = null;
  function positionSplit(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return;
    const pct = Math.min(100, Math.max(0, number));
    splitWrap.style.setProperty("--split-position", pct + "%");
    divider.setAttribute("aria-valuenow", String(Math.round(pct)));
    $("split-clip").style.clipPath = "inset(0 " + (100 - pct) + "% 0 0)";
  }
  function splitPointerFraction(event) {
    const bounds = splitWrap.getBoundingClientRect();
    return bounds.width ? Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)) : null;
  }
  splitWrap.addEventListener("pointerdown", event => {
    if (!splitOn || !event.isPrimary || event.button !== 0 || splitDrag) return;
    const x = splitPointerFraction(event);
    if (x === null) return;
    event.preventDefault();
    event.stopPropagation();
    // Grabbing the inset grip never jumps the boundary; clicking anywhere else seeks directly.
    if (!event.target.closest("#split-divider")) positionSplit(x * 100);
    const start = parseFloat(splitWrap.style.getPropertyValue("--split-position")) || Number(divider.getAttribute("aria-valuenow"));
    splitDrag = {id: event.pointerId, x, start};
    divider.setAttribute("data-pointer-focus", "");
    divider.focus({preventScroll: true});
    splitWrap.setPointerCapture(event.pointerId);
    document.documentElement.setAttribute("data-split-dragging", "");
  });
  splitWrap.addEventListener("pointermove", event => {
    const drag = splitDrag;
    if (!splitOn || drag?.id !== event.pointerId || !splitWrap.hasPointerCapture(event.pointerId)) return;
    const x = splitPointerFraction(event);
    if (x === null) return;
    event.preventDefault();
    event.stopPropagation();
    // Map each side of the initial grip position to its true endpoint, including when the grip is inset.
    const pct = x <= 0 ? 0 : x >= 1 ? 100 : x < drag.x
      ? drag.start * x / Math.max(drag.x, .000001)
      : drag.start + (100 - drag.start) * (x - drag.x) / Math.max(1 - drag.x, .000001);
    positionSplit(pct);
  });
  function stopSplitDrag() {
    const drag = splitDrag;
    splitDrag = null;
    document.documentElement.removeAttribute("data-split-dragging");
    if (drag && splitWrap.hasPointerCapture(drag.id)) splitWrap.releasePointerCapture(drag.id);
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    splitWrap.addEventListener(type, event => {
      if (splitDrag?.id !== event.pointerId) return;
      stopSplitDrag();
      event.stopPropagation();
    });
  }
  window.addEventListener("blur", stopSplitDrag);
  divider.addEventListener("blur", () => divider.removeAttribute("data-pointer-focus"));
  divider.addEventListener("keydown", event => {
    divider.removeAttribute("data-pointer-focus");
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const current = Number(divider.getAttribute("aria-valuenow"));
    positionSplit(event.key === "Home" ? 0 : event.key === "End" ? 100 : current + (event.key === "ArrowLeft" ? -5 : 5));
  });

  // Changing the instruction or the source makes a previously written JSON stale,
  // like the classic app: clear it so the next run regenerates it.


  // ---------- result handling ----------
  async function selectStageImage(result, canSelect = () => true) {
    if(bgBusy || bgCorrection || bgOpeningCorrection || preparingInputs.has("edit"))return false;
    const selection = { result };
    pendingStageSelection = selection;
    const current = $("result-img");
    let decoded = null;
    try {
      if (current.getAttribute("src") !== result.uri || !current.complete || !current.naturalWidth) {
        decoded = new Image();
        decoded.src = result.uri;
        await decoded.decode();
      }
      if (pendingStageSelection !== selection || !canSelect()) return false;
      if (!backgroundMode && activeMode==="edit" && !workflowStatus.edit.busy && !result.inputPath) {
        const guard=()=>pendingStageSelection===selection && canSelect() && activeMode==="edit" && !backgroundMode;
        return await promoteWorkingCanvas(result,guard);
      }
      showResultImage(result, decoded);
      return true;
    } catch {
      if (pendingStageSelection === selection) queueNotice("Could not open this image.");
      return false;
    } finally {
      if (pendingStageSelection === selection) pendingStageSelection = null;
    }
  }

  function showResultImage(result, decoded = null) {
    pendingStageSelection = null;
    if (splitOn) setSplitView(false);
    docState.result = result;
    if (result && activeMode === "edit") reviewingMask = false;
    updateHistorySelection();
    let img = $("result-img");
    if (decoded) {
      decoded.id = img.id;
      decoded.className = "decoded-result";
      decoded.hidden = img.hidden;
      decoded.addEventListener("load", updatePreview);
      img.replaceWith(decoded);
      img = decoded;
    }
    const download = $("download-result");
    if(result&&result.mode==="background"&&$("ai-mask-overlay")&&!$("ai-mask-overlay").hidden)queueMicrotask(()=>void showAiMask());

    if (result) {
      download.href = result.uri;
      if (!decoded && img.getAttribute("src") !== result.uri) {
        img.classList.remove("decoded-result");
        img.src = result.uri;
      }
      img.alt = result.mode === "upscale" ? "Upscaled image" : result.mode === "background" ? "Background removed" : result.mode === "edit" ? "Edited image" : "Generated image";
      download.download = result.filename;
    } else {
      img.removeAttribute("src");
      download.removeAttribute("href");
    }
    updatePreview();
    scrollBatchSelection();
  }

  function createRenderResult(image, mode, request) {
    return {
      uri: image.image_data,
      thumbnail: image.history_id ? Promise.resolve(image.image_data.replace("/image/","/thumb/")) : makeThumbnail(image.image_data),
      seed: image.seed,
      filename: image.filename || "fibo-image.png",
      request,
      mode,
      sourcePath: mode === "edit" ? request.source : null,
      historyId: image.history_id ?? null,
      transparent:typeof image.transparent==="boolean"?image.transparent:undefined,
    };
  }

  function previousBatch(request, added = []) {
    if (!request.append_to) return [];
    const cover = docState.history.find(result => result.historyId === request.append_to);
    const existing = cover?.batch ?? (cover ? [cover] : []);
    // History may already contain some of the recovered images.
    return existing.filter(result => !added.some(image => image.filename === result.filename));
  }

  function matchingBatch(mode, settings) {
    const result = docState.result;
    if (!result?.historyId || result.mode !== mode || !result.request
        || !docState.history.some(cover => cover.historyId === result.historyId)) return null;
    const original = result.request;
    const keys = ["instruction", "negative_prompt", "source", "ref2", "ref3", "ref4", "mask",
      "inspiration", "width", "height", "outpaint", "outpaint_overlap", "mask_feather"];
    if (!settings.instruction) keys.push("json_instruction");
    return (settings.vgl_writer ?? "qwen") === (original.vgl_writer ?? "qwen") &&
      keys.every(key => ["outpaint","outpaint_overlap"].includes(key) ? JSON.stringify(settings[key] ?? null) === JSON.stringify(original[key] ?? null) : (settings[key] ?? "") === (original[key] ?? "")) ? result.historyId : null;
  }

  async function showRenderBatch(payload, mode, request) {
    const images = payload.images ?? (payload.image_data ? [payload] : []);
    const report = mode === "edit" ? setStatus : generationStatus;
    const focusedBatchIndex = [...batchCarousel.querySelectorAll(".batch-chip")].indexOf(document.activeElement);
    if (!images.length && !payload.cancelled) throw new Error("The render did not return an image.");
    const results = images.map((image, index) => {
        const streamed = payload.streamedResults?.[index];
      return streamed?.seed === image.seed ? streamed : createRenderResult(image, mode, request);
    });
    if (results.length) {
      if (isRenderProjectCurrent(request) && mode === "edit" && mode === activeMode && request.mask_revision === maskRevision) setMaskMode(false);
      const combined = [...previousBatch(request, results), ...results];
      const batch = combined.length > 1 ? combined : null;
      for (const result of combined) result.batch = batch;
      const cover = combined[0];
      docState.history = [cover, ...docState.history.filter(result => !cover.historyId ||
        result.historyId !== cover.historyId)];
      const chosen=results.includes(docState.result) ? docState.result : results[0];
      const stillEditing=()=>isRenderProjectCurrent(request) && mode==="edit" && activeMode==="edit" && !backgroundMode &&
        state.sourcePath===(request.canvas_edit?.anchor||request.layer_source||request.source) &&
        (!request.layer_token||selectedLayerId===request.layer_token);
      renderHistory();
      if(!isRenderProjectCurrent(request)){queueNotice("Render saved in Assets for another project.");}
      else if (mode==="edit" && !payload.cancelled && stillEditing()) {
        const promoted=request.canvas_edit?await commitCanvasRender(chosen,request,stillEditing):await promoteWorkingCanvas(chosen,stillEditing,request);
        if(!promoted && stillEditing()&&!request.canvas_edit) showResultImage(chosen);
      } else if(mode==="generate"&&request.layer_token&&!payload.cancelled){
        if(!await commitGeneratedLayer(chosen,request)&&isRenderProjectCurrent(request))showResultImage(chosen);
      } else if (mode === activeMode && mode!=="edit") showResultImage(chosen);
    }
    if (payload.batch_error) report(payload.batch_error);
    else if (payload.history_error) report("Images finished, but Studio could not save this run to History.");
    else if (payload.cancelled) report(images.length ? "Cancelled. Finished images are in History." : "Cancelled.");
    else if (payload.errors?.length) report("Finished with "+payload.errors.length+" failed images; successful results saved in History.");
    else {
      const vgl = images.reduce((total, image) => total + (image.vgl_seconds || 0), 0);
      const seconds = images.reduce((total, image) => total + (image.seconds || 0), 0);
      const timing = vgl ? "VGL " + vgl.toFixed(1) + " s · " : "";
      report("Done · " + timing + "render " + seconds.toFixed(1) + " s");
    }
    syncLayerPanel();syncCancelButtons();
    if (mode === activeMode && !batchCarousel.hidden) {
      batchCarousel.querySelectorAll(".batch-chip")[focusedBatchIndex]?.focus({ preventScroll: true });
      scrollBatchSelection();
    }
  }

  for (const id of ["steps", "generation-steps"]) {
    $(id).oninput = () => ($(id + "-val").textContent = $(id).value);
  }

  async function updateGenerationAvailability() {
    if(readinessPending)return;
    window.clearTimeout(generationAvailabilityRequest);
    readinessPending=true;
    const before=[generationReady,editInferenceReady,upscaleReady,backgroundReady,JSON.stringify(readinessReasons)];
    const first=!runtimeCapabilitiesKnown;
    try {
      const response=await fetch("/health",{cache:"no-store",signal:AbortSignal.timeout(3000)});
      if(!response.ok)throw new Error("Health check failed");
      const health=await response.json();
      runtimeCapabilitiesKnown=true;
      generationReady=health.generation_ready===true;editInferenceReady=health.edit_ready===true;
      upscaleReady=health.upscale_ready===true;
      backgroundReady=typeof health.background_removal_ready==="boolean"?health.background_removal_ready:null;
      readinessReasons=health.readiness_reasons||{};
    } catch {
      runtimeCapabilitiesKnown=true;
      generationReady=editInferenceReady=upscaleReady=false;
      backgroundReady=false;
      readinessReasons=Object.fromEntries(["generate","edit","upscale","background"].map(mode=>[mode,"Could not reach the local Studio service."]));
    } finally {
      readinessPending=false;
      generationAvailabilityRequest=window.setTimeout(updateGenerationAvailability,10000);
    }
    if(first||before.some((v,i)=>v!==[generationReady,editInferenceReady,upscaleReady,backgroundReady,JSON.stringify(readinessReasons)][i])){
      if(!workflowStatus.generate.busy&&!preparing("generate"))generationStatus(generationReady?"Ready when you are.":unreadyText("generate"));
      else renderStatus();
      if(backgroundMode&&!bgBusy)updatePreview();
    }
  }
  function setMode(mode) {
    for (const menu of document.querySelectorAll(".choice-menu:popover-open")) menu.hidePopover();
    if (bgBusy || bgCorrection || bgOpeningCorrection || preparing(activeMode)) return;
    leaveBackgroundMode();
    if (mode === activeMode) return;

    pendingStageSelection = null;
    saveDraft(activeMode);
    activeMode = mode;
    if (!restoringDrafts) writeSession("fibo-studio-mode", mode);
    if (mode !== "generate" && $("aspect-menu").matches(":popover-open")) $("aspect-menu").hidePopover();
    for(const kind of ["edit","generate"]){
      const panel=$(kind+"-inputs");panel.hidden=kind!==mode;
      if(kind===mode)panel.querySelector(".sidebar-scroll").scrollTop=0;
    }
    updatePreview();
    renderStatus();
    if (!runtimeCapabilitiesKnown) void updateGenerationAvailability();
  }

  function generationStatus(text, busy = false, rendering = busy) {
    workflowStatus.generate = { text, busy, rendering };
    renderStatus();
  }

  const aspectControl = $("generation-aspect");
  const widthControl = $("generation-width");
  const heightControl = $("generation-height");
  for(const control of [widthControl,heightControl]){
    control.min=PIXEL_POLICY.generate.minimum;control.max=PIXEL_POLICY.generate.side;control.step=PIXEL_POLICY.generate.stride;
  }
  const customSize = $("generation-custom-size");
  let customDimensions = null;
  let lastSizePreset = aspectControl.value;
  const aspectMenu = $("aspect-menu");
  const aspectTrigger = $("aspect-trigger");
  const aspectButtons = new Map();
  aspectTrigger.closest(".field").after(customSize);

  const aspectList = $("aspect-list");
  function aspectSummary(option) {
    return option.value === "custom" ? "Custom size" : option.textContent.split(" (")[0].trim();
  }

  function previewAspect(option) {
    const custom = option.value === "custom";
    const [width, height] = custom
      ? customSize.hidden ? customDimensions ?? [widthControl.valueAsNumber, heightControl.valueAsNumber]
        : [widthControl.valueAsNumber, heightControl.valueAsNumber]
      : [Number(option.dataset.width), Number(option.dataset.height)];
    const w = Number(width) > 0 ? Number(width) : 1;
    const h = Number(height) > 0 ? Number(height) : 1;
    const scale = Math.min(58 / w, 34 / h);
    const preview = $("aspect-preview");
    preview.style.setProperty("--aspect-shape-width", w * scale + "px");
    preview.style.setProperty("--aspect-shape-height", h * scale + "px");
    preview.toggleAttribute("data-custom", custom);
  }

  const aspectOptions=new Map([...aspectControl.options].map(option=>[option.value,option]));
  StudioReact.aspectChoices(aspectList,{
    options:[...aspectOptions].map(([id,option])=>({id,label:option.textContent.trim(),summary:aspectSummary(option),
      size:id==="custom"?"":option.dataset.width+" × "+option.dataset.height,disabled:option.disabled})),
    onPreview:id=>{const option=aspectOptions.get(id);if(option&&!option.disabled)previewAspect(option);},
    onChoose:id=>{
      if(aspectControl.value!==id){aspectControl.value=id;aspectControl.dispatchEvent(new Event("change",{bubbles:true}));}
      aspectMenu.hidePopover();
      (id==="custom"?widthControl:aspectTrigger).focus();
    }
  });
  for(const button of aspectList.querySelectorAll("[data-aspect-choice]"))aspectButtons.set(button.dataset.aspectChoice,button);
  aspectList.onpointerleave = () => previewAspect(aspectControl.selectedOptions[0]);

  function updateAspectTrigger() {
    const option = aspectControl.selectedOptions[0];
    const [width, height] = [widthControl.valueAsNumber, heightControl.valueAsNumber];
    aspectTrigger.toggleAttribute("data-custom", option.value === "custom");
    $("aspect-value").textContent = option.value === "custom" ? "Custom" : option.value;
    const [shapeWidth, shapeHeight] = option.value === "custom" && !(width > 0 && height > 0)
      ? [1, 1] : option.value === "custom" ? [width, height] : option.value.split(":").map(Number);
    const iconScale = 14 / Math.max(shapeWidth, shapeHeight);
    aspectTrigger.style.setProperty("--aspect-icon-width", Math.max(2, shapeWidth * iconScale) + "px");
    aspectTrigger.style.setProperty("--aspect-icon-height", Math.max(2, shapeHeight * iconScale) + "px");
    $("aspect-dimensions").textContent = width > 0 && height > 0
      ? width + "×" + height : "Set dimensions";
    previewAspect(option);
    const custom=option.value==="custom";
    const rule=PIXEL_POLICY.generate;
    const oversized=custom&&width>0&&height>0&&!validPixelSize(width,height,rule);
    heightControl.setCustomValidity(oversized?pixelLimitMessage(width,height,rule,"Generate output"):"");
    $("generation-size-hint").textContent=oversized?pixelLimitMessage(width,height,rule,"Generate output"):rule.minimum+"–"+rule.side+" px per side, in steps of "+rule.stride+".";
    $("generation-size-hint").toggleAttribute("data-size-error",oversized);
    heightControl.setAttribute("aria-invalid",String(oversized));
    for (const [value, button] of aspectButtons) {
      button.setAttribute("aria-pressed", String(value === option.value));
    }
  }

  function supportedImageSize(width, height) {
    const {minimum:minSide,side:maxSide,pixels:maxPixels,stride}=PIXEL_POLICY.generate;
    const maxScale = Math.min(maxSide / Math.max(width, height), Math.sqrt(maxPixels / (width * height)));
    const scale = Math.min(maxScale, Math.max(1, minSide / Math.min(width, height)));
    const snap = side => Math.max(minSide, Math.min(maxSide, Math.round(side * scale / stride) * stride));
    let [w, h] = [snap(width), snap(height)];
    // Rounding both sides up can push an otherwise valid size over the pixel limit.
    if (w * h > maxPixels) {
      if (w >= h) w = Math.floor(maxPixels / h / stride) * stride;
      else h = Math.floor(maxPixels / w / stride) * stride;
    }
    return [w, h];
  }


  aspectControl.addEventListener("change", () => {
    const option = aspectControl.selectedOptions[0];
    lastSizePreset = option.value;
    if (option.value === "custom") {
      if (customDimensions) [widthControl.value, heightControl.value] = customDimensions;
      customSize.hidden = false;
    } else {
      if (!customSize.hidden) customDimensions = [widthControl.value, heightControl.value];
      customSize.hidden = true;
      widthControl.value = option.dataset.width;
      heightControl.value = option.dataset.height;
    }
    updateAspectTrigger();
  });
  widthControl.addEventListener("input", updateAspectTrigger);
  heightControl.addEventListener("input", updateAspectTrigger);
  updateAspectTrigger();

  const styledChoices = new Map();
  function positionChoiceMenu(menu, trigger) {
    if (!menu.matches(":popover-open")) return;
    if (!trigger.getClientRects().length) { menu.hidePopover(); return; }
    const { left, top, bottom, width } = trigger.getBoundingClientRect();
    const below = innerHeight - bottom - 20;
    const above = top - 20;
    menu.style.width = Math.min(innerWidth - 24, Math.max(220, width)) + "px";
    menu.style.maxHeight = "";
    const openBelow = below >= menu.scrollHeight || below >= above;
    menu.style.maxHeight = Math.max(48, openBelow ? below : above) + "px";
    menu.style.left = Math.max(12, Math.min(left, innerWidth - menu.offsetWidth - 12)) + "px";
    menu.style.top = (openBelow ? bottom + 8 : Math.max(12, top - menu.offsetHeight - 8)) + "px";
    menu.dataset.positioned = "";
  }
  function wireStyledChoice(id) {
    const select = $(id);
    const label = select.parentElement;
    const field = document.createElement("div");
    field.className = label.className;
    const title = document.createElement("span");
    title.id = id + "-label";
    title.textContent = label.firstChild.textContent.trim();
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.id = id + "-trigger";
    trigger.className = "aspect-trigger choice-trigger";
    trigger.setAttribute("popovertarget", id + "-menu");
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-labelledby", title.id + " " + id + "-value");
    trigger.innerHTML = '<span><strong id="' + id + '-value"></strong></span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    const menu = document.createElement("div");
    menu.id = id + "-menu";
    menu.className = "aspect-menu choice-menu";
    menu.setAttribute("popover", "auto");
    menu.setAttribute("role", "group");
    menu.setAttribute("aria-labelledby", title.id);
    const list = document.createElement("div");
    list.className = "aspect-list";
    menu.append(list);
    label.before(field);
    field.append(title, trigger, menu, select);
    select.hidden = true;
    for (const child of [...label.children]) field.append(child);
    label.remove();
    const rows = new Map();
    for (const option of select.options) {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "aspect-row";
      const text = document.createElement("strong");
      text.textContent = option.textContent.trim();
      row.append(text);
      row.onclick = () => {
        if (select.disabled || option.disabled) return;
        if (select.value !== option.value) {
          select.value = option.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
        }
        menu.hidePopover();
        trigger.focus({ preventScroll: true });
      };
      rows.set(option.value, row);
      list.append(row);
    }
    function sync() {
      $(id + "-value").textContent = select.selectedOptions[0]?.textContent.trim() ?? "";
      trigger.disabled = select.disabled;
      for (const option of select.options) {
        const row = rows.get(option.value);
        row.disabled = select.disabled || option.disabled;
        row.setAttribute("aria-pressed", String(option.selected));
      }
      if (select.disabled && menu.matches(":popover-open")) menu.hidePopover();
    }
    styledChoices.set(id, sync);
    select.addEventListener("change", sync);
    new MutationObserver(sync).observe(select, { attributes: true, subtree: true, attributeFilter: ["disabled", "selected"] });
    menu.addEventListener("toggle", event => {
      const open = event.newState === "open";
      trigger.setAttribute("aria-expanded", String(open));
      if (open) {
        sync();
        positionChoiceMenu(menu, trigger);
        rows.get(select.value)?.focus({ preventScroll: true });
      } else delete menu.dataset.positioned;
    });
    menu.addEventListener("keydown", event => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      const enabled = [...rows.values()].filter(row => !row.disabled);
      if (!enabled.length) return;
      event.preventDefault();
      const index = enabled.indexOf(document.activeElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? enabled.length - 1 :
        (index + (event.key === "ArrowDown" ? 1 : -1) + enabled.length) % enabled.length;
      enabled[next].focus();
    });
    const reposition = () => positionChoiceMenu(menu, trigger);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", event => {
      if (!(event.target instanceof Node) || !menu.contains(event.target)) reposition();
    }, { capture: true, passive: true });
    sync();
  }
  // VGL uses the explicit switch; its hidden select retains draft compatibility.

  function positionAspectMenu() {
    if (!aspectMenu.matches(":popover-open")) return;
    const { left, top, bottom } = aspectTrigger.getBoundingClientRect();
    const below = innerHeight - bottom - 20;
    const above = top - 20;
    const openBelow = below >= aspectMenu.scrollHeight || below >= above;
    aspectMenu.style.maxHeight = Math.max(48, openBelow ? below : above) + "px";
    aspectMenu.style.left = Math.max(12, Math.min(left, innerWidth - aspectMenu.offsetWidth - 12)) + "px";
    aspectMenu.style.top = (openBelow ? bottom + 8 : Math.max(12, top - aspectMenu.offsetHeight - 8)) + "px";
    aspectMenu.dataset.positioned = "";
  }
  aspectMenu.addEventListener("toggle", event => {
    const open = event.newState === "open";
    aspectTrigger.setAttribute("aria-expanded", String(open));
    if (open) {
      positionAspectMenu();
      aspectButtons.get(aspectControl.value).focus({ preventScroll: true });
    } else {
      delete aspectMenu.dataset.positioned;
    }
  });
  aspectMenu.addEventListener("keydown",event=>{
    if(!["ArrowUp","ArrowDown","Home","End"].includes(event.key))return;
    const choices=[...aspectButtons.values()].filter(button=>!button.disabled);
    const index=choices.indexOf(document.activeElement);if(index<0)return;
    event.preventDefault();
    const next=event.key==="Home"?0:event.key==="End"?choices.length-1:(index+choices.length+(event.key==="ArrowUp"?-1:1))%choices.length;
    choices[next]?.focus();
  });
  window.addEventListener("resize", positionAspectMenu);
  window.addEventListener("scroll", event => {
    if (!(event.target instanceof Node) || !aspectMenu.contains(event.target)) positionAspectMenu();
  }, { capture: true, passive: true });

  $("generate-form").onsubmit = async (event) => {
    event.preventDefault();
    if (!generationReady || !canGenerateIntoCanvas()) return;
    if(!widthControl.reportValidity()||!heightControl.reportValidity())return;
    const request = {
      project_id: currentRenderProjectId(),
      instruction: serializePrompt(generationPrompt),

      vgl_writer: studioPromptProcessing(),
      layer_token: emptyLayer?.id||newLayerId(),
      first_layer: !emptyLayer,
      inspiration: null,
      width: $("generation-width").valueAsNumber,
      height: $("generation-height").valueAsNumber,

      image_count: 1,

      seed: 42,
      randomize: true,
    };
    if (!request.instruction) {
      queueNotice("Describe the image you want to generate.");
      return;
    }
    if(!validPixelSize(request.width,request.height,PIXEL_POLICY.generate)){queueNotice(pixelLimitMessage(request.width,request.height,PIXEL_POLICY.generate,"Generate output"));return;}
    // An empty layer is an independent generation, not a repeat of another batch.
    preparingInputs.add("generate");
    renderStatus();
    try {
      await enqueueRender("generate", request);
      rememberGeneration(request.instruction);
    } catch (error) {
      queueNotice(error.message);
    } finally {
      preparingInputs.delete("generate");
      renderStatus();
    }
  };
  const inspectorLayout = matchMedia("(max-width: 1180px)");
  const compactWorkspace = matchMedia("(min-width: 761px) and (max-width: 1180px)");
  const toolbar=$("project-workspace-bar");
  new ResizeObserver(([entry])=>{
    const w=entry.contentRect.width;
    if(w<=0)return;
    toolbar.toggleAttribute("data-tight-tools",w<680);
    toolbar.toggleAttribute("data-tight-meta",w<540);
    toolbar.toggleAttribute("data-tight-history",w<385);
  }).observe(toolbar);
  const inspector = $("studio-history");
  const inspectorTriggers = [$("open-workspace-inspector")];
  function syncInspectorLayout() {
    const drawer = inspectorLayout.matches && document.body.dataset.workspaceView === "studio";
    if (!drawer && inspector.matches(":popover-open")) inspector.hidePopover();
    inspector.toggleAttribute("popover", drawer);
  }
  function showStudioInspector() {
    if (!inspector.hasAttribute("popover") || inspector.matches(":popover-open")) return;
    inspector.showPopover({source:inspectorTriggers[0]});
  }
  inspectorTriggers.forEach(button=>{
    button.setAttribute("aria-controls","studio-history");
    button.setAttribute("aria-expanded","false");
  });
  inspector.addEventListener("toggle",()=>{
    inspectorTriggers.forEach(button=>button.setAttribute("aria-expanded",String(inspector.matches(":popover-open"))));
  });
  inspectorLayout.addEventListener("change",syncInspectorLayout);
  window.addEventListener("fibo-library-view-changed",syncInspectorLayout);


  // Keep shared generation parameters together.
  for(const mode of ["edit","generate"]){
    const panel=$(mode+"-inputs"),settings=panel.querySelector(".primary-settings");
    if(settings)panel.querySelector(".sidebar-scroll").append(settings);
  }
  $("background-inputs").querySelector(".sidebar-scroll").append($("upscale-settings"),$("bg-settings"),$("ai-preview-settings"));
  function canGenerateIntoCanvas(){
    return workspaceReady&&!backgroundMode&&!layerSwitchBlocked()&&(emptyLayer?!emptyLayer.locked:!compLayers().length);
  }
  function layerJobBusy(){return committingLayer||Boolean(emptyLayer&&((activeRender?.request?.layer_token===emptyLayer.id)||queueJobs.some(job=>job.request?.layer_token===emptyLayer.id)));}
  const layerInitialKey="fibo-layer-initial-v1";
  function persistWorkspaceLayers(){
    if(!workspaceReady)return;
    const initial=readSession(layerInitialKey)||{};
    const retained=new Map();
    // For already-open tabs, recover the earliest recorded appearance when
    // available. New layers get a checkpoint on their first persisted state.
    for(const entry of compositionUndo)for(const l of entry.state?.layers||[]){
      if(!l.referenceOnly&&!retained.has(l.id))retained.set(l.id,l);
    }
    for(const l of workspaceLayers)if(!l.referenceOnly&&!retained.has(l.id))retained.set(l.id,l);
    for(const entry of compositionRedo)for(const l of entry.state?.layers||[]){
      if(!l.referenceOnly&&!retained.has(l.id))retained.set(l.id,l);
    }
    const next=Object.fromEntries([...retained].map(([id,l])=>[id,initial[id]||stripUnrestorableMask(resettableLayer(l))]));
    writeSession(layerInitialKey,next);
    const session=structuredClone(workspaceSnapshot());
    const sessionLayers=[...session.layers,...historyLayers(session.history.undo),...historyLayers(session.history.redo)];
    writeSession(pendingMaskKey,hasPendingLayerMask()?true:null);
    sessionLayers.forEach(stripUnrestorableMask);
    writeSession("fibo-workspace-layers-v2",session);
    releaseObsoleteLayerMasks();
    syncProjectSaveState();
  }
  function layerSwitchBlocked(){return Boolean(compositionBusy||editorCommitting||activeRender||queueJobs.length||committingLayer||preparing("edit")||preparing("generate")||bgBusy||bgCorrection||bgOpeningCorrection);}
  const workspaceRows=new Map();
  const sharedSettings=["seed","randomize","steps","image-count"];
  function copyLayerSettings(from,to){
    for(const key of sharedSettings){
      const src=$(from+key),dst=$(to+key);
      if(src.type==="checkbox")dst.checked=src.checked;
      else if(key==="image-count")setImageCount(dst.id,src.value);
      else dst.value=src.value;
    }
    $(to+"steps").dispatchEvent(new Event("input"));
  }
  function loadLayerDraft(layer){
    const draft=layer.draft;
    if(!draft){
      copyLayerSettings("","generation-");restoreNamedPrompt(generationPrompt,"");
      aspectControl.value="1:1";aspectControl.dispatchEvent(new Event("change",{bubbles:true}));return;
    }
    if([...aspectControl.options].some(o=>o.value===draft.aspect))aspectControl.value=draft.aspect;
    if(Array.isArray(draft.custom))customDimensions=draft.custom;
    aspectControl.dispatchEvent(new Event("change",{bubbles:true}));
    for(const id of draftFields.generate){
      const v=draft.fields?.[id],input=$(id);
      if(id==="generation-prompt")restoreNamedPrompt(generationPrompt,v);
      else if(input.type==="checkbox"&&typeof v==="boolean")input.checked=v;
      else if(imageCountIds.includes(id))setImageCount(id,v??1);
      else if(typeof v==="string")input.value=v;
    }
    if(aspectControl.value==="custom"){widthControl.value=draft.width||1024;heightControl.value=draft.height||1024;}
    updateAspectTrigger();$("generation-steps").dispatchEvent(new Event("input"));
  }
  function rememberTemporarySelection(){
    if(!selectedLayerId||!state.sourcePath||layerMaskMode)return;
    if(hasMask)temporarySelections.set(selectedLayerId,{source:state.sourcePath,actions:maskActions,step:maskStep,feather:$("mask-feather").value});
    else temporarySelections.delete(selectedLayerId);
  }
  function selectWorkspaceLayer(id,force=false){
    const layer=layerById(id);
    if(!layer||layer.referenceOnly||(!force&&layerSwitchBlocked()))return false;
    if(!force&&selectedLayerId===id){editorSelected=true;if(editorReady)syncEditorControls();return true;}
    if(editorPending&&!force){queueNotice("The current edit is still being saved. Try again.");return false;}
    if(editorReady)resetEditorForLayer();
    if(!force&&(layerMaskMode||drawingPointer!==null||samBusy||readOutpaint())){queueNotice("Finish the current tool action before switching layers.");return false;}
    if(!force)rememberTemporarySelection();
    if(!force)saveDraft(activeMode);
    switchingLayers=true;
    try{
      selectedLayerId=id;
      emptyLayer=layer.path?null:layer;
      if(layer.path){
        state.sourcePath=layer.path;layerNames.source=layer.name;
        showSource(draftUploadUrl(layer.path));setInputPreview("source",draftUploadUrl(layer.path),false);
        workingCanvas=layer.working?.source===layer.path?layer.working:null;
        syncRequestRefs();setMode("edit");
      }else{
        state.sourcePath=null;state.refPaths={2:null,3:null,4:null};workingCanvas=null;
        clearMask();saveMaskDraft();
        $("source-img").hidden=true;$("source-img").removeAttribute("src");setInputPreview("source",null,false);
        setMode("generate");loadLayerDraft(layer);
      }
      refreshMentions(promptEditor);updatePreview();syncLayerPanel();
    }finally{switchingLayers=false;}
    const selection=!force&&temporarySelections.get(id),currentSource=state.sourcePath;
    if(selection?.source===currentSource&&currentSource)void $("source-img").decode().then(()=>{
      if(selectedLayerId!==id||state.sourcePath!==currentSource||maskStep||state.brushOn||layerMaskMode||backgroundMode)return;
      maskActions=selection.actions;maskStep=selection.step;hasMask=true;reviewingMask=true;
      $("mask-feather").value=selection.feather;updatePreview();syncMask();saveMaskDraft();
    }).catch(()=>{});
    saveDraft(activeMode);persistWorkspaceLayers();return true;
  }
  function selectNoCanvasLayer(){
    selectedLayerId=null;emptyLayer=null;state.sourcePath=null;state.refPaths={2:null,3:null,4:null};workingCanvas=null;
    $("source-img").hidden=true;$("source-img").removeAttribute("src");setInputPreview("source",null,false);
    showResultImage(null);setMode("generate");
  }
  function beginEmptyLayer(referenceOnly=false){
    if(layerSwitchBlocked()||backgroundMode||editorPending||layerMaskMode||layerMaskOpening||drawingPointer!==null||samBusy){queueNotice("Finish the current task first.");return false;}
    if(readOutpaint()){queueNotice("Finish the current expansion first.");return false;}
    if(state.brushOn)exitSelectionTool();
    const first=!compLayers().length;
    saveDraft(activeMode);
    const layer={id:newLayerId(),name:nextLayerName(),path:null,draft:first?readSession("fibo-studio-draft-generate"):null,referenceOnly:!!referenceOnly};
    documentCommands.commit(referenceOnly?"Add reference":"Add layer",()=>workspaceLayers.unshift(layer));
    selectWorkspaceLayer(layer.id);
    if($("studio-history").matches(":popover-open"))$("studio-history").hidePopover();
    generationPrompt.focus({preventScroll:true});return true;
  }
  function removeWorkspaceLayer(id){
    if(layerSwitchBlocked()||editorPending)return;
    const layer=layerById(id);if(!layer||layer.locked){queueNotice("Unlock the layer before deleting it.");return;}
    if(id===selectedLayerId&&(hasMask||state.brushOn||readOutpaint())){queueNotice("Finish or clear the current selection or expansion first.");return;}
    documentCommands.commit(layer.referenceOnly?"Remove project asset":"Remove layer",()=>{workspaceLayers=workspaceLayers.filter(l=>l.id!==id);
    if(!layer.referenceOnly&&layer.path&&!hasCanvasImageLayers()&&compositionSize?.manual!==true)compositionSize=null;});
    for(const chip of promptEditor.querySelectorAll(".image-tag"))if(chip.dataset.target===id)chip.remove();
    if(selectedLayerId===id){
      const next=compLayers().find(l=>l.path)||compLayers()[0];
      if(next)selectWorkspaceLayer(next.id,true);
      else{
        clearMask();resetOutpaint(false);selectNoCanvasLayer();
      }
    }
    syncRequestRefs();refreshMentions(promptEditor);persistWorkspaceLayers();saveDraft("edit");updatePreview();syncLayerPanel();
  }
  async function uploadWorkspaceImage(file,target,internal=false){if(editorPending&&!await finishLocalEditor())return false;
    if(layerSwitchBlocked()||editorPending)return false;
    let layer=layerById(target)||layerById(selectedLayerId);
    if(layer?.locked){queueNotice("Unlock the layer before replacing its image.");return false;}
    if(!layer||!layer.path&&!layer.referenceOnly){if(layer&&layer.id!==selectedLayerId&&!selectWorkspaceLayer(layer.id))return false;return addCanvasFiles([file]);}
    if(layer.id!==selectedLayerId&&!selectWorkspaceLayer(layer.id))return false;
    const id=layer.id;
    preparingInputs.add("edit");renderStatus();
    let path;
    try{path=await uploadFile(file,internal);if(!draftUploadUrl(path))throw Error("Invalid image upload.");}
    catch(error){queueNotice(error.message||String(error));return false;}
    finally{preparingInputs.delete("edit");renderStatus();}
    if(!layerById(id))return false;
    documentCommands.commit("Replace image",()=>{delete layer.cropRecipe;layer.path=path;layer.working=null;layer.draft=null;delete layer.transparent;delete layer.width;delete layer.height;emptyLayer=null;});
    selectWorkspaceLayer(id,true);return true;
  }
  async function commitGeneratedLayer(result,request){
    const existing=layerById(request.layer_token);
    const canCreate=()=>request.first_layer===true&&!compLayers().length;
    if(existing?(existing.path||existing.locked||existing.referenceOnly):!canCreate())return false;
    const layer=existing||{id:request.layer_token,name:null,path:null};
    committingLayer=true;layerCommit={id:layer.id,phase:"Updating layer",started:performance.now()};renderStatus();
    try{
      const path=await prepareWorkingSource(result);if(!draftUploadUrl(path))throw Error("Invalid generated image source.");
      const decoded=new Image();decoded.src=draftUploadUrl(path);await decoded.decode();
      if(!isRenderProjectCurrent(request)||(existing?(layerById(layer.id)!==layer||layer.path||layer.locked||layer.referenceOnly):!canCreate()))return false;
      documentCommands.commit("Generate",()=>{
      sizeCanvasToFirstImage(decoded.naturalWidth,decoded.naturalHeight);
      if(!existing){layer.name=nextLayerName();workspaceLayers.unshift(layer);}
      delete layer.cropRecipe;layer.path=path;layer.draft=null;layer.width=decoded.naturalWidth;layer.height=decoded.naturalHeight;layer.transparent=typeof result.transparent==="boolean"?result.transparent:imageHasAlpha(decoded);layer.working={source:path,filename:result.filename,historyId:result.historyId,transparent:layer.transparent};
      emptyLayer=null;});
      copyLayerSettings("generation-","");
      selectWorkspaceLayer(layer.id,true);workingCanvas=layer.working;showResultImage(result);saveDraft("edit");persistWorkspaceLayers();syncLayerPanel();revealLayerImage($("source-img"));revealLayerImage(workspaceRows.get(layer.id)?.querySelector("img"));return true;
    }catch(error){queueNotice("Image saved to Assets, but could not fill the layer: "+error.message);return false;}
    finally{committingLayer=false;layerCommit=null;renderStatus();}
  }

  // Persistent library assets are independent copies of the original images.
  let libraryAssets=[],assetInventory=[],assetFavorites=new Set(),assetLoadVersion=0,assetCollection="all",assetBusy=false,assetDialogResolve=null;
  let pendingViewer=null,libraryAlbums=[],activeAlbumId=null,albumPickResolve=null,albumsLoaded=false;
  try{const stored=JSON.parse(sessionStorage.getItem("fibo-library-state-v1")||"{}");if(["all","favorites","albums","saved","upload","output","recent"].includes(stored.collection))assetCollection=stored.collection;$("asset-search").value=typeof stored.search==="string"?stored.search:"";pendingViewer=typeof stored.viewer==="string"?stored.viewer:null;activeAlbumId=typeof stored.album==="string"?stored.album:null;}catch{}
  function persistLibrary(viewer){try{sessionStorage.setItem("fibo-library-state-v1",JSON.stringify({collection:assetCollection,album:activeAlbumId,search:$("asset-search").value,viewer:viewer??(liv.open?livCurrent()?.id:null)}));}catch{}}

  const assetApi="/local/assets";
  function setAssetStatus(text){$("asset-status").textContent=text;}
  async function assetRequest(path,options={}){
    const response=await fetch(assetApi+path,options);
    const body=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(body.error||"Asset request failed ("+response.status+").");
    if(options.method&&!["GET","HEAD"].includes(options.method)&&!/(?:\/source|\/batch-download)$/.test(path))invalidateStudioCatalog();
    return body;
  }
  let studioCatalog=null,studioCatalogUntil=0,studioCatalogPending=null,studioCatalogVersion=0;
  function invalidateStudioCatalog(){studioCatalogVersion++;studioCatalog=null;studioCatalogUntil=0;studioCatalogPending=null;}
  function readStudioCatalog(force=false){
    if(force)invalidateStudioCatalog();
    if(studioCatalog&&Date.now()<studioCatalogUntil)return Promise.resolve(studioCatalog);
    if(studioCatalogPending)return studioCatalogPending;
    const version=studioCatalogVersion;
    const options={cache:"no-store",signal:AbortSignal.timeout(15000)};
    studioCatalogPending=Promise.all(["","/inventory","/favorites","/albums"].map(path=>assetRequest(path,options))).then(([assets,inventory,favorites,albums])=>{
      const data={assets,inventory,favorites,albums};
      if(!["assets","inventory","favorites","albums"].every(k=>Array.isArray(data[k])))throw Error("Invalid Library data.");
      if(version!==studioCatalogVersion)return readStudioCatalog();
      studioCatalog=data;studioCatalogUntil=Date.now()+25000;return data;
    }).finally(()=>{if(version===studioCatalogVersion)studioCatalogPending=null;});
    return studioCatalogPending;
  }
  function assetJson(method,data){return {method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)};}
  let confirmRequest=0;
  function assetDialog(title,message,name,action,secondary){
    if(assetDialogResolve)return Promise.resolve(null);
    const dialog=$("asset-dialog");
    dialog.toggleAttribute("data-destructive",["Delete","Discard","Revert","Reset"].includes(action));
    StudioReact.confirm(dialog,{title,message,initial:name,action,secondary,requestKey:++confirmRequest,onConfirm:finishAssetDialog,onCancel:()=>finishAssetDialog(null)});
    return new Promise(resolve=>{
      assetDialogResolve=resolve;
      try{dialog.showModal();}
      catch(_error){assetDialogResolve=null;resolve(null);return;}
      const field=$("asset-dialog-name");
      if(field){field.focus();field.select();}else $("asset-dialog-cancel").focus();
    });
  }
  function finishAssetDialog(value){
    const resolve=assetDialogResolve;assetDialogResolve=null;
    if($("asset-dialog").open)$("asset-dialog").close();
    resolve?.(value);
  }
  // Explicit pressed state for touch and pen, independent of browser :active behavior.
  let assetPressed=null;
  function releaseAssetPress(){if(assetPressed){assetPressed.removeAttribute("data-pressed");assetPressed=null;}}
  document.addEventListener("pointerdown",event=>{
    releaseAssetPress();
    const button=event.target.closest("#asset-batch-toolbar button,#asset-dialog .asset-dialog-actions button,#asset-grid .asset-select-check,#library-tabs button,.asset-switch button,#asset-select-all,#asset-upload,#library-image-viewer .liv-button,#asset-grid .library-asset-actions .asset-icon-button,#asset-more-menu .asset-menu-item,#album-controls button,#album-list button,#album-picker button,#album-image-picker button,#project-workspace-bar button,#project-identity button,#library-project-actions button,#project-new,#project-gallery-tools button,#project-preview button,#project-menu button,.project-open,.project-card-more,.project-create-card");
    if(button&&!button.disabled){assetPressed=button;button.setAttribute("data-pressed","");}
  },true);
  for(const type of ["pointerup","pointercancel","dragstart"])document.addEventListener(type,releaseAssetPress,true);
  window.addEventListener("blur",releaseAssetPress);

  $("asset-dialog").addEventListener("cancel",e=>{e.preventDefault();finishAssetDialog(null);});
  $("asset-dialog").addEventListener("close",()=>{if(!$("asset-dialog").open&&assetDialogResolve)finishAssetDialog(null);});
  function selectAssetCollection(name){
    closeAssetMenu();exitAssetSelection();if(name==="albums")activeAlbumId=null;assetCollection=name;persistLibrary(null);
    for(const key of ["all","favorites","albums","saved","upload","output","recent"])$("asset-show-"+key).setAttribute("aria-pressed",String(key===name));
    $("saved-assets-pane").hidden=name==="recent";$("recent-assets-pane").hidden=name!=="recent";
    $("asset-search").disabled=name==="recent";$("asset-collection-meta").hidden=name==="recent";
    if(name!=="recent"){
      renderLibraryAssets();
      if(!albumsLoaded&&!libraryRefreshFailed&&$("asset-grid").getAttribute("aria-busy")!=="true")void loadLibraryAssets();
    }else requestAnimationFrame(updateHistoryOverflow);
  }
  const assetIcons={
    back:'<path d="m12 5-7 7 7 7M5 12h14"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    up:'<path d="m6 14 6-6 6 6"/>',
    down:'<path d="m6 10 6 6 6-6"/>',
    album:'<path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
    add:'<path d="M12 5v14M5 12h14"/>',
    layers:'<path d="m12 3 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    preview:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    more:'<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    favorite:'<path d="M20.8 8.5c0-2.6-2-4.4-4.5-4.4-1.8 0-3.3 1-4.3 2.5-1-1.5-2.5-2.5-4.3-2.5-2.5 0-4.5 1.8-4.5 4.4 0 4.3 5.2 7.8 8.8 11.2 3.6-3.4 8.8-6.9 8.8-11.2Z"/>',
    rename:'<path d="m15 5 4 4M4 20l4-1L20 7l-4-4L4 15z"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    delete:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5"/>'
  };
  function assetIcon(name){return StudioReact.glyphMarkup(({album:"folder",add:"plus",preview:"eye",delete:"trash",up:"arrow"})[name]||name,18)||'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+assetIcons[name]+'</svg>';}
  function assetIconButton(icon,label,handler){const b=document.createElement("button");b.type="button";b.className="asset-icon-button";b.title=label;b.setAttribute("aria-label",label);b.innerHTML=assetIcon(icon);b.onclick=handler;return b;}
  function assetFileExt(asset){
    const name=String(asset.filename||asset.source||"");
    const ext=/\.(png|jpe?g|webp|gif|avif|tiff?|bmp|svg|heic|heif)$/i.exec(name)?.[1].toLowerCase();
    return ext||"";
  }
  function assetDownloadName(asset){
    const ext=assetFileExt(asset),base=asset.name||"Image";
    return ext&&!base.toLowerCase().endsWith("."+ext)?base+"."+ext:base;
  }
  function mediaPath(asset){return asset.kind&&asset.kind!=="saved"?"/existing/"+asset.kind+"/"+encodeURIComponent(asset.filename):"/"+asset.id;}
  let assetMenuAnchor=null,assetMasonryFrame=0;
  const assetMenu=$("asset-more-menu");
  function closeAssetMenu(restore=false){
    if(assetMenu.matches(":popover-open"))assetMenu.hidePopover();
    if(assetMenuAnchor){assetMenuAnchor.setAttribute("aria-expanded","false");assetMenuAnchor.closest(".library-asset-card,.album-board")?.removeAttribute("data-menu-open");if(restore&&assetMenuAnchor.isConnected)assetMenuAnchor.focus({preventScroll:true});}
    assetMenuAnchor=null;
  }
  function menuItem(icon,label,action,danger=false){return {icon,label,action,danger};}
  async function renameLibraryAsset(asset){
    if(assetBusy)return;const value=await assetDialog("Rename asset","This changes the library name only.",asset.name,"Rename");if(value===null)return;
    await assetMutation(()=>assetRequest("/"+asset.id,assetJson("PATCH",{name:value})),"Asset renamed.");
  }
  function workspaceUsesAsset(id){
    if(!id.startsWith("upload:"))return false;
    const filename=id.slice(7);
    const draft={layers:workspaceLayers,source:state.sourcePath,refs:state.refPaths,working:workingCanvas,edit:readSession("fibo-studio-draft-edit"),generate:readSession("fibo-studio-draft-generate")};
    return JSON.stringify(draft).includes(filename);
  }
  function removeDeletedLibraryResults(ids){
    const names=new Set(ids.filter(id=>id.startsWith("output:")).map(id=>id.slice(7)));
    if(!names.size)return;
    const history=[];
    for(const cover of docState.history){
      const remaining=(cover.batch||[cover]).filter(r=>!names.has(r.filename));
      for(const r of remaining)r.batch=remaining.length>1?remaining:null;
      if(remaining.length)history.push(remaining[0]);
    }
    docState.history.splice(0,docState.history.length,...history);
    if(pendingStageSelection?.result&&names.has(pendingStageSelection.result.filename))pendingStageSelection=null;
    if(docState.result&&names.has(docState.result.filename))showResultImage(null);
    else updatePreview();
    renderHistory();void loadSavedHistory();
  }
  async function deleteLibraryAsset(asset){
    if(assetBusy)return;
    if(workspaceUsesAsset(asset.id)){queueNotice("This image is in your current workspace. Remove the layer or reference first.");return;}
    const confirmed=await assetDialog("Delete asset","Permanently delete “"+asset.name+"” from disk and remove its library and History entry? Independent copies are unaffected.",null,"Delete");
    if(!confirmed)return;
    await assetMutation(async()=>{await assetRequest(mediaPath(asset),{method:"DELETE"});removeDeletedLibraryResults([asset.id]);},"Image removed from Library. Project references are preserved.");
  }
  async function toggleLibraryFavorite(asset){
    if(assetBusy)return;
    const enabled=!assetFavorites.has(asset.id);
    await assetMutation(()=>assetRequest("/favorites",assetJson("PUT",{id:asset.id,favorite:enabled})),enabled?"Added to Favorites.":"Removed from Favorites.");
  }
  function openAssetMenu(asset,anchor){
    if(assetMenuAnchor===anchor){closeAssetMenu(true);return;}
    closeAssetMenu();assetMenuAnchor=anchor;
    anchor.setAttribute("aria-expanded","true");anchor.closest(".library-asset-card").setAttribute("data-menu-open","");
    const favorite=assetFavorites.has(asset.id),favoriteAction=menuItem("favorite",favorite?"Remove from favorites":"Add to favorites",()=>toggleLibraryFavorite(asset));
    favoriteAction.selected=favorite;
    const items=[menuItem("preview","Open image",()=>openLibraryViewer(asset)),menuItem("layers","Add to project assets",()=>importLibraryAsset(asset)),menuItem("layers","Add as canvas layer",()=>importLibraryAsset(asset,true)),menuItem("download","Download",()=>{
      const link=document.createElement("a");link.href=assetApi+mediaPath(asset)+"/download";link.download=assetDownloadName(asset);document.body.append(link);link.click();link.remove();
    }),favoriteAction];
    items.push(menuItem("album","Add to album",()=>chooseAlbum([asset.id])));
    if(assetCollection==="albums"&&currentAlbum()){
      const a=currentAlbum(),i=a.ids.indexOf(asset.id);
      items.push(menuItem("preview",a.cover===asset.id?"Reset album cover":"Set as album cover",()=>albumPatch(a.id,{cover:a.cover===asset.id?null:asset.id},"Album cover updated.")));
      if(i>0)items.push(menuItem("up","Move earlier",()=>albumPatch(a.id,{move:asset.id,direction:"earlier"},"Image reordered.")));
      if(i<a.ids.length-1)items.push(menuItem("down","Move later",()=>albumPatch(a.id,{move:asset.id,direction:"later"},"Image reordered.")));
      items.push(menuItem("album","Remove from album",()=>removeFromAlbum([asset.id])));
    }
    if(asset.kind==="saved")items.push(menuItem("rename","Rename",()=>renameLibraryAsset(asset)));
    const remove=menuItem("delete","Delete",()=>deleteLibraryAsset(asset),true);remove.separated=true;items.push(remove);
    StudioReact.menu(assetMenu,{items,variant:"asset",onClose:()=>closeAssetMenu(true)});
    assetMenu.style.left="0px";assetMenu.style.top="0px";assetMenu.showPopover();
    followAssetMenu(anchor);
    assetMenu.firstElementChild?.focus({preventScroll:true});
  }
  document.addEventListener("pointerdown",event=>{if(assetMenuAnchor&&!assetMenu.contains(event.target)&&!assetMenuAnchor.contains(event.target))closeAssetMenu();},true);
  assetMenu.addEventListener("keydown",event=>{
    const items=[...assetMenu.querySelectorAll("[role=menuitem]")],i=items.indexOf(document.activeElement);
    if(event.key==="Escape"){event.preventDefault();closeAssetMenu(true);}
    else if(["ArrowDown","ArrowUp","Home","End"].includes(event.key)){event.preventDefault();items[event.key==="Home"?0:event.key==="End"?items.length-1:(i+(event.key==="ArrowDown"?1:-1)+items.length)%items.length]?.focus();}
    else if(event.key==="Tab")closeAssetMenu();
  });
  function followAssetMenu(anchor){
    const rect=anchor.getBoundingClientRect(),w=assetMenu.offsetWidth,h=assetMenu.offsetHeight;
    assetMenu.style.left=Math.max(8,Math.min(innerWidth-w-8,rect.right-w))+"px";
    assetMenu.style.top=Math.max(8,Math.min(innerHeight-h-8,rect.bottom+6+h>innerHeight?rect.top-h-6:rect.bottom+6))+"px";
  }
  $("asset-grid").addEventListener("scroll",event=>{
    const anchor=assetMenuAnchor;if(!anchor||!assetMenu.matches(":popover-open"))return;
    const bounds=event.currentTarget.getBoundingClientRect(),r=anchor.getBoundingClientRect();
    if(!anchor.isConnected||r.bottom<=bounds.top||r.top>=bounds.bottom)closeAssetMenu();
    else followAssetMenu(anchor);
  },{passive:true});
  let assetMenuViewport=[innerWidth,innerHeight];
  window.addEventListener("resize",()=>{
    const changed=assetMenuViewport[0]!==innerWidth||assetMenuViewport[1]!==innerHeight;
    assetMenuViewport=[innerWidth,innerHeight];
    if(changed)closeAssetMenu();
    else if(assetMenuAnchor?.isConnected&&assetMenu.matches(":popover-open"))followAssetMenu(assetMenuAnchor);
    scheduleAssetMasonry();
  });
  function layoutAssetMasonry(){
    const grid=$("asset-grid");if(!grid.clientWidth)return;
    const style=getComputedStyle(grid),cols=style.gridTemplateColumns.trim().split(/\s+/).map(parseFloat).filter(Number.isFinite),width=cols[0];
    if(!width)return;
    const row=parseFloat(style.gridAutoRows)||4,gap=parseFloat(style.getPropertyValue("--asset-gap"))||12;
    for(const card of grid.querySelectorAll(".library-asset-card")){
      const ratio=Number(card.dataset.aspect)||1,span=Math.max(1,Math.ceil((width/ratio+gap)/row));
      card.style.gridRowEnd="span "+span;
      card.toggleAttribute("data-compact",width<145||width/ratio<155);
      card.toggleAttribute("data-tiny",width/ratio<90);
    }
  }
  function scheduleAssetMasonry(){
    if(assetMasonryFrame)return;
    assetMasonryFrame=requestAnimationFrame(()=>{assetMasonryFrame=0;layoutAssetMasonry();});
  }
  new ResizeObserver(scheduleAssetMasonry).observe($("asset-grid"));
  let assetSelecting=false,assetSelected=new Set(),visibleAssetIds=[];
  function syncAssetSelection(){
    const count=assetSelected.size;
    assetSelecting=count>0;
    $("asset-select-all").hidden=!assetSelecting;
    $("asset-select-all").disabled=assetBusy||!count;
    $("asset-select-all").textContent=visibleAssetIds.length&&visibleAssetIds.every(id=>assetSelected.has(id))?"Deselect all":"Select all";
    $("asset-grid").toggleAttribute("data-selecting",assetSelecting);
    $("asset-batch-toolbar").hidden=!assetSelecting||!count;
    $("asset-selection-count").textContent=count+" selected";
    $("asset-batch-download").disabled=assetBusy||!count;
    $("asset-batch-delete").disabled=assetBusy||!count;
    $("asset-batch-album").disabled=assetBusy||!count;
    $("asset-batch-unalbum").disabled=assetBusy||!count;
    $("asset-batch-unalbum").hidden=assetCollection!=="albums"||!currentAlbum();
    if(reactLibraryView)syncReactLibrary();
  }
  function exitAssetSelection(){assetSelecting=false;assetSelected.clear();syncAssetSelection();}
  function toggleAssetSelection(id){
    if(assetBusy)return;closeAssetMenu();assetSelecting=true;
    if(assetSelected.has(id))assetSelected.delete(id);else assetSelected.add(id);
    syncAssetSelection();
  }
  $("asset-selection-close").onclick=()=>{if(!assetBusy)exitAssetSelection();};
  $("asset-select-all").onclick=()=>{
    if(assetBusy)return;
    if(visibleAssetIds.every(id=>assetSelected.has(id)))assetSelected.clear();else assetSelected=new Set(visibleAssetIds);
    syncAssetSelection();
  };
  $("asset-batch-album").innerHTML=assetIcon("album")+"<span>Add to album</span>";
  $("asset-batch-album").onclick=()=>void chooseAlbum([...assetSelected]);
  $("asset-batch-unalbum").onclick=()=>void removeFromAlbum([...assetSelected]);
  $("asset-batch-download").innerHTML=assetIcon("download")+"<span>Download</span>";
  $("asset-batch-delete").innerHTML=assetIcon("delete")+"<span>Delete</span>";
  $("asset-batch-download").onclick=async()=>{
    if(assetBusy||!assetSelected.size)return;
    assetBusy=true;syncAssetSelection();setAssetStatus("Preparing download…");
    try{
      const response=await fetch(assetApi+"/batch-download",assetJson("POST",{ids:[...assetSelected]}));
      if(!response.ok){const data=await response.json();throw Error(data.error||"Download failed.");}
      const url=URL.createObjectURL(await response.blob()),link=document.createElement("a");link.href=url;link.download="fibo-assets.zip";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
      setAssetStatus("Download ready.");
    }catch(error){setAssetStatus(error.message);queueNotice(error.message);}
    finally{assetBusy=false;syncAssetSelection();}
  };
  $("asset-batch-delete").onclick=async()=>{
    if(assetBusy||!assetSelected.size)return;
    const selected=[...assetSelected],ids=selected.filter(id=>!workspaceUsesAsset(id)),protectedCount=selected.length-ids.length;
    if(!ids.length){queueNotice("Selected images are used by the current workspace. Remove those layers or references first.");return;}
    const confirmed=await assetDialog("Delete "+ids.length+" images?","Permanently delete these files from disk and remove their Library and History entries."+ (protectedCount?" "+protectedCount+" images used by the current workspace will be skipped.":""),null,"Delete");
    if(!confirmed)return;
    assetBusy=true;syncAssetSelection();setAssetStatus("Deleting selected images…");
    try{
      const result=await assetRequest("/batch-delete",assetJson("POST",{ids}));
      for(const id of result.removed)assetSelected.delete(id);
      removeDeletedLibraryResults(result.removed);
      await loadLibraryAssets();
      setAssetStatus(result.removed.length+" deleted from disk"+(protectedCount?" · "+protectedCount+" in use":"")+(result.errors.length?" · "+result.errors.length+" failed: "+result.errors[0].error:"."));
      if(!assetSelected.size)exitAssetSelection();
    }catch(error){setAssetStatus(error.message);queueNotice(error.message);}
    finally{assetBusy=false;syncAssetSelection();}
  };
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&assetSelecting&&!$("asset-dialog").open&&!$("album-picker").open&&!$("album-image-picker").open&&!assetMenu.matches(":popover-open")&&!assetBusy){e.preventDefault();exitAssetSelection();}
  });
  let livItems=[],livIndex=0,livZoom=1,livToken=0,livReturnId=null,livTimer=null;
  const liv=$("library-image-viewer");
  for(const [id,icon] of Object.entries({close:"close",prev:"chevronLeft",next:"chevronRight",minus:"minus",plus:"plus",favorite:"favorite",download:"download",add:"layers",info:"info",fit:"fit","details-close":"close"})){
    $("liv-"+id).innerHTML=StudioReact.glyphMarkup(icon,18);
  }
  $("liv-add").insertAdjacentHTML("beforeend","<span>Add to project</span>");
  function livCurrent(){return livItems[livIndex];}
  function livFitFactor(){
    const sc=$("liv-scroll"),asset=livCurrent();if(!asset)return 1;
    return Math.min(Math.max(1,sc.clientWidth-32)/asset.width,Math.max(1,sc.clientHeight-32)/asset.height,1);
  }
  function livDetails(open){
    $("liv-details").hidden=!open;liv.toggleAttribute("data-details-open",open);
    $("liv-info").setAttribute("aria-expanded",String(open));requestAnimationFrame(()=>layoutLibraryViewer());
  }
  $("liv-info").onclick=()=>livDetails($("liv-details").hidden);
  $("liv-details-close").onclick=()=>{livDetails(false);$("liv-info").focus();};
  $("liv-actual").onclick=()=>livSetZoom(1/livFitFactor());
  function livFavoriteState(){
    const asset=livCurrent(),on=!!asset&&assetFavorites.has(asset.id),b=$("liv-favorite");
    b.setAttribute("aria-pressed",String(on));b.setAttribute("aria-label",on?"Remove from favorites":"Add to favorites");b.title=b.getAttribute("aria-label");
  }
  let livFrame=0,livGeometry=null,livOffsetX=0,livOffsetY=0,livViewport=null;
  function livPaint(){
    livFrame=0;if(!liv.open||!livCurrent()||!livGeometry)return;
    const sc=$("liv-scroll"),wrap=$("liv-image-wrap"),g=livGeometry,w=g.width*livZoom,h=g.height*livZoom;
    const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
    livOffsetX=clamp(livOffsetX,Math.max(0,(w-g.vw)/2));livOffsetY=clamp(livOffsetY,Math.max(0,(h-g.vh)/2));
    wrap.style.transform="translate3d("+(g.vw/2-w/2+livOffsetX)+"px,"+(g.vh/2-h/2+livOffsetY)+"px,0) scale("+livZoom+")";
    const factor=g.fit*livZoom;
    $("liv-zoom-value").textContent=Math.round(factor*100)+"%";
    $("liv-minus").disabled=livZoom<=1;$("liv-plus").disabled=livZoom>=Math.max(8,1/g.fit);
    $("liv-fit").setAttribute("aria-pressed",String(livZoom===1));$("liv-actual").setAttribute("aria-pressed",String(Math.abs(factor-1)<.005));
    sc.toggleAttribute("data-pannable",w>g.vw+1||h>g.vh+1);
  }
  function livSchedule(){if(!livFrame)livFrame=requestAnimationFrame(livPaint);}
  function layoutLibraryViewer(reset=false){
    if(!liv.open||!livCurrent())return;
    const sc=$("liv-scroll"),wrap=$("liv-image-wrap"),asset=livCurrent(),fit=livFitFactor();
    livViewport=sc.getBoundingClientRect();livGeometry={fit,width:asset.width*fit,height:asset.height*fit,vw:sc.clientWidth,vh:sc.clientHeight};
    wrap.style.width=livGeometry.width+"px";wrap.style.height=livGeometry.height+"px";
    if(reset){livOffsetX=livOffsetY=0;}
    if(livFrame)cancelAnimationFrame(livFrame);livPaint();
  }
  function livSetZoom(n,clientX,clientY){
    if(!liv.open||!livCurrent()||!livGeometry)return;
    const g=livGeometry,rect=livViewport,px=clientX==null?0:clientX-rect.left-g.vw/2,py=clientY==null?0:clientY-rect.top-g.vh/2;
    const target=Math.max(1,Math.min(Math.max(8,1/g.fit),n));
    if(Math.abs(target-livZoom)<.00001)return;
    const ratio=target/livZoom;livOffsetX=px-(px-livOffsetX)*ratio;livOffsetY=py-(py-livOffsetY)*ratio;livZoom=target;
    if(target===1)livOffsetX=livOffsetY=0;
    else {livOffsetX=Math.max(-Math.max(0,(g.width*target-g.vw)/2),Math.min(Math.max(0,(g.width*target-g.vw)/2),livOffsetX));livOffsetY=Math.max(-Math.max(0,(g.height*target-g.vh)/2),Math.min(Math.max(0,(g.height*target-g.vh)/2),livOffsetY));}
    livSchedule();
  }
  function livMessage(message,retry=false){
    $("liv-status-text").textContent=message;$("liv-status").hidden=!message;$("liv-retry").hidden=!retry;
  }
  $("liv-retry").onclick=()=>{if(!liv.open)return;$("liv-scroll").focus({preventScroll:true});renderLibraryViewer();};
  const livCache=new Map();let livPrefetchTimer=0;
  function livCacheKey(asset){return asset.id+":"+asset.updated+":"+asset.bytes;}
  function livGetImage(asset){
    const key=livCacheKey(asset);let entry=livCache.get(key);
    if(entry){livCache.delete(key);livCache.set(key,entry);return entry;}
    const image=new Image();image.decoding="async";
    entry={image,pixels:asset.width*asset.height,ready:false,promise:null};
    livCache.set(key,entry);image.src=assetApi+mediaPath(asset)+"/image";
    entry.promise=image.decode().then(()=>{entry.ready=true;return image;}).catch(error=>{if(livCache.get(key)===entry)livCache.delete(key);throw error;});
    entry.promise.catch(()=>{});
    return entry;
  }
  function livTrimCache(){
    let total=[...livCache.values()].reduce((n,e)=>n+e.pixels,0);
    for(const [key,e] of livCache){if(total<=24000000&&livCache.size<=4)break;if(key===livCacheKey(livCurrent()))continue;livCache.delete(key);total-=e.pixels;if(!e.ready)e.image.removeAttribute("src");}
  }
  function livPrefetch(token){
    clearTimeout(livPrefetchTimer);
    livPrefetchTimer=setTimeout(()=>{
      if(!liv.open||token!==livToken)return;
      const neighbors=[livItems[livIndex+1],livItems[livIndex-1]].filter(Boolean);
      for(const asset of neighbors){if(livCache.has(livCacheKey(asset)))continue;const total=[...livCache.values()].reduce((n,e)=>n+e.pixels,0);if(total+asset.width*asset.height>24000000||livCache.size>=4)break;livGetImage(asset);}
    },120);
  }
  function livDetachFull(){const old=$("liv-full"),blank=new Image();blank.id="liv-full";blank.alt="";old.replaceWith(blank);return blank;}
  function renderLibraryViewer(){
    const asset=livCurrent();if(!asset)return;
    const token=++livToken,thumb=$("liv-thumb"),wrap=$("liv-image-wrap");
    livEndPan();clearTimeout(livTimer);clearTimeout(livPrefetchTimer);livZoom=1;wrap.removeAttribute("data-ready");livDetachFull();persistLibrary(asset.id);
    const kind=asset.kind==="saved"?"Saved asset":asset.kind==="upload"?"Upload":"Output",size=asset.width+" × "+asset.height,bytes=StudioReact.formatBytes(asset.bytes);
    $("liv-name").textContent=asset.name;$("liv-kind").textContent=kind;$("liv-meta").textContent=size+" px · "+bytes;
    const extension=assetFileExt(asset);
    $("liv-detail-format").textContent=extension?extension.replace(/^jpg$/,"jpeg").toUpperCase():"Unknown";
    $("liv-detail-name").textContent=asset.name;$("liv-detail-kind").textContent=kind;$("liv-detail-size").textContent=size+" px";$("liv-detail-bytes").textContent=bytes;
    const updated=new Date(asset.updated);$("liv-detail-date").textContent=Number.isNaN(updated.valueOf())?"Unavailable":new Intl.DateTimeFormat(undefined,{dateStyle:"medium",timeStyle:"short"}).format(updated);
    $("liv-counter").textContent=(livIndex+1)+" / "+livItems.length;
    $("liv-prev").disabled=livIndex===0;$("liv-next").disabled=livIndex===livItems.length-1;
    $("liv-download").href=assetApi+mediaPath(asset)+"/download";$("liv-download").download=assetDownloadName(asset);
    const exists=!!projectAssetByLibraryId(asset),add=$("liv-add");
    add.disabled=exists;add.title=exists?"Already added to project":"Add to project assets";
    add.setAttribute("aria-label",add.title);add.querySelector("span").textContent=exists?"In project":"Add as reference";
    livFavoriteState();layoutLibraryViewer(true);
    const entry=livGetImage(asset);livTrimCache();
    function display(image){
      if(token!==livToken||!liv.open)return;
      image.id="liv-full";image.alt=asset.name;image.setAttribute("data-ready","");$("liv-full").replaceWith(image);
      wrap.setAttribute("data-ready","");clearTimeout(livTimer);livMessage("");livPrefetch(token);
    }
    if(entry.ready){display(entry.image);return;}
    thumb.removeAttribute("src");thumb.src=assetApi+mediaPath(asset)+"/thumb";
    livMessage("Loading full image…");livTimer=setTimeout(()=>{if(token===livToken&&liv.open)livMessage("Still loading full image…");},10000);
    entry.promise.then(display).catch(()=>{if(token===livToken&&liv.open){clearTimeout(livTimer);livMessage("Could not load the full image.",true);}});
  }

  function openLibraryViewer(asset){
    if(liv.open||assetSelecting)return;closeAssetMenu();
    const all=[...libraryAssets.map(a=>({...a,kind:"saved"})),...assetInventory],byId=new Map(all.map(a=>[a.id,a]));
    livItems=visibleAssetIds.map(id=>byId.get(id)).filter(Boolean);livIndex=livItems.findIndex(a=>a.id===asset.id);
    if(livIndex<0){livItems=[asset];livIndex=0;}
    livReturnId=asset.id;livDetails(false);liv.showModal();renderLibraryViewer();
  }
  function livStep(delta){
    const next=livIndex+delta;if(next<0||next>=livItems.length)return;
    const focused=document.activeElement;livIndex=next;renderLibraryViewer();
    if((focused===$("liv-next")||focused===$("liv-prev"))&&focused.disabled)$("liv-scroll").focus({preventScroll:true});
  }
  $("liv-close").onclick=()=>liv.close();$("liv-prev").onclick=()=>livStep(-1);$("liv-next").onclick=()=>livStep(1);
  $("liv-minus").onclick=()=>livSetZoom(livZoom/1.5);$("liv-plus").onclick=()=>livSetZoom(livZoom*1.5);$("liv-fit").onclick=()=>livSetZoom(1);
  $("liv-favorite").onclick=async()=>{const asset=livCurrent();if(!asset||assetBusy)return;const b=$("liv-favorite");b.disabled=true;try{await toggleLibraryFavorite(asset);livFavoriteState();}finally{b.disabled=false;}};
  $("liv-add").onclick=()=>{const asset=livCurrent();if(asset){liv.close();void importLibraryAsset(asset);}};
  liv.addEventListener("close",()=>{if(liv.open)return;++livToken;clearTimeout(livTimer);clearTimeout(livPrefetchTimer);if(livFrame)cancelAnimationFrame(livFrame);livFrame=0;livDetachFull();$("liv-thumb").removeAttribute("src");persistLibrary("");const card=[...$("asset-grid").querySelectorAll(".library-asset-card")].find(c=>c.dataset.assetId===livReturnId);const returnTo=card?.querySelector("img")||$("asset-search");returnTo.focus({preventScroll:true});livItems=[];});
  liv.addEventListener("keydown",e=>{
    e.stopPropagation();
    if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();livStep(e.key==="ArrowLeft"?-1:1);}
    else if(e.key==="+"||e.key==="="){e.preventDefault();livSetZoom(livZoom*1.5);}
    else if(e.key==="-"){e.preventDefault();livSetZoom(livZoom/1.5);}
    else if(e.key==="0"){e.preventDefault();livSetZoom(1);}
  });
  liv.addEventListener("click",e=>{if(e.target===liv){const r=liv.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)liv.close();}});
  const livSurface=$("liv-scroll");let livDrag=null;
  function livEndPan(){
    if(!livDrag)return;const id=livDrag.id;livDrag=null;livSurface.removeAttribute("data-panning");
    if(livSurface.hasPointerCapture(id))livSurface.releasePointerCapture(id);
  }
  livSurface.addEventListener("wheel",e=>{
    if(!liv.open||!livCurrent()||!e.deltaY)return;
    e.preventDefault();const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?livSurface.clientHeight:1);
    livSetZoom(livZoom*Math.exp(-Math.max(-300,Math.min(300,pixels))*.0025),e.clientX,e.clientY);
  },{passive:false});
  livSurface.addEventListener("pointerdown",e=>{
    if(e.button!==0||!livSurface.hasAttribute("data-pannable"))return;
    e.preventDefault();livEndPan();livDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:livOffsetX,top:livOffsetY};
    livSurface.setPointerCapture(e.pointerId);livSurface.setAttribute("data-panning","");
  });
  livSurface.addEventListener("pointermove",e=>{
    if(!livDrag||livDrag.id!==e.pointerId)return;
    if(e.pointerType==="mouse"&&!(e.buttons&1)){livEndPan();return;}
    livOffsetX=livDrag.left+e.clientX-livDrag.x;livOffsetY=livDrag.top+e.clientY-livDrag.y;livSchedule();
  });
  for(const type of ["pointerup","pointercancel","lostpointercapture"])livSurface.addEventListener(type,livEndPan);
  window.addEventListener("blur",livEndPan);liv.addEventListener("close",livEndPan);
  livSurface.addEventListener("dblclick",e=>livSetZoom(livZoom===1?2:1,e.clientX,e.clientY));
  new ResizeObserver(()=>layoutLibraryViewer()).observe($("liv-scroll"));
  function currentAlbum(){return libraryAlbums.find(a=>a.id===activeAlbumId);}
  function allAlbumAssets(){return [...libraryAssets.map(a=>({...a,kind:"saved"})),...assetInventory];}
  function albumArt(album,small=false){
    const art=document.createElement("div");art.className="album-art";const map=new Map(allAlbumAssets().map(a=>[a.id,a]));
    const ids=[...new Set([album.cover,...album.ids].filter(Boolean))].filter(id=>map.has(id)).slice(0,3);
    art.dataset.covers=String(ids.length);if(small)art.classList.add("album-art-small");
    for(const id of ids){const img=document.createElement("img");img.alt="";img.loading="lazy";img.decoding="async";img.src=assetApi+mediaPath(map.get(id))+"/thumb";art.append(img);}
    if(!ids.length){art.innerHTML=assetIcon("album");}
    else if(!small){for(let i=ids.length;i<3;i++){const blank=document.createElement("span");blank.className="album-art-placeholder";blank.setAttribute("aria-hidden","true");art.append(blank);}}
    return art;
  }
  function albumPatch(id,data,message){return assetMutation(()=>assetRequest("/albums/"+id,assetJson("PATCH",data)),message);}
  function openAlbum(id){
    if(assetBusy)return;closeAssetMenu();exitAssetSelection();activeAlbumId=id;$("asset-search").value="";persistLibrary(null);renderLibraryAssets();setAssetStatus(id?(currentAlbum()?.ids.length||0)+" images":libraryAlbums.length+" albums");
  }
  function renderAlbums(){
    $("asset-count-albums").textContent=albumsLoaded?libraryAlbums.length:"";$("album-overview-count").textContent=albumsLoaded?libraryAlbums.length+" album"+(libraryAlbums.length===1?"":"s"):"";
    if(albumsLoaded&&activeAlbumId&&!currentAlbum())activeAlbumId=null;
    const mode=assetCollection==="albums",a=currentAlbum(),overview=mode&&!a;
    $("album-controls").hidden=!mode;$("album-list").hidden=!overview;$("asset-grid").hidden=overview;
    $("album-overview-heading").hidden=!overview;$("album-detail-heading").hidden=!mode||!a;
    $("asset-search").placeholder=overview?"Search albums":"Search images";
    $("asset-search").setAttribute("aria-label",overview?"Search albums":"Search images");
    $("asset-upload").innerHTML=assetIcon("add")+"<span>"+(mode&&a?"Upload to album":"Upload images")+"</span>";
    if(!mode)return;
    if(overview&&!albumsLoaded){libraryColdFeedback($("album-list"));return;}
    if(a){$("album-detail-name").textContent=a.name;$("album-detail-count").textContent=a.ids.length+" image"+(a.ids.length===1?"":"s");$("album-detail-cover").replaceChildren(albumArt(a,true));return;}
    const search=$("asset-search").value.trim().toLowerCase();
    const albumById=new Map(libraryAlbums.map(a=>[a.id,a]));
    closeAssetMenu();
    if(search&&![...albumById.values()].some(item=>item.name.toLowerCase().includes(search))){
      StudioReact.feedback($("album-list"),{title:"No matching albums",hint:"Try a different album name.",kind:"search",action:clearSearchAction("asset-search")});return;
    }
    StudioReact.albumBoards($("album-list"),{albums:libraryAlbums.filter(a=>!search||a.name.toLowerCase().includes(search)).map(albumCardData),ops:{
      create:createAlbum,open:openAlbum,menu:(id,el)=>openAlbumMenu(albumById.get(id),el)
    }});
  }
  function albumCardData(a){
    const map=new Map(allAlbumAssets().map(item=>[item.id,item]));
    const covers=[...new Set([a.cover,...a.ids].filter(Boolean))].filter(id=>map.has(id)).slice(0,3).map(id=>assetApi+mediaPath(map.get(id))+"/thumb");
    return {id:a.id,name:a.name,count:a.ids.length,covers};
  }
  function openAlbumMenu(album,anchor){
    if(assetMenuAnchor===anchor){closeAssetMenu(true);return;}closeAssetMenu();assetMenuAnchor=anchor;anchor.setAttribute("aria-expanded","true");anchor.closest(".album-board")?.setAttribute("data-menu-open","");
    const items=[menuItem("preview","Open album",()=>openAlbum(album.id)),menuItem("rename","Rename",()=>renameAlbum(album)),menuItem("delete","Delete album",()=>deleteAlbum(album),true)];
    StudioReact.menu(assetMenu,{items,variant:"asset",onClose:()=>closeAssetMenu(true)});assetMenu.style.left="0px";assetMenu.style.top="0px";assetMenu.showPopover();const r=anchor.getBoundingClientRect();assetMenu.style.left=Math.max(8,Math.min(innerWidth-assetMenu.offsetWidth-8,r.right-assetMenu.offsetWidth))+"px";assetMenu.style.top=Math.max(8,Math.min(innerHeight-assetMenu.offsetHeight-8,r.bottom+6))+"px";assetMenu.firstElementChild?.focus({preventScroll:true});
  }
  async function createAlbum(){if(assetBusy)return;const name=await assetDialog("New album","Give your collection a name.","","Create");if(name===null)return;await assetMutation(async()=>{const a=await assetRequest("/albums",assetJson("POST",{name}));activeAlbumId=a.id;$("asset-search").value="";persistLibrary(null);},"Album created.");}
  async function renameAlbum(a){if(!a||assetBusy)return;const name=await assetDialog("Rename album","Change the album name.",a.name,"Rename");if(name!==null)await albumPatch(a.id,{name},"Album renamed.");}
  async function deleteAlbum(a){if(!a||assetBusy)return;const ok=await assetDialog("Delete album","Delete “"+a.name+"”? Images remain in your Library and other albums.",null,"Delete");if(ok)await assetMutation(async()=>{await assetRequest("/albums/"+a.id,{method:"DELETE"});if(activeAlbumId===a.id){activeAlbumId=null;persistLibrary(null);}},"Album deleted. Images retained.");}
  $("album-new").onclick=createAlbum;$("album-back").innerHTML=assetIcon("back");$("album-back").onclick=()=>openAlbum(null);
  $("album-add-images").innerHTML=assetIcon("add")+"<span>Add images</span>";$("album-add-images").onclick=openAlbumImagePicker;
  $("album-more").innerHTML=assetIcon("more");$("album-more").onclick=()=>{const a=currentAlbum();if(a)openAlbumMenu(a,$("album-more"));};
  let albumPickerIds=[],albumTargets=new Set();
  function finishAlbumPicker(value){const resolve=albumPickResolve;albumPickResolve=null;if($("album-picker").open)$("album-picker").close();resolve?.(value);}
  function renderAlbumPicker(){
    const list=$("album-picker-list"),search=$("album-picker-search").value.trim().toLowerCase();
    StudioReact.albumChoices(list,{
      albums:libraryAlbums.filter(a=>a.name.toLowerCase().includes(search)).map(a=>({...albumCardData(a),selected:albumTargets.has(a.id),already:albumPickerIds.every(id=>a.ids.includes(id))})),
      empty:search?"No matching albums":"No albums yet. Create one below.",
      toggle:id=>{if(albumTargets.has(id))albumTargets.delete(id);else albumTargets.add(id);renderAlbumPicker();list.querySelector('[data-album-id="'+id+'"]')?.focus({preventScroll:true});}
    });
    const n=albumTargets.size+(!$("album-picker-create").hidden&&$("album-picker-name").value.trim()?1:0);$("album-picker-count").textContent=n?n+" selected":"";$("album-picker-submit").disabled=!n;
  }
  $("album-picker-search").oninput=renderAlbumPicker;$("album-picker-name").oninput=()=>{$("album-picker-submit").disabled=!albumTargets.size&&!$("album-picker-name").value.trim();$("album-picker-count").textContent=(albumTargets.size+($("album-picker-name").value.trim()?1:0))+" selected";};
  $("album-picker-new").onclick=()=>{$("album-picker-create").hidden=!$("album-picker-create").hidden;if(!$("album-picker-create").hidden)$("album-picker-name").focus();else $("album-picker-name").value="";renderAlbumPicker();};
  $("album-picker-cancel").onclick=$("album-picker-x").onclick=()=>finishAlbumPicker(null);
  $("album-picker").addEventListener("cancel",e=>{e.preventDefault();finishAlbumPicker(null);});
  $("album-picker").addEventListener("close",()=>{if(!$("album-picker").open&&albumPickResolve)finishAlbumPicker(null);});
  $("album-picker-form").onsubmit=e=>{e.preventDefault();const name=$("album-picker-create").hidden?"":$("album-picker-name").value.trim();if(!albumTargets.size&&!name)return;finishAlbumPicker({keys:[...albumTargets],name});};
  async function chooseAlbum(ids){
    if(assetBusy||!ids.length||albumPickResolve)return;closeAssetMenu();albumPickerIds=ids;albumTargets.clear();$("album-picker-search").value="";$("album-picker-name").value="";$("album-picker-create").hidden=true;
    $("album-picker-message").textContent="Choose albums for "+ids.length+" image"+(ids.length===1?"":"s")+".";renderAlbumPicker();$("album-picker").showModal();const chosen=await new Promise(resolve=>{albumPickResolve=resolve;});if(!chosen)return;
    const failures=[];let added=0;
    const ok=await assetMutation(async()=>{for(const key of chosen.keys){try{await assetRequest("/albums/"+key,assetJson("PATCH",{add:ids}));added++;}catch(e){failures.push(e.message);}}if(chosen.name){try{await assetRequest("/albums",assetJson("POST",{name:chosen.name,ids}));added++;}catch(e){failures.push(e.message);}}if(!added)throw Error(failures.join(" · "));},"Added to album"+(chosen.keys.length+(chosen.name?1:0)>1?"s.":"."));
    if(ok&&failures.length)setAssetStatus("Added to "+added+" albums · "+failures.join(" · "));
  }
  async function removeFromAlbum(ids){const a=currentAlbum();if(a&&!assetBusy&&ids.length)await albumPatch(a.id,{remove:ids},"Removed from album. Images retained.");}
  let albumImageTarget=null,albumImageSelected=new Set(),albumImageVisible=[],albumImageFilter="all";
  function renderAlbumImagePicker(){
    const a=libraryAlbums.find(a=>a.id===albumImageTarget),search=$("album-image-search").value.trim().toLowerCase(),members=new Set(a?.ids||[]);
    const items=allAlbumAssets().filter(x=>!members.has(x.id)&&(albumImageFilter==="all"||(albumImageFilter==="favorites"?assetFavorites.has(x.id):x.kind===albumImageFilter))&&(!search||(x.name+" "+(x.filename||"")).toLowerCase().includes(search))).sort((a,b)=>b.updated.localeCompare(a.updated));albumImageVisible=items.map(x=>x.id);
    $("album-image-available").textContent=items.length+" available";
    for(const b of $("album-image-filters").querySelectorAll("button"))b.setAttribute("aria-pressed",String(b.dataset.filter===albumImageFilter));
    albumImagePickerView={items,empty:search||albumImageFilter!=="all"?"No matching images. Try another filter.":"All available images are already in this album."};
    syncAlbumImagePicker();
  }
  let albumImagePickerView=null;
  function syncAlbumImagePicker(){
    const {items,empty}=albumImagePickerView;
    StudioReact.albumImageGrid($("album-image-grid"),{items:items.map(x=>({...x,url:assetApi+mediaPath(x)+"/thumb",selected:albumImageSelected.has(x.id)})),empty,
      toggle:id=>{if(albumImageSelected.has(id))albumImageSelected.delete(id);else albumImageSelected.add(id);syncAlbumImagePicker();}
    });
    $("album-image-count").textContent=albumImageSelected.size+" selected";$("album-image-submit").disabled=!albumImageSelected.size;$("album-image-submit").textContent=albumImageSelected.size?"Add "+albumImageSelected.size+" image"+(albumImageSelected.size===1?"":"s"):"Add images";
    $("album-image-all").disabled=!albumImageVisible.length;$("album-image-all").textContent=albumImageVisible.length&&albumImageVisible.every(id=>albumImageSelected.has(id))?"Deselect all":"Select all";
  }
  function openAlbumImagePicker(){const a=currentAlbum();if(!a||assetBusy)return;albumImageTarget=a.id;albumImageSelected.clear();albumImageFilter="all";$("album-image-search").value="";$("album-image-subtitle").textContent="Choose existing images for "+a.name;renderAlbumImagePicker();$("album-image-picker").showModal();}
  for(const b of $("album-image-filters").querySelectorAll("button"))b.onclick=()=>{albumImageFilter=b.dataset.filter;renderAlbumImagePicker();$("album-image-grid").scrollTop=0;};
  $("album-image-search").oninput=renderAlbumImagePicker;$("album-image-all").onclick=()=>{const all=albumImageVisible.every(id=>albumImageSelected.has(id));for(const id of albumImageVisible)if(all)albumImageSelected.delete(id);else albumImageSelected.add(id);syncAlbumImagePicker();};
  $("album-image-cancel").onclick=$("album-image-x").onclick=()=>$("album-image-picker").close();
  $("album-image-submit").onclick=async()=>{const id=albumImageTarget,ids=[...albumImageSelected];if(!id||!ids.length||assetBusy)return;$("album-image-picker").close();await albumPatch(id,{add:ids},"Added "+ids.length+" images to album.");};
  function renderLibraryAssets(){
    const grid=$("asset-grid"),search=$("asset-search").value.trim().toLowerCase();
    const saved=libraryAssets.map(a=>({...a,kind:"saved"})),all=[...saved,...assetInventory].sort((a,b)=>b.updated.localeCompare(a.updated));
    for(const key of ["all","favorites","saved","upload","output"])$("asset-count-"+key).textContent=albumsLoaded?String(key==="all"?all.length:all.filter(a=>key==="favorites"?assetFavorites.has(a.id):a.kind===key).length):"";
    renderAlbums();const members=new Set(currentAlbum()?.ids||[]);
    let visible=all.filter(a=>(assetCollection==="all"||(assetCollection==="albums"?members.has(a.id):assetCollection==="favorites"?assetFavorites.has(a.id):a.kind===assetCollection))&&(!search||(a.name+" "+(a.filename||"")).toLowerCase().includes(search)));
    if(assetCollection==="albums"&&currentAlbum()){const order=new Map(currentAlbum().ids.map((id,i)=>[id,i]));visible.sort((a,b)=>order.get(a.id)-order.get(b.id));}
    closeAssetMenu();
    visibleAssetIds=visible.map(a=>a.id);
    for(const id of [...assetSelected])if(!visibleAssetIds.includes(id))assetSelected.delete(id);
    const emptyAlbum=!search&&assetCollection==="albums"&&!!currentAlbum();
    reactLibraryView={visible,empty:{
      title:search?"No matching images":assetCollection==="favorites"?"No favorites yet":emptyAlbum?"Your album is empty":"No images here yet",
      hint:search?"Try a different search.":assetCollection==="favorites"?"Add images to favorites from their three-dot menu.":emptyAlbum?"Choose images from your Library or upload new ones.":"Upload an image or save a result to your library.",
      kind:search?"search":"empty",action:search?clearSearchAction("asset-search"):null,add:emptyAlbum
    }};
    syncAssetSelection();layoutAssetMasonry();scheduleAssetMasonry();
  }
  var reactLibraryView=null,libraryRefreshFailed=false;
  function clearStudioSearch(id){
    const field=document.getElementById(id);
    field.value="";field.dispatchEvent(new Event("input",{bubbles:true}));field.focus({preventScroll:true});
  }
  function clearSearchAction(id){return {label:"Clear search",run:()=>clearStudioSearch(id)};}
  function libraryColdFeedback(host){
    if(libraryRefreshFailed)StudioReact.feedback(host,{title:"Could not load Library",hint:"Try again to load your images and albums.",kind:"error",action:{label:"Retry",run:()=>{document.getElementById("asset-search").focus({preventScroll:true});void loadLibraryAssets();}}});
    else StudioReact.feedback(host,{kind:"loading",label:"Loading Library…"});
  }
  function syncReactLibrary(){
    if(!albumsLoaded){libraryColdFeedback($("asset-grid"));return;}
    const {visible,empty}=reactLibraryView;
    const lookup=new Map(visible.map(a=>[a.id,a]));
    StudioReact.library($("asset-grid"),{empty,busy:assetBusy,selecting:assetSelecting,
      assets:visible.map(a=>({...a,url:assetApi+mediaPath(a)+"/thumb",favorite:assetFavorites.has(a.id),selected:assetSelected.has(a.id)})),
      ops:{view:id=>openLibraryViewer(lookup.get(id)),favorite:id=>toggleLibraryFavorite(lookup.get(id)),menu:(id,el)=>openAssetMenu(lookup.get(id),el),select:toggleAssetSelection,album:id=>chooseAlbum([id]),albumPicker:openAlbumImagePicker}
    });
  }
  async function loadLibraryAssets(force=false){
    const version=++assetLoadVersion;const grid=$("asset-grid");
    libraryRefreshFailed=false;
    $("asset-refresh-retry").hidden=true;
    for(const host of [grid,$("album-list")])host.setAttribute("aria-busy","true");
    if(!albumsLoaded)renderLibraryAssets();
    try{
      const {assets,inventory,favorites,albums}=await readStudioCatalog(force);
      if(version!==assetLoadVersion)return;
      if(!Array.isArray(assets)||!Array.isArray(inventory)||!Array.isArray(favorites))throw Error("Invalid asset list.");
      libraryAssets=assets;assetInventory=inventory;assetFavorites=new Set(favorites);libraryAlbums=albums;albumsLoaded=true;renderLibraryAssets();
      if(pendingViewer){const id=pendingViewer;pendingViewer=null;const asset=[...libraryAssets.map(a=>({...a,kind:"saved"})),...assetInventory].find(a=>a.id===id);
        if(asset&&visibleAssetIds.includes(id)&&document.body.dataset.workspaceView==="library"&&$("library-tab-assets").getAttribute("aria-selected")==="true")openLibraryViewer(asset);else persistLibrary(null);}

      if(!assetBusy)setAssetStatus((assetCollection==="albums"&&!currentAlbum()?libraryAlbums.length+" albums":visibleAssetIds.length+" image"+(visibleAssetIds.length===1?"":"s")));
    }catch(error){
      if(version!==assetLoadVersion)return;
      libraryRefreshFailed=true;
      if(!albumsLoaded){setAssetStatus("Could not load Library.");renderLibraryAssets();}
      else {setAssetStatus("Could not refresh Library. Showing the last loaded items.");$("asset-refresh-retry").hidden=false;}
    }finally{if(version===assetLoadVersion)for(const host of [grid,$("album-list")])host.setAttribute("aria-busy","false");}
  }
  $("asset-refresh-retry").onclick=()=>{$("asset-search").focus({preventScroll:true});void loadLibraryAssets(true);};
  async function assetMutation(task,success){
    if(assetBusy)return false;assetBusy=true;$("asset-upload").disabled=true;syncAssetSelection();setAssetStatus("Working…");
    try{await task();await loadLibraryAssets();setAssetStatus(success);return true;}
    catch(error){setAssetStatus(error.message);queueNotice(error.message);return false;}
    finally{assetBusy=false;$("asset-upload").disabled=false;syncAssetSelection();}
  }
  async function saveResultAsset(result,button){
    if(!result||assetBusy)return;
    const match=/^\/local\/history\/([0-9a-f]{32})\/image\/(\d+)$/.exec(new URL(result.uri,location.href).pathname);
    const payload=match?{history_id:match[1],index:Number(match[2])}:null;
    const name=await assetDialog("Save as asset","Keep an independent image in your library.",(result.filename||"Image").replace(/\.png$/i,"").slice(0,120),"Save");
    if(name===null)return;
    if(button)button.disabled=true;
    try{
      const saved=await assetMutation(async()=>{
        if(payload)await assetRequest("/save",assetJson("POST",{...payload,name}));
        else{const file=await readResultFile(result);const form=new FormData();form.append("file",file,name+".png");await assetRequest("/upload",{method:"POST",body:form});}
      },"Saved to Assets.");
      if(saved){queueNotice("Saved to Assets.");selectAssetCollection("saved");}
    }finally{if(button)button.disabled=false;}
  }
  $("save-current-asset").onclick=async()=>{
    if(hasDocumentCanvas())return void saveCompositionAsset();
    if(layerSwitchBlocked()||assetBusy)return;
    const result=docState.result;
    if(result){await saveResultAsset(result,$("save-current-asset"));return;}
    const layer=layerById(selectedLayerId),source=state.sourcePath;
    if(!source)return;
    const name=await assetDialog("Save as asset","Save a copy of the current layer.",layer?.name||"Image","Save");
    if(name===null)return;
    if(await assetMutation(()=>assetRequest("/save",assetJson("POST",{source,name})),"Saved to Assets.")){queueNotice("Saved to Assets.");selectAssetCollection("saved");}
  };
  function projectAssetByLibraryId(asset){
    return workspaceLayers.find(l=>l.referenceOnly&&l.path&&(l.libraryAssetId===asset.id||(asset.kind==="upload"&&l.path===asset.filename)));
  }
  async function matchExistingProjectAsset(asset){
    const known=projectAssetByLibraryId(asset);
    if(known)return known;
    // Old imported assets did not store their Library ID. Compare only the
    // chosen asset and plausible references, not every picture in the Library.
    const legacy=workspaceLayers.filter(l=>l.referenceOnly&&draftUploadUrl(l.path)&&!l.libraryAssetId&&
      (!asset.width||!l.width||Number(asset.width)===Number(l.width))&&
      (!asset.height||!l.height||Number(asset.height)===Number(l.height)));
    if(!legacy.length)return null;
    const read=async url=>{
      const r=await fetch(url,{signal:AbortSignal.timeout(12000)});
      if(r.status===404)return null;
      if(!r.ok)throw Error("Could not check whether the asset is already in the project.");
      if(asset.bytes&&r.headers.get("Content-Length")&&Number(r.headers.get("Content-Length"))!==Number(asset.bytes))return null;
      return new Uint8Array(await r.arrayBuffer());
    };
    const incoming=await read(assetApi+mediaPath(asset)+"/image");
    if(!incoming)return null;
    for(const l of legacy){
      const previous=await read(draftUploadUrl(l.path));
      if(previous&&previous.length===incoming.length&&previous.every((byte,i)=>byte===incoming[i])){
        l.libraryAssetId=asset.id;
        persistWorkspaceLayers();
        return l;
      }
    }
    return null;
  }

  async function importLibraryAsset(asset,toLayer=false){
    if(editorPending&&!await finishLocalEditor())return;
    if(assetBusy||layerSwitchBlocked()||hasMask||state.brushOn||readOutpaint()){queueNotice("Finish the current task before importing.");return;}
    assetBusy=true;preparingInputs.add("edit");renderStatus();setAssetStatus("Adding image to project…");
    try{
      if(!toLayer&&await matchExistingProjectAsset(asset)){setAssetStatus("Already in project.");queueNotice("Already in project.");return;}
      const result=await assetRequest(mediaPath(asset)+"/source",{method:"POST"});
      const url=draftUploadUrl(result.source);if(!url)throw Error("Invalid asset source.");
      const decoded=new Image();decoded.src=url;await decoded.decode();
      saveDraft(activeMode);

      const layer={id:newLayerId(),name:asset.name,path:result.source,width:decoded.naturalWidth,height:decoded.naturalHeight,working:null,draft:null,referenceOnly:!toLayer,...(!toLayer?{libraryAssetId:asset.id}:{})};
      if(toLayer)commitAddedCanvasImages([{...layer,transparent:imageHasAlpha(decoded)}]);
      else {documentCommands.commit("Add project asset",()=>workspaceLayers.unshift(layer));}
      persistWorkspaceLayers();syncLayerPanel();$("nav-studio").click();
      queueNotice(toLayer?"Added as canvas layer.":"Added to assets. Type @ to reference it.");setAssetStatus("Added to project.");
    }catch(error){setAssetStatus(error.message);queueNotice(error.message);}
    finally{preparingInputs.delete("edit");assetBusy=false;renderStatus();}
  }
  for(const key of ["all","favorites","albums","saved","upload","output","recent"])$("asset-show-"+key).onclick=()=>selectAssetCollection(key);
  $("asset-search").addEventListener("input",()=>{persistLibrary(null);renderLibraryAssets();if(!assetBusy&&albumsLoaded&&!libraryRefreshFailed)setAssetStatus((assetCollection==="albums"&&!currentAlbum()?libraryAlbums.length+" albums":visibleAssetIds.length+" image"+(visibleAssetIds.length===1?"":"s")));});
  $("asset-upload").setAttribute("aria-label","Upload images");
  $("asset-upload").onclick=()=>$("asset-file").click();
  $("asset-file").onchange=async e=>{
    const files=Array.from(e.target.files||[]);e.target.value="";
    if(!files.length||assetBusy)return;
    const uploadAlbum=assetCollection==="albums"?currentAlbum()?.id:null;let done=0,failed=[],uploaded=[];
    await assetMutation(async()=>{
      for(const file of files){
        setAssetStatus("Uploading "+(done+failed.length+1)+" of "+files.length+"…");
        try{const form=new FormData();form.append("file",file,file.name);const a=await assetRequest("/upload",{method:"POST",body:form});uploaded.push(a.id);done++;}
        catch(error){failed.push(file.name+": "+error.message);}
      }
      if(!done)throw Error(failed.join(" · "));
      if(uploadAlbum&&uploaded.length){try{await assetRequest("/albums/"+uploadAlbum,assetJson("PATCH",{add:uploaded}));}catch(e){failed.push("Images uploaded but not added to album: "+e.message);}}
    },"Uploaded "+files.length+" image"+(files.length===1?".":"s."));
    if(failed.length)setAssetStatus(done+" uploaded · "+failed.join(" · "));
  };
  window.addEventListener("fibo-library-view-changed",()=>{
    closeAssetMenu();exitAssetSelection();
    if(document.body.dataset.workspaceView==="library"&&assetCollection!=="recent"&&$("asset-grid").getAttribute("aria-busy")!=="true")void loadLibraryAssets();
  });
  // Initial load only after workspace boot. Keep recent results available.
  queueMicrotask(()=>{
    for(const key of ["all","favorites","albums","saved","upload","output","recent"])$("asset-show-"+key).setAttribute("aria-pressed",String(key===assetCollection));
    $("saved-assets-pane").hidden=assetCollection==="recent";$("recent-assets-pane").hidden=assetCollection!=="recent";
    $("asset-search").disabled=assetCollection==="recent";$("asset-collection-meta").hidden=assetCollection==="recent";
    if (document.body.dataset.workspaceView==="library" && assetCollection!=="recent") void loadLibraryAssets();
  });
  function makeWorkspaceRow(layer){
    const row=document.createElement("div");row.className="input-tile";row.dataset.layerId=layer.id;
    StudioReact.layer(row);
    const slot=row.querySelector(".input-slot"),name=row.querySelector(".layer-name"),img=row.querySelector("img"),upload=row.querySelector(".layer-upload-box");
    slot.onclick=async()=>{if(layer.referenceOnly){if(layer.path&&!referencedLayerIds().includes(layer.id))insertImageTag(layer.id);return;}
    if(layer.id!==selectedLayerId&&(layerMaskMode||state.brushOn||reviewingMask)&&!await leaveMaskForTool())return;
    if(selectWorkspaceLayer(layer.id)&&$("studio-history").matches(":popover-open")){
      $("studio-history").hidePopover();
      inspectorTriggers[0].focus({preventScroll:true});
    }};
    upload.onclick=()=>{if(!layer.path&&selectWorkspaceLayer(layer.id))pickFile(layer.id);};
    row.querySelector(".input-remove").onclick=()=>removeWorkspaceLayer(layer.id);
    const lock=row.querySelector(".layer-lock");
    lock.onclick=()=>{if(canChangeLayerControls())openLockOptions(layer.id,lock);};
    const eye=row.querySelector(".layer-visibility");eye.onclick=()=>{if(!canChangeLayerControls())return;documentCommands.commit("Toggle visibility",()=>{layer.visible=layer.visible===false;});persistWorkspaceLayers();syncLayerPanel();updatePreview();};
    const opacity=row.querySelector(".layer-opacity");
    const slider=opacity.querySelector("input"),value=opacity.querySelector("output");
    slider.addEventListener("input",()=>{
      if(!canChangeLayerControls()||layer.locked||!layer.path){slider.value=layerOpacity(layer);return;}
      const next=Number(slider.value);layerOpacityDrafts.set(layer,next);value.textContent=next+"%";slider.style.setProperty("--layer-opacity-fill",next+"%");
      img.style.opacity=next/100;
      if(layer.id===selectedLayerId)syncLayerPreviewOpacity();scheduleCompositionRender();
    });
    slider.addEventListener("change",()=>{
      const next=layerOpacityDrafts.get(layer);layerOpacityDrafts.delete(layer);
      if(next!==undefined&&layerById(layer.id)===layer&&!layer.locked&&documentCommands.commit("Change opacity",()=>{layer.opacity=next;}))persistWorkspaceLayers();
      syncLayerPanel();updatePreview();syncLayerRevisionButtons();
    });
    const grip=row.querySelector(".layer-drag-handle");
    grip.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();});
    row.querySelector(".layer-mask-thumbnail").onclick=()=>void startCompositionMask(layer.id);
    const actions=row.querySelector(".layer-actions");
    actions.onclick=()=>openLayerActions(layer.id,actions);
    row.addEventListener("contextmenu",e=>{if(name.hasAttribute("data-renaming"))return;e.preventDefault();openLayerActions(layer.id,actions,e);});
    row.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||e.shiftKey&&e.key==="F10"){e.preventDefault();openLayerActions(layer.id,e.target.closest("button,[tabindex]")||actions);}});

    function begin(){if(layerSwitchBlocked())return;name.contentEditable="plaintext-only";name.dataset.renaming="";name.focus();const range=document.createRange();range.selectNodeContents(name);getSelection().removeAllRanges();getSelection().addRange(range);}
    function finish(save){if(!name.hasAttribute("data-renaming"))return;if(save&&name.textContent.trim()){const next=name.textContent.trim().replace(/[\r\n]+/g," ").slice(0,120);if(next!==layer.name){documentCommands.commit("Rename layer",()=>{layer.name=next;});}}name.contentEditable="false";name.removeAttribute("data-renaming");name.textContent=layer.name;if(layer.id===selectedLayerId)layerNames.source=layer.name;refreshMentions(promptEditor);persistWorkspaceLayers();saveDraft(activeMode);syncLayerPanel();}
    if(layer.referenceOnly){name.onclick=()=>{if(!name.hasAttribute("data-renaming"))begin();};}else{name.ondblclick=begin;}
    name.onblur=()=>finish(true);name.onkeydown=e=>{if(e.key==="F2"||e.key==="Enter"&&!name.hasAttribute("data-renaming")){e.preventDefault();e.stopPropagation();begin();}else if(e.key==="Enter"||e.key==="Escape"){e.preventDefault();e.stopPropagation();finish(e.key==="Enter");}};
    name.addEventListener("beforeinput",e=>{if(e.inputType==="insertParagraph"||e.inputType==="insertLineBreak")e.preventDefault();});
    img.onload=()=>{
      const dimensions=row.querySelector(".layer-dimensions");
      if(!img.isConnected||!dimensions)return;
      dimensions.textContent=img.naturalWidth+" × "+img.naturalHeight;
    };
    wireLayerReorder(row,layer.id);
    wireLayerDrop(row,()=>!layerSwitchBlocked()&&layer.id);
    return row;
  }
  // Pointer-based sorting is independent of native image-file drag/drop.
  let layerReorderGesture=null;
  const canReorderLayers=()=>workspaceReady&&compLayers().length>1&&!layerSwitchBlocked()&&!editorGesture&&!state.brushOn&&!layerMaskOpening&&!readOutpaint();
  function commitLayerOrder(id,targetId,after){
    if(!canReorderLayers()||id===targetId)return false;
    const layer=layerById(id),target=layerById(targetId);if(!layer||!target||layer.referenceOnly||target.referenceOnly)return false;
    const order=workspaceLayers.filter(l=>l.id!==id),index=order.indexOf(target);
    order.splice(index+(after?1:0),0,layer);
    if(order.every((l,i)=>l===workspaceLayers[i]))return false;
    documentCommands.commit("Reorder layers",()=>{workspaceLayers=order;});syncLayerPanel();persistWorkspaceLayers();scheduleCompositionRender();return true;
  }
  const layerMotionReduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
  function clearLayerReorderMarks(){
    for(const row of workspaceRows.values()){
      row.removeAttribute("data-reorder-over");row.removeAttribute("data-reordering");row.removeAttribute("data-sort-shift");row.removeAttribute("data-sort-invalid");
      row.style.removeProperty("translate");
    }
    $("workspace-layer-list").removeAttribute("data-sorting");
  }
  function settleLayerRows(before){
    if(layerMotionReduced())return;
    for(const [id,old] of before){
      const row=workspaceRows.get(id);if(!row?.isConnected)continue;
      const r=row.getBoundingClientRect(),dy=old.top-r.top;
      if(Math.abs(dy)>1)row.animate([{translate:"0 "+dy+"px"},{translate:"0 0px"}],{duration:200,easing:"cubic-bezier(.2,.8,.2,1)"});
    }
  }
  function wireLayerReorder(row,id){
    let suppressClick=false;
    const stopListeners=g=>{
      window.removeEventListener("pointermove",g.move);window.removeEventListener("pointerup",g.end);
      window.removeEventListener("pointercancel",g.end);window.removeEventListener("blur",g.cancel);
      window.removeEventListener("keydown",g.escape,true);row.removeEventListener("lostpointercapture",g.lost);
      if(g.frame)cancelAnimationFrame(g.frame);
    };
    const finish=(g,commit)=>{
      if(layerReorderGesture!==g)return;
      layerReorderGesture=null;stopListeners(g);
      if(!g.active)return;
      const before=new Map([...workspaceRows].map(([id,r])=>[id,r.getBoundingClientRect()]));
      clearLayerReorderMarks();
      if(commit&&g.target&&g.valid)commitLayerOrder(id,g.target,g.after);
      settleLayerRows(before);
      if(row.hasPointerCapture(g.pointer))row.releasePointerCapture(g.pointer);
      setTimeout(()=>{suppressClick=false;},0);
    };
    const update=g=>{
      if(layerReorderGesture!==g||!g.active)return;
      if(!canReorderLayers()||!row.isConnected||!g.host.getClientRects().length){finish(g,false);return;}
      const hostRect=g.host.getBoundingClientRect(),paneRect=g.pane.getBoundingClientRect();
      const shift=hostRect.top-g.hostTop;
      // Geometry stays anchored to the untransformed slots, not animated rectangles.
      const origin=g.slots[g.from],center=g.clientY-g.grabY+origin.h/2;
      const dy=g.clientY-g.grabY-(origin.top+shift);
      row.style.translate="0 "+dy+"px";
      g.valid=g.clientX>=hostRect.left-32&&g.clientX<=hostRect.right+32&&g.clientY>=paneRect.top-24&&g.clientY<=paneRect.bottom+24;
      let to=g.from;
      if(g.valid){
        while(to>0&&center<g.slots[to-1].top+shift+g.slots[to-1].h/2)to--;
        while(to<g.slots.length-1&&center>g.slots[to+1].top+shift+g.slots[to+1].h/2)to++;
      }
      g.target=to!==g.from?g.slots[to].id:null;g.after=to>g.from;
      for(let i=0;i<g.slots.length;i++){
        if(i===g.from)continue;
        const slot=g.slots[i],other=workspaceRows.get(slot.id);if(!other)continue;
        const next=to<g.from&&i>=to&&i<g.from?i+1:to>g.from&&i<=to&&i>g.from?i-1:i;
        other.toggleAttribute("data-sort-shift",next!==i);
        const offset=g.slots[next].top-slot.top;
        const value=offset?"0 "+offset+"px":"0 0px";
        if(other.style.translate!==value)other.style.translate=value;
      }
      row.toggleAttribute("data-sort-invalid",!g.valid);
    };
    const tick=g=>{
      if(layerReorderGesture!==g||!g.active)return;
      const r=g.pane.getBoundingClientRect(),edge=48;
      let speed=0;
      if(g.valid&&g.clientY<r.top+edge)speed=-Math.min(15,(r.top+edge-g.clientY)*.28);
      else if(g.valid&&g.clientY>r.bottom-edge)speed=Math.min(15,(g.clientY-r.bottom+edge)*.28);
      if(speed){g.pane.scrollTop+=speed;update(g);}
      g.frame=requestAnimationFrame(()=>tick(g));
    };
    row.addEventListener("pointerdown",e=>{
      if(e.button!==0||!e.isPrimary||layerReorderGesture||!canReorderLayers()||!e.target.closest(".layer-drag-handle"))return;
      suppressClick=false;
      const host=$("workspace-layer-list"),pane=$("layers-pane");
      const g={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,clientX:e.clientX,clientY:e.clientY,active:false,target:null,after:false,host,pane,frame:0};
      layerReorderGesture=g;
      g.move=ev=>{
        if(layerReorderGesture!==g||ev.pointerId!==g.pointer)return;
        g.clientX=ev.clientX;g.clientY=ev.clientY;
        if(!g.active){
          if(Math.hypot(ev.clientX-g.x,ev.clientY-g.y)<5)return;
          if(!canReorderLayers()){finish(g,false);return;}
          for(const r of workspaceRows.values())for(const animation of r.getAnimations())animation.cancel();
          g.slots=[...host.children].map(r=>{const b=r.getBoundingClientRect();return {id:r.dataset.layerId,top:b.top,h:b.height};});
          g.from=g.slots.findIndex(slot=>slot.id===id);if(g.from<0){finish(g,false);return;}
          g.hostTop=host.getBoundingClientRect().top;g.grabY=g.y-g.slots[g.from].top;
          g.active=true;suppressClick=true;closeLayerActions();row.setPointerCapture(g.pointer);
          host.setAttribute("data-sorting","");row.setAttribute("data-reordering","");
          g.frame=requestAnimationFrame(()=>tick(g));
        }
        ev.preventDefault();update(g);
      };
      g.end=ev=>{if(ev.pointerId!==g.pointer)return;if(g.active){ev.preventDefault();if(ev.type==="pointerup"){g.clientX=ev.clientX;g.clientY=ev.clientY;update(g);}}finish(g,ev.type==="pointerup");};
      g.cancel=()=>finish(g,false);
      g.escape=ev=>{if(ev.key==="Escape"){ev.preventDefault();ev.stopImmediatePropagation();finish(g,false);}};
      g.lost=ev=>{if(ev.pointerId===g.pointer)finish(g,false);};
      window.addEventListener("pointermove",g.move,{passive:false});window.addEventListener("pointerup",g.end);window.addEventListener("pointercancel",g.end);
      window.addEventListener("blur",g.cancel);window.addEventListener("keydown",g.escape,true);row.addEventListener("lostpointercapture",g.lost);
    });
    row.addEventListener("click",e=>{if(suppressClick){e.preventDefault();e.stopImmediatePropagation();}},true);
    row.addEventListener("keydown",e=>{
      if(!e.altKey||!["ArrowUp","ArrowDown"].includes(e.key)||e.target.closest("[contenteditable=true]")||!canReorderLayers())return;
      const stack=compLayers(),i=stack.findIndex(l=>l.id===id),delta=e.key==="ArrowUp"?-1:1,target=stack[i+delta];if(!target)return;
      e.preventDefault();e.stopPropagation();
      const before=new Map([...workspaceRows].map(([id,r])=>[id,r.getBoundingClientRect()]));
      commitLayerOrder(id,target.id,delta>0);settleLayerRows(before);row.querySelector(".layer-drag-handle").focus({preventScroll:true});
    });
  }
  function previewLayerOpacity(layer){return (layer&&layerOpacityDrafts.get(layer))??layerOpacity(layer);}
  function layerOpacity(layer){const n=layer?.opacity;return typeof n==="number"&&Number.isFinite(n)?Math.max(0,Math.min(100,n)):100;}
  function canChangeLayerControls(){return !layerSwitchBlocked()&&!editorGesture&&!state.brushOn&&!layerMaskOpening&&!readOutpaint();}
  function syncLayerTileControls(row,layer){
    const thumbnail=row.querySelector(".layer-mask-thumbnail");
    const viewing=layerMaskMode&&layer.id===selectedLayerId;
    thumbnail.hidden=!layer.maskPath&&!currentPendingMask(layer)&&!viewing;
    thumbnail.disabled=layerSwitchBlocked()||layer.locked||layerMaskMode||hasMask||state.brushOn;
    thumbnail.setAttribute("aria-label","Edit layer mask: "+layer.name+(layer.maskDisabled?" (disabled)":""));
    thumbnail.setAttribute("aria-pressed",String(viewing));thumbnail.title=layer.maskDisabled?"Layer mask disabled":currentPendingMask(layer)?.error?"Mask unsaved. Open and leave Mask to retry.":currentPendingMask(layer)?"Mask saving":"Edit layer mask";
    const maskDraft=currentPendingMask(layer);
    const url=maskDraft?.thumbnail||(layer.maskPath?draftUploadUrl(layer.maskPath):"");
    const preview=thumbnail.firstElementChild;
    thumbnail.classList.toggle("is-inverted",!!layer.maskInvert);
    thumbnail.classList.toggle("is-disabled",!!layer.maskDisabled);
    if(url&&preview.getAttribute("src")!==url)preview.src=url;
    if(!url)preview.removeAttribute("src");
    const lock=row.querySelector(".layer-lock"),slider=row.querySelector(".layer-opacity input"),value=row.querySelector(".layer-opacity output"),locked=!!layer.locked,opacity=previewLayerOpacity(layer);
    const lockMode=locked?"all":layer.positionLocked?"position":"none";lock.title=lockMode==="all"?"All edits locked":lockMode==="position"?"Position locked":"Layer unlocked";lock.setAttribute("aria-label",lock.title+" — "+layer.name);lock.setAttribute("aria-haspopup","menu");
    lock.setAttribute("aria-pressed",String(lockMode!=="none"));lock.dataset.lockMode=lockMode;
    if(lock.dataset.locked!==lockMode){lock.dataset.locked=lockMode;lock.innerHTML=StudioReact.glyphMarkup(lockMode==="all"?"lock":lockMode==="position"?"positionLock":"unlock");}
    lock.disabled=!canChangeLayerControls();const eye=row.querySelector(".layer-visibility");eye.hidden=!!layer.referenceOnly;eye.disabled=!canChangeLayerControls();eye.title=layer.visible===false?"Show layer":"Hide layer";eye.setAttribute("aria-label",eye.title+" "+layer.name);eye.setAttribute("aria-pressed",String(layer.visible!==false));if(eye.dataset.visible!==String(layer.visible!==false)){eye.dataset.visible=String(layer.visible!==false);eye.innerHTML=StudioReact.glyphMarkup(layer.visible===false?"eyeOff":"eye");}
    slider.setAttribute("aria-label","Opacity for "+layer.name);slider.disabled=!canChangeLayerControls()||locked||!layer.path||!!layer.referenceOnly;
    slider.value=opacity;slider.style.setProperty("--layer-opacity-fill",opacity+"%");value.textContent=opacity+"%";
    row.querySelector(".input-slot img").style.opacity=opacity/100;
  }
  function syncLayerPreviewOpacity(){
    const layer=layerById(selectedLayerId),opacity=previewLayerOpacity(layer);
    const visible=!!layer?.path&&layer.path===state.sourcePath&&!backgroundMode&&!$("source-img").hidden;
    previewStage.style.setProperty("--layer-preview-opacity",visible?opacity/100:1);
    previewStage.toggleAttribute("data-layer-translucent",visible&&opacity<100);
  }
  function syncEmptyLayer(){syncLayerPanel();}
  function syncLayerPanel(){
    if(!workspaceReady)return;
    const host=$("workspace-layer-list"),refHost=$("workspace-reference-list"),blocked=layerSwitchBlocked(),refs=requestLayerIds();
    for(const [id,row] of workspaceRows)if(!layerById(id)||layerById(id).referenceOnly){StudioReact.release(row);row.remove();workspaceRows.delete(id);}
    for(const layer of workspaceLayers){
      if(layer.referenceOnly)continue;
      let row=workspaceRows.get(layer.id);
      if(!row){row=makeWorkspaceRow(layer);workspaceRows.set(layer.id,row);host.append(row);}
      const selected=layer.id===selectedLayerId,filled=Boolean(layer.path);
      const job=(activeRender?.request?.layer_token===layer.id?activeRender:null)||queueJobs.find(j=>j.request?.layer_token===layer.id);
      const operation=toolOperation?.id===layer.id?toolOperation:layerCommit?.id===layer.id?layerCommit:null;
      const busy=Boolean(operation||job||(selected&&(preparing(activeMode)||bgCorrection?.saving)));
      const phase=operation?.phase||(job?job.cancelling?"Cancelling":job===activeRender?(job.mode==="generate"?"Generating":job.request.outpaint?"Expanding":"Editing"):"Queued":busy?(bgCorrection?.saving?"Saving correction":"Preparing"):"");
      row.toggleAttribute("data-processing",busy);
      row.dataset.layerRole=layer.referenceOnly?"reference":selected&&filled?"canvas":filled?"image":"empty";row.toggleAttribute("data-layer-hidden",layer.visible===false);
      row.toggleAttribute("data-selected",selected);
      const name=row.querySelector(".layer-name"),slot=row.querySelector(".input-slot"),img=row.querySelector("img"),upload=row.querySelector(".layer-upload-box"),role=row.querySelector(".layer-role"),dims=row.querySelector(".layer-dimensions");
      if(!name.hasAttribute("data-renaming")&&name.textContent!==layer.name)name.textContent=layer.name;
      if(layer.referenceOnly){name.title="Rename "+layer.name;name.setAttribute("aria-label",name.title);const remove=row.querySelector(".input-remove");remove.title="Remove from project";remove.setAttribute("aria-label","Remove "+layer.name+" from project");}
      slot.title=layer.referenceOnly?"Insert @"+layer.name+" into prompt":"Select "+layer.name;slot.setAttribute("aria-label",slot.title);slot.disabled=blocked;
      const url=filled?draftUploadUrl(layer.path):null;
      if(url){syncCropThumbnail(img,layer,url);if(layer.width&&layer.height)dims.textContent=layer.width+" × "+layer.height;else dims.textContent="";}
      img.hidden=!filled;
      upload.hidden=filled||Boolean(busy);upload.disabled=blocked;
      upload.title="Upload image into "+layer.name;upload.setAttribute("aria-label",upload.title);
      role.hidden=false;role.textContent=busy?phase:!filled?"Empty layer":layer.referenceOnly?"Project asset":selected?"Source":"Image";
      if(!filled)dims.textContent=selected&&emptyLayer?widthControl.value+" × "+heightControl.value:(layer.draft?.width||1024)+" × "+(layer.draft?.height||1024);
      row.toggleAttribute("data-locked",!!layer.locked);
      row.toggleAttribute("data-reorderable",!layer.referenceOnly&&canReorderLayers());
      row.querySelector(".layer-actions").setAttribute("aria-label","Actions for "+layer.name);
      const grip=row.querySelector(".layer-drag-handle");grip.disabled=layer.referenceOnly||!canReorderLayers();grip.setAttribute("aria-label","Reorder "+layer.name);
      row.querySelector(".input-remove").disabled=blocked||!!layer.locked||!!editorGesture;
      syncLayerTileControls(row,layer);
    }
    for(const [container,layers] of [[host,compLayers()]])for(const [i,layer] of layers.entries()){const row=workspaceRows.get(layer.id);if(container.children[i]!==row)container.insertBefore(row,container.children[i]||null);}$("project-assets-count").textContent=String(workspaceLayers.filter(l=>l.referenceOnly&&l.path).length);$("project-assets-empty").hidden=workspaceLayers.some(l=>l.referenceOnly&&l.path);$("project-asset-upload").disabled=blocked;$("project-asset-from-library").disabled=blocked;
    syncReactReferences(refHost);
    scheduleCompositionRender();syncCompositionView();
    $("add-image-layer").disabled=blocked||backgroundMode;
  }
  function syncReactReferences(host=$("workspace-reference-list")){
    const blocked=layerSwitchBlocked();
    StudioReact.references(host,workspaceLayers.filter(l=>l.referenceOnly).map(l=>({id:l.id,name:l.name,url:draftUploadUrl(l.path),blocked,locked:l.locked||!!editorGesture})),{
      mention(id){const l=layerById(id);if(!layerSwitchBlocked()&&l?.path&&!referencedLayerIds().includes(id))insertImageTag(id);},
      rename(id,input){const l=layerById(id),name=input?.trim().replace(/[\r\n]+/g," ").slice(0,120);if(!l||layerSwitchBlocked()||!name||l.name===name)return;documentCommands.commit("Rename layer",()=>{l.name=name;});refreshMentions(promptEditor);persistWorkspaceLayers();saveDraft(activeMode);syncLayerPanel();},
      remove:removeWorkspaceLayer,
      menu:openLayerActions,
      wireDrop(element,id){wireLayerDrop(element,()=>!layerSwitchBlocked()&&id);}
    });
  }
  // Edit the current project's reference set without leaving the Studio.
  StudioReact.pickerShell($("project-library-picker"));
  const projectLibraryDialog=$("project-library-picker"),projectLibrarySearch=$("project-library-search");
  const projectLibraryGrid=$("project-library-grid"),projectLibraryMessage=$("project-library-message");
  const projectLibrarySelection=new Set(),projectLibraryMembership=new Map(),projectLibraryPrepared=new Map(),projectLibraryPage=72;
  let projectLibraryChoices=[],projectLibraryLimit=projectLibraryPage,projectLibraryLoad=null;
  let projectLibraryBusy=false,projectLibraryRestorePanel=false,projectLibraryTarget="references",projectLibraryOpener=null;
  const projectLibraryName=a=>a.name||a.filename||"Untitled image";
  function projectLibraryChanges(){
    return {
      add:projectLibraryChoices.filter(a=>projectLibrarySelection.has(a.id)&&!projectLibraryMembership.has(a.id)),
      remove:[...projectLibraryMembership].filter(([id])=>!projectLibrarySelection.has(id)).flatMap(([,ids])=>ids)
    };
  }
  function syncProjectLibraryPicker(){
    const query=projectLibrarySearch.value.trim().toLowerCase();
    const matches=projectLibraryChoices.filter(a=>(projectLibraryName(a)+" "+(a.filename||"")).toLowerCase().includes(query));
    StudioReact.picker(projectLibraryGrid,matches.slice(0,projectLibraryLimit).map(asset=>({
      id:asset.id,name:projectLibraryName(asset),original:projectLibraryMembership.has(asset.id),
      selected:projectLibrarySelection.has(asset.id),
      url:asset.projectOnly?draftUploadUrl(asset.path):assetApi+mediaPath(asset)+"/thumb"
    })),id=>{
      if(projectLibraryBusy||projectLibraryLoad)return;
      if(projectLibrarySelection.has(id))projectLibrarySelection.delete(id);
      else projectLibrarySelection.add(id);
      projectLibraryMessage.textContent="";
      syncProjectLibraryPicker();
    },projectLibraryBusy||!!projectLibraryLoad);
    const {add,remove}=projectLibraryChanges(),count=projectLibrarySelection.size,hasChanges=!!(add.length||remove.length);
    const counts=[count+" selected"];if(add.length)counts.push(add.length+" to add");if(remove.length)counts.push(remove.length+" to remove");
    $("project-library-count").textContent=counts.join(" \u00b7 ");
    const apply=$("project-library-add");
    apply.disabled=!hasChanges||projectLibraryBusy||!!projectLibraryLoad;
    apply.textContent=projectLibraryTarget==="canvas"?(projectLibraryBusy?"Adding layers…":add.length>1?"Add "+add.length+" layers":"Add to canvas"):(projectLibraryBusy?"Applying\u2026":"Apply changes");
    for(const id of ["project-library-close","project-library-cancel","project-library-search","project-library-more"])$(id).disabled=projectLibraryBusy;
  }
  function renderProjectLibraryPicker(){
    const query=projectLibrarySearch.value.trim().toLowerCase();
    const matches=projectLibraryChoices.filter(a=>(projectLibraryName(a)+" "+(a.filename||"")).toLowerCase().includes(query));
    if(!projectLibraryLoad){
      projectLibraryMessage.textContent="";
      StudioReact.feedback($("project-library-feedback"),matches.length?null:{compact:true,kind:query?"search":"empty",title:query?"No matching images":"No images in your Library yet",hint:query?"Try a different image name.":"Upload or save an image to select it here.",action:query?clearSearchAction("project-library-search"):null,announce:true});
    }
    $("project-library-more").hidden=matches.length<=projectLibraryLimit;
    syncProjectLibraryPicker();
  }
  async function findProjectLibraryMembership(items,refs,signal){
    const membership=new Map(),byId=new Map(items.map(a=>[a.id,a])),bySource=new Map(items.filter(a=>a.source).map(a=>[a.source,a])),downloads=new Map(),projectOnly=[];
    const binary=async url=>{
      if(!downloads.has(url))downloads.set(url,(async()=>{
        const r=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(12000)])});
        if(r.status===404)return null;
        if(!r.ok)throw Error("Could not match project assets.");
        return new Uint8Array(await r.arrayBuffer());
      })());
      return downloads.get(url);
    };
    for(const ref of refs){
      if(signal.aborted)throw signal.reason;
      let item=byId.get(ref.libraryAssetId)||byId.get("upload:"+ref.path)||bySource.get(ref.path);
      if(!item&&!ref.libraryAssetId){
        const candidates=items.filter(a=>(!ref.width||!a.width||Number(ref.width)===Number(a.width))&&
          (!ref.height||!a.height||Number(ref.height)===Number(a.height)));
        if(candidates.length){
          const original=await binary(draftUploadUrl(ref.path));
          if(original)for(const candidate of candidates){
            if(candidate.bytes&&Number(candidate.bytes)!==original.length)continue;
            const image=await binary(assetApi+mediaPath(candidate)+"/image");
            if(image&&image.length===original.length&&image.every((byte,i)=>byte===original[i])){item=candidate;break;}
          }
        }
      }
      if(!item){
        item={id:"project-ref:"+ref.id,name:ref.name,path:ref.path,projectOnly:true};projectOnly.push(item);
      }
      const ids=membership.get(item.id)||[];ids.push(ref.id);membership.set(item.id,ids);
    }
    return {membership,projectOnly};
  }
  async function loadProjectLibraryPicker(){
    projectLibraryLoad?.abort();
    const request=new AbortController();
    projectLibraryLoad=request;
    StudioReact.feedback($("project-library-feedback"),{kind:"loading",compact:true,label:"Loading Library…"});
    projectLibraryMessage.textContent="";
    projectLibraryGrid.setAttribute("aria-busy","true");syncProjectLibraryPicker();
    try{
      const {assets:saved,inventory}=await readStudioCatalog();
      if(!Array.isArray(saved)||!Array.isArray(inventory))throw Error("Invalid asset list.");
      if(projectLibraryLoad!==request||!projectLibraryDialog.open)return;
      const items=[...new Map([...saved.map(a=>({...a,kind:"saved"})),...inventory]
        .filter(a=>typeof a?.id==="string").map(a=>[a.id,a])).values()]
        .sort((a,b)=>String(b.updated||"").localeCompare(String(a.updated||"")));
      const refs=projectLibraryTarget==="canvas"?[]:workspaceLayers.filter(l=>l.referenceOnly&&draftUploadUrl(l.path));
      if(refs.length)StudioReact.feedback($("project-library-feedback"),{kind:"loading",compact:true,label:"Matching project assets…"});
      const {membership,projectOnly}=await findProjectLibraryMembership(items,refs,AbortSignal.any([request.signal,AbortSignal.timeout(25000)]));
      if(projectLibraryLoad!==request||!projectLibraryDialog.open)return;
      projectLibraryMembership.clear();projectLibrarySelection.clear();
      for(const [id,ids] of membership){projectLibraryMembership.set(id,ids);projectLibrarySelection.add(id);}
      projectLibraryChoices=[...items.filter(a=>membership.has(a.id)),...projectOnly,...items.filter(a=>!membership.has(a.id))];
      projectLibraryLoad=null;renderProjectLibraryPicker();
    }catch(error){
      if(projectLibraryLoad!==request||!projectLibraryDialog.open)return;
      projectLibraryLoad=null;projectLibraryMessage.textContent="";
      StudioReact.feedback($("project-library-feedback"),{compact:true,kind:"error",title:"Could not load Library",hint:"Try again to see your images.",action:{label:"Retry",run:()=>{projectLibrarySearch.focus({preventScroll:true});void loadProjectLibraryPicker();}},announce:true});
      syncProjectLibraryPicker();
    }finally{if(!projectLibraryLoad)projectLibraryGrid.removeAttribute("aria-busy");}
  }
  function openProjectLibraryPicker(target,opener){
    if(projectLibraryDialog.open||layerSwitchBlocked())return;
    projectLibraryTarget=target;projectLibraryOpener=opener;
    $("project-library-title").textContent=target==="canvas"?"Add images to canvas":"Choose project assets";
    $("project-library-description").textContent=target==="canvas"?"Select one or more images. Each becomes a separate layer.":"Check images to add them. Uncheck to remove them from this project only.";
    projectLibraryRestorePanel=$("studio-history").matches(":popover-open");
    projectLibrarySelection.clear();projectLibraryMembership.clear();projectLibraryPrepared.clear();projectLibraryChoices=[];projectLibraryLimit=projectLibraryPage;
    projectLibrarySearch.value="";StudioReact.feedback($("project-library-feedback"),null);$("project-library-more").hidden=true;
    syncProjectLibraryPicker();projectLibraryDialog.showModal();
    $("project-library-scroll").scrollTop=0;(matchMedia("(pointer: fine) and (min-width: 761px)").matches?projectLibrarySearch:$("project-library-close")).focus({preventScroll:true});
    void loadProjectLibraryPicker();
  }
  $("project-asset-from-library").onclick=()=>openProjectLibraryPicker("references",$("project-asset-from-library"));
  function closeProjectLibraryPicker(){if(!projectLibraryBusy)projectLibraryDialog.close();}
  $("project-library-close").onclick=$("project-library-cancel").onclick=closeProjectLibraryPicker;
  projectLibraryDialog.addEventListener("cancel",e=>{if(projectLibraryBusy)e.preventDefault();});
  projectLibraryDialog.addEventListener("close",()=>{
    if(projectLibraryDialog.open)return;
    projectLibraryLoad?.abort();projectLibraryLoad=null;
    projectLibraryGrid.removeAttribute("aria-busy");StudioReact.picker(projectLibraryGrid,[],()=>{},false);
    projectLibrarySelection.clear();projectLibraryMembership.clear();projectLibraryPrepared.clear();
    const panel=$("studio-history");
    if(projectLibraryRestorePanel&&panel.hasAttribute("popover")&&!panel.matches(":popover-open")&&document.body.dataset.workspaceView==="studio")panel.showPopover();
    projectLibraryRestorePanel=false;
    projectLibraryOpener?.focus({preventScroll:true});projectLibraryOpener=null;
  });
  projectLibrarySearch.oninput=()=>{
    projectLibraryLimit=projectLibraryPage;$("project-library-scroll").scrollTop=0;
    if(!projectLibraryLoad&&!$("project-library-feedback").querySelector("[data-feedback=error]"))renderProjectLibraryPicker();
  };
  $("project-library-more").onclick=()=>{
    const oldLimit=projectLibraryLimit;projectLibraryLimit+=projectLibraryPage;
    renderProjectLibraryPicker();projectLibraryGrid.children[oldLimit]?.focus({preventScroll:true});
  };

  $("project-library-add").onclick=async()=>{
    const {add,remove}=projectLibraryChanges();
    if(projectLibraryBusy||projectLibraryLoad||(!add.length&&!remove.length))return;
    if(layerSwitchBlocked()||(projectLibraryTarget==="canvas"&&!canAddCanvasImages())){projectLibraryMessage.textContent="Finish the current task first.";return;}
    projectLibraryBusy=true;preparingInputs.add("edit");syncProjectLibraryPicker();
    let applied=false;
    try{
      renderStatus();
      const prepared=[];
      for(const asset of add){
        if(!projectLibraryPrepared.has(asset.id)){
          const result=draftUploadUrl(asset.source)?asset:await assetRequest(mediaPath(asset)+"/source",{method:"POST",signal:AbortSignal.timeout(30000)});
          const url=draftUploadUrl(result.source);if(!url)throw Error("Invalid asset source.");
          let width=Number(result.width||asset.width),height=Number(result.height||asset.height);

          let transparent;
          if(projectLibraryTarget==="canvas"||!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0){
            const decoded=await effectImage(url);width=decoded.naturalWidth;height=decoded.naturalHeight;
            if(projectLibraryTarget==="canvas")transparent=imageHasAlpha(decoded);
          }
          projectLibraryPrepared.set(asset.id,{name:projectLibraryName(asset),path:result.source,width,height,transparent,working:null,draft:null,referenceOnly:projectLibraryTarget!=="canvas",libraryAssetId:asset.id});
        }
        prepared.push(projectLibraryPrepared.get(asset.id));
      }
      if(projectLibraryTarget==="canvas"){
        commitAddedCanvasImages(prepared);applied=true;
      }else{
      const removedIds=new Set(remove);
      documentCommands.commit("Update project assets",()=>{
      for(const [libraryId,layerIds] of projectLibraryMembership){
        if(libraryId.startsWith("project-ref:"))continue;
        for(const layerId of layerIds){
          const layer=layerById(layerId);if(layer&&!layer.libraryAssetId&&!removedIds.has(layerId))layer.libraryAssetId=libraryId;
        }
      }
      workspaceLayers=workspaceLayers.filter(l=>!l.referenceOnly||!removedIds.has(l.id));
      workspaceLayers.unshift(...prepared.map(l=>({...l,id:newLayerId()})));});
      if(removedIds.size){
        for(const chip of promptEditor.querySelectorAll(".image-tag"))if(removedIds.has(chip.dataset.target))chip.remove();
        syncRequestRefs();refreshMentions(promptEditor);saveDraft("edit");updatePreview();
      }
      persistWorkspaceLayers();applied=true;
      }
    }catch(error){
      projectLibraryMessage.textContent=projectLibraryTarget==="canvas"?"Could not add the selected images. Try again.":"Could not apply changes. Try again.";
    }finally{
      preparingInputs.delete("edit");projectLibraryBusy=false;syncLayerPanel();renderStatus();syncProjectLibraryPicker();
    }
    if(!applied){$("project-library-add").focus();return;}
    projectLibraryDialog.close();
    queueNotice(projectLibraryTarget==="canvas"?(add.length===1?"Added 1 canvas layer.":"Added "+add.length+" canvas layers."):[add.length?add.length+" added":"",remove.length?remove.length+" removed":""].filter(Boolean).join(", ")+".");
  };
  $("project-asset-upload").onclick=()=>$("project-asset-files").click();
  $("project-asset-files").onchange=async event=>{
    const files=[...(event.target.files||[])];event.target.value="";
    if(!files.length||layerSwitchBlocked())return;
    preparingInputs.add("edit");renderStatus();
    try{
      for(const file of files){
        try{
          const path=await uploadFile(file),url=draftUploadUrl(path);
          const img=new Image();img.src=url;await img.decode();
          if(workspaceLayers.some(l=>l.referenceOnly&&l.path===path))continue;
          documentCommands.commit("Add project asset",()=>workspaceLayers.unshift({id:newLayerId(),name:file.name.replace(/\.[^.]+$/,"").slice(0,120)||"Asset",path,width:img.naturalWidth,height:img.naturalHeight,referenceOnly:true}));
          persistWorkspaceLayers();syncLayerPanel();
        }catch(error){queueNotice("Could not add "+file.name+": "+error.message);}
      }
    }finally{preparingInputs.delete("edit");syncLayerPanel();renderStatus();}
  };
  const addLayerDrop=$("add-image-layer");
  function canAddCanvasImages(){return !layerSwitchBlocked()&&!backgroundMode&&!layerMaskMode&&!layerMaskOpening&&drawingPointer===null&&!samBusy&&!readOutpaint();}
  function sizeCanvasToFirstImage(width,height){
    if(hasCanvasImageLayers()||compositionSize?.manual===true)return;
    const size={width,height,manual:false};
    compositionSize=validCompositionSize(size)?size:null;
  }
  function commitAddedCanvasImages(images){
    if(!images.length)return;
    if(state.brushOn)exitSelectionTool();
    rememberTemporarySelection();
    const blank=emptyLayer&&!emptyLayer.locked&&emptyLayer.id===selectedLayerId?emptyLayer:null;
    saveDraft(activeMode);let selected;
    documentCommands.commit(images.length>1?"Add image layers":blank?"Fill layer":"Add image layer",()=>{
    sizeCanvasToFirstImage(images[0].width,images[0].height);
    const layers=images.map(({name,path,width,height,transparent})=>({name,path,width,height,transparent,referenceOnly:false,working:null,draft:null}));

    if(blank){
      const [first,...additional]=layers;
      Object.assign(blank,{...first,name:blank.name});
      workspaceLayers.splice(workspaceLayers.indexOf(blank),0,...additional.map(layer=>({...layer,id:newLayerId()})));
      selected=blank;
    }else{
      const added=layers.map(layer=>({...layer,id:newLayerId()}));
      workspaceLayers.unshift(...added);selected=added[0];
    }
    });selectWorkspaceLayer(selected.id,true);
    persistWorkspaceLayers();syncLayerPanel();
  }
  async function addCanvasFiles(files){
    if(!files.length||!canAddCanvasImages())return false;
    if(emptyLayer?.locked){queueNotice("Unlock the layer before adding an image.");return false;}
    if(editorPending&&!await finishLocalEditor())return;
    if(!canAddCanvasImages())return;
    if(state.brushOn)exitSelectionTool();
    preparingInputs.add("edit");renderStatus();
    const prepared=[],failures=[];
    try{
      for(const file of files){
        try{
          const path=await uploadFile(file),url=draftUploadUrl(path);
          if(!url)throw Error("Invalid image upload.");
          const img=await effectImage(url);
          prepared.push({name:file.name.replace(/\.[^.]+$/,"").slice(0,120)||"Image",path,width:img.naturalWidth,height:img.naturalHeight,transparent:imageHasAlpha(img)});
        }catch(error){failures.push(file.name);}
      }
      commitAddedCanvasImages(prepared);
      if(failures.length)queueNotice((prepared.length?prepared.length+" added. ":"")+"Could not open "+failures.join(", ")+".");
      else if(prepared.length>1)queueNotice("Added "+prepared.length+" canvas layers.");
      return prepared.length>0;
    }finally{preparingInputs.delete("edit");syncLayerPanel();renderStatus();}
  }
  addLayerDrop.onclick=()=>beginEmptyLayer();
  addLayerDrop.addEventListener("dragover",e=>{if(!e.dataTransfer.types.includes("Files"))return;e.preventDefault();e.dataTransfer.dropEffect=canAddCanvasImages()?"copy":"none";addLayerDrop.classList.toggle("drag-over",canAddCanvasImages());});
  addLayerDrop.addEventListener("dragleave",()=>addLayerDrop.classList.remove("drag-over"));
  addLayerDrop.addEventListener("drop",e=>{e.preventDefault();addLayerDrop.classList.remove("drag-over");void addCanvasFiles([...e.dataTransfer.files]);});
  function wireLayerDrop(element,resolveTarget){
    element.addEventListener("dragover",event=>{event.preventDefault();const accepted=Boolean(resolveTarget(false))&&event.dataTransfer.types.includes("Files");event.dataTransfer.dropEffect=accepted?"copy":"none";element.classList.toggle("drag-over",accepted);});
    element.addEventListener("dragleave",()=>element.classList.remove("drag-over"));
    element.addEventListener("drop",async event=>{event.preventDefault();element.classList.remove("drag-over");if(event.dataTransfer.files.length!==1)return;const file=event.dataTransfer.files[0];if(editorPending&&!await finishLocalEditor())return;const target=resolveTarget(true);if(target)void loadImage(file,target);});
  }

  function syncGenerationCanvasAspect(){
    syncLayerPanel();
    if(activeMode==="generate"&&!backgroundMode&&!layerJobBusy()&&!workflowStatus.generate.rendering&&!hasDocumentCanvas())updatePreview();
  }
  for(const el of [widthControl,heightControl,aspectControl]){
    el.addEventListener("input",syncGenerationCanvasAspect);el.addEventListener("change",syncGenerationCanvasAspect);
  }
  promptEditor.addEventListener("input",()=>{if(workspaceReady){syncRequestRefs();syncLayerPanel();updatePreview();}});
  function adoptHistoryInputs(request){
    const ids=[];documentCommands.commit("Use render inputs",()=>{
    for(const key of ["source","ref2","ref3","ref4"]){
      if(!request[key])continue;
      let layer=workspaceLayers.find(l=>l.path===request[key]);
      if(!layer){layer={id:newLayerId(),name:nextLayerName(),path:request[key]};workspaceLayers.push(layer);}
      ids.push(layer.id);
    }
    });if(ids.length){selectedLayerId=ids[0];emptyLayer=null;layerNames.source=layerName(ids[0]);}
    // Bind the saved numeric prompt to the exact saved request inputs.
    const text=request.instruction||"";
    const stable=text.replace(/<image_(\d+)>/g,(tag,n)=>ids[Number(n)-1]?"<layer_"+ids[Number(n)-1]+">":tag);
    request={...request,instruction:stable};
    restoreNamedPrompt(promptEditor,stable);syncRequestRefs();persistWorkspaceLayers();syncLayerPanel();
  }
  function initializeWorkspaceLayers(){
    const draft=readSession("fibo-studio-draft-edit"),saved=readSession("fibo-workspace-layers-v2"),oldEmpty=readSession("fibo-empty-layer");
    const legacyIds={};
    if(saved&&Array.isArray(saved.layers)){
      workspaceLayers=saved.layers.filter(l=>l&&/^[a-f0-9]{32}$/.test(l.id)&&typeof l.name==="string"&&(!l.path||draftUploadUrl(l.path)));compositionSize=validCompositionSize(saved.canvas)?saved.canvas:null;compositionUndo=Array.isArray(saved.history?.undo)?saved.history.undo.slice(-24):[];compositionRedo=Array.isArray(saved.history?.redo)?saved.history.redo.slice(-24):[];
      layerCounter=Math.max(Number(saved.counter)||0,workspaceLayers.length);
      selectedLayerId=workspaceLayers.some(l=>l.id===saved.selected)?saved.selected:workspaceLayers[0]?.id||null;
    }else{
      for(const key of inputTiles.keys()){
        const path=key==="source"?state.sourcePath:state.refPaths[key];
        if(!path)continue;
        const layer={id:newLayerId(),name:layerNames[key]||defaultLayerName(key),path,working:key==="source"?workingCanvas:null};
        workspaceLayers.push(layer);legacyIds[key]=layer.id;layerCounter++;
      }
      selectedLayerId=workspaceLayers[0]?.id||null;
      if(oldEmpty&&typeof oldEmpty.name==="string"){
        const d=readSession("fibo-studio-draft-generate");
        const layer={id:/^[a-f0-9]{32}$/.test(oldEmpty.id)?oldEmpty.id:newLayerId(),name:oldEmpty.name,path:null,draft:d};
        workspaceLayers.push(layer);layerCounter++;selectedLayerId=layer.id;
      }
    }
    workspaceReady=true;
    if(draft?.stableInstruction)restoreNamedPrompt(promptEditor,draft.stableInstruction);
    else for(const chip of promptEditor.querySelectorAll(".image-tag")){if(legacyIds[chip.dataset.target])chip.dataset.target=legacyIds[chip.dataset.target];}
    if(layerById(selectedLayerId)?.referenceOnly)selectedLayerId=compLayers().find(l=>l.path)?.id||compLayers()[0]?.id||null;
    if(selectedLayerId)selectWorkspaceLayer(selectedLayerId,true);
    else selectNoCanvasLayer();
    syncRequestRefs();refreshMentions(promptEditor);persistWorkspaceLayers();
    writeSession("fibo-empty-layer",null);
  }
  function readOutpaint() {
    const sides=Object.fromEntries(outpaintSides.map(side=>[side,Math.max(0,Number($("outpaint-"+side).value)||0)]));
    return Object.values(sides).some(Boolean) ? sides : null;
  }
  function readOverlap() {
    const img=$("source-img");
    const linked=$("overlap-mode").value!=="independent";
    const limits=Object.fromEntries(outpaintSides.map(side=>[side,Math.max(1,Math.min(512,Math.floor((side==="left"||side==="right"?(hasDocumentCanvas()?compositionSize.width:img.naturalWidth):(hasDocumentCanvas()?compositionSize.height:img.naturalHeight))/2)))]));
    const cap=linked?Math.min(...Object.values(limits)):null;
    const raw=side=>Math.max(1,Math.round(Number($("overlap-"+side).value)||defaultOverlap));
    return {linked,...Object.fromEntries(outpaintSides.map(side=>[side,Math.min(raw(linked?"left":side),cap??limits[side])]))};
  }
  function updateOverlapGuides(expansion,w,h) {
    const layer=$("outpaint-overlap-layer"), tools=$("outpaint-overlap-tools");
    const active=Boolean(expansion&&w&&h&&!$("outpaint-overlay").hidden);
    layer.hidden=tools.hidden=!active;
    if(!active)return;
    const values=readOverlap(), totalW=w+expansion.left+expansion.right,totalH=h+expansion.top+expansion.bottom;
    const px=n=>100*n/totalW+"%", py=n=>100*n/totalH+"%";
    const bounds={
      left:[expansion.left,expansion.top,values.left,h],
      right:[expansion.left+w-values.right,expansion.top,values.right,h],
      top:[expansion.left,expansion.top,w,values.top],
      bottom:[expansion.left,expansion.top+h-values.bottom,w,values.bottom]
    };
    for(const band of layer.querySelectorAll(".overlap-band")){
      const side=band.dataset.side;
      band.hidden=!expansion[side];
      const [x,y,bw,bh]=bounds[side];
      Object.assign(band.style,{left:px(x),top:py(y),width:px(bw),height:py(bh)});
      const handle=band.querySelector("button");
      handle.setAttribute("aria-label","Adjust "+side+" overlap, "+values[side]+" pixels");
      // Stagger the grips only when opposing guides almost coincide. This keeps
      // each side independently draggable at the maximum permitted overlap.
      const other={left:"right",right:"left",top:"bottom",bottom:"top"}[side];
      const horizontal=side==="left"||side==="right";
      const extent=horizontal?w:h;
      const displayExtent=horizontal?$("source-img").getBoundingClientRect().width:$("source-img").getBoundingClientRect().height;
      const close=Boolean(expansion[other])&&(extent-values[side]-values[other])*displayExtent/extent<22;
      const along=close?(side==="left"||side==="top"?"35%":"65%"):"50%";
      handle.style[horizontal?"top":"left"]=along;
    }
    const names={left:"L",top:"T",right:"R",bottom:"B"};
    $("outpaint-overlap-value").textContent=values.linked?"Overlap "+values.left+" px":"Overlap "+outpaintSides.filter(s=>expansion[s]).map(s=>names[s]+" "+values[s]).join(" · ")+" px";
    const link=$("outpaint-overlap-link");
    link.textContent=values.linked?"Linked":"Per side";
    link.setAttribute("aria-pressed",String(values.linked));
  }
  function setOverlap(side,value) {
    const v=readOverlap();
    const img=$("source-img");
    const limit=v.linked?Math.floor(Math.min(img.naturalWidth,img.naturalHeight)/2):Math.floor((side==="left"||side==="right"?(hasDocumentCanvas()?compositionSize.width:img.naturalWidth):(hasDocumentCanvas()?compositionSize.height:img.naturalHeight))/2);
    const n=Math.max(1,Math.min(512,Math.max(1,limit),Math.round(value)));
    for(const k of (v.linked?outpaintSides:[side])) $("overlap-"+k).value=String(n);
    updateOutpaintDimensions();
  }
  $("outpaint-overlap-link").onclick=()=>{
    const v=readOverlap(), expanded=readOutpaint();
    if(v.linked){
      for(const side of outpaintSides)$("overlap-"+side).value=String(v[side]);
      $("overlap-mode").value="independent";
    }else{
      const side=outpaintSides.find(s=>expanded?.[s])||"left";
      $("overlap-mode").value="linked";
      setOverlap(side,v[side]);
    }
    updateOutpaintDimensions();saveDraft("edit");
  };
  for(const handle of $("outpaint-overlap-layer").querySelectorAll(".overlap-handle")){
    const side=handle.dataset.side;
    handle.addEventListener("pointerdown",event=>{
      if(event.button!==0||overlapDrag||outpaintDrag)return;
      const img=$("source-img"),rect=img.getBoundingClientRect();
      if(!rect.width||!img.naturalWidth)return;
      overlapDrag={id:event.pointerId,side,x:event.clientX,y:event.clientY,start:readOverlap()[side],scale:img.naturalWidth/rect.width};
      event.preventDefault();event.stopPropagation();handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove",event=>{
      const d=overlapDrag;if(!d||d.id!==event.pointerId)return;
      const dx=(event.clientX-d.x)*d.scale,dy=(event.clientY-d.y)*d.scale;
      setOverlap(side,d.start+({left:dx,right:-dx,top:dy,bottom:-dy})[side]);
    });
    const finish=event=>{if(overlapDrag?.id===event.pointerId){overlapDrag=null;saveDraft("edit");}};
    for(const name of ["pointerup","pointercancel","lostpointercapture"])handle.addEventListener(name,finish);
    handle.addEventListener("keydown",event=>{
      const directions={left:["ArrowRight","ArrowLeft"],right:["ArrowLeft","ArrowRight"],top:["ArrowDown","ArrowUp"],bottom:["ArrowUp","ArrowDown"]}[side];
      if(!directions.includes(event.key))return;
      event.preventDefault();setOverlap(side,readOverlap()[side]+(event.key===directions[0]?1:-1)*(event.shiftKey?32:8));saveDraft("edit");
    });
  }
  function updateOutpaintDimensions() {
    const sides=readOutpaint(),img=$("source-img");
    const w=hasDocumentCanvas()?compositionSize.width:img.naturalWidth,h=hasDocumentCanvas()?compositionSize.height:img.naturalHeight;
    $("outpaint-dimensions").textContent=w&&h ? (w+(sides?.left||0)+(sides?.right||0))+" × "+(h+(sides?.top||0)+(sides?.bottom||0))+" px" : "";
    $("outpaint-reset").hidden=!sides; $("runtime-expand-transparent").hidden=!sides;
    updateOverlapGuides(sides,w,h);
  }
  function resetOutpaint(refresh=true) {
    outpaintAnchor=null; previewStage.style.removeProperty("translate"); previewStage.style.removeProperty("scale");
    for (const side of outpaintSides) $("outpaint-"+side).value="0";
    if(refresh) { updatePreview(); saveDraft("edit"); }
  }
  function changeOutpaint(values) {
    const img=$("source-img"),w=hasDocumentCanvas()?compositionSize.width:img.naturalWidth,h=hasDocumentCanvas()?compositionSize.height:img.naturalHeight;
    const ew=w+Math.max(0,Math.round(values.left||0))+Math.max(0,Math.round(values.right||0)),eh=h+Math.max(0,Math.round(values.top||0))+Math.max(0,Math.round(values.bottom||0));
    if(w&&h&&!validPixelSize(ew,eh)){$("outpaint-dimensions").textContent=pixelLimitMessage(ew,eh,PIXEL_POLICY.modern,"Expanded canvas");return;}
    if(!outpaintAnchor){
      const r=previewStage.getBoundingClientRect(), v=readOutpaint()||{left:0,top:0,right:0,bottom:0};
      const w=hasDocumentCanvas()?compositionSize.width:$("source-img").naturalWidth;
      const k=r.width/(w+v.left+v.right);
      outpaintAnchor={x:r.left+v.left*k,y:r.top+v.top*k,k};
    }
    for(const side of outpaintSides) $("outpaint-"+side).value=String(Math.max(0,Math.round(values[side]||0)));
    updatePreview();
  }
  $("outpaint-reset").onclick=()=>resetOutpaint();
  $("runtime-expand-transparent").onclick=()=>{
    const sides=readOutpaint();
    if(!sides||!hasDocumentCanvas()||layerSwitchBlocked()||outpaintDrag)return;
    const size={width:compositionSize.width+sides.left+sides.right,height:compositionSize.height+sides.top+sides.bottom,manual:true};
    if(!validCompositionSize(size)){queueNotice(pixelLimitMessage(size.width,size.height,PIXEL_POLICY.modern,"Expanded canvas"));return;}
    documentCommands.commit("Expand transparent canvas",()=>{freezePlacements();
    for(const layer of compLayers().filter(l=>l.path)){
      layer.placement.x+=sides.left;
      layer.placement.y+=sides.top;
    }
    compositionSize=size;});
    resetOutpaint(false);editorMode="select";
    persistWorkspaceLayers();saveDraft("edit");syncLayerPanel();updatePreview();
    queueNotice("Canvas expanded. The new area is transparent.");
  };
  for (const handle of $("outpaint-overlay").querySelectorAll(".outpaint-handle")) {
    const sides=handle.dataset.side.split("-");
    handle.addEventListener("pointerdown",event=>{
      if(event.button!==0 || outpaintDrag) return;
      const src=$("source-img"), rect=$("preview-stage").getBoundingClientRect();
      if(!src.naturalWidth||!rect.width) return;
      const values=readOutpaint()||{left:0,top:0,right:0,bottom:0};
      outpaintDrag={id:event.pointerId,x:event.clientX,y:event.clientY,values,
        scale:((hasDocumentCanvas()?compositionSize.width:src.naturalWidth)+values.left+values.right)/rect.width};
      event.preventDefault();event.stopPropagation();handle.setPointerCapture(event.pointerId);handle.setAttribute("data-dragging","");
    });
    handle.addEventListener("pointermove",event=>{
      const drag=outpaintDrag;if(!drag||drag.id!==event.pointerId)return;
      const dx=(event.clientX-drag.x)*drag.scale,dy=(event.clientY-drag.y)*drag.scale;
      const v={...drag.values};
      for(const side of sides) v[side]+=({left:-dx,right:dx,top:-dy,bottom:dy})[side];
      changeOutpaint(v);
    });
    const finish=event=>{
      if(outpaintDrag?.id!==event.pointerId)return;
      outpaintDrag=null;handle.removeAttribute("data-dragging");saveDraft("edit");
    };
    for(const name of ["pointerup","pointercancel","lostpointercapture"]) handle.addEventListener(name,finish);
    handle.addEventListener("keydown",event=>{
      const directions={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"top",ArrowDown:"bottom"};
      const direction=directions[event.key];if(!direction)return;
      const opposite={left:"right",right:"left",top:"bottom",bottom:"top"};
      const side=sides.find(s=>s===direction||s===opposite[direction]);if(!side)return;
      event.preventDefault();
      const v=readOutpaint()||{left:0,top:0,right:0,bottom:0};
      v[side]+=(side===direction?1:-1)*(event.shiftKey?64:16);
      changeOutpaint(v);saveDraft("edit");
    });
  }
  $("source-img").addEventListener("load",updateOutpaintDimensions);
  $("run-btn").onclick = async () => {
    const projectId=currentRenderProjectId();
    if(editorPending&&!await finishLocalEditor())return;if(editorLayer()?.locked&&!aiCanvasTarget()){queueNotice("Unlock the layer first.");return;}
    if(waitingMaskEdits || drawingPointer!==null || samBusy || preparing("edit") || !$("image-count").reportValidity()) return;
    if(layerMaskMode&&!commitCompositionMask())return;
    if(pendingLayerEdit(selectedLayerId)||bgBusy||bgCorrection||editorCommitting){queueNotice("Finish the current layer operation first.");return;}
    const stageImage = $("result-img");
    const imageInView = !stageImage.hidden && stageImage.getClientRects().length ? docState.result : null;
    const revision=currentLayerRevision();
    if(workspaceReady){
      if(!revision){queueNotice("Select an image layer first.");return;}
      if(imageInView&&imageInView.historyId&&!(workingCanvas?.source===revision&&workingCanvas.historyId===imageInView.historyId&&workingCanvas.filename===imageInView.filename)){
        queueNotice("Apply or discard the displayed result before editing the current layer.");return;
      }
    }else if(imageInView&&!workflowStatus.edit.rendering&&imageInView.historyId&&!imageInView.inputPath){
      if(!await promoteWorkingCanvas(imageInView))return;
    }
    if (!revision && !state.sourcePath && !imageInView) { queueNotice("Upload a source image first."); return; }
    syncRequestRefs();
    if(requestLayerIds().length>4){queueNotice("FIBO supports at most four input images including the canvas. Remove a reference.");return;}
    const request = {
      project_id: projectId,
      source: workspaceReady?revision:state.sourcePath,
      layer_token: selectedLayerId,
      instruction: readInstruction(),

      vgl_writer: studioPromptProcessing(),
      ref2: state.refPaths[2], ref3: state.refPaths[3], ref4: state.refPaths[4],
      mask: null, mask_revision: maskRevision, mask_feather: hasMask ? Number($("mask-feather").value) : 0,
      seed: 42,
      randomize: true,

      image_count: 1,

    };
    const expansion=readOutpaint(),canvasTarget=aiCanvasTarget()&&(!simpleCanvas()||!!editorLayer()?.cropRecipe);
    if (expansion) {
      if (Object.values(state.refPaths).some(Boolean)) {queueNotice("Outpainting needs one source without references."); return;}
      request.mask_feather=0;
      request.outpaint=expansion;
      request.outpaint_overlap=readOverlap();
    }
    if (!request.instruction && !expansion) { queueNotice("Describe the edit."); return; }
    if(state.brushOn)exitSelectionTool();
    const count = 1 + Object.values(state.refPaths).filter(Boolean).length;
    if (promptEditor.querySelector(".image-tag.missing") ||
        [...request.instruction.matchAll(/<image_([0-9]+)>/g)].some(([, n]) => Number(n) < 1 || Number(n) > count)) {
      queueNotice("Remove the missing image tag or upload its image again.");
      return;
    }
    const recentInstruction=serializePrompt(promptEditor,true);
    const original = docState.result?.request;
    const reusableMask = !expansion && hasMask && original?.mask_revision === maskRevision ? original.mask : null;
    request.mask = reusableMask || null;
    const croppedLayer=editorLayer()?.cropRecipe?editorLayer():null;
    const repeat = !canvasTarget&&!croppedLayer&&!referencedLayerIds().some(id=>layerById(id)?.cropRecipe)&&(!hasMask||reusableMask)?matchingBatch("edit",request):null;
    if (repeat) request.append_to = repeat;

    const canvasSnapshot=canvasTarget?captureCompositionInput():null;
    const canvasLayers=canvasSnapshot?visibleSnapshotLayers(canvasSnapshot):[];
    const editMask=editorLayer()?.maskDisabled?null:currentPendingMask(editorLayer());
    const masksToSave=canvasTarget?capturedCompositionMasks(canvasLayers):(editMask?[editMask]:[]);
    const selectionRaster=!canvasTarget&&!expansion&&!repeat&&!reusableMask?captureSelectionRaster():null;
    let waiting=false,preparingEdit=false;
    try {
      if(masksToSave.length){
        waiting=true;waitingMaskEdits++;queueNotice("AI edit is waiting for its layer mask.");
        await Promise.all(masksToSave.map(requireLayerMaskSave));
        waitingMaskEdits--;waiting=false;
      }
      preparingInputs.add("edit");preparingEdit=true;renderStatus();
      if(canvasTarget){if(!validCompositionSize(canvasSnapshot.canvas)||!canvasLayers.length)throw Error("Show at least one image layer.");const size=canvasSnapshot.canvas;request.canvas_edit={anchor:revision,width:size.width,height:size.height,visible:canvasLayers.map(l=>l.id)};const blob=await compositionBlob(canvasSnapshot);request.source=await uploadFile(new File([blob],"canvas-input.png",{type:"image/png"}),true);request.mask=null;}
      else if (!request.source) {
        const file = await readResultFile(imageInView);
        request.source = await uploadFile(file,true);
        if (!state.sourcePath) setUploadedImage("source", request.source, URL.createObjectURL(file));
      } else if (!repeat) {
        if(croppedLayer){request.layer_source=revision;request.source=await materializeLayerInput(croppedLayer,revision);}
        for(const [i,id] of referencedLayerIds().entries()){
          const ref=layerById(id);if(ref?.cropRecipe)request["ref"+(i+2)]=await materializeLayerInput(ref,ref.path);
        }
        request.mask = reusableMask||await uploadSelectionRaster(selectionRaster);
      }
      await enqueueRender("edit", request);
      rememberEdit(recentInstruction);
    } catch (error) {
      queueNotice(error.message);
    } finally {
      if(waiting)waitingMaskEdits--;
      if(preparingEdit)preparingInputs.delete("edit");
      renderStatus();
    }
  };

  const draftFields = {
    edit: ["seed", "randomize", "steps", "image-count", ...outpaintSides.map(side=>"outpaint-"+side), ...outpaintSides.map(side=>"overlap-"+side), "overlap-mode"],
    generate: ["generation-prompt",
      "generation-seed", "generation-randomize", "generation-steps", "generation-image-count"],
  };
  const draftFieldIds = new Set([...Object.values(draftFields).flat(),
    "instruction", "generation-aspect", "generation-width", "generation-height"]);
  const renderStorageKey = "fibo-studio-active-render";
  let restoringDrafts = true;

  function readSession(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
  }

  function writeSession(key, value) {
    try {
      if (value === null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  const queueStorageKey = "fibo-studio-render-queue";
  // Per-job durable identity keys; no prompts, tokens, media or replay bodies.
  const receiptPrefix = "fibo-studio-render-receipt-v1:";
  const receiptModes = ["generate","edit","background","upscale"];
  const validQueueJob = job => Boolean(job && /^[a-f0-9]{32}$/.test(job.id) &&
    Object.hasOwn(draftFields, job.mode) && job.request && !job.recoveryOnly);
  function rememberReceipt(job){
    const count=Number(job.request.image_count)||1;
    const receipt={id:job.id,mode:job.mode,count:Math.max(1,Math.min(32,count))};
    try{localStorage.setItem(receiptPrefix+job.id,JSON.stringify(receipt));}
    catch{throw Error("Studio could not save the render receipt. No render was submitted.");}
  }
  function readReceipts(){
    const list=[];
    try{
      for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(!key?.startsWith(receiptPrefix))continue;
        let value;try{value=JSON.parse(localStorage.getItem(key));}catch{continue;}
        if(!value||!receiptModes.includes(value.mode)||!/^[a-f0-9]{32}$/.test(value.id)||key!==receiptPrefix+value.id)continue;
        list.push({id:value.id,mode:value.mode,recoveryOnly:true,request:{image_count:Math.max(1,Math.min(32,Number(value.count)||1))}});
      }
    }catch{}
    return list;
  }
  const savedQueue = readSession(queueStorageKey);
  const legacyJob = readSession(renderStorageKey);
  const queueJobs = Array.isArray(savedQueue) ? savedQueue.filter(validQueueJob) : [];
  if (validQueueJob(legacyJob) && !queueJobs.some(job => job.id === legacyJob.id)) queueJobs.unshift(legacyJob);
  for(const receipt of readReceipts())if(!queueJobs.some(job=>job.id===receipt.id))queueJobs.push(receipt);
  writeSession(renderStorageKey, null);
  let serverQueue = [];
  let queueViewKey = "";
  let noticeTimer;
  const cancellingJobs = new Set();

  function saveQueue() {
    writeSession(queueStorageKey, queueJobs.filter(validQueueJob));
  }

  function queueNotice(message) {
    const notice = $("queue-notice");
    const menuMessage = $("queue-menu-message");
    const target = $("queue-menu").matches(":popover-open") ? menuMessage : notice;
    notice.hidden = menuMessage.hidden = true;
    target.textContent = message;
    target.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { target.hidden = true; }, 4800);
  }

  function queueEntry(id) {
    return serverQueue.find(job => job.id === id);
  }

  function drawQueue() {
    const pending = queueJobs.filter(job => queueEntry(job.id)?.state === "pending" && !cancellingJobs.has(job.id));
    if(workspaceReady){syncLayerPanel();syncOperationFeedback();}
    const count = new Set([...serverQueue.map(job => job.id), ...queueJobs.map(job => job.id)]).size;
    $("queue-menu-count").hidden = count === 0;
    $("queue-menu-count").textContent = count;
    const quantity = count + (count === 1 ? " job" : " jobs");
    $("open-queue").setAttribute("aria-label", count ? "Render queue menu, " + quantity : "Render queue menu");
    const historyTile = $("history-queue-tile");
    const rendering = serverQueue.some(entry => entry.state === "running");
    historyTile.hidden = count === 0;
    historyTile.classList.toggle("is-running", rendering);
    const status = rendering ? "Rendering" : "Queued";
    $("history-queue-status").textContent = status;
    $("history-queue-count").textContent = quantity + " in queue";
    historyTile.setAttribute("aria-label", status + ", " + quantity + " in queue. Open Queue");
    $("clear-menu-pending").hidden = pending.length === 0;
    const empty = $("queue-menu-empty");
    empty.hidden = queueJobs.length > 0;
    const feedbackTitle=serverQueue.length?"Other Studio jobs are in the queue.":"No renders queued.";
    if(!empty.hidden&&empty.dataset.title!==feedbackTitle){
      empty.dataset.title=feedbackTitle;
      StudioReact.feedback(empty,{compact:true,title:feedbackTitle,hint:serverQueue.length?"Jobs started outside this view do not appear here.":"New renders will appear here."});
    }
    const viewKey = JSON.stringify(queueJobs.map(job => [job.id, queueEntry(job.id), serverQueue.findIndex(entry => entry.id === job.id), cancellingJobs.has(job.id)]));
    if (queueViewKey === viewKey) return;
    queueViewKey = viewKey;
    const list = $("queue-menu-list");
    const focusedId = list.contains(document.activeElement) ? document.activeElement.dataset.queueJob : null;
    StudioReact.queue(list,{entries:queueJobs.map(job=>{
      const entry=queueEntry(job.id);
      const mode=({edit:"Image edit",generate:"Text to image",background:"Remove background",upscale:"Upscale"})[job.mode],title=job.request.instruction||mode;
      const running=entry?.state==="running",stopping=entry?.cancelling||cancellingJobs.has(job.id);
      const position=serverQueue.filter(item=>item.state==="pending").indexOf(entry)+1,count=job.request.image_count;
      const progress=stopping?"Cancelling…":running?"Rendering "+entry.completed+"/"+count:position?"Pending #"+position:"Checking status…";
      return {id:job.id,title,mode,progress,tile:running?entry.completed+"/"+count:"Queued",running:!!running&&!stopping,
        action:running?"Cancel":"Remove",disabled:!entry||!!stopping};
    }),onCancel(id){
      const job=queueJobs.find(job=>job.id===id),entry=queueEntry(id);
      if(job&&entry&&!entry.cancelling&&!cancellingJobs.has(id))void cancelQueueJobs([job],entry.state!=="running");
    }});
    if (focusedId) {
      const next = [...list.querySelectorAll("button")].find(button => button.dataset.queueJob === focusedId && !button.disabled);
      (next ?? list.querySelector("button:not(:disabled)") ?? $("queue-menu-close")).focus({ preventScroll: true });
    }
  }

  let queueRefresh;
  function refreshQueue() {
    if (queueRefresh) return queueRefresh;
    queueRefresh = (async () => {
      try {
        const response = await fetch("/local/queue", { cache: "no-store", signal: AbortSignal.timeout(4000) });
        if (response.ok) {
          const next=(await response.json()).jobs;
          if(Array.isArray(next)&&JSON.stringify(next)!==JSON.stringify(serverQueue)){
            serverQueue=next;drawQueue();syncCancelButtons();
          }
        }
      } catch {}
      finally { queueRefresh = null; }
    })();
    return queueRefresh;
  }

  async function cancelQueueJobs(jobs, pendingOnly) {
    for (const job of jobs) cancellingJobs.add(job.id);
    drawQueue();
    const outcomes = await Promise.allSettled(jobs.map(async job => {
      const suffix = pendingOnly ? "?pending_only=1" : "";
      const response = await fetch("/local/cancel/" + job.id + suffix, { method: "POST", signal: AbortSignal.timeout(5000) });
      if (!response.ok && response.status !== 404) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "Could not remove the render.");
      }
      if (pendingOnly && (await response.json().catch(() => ({}))).cancelled && activeRender?.id !== job.id) {
        forgetActiveRender(job);
      }
    }));
    for (const job of jobs) cancellingJobs.delete(job.id);
    const error = outcomes.find(outcome => outcome.status === "rejected");
    if (error) queueNotice(error.reason.message);
    await refreshQueue();
  }

  $("clear-menu-pending").onclick = () => {
    const pending = queueJobs.filter(job => queueEntry(job.id)?.state === "pending" && !cancellingJobs.has(job.id));
    if(workspaceReady){syncLayerPanel();syncOperationFeedback();}
    if (pending.length) void cancelQueueJobs(pending, true);
  };
  $("queue-menu").addEventListener("toggle", event => {
    if (event.newState === "open") void refreshQueue();
  });

  function currentRenderProjectId(){return activeProject?.id??null;}
  function isRenderProjectCurrent(request){return !Object.hasOwn(request,"project_id")||request.project_id===currentRenderProjectId();}
  async function enqueueRender(mode, request) {
    if(!isRenderProjectCurrent(request))throw Error("Project changed before rendering. Retry in the intended project.");
    if(mode==="edit"&&workspaceReady){
      const expected=request.canvas_edit?.anchor||request.layer_source||request.source;if(request.layer_token!==selectedLayerId||layerById(request.layer_token)?.path!==expected||state.sourcePath!==expected)throw Error("Layer revision changed before rendering. Retry the edit.");
      if(pendingLayerEdit(request.layer_token))throw Error("Finish the current layer operation first.");
    }
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    const job = { id, mode, request };
    const waiting = queueJobs.length > 0 || serverQueue.length > 0;
    saveDraft(mode);
    rememberReceipt(job);
    queueJobs.push(job);
    saveQueue();
    drawQueue();
    const {first_layer:_firstLayer,...renderRequest}=request;
    const acknowledged=await submitRenderReceipt(job,"/local/"+mode,{...renderRequest,preview_id:id});
    if (acknowledged&&waiting) queueNotice("Added to the render queue.");
    void refreshQueue();
    startNextRender();
  }

  async function submitRenderReceipt(job,path,body){
    let response;
    try{
      response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...body,job_id:job.id,enqueue:true}),signal:AbortSignal.timeout(7000)});
    }catch{
      queueNotice("Checking whether Studio received the render…");
      return false;
    }
    if(response.status===202)return true;
    // Duplicate ID or server failure can follow admission; never POST again.
    if(!response.ok){
      const payload=await response.json().catch(()=>({}));
      if((response.status===409&&payload.error==="This render ID has already been submitted.")||response.status>=500){
        job.admissionError=payload.error;
        queueNotice("Checking whether Studio received the render…");
        return false;
      }
      forgetActiveRender(job);
      throw Error(payload.error||"Studio could not queue the render.");
    }
    return false;
  }

  function forgetActiveRender({ id }) {
    try{localStorage.removeItem(receiptPrefix+id);}catch{}
    const index = queueJobs.findIndex(job => job.id === id);
    if (index !== -1) {
      queueJobs.splice(index, 1);
      serverQueue = serverQueue.filter(job => job.id !== id);
      saveQueue();
      drawQueue();
      // The terminal receipt has released its queue ownership. Refresh stage
      // and controls together, after removal, so no finished job blocks them.
      renderStatus();
    }
  }

  let followingQueue = false;

  function startNextRender() {
    const next=queueJobs.find(job=>!job.toolLocal);
    if (followingQueue || !next) return;
    followingQueue = true;
    const recover=next.recoveryOnly?recoverReceipt:recoverRender;
    void recover(next, historyReady).then(completed => {
      followingQueue = false;
      if (completed) startNextRender();
      else setTimeout(startNextRender, 3000);
    });
  }

  const workspaceKey = "fibo-studio-workspace";
  const maskDraftKey = "fibo-studio-mask-draft";
  const workspace = readSession(workspaceKey);
  let workspacePending = Boolean(workspace);
  let revealingRestoredStage = false;
  let restoreLiveView = workspace?.live ?? null;

  function imageLocation(image) {
    if (!image) return null;
    const uri = /^\/local\/history\/[0-9a-f]{32}\/image\/\d+$/.test(image.uri) ? image.uri : undefined;
    return { historyId: image.historyId, filename: image.filename, inputPath: image.inputPath, mode: image.mode,
      uri, seed: image.seed, sourcePath: image.sourcePath };
  }

  function locatedImage(location, images) {
    if (!location) return null;
    const input = draftUploadUrl(location.inputPath);
    if (input) return { uri: input, ...location };
    const result = images.find(image =>
      image.historyId === location.historyId && image.filename === location.filename
    );
    if (result) return result;
    // A previous chat turn can refer to a run beyond the eight cards in History.
    if (location.uri && !images.some(image => image.historyId === location.historyId)) return location;
    return null;
  }

  function saveWorkspace() {
    if (workspacePending||projectOpening) return;
    writeSession(maskDraftKey, null);
    saveDraft(activeMode);
    const panel = document.querySelector("[popover]:popover-open");
    const dialog = document.querySelector("dialog[open]");
    const rendering = workflowStatus[activeMode].rendering && activeRender;
    writeSession(workspaceKey, {
      mode: activeMode,
      result: imageLocation(docState.result),

      panel: panel?.id,
      dialog: dialog?.id,
      split: splitOn ? Number(divider.getAttribute("aria-valuenow")) : null,
      scroll: {
        controls: $(activeMode + "-inputs").querySelector(".sidebar-scroll").scrollTop,
        history: historyStrip.scrollTop,
        panel: panel?.scrollTop ?? 0,
      },
      live: rendering ? { id: activeRender.id, caption: workflowStatus[activeMode].text,
        inspecting: activeRender.inspecting, result: imageLocation(docState.result) } : null,
    });
    saveMaskDraft();
  }

  function saveMaskDraft() {
    if(layerMaskMode||bgCorrection)return;
    if (!state.sourcePath || (!maskActions.length && !state.brushOn)) {
      writeSession(maskDraftKey, null);
      return;
    }
    try {
      const actions = maskActions.map(action => action.type === "region"
        ? { type: action.type, replace:Boolean(action.replace), image: action.image instanceof HTMLImageElement ? action.image.src : action.image.toDataURL() }
        : action);
      writeSession(maskDraftKey, {
        source: state.sourcePath, layerId:selectedLayerId, actions, step: maskStep, revision: maskRevision,
        brushing: state.brushOn, reviewing: reviewingMask, zoom: maskZoom, pan: maskPan,
        tool: maskTool, square: squareBrush,
        sliders: ["size", "tolerance", "overlay", "feather"].map(name => [name, $("mask-" + name).value]),
      });
    } catch {
      writeSession(maskDraftKey, null);
    }
  }

  async function restoreMaskDraft() {
    const mask = readSession(maskDraftKey);
    if (!mask || mask.source !== state.sourcePath || mask.layerId&&mask.layerId!==selectedLayerId || !Array.isArray(mask.actions)) return;
    const actions = await Promise.all(mask.actions.map(async action => {
      if (action.type !== "region") return action;
      const image = new Image();
      image.src = action.image;
      await image.decode();
      return { type: action.type, image, replace:Boolean(action.replace) };
    })).catch(() => null);
    if (!actions || mask.source !== state.sourcePath) return;
    maskActions = actions;
    maskStep = mask.step;
    maskZoom = mask.zoom;
    maskPan = mask.pan;
    reviewingMask = mask.reviewing;
    maskTools.find(button => button.dataset.maskTool === mask.tool)?.click();
    if (typeof mask.square === "boolean" && squareBrush !== mask.square) $("mask-shape").click();
    for (const [name, value] of mask.sliders ?? []) {
      const slider = $("mask-" + name);
      if (!slider) continue;
      slider.value = value;
      slider.dispatchEvent(new Event("input"));
    }
    setMaskMode(Boolean(mask.brushing));
    syncMask();
    maskRevision = mask.revision;
  }

  function saveDraft(mode) {
    if (restoringDrafts) return;
    const fields = Object.fromEntries(draftFields[mode].map(id => {
      const input = $(id);
      return [id, id==="generation-prompt" ? serializePrompt(generationPrompt) : input.type === "checkbox" ? input.checked : input.value];
    }));
    const draft = mode === "edit"
      ? { fields, instruction: readInstruction(), stableInstruction:workspaceReady?serializePrompt(promptEditor,true):null, layerNames:{...layerNames}, source: state.sourcePath, refs: state.refPaths, workingCanvas }
      : { fields, aspect: aspectControl.value,
          custom: aspectControl.value === "custom" ? [widthControl.value, heightControl.value] : customDimensions,
          lastSizePreset };
    if(workspaceReady&&!switchingLayers){
      if(mode==="generate"&&activeMode==="generate"&&emptyLayer)emptyLayer.draft={...draft,width:widthControl.value,height:heightControl.value};
      if(mode==="edit"&&activeMode==="edit"){
        const layer=layerById(selectedLayerId);if(layer?.path&&state.sourcePath===layer.path)layer.working=workingCanvas;
      }
      persistWorkspaceLayers();
    }
    writeSession("fibo-studio-draft-" + mode, draft);
  }

  function draftUploadUrl(name) {
    return typeof name === "string" && /^[a-f0-9]{32}\.png$/.test(name) ? "/local/upload/" + name : null;
  }

  function restoreDrafts() {
    for (const mode of Object.keys(draftFields)) {
      const draft = readSession("fibo-studio-draft-" + mode);
      if (!draft?.fields) continue;
      if (mode === "edit") {
        for(const key of inputTiles.keys())if(typeof draft.layerNames?.[key]==="string"&&draft.layerNames[key].trim())layerNames[key]=draft.layerNames[key];
        for (const target of inputTiles.keys()) {
          const name = target === "source" ? draft.source : draft.refs?.[target];
          const url = draftUploadUrl(name);
          if (url) setUploadedImage(target, name, url);
        }
        if (typeof draft.instruction === "string") restoreNamedPrompt(promptEditor,draft.instruction);
        if (draft.workingCanvas?.source===state.sourcePath) workingCanvas=draft.workingCanvas;
      } else {
        // Legacy inspiration uploads remain on disk; generation is prompt-only now.
        if (Array.isArray(draft.custom)) customDimensions = draft.custom;
        if (Array.from(aspectControl.options).some(option => option.value === draft.lastSizePreset && option.value !== "image")) {
          lastSizePreset = draft.lastSizePreset;
        }
        if (Array.from(aspectControl.options).some(option => !option.disabled && option.value === draft.aspect)) {
          aspectControl.value = draft.aspect;
          aspectControl.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      for (const id of draftFields[mode]) {
        const input = $(id);
        const value = draft.fields[id];
        if(id==="generation-prompt")restoreNamedPrompt(generationPrompt,String(value||"").replace(/<image_\d+>/g,""));
        else if (input.type === "checkbox" && typeof value === "boolean") input.checked = value;
        else if (imageCountIds.includes(id)) setImageCount(id, value ?? 1);
        else if (typeof value === "string") input.value = value;
      }
      if(mode==="edit") { updateOutpaintDimensions(); updatePreview(); }
      $(mode === "edit" ? "steps" : "generation-steps").dispatchEvent(new Event("input"));
    }
  }

  async function revealRestoredStage() {
    const root = document.documentElement;
    if (revealingRestoredStage || !root.hasAttribute("data-stage-restoring")) return;
    revealingRestoredStage = true;
    const images = Array.from(previewStage.querySelectorAll(
      ":scope > img:not([hidden]), #split-wrap:not([hidden]) img"
    )).filter(image => image.getAttribute("src"));
    if (images.length) {
      let decodeDeadline;
      await Promise.race([
        Promise.allSettled(images.map(image => image.decode())),
        new Promise(resolve => { decodeDeadline = setTimeout(resolve, 1200); }),
      ]);
      clearTimeout(decodeDeadline);
    }
    delete root.dataset.stageRestoring;
    root.dataset.stageRestored = "";
    setTimeout(() => { delete root.dataset.stageRestored; }, 150);
  }

  function restoreWorkspace() {
    if (!workspace) {
      if(workingCanvas) {
        const match=docState.history.flatMap(r=>r.batch??[r]).find(r=>r.filename===workingCanvas.filename && r.historyId===workingCanvas.historyId);
        if(match)showResultImage(match);
      }
      return;
    }
    const images = docState.history.flatMap(result => result.batch ?? [result]);
    const current=workingCanvas && activeMode==="edit" ? images.find(r=>r.filename===workingCanvas.filename && r.historyId===workingCanvas.historyId):null;
    const selected = current || locatedImage(workspace.result, images);
    if (selected) showResultImage(selected);
    if (workspace.split !== null && workspace.split !== undefined && !$("split-toggle").hidden) {
      setSplitView(true);
      positionSplit(workspace.split);
    }

    const dialog = workspace.dialog;
    if (dialog === "shortcut-dialog") $("shortcut-dialog").showModal();

    const panelId = workspace.panel === "render-queue" ? "queue-menu" : workspace.panel;
    const allowedPanels = ["studio-history", "queue-menu", "aspect-menu"];
    const panel = allowedPanels.includes(panelId) ? $(panelId) : null;
    if (panel?.hasAttribute("popover")) panel.showPopover();
    const scroll = workspace.scroll;
    if (!scroll) return;
    const restoreScroll = () => {
      $(activeMode + "-inputs").querySelector(".sidebar-scroll").scrollTop = scroll.controls;
      historyStrip.scrollTop = scroll.history;
      if (panel) panel.scrollTop = scroll.panel;
      updateHistoryOverflow();
    };
    restoreScroll();
    requestAnimationFrame(restoreScroll);
  }

  // Reopened tabs recover to History, not an unrelated layer or unapproved preview.
  async function pollReceipt(id){
    let missing=0,failures=0;
    for(;;){
      try{
        const response=await fetch("/local/render/"+id,{cache:"no-store",signal:AbortSignal.timeout(5000)});
        if(response.status===404){
          if(++missing>=6)return {absent:true};
        }else{
          if(!response.ok)throw Error("Render status unavailable.");
          const payload=await response.json();missing=0;
          if(payload.finished)return payload;
        }
        failures=0;
      }catch{
        missing=0;
        if(++failures>=8){queueNotice("Render status is temporarily unavailable. Still checking…");failures=0;}
      }
      await new Promise(resolve=>setTimeout(resolve,900));
    }
  }
  async function recoverReceipt(job,ready){
    try{
      await ready;
      const payload=await pollReceipt(job.id);
      if(payload.absent){
        queueNotice("No record for the previous render. Check History before retrying.");
      }else{
        await loadSavedHistory();
        // Merge saved references, including results beyond the recent History list.
        const groups=new Map();
        for(const image of payload.images||[]){
          if(!image.history_id||!/^\/local\/history\/[0-9a-f]{32}\/image\/\d+$/.test(image.image_data))continue;
          if(!groups.has(image.history_id))groups.set(image.history_id,[]);
          groups.get(image.history_id).push(image);
        }
        for(const [id,images] of groups){
          const cover=docState.history.find(item=>item.historyId===id);
          const prior=cover?.batch??(cover?[cover]:[]);
          const results=[...prior];
          for(const image of images)if(!results.some(item=>item.uri.split("?")[0]===image.image_data))results.push({...createRenderResult(image,job.mode,{}),request:null});
          if(results.length){
            if(results.length>1)for(const item of results)item.batch=results;
            docState.history=[results[0],...docState.history.filter(item=>item.historyId!==id)];
          }
        }
        renderHistory();
        const count=[...groups.values()].reduce((n,items)=>n+items.length,0),failed=(payload.errors||[]).length;
        const saved=count?" "+count+" result"+(count===1?"":"s")+" saved in History.":"";
        const message=payload.cancelled?"Render cancelled."+saved:payload.error||payload.batch_error?(payload.error||payload.batch_error)+saved:payload.history_error?"Images finished, but Studio could not save all results to History."+saved:failed?"Render partially completed."+saved+" "+failed+" failed.":count?"Render recovered."+saved:"Render finished; no saved results are available.";
        queueNotice(message);
      }
      forgetActiveRender(job);
      return true;
    }catch{
      queueNotice("Render recovery is temporarily unavailable. Still checking…");
      return false;
    }
  }

  async function recoverRender(saved, historyReady) {
    const { mode, id, request } = saved;
    const report = mode === "edit" ? setStatus : generationStatus;
    const savedView = restoreLiveView?.id === id ? restoreLiveView : null;
    const job = { ...saved, recovering: true, submitted: true, controller: new AbortController(),
      batch: [], visibleBatch: [], inspecting: false };
    activeRender = job;
    syncCancelButtons();
    let preview = null;
    let missing = 0;
    let failures = 0;
    let terminalSeen = false;
    try {
      await historyReady;
      const keepLiveView = savedView && mode === activeMode;
      if (keepLiveView) {
        job.inspecting = savedView.inspecting && Boolean(locatedImage(savedView.result, [docState.result].filter(Boolean)));
        report(savedView.caption || "Preparing the render…", true);
      } else {
        void revealRestoredStage();
      }
      for (;;) {
        let payload;
        try {
          const response = await fetch("/local/render/" + id, { cache: "no-store", signal: AbortSignal.timeout(5000) });
          if (response.status === 404) {
            if (++missing >= 6) {
              forgetActiveRender(job);
              throw new Error(saved.admissionError||"No record for the previous render. Check History before retrying.");
            }
          } else {
            if (!response.ok) throw new Error("Render status unavailable.");
            payload = await response.json();
            missing = 0;
          }
          failures = 0;
        } catch (error) {
          if (missing >= 6) throw error;
          missing = 0;
          if (++failures >= 8) {
            if (!savedView) queueNotice("Render status is temporarily unavailable.");
            failures = 0;
          }
        }

        if (payload) {
          if (!preview && !payload.finished && payload.state !== "pending") {
            report(savedView?.caption || "Preparing the render…", true);
            preview = openRenderPreview(job).catch(() => null);
          }
          if (payload.cancelling && !job.cancelling) {
            job.cancelling = true;
            syncCancelButtons();
            if (job.mode === activeMode && workflowStatus[job.mode].rendering) setRenderCaption("Cancelling…");
          }
          if (payload.images.length > job.batch.length) {
            for (const image of payload.images.slice(job.batch.length)) {
              job.batch.push(createRenderResult(image, mode, request));
            }
            job.visibleBatch = [...previousBatch(request, job.batch), ...job.batch];
            if (restoreLiveView === savedView && savedView?.inspecting && mode === activeMode) {
              const selected = locatedImage(savedView.result, job.visibleBatch);
              if (selected) {
                job.inspecting = true;
                showResultImage(selected);
                restoreLiveView = null;
              }
            }
            updatePreview();
          }
          if (payload.finished) {
            terminalSeen = true;
            if (restoreLiveView === savedView) restoreLiveView = null;
            if (!payload.images.length && !payload.cancelled) {
              forgetActiveRender(job);
              throw new Error(payload.error||payload.batch_error||(payload.history_error?"Images finished, but Studio could not save this run to History.":"Render finished without saved results."));
            }
            if (mode === activeMode) saveDraft(mode);
            activeRender = null;
            syncCancelButtons();
            if(payload.error){
              await loadSavedHistory();
              report(payload.error);
              queueNotice("Render did not complete successfully. Finished images are in History.");
            }else await showRenderBatch({ ...payload, streamedResults: job.batch }, mode, request);
            forgetActiveRender(job);
            if (keepLiveView) void revealRestoredStage();
            return true;
          }
        }
        if (keepLiveView) void revealRestoredStage();
        await new Promise(resolve => setTimeout(resolve, 900));
      }
    } catch (error) {
      activeRender = null;
      syncCancelButtons();
      report(error.message);
      queueNotice(error.message);
      if(terminalSeen&&queueJobs.some(item=>item.id===id)){
        saved.recoveryOnly=true;saveQueue();
      }
      if (savedView) void revealRestoredStage();
      return !queueJobs.some(item => item.id === id);
    } finally {
      job.controller.abort();
      (await preview)?.close();
    }
  }

  const projectCleanKey="fibo-project-clean-v1";
  let lastLayerEdit=null,recoveredProjectDraft=false;
  let projectOpening=false,projectBusy=false,activeProject=readSession("fibo-active-project-v1");
  if(!activeProject||!(/^[a-f0-9]{32}$/.test(activeProject.id))||!Number.isInteger(activeProject.revision))activeProject=null;
  function readProjectState(){
    return {workspace:workspaceSnapshot(),edit:readSession("fibo-studio-draft-edit"),generate:readSession("fibo-studio-draft-generate"),mode:activeMode};
  }
  function projectState(){
    saveDraft(activeMode);
    return readProjectState();
  }
  // Selection, editor navigation and Undo history are not unsaved document edits.
  function projectFingerprint(s){
    const layers=(s.workspace?.layers||[]).map(l=>{
      const {undoRevisions,redoRevisions,working,width,height,transparent,...content}=l;return content;
    });
    const canonical=(value)=>Array.isArray(value)?value.map(canonical):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
    return JSON.stringify(canonical({layers,canvas:s.workspace?.canvas||null,
      edit:s.edit?.stableInstruction??s.edit?.instruction??"", settings:s.edit?.fields||null}));
  }
  function rememberProjectSave(snapshot){
    if(activeProject)writeSession(projectCleanKey,{id:activeProject.id,revision:activeProject.revision,fingerprint:projectFingerprint(snapshot)});
    recoveredProjectDraft=false;
  }
  function hasProjectChanges(snapshot=null){
    if(!workspaceLayers.length&&!readInstruction().trim()&&!serializePrompt(generationPrompt).trim()&&!activeProject)return false;
    const saved=readSession(projectCleanKey);
    return !saved||saved.pending||saved.id!==activeProject?.id||saved.revision!==activeProject?.revision||saved.fingerprint!==projectFingerprint(snapshot||projectState());
  }
  function syncProjectSaveState(){
    const maskUnsaved=workspaceReady&&hasPendingLayerMask(),maskFailed=maskUnsaved&&workspaceLayers.some(l=>currentPendingMask(l)?.error);
    const dirty=workspaceReady&&!projectOpening&&activeProject&&hasProjectChanges(readProjectState());
    $("project-current-state").textContent=projectBusy?"Working…":maskUnsaved?(maskFailed?"Mask unsaved":"Saving mask…"):!activeProject?"Draft":dirty?(recoveredProjectDraft?"Recovered · Unsaved":"Unsaved"):"Project";
  }
  function syncProjectBar(){
    $("project-current-name").textContent=activeProject?.name||"Unsaved workspace";
    $("project-current-name").title=$("project-current-name").textContent;
    syncProjectSaveState();
    $("project-current-state").toggleAttribute("data-active",!!activeProject);
    $("project-save").disabled=$("project-pause").disabled=projectBusy;
    $("project-new").disabled=$("project-start").disabled=$("project-workspace-more").disabled=projectBusy;
    syncProjectRevert();
  }
  function projectAllowed(){
    if(editorPending){queueNotice("The current edit is still being saved. Try again.");return false;}
    if(!workspaceReady||workspacePending||projectBusy||layerSwitchBlocked()||backgroundMode){queueNotice("Finish the current operation before saving or opening a project.");return false;}
    if(layerMaskMode||drawingPointer!==null||samBusy||readOutpaint()){queueNotice("Finish the current tool action before saving or opening a project.");return false;}
    return true;
  }
  async function projectRequest(path,options={}){
    const res=await fetch("/local/projects"+path,{...options,cache:"no-store",signal:AbortSignal.timeout(20000)});
    const data=await res.json();if(!res.ok)throw Error(data.error||data.message||"Project request failed ("+res.status+").");return data;
  }
  function projectFeedback(text){
    queueNotice(text);if(document.body.dataset.workspaceView==="home")$("library-project-status").textContent=text;
  }
  function projectActivate(record){
    activeProject={id:record.id,name:record.name,revision:record.revision};writeSession("fibo-active-project-v1",activeProject);syncProjectBar();
  }
  async function persistCurrentProject(copy=false){
    let title;
    if(!activeProject||copy){
      title=await assetDialog("Save project","Save the editable workspace, including layers, prompts and settings.",copy&&activeProject?activeProject.name+" copy":"Untitled project","Save");
      if(title===null)return false;
    }
    const project=activeProject,snapshot=structuredClone(projectState());
    const record=await persistEditorSnapshot({snapshot,project,title,request:projectRequest,json:assetJson,
      materialize:s=>materializeSnapshotMasks([...s.workspace.layers,...historyLayers(s.workspace.history.undo),...historyLayers(s.workspace.history.redo)])});
    if(project!==activeProject)throw Error("The saved snapshot belongs to a different project.");
    projectActivate(record);rememberProjectSave(snapshot);
    window.dispatchEvent(new Event("fibo-projects-changed"));projectFeedback(hasMask?"Project saved. The temporary selection stays in this workspace.":"Project saved.");
    return true;
  }
  async function saveCurrentProject(copy=false,pause=false){
    if(editorPending&&!await finishLocalEditor())return false;
    if(!projectAllowed())return false;
    projectBusy=true;syncProjectBar();
    try{
      if(!await persistCurrentProject(copy))return false;
      if(pause&&!hasProjectChanges())restoreProjectSnapshot(null,"home");
      else if(pause)projectFeedback("More changes were made during saving. Save again before closing.");
      return true;
    }catch(e){projectFeedback(e.message);return false;}
    finally{projectBusy=false;syncProjectBar();}
  }
  const emptyProjectSnapshot=()=>({workspace:{layers:[],selected:null,counter:0},edit:null,generate:null,mode:"edit"});
  function restoreProjectSnapshot(record,view="studio",draft=null){
    const s=record?.snapshot||draft||emptyProjectSnapshot();projectOpening=true;
    // Stop the outgoing pagehide handler overwriting the incoming snapshot.
    writeSession(layerInitialKey,null);
    writeSession(pendingMaskKey,null);writeSession("fibo-workspace-layers-v2",s.workspace);
    writeSession("fibo-studio-draft-edit",s.edit);writeSession("fibo-studio-draft-generate",s.generate);
    writeSession("fibo-studio-mode",s.mode);writeSession(workspaceKey,null);writeSession(maskDraftKey,null);
    writeSession("fibo-empty-layer",null);writeSession("fibo-library-state-v1",null);writeSession(localCropDraftKey,null);
    writeSession("fibo-screen-v1",{view,inspector:"layers",libraryTab:"projects"});
    if(record){projectActivate(record);writeSession(projectCleanKey,{id:record.id,revision:record.revision,pending:true});}
    else {activeProject=null;writeSession("fibo-active-project-v1",null);writeSession(projectCleanKey,null);}
    location.reload();
  }
  // Use the same canonical snapshot and reload path as opening a saved project.
  // Do not finish a pending crop/transform: Revert discards it, not commits it.
  function canRevertProject(){
    return workspaceReady&&!workspacePending&&!projectOpening&&!editorGesture&&
      !layerSwitchBlocked()&&!layerMaskOpening&&drawingPointer===null&&!samBusy;
  }
  function resettableLayer(layer){
    const {undoRevisions,redoRevisions,...state}=layer;
    return structuredClone(state);
  }
  // Compare persisted content, not differences between runtime and storage defaults.
  function historyValue(value){
    const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?
      Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
    return JSON.stringify(canonical(value));
  }
  function layerHistoryContent(layer){
    const {undoRevisions,redoRevisions,working,width,height,transparent,...content}=layer;
    content.opacity=layerOpacity(layer);
    content.visible=layer.visible!==false;
    content.blendMode=compositionBlendModes.has(layer.blendMode)?layer.blendMode:"source-over";
    content.cropRecipe=layer.cropRecipe||null;content.path=layer.path||null;content.placement=layer.placement||null;content.draft=layer.draft||null;
    for(const key of ["locked","positionLocked","flipX","flipY","pixelEdited","referenceOnly"])content[key]=!!layer[key];
    content.maskPath=layer.maskPath||null;
    for(const key of ["maskInvert","maskDisabled"])content[key]=!!content.maskPath&&!!layer[key];
    return content;
  }
  function compositionHistoryContent(snapshot){
    // Selection and the layer-name counter aren't document edits.
    return historyValue({layers:snapshot.layers.map(layerHistoryContent),canvas:snapshot.canvas||null});
  }
  function layerResetDraft(){
    return historyValue({tool:editorMode,editor:editorPending?.kind==="crop"?cropSnapshot(editorPending):editorPending,
      layerMask:layerMaskMode,brush:!!state.brushOn,maskStep,maskActions,feather:$("mask-feather").value});
  }
  function syncProjectRevert(){
    const layer=layerById(selectedLayerId),button=$("project-revert"),locked=!!layer?.locked;
    const lockedLabel="Unlock the layer to reset it";
    button.disabled=!layer||locked||projectBusy;
    button.setAttribute("aria-label",locked?lockedLabel:"Reset selected layer");
    if(locked)button.title=lockedLabel;
    else if(button.title===lockedLabel)button.removeAttribute("title");
  }
  function canResetSelectedLayer(layer){
    return layer&&layer===layerById(selectedLayerId)&&!layer.referenceOnly&&!layer.locked&&
      canRevertProject()&&!backgroundMode&&!readOutpaint()&&(!editorPending||editorPending.id===layer.id);
  }
  const editorHistory=createEditorHistory({historyValue,compositionHistoryContent});
  const documentCommands=createDocumentCommands({
    snapshot:compositionState,content:compositionHistoryContent,record:compositionRecord,
  });
  async function resetSelectedLayer(){
    const layer=layerById(selectedLayerId);
    if(!layer||projectBusy)return;
    if(!canResetSelectedLayer(layer)){
      queueNotice(layer.locked?"Unlock the layer before resetting it.":"Finish the current tool action before resetting the layer.");
      return;
    }
    const project=activeProject, before=historyValue(layerHistoryContent(layer)),draft=layerResetDraft();
    const toolOpen=!!(editorPending||layerMaskMode||state.brushOn||hasMask);
    const originalCanvas=historyValue(compositionSize);
    let target=readSession(layerInitialKey)?.[layer.id];
    layerResetPending=true;projectBusy=true;syncProjectBar();updatePreview();syncLayerRevisionButtons();
    try{
      if(project){
        const record=await projectRequest("/"+project.id+"/studio");
        if(record?.id!==project.id||record.revision!==project.revision||!Array.isArray(record.snapshot?.workspace?.layers)){
          throw Error("The saved project changed. Reopen it before resetting a layer.");
        }
        const saved=record.snapshot.workspace.layers.find(l=>l.id===layer.id&&!l.referenceOnly);
        if(saved)target=resettableLayer(saved);
      }
      if(!target||target.id!==layer.id)throw Error("This layer has no reset point.");
      const changed=before!==historyValue(layerHistoryContent(target));
      // Decode before changing state so missing media cannot damage the layer or draft.
      if(changed&&target.path&&target.path!==layer.path)await effectImage(draftUploadUrl(target.path));
      if(changed&&target.maskPath&&target.maskPath!==layer.maskPath)await effectImage(draftUploadUrl(target.maskPath));
      if(activeProject!==project||!canResetSelectedLayer(layer)||historyValue(layerHistoryContent(layer))!==before||
        layerResetDraft()!==draft||historyValue(compositionSize)!==originalCanvas){
        throw Error("The layer or tool changed. Nothing was reset.");
      }
      if(!changed&&!toolOpen){queueNotice("This layer is already at its reset point.");return;}
      const origin=compositionState();
      // Layer Reset must not resize the document canvas or move its viewport.
      const canvas=compositionSize;
      const pan={...editorPan},zoom=editorZoom,hand=editorHand;
      if(changed){
        compositionUndo=editorHistory.resetLayer(compositionUndo,origin,target,canvas);
        compositionRedo=editorHistory.resetLayer(compositionRedo,origin,target,canvas);
        trimCompositionHistory();
      }
      if(editorPending){stopCanvasZoomMotion();stopCropMotion();cancelEditor();}
      if(layerMaskMode)cancelCompositionMask();
      temporarySelections.delete(layer.id);clearMask();saveMaskDraft();showResultImage(null);
      if(lastLayerEdit?.id===layer.id)lastLayerEdit=null;
      documentCommands.applyHistory(()=>{compositionSize=canvas;
      if(changed)workspaceLayers[workspaceLayers.indexOf(layer)]={...structuredClone(target),id:layer.id};});
      selectWorkspaceLayer(layer.id,true);
      editorZoom=zoom;editorPan=pan;editorHand=hand;syncEditorControls();
      queueNotice("Layer reset.");
    }catch(e){queueNotice(e.message||"Could not reset the layer. Nothing changed.");}
    finally{layerResetPending=false;projectBusy=false;syncProjectBar();updatePreview();syncLayerRevisionButtons();}
  }
  async function revertCurrentProject(){
    if(projectBusy||!activeProject)return;
    if(!canRevertProject()){projectFeedback("Finish the current operation before reverting.");return;}
    const id=activeProject.id;
    projectBusy=true;syncProjectBar();
    try{
      if(!await assetDialog("Revert project to saved?","Discard all unsaved changes and restore the last saved version of this project.",null,"Revert project"))return;
      if(!canRevertProject()||activeProject?.id!==id){projectFeedback("Finish the current operation before reverting.");return;}
      const record=await projectRequest("/"+id+"/studio");
      if(record?.id!==id||!Number.isInteger(record.revision)||!Array.isArray(record.snapshot?.workspace?.layers))throw Error("Could not load the saved project. Your changes are unchanged.");
      if(!canRevertProject()||activeProject?.id!==id){
        projectFeedback("Finish the current operation before reverting.");return;
      }
      restoreProjectSnapshot(record);
    }catch(e){projectFeedback(e.message);}
    finally{projectBusy=false;syncProjectBar();}
  }
  $("project-revert").onclick=()=>void resetSelectedLayer();
  window.addEventListener("fibo-project-revert",()=>void revertCurrentProject());
  async function confirmProjectSwitch(){
    if(!hasProjectChanges())return true;
    const choice=await assetDialog("Unsaved changes","Save the editable project before switching, or discard changes made since the last save.",null,"Save and switch","Discard changes");
    if(choice==="discard")return true;
    if(choice!==true||!await persistCurrentProject())return false;
    if(!hasProjectChanges())return true;
    projectFeedback("More changes were made during saving. Try switching again.");
    return false;
  }
  async function openStudioProject(id){if(editorPending&&!await finishLocalEditor())return;
    if(!projectAllowed())return;
    if(id===activeProject?.id){$("nav-studio").click();$("tab-layers").click();return;}
    projectBusy=true;syncProjectBar();
    try{
      const record=await projectRequest("/"+id+"/studio");
      if(!await confirmProjectSwitch())return;
      restoreProjectSnapshot(record);
    }catch(e){projectFeedback(e.message);}
    finally{projectBusy=false;syncProjectBar();}
  }
  async function newStudioProject(){if(editorPending&&!await finishLocalEditor())return;
    if(!projectAllowed())return;projectBusy=true;syncProjectBar();
    try{
      if(!await confirmProjectSwitch())return;
      const title=await assetDialog("New project","Start a blank workspace.","Untitled project","Create");if(title===null)return;
      const snapshot=emptyProjectSnapshot();
      const record=await projectRequest("/studio",assetJson("POST",{name:title,snapshot}));
      restoreProjectSnapshot({...record,snapshot});
    }catch(e){projectFeedback(e.message);}
    finally{projectBusy=false;syncProjectBar();}
  }
  $("project-library-link").onclick=()=>$("nav-home").click();
  $("project-save").onclick=()=>void saveCurrentProject();
  $("project-pause").onclick=()=>void saveCurrentProject(false,true);

  $("project-new").onclick=$("project-start").onclick=()=>void newStudioProject();
  async function discardWorkspace(){
    if(!workspaceReady||workspacePending||projectBusy||layerSwitchBlocked()){queueNotice("Finish or cancel the current operation before discarding.");return;}projectBusy=true;syncProjectBar();
    try{
      if(!await assetDialog("Discard changes",activeProject?"Close this workspace without saving. The last saved version remains in Projects.":"Clear the current draft without saving it. Your library images remain available.",null,"Discard"))return;
      restoreProjectSnapshot(null,"home");
    }finally{projectBusy=false;syncProjectBar();}
  }
  async function changeProject(action,p){
    if(projectBusy)return;
    const current=activeProject?.id===p?.id;
    if(current&&action==="trash"&&!projectAllowed())return;
    projectBusy=true;syncProjectBar();
    try{
      if(action==="rename"){
        const title=await assetDialog("Rename project","Give this project a new name.",p.name,"Rename");if(title===null)return;
        let record;
        if(p.studio_workspace===false){
          const legacy=await projectRequest("/"+p.id);
          record=await projectRequest("/"+p.id,assetJson("PUT",{expected_revision:p.revision,document:{...legacy.document,name:title}}));
        }else record=await projectRequest("/"+p.id+"/studio",assetJson("PATCH",{expected_revision:current?activeProject.revision:p.revision,name:title}));
        if(current){
          const saved=readSession(projectCleanKey);
          if(saved?.id===activeProject.id&&saved.revision===activeProject.revision)writeSession(projectCleanKey,{...saved,revision:record.revision});
          projectActivate(record);
        }
        projectFeedback("Project renamed.");
      }else if(action==="duplicate"){
        const title=await assetDialog("Duplicate project","Create an independent copy of the saved project.",p.name+" copy","Create");if(title===null)return;
        if(p.studio_workspace===false)await projectRequest("/"+p.id+"/duplicate",assetJson("POST",{expected_revision:p.revision,name:title}));
        else {const record=await projectRequest("/"+p.id+"/studio");if(record.revision!==p.revision)throw Error("Project changed. Refresh and try again.");await projectRequest("/studio",assetJson("POST",{name:title,snapshot:record.snapshot}));}
        projectFeedback("Project duplicated.");
      }else if(action==="trash"){
        if(!await assetDialog("Delete project","Move “"+p.name+"” to Trash. You can restore it later. Library images are not deleted."+(current?" Unsaved workspace changes will be discarded.":""),null,"Delete"))return;
        await projectRequest("/"+p.id+(p.studio_workspace===false?"/archive":"/studio/trash"),assetJson("POST",{expected_revision:current?activeProject.revision:p.revision}));
        if(current){restoreProjectSnapshot(null,"home");return;}
        projectFeedback("Project moved to Trash.");
      }else if(action==="restore"){
        await projectRequest("/"+p.id+(p.studio_workspace===false?"/unarchive":"/studio/restore"),assetJson("POST",{expected_revision:p.revision}));
        projectFeedback("Project restored.");
      }
      window.dispatchEvent(new Event("fibo-projects-changed"));
    }catch(e){projectFeedback(e.message);}finally{projectBusy=false;syncProjectBar();}
  }
  window.addEventListener("fibo-project-action",e=>void changeProject(e.detail.action,e.detail.project));
  window.addEventListener("fibo-project-discard",()=>void discardWorkspace());
  window.addEventListener("fibo-project-current",e=>e.detail(activeProject));
  window.addEventListener("fibo-project-save-copy",()=>void saveCurrentProject(true));
  window.addEventListener("fibo-open-project",event=>void openStudioProject(event.detail));
  window.addEventListener("fibo-duplicate-studio-project",async event=>{
    if(projectBusy)return;projectBusy=true;syncProjectBar();
    try{const record=await projectRequest("/"+event.detail+"/studio");const title=await assetDialog("Duplicate project","Create a separate project with the saved workspace.",record.name+" copy","Create");if(title===null)return;await projectRequest("/studio",assetJson("POST",{name:title,snapshot:record.snapshot}));window.dispatchEvent(new Event("fibo-projects-changed"));projectFeedback("Project duplicated.");}
    catch(e){projectFeedback(e.message);}finally{projectBusy=false;syncProjectBar();}
  });
  // Geometric edits retain the source; pixel-generating operations replace it.
  const editorCanvas=$("layer-edit-preview"), editorOutline=$("layer-transform-outline"), editorCrop=$("layer-crop-outline");
  const editorImage=()=>$("source-img");
  const editorLayer=()=>layerById(selectedLayerId);
  function editorCanEdit(){
    const img=editorImage(),layer=editorLayer();
    return workspaceReady&&!!layer?.path&&layer.path===state.sourcePath&&activeMode==="edit"&&!backgroundMode&&!img.hidden&&img.complete&&img.naturalWidth>0&&!activeRender&&!layerSwitchBlocked()&&!splitOn;
  }
  // Immutable image references, not GPU replay. Each layer owns its own stacks.
  const revisionFields=["path","working","width","height","draft","pixelEdited","transparent","cropRecipe","placement","maskPath","maskInvert","maskDisabled","opacity","visible","blendMode","referenceOnly"];
  function captureLayerRevision(layer,label){
    const state={};for(const key of revisionFields)if(layer[key]!==undefined)state[key]=layer[key];
    return {label,state:JSON.parse(JSON.stringify(state))};
  }

  function canNavigateLayerRevision(){
    return workspaceReady&&!layerSwitchBlocked()&&!editorPending&&!backgroundMode&&!state.brushOn&&!hasMask&&!readOutpaint()&&!editorLayer()?.locked;
  }
  function syncLayerRevisionButtons(){
    syncProjectRevert();
    const blocked=layerSwitchBlocked()||!!editorGesture||backgroundMode,crop=editorPending?.kind==="crop"&&!editorCommitting&&!editorGesture?editorPending:null;
    for(const [id,entries] of [["layer-undo",compositionUndo],["layer-redo",compositionRedo]]){
      const button=$(id),label=id==="layer-undo"?"Undo":"Redo";button.disabled=blocked||!entries.length;button.title=label+(entries.length?" "+entries.at(-1).label:" edit");
      if(state.brushOn||bgCorrection){button.disabled=$(id==="layer-undo"?"mask-undo":"mask-redo").disabled;button.title=label+" mask edit";}
      else if(crop){const edits=id==="layer-undo"?crop.undo:crop.redo;button.disabled=!edits?.length&&(cropChanged(crop)||!entries.length);button.title=edits?.length?label+" crop adjustment":label+(entries.length?" "+entries.at(-1).label:" edit");}
      if(layerResetPending)button.disabled=true;
    }
  }

  async function navigateLayerRevision(redo=false){
    const layer=editorLayer();if(!layer||!canNavigateLayerRevision())return;
    const from=redo?"redoRevisions":"undoRevisions",to=redo?"undoRevisions":"redoRevisions",entry=layer[from]?.at(-1);if(!entry)return;
    editorCommitting=true;syncLayerRevisionButtons();
    try{
      if(entry.state.path){const img=new Image();img.src=draftUploadUrl(entry.state.path);await img.decode();}
      if(editorLayer()!==layer)return;
      if(!Array.isArray(layer[to]))layer[to]=[];
      layer[to].push(captureLayerRevision(layer,entry.label));layer[from].pop();
      for(const key of revisionFields){if(Object.hasOwn(entry.state,key))layer[key]=entry.state[key];else delete layer[key];}
      editorCommitting=false;selectWorkspaceLayer(layer.id,true);showResultImage(null);
      queueNotice((redo?"Redid ":"Undid ")+entry.label+".");
    }catch(error){queueNotice("Could not restore this version. The current image is unchanged.");}
    finally{editorCommitting=false;updatePreview();syncLayerPanel();}
  }
  function editorBase(){
    const img=editorImage();return hasDocumentCanvas()&&editorLayer()?.path?compPlacement(editorLayer(),img):{x:0,y:0,w:img.naturalWidth,h:img.naturalHeight,angle:0,opacity:100};
  }
  function resetEditorForLayer(){
    editorMode="select";editorPending=null;editorGesture=null;editorHand=false;editorSelected=true;editorZoom=1;editorPan={x:0,y:0};
    editorCanvas.hidden=true;editorOutline.hidden=true;editorCrop.hidden=true;
  }
  function editorTransform(){
    if(!editorPending)editorPending={kind:"transform",id:selectedLayerId,source:state.sourcePath,t:editorBase()};
    return editorPending.t;
  }
  // Crop coordinates live in the quarter-turned image, not the viewport or the source image.
  const cropClamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function cropInputLayer(p){
    const layer=editorLayer();
    if(!p.reopened)return layer;
    const steps=layer.cropRecipe.steps.slice(0,-1);
    return {...layer,cropRecipe:steps.length?{version:1,steps}:null};
  }
  // Document crop changes the export aperture, not the retained layer pixels.
  // Include the current canvas and the full rotated bounds of visible layers.
  function documentCropBounds(size){
    let left=0,top=0,right=size.width,bottom=size.height;
    for(const layer of compVisible()){
      const {x,y,w,h,angle}=compPlacement(layer,null,size), rad=angle*Math.PI/180;
      const c=Math.abs(Math.cos(rad)),s=Math.abs(Math.sin(rad));
      const cx=x+w/2,cy=y+h/2,rx=(w*c+h*s)/2,ry=(w*s+h*c)/2;
      left=Math.min(left,Math.floor(cx-rx+1e-7));right=Math.max(right,Math.ceil(cx+rx-1e-7));
      top=Math.min(top,Math.floor(cy-ry+1e-7));bottom=Math.max(bottom,Math.ceil(cy+ry-1e-7));
    }
    return {left,top,width:right-left,height:bottom-top};
  }
  function cropDimensions(p){
    const {width:w,height:h}=p.document?p.bounds:layerPixelSize(cropInputLayer(p),editorImage());
    return p.turn%2?{w:h,h:w}:{w,h};
  }
  function newCrop(){
    const layer=editorLayer(),document=hasDocumentCanvas()&&(!simpleCanvas()||layer?.locked||layer?.maskPath||compositionSize.manual);
    const saved=!document&&layer?.cropRecipe?.steps?.at(-1);
    const size=document?compositionSize:layerPixelSize(layer,editorImage());
    const p={kind:"crop",document,id:selectedLayerId,source:state.sourcePath,turn:0,angle:0,flipX:false,flipY:false,ratio:"free",ratioValue:"free",rect:{x:0,y:0,w:size.width,h:size.height},undo:[],redo:[]};
    if(document){
      p.bounds=documentCropBounds(size);
      p.rect.x=-p.bounds.left;p.rect.y=-p.bounds.top;
      if(p.bounds.width!==size.width||p.bounds.height!==size.height)p.zoom=1;
      p.original=cropGeometryKey(p);
    }
    if(saved){
      p.reopened=true;
      const {x,y,w,h,turn,angle,flipX,flipY}=saved;
      Object.assign(p,{turn,angle,flipX,flipY,zoom:1,rect:{x,y,w,h}});
      p.original=cropGeometryKey(p);
    }
    return p;
  }
  function cropGeometryKey(p){return JSON.stringify([p.turn,p.angle,p.flipX,p.flipY,p.rect.x,p.rect.y,p.rect.w,p.rect.h]);}
  function cropSnapshot(p){
    return {turn:p.turn,angle:p.angle,flipX:p.flipX,flipY:p.flipY,ratio:p.ratio,ratioValue:p.ratioValue,rect:{...p.rect},zoom:p.zoom??null};
  }
  function persistCropDraft(){
    const p=editorPending;if(p?.kind!=="crop")return;
    if(!cropChanged(p)&&p.ratio==="free"&&!p.undo?.length&&!p.redo?.length){writeSession(localCropDraftKey,null);return;}
    writeSession(localCropDraftKey,{id:p.id,source:p.source,state:cropSnapshot(p),undo:p.undo?.slice(-80)||[],redo:p.redo?.slice(-80)||[]});
  }
  function cropRecord(p,before){
    if(JSON.stringify(cropSnapshot(p))===JSON.stringify(before))return;
    p.undo??=[];p.undo.push(before);if(p.undo.length>80)p.undo.shift();p.redo=[];
  }
  function cropHistory(redo=false){
    const p=editorPending;if(p?.kind!=="crop"||editorGesture||editorCommitting)return false;
    const from=redo?"redo":"undo",to=redo?"undo":"redo";if(!p[from]?.length)return false;
    p[to]??=[];p[to].push(cropSnapshot(p));Object.assign(p,p[from].pop());delete p.angleBefore;editorUpdate();return true;
  }
  async function localHistory(redo=false){
    if(layerResetPending)return;
    if(editorPending?.kind==="crop"){stopCanvasZoomMotion();const p=editorPending;if(p.angleBefore){cropRecord(p,p.angleBefore);delete p.angleBefore;}if(cropHistory(redo)||cropChanged(p))return;}
    if(editorPending&&!await finishLocalEditor())return;
    await compositionHistory(redo);
  }
  async function restoreLocalCropDraft(){
    const draft=readSession(localCropDraftKey);if(!draft)return;
    if(draft.id!==selectedLayerId||draft.source!==state.sourcePath){writeSession(localCropDraftKey,null);return;}
    try{await editorImage().decode();}catch{return;}
    if(editorPending||!editorCanEdit()||editorLayer()?.locked||hasMask||readOutpaint()||draft.id!==selectedLayerId||draft.source!==state.sourcePath)return;
    const p=newCrop(),v=draft.state;
    if(!v||!Number.isInteger(v.turn)||v.turn<0||v.turn>3||!Number.isFinite(v.angle)||Math.abs(v.angle)>45||!v.rect||![v.rect.x,v.rect.y,v.rect.w,v.rect.h].every(Number.isFinite)){writeSession(localCropDraftKey,null);return;}
    const option=[...$("crop-settings-content").querySelectorAll("[data-crop-ratio]")].find(b=>b.dataset.cropRatio===v.ratio&&b.dataset.ratioValue===v.ratioValue);
    if(!option){writeSession(localCropDraftKey,null);return;}
    Object.assign(p,v,{zoom:Number.isFinite(v.zoom)&&v.zoom>0&&v.zoom<=16?v.zoom:null,undo:Array.isArray(draft.undo)?draft.undo.slice(-80):[],redo:Array.isArray(draft.redo)?draft.redo.slice(-80):[]});
    p.rect=cropFit(p.rect,cropDimensions(p),cropRatio(p));editorMode="crop";editorSelected=true;editorPending=p;editorUpdate();
  }
  function cropRatio(p){
    if(p.ratioValue==="free")return null;
    if(p.ratioValue==="original"){const d=cropDimensions(p);return d.w/d.h;}
    const [a,b]=p.ratioValue.split(":").map(Number);return a>0&&b>0?a/b:null;
  }
  function cropFit(c,d,ratio){
    let w=Math.min(d.w,Math.max(1,c.w)),h=Math.min(d.h,Math.max(1,c.h));
    if(ratio){if(w/h>ratio)w=h*ratio;else h=w/ratio;}
    const x=cropClamp(c.x+c.w/2-w/2,0,Math.max(0,d.w-w)),y=cropClamp(c.y+c.h/2-h/2,0,Math.max(0,d.h-h));
    return {x,y,w,h};
  }
  function cropFull(p){const c=p.rect,d=cropDimensions(p);return Math.abs(c.x)<.001&&Math.abs(c.y)<.001&&Math.abs(c.w-d.w)<.001&&Math.abs(c.h-d.h)<.001;}
  function cropTransformed(p){return !!(p.turn||p.angle||p.flipX||p.flipY);}
  function cropChanged(p){return p.original!=null?cropGeometryKey(p)!==p.original:cropTransformed(p)||!cropFull(p);}
  // The crop rect is stored in image coordinates. The camera maps its center
  // to the center of the stage, so changing the source position pans the image,
  // not the frame. Handle drags temporarily hold the image camera still.
  function cropViewport(p,b=previewStage.getBoundingClientRect()){
    const d=cropDimensions(p),c=p.rect,base=Math.max(.0001,Math.min(b.width/d.w,b.height/d.h));
    const fit=Math.min(16,Math.min(Math.max(1,b.width)/c.w,Math.max(1,b.height)/c.h)/base);
    const zoom=editorGesture?.type==="crop-resize"?editorGesture.view.zoom:Math.min(p.zoom??fit,fit);
    const scale=base*zoom;
    const offset=editorGesture?.type==="crop-resize"?editorGesture.view:null;
    const left=offset?.left??(b.width/2-(c.x+c.w/2)*scale);
    const top=offset?.top??(b.height/2-(c.y+c.h/2)*scale);
    return {b,d,base,zoom,scale,left,top};
  }
  function cropZoomLimits(p,v=cropViewport(p)){
    return {min:v.zoom*Math.max(p.rect.w/v.d.w,p.rect.h/v.d.h),max:Math.max(v.zoom,Math.min(16,v.zoom*Math.min(p.rect.w,p.rect.h)))};
  }
  function paintCropZoom(p,value,b){
    const v=cropViewport(p,b),z=cropZoomLimits(p,v);
    value=cropClamp(value,z.min,z.max);
    if(Math.abs(v.zoom-value)<.000001)return;
    const c=p.rect;
    const w=Math.min(v.d.w,c.w*v.zoom/value),h=Math.min(v.d.h,c.h*v.zoom/value);
    p.rect={x:cropClamp(c.x+(c.w-w)/2,0,v.d.w-w),y:cropClamp(c.y+(c.h-h)/2,0,v.d.h-h),w,h};
    p.zoom=value;
    const next=cropViewport(p,v.b);paintCropViewport(p,next);syncNavZoom(false,v.base,next);
  }
  // Animate the preview, not the draft. Both rectangles use the same easing,
  // so a crop covered by the photo at each endpoint stays covered throughout.
  let cropMotion=null;
  const cropMotionDuration=210;
  const cropMotionFields=["x","y","w","h","left","top","scale"];
  function cropScreenGeometry(p,v){
    const {scale,left,top}=v,c=p.rect;
    return {x:left+c.x*scale,y:top+c.y*scale,w:c.w*scale,h:c.h*scale,left,top,scale};
  }
  function renderCropViewport(v,g){
    const {b,d,base}=v,{x,y,w,h,left,top,scale}=g;
    const pct=(n,total)=>100*n/Math.max(1,total)+"%";
    Object.assign(editorCrop.style,{left:pct(x,b.width),top:pct(y,b.height),width:pct(w,b.width),height:pct(h,b.height)});
    const ring=(x,y,w,h)=>`${x}px ${y}px,${x+w}px ${y}px,${x+w}px ${y+h}px,${x}px ${y+h}px,${x}px ${y}px`;
    previewStage.style.setProperty("--crop-shade-clip",`polygon(evenodd,${ring(left,top,d.w*scale,d.h*scale)},${ring(x,y,w,h)},${left}px ${top}px)`);
    previewStage.style.setProperty("--crop-photo-x",left+d.w*scale/2-b.width/2+"px");
    previewStage.style.setProperty("--crop-photo-y",top+d.h*scale/2-b.height/2+"px");
    previewStage.style.setProperty("--crop-photo-zoom",scale/base);
    previewStage.style.setProperty("--crop-source-width",d.w*base+"px");
    previewStage.style.setProperty("--crop-source-height",d.h*base+"px");
  }
  const cropTurnPreview=document.createElement("canvas");
  cropTurnPreview.className="crop-turn-preview";
  cropTurnPreview.setAttribute("aria-hidden","true");
  previewStage.append(cropTurnPreview);
  function cropTurnPose(p,v,turn=p.turn*90){
    const g=cropScreenGeometry(p,v),{d}=v,swap=Boolean(p.turn%2);
    return {...g,turn,cx:g.left+d.w*g.scale/2,cy:g.top+d.h*g.scale/2,
      angle:p.angle,w0:swap?d.h:d.w,h0:swap?d.w:d.h,
      sx:(swap?p.flipY:p.flipX)?-1:1,sy:(swap?p.flipX:p.flipY)?-1:1};
  }
  function captureCropTurn(p){
    const {w0,h0}=cropTurnPose(p,cropViewport(p)),fit=Math.min(1,1600/Math.max(w0,h0));
    if(!p.reopened&&(p.document||compositionActive())){drawComposition(cropTurnPreview,fit,false,false,null,p.document?p.bounds:null);return;}
    cropTurnPreview.width=Math.max(1,Math.round(w0*fit));cropTurnPreview.height=Math.max(1,Math.round(h0*fit));
    drawLayerPixels(cropTurnPreview.getContext("2d"),cropInputLayer(p),editorImage(),0,0,cropTurnPreview.width,cropTurnPreview.height);
  }
  function renderCropTurn(v,g){
    const {x,y,w,h,w0,h0,turn,angle,sx,sy}=g;
    const rad=turn*Math.PI/180,cs=Math.cos(rad),sn=Math.sin(rad);
    const fx=x+w/2,fy=y+h/2,rx=g.cx-fx,ry=g.cy-fy;
    const hw=(Math.abs(cs)*w+Math.abs(sn)*h)/2,hh=(Math.abs(sn)*w+Math.abs(cs)*h)/2;
    // Clamp the camera in photo coordinates so the rotating image covers the
    // evolving aperture, even with the frame panned all the way to an edge.
    const scale=Math.max(g.scale,2*hw/w0,2*hh/h0);
    const u=cropClamp(rx*cs+ry*sn,hw-w0*scale/2,w0*scale/2-hw);
    const z=cropClamp(-rx*sn+ry*cs,hh-h0*scale/2,h0*scale/2-hh);
    const cx=fx+u*cs-z*sn,cy=fy+u*sn+z*cs;
    const point=(a,b)=>[cx+a*cs-b*sn,cy+a*sn+b*cs];
    const halfW=w0*scale/2,halfH=h0*scale/2;
    const [tl,tr,br,bl]=[point(-halfW,-halfH),point(halfW,-halfH),point(halfW,halfH),point(-halfW,halfH)];
    const xy=([a,b])=>a+"px "+b+"px";
    const polygon=[tl,tr,br,bl,tl].map(xy).join(",");
    const crop=[ [x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y] ].map(xy).join(",");
    renderCropViewport(v,g);
    previewStage.style.setProperty("--crop-shade-clip","polygon(evenodd,"+polygon+","+crop+","+xy(tl)+")");
    const dx=Math.cos(angle*Math.PI/180),dy=Math.abs(Math.sin(angle*Math.PI/180));
    const dw=2*(Math.abs(cs)*halfW+Math.abs(sn)*halfH),dh=2*(Math.abs(sn)*halfW+Math.abs(cs)*halfH);
    const straighten=Math.max(1,dx+dh/dw*dy,dx+dw/dh*dy);
    // Define the clip in stage coordinates, with the raster transformed inside it.
    const radians=(turn+angle)*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians),k=scale*straighten;
    const a=c*sx*k,b=s*sx*k,d=c*sy*k,e=-s*sy*k;
    const inv=(px,py)=>[ (c*(px-cx)+s*(py-cy))/(sx*k)+w0/2, (-s*(px-cx)+c*(py-cy))/(sy*k)+h0/2 ];
    Object.assign(cropTurnPreview.style,{width:w0+"px",height:h0+"px",
      transform:"matrix("+[a,b,e,d,cx-(a*w0+e*h0)/2,cy-(b*w0+d*h0)/2].join(",")+")",
      clipPath:"polygon("+[tl,tr,br,bl].map(([px,py])=>xy(inv(px,py))).join(",")+")"});
  }
  function stopCropMotion(){
    if(!cropMotion)return;
    cancelAnimationFrame(cropMotion.frame);
    cropMotion=null;
    previewStage.removeAttribute("data-crop-turn-motion");
  }
  function paintCropViewport(p,v=cropViewport(p)){
    const motion=cropMotion;
    if(motion?.draft===p&&motion.rect===p.rect&&motion.viewport.b.width===v.b.width&&motion.viewport.b.height===v.b.height&&!editorGesture&&!editorCommitting)return;
    stopCropMotion();
    renderCropViewport(v,cropScreenGeometry(p,v));
    const c=p.rect,dims=Math.round(c.w)+" × "+Math.round(c.h)+" px",output=$("crop-dimensions");
    if(output.textContent!==dims)output.textContent=dims;
  }
  function morphCropViewport(draft,viewport,from,turnTarget){
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const turning=turnTarget!==undefined,to=turning?cropTurnPose(draft,viewport,turnTarget):cropScreenGeometry(draft,viewport);
    const fields=turning?[...cropMotionFields,"turn","cx","cy","angle"]:cropMotionFields;
    if(fields.every(key=>Math.abs(to[key]-from[key])<.01))return;
    const motion={draft,rect:draft.rect,viewport,current:from,turnTarget,frame:0},start=performance.now();
    cropMotion=motion;
    previewStage.toggleAttribute("data-crop-turn-motion",turning);
    const render=turning?renderCropTurn:renderCropViewport;
    render(viewport,from);
    const tick=now=>{
      if(cropMotion!==motion)return;
      if(editorPending!==draft||editorCrop.hidden||editorGesture||editorCommitting){stopCropMotion();return;}
      const t=Math.min(1,Math.max(0,(now-start)/cropMotionDuration));
      const eased=1-(1-t)**3;
      if(t===1){stopCropMotion();renderCropViewport(viewport,to);return;}
      motion.current={...from};
      for(const key of fields)motion.current[key]=from[key]+(to[key]-from[key])*eased;
      render(viewport,motion.current);
      motion.frame=requestAnimationFrame(tick);
    };
    motion.frame=requestAnimationFrame(tick);
  }
  function cropResize(start,handle,dx,dy,d,ratio){
    const left=handle.includes("w"),right=handle.includes("e"),top=handle.includes("n"),bottom=handle.includes("s"),horizontal=left||right,vertical=top||bottom;
    const x0=start.x,y0=start.y,x1=x0+start.w,y1=y0+start.h;
    if(!ratio){
      const x=left?cropClamp(x0+dx,0,x1-1):x0,y=top?cropClamp(y0+dy,0,y1-1):y0;
      const r=right?cropClamp(x1+dx,x0+1,d.w):x1,b=bottom?cropClamp(y1+dy,y0+1,d.h):y1;
      return {x,y,w:r-x,h:b-y};
    }
    const cx=x0+start.w/2,cy=y0+start.h/2;
    const maxW=horizontal?(left?x1:d.w-x0):2*Math.min(cx,d.w-cx);
    const maxH=vertical?(top?y1:d.h-y0):2*Math.min(cy,d.h-cy);
    const rawW=start.w+(left?-dx:right?dx:0),rawH=start.h+(top?-dy:bottom?dy:0);
    const byWidth=horizontal&&(!vertical||Math.abs(rawW-start.w)/Math.max(1,start.w)>=Math.abs(rawH-start.h)/Math.max(1,start.h));
    const max=Math.min(maxW,maxH*ratio);
    const w=cropClamp(byWidth?rawW:rawH*ratio,Math.min(max,Math.max(1,ratio)),max),h=w/ratio;
    return {x:left?x1-w:right?x0:cx-w/2,y:top?y1-h:bottom?y0:cy-h/2,w,h};
  }
  function cropAction(action){
    const p=editorPending;if(p?.kind!=="crop"||editorCommitting||editorGesture)return;
    stopCanvasZoomMotion();cancelSliderZoom();
    const viewport=cropViewport(p),d=viewport.d,c=p.rect,before=cropSnapshot(p);
    const turning=(action==="left"||action==="right")&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
    const active=cropMotion?.draft===p?cropMotion:null;
    const rotating=active?.turnTarget!==undefined;
    const pose=turning?(rotating?active.current:cropTurnPose(p,viewport)):null;
    if(pose&&active&&!rotating){
      Object.assign(pose,active.current);
      pose.cx=pose.left+d.w*pose.scale/2;pose.cy=pose.top+d.h*pose.scale/2;
    }
    const turnTarget=(active?.turnTarget??p.turn*90)+(action==="right"?90:-90);
    if(turning&&!rotating)captureCropTurn(p);
    stopCropMotion();
    if(action==="left"||action==="right"){
      p.turn=(p.turn+(action==="right"?1:3))%4;
      [p.flipX,p.flipY]=[p.flipY,p.flipX];
      p.rect=action==="right"?{x:d.h-c.y-c.h,y:c.x,w:c.h,h:c.w}:{x:c.y,y:d.w-c.x-c.w,w:c.h,h:c.w};
      p.zoom=null;const next=cropDimensions(p);p.rect=cropFit(p.rect,next,cropRatio(p));
    }else if(action==="flip-x"){p.flipX=!p.flipX;p.angle=-p.angle;p.rect={...c,x:d.w-c.x-c.w};}
    else if(action==="flip-y"){p.flipY=!p.flipY;p.angle=-p.angle;p.rect={...c,y:d.h-c.y-c.h};}
    cropRecord(p,before);editorUpdate();
    if(pose)animateCropChange(p,viewport,pose,turnTarget);
  }
  function animateCropChange(p,viewport,from,turnTarget){
    const next=cropViewport(p);
    if(next.b.width===viewport.b.width&&next.b.height===viewport.b.height)morphCropViewport(p,next,from,turnTarget);
  }
  function cropSetRatio(button){
    const p=editorPending;if(p?.kind!=="crop"||editorCommitting||editorGesture)return;
    stopCanvasZoomMotion();cancelSliderZoom();
    const before=cropSnapshot(p),viewport=cropViewport(p);
    const active=cropMotion?.draft===p?cropMotion:null;
    const from=active?.current??cropScreenGeometry(p,viewport);
    stopCropMotion();
    p.ratio=button.dataset.cropRatio;p.ratioValue=button.dataset.ratioValue;
    const d=cropDimensions(p),r=cropRatio(p);
    if(r){p.zoom=null;const rect=cropFit({x:0,y:0,w:d.w,h:d.h},d,r),c=p.rect;rect.x=cropClamp(c.x+c.w/2-rect.w/2,0,d.w-rect.w);rect.y=cropClamp(c.y+c.h/2-rect.h/2,0,d.h-rect.h);p.rect=rect;}
    cropRecord(p,before);editorUpdate();
    animateCropChange(p,viewport,from,active?.turnTarget);
  }
  function cropDrawImage(ctx,p){
    const img=editorImage(),layer=cropInputLayer(p),d=cropDimensions(p),{width:w,height:h}=layerPixelSize(layer,img);
    applyCropTransform(ctx,p,d.w,d.h,w,h);drawLayerPixels(ctx,layer||{},img,0,0,w,h);
  }
  function renderCropPreview(p){
    if(!cropTransformed(p))return;
    const key=[p.source,p.turn,p.angle,p.flipX,p.flipY].join(":");
    if(p.previewKey===key)return;
    const d=cropDimensions(p),scale=Math.min(1,1200/Math.max(d.w,d.h));
    editorCanvas.width=Math.max(1,Math.round(d.w*scale));editorCanvas.height=Math.max(1,Math.round(d.h*scale));
    const ctx=editorCanvas.getContext("2d");ctx.scale(editorCanvas.width/d.w,editorCanvas.height/d.h);cropDrawImage(ctx,p);p.previewKey=key;
  }
  function commitDocumentCrop(p){
    const d=cropDimensions(p),c=p.rect,size={width:Math.round(c.w),height:Math.round(c.h),manual:true};if(!validCompositionSize(size)){queueNotice(pixelLimitMessage(size.width,size.height,PIXEL_POLICY.modern,"Crop"));return false;}
    const ctx=document.createElement("canvas").getContext("2d");ctx.translate(-c.x,-c.y);canvasCropTransform(ctx,p,d);const m=ctx.getTransform(),det=m.a*m.d-m.b*m.c,zoom=Math.hypot(m.a,m.b);documentCommands.commit("Crop canvas",()=>{
    for(const l of compLayers().filter(l=>l.path)){const t=compPlacement(l),center=m.transformPoint(new DOMPoint(t.x+t.w/2,t.y+t.h/2)),angle=t.angle*Math.PI/180,sign=l.flipX?-1:1,xx=sign*Math.cos(angle),yy=sign*Math.sin(angle),a=Math.atan2(m.b*xx+m.d*yy,m.a*xx+m.c*yy)*180/Math.PI,w=t.w*zoom,h=t.h*zoom;const reflection=(det<0)!=(!!l.flipX!==!!l.flipY);l.placement={x:center.x-w/2,y:center.y-h/2,w,h,angle:a};delete l.flipX;l.flipY=reflection;}
      compositionSize=size;
    });editorPending=null;writeSession(localCropDraftKey,null);persistWorkspaceLayers();updatePreview();syncLayerPanel();return true;
  }
  // A recipe is ordered from source to output. Apply the clips in reverse
  // order so even a later rotation cannot reveal pixels removed by an older crop.
  function layerPixelSize(layer,img){
    const last=layer?.cropRecipe?.steps?.at(-1);
    return last?{width:Math.round(last.w),height:Math.round(last.h)}:
      {width:img?.naturalWidth||layer?.width||1,height:img?.naturalHeight||layer?.height||1};
  }
  function drawLayerPixels(ctx,layer,img,x,y,w,h){
    const steps=layer.cropRecipe?.steps;
    if(!steps?.length){ctx.drawImage(img,x,y,w,h);return;}
    ctx.save();
    try{
      const last=steps.at(-1);
      ctx.translate(x,y);ctx.scale(w/Math.round(last.w),h/Math.round(last.h));
      for(let i=steps.length-1;i>=0;i--){
        const {x,y,w,h,turn,angle,flipX,flipY}=steps[i],prev=steps[i-1];
        const iw=prev?Math.round(prev.w):img.naturalWidth,ih=prev?Math.round(prev.h):img.naturalHeight;
        const dw=turn%2?ih:iw,dh=turn%2?iw:ih;
        ctx.beginPath();ctx.rect(0,0,Math.round(w),Math.round(h));ctx.clip();
        ctx.scale(Math.round(w)/w,Math.round(h)/h);ctx.translate(-x,-y);
        applyCropTransform(ctx,{turn,angle,flipX,flipY},dw,dh,iw,ih);
      }
      ctx.drawImage(img,0,0);
    }finally{ctx.restore();}
  }
  function commitLayerCrop(p,layer){
    const {x,y,w,h}=p.rect,size={width:Math.round(w),height:Math.round(h),manual:false};
    if(!validCompositionSize(size)){queueNotice(pixelLimitMessage(size.width,size.height,PIXEL_POLICY.modern,"Crop"));return false;}
    const steps=p.reopened?layer.cropRecipe.steps.slice(0,-1):layer.cropRecipe?.steps||[];
    if(steps.length>=256){queueNotice("This layer has reached its crop limit.");return false;}
    documentCommands.commit("Crop",()=>{
    layer.cropRecipe={version:1,steps:[...steps,{x,y,w,h,turn:p.turn,angle:p.angle,flipX:p.flipX,flipY:p.flipY}]};
    layer.width=size.width;layer.height=size.height;
    layer.working=null;workingCanvas=null;layer.pixelEdited=true;
    delete layer.placement;delete layer.flipX;delete layer.flipY;
      compositionSize=size;
    });editorPending=null;writeSession(localCropDraftKey,null);
    temporarySelections.delete(layer.id);clearMask();saveMaskDraft();
    editorMode="select";showResultImage(null);persistWorkspaceLayers();updatePreview();syncLayerPanel();
    return true;
  }
  function syncCropPanel(active){
    const panel=$("crop-inputs"),content=$("crop-settings-content");
    panel.hidden=!active;
    if(content.parentElement!==panel.querySelector(".sidebar-scroll"))panel.querySelector(".sidebar-scroll").append(content);
    const aspect=$("crop-ratio-grid")?.parentElement,rotate=content.querySelector(".crop-transform-grid")?.parentElement;
    if(aspect&&rotate){
      if(rotate.nextElementSibling!==aspect)rotate.after(aspect);
    }
    const p=editorPending;if(!active||p?.kind!=="crop")return;
    $("crop-panel-title").textContent=p.document?"Crop canvas":"Crop layer & canvas";
    $("crop-straighten").value=p.angle;$("crop-angle-value").textContent=Number(p.angle.toFixed(1))+"°";
    $("crop-dimensions").textContent=Math.round(p.rect.w)+" × "+Math.round(p.rect.h)+" px";
    for(const b of content.querySelectorAll("[data-crop-ratio]"))b.setAttribute("aria-pressed",String(b.dataset.cropRatio===p.ratio));
    for(const b of content.querySelectorAll("button,input"))b.disabled=editorCommitting;
  }
  function editorPreview(){
    const p=editorPending;
    if(compositionActive()){editorCanvas.hidden=true;scheduleCompositionRender();return;}
    if(!p){editorCanvas.hidden=true;return;}
    if(p.kind==="crop"){renderCropPreview(p);editorCanvas.hidden=!cropTransformed(p);return;}
    editorCanvas.hidden=true;
  }
  function editorOutlineSync(){
    const img=editorImage(),t=editorPending?.kind==="transform"?editorPending.t:editorBase();
    const composed=compositionActive(),z=composed?editorZoom:1;
    const pct=(v,n)=>100*v/Math.max(n,1)+"%";
    const pos=(v,n,pan)=>!composed?pct(v,n):"calc("+pct((v-n/2)*z+n/2,n)+" + "+pan+"px)";
    const d=composed?compositionSize:{width:img.naturalWidth,height:img.naturalHeight};
    Object.assign(editorOutline.style,{left:pos(t.x,d.width,editorPan.x),top:pos(t.y,d.height,editorPan.y),width:pct(t.w*z,d.width),height:pct(t.h*z,d.height),rotate:t.angle+"deg"});
    if(editorPending?.kind==="crop")paintCropViewport(editorPending);
  }

  const editorImageMetaCache=new Map();
  let editorMetaKey="",editorMetaName="",editorMetaPhoto=null,editorMetaData=null;
  function currentNavPhoto(){
    for(const id of ["result-img","bg-original","source-img"]){
      const img=$(id);if(!img.hidden&&img.naturalWidth&&img.src)return img;
    }
    return null;
  }
  function navFitScale(){
    if(editorPending?.kind==="crop")return cropViewport(editorPending).base;
    if(compositionActive()){
      const result=$("result-img");
      const width=upscaleMode&&aiPreview&&result.naturalWidth?result.naturalWidth:compositionSize.width;
      return Math.max(.001,previewStage.clientWidth/width);
    }
    const img=currentNavPhoto();
    return img&&img.clientWidth>0?Math.max(.001,img.clientWidth/img.naturalWidth):1;
  }
  function navZoomLimits(scale=navFitScale()){
    if(editorPending?.kind==="crop")return cropZoomLimits(editorPending);
    return state.brushOn||bgCorrection?{min:1,max:4}:{min:Math.min(1,.25/scale,editorZoom),max:Math.min(16,Math.max(4,1/scale))};
  }
  function navZoomValue(){if(editorPending?.kind==="crop")return cropViewport(editorPending).zoom;return state.brushOn||bgCorrection?maskZoom:editorZoom;}
  function navPercent(z=navZoomValue()){return Math.max(1,Math.round(z*navFitScale()*100));}
  function imageByteLabel(n){return !Number.isFinite(n)||n<0?"—":n<1024?n+" B":n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(1)+" MB";}
  function paintEditorMetadata(){
    if(compositionActive()){
      const result=$("result-img"),usingUpscale=upscaleMode&&aiPreview&&result.naturalWidth;
      const width=usingUpscale?result.naturalWidth:compositionSize.width,height=usingUpscale?result.naturalHeight:compositionSize.height;
      $("editor-image-format").textContent="PNG";$("editor-image-dimensions").textContent=width+" × "+height+" px";$("editor-image-bytes").textContent="";return;
    }
    const img=editorMetaPhoto,data=editorMetaData||{},bytes=imageByteLabel(data.bytes),size=img?img.naturalWidth+" × "+img.naturalHeight+" px":"—";
    $("editor-image-format").textContent=img?(data.format||"Image"):"";
    $("editor-image-dimensions").textContent=img?size:"";
    $("editor-image-bytes").textContent=img&&data.bytes!=null?bytes:"";
  }
  function syncEditorMetadata(){
    const img=currentNavPhoto(),key=img?.currentSrc||img?.src||"";
    editorMetaPhoto=img;editorMetaName=img===editorImage()?editorLayer()?.name||"Image":img=== $("result-img")?"Preview result":img?"Background source":"";
    if(key!==editorMetaKey){
      editorMetaKey=key;editorMetaData=null;
      if(key){
        const url=new URL(key,location.href),ext=url.pathname.split(".").pop().toUpperCase(),fallback=/^(PNG|JPEG|JPG|WEBP|GIF|AVIF|BMP)$/.test(ext)?ext.replace(/^JPG$/,"JPEG"):null;
        editorMetaData={format:fallback,bytes:null};
        if(url.origin===location.origin){
          if(!editorImageMetaCache.has(key)){
            if(editorImageMetaCache.size>=100)editorImageMetaCache.delete(editorImageMetaCache.keys().next().value);
            editorImageMetaCache.set(key,fetch(url,{method:"HEAD",signal:AbortSignal.timeout(6000)}).then(r=>{
              const type=r.headers.get("content-type")||"",len=r.headers.get("content-length"),format=type.startsWith("image/")?type.split("/")[1].split(";")[0].toUpperCase().replace(/^JPG$/,"JPEG"):fallback;
              return {format,bytes:r.ok&&type.startsWith("image/")&&len!==null?Number(len):null};
            }).catch(()=>({format:fallback,bytes:null})));
          }
          editorImageMetaCache.get(key).then(data=>{if(editorMetaKey===key){editorMetaData=data;paintEditorMetadata();}});
        }
      }
    }
    paintEditorMetadata();
    const has=!!img;
    $("editor-fullscreen").disabled=!has;
  }
  function syncNavZoom(updateMetadata=true,fitScale=navFitScale(),cropView=null){
    const value=cropView?.zoom??navZoomValue(),limits=cropView?cropZoomLimits(editorPending,cropView):navZoomLimits(fitScale),slider=$("editor-zoom-slider"),pct=Math.max(1,Math.round(value*fitScale*100)),range=Math.log(limits.max/limits.min)||1;
    const label=$("editor-zoom-level").querySelector("span"),text=pct+"%";
    if(label.textContent!==text)label.textContent=text;
    const disabled=!currentNavPhoto()||editorCommitting||!!editorGesture||editorMode==="expand"&&!backgroundMode;
    const sliderValue=Math.max(0,Math.min(1000,Math.round(1000*Math.log(value/limits.min)/range)));
    if(!zoomSliderFrame&&!zoomMotion?.slider){
      if(slider.valueAsNumber!==sliderValue)slider.value=sliderValue;
      slider.style.setProperty("--zoom-fill",sliderValue/10+"%");
    }
    if(slider.getAttribute("aria-valuetext")!==text)slider.setAttribute("aria-valuetext",text);
    slider.disabled=$("editor-zoom-level").disabled=$("editor-fit").disabled=disabled;
    $("editor-zoom-out").disabled=disabled||value<=limits.min+.001;$("editor-zoom-in").disabled=disabled||value>=limits.max-.001;
    $("editor-fullscreen").setAttribute("aria-pressed",String(editorFullscreenActive()));
    if(updateMetadata)syncEditorMetadata();
  }
  function renderZoomMenu(){
    const menu=$("editor-zoom-menu"),scale=navFitScale(),limits=navZoomLimits(),current=navZoomValue();
    const choices=[["Fit to canvas",editorPending?.kind==="crop"?null:"fit"],...[25,50,75,100,150,200,300,400].map(n=>[n+"%",n/100/scale])];
    StudioReact.zoomPresets(menu,{
      options:choices.map(([label,value])=>({label,value,disabled:typeof value==="number"&&(value<limits.min-.001||value>limits.max+.001),selected:value===null?editorPending?.zoom==null:Math.abs(current-(value==="fit"?1:value))<.006})),
      onChoose:value=>{menu.hidePopover();if(value===null)fitCropFrame();else if(value==="fit")void fitCanvas();else void animateCanvasZoom(value);}
    });
  }
  function positionNavPopover(panel,anchor){
    const b=anchor.getBoundingClientRect(),w=panel.offsetWidth,h=panel.offsetHeight;
    panel.style.left=Math.max(8,Math.min(innerWidth-w-8,b.left+b.width/2-w/2))+"px";
    panel.style.top=Math.max(8,b.top-h-8)+"px";panel.style.margin="0";
  }
  function editorNavSync(updateMetadata=true,fitScale){
    const mask=state.brushOn||!!bgCorrection;
    syncNavZoom(updateMetadata,fitScale);
    $("editor-hand").setAttribute("aria-pressed",String(mask?maskTool==="pan":editorHand));
    previewStage.style.setProperty("--editor-zoom",editorZoom);
    previewStage.style.setProperty("--editor-pan-x",editorPan.x+"px");
    previewStage.style.setProperty("--editor-pan-y",editorPan.y+"px");
    const inset=50*(1-1/editorZoom),x=editorPan.x/editorZoom,y=editorPan.y/editorZoom;
    previewStage.style.setProperty("--editor-pixel-clip",
      "inset(calc("+inset+"% + "+(-y)+"px) calc("+inset+"% + "+x+"px) calc("+inset+"% + "+y+"px) calc("+inset+"% + "+(-x)+"px))");
    previewStage.toggleAttribute("data-editor-zoomed",!mask&&(Math.abs(editorZoom-1)>.001||!!editorPan.x||!!editorPan.y));
    previewStage.toggleAttribute("data-editor-hand",!mask&&editorHand);
  }
  const positionLocked=id=>!!layerById(id)?.positionLocked;
  function syncStudioActionScope(id,value,controls,{visible=true}={}){
    const el=$(id),name=el.querySelector("strong");
    if(name.textContent!==value){name.textContent=value;name.title=value;}
    el.hidden=!visible||!value;
    for(const control of controls){
      const b=$(control);
      if(!b)continue;
      const ids=new Set((b.getAttribute("aria-describedby")||"").split(/\s+/).filter(Boolean));
      if(value)ids.add(id);else ids.delete(id);
      if(ids.size)b.setAttribute("aria-describedby",[...ids].join(" "));else b.removeAttribute("aria-describedby");
    }
  }
  function syncZoomOutline(editing,layer,reposition=true){
    editorOutline.hidden=!($("move-transform").checked&&editing&&editorMode==="select"&&editorSelected&&!editorHand&&compositionActive()&&layer?.visible!==false);
    if(reposition&&!editorOutline.hidden)editorOutlineSync();
  }
  function syncEditorControls(){
    const img=editorImage(),layer=editorLayer(),can=editorCanEdit(),locked=!!layer?.locked,masked=state.brushOn||reviewingMask;
    const masking=state.brushOn||layerMaskOpening;
    if(readOutpaint()&&!state.brushOn)editorMode="expand";
    if(state.brushOn)editorMode="mask";
    const editing=can&&(!locked||editorMode==="crop")&&!masked&&editorMode!=="expand";
    $("editor-mode-bar").hidden=!hasDocumentCanvas()&&!can&&!editorCommitting&&!state.brushOn&&!backgroundMode&&backgroundTab.hidden&&upscaleTab.hidden&&$("result-img").hidden;
    for(const b of $("editor-mode-bar").querySelectorAll("[data-editor-mode]")){
      const mode=b.dataset.editorMode,selectionTool=mode==="mask";
      const active=selectionTool?state.brushOn&&!bgCorrection:mode===editorMode;
      b.setAttribute("aria-pressed",String(!backgroundMode&&active));
      b.disabled=editorCommitting||!!editorGesture||compositionBusy||layerMaskOpening||drawingPointer!==null||locked&&!["select","crop","expand"].includes(mode)||(!can&&!masking&&!(backgroundMode&&!bgBusy&&!bgCorrection&&!bgOpeningCorrection&&!aiPreview))||mode==="expand"&&hasReferences();
      b.removeAttribute("data-reference-conflict");
      b.removeAttribute("aria-disabled");b.removeAttribute("aria-describedby");if(selectionTool)b.title="Select an edit area";
    }
    const target=$("editor-tool-target"),canvasScope=!layer?.path||editorMode==="crop"||editorMode==="expand"||editorHand;
    const targetText=canvasScope?"Canvas":"Layer: "+layer.name;
    if(target.textContent!==targetText){target.textContent=targetText;target.title=targetText;}
    target.hidden=!hasDocumentCanvas();
    const pending=editorPending;
    const cropActive=Boolean((editing||editorCommitting)&&editorMode==="crop"&&pending?.kind==="crop"),desktopCrop=cropActive;
    const context=Boolean((can||editorCommitting)&&!locked&&!state.brushOn&&(editorCommitting||pending||editorMode!=="select"&&editorMode!=="mask"));
    $("editor-context-bar").hidden=!context||cropActive;
    syncCropPanel(cropActive);
    $("editor-context-label").textContent=editorCommitting?"Saving edit…":editorMode==="expand"?"Drag borders to expand; Esc discards":editorMode==="crop"?"Crop canvas":"";
    $("editor-apply").hidden=true;$("editor-apply").disabled=true;
    $("editor-cancel").hidden=editorMode!=="expand";$("editor-cancel").disabled=editorCommitting;$("editor-cancel").textContent="Reset";
    $("crop-panel-actions").textContent=editorCommitting?"Saving crop…":"Applies to the whole canvas. Leaving Crop applies changes; Esc discards.";
    $("move-options").hidden=true;$("move-top-controls").hidden=!(can&&editorMode==="select"&&!backgroundMode&&!masked);for(const id of ["move-auto","move-transform","move-snap"]){$(id+"-button").setAttribute("aria-pressed",String($(id).checked));$(id+"-button").disabled=!!editorGesture||editorCommitting;}$("move-align-button").disabled=!compositionActive()||layer?.visible===false||locked||positionLocked(selectedLayerId)||!!editorGesture||editorCommitting; $("move-lock").checked=positionLocked(selectedLayerId); $("move-all").checked=locked; syncZoomOutline(editing,layer,false);
    // A saving crop has no editable controls, but its frame stays visible
    // until the committed image is ready to take over.
    editorCrop.hidden=!cropActive;
    editorCanvas.hidden=compositionActive()||!((editing||editorCommitting)&&pending?.kind==="crop"&&cropTransformed(pending));
    previewStage.toggleAttribute("data-editor-pixels",!editorCanvas.hidden);
    previewStage.toggleAttribute("data-editor-alpha",!!layer?.pixelEdited&&!img.hidden&&!backgroundMode);
    previewStage.toggleAttribute("data-editor-crop",cropActive);
    previewStage.toggleAttribute("data-crop-source",cropActive&&!!pending?.reopened);
    previewStage.toggleAttribute("data-crop-panning",editorGesture?.type==="crop-pan");
    if(!editorOutline.hidden||!editorCrop.hidden)editorOutlineSync();
    $("editor-navigation").hidden=!(hasDocumentCanvas()||img.naturalWidth&&!img.hidden||!$("result-img").hidden||!$("bg-original").hidden||state.brushOn||layer?.undoRevisions?.length||layer?.redoRevisions?.length);
    $("editor-hand").disabled=cropActive||$("editor-navigation").hidden||!!editorGesture||editorCommitting;
    if(editorCommitting)$("download-result").hidden=true;
    editorNavSync();
    if(workspaceReady)syncReactReferences();
    for(const [id,row] of workspaceRows){const l=layerById(id);if(!l)continue;row.querySelector(".input-remove").disabled=layerSwitchBlocked()||!!editorGesture||!!l.locked;const reorderable=!l.referenceOnly&&canReorderLayers();row.toggleAttribute("data-reorderable",reorderable);row.querySelector(".layer-drag-handle").disabled=!reorderable;syncLayerTileControls(row,l);}
    syncLayerPreviewOpacity();syncLayerRevisionButtons();syncCompositionView();
    // Layer actions live on their tiles.
    // Existing mask UI remains the specialized editor. Its old entry moves into Edit.
    $("mask-control").hidden=true;
    if(backgroundMode&&docState.result?.mode==="background"&&!bgCorrection){$("mask-control").hidden=true;$("tool-correct-cutout").hidden=false;$("tool-correct-cutout").disabled=bgBusy||bgOpeningCorrection;}
    // Keep AI operations distinct from selection and protect unapplied pixel edits.
    for(const b of [$("tool-brush"),$("save-current-asset")])b.disabled=Boolean(editorGesture||locked||editorCommitting);
    if(editorGesture||editorCommitting||locked){
      for(const b of [backgroundTab,upscaleTab,$("tool-correct-cutout")])b.disabled=true;
    }
  }
  async function setEditorMode(mode){
    const selecting=mode==="mask";
    if(mode==="crop"&&editorMode==="crop"&&editorPending?.kind==="crop")return;
    if(editorPending&&!await finishLocalEditor())return;
    if(backgroundMode){if(bgBusy||bgCorrection||bgOpeningCorrection)return;if(aiPreview){queueNotice("Apply or discard the preview first.");return;}leaveBackgroundMode();updatePreview();}
    if(!selecting&&(layerMaskMode||state.brushOn||reviewingMask)&&!await leaveMaskForTool())return;
    if(mode!=="expand"&&readOutpaint())resetOutpaint(false);
    if(mode!=="select"&&!editorCanEdit())return;
    if(!["select","crop","expand"].includes(mode)&&editorLayer()?.locked)return;
    if(selecting){
      if(!state.brushOn){
        maskTools.find(b=>b.dataset.maskTool===(layerMaskMode?"eraser":"brush"))?.click();
        $("tool-brush").disabled=false;$("tool-brush").click();
      }
      else syncEditorControls();
      return;
    }
    editorMode=mode;editorSelected=true;editorHand=false;editorZoom=1;editorPan={x:0,y:0};
    if(mode==="crop"){editorPending=newCrop();editorUpdate();}
    updatePreview();
  }
  function cancelEditor(){
    if(editorCommitting)return;
    clearTimeout(editorNudgeTimer);editorNudgeTimer=null;
    if(editorMode==="expand")resetOutpaint(false);
    if(editorPending?.kind==="crop")writeSession(localCropDraftKey,null);
    const pointer=editorGesture?.id;editorGesture=null;
    if(pointer!=null&&previewStage.hasPointerCapture(pointer))previewStage.releasePointerCapture(pointer);
    editorPending=null;editorMode="select";editorSelected=true;editorHand=false;editorCanvas.hidden=true;
    updatePreview();
  }
  function localEditChanged(p){
    return p?.kind==="crop"?cropChanged(p):p?.kind==="transform"?JSON.stringify(p.t)!==JSON.stringify(editorBase()):!!p;
  }
  async function finishLocalEditor(){
    clearTimeout(editorNudgeTimer);editorNudgeTimer=null;

    const p=editorPending;
    if(p?.kind==="crop"){stopCanvasZoomMotion();stopCropMotion();}
    if(!p)return true;
    if(editorGesture){queueNotice("Finish the current gesture first.");return false;}
    if(!localEditChanged(p)){cancelEditor();return true;}
    return applyEditor();
  }
  function applyEditor(){
    const p=editorPending,layer=editorLayer();
    if(!p)return true;
    if(editorCommitting)return false;
    if(p.kind==="crop"&&p.document)return commitDocumentCrop(p);
    if(p.id!==layer?.id||p.source!==layer.path||pendingLayerEdit(layer.id))return false;
    if(p.kind==="crop")return commitLayerCrop(p,layer);
    if(p.kind!=="transform"||!compositionActive()||layer.locked||layer.visible===false)return false;
    documentCommands.commit("Transform",()=>{
    const {x,y,w,h,angle}=p.t;
      layer.placement={x,y,w,h,angle};});
    editorPending=null;persistWorkspaceLayers();updatePreview();syncLayerPanel();return true;
  }
  function editorTransformView(){
    const img=editorImage(),composed=compositionActive(),d=composed?compositionSize:{width:img.naturalWidth,height:img.naturalHeight};
    const b=(composed?compCanvas():previewStage).getBoundingClientRect();
    return {b,d};
  }
  function editorPoint(e,{b,d}=editorTransformView()){
    return {x:(e.clientX-b.left)/b.width*d.width,y:(e.clientY-b.top)/b.height*d.height};
  }
  function resizeLayerFromHandle(o,type,dx,dy,dim,free,locked){
    const angle=o.angle*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    const u=dx*c+dy*s,v=-dx*s+dy*c;
    const sx=type.includes("e")?1:type.includes("w")?-1:0,sy=type.includes("s")?1:type.includes("n")?-1:0;
    const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
    let w,h;
    if((sx||sy)&&!free){
      // Project onto the original diagonal. Grabbing anywhere inside the handle
      // has zero initial displacement, and perpendicular motion does not resize.
      const scale=clamp(1+(sx*o.w*u+sy*o.h*v)/((sx?o.w*o.w:0)+(sy?o.h*o.h:0)),
        Math.max(1/o.w,1/o.h),Math.max(1,Math.min(dim.width*4/o.w,dim.height*4/o.h)));
      w=o.w*scale;h=o.h*scale;
    }else{
      w=clamp(o.w+sx*u,1,Math.max(o.w,dim.width*4));
      h=clamp(o.h+sy*v,1,Math.max(o.h,dim.height*4));
    }
    // Keeping the opposite corner (or edge midpoint) fixed requires moving
    // the center in rotated layer space, not adjusting unrotated top/left.
    const a=sx*(w-o.w)/2,b=sy*(h-o.h)/2;
    return {w,h,x:locked?o.x:o.x+(o.w-w)/2+a*c-b*s,y:locked?o.y:o.y+(o.h-h)/2+a*s+b*c};
  }
  function editorUpdate(){
    editorPreview();editorOutlineSync();syncEditorControls();persistCropDraft();
  }
  function showMoveGuides(x,y){for(const [axis,v] of [["x",x],["y",y]]){let line=document.getElementById("move-guide-"+axis);if(!line){line=document.createElement("div");line.id="move-guide-"+axis;line.className="move-snap-guide";line.hidden=true;previewStage.append(line);}line.hidden=v===null||!compositionSize;if(!line.hidden){const horizontal=axis==="x",size=horizontal?compositionSize.width:compositionSize.height,pan=horizontal?editorPan.x:editorPan.y;line.style[horizontal?"left":"top"]="calc("+(((v/size-.5)*editorZoom+.5)*100)+"% + "+pan+"px)";}}}
  function editorPointerDown(e){
    if(e.button!==0||editorGesture||editorCommitting||state.brushOn||bgCorrection||e.target.closest("#split-wrap"))return;
    if(editorHand&&editorZoom>1&&e.target.closest("#preview-stage")&&!e.target.closest("button,a")){
      editorGesture={id:e.pointerId,type:"pan",x:e.clientX,y:e.clientY,start:{...editorPan}};
    }else{
      if(!editorCanEdit()||editorLayer()?.locked&&editorMode!=="crop"||state.brushOn||reviewingMask||readOutpaint()||editorHand||(!compositionActive()&&editorZoom!==1)||editorMode==="expand"||editorMode==="mask")return;
      const handle=e.target.closest("[data-transform]");
      if(editorMode==="select"){
        if(!compositionActive()||editorLayer()?.visible===false)return;
        stopCanvasZoomMotion();cancelSliderZoom();
        const view=editorTransformView(),point=editorPoint(e,view);
        if(compositionActive()&&e.target===compCanvas()&&!handle){const hit=compositionHit(point);if(hit&&hit.id!==selectedLayerId&&$("move-auto").checked){selectWorkspaceLayer(hit.id);return;}if(!hit)return;}if(!handle&&e.target!==editorImage()&&e.target!==editorCanvas&&e.target!==compCanvas())return;if(compositionActive()&&editorLayer()?.visible===false)return;
        editorSelected=true;
        if((!handle||handle.dataset.transform==="move")&&positionLocked(selectedLayerId)){editorOutlineSync();return;} const t=editorTransform(),type=handle?.dataset.transform||"move";
        editorGesture={id:e.pointerId,type,point,view,start:{...t},x:e.clientX,y:e.clientY};
      }else if(editorMode==="crop"){
        const p=editorPending;if(p?.kind!=="crop")return;
        const handle=e.target.closest("[data-crop-handle]");
        if(!handle&&e.target.closest("button,a"))return;
        stopCanvasZoomMotion();stopCropMotion();const view=cropViewport(p);
        editorGesture={id:e.pointerId,type:handle?"crop-resize":"crop-pan",handle:handle?.dataset.cropHandle,
          x:e.clientX,y:e.clientY,view,start:{...p.rect},cropBefore:cropSnapshot(p)};
      }else return;
    }
    e.preventDefault();e.stopPropagation();previewStage.setPointerCapture(e.pointerId);editorUpdate();
  }
  function editorPointerMove(e){
    const g=editorGesture;if(!g||g.id!==e.pointerId)return;
    e.preventDefault();e.stopPropagation();
    if(g.type==="pan"){
      const b=previewStage.getBoundingClientRect(),clamp=(v,m)=>Math.max(-m,Math.min(m,v));
      editorPan={x:clamp(g.start.x+e.clientX-g.x,b.width*(editorZoom-1)/2),y:clamp(g.start.y+e.clientY-g.y,b.height*(editorZoom-1)/2)};editorNavSync();return;
    }
    if(g.type.startsWith("crop-")){
      const p=editorPending;if(p?.kind!=="crop")return;
      const {scale,d,b,left,top}=g.view,dx=(e.clientX-g.x)/scale,dy=(e.clientY-g.y)/scale;
      if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<1&&!g.moved)return;
      g.moved=true;
      if(g.type==="crop-resize"){
        // Restrict handle movement to the visible part of the image.
        const minX=Math.max(0,-left/scale),minY=Math.max(0,-top/scale);
        const maxX=Math.min(d.w,(b.width-left)/scale),maxY=Math.min(d.h,(b.height-top)/scale);
        const r=cropResize({...g.start,x:g.start.x-minX,y:g.start.y-minY},g.handle,dx,dy,{w:maxX-minX,h:maxY-minY},cropRatio(p));
        p.rect={...r,x:r.x+minX,y:r.y+minY};
      }else{
        p.rect={...g.start,x:cropClamp(g.start.x-dx,0,d.w-g.start.w),y:cropClamp(g.start.y-dy,0,d.h-g.start.h)};
      }
      paintCropViewport(p,cropViewport(p,b));return;
    }else{
      if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<1&&!g.moved)return;
      g.moved=true;
      const p=editorPoint(e,g.view);
      const t=editorPending.t,o=g.start,dx=p.x-g.point.x,dy=p.y-g.point.y;
      if(g.type==="move"){showMoveGuides(null,null);t.x=o.x+dx;t.y=o.y+dy;if($("move-snap").checked&&!e.altKey&&hasDocumentCanvas()){const k=8*compositionSize.width/g.view.b.width;const snap=(v,a)=>a.reduce((b,n)=>Math.abs(n-v)<Math.abs(b-v)?n:b,Infinity);const xs=[0,(compositionSize.width-t.w)/2,compositionSize.width-t.w],ys=[0,(compositionSize.height-t.h)/2,compositionSize.height-t.h];for(const l of compLayers().filter(l=>l.path&&l.id!==selectedLayerId)){const q=compPlacement(l);xs.push(q.x,q.x+q.w-t.w,q.x+(q.w-t.w)/2,q.x+q.w,q.x-t.w);ys.push(q.y,q.y+q.h-t.h,q.y+(q.h-t.h)/2,q.y+q.h,q.y-t.h);}const x=snap(t.x,xs),y=snap(t.y,ys);const sx=Math.abs(x-t.x)<=k,sy=Math.abs(y-t.y)<=k;if(sx)t.x=x;if(sy)t.y=y;showMoveGuides(sx?t.x:null,sy?t.y:null);}}
      else if(g.type==="rotate"){const cx=o.x+o.w/2,cy=o.y+o.h/2;const angle=q=>Math.atan2(q.y-cy,q.x-cx);t.angle=o.angle+(angle(p)-angle(g.point))*180/Math.PI;}
      else {
        // Edge handles resize one axis; corners keep their proportional default.
        const stretch=g.type.length===1?!e.shiftKey:e.shiftKey;
        Object.assign(t,resizeLayerFromHandle(o,g.type,dx,dy,g.view.d,stretch,positionLocked(selectedLayerId)));
      }
    }
    editorPreview();editorOutlineSync();
  }
  function editorPointerUp(e){showMoveGuides(null,null);
    if(editorGesture?.id!==e.pointerId)return;const g=editorGesture;editorGesture=null;
    if(previewStage.hasPointerCapture(e.pointerId))previewStage.releasePointerCapture(e.pointerId);
    if(g.type==="pan"){
      if(e.type!=="pointerup")editorPan=g.start;
      syncEditorControls();return;
    }
    if(g.type.startsWith("crop-")){
      const p=editorPending;
      if(p?.kind==="crop"){
        if(e.type!=="pointerup")Object.assign(p,g.cropBefore);
        else if(g.moved&&g.type==="crop-resize")p.zoom=null;
        cropRecord(p,g.cropBefore);editorUpdate();
      }
      return;
    }
    if(e.type!=="pointerup"){
      cancelEditor();return;
    }
    void finishLocalEditor();
  }
  const canvasZoomContext=()=>({project:activeProject,layer:selectedLayerId,mode:editorMode,mask:state.brushOn,correction:bgCorrection});
  const sameZoomContext=state=>{
    const now=canvasZoomContext();
    return state.project===now.project&&state.layer===now.layer&&state.mode===now.mode&&state.mask===now.mask&&state.correction===now.correction;
  };
  function stopCanvasZoomMotion(){
    const motion=zoomMotion;
    cancelAnimationFrame(zoomMotionFrame);zoomMotionFrame=0;zoomMotion=null;
    if(motion?.crop&&editorPending===motion.crop){cropRecord(motion.crop,motion.before);persistCropDraft();syncCropPanel(true);}
  }
  function cancelSliderZoom(){
    cancelAnimationFrame(zoomSliderFrame);zoomSliderFrame=0;zoomSliderRequest=null;
  }
  function boundedCanvasZoom(value,fitScale){
    const limits=navZoomLimits(fitScale);
    return Math.max(limits.min,Math.min(limits.max,value));
  }
  function paintCanvasZoom(value,anchor=null,view=null){
    if(editorPending?.kind==="crop"){stopCropMotion();paintCropZoom(editorPending,value,view?.rect);return;}
    if(state.brushOn||bgCorrection){zoomMask(value,anchor);editorNavSync(false,view?.fitScale);if(brushPointer)paintBrushPointer();return;}
    if(value===editorZoom)return;
    const rect=view?.rect||previewStage.getBoundingClientRect(),w=rect.width,h=rect.height;
    const x=anchor?anchor.clientX-rect.left-w/2:0,y=anchor?anchor.clientY-rect.top-h/2:0;
    const ratio=value/editorZoom,clamp=(v,m)=>Math.max(-m,Math.min(m,v));
    editorPan={
      x:clamp(anchor?x+(editorPan.x-x)*ratio:editorPan.x,Math.max(0,w*(value-1)/2)),
      y:clamp(anchor?y+(editorPan.y-y)*ratio:editorPan.y,Math.max(0,h*(value-1)/2))
    };
    editorZoom=value;
    const layer=editorLayer();
    syncZoomOutline(editorCanEdit()&&!layer?.locked&&!reviewingMask,layer);
    editorNavSync(false,view?.fitScale);
  }
  function fitCropFrame(){
    const p=editorPending;if(p?.kind!=="crop"||editorGesture||editorCommitting)return;
    stopCanvasZoomMotion();stopCropMotion();p.zoom=null;editorUpdate();
  }
  async function editorZoomTo(value){
    if(editorPending?.kind==="crop"){fitCropFrame();return;}
    stopCanvasZoomMotion();cancelSliderZoom();
    if(!(state.brushOn||bgCorrection)){
      if(editorMode==="expand"&&!backgroundMode)return;
      if(editorPending&&!await finishLocalEditor())return;
    }
    paintCanvasZoom(boundedCanvasZoom(value));
  }
  async function fitCanvas(){
    if(editorPending?.kind==="crop"){fitCropFrame();return;}
    await editorZoomTo(1);
    if(editorZoom===1&&(editorPan.x||editorPan.y)){
      editorPan={x:0,y:0};editorNavSync(false);if(!editorOutline.hidden)editorOutlineSync();
    }
  }
  async function animateCanvasZoom(value,anchor=null,slider=false){
    const crop=editorPending?.kind==="crop"?editorPending:null;
    if((editorPending&&!crop)){if(!anchor)await editorZoomTo(value);return;}
    if(editorGesture||drawingPointer!==null||panDrag||editorMode==="expand"&&!backgroundMode)return;
    cancelSliderZoom();
    const ongoing=zoomMotion&&sameZoomContext(zoomMotion)&&zoomMotion.slider===slider;
    const view=ongoing?zoomMotion.view:{rect:previewStage.getBoundingClientRect(),fitScale:navFitScale()};
    const from=navZoomValue(),to=boundedCanvasZoom(value,view.fitScale);
    if(ongoing&&zoomMotion.to===to)return;
    if(matchMedia("(prefers-reduced-motion: reduce)").matches){
      stopCanvasZoomMotion();const before=crop&&cropSnapshot(crop);paintCanvasZoom(to,anchor,view);
      if(crop){cropRecord(crop,before);persistCropDraft();syncCropPanel(true);}return;
    }
    const now=performance.now(),duration=slider?80:145,tau=slider?16:29;
    // Retarget the running frame loop instead of cancelling it on every trackpad event.
    if(ongoing){Object.assign(zoomMotion,{to,anchor,end:now+duration});return;}
    stopCanvasZoomMotion();
    if(Math.abs(to-from)<.00001)return;
    const motion={...canvasZoomContext(),to,anchor,slider,view,end:now+duration,last:now,crop,before:crop&&cropSnapshot(crop)};
    zoomMotion=motion;
    const tick=frame=>{
      if(zoomMotion!==motion)return;
      if(!sameZoomContext(motion)||editorGesture||drawingPointer!==null||panDrag){stopCanvasZoomMotion();return;}
      const current=crop?cropViewport(crop,motion.view.rect).zoom:navZoomValue(),gap=Math.log(motion.to/current),dt=Math.max(0,frame-motion.last);
      motion.last=frame;
      const done=frame>=motion.end||Math.abs(gap)<.00025;
      paintCanvasZoom(done?motion.to:current*Math.exp(gap*(1-Math.exp(-dt/tau))),motion.anchor,motion.view);
      if(done)stopCanvasZoomMotion();else zoomMotionFrame=requestAnimationFrame(tick);
    };
    zoomMotionFrame=requestAnimationFrame(tick);
  }
  function canvasZoomTarget(){return zoomMotion&&sameZoomContext(zoomMotion)?zoomMotion.to:navZoomValue();}
  function stepCanvasZoom(factor){void animateCanvasZoom(canvasZoomTarget()*factor);}
  function canvasWheelZoom(event){
    if(event.currentTarget===previewStage&&(state.brushOn||bgCorrection))return;
    const crop=editorPending?.kind==="crop";
    if(!event.deltaY||!crop&&(!currentNavPhoto()||editorPending)||editorGesture||drawingPointer!==null||panDrag||editorMode==="expand"&&!backgroundMode)return;
    event.preventDefault();
    const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?previewStage.clientHeight:1);
    const limit=crop?240:120;
    const delta=cropClamp(pixels,-limit,limit);
    void animateCanvasZoom(canvasZoomTarget()*Math.exp(-delta/(crop?2300:850)),{clientX:event.clientX,clientY:event.clientY});
  }
  function queueSliderZoom(value){
    zoomSliderRequest={...canvasZoomContext(),value};
    if(zoomSliderFrame)return;
    zoomSliderFrame=requestAnimationFrame(()=>{
      const request=zoomSliderRequest;
      zoomSliderFrame=0;zoomSliderRequest=null;
      if(sameZoomContext(request))void animateCanvasZoom(request.value,null,true);
    });
  }
  function wireExtraStudioTools(){
    const trigger=$("studio-more-tools"),menu=$("studio-tools-menu"),bar=$("editor-mode-bar");
    document.body.append(menu);
    const tools=[
      ['[data-editor-mode=expand]',"Expand","expand"],
      ["#mode-background","Background","background"],
      ["#mode-upscale","Upscale","upscale"]
    ].map(([selector,label,icon])=>({control:bar.querySelector(selector),label,icon}));
    const open=()=>menu.matches(":popover-open");
    const close=(restore=false)=>{
      if(open())menu.hidePopover();
      trigger.setAttribute("aria-expanded","false");
      if(restore&&trigger.getClientRects().length)trigger.focus({preventScroll:true});
    };
    function updateCurrent(){
      const active=tools.find(({control})=>!control.hidden&&control.getAttribute("aria-pressed")==="true");
      trigger.toggleAttribute("data-active-tool",!!active);
      trigger.setAttribute("aria-label",active?"More tools, active: "+active.label:"More tools");
      if(open()&&bar.hidden)close();
    }
    const changes=new MutationObserver(updateCurrent);
    changes.observe(bar,{attributes:true,attributeFilter:["hidden"]});
    for(const {control} of tools)changes.observe(control,{attributes:true,attributeFilter:["aria-pressed","hidden"]});
    trigger.onclick=()=>{
      if(open()){close(true);return;}
      const items=tools.filter(({control})=>!control.hidden).map(({control,label,icon})=>({
        label,icon,disabled:control.disabled,
        checked:control.getAttribute("aria-pressed")==="true",
        separated:label==="Background",
        action:()=>control.click()
      }));
      StudioReact.menu(menu,{items,onClose:()=>close(true)});
      menu.showPopover({source:trigger});
      const bounds=trigger.getBoundingClientRect();
      menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,bounds.right-menu.offsetWidth))+"px";
      const below=bounds.bottom+6,above=bounds.top-menu.offsetHeight-6;
      menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,below+menu.offsetHeight<=innerHeight-8?below:above>=8?above:below))+"px";
      trigger.setAttribute("aria-expanded","true");
      (menu.querySelector('[aria-checked="true"]:not(:disabled)')||menu.querySelector("button:not(:disabled)"))?.focus({preventScroll:true});
    };
    menu.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();close(true);}});
    menu.addEventListener("toggle",()=>{if(!open())trigger.setAttribute("aria-expanded","false");});
    window.addEventListener("fibo-library-view-changed",()=>{if(document.body.dataset.workspaceView!=="studio")close();});
    updateCurrent();
  }
  let layerMenuAnchor=null;
  function closeLayerActions(restore=false){
    const menu=$("layer-action-menu"),anchor=layerMenuAnchor;
    if(menu.matches(":popover-open"))menu.hidePopover();
    if(anchor)anchor.setAttribute("aria-expanded","false");layerMenuAnchor=null;
    if(restore)anchor?.focus({preventScroll:true});
  }
  function setLayerLock(layer,mode){if(!canChangeLayerControls())return;documentCommands.commit("Change layer lock",()=>{layer.locked=mode==="all";layer.positionLocked=mode==="position";});persistWorkspaceLayers();syncLayerPanel();updatePreview();syncEditorControls();}
  function openMoveMenu(anchor,items,grid=false){
    const menu=$("layer-action-menu");if(layerMenuAnchor===anchor&&menu.matches(":popover-open")){closeLayerActions(true);return;}closeLayerActions();layerMenuAnchor=anchor;anchor.setAttribute("aria-expanded","true");menu.toggleAttribute("data-align-grid",grid);
    StudioReact.menu(menu,{items:items.map(x=>({label:x.label,markup:x.icon,checked:x.active,action:x.run})),variant:grid?"matrix":"layer",onClose:()=>closeLayerActions(true)});
    menu.showPopover({source:anchor});const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.left))+"px";menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,r.bottom+6))+"px";menu.querySelector("button")?.focus();
  }
  function openLockOptions(id,anchor){const l=layerById(id);if(!l)return;const mode=l.locked?"all":l.positionLocked?"position":"none";openMoveMenu(anchor,[{label:"Unlocked",icon:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0"/>',active:mode==="none",run:()=>setLayerLock(l,"none")},{label:"Lock position",icon:'<path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',active:mode==="position",run:()=>setLayerLock(l,"position")},{label:"Lock all",icon:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',active:mode==="all",run:()=>setLayerLock(l,"all")}]);}
  async function frameLayer(id,fill){
    if(editorPending&&!await finishLocalEditor())return;
    const l=layerById(id);
    if(!l?.path||l.referenceOnly||l.locked||l.positionLocked||!hasDocumentCanvas()||layerSwitchBlocked()||editorGesture||hasMask||state.brushOn||readOutpaint()||backgroundMode)return;
    const old=compPlacement(l),{width:cw,height:ch}=compositionSize,im=compImage(l.path)?.image;
    const {width:w,height:h}=layerPixelSize(l,im);
    const rad=old.angle*Math.PI/180,cos=Math.abs(Math.cos(rad)),sin=Math.abs(Math.sin(rad));
    const s=fill?Math.max((cw*cos+ch*sin)/w,(cw*sin+ch*cos)/h):Math.min(cw/(w*cos+h*sin),ch/(w*sin+h*cos));
    const placement={x:(cw-w*s)/2,y:(ch-h*s)/2,w:w*s,h:h*s,angle:old.angle};
    if(Object.keys(placement).every(k=>Math.abs(old[k]-placement[k])<.001))return;
    documentCommands.commit(fill?"Fill canvas with layer":"Fit layer to canvas",()=>{l.placement=placement;});persistWorkspaceLayers();updatePreview();syncLayerPanel();
  }
  function openLayerActions(id,anchor,event){
    const layer=layerById(id);if(!layer)return;
    const menu=$("layer-action-menu");if(layerMenuAnchor===anchor&&menu.matches(":popover-open")&&!event){closeLayerActions(true);return;}
    closeLayerActions();layerMenuAnchor=anchor;anchor.setAttribute("aria-expanded","true");const items=[];menu.removeAttribute("data-align-grid");
    const blocked=layerSwitchBlocked()||!!editorGesture,selectionBusy=state.brushOn||layerMaskOpening||!!readOutpaint();
    const icons={rename:"<path d='m15 5 4 4M4 20l4-1L20 7l-4-4L4 15z'/>",lock:"<rect x='5' y='11' width='14' height='10' rx='2'/><path d='M8 11V7a4 4 0 0 1 8 0v4'/>",unlock:"<rect x='5' y='11' width='14' height='10' rx='2'/><path d='M8 11V7a4 4 0 0 1 8 0'/>",copy:"<rect x='8' y='8' width='12' height='12' rx='2'/><path d='M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2'/>",up:"<path d='M12 19V5m-6 6 6-6 6 6'/>",down:"<path d='M12 5v14m-6-6 6 6 6-6'/>"};
    const item=(key,label,action,disabled=false)=>items.push({key,label,action,disabled,markup:icons[key]||icons.copy});
    item("rename","Rename",()=>{
      const row=layer.referenceOnly?[...$("workspace-reference-list").querySelectorAll("[data-layer-id]")].find(el=>el.dataset.layerId===id):workspaceRows.get(id);
      row?.querySelector(".layer-name")?.dispatchEvent(new KeyboardEvent("keydown",{key:"F2",bubbles:true,cancelable:true}));
    },blocked);
    if(!layer.referenceOnly){
      const stack=compLayers(),index=stack.findIndex(l=>l.id===id);
      for(const [delta,key,label] of [[-1,"up","Move layer up"],[1,"down","Move layer down"]]){
        const target=stack[index+delta];
        item(key,label,()=>{
          if(!target)return;
          const before=new Map([...workspaceRows].map(([id,row])=>[id,row.getBoundingClientRect()]));
          if(commitLayerOrder(id,target.id,delta>0)){
            settleLayerRows(before);anchor.focus({preventScroll:true});
            $("workspace-layer-status").textContent=layer.name+" moved to position "+(index+delta+1)+" of "+stack.length+".";
          }
        },!target||!canReorderLayers());
      }
      item("copy","Duplicate",()=>duplicateEditorLayer(id),blocked||selectionBusy);
    }
    item("reference",layer.referenceOnly?"Add to canvas":"Move to references",()=>{documentCommands.commit("Move layer",()=>{layer.referenceOnly=!layer.referenceOnly;if(layer.referenceOnly&&layer.path&&!hasCanvasImageLayers()&&compositionSize?.manual!==true)compositionSize=null;});if(layer.referenceOnly&&selectedLayerId===id){const next=compLayers().find(l=>l.path)||compLayers()[0];if(next)selectWorkspaceLayer(next.id,true);else selectNoCanvasLayer();}else if(!layer.referenceOnly)selectWorkspaceLayer(layer.id,true);persistWorkspaceLayers();syncLayerPanel();updatePreview();},blocked||selectionBusy);
    if(!layer.referenceOnly&&layer.path){
      items.push({key:"blend-mode",label:"Blend mode",disabled:blocked||selectionBusy||layer.locked,field:{ariaLabel:"Blend mode for "+layer.name,value:layer.blendMode||"source-over",options:Array.from(compositionBlendModes).map(value=>[value,value==="source-over"?"Normal":value.replace(/-/g," ").replace(/^./,c=>c.toUpperCase())]),change(value){documentCommands.commit("Blend mode",()=>{layer.blendMode=value;});persistWorkspaceLayers();syncLayerPanel();updatePreview();closeLayerActions(true);}}});
      if(hasDocumentCanvas()){
        const cannotFrame=blocked||selectionBusy||layer.locked||layer.positionLocked||backgroundMode;
        item("fit-canvas","Fit layer to canvas",()=>void frameLayer(id,false),cannotFrame);
        item("fill-canvas","Fill canvas with layer",()=>void frameLayer(id,true),cannotFrame);
      }
      if(layer.placement)item("transform-reset","Reset transform",()=>{documentCommands.commit("Reset transform",()=>{delete layer.placement;});persistWorkspaceLayers();updatePreview();},blocked||selectionBusy||layer.locked);
      item("mask",layer.maskPath?"Edit layer mask":"Add layer mask",()=>void startCompositionMask(id),blocked||selectionBusy||layer.locked);
      if(layer.maskPath||currentPendingMask(layer)){
        item("mask-toggle",layer.maskDisabled?"Enable mask":"Disable mask",()=>{documentCommands.commit("Toggle mask",()=>{layer.maskDisabled=!layer.maskDisabled;});persistWorkspaceLayers();scheduleCompositionRender();},blocked||selectionBusy||layer.locked);
        item("mask-invert","Invert mask",()=>{documentCommands.commit("Invert mask",()=>{layer.maskInvert=!layer.maskInvert;});persistWorkspaceLayers();scheduleCompositionRender();},blocked||selectionBusy||layer.locked||!!currentPendingMask(layer));
        item("mask-remove","Remove mask",()=>{documentCommands.commit("Remove mask",()=>{delete layer.pendingMaskId;delete layer.maskPath;delete layer.maskInvert;delete layer.maskDisabled;});persistWorkspaceLayers();scheduleCompositionRender();},blocked||selectionBusy||layer.locked);
      }
    }
    StudioReact.menu(menu,{items,variant:"layer",onClose:()=>closeLayerActions(true)});
    menu.showPopover({source:anchor});const bounds=anchor.getBoundingClientRect(),x=event?.clientX??bounds.right-menu.offsetWidth,y=event?.clientY??bounds.bottom+4;
    menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,x))+"px";menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,y))+"px";menu.querySelector("button:not(:disabled)")?.focus();
  }
  async function duplicateEditorLayer(id=selectedLayerId){if(editorPending&&!await finishLocalEditor())return;
    const l=layerById(id);if(!l||editorPending||layerSwitchBlocked()||hasMask||state.brushOn||readOutpaint())return;
    let copy;documentCommands.commit("Duplicate layer",()=>{copy=JSON.parse(JSON.stringify(l));copy.id=newLayerId();copy.name=(l.name+" copy").slice(0,120);copy.locked=false;workspaceLayers.splice(workspaceLayers.indexOf(l),0,copy);});selectWorkspaceLayer(copy.id,true);
  }

  function editorFullscreenActive(){return !!document.fullscreenElement||document.body.hasAttribute("data-canvas-fullscreen");}
  function setCanvasFullscreen(active){
    document.body.toggleAttribute("data-canvas-fullscreen",active);
    syncNavZoom();requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")));
  }
  async function toggleEditorFullscreen(){
    if(document.body.hasAttribute("data-canvas-fullscreen")){setCanvasFullscreen(false);return;}
    if(document.fullscreenElement){await document.exitFullscreen().catch(()=>{});return;}
    try{const results=previewStage.closest(".results");if(!results?.requestFullscreen)throw Error("Unavailable");await results.requestFullscreen();}
    catch{setCanvasFullscreen(true);}
  }
  function wireEditorBottomBar(){
    const links=[["editor-zoom-menu","editor-zoom-level",renderZoomMenu]];
    for(const [id,anchor,prepare] of links){
      const panel=$(id);panel.addEventListener("beforetoggle",e=>{if(e.newState==="open")prepare();});
      panel.addEventListener("toggle",e=>{if(e.newState==="open"){positionNavPopover(panel,$(anchor));(panel.querySelector('[aria-pressed="true"]:not(:disabled)')||panel.querySelector("button:not(:disabled)"))?.focus({preventScroll:true});}});
      window.addEventListener("resize",()=>{if(panel.matches(":popover-open"))positionNavPopover(panel,$(anchor));});
    }
    $("editor-fit").onclick=()=>void fitCanvas();
    $("editor-zoom-slider").oninput=e=>{
      const limits=navZoomLimits(),t=Number(e.target.value)/1000,value=limits.min*Math.pow(limits.max/limits.min,t);
      e.target.style.setProperty("--zoom-fill",t*100+"%");
      queueSliderZoom(value);
    };
    $("editor-fullscreen").onclick=()=>void toggleEditorFullscreen();document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("project-library-picker").open&&document.body.hasAttribute("data-canvas-fullscreen")){e.preventDefault();e.stopImmediatePropagation();setCanvasFullscreen(false);}},true);
    document.addEventListener("fullscreenchange",()=>{syncNavZoom();requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")));});
    new ResizeObserver(()=>{if(editorReady){if(zoomMotion)zoomMotion.view={rect:previewStage.getBoundingClientRect(),fitScale:navFitScale()};syncNavZoom();}}).observe(previewStage);
  }

  // Composition layer geometry is document-space metadata, never baked into its source PNG.
  const compositionImages=new Map(),compositionMasks=new Map();
  let compositionFrame=0;
  const compCanvas=()=>$("composition-canvas");
  const compLayers=()=>workspaceLayers.filter(l=>!l.referenceOnly);
  const hasCanvasImageLayers=()=>workspaceLayers.some(l=>!l.referenceOnly&&l.path);
  const compVisible=()=>compLayers().filter(l=>l.path&&l.visible!==false);
  const validCompositionSize=s=>!!s&&validPixelSize(s.width,s.height);
  function compositionState(){
    return JSON.parse(JSON.stringify({layers:workspaceLayers,selected:selectedLayerId,counter:layerCounter,canvas:compositionSize}));
  }
  function workspaceSnapshot(){
    return {...compositionState(),history:{undo:compositionUndo,redo:compositionRedo}};
  }
  function trimCompositionHistory(){
    while(compositionUndo.length>24)compositionUndo.shift();
    while(compositionRedo.length>24)compositionRedo.shift();
    while(JSON.stringify({undo:compositionUndo,redo:compositionRedo}).length>2500000&&(compositionUndo.length||compositionRedo.length)){
      if(compositionUndo.length>=compositionRedo.length)compositionUndo.shift();else compositionRedo.shift();
    }
  }
  function compositionRecord(label,before=null){
    if(!workspaceReady)return;
    editorHistory.record(compositionUndo,compositionRedo,label,before||compositionState());trimCompositionHistory();
  }
  function restoreCompositionState(snapshot){
    for(const row of workspaceRows.values()){StudioReact.release(row);row.remove();}workspaceRows.clear();
    workspaceLayers=JSON.parse(JSON.stringify(snapshot.layers));selectedLayerId=snapshot.selected;layerCounter=snapshot.counter;compositionSize=snapshot.canvas||null;
    if(layerById(selectedLayerId)?.referenceOnly)selectedLayerId=compLayers().find(l=>l.path)?.id||compLayers()[0]?.id||null;
    for(const chip of promptEditor.querySelectorAll(".image-tag"))if(!layerById(chip.dataset.target))chip.remove();
    clearMask();showResultImage(null);
    if(selectedLayerId&&layerById(selectedLayerId))selectWorkspaceLayer(selectedLayerId,true);
    else selectNoCanvasLayer();
    syncRequestRefs();refreshMentions(promptEditor);persistWorkspaceLayers();updatePreview();syncLayerPanel();
  }
  async function compositionHistory(redo=false){
    if(layerResetPending||layerSwitchBlocked()||editorGesture||state.brushOn||readOutpaint())return false;
    if(editorPending&&!await finishLocalEditor())return false;
    if(layerResetPending)return false;
    const from=redo?compositionRedo:compositionUndo,to=redo?compositionUndo:compositionRedo;
    const {entry,pruned}=editorHistory.step(from,to,compositionState());
    if(!entry){if(pruned){persistWorkspaceLayers();syncLayerRevisionButtons();}return false;}
    documentCommands.applyHistory(()=>restoreCompositionState(entry.state));trimCompositionHistory();persistWorkspaceLayers();
    queueNotice((redo?"Redid ":"Undid ")+entry.label+".");return true;
  }
  function ensureCompositionSize(w,h){
    if(!validCompositionSize({width:w,height:h})||validCompositionSize(compositionSize))return false;
    compositionSize={width:w,height:h,manual:false};return true;
  }
  function hasDocumentCanvas(){return editorReady&&workspaceReady&&validCompositionSize(compositionSize)&&compLayers().some(l=>l.path);}
  function simpleCanvas(){
    const layers=compLayers().filter(l=>l.path),l=layers[0];
    if(layers.length!==1||l.visible===false||(l.maskPath||currentPendingMask(l))&&!l.maskDisabled||layerOpacity(l)!==100||l.flipX||l.flipY||l.blendMode&&l.blendMode!=="source-over")return false;
    const img=compImage(l.path)?.image||((l.id===selectedLayerId)?$("source-img"):null),{width:w,height:h}=layerPixelSize(l,img);
    const t=compPlacement(l,img);return !!w&&!!h&&compositionSize?.width===w&&compositionSize?.height===h&&Math.abs(t.x)<.001&&Math.abs(t.y)<.001&&t.w===w&&t.h===h&&Math.abs(t.angle%360)<.001;
  }
  function compositionActive(){
    if(!editorReady||!workspaceReady||!hasDocumentCanvas()||splitOn)return false;
    // An explicitly opened historical result and detailed cutout correction are temporary previews.
    const r=docState.result,working=r&&workingCanvas?.source===state.sourcePath&&workingCanvas?.filename===r.filename&&workingCanvas?.historyId===r.historyId;
    if(bgCorrection||r&&!working&&!backgroundMode&&!activeRender&&!emptyLayer)return false;
    return true;
  }
  function aiCanvasTarget(){return !!readOutpaint();}

  function compImage(path,mask=false){
    const cache=mask?compositionMasks:compositionImages;
    if(!path||!draftUploadUrl(path))return null;
    if(!cache.has(path)){
      if(cache.size>=80)cache.delete(cache.keys().next().value);
      const img=new Image(),entry={image:null,promise:null,error:false};img.src=draftUploadUrl(path);
      entry.promise=img.decode().then(()=>{
        if(mask){const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;
          const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0);const d=ctx.getImageData(0,0,c.width,c.height);
          for(let i=0;i<d.data.length;i+=4){d.data[i+3]=d.data[i];d.data[i]=d.data[i+1]=d.data[i+2]=255;}ctx.putImageData(d,0,0);entry.image=c;
        }else entry.image=img;
        scheduleCompositionRender();return entry.image;
      }).catch(()=>{entry.error=true;scheduleCompositionRender();return null;});
      cache.set(path,entry);
    }
    return cache.get(path);
  }
  function compPlacement(layer,img=null,size=compositionSize){
    const t=layer.placement;
    if(t&&[t.x,t.y,t.w,t.h,t.angle].every(Number.isFinite)&&t.w>0&&t.h>0)return {...t,opacity:100};
    img=img||compImage(layer.path)?.image;
    const {width:w,height:h}=layerPixelSize(layer,img);
    const cw=size?.width||w,ch=size?.height||h,scale=Math.min(1,cw/w,ch/h);
    return {x:(cw-w*scale)/2,y:(ch-h*scale)/2,w:w*scale,h:h*scale,angle:0,opacity:100};
  }
  const compositionBlendModes=new Set(["source-over","multiply","screen","overlay","darken","lighten","color-dodge","color-burn","hard-light","soft-light","difference","exclusion","hue","saturation","color","luminosity"]);
  function freezePlacements(){
    for(const l of compLayers().filter(x=>x.path)){const t=compPlacement(l);l.placement={x:t.x,y:t.y,w:t.w,h:t.h,angle:t.angle};}
  }
  function applyCropTransform(ctx,p,w,h,iw,ih){
    const rad=p.angle*Math.PI/180,cs=Math.abs(Math.cos(rad)),sn=Math.abs(Math.sin(rad)),zoom=Math.max(cs+h/w*sn,cs+w/h*sn,1);
    ctx.translate(w/2,h/2);ctx.rotate(rad);ctx.scale(zoom*(p.flipX?-1:1),zoom*(p.flipY?-1:1));ctx.rotate(p.turn*Math.PI/2);ctx.translate(-iw/2,-ih/2);
  }
  function canvasCropTransform(ctx,p,d){
    applyCropTransform(ctx,p,d.w,d.h,p.bounds.width,p.bounds.height);
    ctx.translate(-p.bounds.left,-p.bounds.top);
  }
  let previewMaskBuffer;
  function drawComposition(canvas,scale=1,strict=false,includeCrop=true,snapshot=null,turnBounds=null){
    const size=snapshot?.canvas||compositionSize;
    const maskBuffer=strict?null:(previewMaskBuffer??=document.createElement("canvas"));
    if(!validCompositionSize(size))throw Error("No canvas.");
    const expansion=!strict&&(editorMode==="expand"||activeRender?.request?.outpaint)?readOutpaint()||activeRender?.request?.outpaint:null;
    const crop=!strict&&includeCrop&&editorPending?.kind==="crop"?editorPending:null;
    const bounds=crop?.document?crop.bounds:turnBounds,d=bounds?(crop?.document?cropDimensions(crop):{w:bounds.width,h:bounds.height}):null;
    const cw=d?.w??(size.width+(expansion?expansion.left+expansion.right:0));
    const ch=d?.h??(size.height+(expansion?expansion.top+expansion.bottom:0));
    if(bounds)scale=Math.min(scale,1600/Math.max(cw,ch));
    const w=Math.max(1,Math.round(cw*scale)),h=Math.max(1,Math.round(ch*scale));
    if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
    const ctx=canvas.getContext("2d");if(!ctx||(strict&&(canvas.width!==w||canvas.height!==h)))throw Error("This browser cannot allocate the canvas.");ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);ctx.scale(w/cw,h/ch);ctx.save();
    if(expansion&&!bounds)ctx.translate(expansion.left,expansion.top);
    if(crop?.reopened){
      const d=cropDimensions(crop),density=Math.min(1,1600/Math.max(d.w,d.h));
      canvas.width=Math.max(1,Math.round(d.w*density));canvas.height=Math.max(1,Math.round(d.h*density));
      ctx.setTransform(canvas.width/d.w,0,0,canvas.height/d.h,0,0);
      cropDrawImage(ctx,crop);ctx.setTransform(1,0,0,1,0,0);return;
    }
    if(crop?.document)canvasCropTransform(ctx,crop,d);
    else if(turnBounds)ctx.translate(-bounds.left,-bounds.top);
    else if(crop&&cropTransformed(crop)){const rotated=cropDimensions(crop),ratio=Math.min(cw/rotated.w,ch/rotated.h);ctx.translate((cw-rotated.w*ratio)/2,(ch-rotated.h*ratio)/2);ctx.scale(ratio,ratio);ctx.beginPath();ctx.rect(0,0,rotated.w,rotated.h);ctx.clip();
      applyCropTransform(ctx,crop,rotated.w,rotated.h,size.width,size.height);
    }
    if(!bounds){ctx.beginPath();ctx.rect(0,0,size.width,size.height);ctx.clip();}
    for(const layer of [...(snapshot?visibleSnapshotLayers(snapshot):compVisible())].reverse()){
      const item=compImage(layer.path),img=item?.image;if(!img){if(strict)throw Error("Could not load "+layer.name);continue;}
      const t=!strict&&editorPending?.kind==="transform"&&editorPending.id===layer.id?editorPending.t:compPlacement(layer,img,size);
      let drawable=img;
      if(!strict&&layer.id===selectedLayerId){
        if(backgroundMode&&aiPreview&&!bgCorrection){const overlay=$("bg-effect-overlay"),result=$("result-img");if(overlay&&!overlay.hidden&&overlay.width&&overlay.height)drawable=overlay;else if(result&&!result.hidden&&result.complete&&result.naturalWidth)drawable=result;}
      }
      const liveMask=!strict&&layerMaskMode&&!layerMaskOpening&&layer.id===selectedLayerId;
      const draftMask=layer.renderMask||currentPendingMask(layer);
      if(liveMask||(layer.maskPath||draftMask)&&!layer.maskDisabled){
        const mask=liveMask?layerMaskRaster(Math.max(1,Math.min(w,Math.ceil(t.w*scale))),Math.max(1,Math.min(h,Math.ceil(t.h*scale)))):draftMask?.alpha||compImage(layer.maskPath,true)?.image;
        if(!mask){if(strict)throw Error("Could not load mask for "+layer.name);continue;}
        const masked=maskBuffer||document.createElement("canvas"),mw=Math.max(1,Math.min(w,Math.ceil(t.w*scale))),mh=Math.max(1,Math.min(h,Math.ceil(t.h*scale)));
        if(masked.width!==mw)masked.width=mw;if(masked.height!==mh)masked.height=mh;
        const m=masked.getContext("2d");m.globalCompositeOperation="source-over";m.clearRect(0,0,mw,mh);if(drawable===img)drawLayerPixels(m,layer,img,0,0,mw,mh);else m.drawImage(drawable,0,0,mw,mh);
        m.globalCompositeOperation=!liveMask&&!draftMask&&layer.maskInvert?"destination-out":"destination-in";m.drawImage(mask,0,0,masked.width,masked.height);drawable=masked;
      }
      ctx.save();ctx.globalAlpha=(snapshot?layerOpacity(layer):previewLayerOpacity(layer))/100;ctx.globalCompositeOperation=compositionBlendModes.has(layer.blendMode)?layer.blendMode:"source-over";
      ctx.translate(t.x+t.w/2,t.y+t.h/2);ctx.rotate(t.angle*Math.PI/180);ctx.scale(layer.flipX?-1:1,layer.flipY?-1:1);if(drawable===img)drawLayerPixels(ctx,layer,img,-t.w/2,-t.h/2,t.w,t.h);else ctx.drawImage(drawable,-t.w/2,-t.h/2,t.w,t.h);ctx.restore();
    }
    ctx.restore();ctx.setTransform(1,0,0,1,0,0);
  }
  function scheduleCompositionRender(){
    if(!editorReady||compositionFrame)return;
    compositionFrame=requestAnimationFrame(()=>{compositionFrame=0;if(!compositionActive())return;drawComposition(compCanvas(),Math.min(1,1600/Math.max(compositionSize.width,compositionSize.height)));});
  }
  // Materialize at the inference boundary, not when a geometry edit is
  // confirmed. Reuse a prepared source for repeated SAM clicks on that recipe.
  const cropThumbnails=new Map(), thumbnailView=new WeakMap();
  const cropThumbnailLimit=64;
  function cropThumbnailKey(layer,url){
    const steps=layer.cropRecipe.steps.map(s=>[s.x,s.y,s.w,s.h,s.turn,s.angle,!!s.flipX,!!s.flipY]);
    const size=layerPixelSize(layer,null),scale=Math.min(1,128/Math.max(size.width,size.height));
    return JSON.stringify([layer.path,url,steps,Math.max(1,Math.round(size.width*scale)),Math.max(1,Math.round(size.height*scale))]);
  }
  function syncCropThumbnail(element,layer,url){
    const recipe=layer.cropRecipe;
    if(!recipe){thumbnailView.delete(element);if(element.getAttribute("src")!==url)element.src=url;return;}
    const key=cropThumbnailKey(layer,url);
    let entry=cropThumbnails.get(key);
    if(entry){
      cropThumbnails.delete(key);cropThumbnails.set(key,entry);
    }else{
      // Snapshot the recipe: edits and Undo/Redo can replace its object.
      const captured={steps:recipe.steps.map(s=>({...s}))};
      const source=layer.path;
      entry={url:null};cropThumbnails.set(key,entry);
      if(cropThumbnails.size>cropThumbnailLimit)cropThumbnails.delete(cropThumbnails.keys().next().value);
      entry.ready=(async()=>{
        let decoded=compImage(source);
        // A failed composition decode is retained for strict export reporting.
        // Retrying this thumbnail explicitly releases only that failed entry.
        if(decoded?.error&&compositionImages.get(source)===decoded){compositionImages.delete(source);decoded=compImage(source);}
        const img=await decoded?.promise;if(!img)throw Error("Crop thumbnail source unavailable.");
        await new Promise(resolve=>setTimeout(resolve,0));
        const {width,height}=layerPixelSize({cropRecipe:captured},img),scale=Math.min(1,128/Math.max(width,height)),canvas=document.createElement("canvas");
        canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));
        drawLayerPixels(canvas.getContext("2d"),{cropRecipe:captured},img,0,0,canvas.width,canvas.height);
        entry.url=canvas.toDataURL();
      })().catch(()=>{
        if(cropThumbnails.get(key)===entry)cropThumbnails.delete(key);
      });
    }
    if(thumbnailView.get(element)===entry)return;
    thumbnailView.set(element,entry);
    if(entry.url){element.src=entry.url;return;}
    // Neutral transparent placeholder; never flash the uncropped or old source.
    element.src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    void entry.ready.then(()=>{
      if(thumbnailView.get(element)!==entry)return;
      if(entry.url)element.src=entry.url;
      else thumbnailView.delete(element);
    });
  }
  const preparedCropInputs=new WeakMap();
  async function materializeLayerInput(layer,source){
    if(!layer?.cropRecipe||layer.path!==source)return source;
    const recipe=layer.cropRecipe,old=preparedCropInputs.get(recipe);
    if(old?.source===source)return old.promise;
    const promise=(async()=>{
      const item=compImage(source),img=await item?.promise;
      if(!img)throw Error("Could not load the cropped layer source.");
      const size=layerPixelSize({cropRecipe:recipe},img),canvas=document.createElement("canvas");
      canvas.width=size.width;canvas.height=size.height;
      drawLayerPixels(canvas.getContext("2d"),{cropRecipe:recipe},img,0,0,size.width,size.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!blob)throw Error("Could not prepare cropped pixels.");
      return uploadFile(new File([blob],"cropped-input.png",{type:"image/png"}),true);
    })();
    preparedCropInputs.set(recipe,{source,promise});
    try{return await promise;}
    catch(error){if(preparedCropInputs.get(recipe)?.promise===promise)preparedCropInputs.delete(recipe);throw error;}
  }

  function captureCompositionInput(){
    const snapshot=compositionState();
    for(const layer of snapshot.layers){const pending=currentPendingMask(layer);if(pending&&!layer.maskDisabled)layer.renderMask=pending;}
    return snapshot;
  }
  const capturedCompositionMasks=layers=>layers.filter(l=>!l.maskDisabled&&l.renderMask).map(l=>l.renderMask);
  async function compositionBlob(snapshot=captureCompositionInput()){
    if(!snapshot.canvas)throw Error("Create a canvas first.");
    if(!validCompositionSize(snapshot.canvas))throw Error(pixelLimitMessage(snapshot.canvas.width,snapshot.canvas.height,PIXEL_POLICY.modern,"Composition"));
    const layers=visibleSnapshotLayers(snapshot);
    await Promise.all(capturedCompositionMasks(layers).map(requireLayerMaskSave));
    // Keep the captured alpha in the render even if another version has since been committed.
    const paths=layers.flatMap(l=>[compImage(l.path),l.maskPath&&!l.maskDisabled&&!l.renderMask?compImage(l.maskPath,true):null]).filter(Boolean);
    await Promise.all(paths.map(p=>p.promise));if(paths.some(p=>!p.image))throw Error("A composition image could not be loaded.");
    const c=document.createElement("canvas");
    try{
      drawComposition(c,1,true,false,snapshot);
      if(c.width!==snapshot.canvas.width||c.height!==snapshot.canvas.height)throw Error("browser canvas dimensions changed");
      const blob=await new Promise(r=>c.toBlob(r,"image/png"));
      if(!blob)throw Error("browser could not encode the canvas");
      return blob;
    }catch(e){throw Error("This browser could not export the "+snapshot.canvas.width+" × "+snapshot.canvas.height+" composition at full resolution. Your project is unchanged. Try a smaller copy or another browser.");}
    finally{c.width=1;c.height=1;}
  }


  function compositionHit(p){
    return compVisible().find(l=>{const t=compPlacement(l),r=-t.angle*Math.PI/180,x=p.x-t.x-t.w/2,y=p.y-t.y-t.h/2;
      return Math.abs(x*Math.cos(r)-y*Math.sin(r))<=t.w/2&&Math.abs(x*Math.sin(r)+y*Math.cos(r))<=t.h/2;})||null;
  }
  function currentLayerVariant(){
    const v=lastLayerEdit,l=editorLayer();
    return v&&l?.id===v.id&&l.path===v.after&&!l.locked&&!layerSwitchBlocked()&&!editorGesture&&!editorPending&&!backgroundMode&&!hasMask&&!state.brushOn&&!readOutpaint()?v:null;
  }
  function imageOutputs(){return [
    {key:"export-png",id:"download-result",label:hasDocumentCanvas()?"Export canvas PNG":"Download image",icon:"download"},
    {key:"library",id:"save-current-asset",label:"Save image to Library",icon:"folder"},
    {key:"export-batch",id:"download-batch",label:"Download batch",icon:"layers"}
  ].filter(o=>!$(o.id).hidden&&$(o.id).closest("#workspace-export-actions"));}
  function wireOutputMenu(){
    const button=$("studio-output-button"),menu=$("studio-output-menu");
    button.onclick=()=>{
      if(menu.matches(":popover-open")){menu.hidePopover();return;}
      const items=imageOutputs().map(o=>({...o,disabled:!!$(o.id).disabled,action:()=>$(o.id).click()}));
      if(!items.length)return;
      StudioReact.menu(menu,{items,onClose:()=>{menu.hidePopover();button.focus({preventScroll:true});}});
      menu.showPopover({source:button});
      const r=button.getBoundingClientRect();
      menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+"px";
      menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-8,r.bottom+6))+"px";
      menu.querySelector("button:not(:disabled)")?.focus({preventScroll:true});
    };
    menu.addEventListener("toggle",()=>button.setAttribute("aria-expanded",String(menu.matches(":popover-open"))));
  }
  function wireLayerVariants(){
    const dialog=$("variant-compare-dialog");
    $("variant-compare").onclick=()=>{
      const v=currentLayerVariant();if(!v)return;
      StudioReact.editComparison(dialog,{name:editorLayer().name,before:draftUploadUrl(v.beforeImage||v.before.path),after:draftUploadUrl(v.after),onClose:()=>dialog.close()});
      dialog.showModal();
    };
    $("variant-keep").onclick=()=>{
      const v=currentLayerVariant(),edited=editorLayer();if(!v||!edited)return;
      let result;documentCommands.commit("Keep edit as new layer",()=>{
      const at=workspaceLayers.indexOf(edited),original={...JSON.parse(JSON.stringify(v.before)),visible:false};
      result={...edited,id:newLayerId(),name:(edited.name.slice(0,113)+" (edit)")};
      workspaceLayers.splice(at,1,result,original);});
      selectWorkspaceLayer(result.id,true);
      queueNotice("Edit kept as a new layer. The original is hidden just below it.");
    };
  }
  function syncCompositionView(){
    $("edit-variant-actions").hidden=!currentLayerVariant();
    $("studio-output-button").hidden=!imageOutputs().length;
    const active=compositionActive();compCanvas().hidden=!active;previewStage.toggleAttribute("data-composition",active);
    if(active){previewStage.toggleAttribute("data-transparent-result",true);$("preview-label").textContent="Canvas";scheduleCompositionRender();}
    const layer=editorLayer(),blocked=layerSwitchBlocked()||!!editorGesture,multi=compLayers().filter(l=>l.path).length>1,expand=editorMode==="expand"||!!readOutpaint();
    $("ai-target-field").hidden=true;$("ai-edit-target").value="layer";$("ai-edit-target").disabled=blocked||hasMask||state.brushOn;
    if(!multi||hasMask||state.brushOn)$("ai-edit-target").value="layer";
    const label=expand?"Expand canvas":layer?.path?"Edit "+layer.name:"Edit image";
    const action=expand?"Expand canvas":hasMask&&!layerMaskMode?"Edit selected area":"Edit image";
    $("edit-run-label").textContent=action;$("run-btn").setAttribute("aria-label",action);
    syncStudioActionScope("edit-action-scope",expand?"Canvas":layer?.path?"Layer: "+layer.name:"",["run-btn"],{visible:false});
    $("project-canvas-info").disabled=blocked||!hasDocumentCanvas()||!!editorPending;
    $("add-reference-image").disabled=blocked||backgroundMode||drawingPointer!==null||!!readOutpaint();
  }

  async function exportComposition(){
    if(compositionBusy||!compVisible().length)return;
    if(layerMaskMode&&!commitCompositionMask())return;
    if(editorPending&&!await finishLocalEditor())return;
    try{
      const blob=await compositionBlob(),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=(activeProject?.name||"Composition")+".png";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
    }catch(e){queueNotice(e.message||"Composition export failed.");}
  }
  async function saveCompositionAsset(){
    if(compositionBusy||assetBusy)return;
    if(editorPending&&!await finishLocalEditor())return;
    const name=await assetDialog("Save composition","Save a flattened PNG to your Library. To keep layers editable, use Save project.",activeProject?.name||"Composition","Save");if(name===null)return;
    compositionBusy=true;syncCompositionView();
    try{const blob=await compositionBlob();if(blob.size>PIXEL_POLICY.uploadBytes)throw Error(uploadLimitMessage+" Export the original PNG instead; your project is unchanged.");const form=new FormData();form.append("file",blob,name+".png");if(await assetMutation(()=>assetRequest("/upload",{method:"POST",body:form}),"Saved to Assets."))queueNotice("Composition saved to Assets.");}
    catch(e){queueNotice(e.message||"Could not save composition.");}finally{compositionBusy=false;syncCompositionView();}
  }

  async function commitCanvasRender(result,request,guard){
    const info=request.canvas_edit,expansion=request.outpaint;if(!info||!guard())return false;
    compositionBusy=true;syncCompositionView();
    try{
      let path,width,height,transparent,decoded;
      if(expansion){
        const file=await readResultFile(result),bitmap=await createImageBitmap(file);width=bitmap.width;height=bitmap.height;
        if(width!==info.width+expansion.left+expansion.right||height!==info.height+expansion.top+expansion.bottom)throw Error("Expanded image dimensions do not match the canvas.");
        const c=document.createElement("canvas");c.width=width;c.height=height;const ctx=c.getContext("2d");ctx.drawImage(bitmap,0,0);bitmap.close();ctx.clearRect(expansion.left,expansion.top,info.width,info.height);const blob=await new Promise(r=>c.toBlob(r,"image/png"));if(!blob)throw Error("Could not prepare expanded pixels.");path=await uploadFile(new File([blob],"canvas-extension.png",{type:"image/png"}),true);transparent=true;
      }else{
        path=await prepareWorkingSource(result);decoded=new Image();decoded.src=draftUploadUrl(path);await decoded.decode();width=decoded.naturalWidth;height=decoded.naturalHeight;transparent=typeof result.transparent==="boolean"?result.transparent:imageHasAlpha(decoded);
      }
      if(!guard()||compositionSize.width!==info.width||compositionSize.height!==info.height)return false;
      const size={width,height,manual:true};if(!validCompositionSize(size))throw Error("Rendered canvas is too large.");
      let layer;documentCommands.commit(expansion?"Expand canvas":"AI edit canvas",()=>{freezePlacements();
      layer={id:newLayerId(),name:expansion?"Canvas extension":"AI canvas edit",path,width,height,placement:{x:0,y:0,w:width,h:height,angle:0},transparent,working:null,draft:null};
      if(expansion){
        for(const l of compLayers().filter(l=>l.path)){l.placement.x+=expansion.left;l.placement.y+=expansion.top;}
        workspaceLayers.push(layer);compositionSize=size;
      }else{
        for(const id of info.visible){const l=layerById(id);if(l)l.visible=false;}
        layer.working={source:path,filename:result.filename,historyId:result.historyId,transparent};workspaceLayers.unshift(layer);compositionSize=size;
      }

      });
      if(expansion){resetOutpaint(false);editorMode="select";showResultImage(null);}
      else{selectWorkspaceLayer(layer.id,true);workingCanvas=layer.working;showResultImage(result);}
      $("ai-edit-target").value="layer";syncRequestRefs();refreshMentions(promptEditor);persistWorkspaceLayers();saveDraft("edit");updatePreview();syncLayerPanel();return true;
    }catch(e){queueNotice(e.message||"Canvas edit could not be committed. The original layers are unchanged; the output remains in History.");return false;}
    finally{compositionBusy=false;updatePreview();syncLayerPanel();}
  }

  function layerMaskRaster(w,h){
    const raw=document.createElement("canvas");raw.width=w;raw.height=h;
    paintMask(raw.getContext("2d"),w,h);
    const radius=Number($("mask-feather").value)||0;
    if(!radius)return raw;
    const softened=document.createElement("canvas");softened.width=w;softened.height=h;
    const ctx=softened.getContext("2d"),blur=radius*w/Math.max(1,layerPixelSize(editorLayer(),editorImage()).width)/3;
    // Pad with edge pixels so full reveal does not fade around the layer frame.
    ctx.filter="blur("+blur+"px)";
    const pad=Math.max(1,Math.ceil(blur*4));
    const padded=document.createElement("canvas");padded.width=w+2*pad;padded.height=h+2*pad;
    const p=padded.getContext("2d");
    p.drawImage(raw,pad,pad);
    for(const [sx,sy,sw,sh,dx,dy,dw,dh] of [[0,0,1,h,0,pad,pad,h],[w-1,0,1,h,pad+w,pad,pad,h],[0,0,w,1,pad,0,w,pad],[0,h-1,w,1,pad,pad+h,w,pad],[0,0,1,1,0,0,pad,pad],[w-1,0,1,1,pad+w,0,pad,pad],[0,h-1,1,1,0,pad+h,pad,pad],[w-1,h-1,1,1,pad+w,pad+h,pad,pad]])p.drawImage(raw,sx,sy,sw,sh,dx,dy,dw,dh);
    ctx.drawImage(padded,-pad,-pad);return softened;
  }
  async function startCompositionMask(id){
    if(layerMaskMode||layerSwitchBlocked()||editorPending||hasMask||state.brushOn||readOutpaint()||backgroundMode)return;
    const layer=layerById(id);if(!layer?.path||layer.locked||layer.referenceOnly)return;
    if(selectedLayerId!==id&&!selectWorkspaceLayer(id))return;
    layerMaskBefore={feather:$("mask-feather").value,tool:maskTool,maskPath:layer.maskPath};
    layerMaskMode=true;layerMaskOpening=true;editorMode="mask";editorSelected=true;
    try{
      await editorImage().decode();
      const pending=currentPendingMask(layer);
      if(pending)restoreSavedMask(pending.alpha,true);
      else if(layer.maskPath){const m=new Image();m.src=draftUploadUrl(layer.maskPath);await m.decode();restoreSavedMask(m);
        if(layer.maskInvert){maskActions.push({type:"invert"});maskStep++;}
      }else{maskActions=[{type:"full"}];maskStep=1;hasMask=true;}
      layerMaskBefore.step=maskStep;$("mask-feather").value="0";
      $("sam-operation").setAttribute("aria-pressed","true");$("sam-operation").textContent="Subtract";
      maskTools.find(b=>b.dataset.maskTool==="eraser").click();
      layerMaskOpening=false;reviewingMask=false;setMaskMode(true);syncMask();$("mask-panel-title").focus({preventScroll:true});
    }catch(e){layerMaskOpening=false;cancelCompositionMask();queueNotice("Could not open this layer mask.");}
  }
  function cancelCompositionMask(){
    if(!layerMaskMode||compositionBusy||layerMaskOpening)return;
    const before=layerMaskBefore;layerMaskMode=false;layerMaskBefore=null;clearMask();
    $("sam-operation").setAttribute("aria-pressed","false");$("sam-operation").textContent="Add";
    if(before){$("mask-feather").value=before.feather;maskTools.find(b=>b.dataset.maskTool===before.tool)?.click();}
    updatePreview();syncLayerPanel();
  }
  function requireLayerMaskSave(version){
    if(version.path)return Promise.resolve(version.path);
    if(version.error)return Promise.reject(Error("The requested layer mask is unsaved. Open and leave Mask to retry."));
    return version.promise;
  }
  async function materializeSnapshotMasks(layers){
    await Promise.all(layers.map(async l=>{
      if(!l.pendingMaskId)return;
      const v=currentPendingMask(l);if(!v)throw Error("The requested mask version is unavailable.");
      if(v.error)saveLayerMaskVersion(v);
      l.maskPath=await requireLayerMaskSave(v);
      delete l.pendingMaskId;
    }));
  }
  function saveLayerMaskVersion(version){
    version.error=null;
    version.promise=(async()=>{
      try{
        const c=document.createElement("canvas");c.width=version.alpha.width;c.height=version.alpha.height;
        const ctx=c.getContext("2d");ctx.drawImage(version.alpha,0,0);
        ctx.globalCompositeOperation="source-in";ctx.fillStyle="#fff";ctx.fillRect(0,0,c.width,c.height);
        ctx.globalCompositeOperation="destination-over";ctx.fillStyle="#000";ctx.fillRect(0,0,c.width,c.height);
        const blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
        if(!blob)throw Error("Could not encode mask.");
        const path=await uploadFile(new File([blob],"layer-mask.png",{type:"image/png"}),"mask");
        if(!draftUploadUrl(path))throw Error("Missing saved layer mask.");
        version.path=path;
        // Replace only this version. A later edit, Undo or Reset owns its own state.
        documentCommands.applyPersistedReference(()=>{for(const l of allMaskLayers())if(l.pendingMaskId===version.id){l.maskPath=path;delete l.pendingMaskId;delete l.maskInvert;}});
        persistWorkspaceLayers();queueNotice("Layer mask saved.");updatePreview();syncLayerPanel();
        return path;
      }catch(error){
        version.error=error;queueNotice("Mask upload failed. The mask is unsaved; reopen Mask to retry.");
        syncProjectSaveState();syncLayerPanel();throw error;
      }
    })();
    version.promise.catch(()=>{});
  }
  function commitCompositionMask(){
    if(!layerMaskMode)return true;
    const l=editorLayer();if(!l||compositionBusy||layerMaskOpening||l.locked||drawingPointer!==null)return false;
    const older=currentPendingMask(l);
    if(maskStep===layerMaskBefore.step&&!Number($("mask-feather").value)){
      cancelCompositionMask();
      if(older?.error){saveLayerMaskVersion(older);syncProjectSaveState();}
      return true;
    }
    const {width,height}=layerPixelSize(l,editorImage()),alpha=layerMaskRaster(width,height);
    // Use a fixed raster for each committed version; future strokes cannot modify it.
    const preview=document.createElement("canvas");preview.width=48;preview.height=48;
    preview.getContext("2d").drawImage(alpha,0,0,48,48);
    const version={id:++maskSequence,alpha,thumbnail:preview.toDataURL()};
    documentCommands.commit("Layer mask",()=>{
    pendingLayerMasks.set(version.id,version);l.pendingMaskId=version.id;
    if(!layerMaskBefore.maskPath&&!older)delete l.maskDisabled;});
    cancelCompositionMask();saveLayerMaskVersion(version);persistWorkspaceLayers();return true;
  }

  function wireComposition(){
    const dialog=$("composition-size-dialog");
    const form=$("composition-size-form"),widthInput=$("composition-width"),heightInput=$("composition-height"),error=$("composition-size-error");
    const reportSizeError=message=>{
      error.textContent=message;
      for(const field of [widthInput,heightInput]){
        if(message)field.setAttribute("aria-invalid","true");else field.removeAttribute("aria-invalid");
      }
    };
    form.addEventListener("input",()=>{if(error.textContent)reportSizeError("");});
    $("project-canvas-info").onclick=async()=>{
      if(!hasDocumentCanvas()||editorPending&&!await finishLocalEditor())return;
      widthInput.value=compositionSize.width;heightInput.value=compositionSize.height;reportSizeError("");dialog.showModal();
    };
    $("composition-size-close").onclick=()=>dialog.close();
    form.onsubmit=e=>{
      e.preventDefault();
      const size={width:widthInput.valueAsNumber,height:heightInput.valueAsNumber,manual:true};
      if(!validCompositionSize(size)){reportSizeError("This size exceeds 64 MP. Reduce the width or height.");widthInput.focus();return;}
      if(size.width!==compositionSize.width||size.height!==compositionSize.height){documentCommands.commit("Resize canvas",()=>{freezePlacements();compositionSize=size;});persistWorkspaceLayers();updatePreview();}
      dialog.close();
    };
    $("ai-edit-target").onchange=()=>{syncRequestRefs();refreshMentions(promptEditor);syncCompositionView();};
    $("add-reference-image").onclick=()=>$("reference-file").click();
    $("reference-file").onchange=async e=>{const file=e.target.files?.[0];e.target.value="";if(!file||layerSwitchBlocked())return;if(editorPending&&!await finishLocalEditor())return;
      if(referencedLayerIds().length>=3){queueNotice("Use up to three reference images.");return;}
      preparingInputs.add("edit");renderStatus();try{const path=await uploadFile(file),img=new Image();img.src=draftUploadUrl(path);await img.decode();const layer={id:newLayerId(),name:file.name.replace(/\.[^.]+$/,"").slice(0,120)||nextLayerName(),path,width:img.naturalWidth,height:img.naturalHeight,referenceOnly:true};documentCommands.commit("Add reference",()=>workspaceLayers.push(layer));insertImageTag(layer.id);persistWorkspaceLayers();syncLayerPanel();updatePreview();}
      catch(e){queueNotice(e.message||"Could not add reference.");}finally{preparingInputs.delete("edit");renderStatus();}};
    $("download-result").addEventListener("click",e=>{if(hasDocumentCanvas()){e.preventDefault();e.stopImmediatePropagation();void exportComposition();}},true);
  }

  function wireEditor(){wireComposition();wireOutputMenu();wireLayerVariants();
    for(const id of ["move-auto","move-transform","move-snap"])$(id+"-button").onclick=()=>{const c=$(id);c.checked=!c.checked;c.dispatchEvent(new Event("change"));syncEditorControls();};
    $("move-align-button").onclick=()=>{const icons={left:"M4 3v18M7 6h12v4H7zM7 14h8v4H7z",center:"M12 3v18M5 6h14v4H5zM8 14h8v4H8z",right:"M20 3v18M5 6h12v4H5zM9 14h8v4H9z",top:"M3 4h18M6 7v12h4V7zM14 7v8h4V7z",middle:"M3 12h18M6 5v14h4V5zM14 8v8h4V8z",bottom:"M3 20h18M6 5v12h4V5zM14 9v8h4V9z"};openMoveMenu($(compactWorkspace.matches||matchMedia("(min-width: 1181px)").matches&&toolbar.hasAttribute("data-tight-tools")?"project-workspace-more":"move-align-button"),[["left","Align left"],["center","Align horizontal center"],["right","Align right"],["top","Align top"],["middle","Align vertical center"],["bottom","Align bottom"]].map(([v,label])=>({label,icon:'<path d="'+icons[v]+'"/>',run:()=>{const c=$("move-align");c.value=v;c.dispatchEvent(new Event("change"));}})),true);};
    $("move-transform").onchange=()=>syncEditorControls();
    $("move-lock").onchange=e=>{const l=editorLayer();if(l)setLayerLock(l,e.target.checked?"position":"none");};
    $("move-all").onchange=e=>{const l=editorLayer();if(!l)return;documentCommands.commit("Lock layer",()=>{l.locked=e.target.checked;});persistWorkspaceLayers();syncLayerPanel();updatePreview();};
    $("move-align").onchange=async e=>{const v=e.target.value;e.target.value="";if(!v||!compositionActive()||editorLayer()?.visible===false||editorLayer()?.locked||positionLocked(selectedLayerId))return;const t=editorTransform(),w=compositionSize.width,h=compositionSize.height;if(v==="left")t.x=0;if(v==="center")t.x=(w-t.w)/2;if(v==="right")t.x=w-t.w;if(v==="top")t.y=0;if(v==="middle")t.y=(h-t.h)/2;if(v==="bottom")t.y=h-t.h;editorUpdate();await finishLocalEditor();};
    editorReady=true;
    $("layer-undo").onclick=()=>state.brushOn||bgCorrection?$("mask-undo").click():void localHistory(false);
    $("layer-redo").onclick=()=>state.brushOn||bgCorrection?$("mask-redo").click():void localHistory(true);
    const layerMenu=$("layer-action-menu");
    layerMenu.addEventListener("toggle",e=>{if(e.newState==="closed"&&layerMenuAnchor){layerMenuAnchor.setAttribute("aria-expanded","false");layerMenuAnchor=null;}});
    layerMenu.addEventListener("keydown",e=>{const bs=[...layerMenu.querySelectorAll("button:not(:disabled)")],i=bs.indexOf(document.activeElement);if(e.key==="Escape"){e.preventDefault();e.stopPropagation();closeLayerActions(true);}else if(bs.length&&["ArrowUp","ArrowDown","Home","End"].includes(e.key)){e.preventDefault();bs[e.key==="Home"?0:e.key==="End"?bs.length-1:(i+(e.key==="ArrowDown"?1:-1)+bs.length)%bs.length]?.focus();}});
    for(const b of $("editor-mode-bar").querySelectorAll("[data-editor-mode]"))b.onclick=()=>setEditorMode(b.dataset.editorMode);
    wireExtraStudioTools();
    $("editor-apply").onclick=()=>void applyEditor();$("editor-cancel").onclick=cancelEditor;
    for(const b of $("crop-settings-content").querySelectorAll("[data-crop-action]"))b.onclick=()=>cropAction(b.dataset.cropAction);
    for(const b of $("crop-settings-content").querySelectorAll("[data-crop-ratio]"))b.onclick=()=>cropSetRatio(b);
    $("crop-straighten").oninput=e=>{const p=editorPending;if(p?.kind==="crop"&&!editorCommitting&&!editorGesture){stopCropMotion();p.angleBefore??=cropSnapshot(p);p.angle=Number(e.target.value);editorUpdate();}};
    $("crop-straighten").onchange=()=>{const p=editorPending;if(p?.kind==="crop"&&p.angleBefore){cropRecord(p,p.angleBefore);delete p.angleBefore;editorUpdate();}};
    for(const b of editorCrop.querySelectorAll("[data-crop-handle]"))b.onkeydown=e=>{
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],p=editorPending;
      if(!dir||p?.kind!=="crop"||editorCommitting)return;e.preventDefault();e.stopPropagation();
      stopCanvasZoomMotion();const before=cropSnapshot(p),step=e.shiftKey?10:1;p.rect=cropResize(p.rect,b.dataset.cropHandle,dir[0]*step,dir[1]*step,cropDimensions(p),cropRatio(p));p.zoom=null;cropRecord(p,before);editorUpdate();
    };
    new ResizeObserver(()=>{if(editorPending?.kind==="crop"&&!editorCrop.hidden)editorOutlineSync();}).observe(previewStage);
    $("editor-hand").onclick=async()=>{
      if(state.brushOn||bgCorrection){maskTools.find(b=>b.dataset.maskTool===(maskTool==="pan"?"brush":"pan"))?.click();editorNavSync();return;}
      if(editorPending&&!await finishLocalEditor())return;
      editorHand=!editorHand;syncEditorControls();
    };
    $("editor-zoom-out").onclick=()=>stepCanvasZoom(1/Math.SQRT2);
    $("editor-zoom-in").onclick=()=>stepCanvasZoom(Math.SQRT2);
    previewStage.addEventListener("wheel",canvasWheelZoom,{passive:false});
    wireEditorBottomBar();
    for(const [type,fn] of [["pointerdown",editorPointerDown],["pointermove",editorPointerMove],["pointerup",editorPointerUp],["pointercancel",editorPointerUp],["lostpointercapture",editorPointerUp]])previewStage.addEventListener(type,fn,true);
    document.addEventListener("pointerdown",e=>{if(editorMode==="select"&&!editorPending&&e.target.closest(".preview-area")&&!e.target.closest("#preview-stage")){editorSelected=false;syncEditorControls();}},true);
    document.addEventListener("keydown",e=>{
      if(document.body.dataset.workspaceView!=="studio"||e.target.closest?.("input,textarea,select,[role=slider],[contenteditable=true],dialog,[popover]")||e.altKey||state.brushOn||backgroundMode||editorCommitting)return;const mod=e.ctrlKey||e.metaKey;
      if(e.key==="Escape"&&(editorPending||editorMode==="expand")){e.preventDefault();cancelEditor();return;}
      if(mod&&["z","y"].includes(e.key.toLowerCase())&&!hasMask&&!readOutpaint()){
        e.preventDefault();e.stopImmediatePropagation();void localHistory(e.shiftKey||e.key.toLowerCase()==="y");return;
      }
      if(mod&&e.key.toLowerCase()==="j"){e.preventDefault();duplicateEditorLayer();return;}
      if(e.key.toLowerCase()==="v"&&!mod){setEditorMode("select");return;}
      if(e.key==="Delete"&&editorSelected&&!e.target.closest?.("input")){e.preventDefault();const id=selectedLayerId;void finishLocalEditor().then(ok=>{if(ok)removeWorkspaceLayer(id);});return;}
      if(!editorCanEdit()||!compositionActive()||!editorSelected||editorLayer()?.visible===false||editorLayer()?.locked||editorMode!=="select"||hasMask||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
      e.preventDefault();const t=editorTransform(),n=e.shiftKey?10:1;t.x+=e.key==="ArrowLeft"?-n:e.key==="ArrowRight"?n:0;t.y+=e.key==="ArrowUp"?-n:e.key==="ArrowDown"?n:0;editorUpdate();clearTimeout(editorNudgeTimer);editorNudgeTimer=setTimeout(()=>void finishLocalEditor(),180);
    },true);
    // Don't let generation consume an unapplied preview.
    document.addEventListener("submit",e=>{if(editorPending&&e.target.id!=="asset-dialog-form"){const form=e.target,submitter=e.submitter;e.preventDefault();e.stopImmediatePropagation();void finishLocalEditor().then(ok=>{if(ok&&form.isConnected)form.requestSubmit(submitter||undefined);});}},true);
    document.addEventListener("click",e=>{if(!editorPending)return;const target=e.target.closest("#nav-home,#nav-library,#nav-settings,#project-library-link,#mode-background,#mode-upscale,#run-btn,#save-current-asset,#download-result,#editor-hand,#add-image-layer,#workspace-layer-list .input-slot,#workspace-layer-list .layer-upload-box,#workspace-layer-list .input-remove,#workspace-layer-list .layer-lock");if(!target)return;if(target.matches(".input-slot")&&target.closest("[data-selected]"))return;e.preventDefault();e.stopImmediatePropagation();void finishLocalEditor().then(ok=>{if(ok&&target.isConnected)target.click();});},true);
    syncEditorControls();
  }
  wireEditor();

  syncProjectBar();
  restoreDrafts();
  const interruptedMask=readSession(pendingMaskKey);
  initializeWorkspaceLayers();queueMicrotask(updatePreview);
  restoringDrafts = false;
  const cleanOnOpen=readSession(projectCleanKey);
  if(cleanOnOpen?.pending&&cleanOnOpen.id===activeProject?.id&&cleanOnOpen.revision===activeProject?.revision)rememberProjectSave(projectState());
  else recoveredProjectDraft=Boolean(activeProject&&hasProjectChanges());
  syncProjectSaveState();
  for (const type of ["input", "change"]) {
    document.addEventListener(type, event => {
      if (draftFieldIds.has(event.target.id)) saveDraft(activeMode);
      if(activeProject)syncProjectSaveState();
    });
  }
  if(interruptedMask)queueNotice("An unsaved mask upload was interrupted. The last saved mask was kept.");
  window.addEventListener("beforeunload",e=>{
    if(!projectOpening&&hasPendingLayerMask()){e.preventDefault();e.returnValue="";}
  });
  window.addEventListener("pagehide", saveWorkspace);
  const maskReady = restoreMaskDraft();
  const savedHistoryReady=loadSavedHistory();
  const needsHistory=Boolean(workingCanvas||workspace?.result||workspace?.turns?.edit?.length||workspace?.turns?.generate?.length);
  const workspaceReadyToRestore=Promise.all([needsHistory?savedHistoryReady:null,maskReady]).then(restoreWorkspace)
    .finally(() => { workspacePending = false; syncProjectRevert(); });
  const historyReady=Promise.all([workspaceReadyToRestore,savedHistoryReady]);
  const liveOnRefresh = restoreLiveView && workspace.mode === queueJobs[0]?.mode && restoreLiveView.id === queueJobs[0]?.id;
  void workspaceReadyToRestore.then(async () => {
    if(!liveOnRefresh)await restoreLocalCropDraft();
    if (!liveOnRefresh) void revealRestoredStage();
  }, revealRestoredStage);
  saveQueue();
  drawQueue();
  const refreshVisibleQueue=()=>{
    if(!document.hidden&&(queueJobs.length||activeRender||$("queue-menu").matches(":popover-open")))void refreshQueue();
  };
  setInterval(refreshVisibleQueue,4000);
  document.addEventListener("visibilitychange",refreshVisibleQueue);
  startNextRender();
  backgroundTab.onclick=()=>showBackgroundMode(false);
  $("canvas-tool-back").onclick=()=>{if(!bgBusy&&!bgCorrection&&!bgOpeningCorrection&&!aiPreview){leaveBackgroundMode();updatePreview();}};
  $("tool-correct-cutout").onclick=()=>{if(!backgroundMode)showBackgroundMode(false);if(aiPreview&&!bgBusy)void startBackgroundCorrection();};
  upscaleTab.onclick=()=>showBackgroundMode(true);
  $("upscale-creativity").oninput=()=>{$("upscale-creativity-val").textContent=$("upscale-creativity").value;};
  $("upscale-factor").onchange=updatePreview;
  $("bg-original").addEventListener("load",updatePreview);
  $("upscale-clear").onclick=()=>$("bg-clear").click();
  setInterval(()=>{if(upscaleMode&&!upscaleReady&&!bgBusy)void checkUpscaleReady();},10000);
  const bgSettingsFields = {"bg-threshold":"threshold","bg-edge-expand":"edge_expand","bg-edge-softness":"edge_softness"};
  function syncAiPanel(){
    const pending=!!aiPreview;
    syncBackgroundEffects();
    $("bg-settings").hidden=upscaleMode||!pending||!!bgCorrection;
    $("ai-reset").disabled=bgBusy||!aiRaw;
    $("ai-mask-view").disabled=bgBusy||!!bgCorrection;
    $("ai-mask-remove").hidden=!aiExistingMask||!!bgCorrection;
    $("ai-mask-remove").disabled=bgBusy;
    $("ai-process-status").hidden=!bgBusy&&!bgError;
    $("ai-operation-error").hidden=!bgError;
    if($("ai-operation-error").textContent!==bgError)$("ai-operation-error").textContent=bgError;
    $("ai-process-text").hidden=!bgBusy||!!bgError;
    $("ai-process-status").querySelector(".ai-progress-spinner").hidden=!bgBusy||!!bgError;
    $("ai-process-text").textContent=bgStatus||"Processing…";
    $("ai-cancel-run").hidden=!bgBusy||!toolOperation?.jobId;
    $("ai-cancel-run").disabled=!!toolOperation?.cancelling;
    if(!pending||upscaleMode||bgCorrection)clearAiMaskView();
    $("ai-result-actions").hidden=!pending||!!bgCorrection;
    $("ai-preview-note").hidden=!pending;
    $("upscale-creativity").disabled=bgBusy||pending;
    for(const b of [backgroundTab,upscaleTab])if(pending)b.disabled=true;
    $("ai-preview-settings").hidden=!pending||upscaleMode;
    $("ai-pixel-detail").hidden=!pending||!upscaleMode;
    $("ai-discard").disabled=bgBusy||bgOpeningCorrection||!!bgCorrection;
    $("ai-apply").disabled=$("ai-discard").disabled||bgAssetBusy||(!upscaleMode&&!!aiRaw&&JSON.stringify(backgroundSettings())!==aiAppliedSettings);
    for(const b of $("ai-scale-options").querySelectorAll("button")){b.disabled=bgBusy||pending;b.setAttribute("aria-pressed",String(b.dataset.scale===$("upscale-factor").value));}
    const colorVisible=pending&&!upscaleMode&&!bgCorrection&&bgEffect==="remove"&&!bgShowSelection&&aiPreviewColor!=="transparent";
    previewStage.toggleAttribute("data-ai-preview-color",colorVisible);
    if(colorVisible)previewStage.style.setProperty("--ai-preview-color",aiPreviewColor);
  }
  async function requestAiRefinement(){
    if(!aiRaw)throw Error("No original matte available.");
    const settings=backgroundSettings(),response=await fetch(savedRunUrl(aiRaw.historyId)+"/refine",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({settings})});
    const payload=await response.json();if(!response.ok)throw Error(payload.error||"Edge refinement failed.");
    return createRenderResult(payload,"background",{source:aiMaskSource||toolOrigin,...settings,transparent:true});
  }
  async function refineAiPreview(){
    if(bgBusy||!aiPreview||!aiRaw)return;
    clearTimeout(aiRefineTimer);
    bgError="";bgBusy=true;bgStatus="Refining edges · no GPU inference";for(const id of [...Object.keys(bgSettingsFields),"bg-fill-holes","bg-max-hole"])$(id).disabled=true;updatePreview();
    try{aiPreview=await requestAiRefinement();aiAppliedSettings=JSON.stringify(backgroundSettings());showResultImage(aiPreview);bgStatus="Preview ready · apply or discard";}
    catch(e){bgError="Could not refine edges. Try Refine edges again.";bgStatus=bgError;}
    finally{bgBusy=false;for(const id of [...Object.keys(bgSettingsFields),"bg-fill-holes"])$(id).disabled=false;$("bg-max-hole").disabled=!$("bg-fill-holes").checked;updatePreview();}
  }
  $("ai-scale-options").addEventListener("click",e=>{const b=e.target.closest("[data-scale]");if(!b||b.disabled)return;$("upscale-factor").value=b.dataset.scale;$("upscale-factor").dispatchEvent(new Event("change",{bubbles:true}));updatePreview();});
  $("ai-preview-colors").addEventListener("click",e=>{const b=e.target.closest("[data-bg-preview]");if(!b)return;bgShowSelection=false;aiPreviewColor=b.dataset.bgPreview;for(const x of $("ai-preview-colors").querySelectorAll("button"))x.setAttribute("aria-pressed",String(x===b));syncAiPanel();});
  $("ai-custom-bg").oninput=e=>{bgShowSelection=false;aiPreviewColor=e.target.value;for(const b of $("ai-preview-colors").querySelectorAll("button"))b.setAttribute("aria-pressed","false");syncAiPanel();};
  $("ai-pixel-detail").onclick=()=>{
    const img=$("result-img"),rect=previewStage.getBoundingClientRect();
    if(!img.naturalWidth||!rect.width)return;
    if(splitOn)setSplitView(false);
    inspectPrevious??={zoom:editorZoom,pan:{...editorPan},hand:editorHand};
    const ratio=1/navFitScale();
    editorZoom=ratio;editorPan={x:0,y:0};editorHand=ratio>1;editorNavSync();
  };
  $("ai-mask-remove").onclick=async()=>{
    const layer=editorLayer(),mask=aiExistingMask;if(!layer||!mask||bgBusy||bgCorrection)return;
    const original=compositionUndo.slice().reverse().map(r=>r.state.layers.find(l=>l.id===layer.id&&l.path===(mask.originalPath||mask.source))).find(Boolean)||(layer.undoRevisions||[]).slice().reverse().find(r=>r.state.path===mask.source)?.state;
    try{const img=new Image();img.src=draftUploadUrl(mask.source);await img.decode();
      if(editorLayer()!==layer||aiExistingMask!==mask)return;
      leaveBackgroundMode(false);
      const restored=original||{path:mask.source,width:img.naturalWidth,height:img.naturalHeight};
      documentCommands.commit("Restore original",()=>{for(const key of ["path","working","width","height","draft","pixelEdited","transparent","cropRecipe"]){if(Object.hasOwn(restored,key))layer[key]=JSON.parse(JSON.stringify(restored[key]));else delete layer[key];}});
      selectWorkspaceLayer(layer.id,true);showResultImage(null);persistWorkspaceLayers();syncLayerPanel();queueNotice("Original restored. Undo to recover the mask.");
    }catch(error){queueNotice("Could not restore original.");}
  };
  $("ai-discard").onclick=()=>{if(bgBusy||bgCorrection)return;leaveBackgroundMode();updatePreview();};
  $("ai-apply").onclick=applyBackgroundPreview;
  async function applyBackgroundPreview(){
    const cutout=aiPreview,id=toolLayerId,origin=toolOrigin;if(!cutout||bgBusy||bgCorrection||bgAssetBusy||$("ai-apply").disabled)return;
    if(selectedLayerId!==id||layerById(id)?.path!==origin){queueNotice("The original layer changed.");return;}
    const copyResult=r=>r?{mode:r.mode,uri:r.uri,filename:r.filename,historyId:r.historyId,request:r.request,revision:r.revision,transparent:r.transparent}:null;
    const effect=backgroundEffectSettings(),maskInfo=cutout.mode==="background"?{source:aiMaskSource||cutout.request.source||origin,...(editorLayer()?.cropRecipe?{originalPath:origin}:{}),result:copyResult(cutout),raw:copyResult(aiRaw),detected:copyResult(bgDetectedRaw),settings:backgroundSettings(),effect}:null;
    let result=cutout;
    bgError="";bgBusy=true;bgStatus=maskInfo&&effect.mode!=="remove"?"Applying background effect…":"Applying to layer…";updatePreview();
    try{
      if(maskInfo&&effect.mode!=="remove"){
        const response=await fetch(savedRunUrl(cutout.historyId)+"/compose-background",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...effect,effect:effect.mode})});
        const payload=await response.json();if(!response.ok)throw Error(payload.error||"Could not apply background effect.");
        result=createRenderResult(payload,"background",{source:maskInfo.source,effect:effect.mode,transparent:false});
      }
      if(selectedLayerId!==id||layerById(id)?.path!==origin)throw Error("The original layer changed.");
      // Commit while the tool still holds its selection state; discard it only after success.
      const ok=await promoteWorkingCanvas(result,()=>selectedLayerId===id&&layerById(id)?.path===origin,null,maskInfo);
      if(!ok)throw Error("Could not apply; try again.");
      leaveBackgroundMode(false);showResultImage(result);queueNotice(cutout.mode==="upscale"?"Upscaled image applied to layer.":"Background effect applied.");
    }catch(error){bgError="Could not apply to the layer. Your preview is still here; try again.";bgStatus=bgError;}
    finally{bgBusy=false;updatePreview();syncLayerPanel();}
  }
  function backgroundSettings(){
    return {...Object.fromEntries(Object.entries(bgSettingsFields).map(([id,key])=>[key,Number($(id).value)])),fill_holes:$("bg-fill-holes").checked,max_hole_size:Number($("bg-max-hole").value)};
  }
  $("bg-fill-holes").onchange=()=>{$("bg-max-hole").disabled=!$("bg-fill-holes").checked||bgBusy;};
  $("bg-max-hole").oninput=()=>{$("bg-max-hole-val").textContent=$("bg-max-hole").value+"%";};
  async function startBackgroundCorrection(){
    const result=aiPreview||docState.result;
    if(bgBusy||bgCorrection||bgOpeningCorrection||!result?.request?.source)return;
    bgError="";bgOpeningCorrection=true;updatePreview();
    try{
      const original=new Image(),cutout=new Image();
      original.src="/local/upload/"+result.request.source;cutout.src=result.uri;
      await Promise.all([original.decode(),cutout.decode()]);
      if(docState.result!==result||!backgroundMode)return;
      if(original.naturalWidth!==cutout.naturalWidth||original.naturalHeight!==cutout.naturalHeight)throw Error("Source and cutout sizes differ.");
      const base=document.createElement("canvas");base.width=cutout.naturalWidth;base.height=cutout.naturalHeight;
      const ctx=base.getContext("2d");ctx.drawImage(cutout,0,0);ctx.globalCompositeOperation="source-in";ctx.fillStyle="#fff";ctx.fillRect(0,0,base.width,base.height);
      bgCorrection={original,result,actions:[{type:"region",image:base}],step:1,preview:false,saving:false,previous:{tool:maskTool,zoom:maskZoom,pan:{...maskPan}}};
      maskZoom=1;maskPan={x:0,y:0};maskTools.find(b=>b.dataset.maskTool==="brush").click();
      $("bg-mask-preview").setAttribute("aria-pressed","false");bgStatus="";
      updatePreview();sizeMaskCanvas();redrawMask();$("preview-stage").focus({preventScroll:true});
    }catch(error){bgError="Could not open correction: "+error.message;bgStatus=bgError;}
    finally{bgOpeningCorrection=false;updatePreview();}
  }
  function endBackgroundCorrection(){
    const c=bgCorrection;if(!c)return;
    drawingPointer=null;panDrag=null;bgCorrection=null;
    maskZoom=c.previous.zoom;maskPan=c.previous.pan;
    maskTools.find(b=>b.dataset.maskTool===c.previous.tool)?.click();
    updatePreview();redrawMask();
  }
  $("bg-brush-hardness").oninput=e=>{$("bg-brush-hardness-value").textContent=e.target.value+"%";};
  $("bg-mask-preview").onclick=()=>{
    if(!bgCorrection)return;
    bgCorrection.preview=!bgCorrection.preview;
    $("bg-mask-preview").setAttribute("aria-pressed",String(bgCorrection.preview));redrawMask();
  };
  $("bg-mask-cancel").onclick=()=>{if(!bgCorrection?.saving){endBackgroundCorrection();if(!aiPreview)leaveBackgroundMode();updatePreview();}};
  async function applyCorrectedBackground(){
    const staged=Boolean(aiPreview);
    if(await saveBackgroundCorrection()&&staged)await applyBackgroundPreview();
  }
  async function saveBackgroundCorrection(){
    const c=bgCorrection;if(!c||c.saving||drawingPointer!==null)return;
    bgError="";c.saving=true;bgStatus="Applying cutout…";updatePreview();
    try{
      const canvas=document.createElement("canvas");canvas.width=c.original.naturalWidth;canvas.height=c.original.naturalHeight;
      const ctx=canvas.getContext("2d");paintMask(ctx,canvas.width,canvas.height,c.actions,c.step);
      ctx.globalCompositeOperation="destination-over";ctx.fillStyle="#000";ctx.fillRect(0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!blob)throw Error("Could not encode mask.");
      const mask=await uploadFile(new File([blob],"correction.png",{type:"image/png"}),true);
      const index=new URL(c.result.uri,location.href).pathname.split("/").pop();
      const response=await fetch(savedRunUrl(c.result.historyId)+"/correct/"+index,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mask,filename:c.result.filename,revision:c.result.revision||"",immutable:true})});
      const payload=await response.json();if(!response.ok)throw Error(payload.error||"Could not save correction.");
      const corrected=payload.history_id?createRenderResult(payload,"background",{...c.result.request,transparent:true}):{...c.result,uri:payload.image_data,revision:payload.revision,thumbnail:makeThumbnail(payload.image_data)};
      bgStatus="Correction saved";endBackgroundCorrection();
      if(aiPreview){aiPreview=corrected;aiRaw=corrected;resetAiAdjustments(false);aiAppliedSettings=JSON.stringify(backgroundSettings());bgShowSelection=true;showResultImage(corrected);bgStatus="Corrected selection · apply or discard";}
      else{leaveBackgroundMode(false);await promoteWorkingCanvas(corrected);}
      displayedBatch=null;updatePreview();renderHistory();return true;
    }catch(error){bgError="Could not prepare the corrected cutout. Your brush work is still here.";bgStatus=bgError;c.saving=false;updatePreview();queueNotice(bgError);return false;}
  }
  for(const id of Object.keys(bgSettingsFields)){
    const field=$(id);
    const sync=()=>{$(id+"-val").textContent=id==="bg-threshold"?(Number(field.value)?field.value+"%":"Auto"):(Number(field.value)>0&&id==="bg-edge-expand"?"+":"")+field.value+" px";};
    field.addEventListener("input",sync);sync();
  }
  function selectBackgroundFiles(files){
    if(toolLayerId){queueNotice("Use Layers to replace the selected image.");return;}
    if(bgBusy||bgCorrection||bgOpeningCorrection)return;
    const chosen=Array.from(files||[]);
    if(!chosen.length)return;
    if(chosen.length>32){bgStatus="Choose no more than 32 images per batch.";updatePreview();return;}
    if(chosen.some(file=>file.size>PIXEL_POLICY.uploadBytes)){bgStatus=uploadLimitMessage;updatePreview();return;}
    bgSource=chosen;
    if(bgUrl)URL.revokeObjectURL(bgUrl);bgUrl=URL.createObjectURL(chosen[0]);
    $("bg-original").src=bgUrl;
    $("bg-thumbnail").src=bgUrl;$("bg-thumbnail").hidden=false;$("bg-tile").classList.add("has-image");$("bg-clear").hidden=false;
    $("bg-count").textContent=chosen.length+" image"+(chosen.length===1?"":"s")+" selected";
    bgStatus="";showResultImage(null);
  }
  let aiRefineTimer;
  $("bg-settings").addEventListener("input",()=>{
    updatePreview();
    clearTimeout(aiRefineTimer);
    if(aiPreview&&aiRaw&&!upscaleMode&&!bgCorrection&&!bgBusy)aiRefineTimer=setTimeout(()=>{
      if(backgroundMode&&aiPreview&&aiRaw&&!upscaleMode&&!bgCorrection&&!bgBusy&&JSON.stringify(backgroundSettings())!==aiAppliedSettings)void refineAiPreview();
    },320);
  });
  $("bg-choose").onclick=()=>$("bg-file").click();
  $("bg-file").onchange=event=>{selectBackgroundFiles(event.target.files);event.target.value="";};
  $("bg-clear").onclick=()=>{
    if(bgBusy||bgCorrection||bgOpeningCorrection)return;bgSource=[];if(bgUrl)URL.revokeObjectURL(bgUrl);bgUrl=null;
    $("bg-original").removeAttribute("src");$("bg-thumbnail").removeAttribute("src");$("bg-thumbnail").hidden=true;
    $("bg-tile").classList.remove("has-image");$("bg-clear").hidden=true;$("bg-file").value="";
    $("bg-count").textContent="Choose up to 32 images";bgStatus="";showResultImage(null);
  };
  $("bg-tile").ondragover=event=>event.preventDefault();
  $("bg-tile").ondrop=event=>{event.preventDefault();selectBackgroundFiles(event.dataTransfer.files);};
  $("bg-run").onclick=async()=>{
    if(!bgSource.length||bgBusy||bgCorrection||bgOpeningCorrection||$("bg-run").disabled)return;
    if(aiPreview&&aiRaw&&!upscaleMode){void refineAiPreview();return;}
    bgError="";bgBusy=true;$("bg-file").disabled=true;$("bg-choose").disabled=true;$("bg-clear").disabled=true;
    const upscale=upscaleMode,origin=toolOrigin,originLayer=toolLayerId,projectId=currentRenderProjectId();
    const label=upscale?"Upscaling":"Removing background";
    toolOperation={id:originLayer,phase:label,detail:"Preparing inputs",started:performance.now()};
    bgStatus=label+" · preparing";updatePreview();syncLayerPanel();
    const files=[...bgSource],sources=[],uploadErrors=[],settings=upscale?{upscale_factor:Number($("upscale-factor").value),creativity:Number($("upscale-creativity").value)}:backgroundSettings();
    $("upscale-factor").disabled=$("upscale-creativity").disabled=true;
    for(const id of [...Object.keys(bgSettingsFields),"bg-fill-holes","bg-max-hole"])$(id).disabled=true;
    try{
      for(const [index,file] of files.entries()){
        if(!file.path){toolOperation.phase="Uploading image "+(index+1)+" of "+files.length;toolOperation.detail="Preparing input image";bgStatus=toolOperation.phase;updatePreview();syncLayerPanel();}
        try{sources.push({path:file.path?await materializeLayerInput(layerById(originLayer),file.path):await uploadFile(file),file});}
        catch(error){uploadErrors.push(file.name+": "+error.message);}
      }
      if(!sources.length)throw new Error("No images could be uploaded.");
      if(projectId!==currentRenderProjectId())throw Error("Project changed before rendering. Retry in the intended project.");
      bgStatus=(upscale?"Upscaling ":"Removing backgrounds from ")+sources.length+" image"+(sources.length===1?"":"s")+"…";updatePreview();
      toolOperation.phase=label;toolOperation.detail="Processing request · original image stays visible";syncLayerPanel();updatePreview();
      toolOperation.jobId=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");updatePreview();
      const layerInput=sources.find(({file})=>file.path===origin)?.path;
      const job={id:toolOperation.jobId,mode:upscale?"upscale":"background",toolLocal:true,request:{image_count:sources.length}};
      rememberReceipt(job);
      queueJobs.push(job);drawQueue();void refreshQueue();
      await submitRenderReceipt(job,upscale?"/local/upscale":"/local/background-removal",{project_id:projectId,sources:sources.map(item=>item.path),settings:!upscale&&origin?{}:settings,layer_source:layerInput});
      const payload=await pollReceipt(job.id);
      if(payload.absent){forgetActiveRender(job);throw Error(job.admissionError||"No record for the previous render. Check History before retrying.");}
      if(payload.error&&!payload.images?.length){forgetActiveRender(job);throw Error(payload.error);}
      if(payload.cancelled||payload.error){await loadSavedHistory();forgetActiveRender(job);if(payload.error)throw Error(payload.error);}
      if(payload.cancelled){bgStatus="Operation cancelled · original layer unchanged";queueNotice(bgStatus);return;}
      if(!Array.isArray(payload.images)||!payload.images.length){forgetActiveRender(job);throw Error("No images were processed. Your original is unchanged. Try again.");}
      const results=payload.images.map(image=>createRenderResult(image,upscale?"upscale":"background",{source:sources[image.source_index].path,...(!upscale&&origin?{threshold:0,edge_expand:0,edge_softness:0,fill_holes:false,max_hole_size:5}:settings),transparent:Boolean(image.transparent)}));
      if(results.length>1)for(const result of results)result.batch=results;
      const cover=results[0];
      docState.history=[cover,...docState.history.filter(item=>item.historyId!==cover.historyId)];
      renderHistory();
      const failed=uploadErrors.length+(payload.errors||[]).length;
      bgStatus="Done · "+results.length+" of "+files.length+" images"+(failed?" · "+failed+" failed":"");
      if(projectId!==currentRenderProjectId()){forgetActiveRender(job);queueNotice("Processed images saved in Assets for another project.");return;}
      const affected=results.find(result=>result.request.source===layerInput);
      const guard=()=>activeMode==="edit" && selectedLayerId===originLayer && layerById(originLayer)?.path===origin && backgroundMode && upscaleMode===upscale && toolLayerId===originLayer && toolOrigin===origin;
      if(affected&&guard()){
        aiPreview=affected;
        if(!upscale){aiRaw=affected;bgDetectedRaw=affected;aiMaskSource=layerInput;aiAppliedSettings=JSON.stringify({threshold:0,edge_expand:0,edge_softness:0,fill_holes:false,max_hole_size:5});

        }
        showResultImage(aiPreview);bgStatus="Preview ready · apply or discard";
      }else{
        // Files uploaded into a batch tool are independent assets; never overwrite an unrelated layer.
        leaveBackgroundMode(true);
        queueNotice("Processed images saved in Assets.");
      }
      if(failed)queueNotice(failed+" images failed; successful results saved in Assets.");
      forgetActiveRender(job);
    }catch(error){bgError=error.message||"Could not process the image. Try again.";bgStatus=bgError;void loadSavedHistory();}
     finally{
       // If presentation failed after admission, retain the durable receipt.
       const unfinished=queueJobs.find(j=>j.id===toolOperation?.jobId&&j.toolLocal);
       if(unfinished){unfinished.toolLocal=false;unfinished.recoveryOnly=true;startNextRender();}
       toolOperation=null;bgBusy=false;$("upscale-factor").disabled=$("upscale-creativity").disabled=false;$("bg-file").disabled=false;$("bg-choose").disabled=false;$("bg-clear").disabled=false;for(const id of [...Object.keys(bgSettingsFields),"bg-fill-holes"])$(id).disabled=false;$("bg-max-hole").disabled=!$("bg-fill-holes").checked;renderStatus();}
  };
  $("ai-cancel-run").onclick=async()=>{
    const op=toolOperation;if(!op?.jobId||op.cancelling)return;
    bgError="";op.cancelling=true;bgStatus="Requesting cancellation…";updatePreview();
    try{
      let response;
      for(let i=0;i<3;i++){
        response=await fetch("/local/cancel/"+op.jobId,{method:"POST"});
        if(response.status!==404||toolOperation!==op)break;
        await new Promise(resolve=>setTimeout(resolve,200));
      }
      if(toolOperation!==op)return;
      if(!response.ok)throw Error("Operation already finished or cancellation unavailable.");
      bgStatus="Cancelling · waiting for model to stop";op.detail=bgStatus;
    }catch(error){if(toolOperation===op){op.cancelling=false;bgError=error.message;bgStatus=bgError;}}
    finally{if(toolOperation===op){updatePreview();syncLayerPanel();}}
  };
  // AI inspection and workspace affordances
  function resetAiAdjustments(refresh=true){
    for(const id of ["bg-threshold","bg-edge-expand","bg-edge-softness","bg-max-hole"]){
      const el=$(id);el.value=el.defaultValue;el.dispatchEvent(new Event("input",{bubbles:refresh}));
    }
    $("bg-fill-holes").checked=false;$("bg-max-hole").disabled=true;
    if(refresh)updatePreview();
  }
  $("ai-reset").onclick=()=>{resetAiAdjustments();if(aiRaw&&!bgBusy)void refineAiPreview();};
  for(const id of ["upscale-creativity","bg-threshold","bg-edge-expand","bg-edge-softness","bg-max-hole"]){
    const input=$(id),value=$(id+"-val");
    input.addEventListener("dblclick",()=>{if(input.disabled)return;input.value=input.defaultValue;input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));});
    value.tabIndex=0;value.setAttribute("role","button");value.title="Enter a value";
    const edit=()=>{
      if(input.disabled||value.hidden)return;
      const number=document.createElement("input");number.type="number";number.className="ai-inline-number";
      number.min=input.min;number.max=input.max;number.step=input.step;number.value=input.value;
      number.setAttribute("aria-label",input.labels?.[0]?.textContent.trim()||"Adjustment value");
      value.hidden=true;value.after(number);number.focus();number.select();
      let done=false;
      const finish=commit=>{if(done)return;done=true;if(commit&&number.value!==""&&Number.isFinite(number.valueAsNumber)){input.value=String(Math.max(+input.min,Math.min(+input.max,number.valueAsNumber)));input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));}number.remove();value.hidden=false;};
      number.addEventListener("blur",()=>finish(true));number.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key==="Escape"){e.preventDefault();e.stopPropagation();finish(e.key==="Enter");value.focus();}});
    };
    value.addEventListener("click",e=>{e.preventDefault();edit();});value.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopPropagation();edit();}});
  }
  // Overlay an inspection-only grayscale alpha matte at the same stage coordinates.
  const aiMaskOverlay=document.createElement("img");aiMaskOverlay.id="ai-mask-overlay";aiMaskOverlay.alt="Alpha mask, white foreground and black background";aiMaskOverlay.hidden=true;previewStage.append(aiMaskOverlay);
  function clearAiMaskView(){const image=$("ai-mask-overlay");if(image)image.hidden=true;$("ai-mask-view").setAttribute("aria-pressed","false");}
  async function showAiMask(){
    if(!aiPreview||upscaleMode||bgCorrection)return;
    const result=$("result-img"),uri=result.src;
    try{await result.decode();if(!aiPreview||result.src!==uri)return;
      const ratio=Math.min(1,1400/Math.max(result.naturalWidth,result.naturalHeight));
      const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(result.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(result.naturalHeight*ratio));
      const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(result,0,0,canvas.width,canvas.height);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);for(let i=0;i<pixels.data.length;i+=4){const a=pixels.data[i+3];pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=a;pixels.data[i+3]=255;}ctx.putImageData(pixels,0,0);
      if(splitOn)setSplitView(false);
      aiMaskOverlay.src=canvas.toDataURL("image/png");aiMaskOverlay.hidden=false;$("ai-mask-view").setAttribute("aria-pressed","true");syncAiInspectionTransform();
    }catch(error){queueNotice("Could not display the alpha mask.");}
  }
  function syncAiInspectionTransform(){
    const result=$("result-img"),style=getComputedStyle(result);
    if(!aiMaskOverlay.hidden){aiMaskOverlay.style.transform=style.transform;aiMaskOverlay.style.transformOrigin=style.transformOrigin;}
    const bgOverlay=$("bg-effect-overlay");if(bgOverlay&&!bgOverlay.hidden){bgOverlay.style.transform=style.transform;bgOverlay.style.transformOrigin=style.transformOrigin;}
    if(splitOn&&backgroundMode){$("split-source").style.transform=style.transform;$("split-source").style.transformOrigin=style.transformOrigin;}
    else $("split-source").style.removeProperty("transform");
  }
  $("ai-mask-view").onclick=()=>{if(aiMaskOverlay.hidden)void showAiMask();else clearAiMaskView();};
  const aiCompare=$("split-toggle");aiCompare.addEventListener("click",()=>{clearAiMaskView();if(backgroundMode&&!upscaleMode){bgShowSelection=false;syncBackgroundEffects();}requestAnimationFrame(syncAiInspectionTransform);});
  new MutationObserver(syncAiInspectionTransform).observe($("result-img"),{attributes:true,attributeFilter:["style","src","class"]});
  new MutationObserver(syncAiInspectionTransform).observe(previewStage,{attributes:true,attributeFilter:["style","class"]});
  $("result-img").addEventListener("load",()=>{if(!aiMaskOverlay.hidden)void showAiMask();});

// Read immutable revision stacks; navigate by invoking existing undo/redo restoration.
  // Sidebar resize with keyboard support.
  const resizeWorkspace=document.querySelector(".workspace"), dockedPanels=matchMedia("(min-width: 1181px)");
  const defaultWidthProbe=document.createElement("span");defaultWidthProbe.className="workspace-panel-width-probe";defaultWidthProbe.setAttribute("aria-hidden","true");resizeWorkspace.append(defaultWidthProbe);
  const defaultPanelWidth=()=>defaultWidthProbe.getBoundingClientRect().width;
  for(const [side,panel] of [["left",$("background-inputs").closest(".panel")],["right",$("studio-history")]]){
    if(!panel)continue;const key="fibo-panel-"+side,css="--"+side+"-panel-width",handle=document.createElement("div");handle.className="workspace-resize-handle "+side;handle.setAttribute("role","separator");handle.setAttribute("aria-orientation","vertical");handle.setAttribute("aria-label","Resize "+side+" sidebar");handle.tabIndex=0;panel.append(handle);panel.classList.add("resizable-panel");
    const reset=()=>{resizeWorkspace.style.removeProperty(css);handle.setAttribute("aria-valuenow",String(Math.round(defaultPanelWidth())));try{localStorage.removeItem(key);}catch{}};
    const set=(n,restore=false)=>{
      if(!dockedPanels.matches)return;
      const min=defaultPanelWidth(),rail=parseFloat(getComputedStyle(resizeWorkspace).getPropertyValue("--rail-width"))||52,other=side==="left"?$("studio-history"):$("background-inputs").closest(".panel");
      const max=Math.max(min,Math.min(440,resizeWorkspace.clientWidth-rail-Math.max(min,other.getBoundingClientRect().width)-340));
      const width=Math.max(min,Math.min(Math.floor(max),Math.round(n)));
      handle.setAttribute("aria-valuemin",String(Math.round(min)));
      if(width<=min){if(!restore)reset();return;}
      resizeWorkspace.style.setProperty(css,width+"px");handle.setAttribute("aria-valuenow",String(width));
      if(!restore)try{localStorage.setItem(key,String(width));}catch{}
    };
    const restore=()=>{
      if(!dockedPanels.matches)return;
      try{const n=Number(localStorage.getItem(key));if(n>0)set(n,true);}catch{}
      handle.setAttribute("aria-valuemin",String(Math.round(defaultPanelWidth())));
      handle.setAttribute("aria-valuenow",String(Math.round(panel.getBoundingClientRect().width||defaultPanelWidth())));
    };
    restore();
    dockedPanels.addEventListener("change",restore);
    handle.addEventListener("pointerdown",e=>{if(e.button!==0)return;e.preventDefault();handle.setPointerCapture(e.pointerId);const start=e.clientX,width=panel.getBoundingClientRect().width;const move=ev=>set(width+(side==="left"?1:-1)*(ev.clientX-start));const end=()=>{handle.removeEventListener("pointermove",move);handle.removeEventListener("lostpointercapture",end);document.body.classList.remove("resizing-sidebar");};document.body.classList.add("resizing-sidebar");handle.addEventListener("pointermove",move);handle.addEventListener("lostpointercapture",end);});
    handle.addEventListener("keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();set(panel.getBoundingClientRect().width+(e.key==="ArrowRight"?1:-1)*(side==="left"?1:-1)*16);}});
    handle.addEventListener("dblclick",reset);
  }

  // Shared background selection. The canvas is preview-only; full-resolution composition occurs on Apply.
  function backgroundEffectSettings(){return {mode:bgEffect,strength:Number($("bg-blur-strength").value),color:$("bg-replace-color").value,replacement:bgReplacementPath,name:bgReplacementName};}
  function hideBackgroundEffectPreview(){bgPreviewVersion++;bgPreviewKey="";const canvas=$("bg-effect-overlay");if(canvas)canvas.hidden=true;}
  const effectImageCache=new Map();
  async function effectImage(uri){
    let pending=effectImageCache.get(uri);
    if(pending){
      // Hits renew recency, including an in-flight decode.
      effectImageCache.delete(uri);
      effectImageCache.set(uri,pending);
      return pending;
    }
    const image=new Image();image.src=uri;
    pending=image.decode().then(()=>image).catch(error=>{
      // An evicted decode can settle after a newer decode for this URI.
      if(effectImageCache.get(uri)===pending)effectImageCache.delete(uri);
      throw error;
    });
    effectImageCache.set(uri,pending);
    if(effectImageCache.size>13)effectImageCache.delete(effectImageCache.keys().next().value);
    return pending;
  }
  function drawCover(ctx,image,w,h){const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight),iw=image.naturalWidth*scale,ih=image.naturalHeight*scale;ctx.drawImage(image,(w-iw)/2,(h-ih)/2,iw,ih);}
  function renderBackgroundEffect(canvas,original,cutout,replacement,effect,selection=false,thumbnail=false){
    const w=canvas.width,h=canvas.height,ctx=canvas.getContext("2d");ctx.clearRect(0,0,w,h);
    const paint=image=>thumbnail?drawCover(ctx,image,w,h):ctx.drawImage(image,0,0,w,h);
    if(selection){
      paint(original);
      const overlay=document.createElement("canvas");overlay.width=w;overlay.height=h;
      const oc=overlay.getContext("2d");oc.fillStyle="rgba(137,104,225,.4)";oc.fillRect(0,0,w,h);
      oc.strokeStyle="rgba(219,206,255,.34)";oc.lineWidth=Math.max(1,w/450);
      const spacing=Math.max(7,w/95);for(let x=-h;x<w;x+=spacing){oc.beginPath();oc.moveTo(x,0);oc.lineTo(x+h,h);oc.stroke();}
      oc.globalCompositeOperation="destination-out";oc.drawImage(cutout,0,0,w,h);ctx.drawImage(overlay,0,0);return;
    }
    if(effect.mode==="blur"){
      paint(original);
      ctx.save();ctx.filter="blur("+(effect.strength/100*Math.min(w,h)*.06)+"px)";paint(original);ctx.restore();
    }else if(effect.mode==="replace"){
      ctx.fillStyle=effect.color;ctx.fillRect(0,0,w,h);if(replacement)drawCover(ctx,replacement,w,h);
    }else if(!cutout){paint(original);return;}
    if(cutout)paint(cutout);else if(effect.mode!=="blur")paint(original);
  }
  function syncBackgroundEffects(){
    const active=backgroundMode&&!upscaleMode,pending=!!aiPreview,correcting=!!bgCorrection;
    $("bg-effect-panel").hidden=!active;
    if(!active){$("bg-run").hidden=upscaleMode&&pending;hideBackgroundEffectPreview();return;}
    const effect=backgroundEffectSettings();
    for(const b of $("bg-effect-options").querySelectorAll("button")){b.setAttribute("aria-pressed",String(b.dataset.bgEffect===effect.mode));b.disabled=correcting||bgAssetBusy||pending&&bgBusy;}
    $("bg-blur-settings").hidden=effect.mode!=="blur";$("bg-replace-settings").hidden=effect.mode!=="replace";
    $("bg-blur-value").textContent=effect.strength+"%";
    $("bg-replace-color").disabled=!!effect.replacement||bgAssetBusy;$("bg-replace-asset").disabled=bgAssetBusy||correcting;
    $("bg-replace-clear").hidden=!effect.replacement;$("bg-replace-name").textContent=effect.replacement?(effect.name||"Image asset"):"Solid color";
    $("bg-selection-actions").hidden=!pending||correcting;
    $("bg-selection-toggle").setAttribute("aria-pressed",String(bgShowSelection));
    $("bg-selection-toggle").textContent=bgShowSelection?"Hide selection":"Show selection";
    $("bg-edit-mask").disabled=bgBusy||bgOpeningCorrection;
    $("bg-reset-selection").disabled=bgBusy||!bgDetectedRaw;
    const detectionStatus=bgBusy&&!pending?"Selecting background…":pending?"Background selected":bgStatus||"Works on mostly solid backgrounds. Use a layer mask for complex edges.";
    if($("bg-detection-status").textContent!==detectionStatus)$("bg-detection-status").textContent=detectionStatus;
    $("ai-preview-colors").hidden=effect.mode!=="remove";$("ai-preview-colors").previousElementSibling.hidden=effect.mode!=="remove";
    $("bg-run").hidden=pending&&(!aiRaw||JSON.stringify(backgroundSettings())===aiAppliedSettings);
    if(correcting){hideBackgroundEffectPreview();return;}
    const source=aiMaskSource||toolOrigin,uri=aiPreview?.uri||"",key=JSON.stringify([source,uri,effect,bgShowSelection,splitOn]);
    if(!source||key===bgPreviewKey)return;
    bgPreviewKey=key;const version=++bgPreviewVersion;
    // Decode once, render local thumbnails and the selected effect at interactive preview resolution.
    void (async()=>{
      try{
        const [original,cutout,replacement]=await Promise.all([effectImage(draftUploadUrl(source)),uri?effectImage(uri):Promise.resolve(null),effect.replacement?effectImage(draftUploadUrl(effect.replacement)):Promise.resolve(null)]);
        if(version!==bgPreviewVersion||!backgroundMode||upscaleMode||bgCorrection)return;
        for(const button of $("bg-effect-options").querySelectorAll("button")){
          const canvas=button.querySelector("canvas"),mode=button.dataset.bgEffect;
          renderBackgroundEffect(canvas,original,cutout,mode==="replace"?replacement:null,{...effect,mode},false,true);
        }
        const canvas=$("bg-effect-overlay"),selection=bgShowSelection&&!splitOn;
        if(!cutout||(!selection&&effect.mode==="remove")){canvas.hidden=true;scheduleCompositionRender();return;}
        const factor=Math.min(1,1600/Math.max(original.naturalWidth,original.naturalHeight));
        canvas.width=Math.max(1,Math.round(original.naturalWidth*factor));canvas.height=Math.max(1,Math.round(original.naturalHeight*factor));
        renderBackgroundEffect(canvas,original,cutout,replacement,effect,selection);
        canvas.hidden=false;syncAiInspectionTransform();scheduleCompositionRender();
      }catch(error){if(version===bgPreviewVersion){const canvas=$("bg-effect-overlay");if(canvas)canvas.hidden=true;bgPreviewKey="";}}
    })();
  }
  const bgEffectOverlay=document.createElement("canvas");bgEffectOverlay.id="bg-effect-overlay";bgEffectOverlay.hidden=true;bgEffectOverlay.setAttribute("aria-hidden","true");previewStage.append(bgEffectOverlay);
  $("bg-effect-options").onclick=e=>{const b=e.target.closest("[data-bg-effect]");if(!b||b.disabled)return;bgEffect=b.dataset.bgEffect;bgShowSelection=false;clearAiMaskView();updatePreview();};
  $("bg-selection-toggle").onclick=()=>{if(!aiPreview)return;bgShowSelection=!bgShowSelection;clearAiMaskView();if(splitOn)setSplitView(false);updatePreview();};
  $("bg-edit-mask").onclick=()=>{if(aiPreview&&!bgBusy){clearAiMaskView();void startBackgroundCorrection();}};
  $("bg-reset-selection").onclick=()=>{if(!bgDetectedRaw||bgBusy)return;clearTimeout(aiRefineTimer);aiPreview=bgDetectedRaw;aiRaw=bgDetectedRaw;resetAiAdjustments(false);aiAppliedSettings=JSON.stringify(backgroundSettings());bgShowSelection=true;showResultImage(aiPreview);bgStatus="Original selection restored";updatePreview();};
  $("bg-blur-strength").oninput=()=>{bgShowSelection=false;clearAiMaskView();syncBackgroundEffects();};
  $("bg-replace-color").oninput=()=>{bgShowSelection=false;clearAiMaskView();syncBackgroundEffects();};
  $("bg-replace-clear").onclick=()=>{bgReplacementPath=null;bgReplacementName="";bgShowSelection=false;updatePreview();};
  let bgAssetChoices=[];
  let bgAssetRead=null,bgAssetPhase="loading";
  function renderBackgroundAssetPicker(message){
    const grid=$("bg-asset-grid"),query=$("bg-asset-search").value.trim().toLowerCase();
    const choices=bgAssetChoices.filter(a=>(a.name||a.filename||"").toLowerCase().includes(query)),byId=new Map(choices.map(a=>[a.id,a]));
    const searchAction=query?clearSearchAction("bg-asset-search"):null;
    const panel=bgAssetPhase==="loading"?{kind:"loading",compact:true,label:"Loading Library…"}:
      bgAssetPhase==="error"?{kind:"error",compact:true,title:"Could not load Library",hint:"Try again to see your images.",action:{label:"Retry",run:()=>{$("bg-asset-search").focus({preventScroll:true});void loadBackgroundAssets();}},announce:true}:
      choices.length?null:{compact:true,kind:query?"search":"empty",title:query?"No matching images":"No images in your Library yet",hint:query?"Try a different image name.":"Upload or save an image to select it here.",action:searchAction,announce:true};
    StudioReact.feedback($("bg-asset-feedback"),panel);
    $("bg-asset-status").textContent=message||(choices.length?choices.length+" images":"");
    StudioReact.replacementChoices(grid,{
      choices:choices.map(a=>({id:a.id,name:a.name||a.filename,url:assetApi+mediaPath(a)+"/thumb"})),busy:bgAssetBusy,
      onSelect:async id=>{
        if(bgAssetBusy)return;const asset=byId.get(id);if(!asset)return;
        const dialog=$("bg-asset-picker"),origin=toolLayerId,request=new AbortController();
        bgAssetApply=request;bgAssetBusy=true;renderBackgroundAssetPicker("Preparing image…");let message="";
        try{
          const payload=await assetRequest(mediaPath(asset)+"/source",{method:"POST",signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])});if(!draftUploadUrl(payload.source))throw Error("Invalid asset source");
          await effectImage(draftUploadUrl(payload.source));if(bgAssetApply!==request||!dialog.open||!backgroundMode||upscaleMode||toolLayerId!==origin)return;
          bgReplacementPath=payload.source;bgReplacementName=asset.name||asset.filename;bgEffect="replace";bgShowSelection=false;$("bg-asset-picker").close();
        }catch(error){if(!request.signal.aborted)message="Could not prepare that image. Try choosing it again.";}
        finally{if(bgAssetApply===request){bgAssetApply=null;bgAssetBusy=false;if(dialog.open)renderBackgroundAssetPicker(message);updatePreview();}}
      }
    });
  }
  $("bg-asset-search").oninput=()=>renderBackgroundAssetPicker(bgAssetBusy?"Preparing image…":undefined);
  $("bg-asset-close").onclick=()=>$("bg-asset-picker").close();
  $("bg-asset-picker").addEventListener("close",()=>{
    if($("bg-asset-picker").open)return;
    bgAssetRead?.abort();bgAssetRead=null;
    if(bgAssetApply){bgAssetApply.abort();bgAssetApply=null;bgAssetBusy=false;updatePreview();}
  });
  async function loadBackgroundAssets(){
    bgAssetRead?.abort();const read=new AbortController();bgAssetRead=read;
    const grid=$("bg-asset-grid"),dialog=$("bg-asset-picker");
    bgAssetChoices=[];bgAssetPhase="loading";grid.setAttribute("aria-busy","true");renderBackgroundAssetPicker();
    try{
      const {assets:saved,inventory}=await readStudioCatalog();
      if(bgAssetRead!==read||!dialog.open)return;
      if(!Array.isArray(saved)||!Array.isArray(inventory))throw Error("Invalid asset list");
      bgAssetChoices=[...saved.map(a=>({...a,kind:"saved"})),...inventory];bgAssetPhase="ready";renderBackgroundAssetPicker();
    }catch(error){
      if(bgAssetRead!==read||!dialog.open)return;
      bgAssetPhase="error";renderBackgroundAssetPicker();
    }finally{if(bgAssetRead===read){bgAssetRead=null;grid.removeAttribute("aria-busy");}}
  }
  $("bg-replace-asset").onclick=()=>{
    const dialog=$("bg-asset-picker");if(bgAssetBusy||dialog.open)return;
    $("bg-asset-search").value="";dialog.showModal();void loadBackgroundAssets();
  };
  void updateGenerationAvailability();
  layout.remove();
} catch (error) {
  for (const node of workspaceNodes) node.remove();
  document.getElementById("studio-start-error").hidden = false;
  console.error("Studio could not start", error);
}
