module.exports={
  version:"3.7",
  title:"FIBO Studio",
  description:"Local AI photo studio with a private ComfyUI worker",
  menu:async (kernel,info)=>{
    for(const action of ["install.js","repair.js","update.js","stop.js"]){
      if(info.running(action))return [{default:true,text:"In progress",href:action}];
    }
    if(info.running("start.js")){
      const local=info.local("start.js");
      const url=local&&typeof local.url==="string"&&/^http:\/\/127\.0\.0\.1:[0-9]{1,5}\/?$/.test(local.url)?local.url:null;
      return [...(url?[{default:true,text:"Open Studio",href:url}]:[]),
        {default:!url,text:"Terminal",href:"start.js"},
        {text:"Stop",href:"stop.js"}];
    }
    if(!info.exists("runtime/pinokio-ready.json"))return [{default:true,text:"Install / Resume",href:"install.js"}];
    return [{default:true,text:"Start",href:"start.js"},
      {text:"Repair",href:"repair.js"},{text:"Apply checked-out release",href:"update.js"}];
  }
};
