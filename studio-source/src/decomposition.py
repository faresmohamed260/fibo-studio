"""Experimental local semantic decomposition; no production UI or schema changes."""
import argparse, gc, io, json, math, time, uuid
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps, ImageDraw
from scipy.ndimage import binary_dilation
from segmentation import Segmenter

from paths import ROOT, CACHE
MODELS=CACHE/"decomposition"
CATEGORIES=("Characters","Objects","Places","Text","Effects","Background")
# Deliberately conservative fallback; semantic classification is not inferred
# from relative depth. User can recategorize later.
PEOPLE={"person","man","woman","boy","girl","child","baby","people","human","face","head"}
ANIMALS={"cat","dog","bird","horse","cow","sheep","bear","elephant","lion","tiger","rabbit","kitten","puppy","animal"}
PLACES={"building","house","sky","mountain","road","street","wall","floor","grass","tree","landscape","cloud","window","door","ground","fence","water","sea","ocean","river","beach"}
def category(label, text=False):
    if text:return "Text"
    words=set(label.lower().replace("-"," ").split())
    if words & (PEOPLE|ANIMALS):return "Characters"
    if words & PLACES:return "Places"
    if words & {"shadow","reflection","glow"}:return "Effects"
    return "Objects"

def clean_box(box,w,h):
    if len(box)!=4 or not all(math.isfinite(float(x)) for x in box):return None
    x1,y1,x2,y2=map(float,box)
    x1,x2=max(0,x1),min(w,x2);y1,y2=max(0,y1),min(h,y2)
    return [x1,y1,x2,y2] if x2-x1>=4 and y2-y1>=4 else None

def valid_text_quad(quad,w,h):
    if len(quad)!=8 or not all(math.isfinite(float(x)) for x in quad):return False
    p=np.array(quad,dtype=float).reshape(4,2)
    p[:,0]=np.clip(p[:,0],0,w-1);p[:,1]=np.clip(p[:,1],0,h-1)
    area=.5*abs(np.dot(p[:,0],np.roll(p[:,1],-1))-np.dot(p[:,1],np.roll(p[:,0],-1)))
    return area>=16 and np.ptp(p[:,0])>=3 and np.ptp(p[:,1])>=3

def iou(a,b):
    inter=np.count_nonzero(a&b)
    return inter/max(1,np.count_nonzero(a|b))

def partition(candidates,depth,shape):
    """Visible pixels assigned once. Relative inverse depth only estimates z-order.
    Text regions take priority, but are raster crops, not editable glyphs."""
    valid=[]
    for c in candidates:
        m=np.asarray(c["mask"],bool)
        area=int(m.sum())
        if area<max(16,int(m.size*.0003)) or (area>m.size*.96 and c["category"]!="Text"):continue
        if any(iou(m,v["mask"])>.88 for v in valid):continue
        valid.append({**c,"mask":m,"depth":float(np.median(depth[m])),"area":area})
    # Prefer explicit text and small foreground parts when depth ties.
    valid.sort(key=lambda c:(c["category"]=="Text",c["depth"],-c["area"]),reverse=True)
    used=np.zeros(shape,bool);layers=[]
    for c in valid:
        visible=c["mask"] & ~used
        if visible.sum()<max(16,c["area"]*.05):continue
        used|=visible
        layers.append({**c,"mask":visible})
    return list(reversed(layers)),used

def render_layers(source,background,layers):
    """Opaque binary visible layers guarantee exact original recomposition."""
    base=background.convert("RGBA")
    outputs=[("Background","Background",base,0,0)]
    for c in layers:
        alpha=Image.fromarray(c["mask"].astype(np.uint8)*255)
        bbox=alpha.getbbox()
        rgba=source.convert("RGBA");rgba.putalpha(alpha)
        outputs.append((c["label"],c["category"],rgba.crop(bbox),bbox[0],bbox[1]))
    composite=base.copy()
    for _,_,im,x,y in outputs[1:]:composite.alpha_composite(im,(x,y))
    if not np.array_equal(np.asarray(composite.convert("RGB")),np.asarray(source.convert("RGB"))):
        raise RuntimeError("Layer recomposition differs from original.")
    return outputs

