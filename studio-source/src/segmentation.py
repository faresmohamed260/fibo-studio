"""Interactive SAM 2.1 Base+ image segmentation with one CPU-cached embedding."""
from pathlib import Path
import io, math, time, asyncio
from contextlib import asynccontextmanager
from PIL import Image
import numpy as np
from scipy.ndimage import binary_dilation, binary_erosion, gaussian_filter

CHECKPOINT = Path(__file__).resolve().parent.parent / "runtime" / "cache" / "sam2" / "sam2.1_hiera_base_plus.pt"
CONFIG = "configs/sam2.1/sam2.1_hiera_b+.yaml"

def parse_prompt(data):
    points=data.get("points",[])
    box=data.get("box")
    def coordinate(x):
        return type(x) in (float,int) and math.isfinite(x) and 0<=x<=1
    if not isinstance(points,list) or len(points)>64 or any(
        not isinstance(p,list) or len(p)!=3 or not all(coordinate(x) for x in p[:2])
        or type(p[2]) is not int or p[2] not in (0,1) for p in points):
        raise ValueError("Invalid selection points.")
    if box is not None and (not isinstance(box,list) or len(box)!=4 or not all(coordinate(x) for x in box)
                            or box[2]<=box[0] or box[3]<=box[1]):
        raise ValueError("Draw a nonempty selection box.")
    if not box and not any(p[2] for p in points):
        raise ValueError("Click an object to include first.")
    grow=data.get("grow",0); smooth=data.get("smooth",0)
    if type(grow) is not int or not -32<=grow<=32 or type(smooth) is not int or not 0<=smooth<=12:
        raise ValueError("Invalid edge adjustment.")
    return points,box,grow,smooth

def refine(mask,grow,smooth):
    if grow>0: mask=binary_dilation(mask,iterations=grow)
    elif grow<0: mask=binary_erosion(mask,iterations=-grow)
    if smooth: mask=gaussian_filter(mask.astype(np.float32),sigma=smooth/3)>=.5
    return mask

class Segmenter:
    def __init__(self):
        self.predictor=None
        self.key=None
        self.last_used=0
        self.encodes=0
        self.gpu_resident=False

    @property
    def ready(self): return CHECKPOINT.is_file()

    def _move_features(self,device):
        p=self.predictor
        if p and p._features:
            p._features={k:([t.to(device) for t in v] if isinstance(v,list) else v.to(device))
                         for k,v in p._features.items()}

    def release_gpu(self):
        if not self.gpu_resident or self.predictor is None: return
        import torch
        self._move_features("cpu")
        self.predictor.model.to("cpu")
        # SAM positional embeddings and rotary tensors are not registered
        # buffers in the upstream model. Move them too.
        for module in self.predictor.model.modules():
            cache=getattr(module,"cache",None)
            if isinstance(cache,dict):
                for k,v in list(cache.items()):
                    if torch.is_tensor(v): cache[k]=v.to("cpu")
            freq=getattr(module,"freqs_cis",None)
            if torch.is_tensor(freq): module.freqs_cis=freq.to("cpu")
        self.gpu_resident=False
        torch.cuda.empty_cache()

    def expire_embedding(self,seconds=295):
        if self.predictor and time.monotonic()-self.last_used>=seconds:
            self.release_gpu()
            if self.key is not None:
                self.predictor.reset_predictor()
                self.key=None

    def select(self,key,image,data):
        import torch
        from sam2.build_sam import build_sam2
        from sam2.sam2_image_predictor import SAM2ImagePredictor
        points,box,grow,smooth=parse_prompt(data)
        if not self.ready: raise ValueError("SAM 2.1 weights are not installed.")
        if not torch.cuda.is_available(): raise ValueError("SAM 2.1 requires a CUDA GPU.")
        start=time.perf_counter()
        self.expire_embedding()
        cold=self.predictor is None
        if cold:
            self.predictor=SAM2ImagePredictor(build_sam2(CONFIG,str(CHECKPOINT),device="cpu"),
                                             max_hole_area=0,max_sprinkle_area=0)
        p=self.predictor
        cached=self.key==key and p._is_image_set
        encode_ms=0.0
        torch.cuda.reset_peak_memory_stats()
        try:
            if not self.gpu_resident:
                self.gpu_resident=True
                p.model.to("cuda")
                if cached: self._move_features("cuda")
            with torch.inference_mode(),torch.autocast("cuda",dtype=torch.bfloat16):
                if not cached:
                    self.key=None
                    t=time.perf_counter();p.set_image(image);torch.cuda.synchronize()
                    encode_ms=(time.perf_counter()-t)*1000
                    self.key=key;self.encodes+=1
                w,h=image.size
                xy=np.array([[min(w-1,x*w),min(h-1,y*h)] for x,y,_ in points],np.float32) if points else None
                labels=np.array([a for _,_,a in points],np.int32) if points else None
                bbox=np.array([min(w-1,box[0]*w),min(h-1,box[1]*h),min(w-1,box[2]*w),min(h-1,box[3]*h)],np.float32) if box else None
                t=time.perf_counter()
                masks,scores,_=p.predict(point_coords=xy,point_labels=labels,box=bbox,multimask_output=True)
                torch.cuda.synchronize()
                decode_ms=(time.perf_counter()-t)*1000
            # Select the best-scoring candidate that respects the clicked labels.
            def rank(i):
                m=masks[i]
                violations=sum(bool(m[min(h-1,int(y*h)),min(w-1,int(x*w))])!=bool(label) for x,y,label in points)
                return (-violations,float(scores[i]))
            best=max(range(len(scores)),key=rank)
            mask=refine(masks[best].astype(bool),grow,smooth)
            alpha=Image.fromarray(mask.astype(np.uint8)*255,"L")
            rgba=Image.new("RGBA",image.size,(255,255,255,0));rgba.putalpha(alpha)
            buffer=io.BytesIO();rgba.save(buffer,"PNG")
            peak=round(torch.cuda.max_memory_allocated()/1024**2,1)
        except Exception:
            p.reset_predictor();self.key=None
            self.release_gpu()
            raise
        finally:
            # Keep the current selection model resident for responsive clicks.
            # The shared inference lock moves it back to RAM before other GPU work.
            self.last_used=time.monotonic()
        return buffer.getvalue(),dict(cached=cached,cold=cold,encode_ms=round(encode_ms,1),
                 decode_ms=round(decode_ms,1),total_ms=round((time.perf_counter()-start)*1000,1),
                 peak_mib=peak,score=round(float(scores[best]),4),encodes=self.encodes,
                 allocated_mib=round(torch.cuda.memory_allocated()/1024**2,1))


class GPUAccessLock(asyncio.Lock):
    """All non-SAM work acquires this lock and releases SAM GPU allocations first."""
    def __init__(self,segmenter):
        super().__init__()
        self.segmenter=segmenter

    async def __aenter__(self):
        await self.acquire()
        try:
            if self.segmenter.gpu_resident:
                await asyncio.to_thread(self.segmenter.release_gpu)
            return self
        except BaseException:
            self.release()
            raise

    @asynccontextmanager
    async def selection(self):
        await self.acquire()
        try: yield self
        finally: self.release()
