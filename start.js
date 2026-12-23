module.exports={
  requires:{bundle:"python"},
  daemon:true,
  run:[{
    method:"shell.run",
    params:{
      env:{HF_HUB_OFFLINE:"1",TRANSFORMERS_OFFLINE:"1",PIP_NO_INDEX:"1",PYTHONNOUSERSITE:"1"},
      message:{_:["app/runtime/studio-venv/Scripts/python.exe","-I","-B","-u","tools/pinokio_runtime.py","start"]},
      on:[{event:"/PINOKIO_STUDIO_READY (http:\\/\\/127\\.0\\.0\\.1:[0-9]+\\/)/",done:true}]
    }
  },{method:"local.set",params:{url:"{{input.event[1]}}"}}]
};