class Engine:
    def __init__(self):
        self.florence=None; self.depth_model=None;self.lama_model=None;self.sam=Segmenter()
        self.stats=[]
    def run_stage(self,name,func):
        import torch
        gc.collect();torch.cuda.empty_cache();torch.cuda.reset_peak_memory_stats()
        start=time.perf_counter()
        try:
            result=func()
            torch.cuda.synchronize()
            return result
        finally:
            stat={"stage":name,"seconds":round(time.perf_counter()-start,3),"peak_mib":round(torch.cuda.max_memory_allocated()/1024**2,1)}
            self.stats.append(stat);print(json.dumps(stat),flush=True)
            gc.collect();torch.cuda.empty_cache()
    def detect(self,image):
        import torch
        from transformers import AutoProcessor, Florence2ForConditionalGeneration
        model_path=MODELS/"florence"
        if self.florence is None:
            self.processor=AutoProcessor.from_pretrained(model_path,local_files_only=True)
            self.florence=Florence2ForConditionalGeneration.from_pretrained(model_path,local_files_only=True,dtype=torch.float16).eval()
        model=self.florence.to("cuda")
        results={}
        try:
            with torch.inference_mode():
                for task in ("<OD>","<OCR_WITH_REGION>"):
                    inp=self.processor(text=task,images=image,return_tensors="pt")
                    inp={k:v.to(device="cuda",dtype=torch.float16 if v.is_floating_point() else v.dtype) for k,v in inp.items()}
                    ids=model.generate(**inp,max_new_tokens=512,num_beams=3,do_sample=False)
                    raw=self.processor.batch_decode(ids,skip_special_tokens=False)[0]
                    results[task]=self.processor.post_process_generation(raw,task=task,image_size=image.size)[task]
                    del inp,ids
        finally:
            model.to("cpu")
        return results
    def depth(self,image):
        import torch
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation
        if self.depth_model is None:
            self.depth_processor=AutoImageProcessor.from_pretrained(MODELS/"depth",local_files_only=True)
            self.depth_model=AutoModelForDepthEstimation.from_pretrained(MODELS/"depth",local_files_only=True).eval()
        model=self.depth_model.to("cuda")
        try:
            with torch.inference_mode():
                inputs=self.depth_processor(images=image,return_tensors="pt").to("cuda")
                output=model(**inputs).predicted_depth
                output=torch.nn.functional.interpolate(output.unsqueeze(1),size=(image.height,image.width),mode="bilinear",align_corners=False)[0,0]
                depth=output.float().cpu().numpy()
                del inputs,output
                return depth
        finally:model.to("cpu")
    def masks(self,image,detections):
        w,h=image.size;key=uuid.uuid4().hex;items=[]
        try:
            for box,label in list(zip(detections["<OD>"].get("bboxes",[]),detections["<OD>"].get("labels",[])))[:24]:
                box=clean_box(box,w,h)
                if not box:continue
                data,stats=self.sam.select(key,image,{"box":[box[0]/w,box[1]/h,box[2]/w,box[3]/h]})
                mask=np.asarray(Image.open(io.BytesIO(data)).getchannel("A"))>127
                items.append({"label":str(label),"category":category(str(label)),"mask":mask,"score":stats["score"]})
            ocr=detections["<OCR_WITH_REGION>"]
            for quad,label in list(zip(ocr.get("quad_boxes",[]),ocr.get("labels",[])))[:16]:
                if not str(label).strip() or not valid_text_quad(quad,w,h):continue
                alpha=Image.new("L",image.size);ImageDraw.Draw(alpha).polygon(list(zip(quad[::2],quad[1::2])),fill=255)
                items.append({"label":"Text region: "+str(label)[:100],"category":"Text","mask":np.asarray(alpha)>0,"score":None})
        finally:self.sam.release_gpu()
        return items
    def inpaint(self,image,mask,context_margin=8):
        import torch
        if not mask.any():return image.copy()
        # LaMa TorchScript from the IOPaint model release; no arbitrary remote code.
        if self.lama_model is None:
            import hashlib
            with (MODELS/"big-lama.pt").open("rb") as f:
                checksum=hashlib.file_digest(f,"md5").hexdigest()
            if checksum!="e3aa4aaa15225a33ec84f9f4bc47e500":raise ValueError("Unexpected upstream LaMa checkpoint checksum.")
            self.lama_model=torch.jit.load(str(MODELS/"big-lama.pt"),map_location="cpu").eval()
        # Benchmark native-resolution images only up to 1024 pixels per side.
        model=self.lama_model.to("cuda")
        w,h=image.size;ph=(-h)%8;pw=(-w)%8
        rgb=np.asarray(image,dtype=np.float32)/255
        rgb=np.pad(rgb,((0,ph),(0,pw),(0,0)),mode="edge")
        m=np.pad(binary_dilation(mask,iterations=context_margin).astype(np.float32) if context_margin else mask.astype(np.float32),((0,ph),(0,pw)),mode="edge")
        try:
            with torch.inference_mode():
                a=torch.from_numpy(rgb).permute(2,0,1).unsqueeze(0).to("cuda")
                b=torch.from_numpy(m).unsqueeze(0).unsqueeze(0).to("cuda")
                out=model(a,b)[0].permute(1,2,0)[:h,:w].clamp(0,1).cpu().numpy()
                result=Image.fromarray(np.rint(out*255).astype(np.uint8))
                del a,b,out
            return Image.composite(result,image,Image.fromarray(mask.astype(np.uint8)*255))
        finally:model.to("cpu")
    def decompose(self,image):
        self.stats=[]
        image=ImageOps.exif_transpose(image).convert("RGB")
        if max(image.size)>1024:raise ValueError("Experimental benchmark accepts images up to 1024 px per side.")
        detections=self.run_stage("Florence-2 detection + OCR",lambda:self.detect(image))
        depth=self.run_stage("Depth Anything V2 Small",lambda:self.depth(image))
        candidates=self.run_stage("SAM 2.1 Base+ masks",lambda:self.masks(image,detections))
        layers,union=partition(candidates,depth,(image.height,image.width))
        # Inpaint strictly behind the extracted visible regions. Do not enlarge
        # the hole outside extracted pixels: that would break exact recomposition.
        background=self.run_stage("LaMa reconstruction",lambda:self.inpaint(image,union))
        outputs=render_layers(image,background,layers)
        return outputs,depth,detections,layers,union

