const path=require("path");
module.exports={requires:{bundle:"python"},run:[{
  method:"shell.run",params:{message:{_:["python","-B","tools/pinokio_runtime.py","stop"]}}
},{method:"script.stop",params:{uri:"~/api/"+path.basename(__dirname)+"/start.js"}}]};
