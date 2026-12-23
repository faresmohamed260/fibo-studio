// Pinokio orchestrates native shell and download operations for the pinned app.
const fs=require("fs");
const path=require("path");
const shell=message=>({method:"shell.run",params:{message}});
module.exports=async (kernel,info)=>{
  const manifest=JSON.parse(fs.readFileSync(path.join(__dirname,"release-manifest.json"),"utf8"));
  if(typeof info?.running==="function"&&info.running("start.js"))
    throw new Error("Stop Studio before installation or repair.");
  if(manifest.platform!=="win32-x64" || kernel.platform!=="win32" || kernel.arch!=="x64")throw new Error("This Studio release requires Windows x64.");
  return {requires:{bundle:"python"},run:[
    shell({_:["python","-B","tools/payload_integrity.py","prepare"]}),
    ...manifest.payload.map(a=>{
      if(!/^[a-f0-9]{64}$/.test(a.sha256))throw new Error("Invalid payload pin");
      return {when:"{{exists('runtime/pinokio-prepared.json') && exists('runtime/pinokio-public-downloads.json') && !exists('local-qa.json') && !exists('cache/"+a.sha256+"')}}",
        method:"fs.download",params:{uri:a.url,path:"cache/"+a.sha256}};
    }),
    shell({_:["python","-B","tools/payload_integrity.py","bootstrap"]}),
    shell({_:["app/runtime/python/python.exe","-I","-B","tools/pinokio_install.py"]})
  ]};
};