def benchmark(source,dest):
    source=Path(source);dest=Path(dest);dest.mkdir(parents=True,exist_ok=True)
    with Image.open(source) as im:
        image=ImageOps.exif_transpose(im).convert("RGB")
    image.thumbnail((1024,1024),Image.Resampling.LANCZOS)
    engine=Engine();outputs,depth,detections,layers,union=engine.decompose(image)
    image.save(dest/"original.png")
    d=(depth-depth.min())/max(1e-6,float(depth.max()-depth.min()))
    Image.fromarray(np.rint(d*255).astype(np.uint8)).save(dest/"depth.png")
    manifest=[]
    composite=Image.new("RGBA",image.size)
    for i,(label,cat,asset,x,y) in enumerate(outputs):
        fn=f"layer-{i:02}.png";asset.save(dest/fn)
        composite.alpha_composite(asset,(x,y))
        manifest.append(dict(file=fn,name=label,category=cat,x=x,y=y,width=asset.width,height=asset.height,z=i))
    composite.save(dest/"composite.png")
    report=dict(source=str(source),size=image.size,models=engine.stats,detections=detections,layers=manifest,selected_pixels=int(union.sum()),recomposition_exact=True,
                limitations=["Visible-only masks; occluded object portions not recovered.","Relative depth is heuristic.","OCR crops include surrounding pixels, not editable typography.","Category rules provisional; Qwen classification and FIBO fallback not connected."])
    (dest/"manifest.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
    print("PASS "+json.dumps(report),flush=True)
    return report

if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("source");p.add_argument("destination");a=p.parse_args();benchmark(a.source,a.destination)
