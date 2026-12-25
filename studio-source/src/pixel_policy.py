"""One release-owned pixel policy. Document and inference limits are distinct."""
from dataclasses import dataclass
from contextlib import contextmanager

MAX_UPLOAD_BYTES = 24 * 1024 * 1024

class PixelLimitError(ValueError):
    """A specifically identified resource-policy refusal."""

def upload_limit_message():
    return f"Image upload exceeds {MAX_UPLOAD_BYTES // (1024*1024)} MiB."

@dataclass(frozen=True)
class PixelBudget:
    pixels: int
    side: int
    minimum: int = 1
    stride: int = 1

    def error(self, width, height, operation):
        actual = f"{width} × {height}"
        rule = f"{self.pixels:,} pixels ({self.pixels / 1_000_000:g} MP), {self.minimum}–{self.side:,} px per side"
        if self.stride != 1:
            rule += f", multiples of {self.stride}"
        return f"{operation}: {actual} exceeds or does not meet the limit of {rule}."

    def validate(self, width, height, operation):
        if (type(width) is not int or type(height) is not int
            or not self.minimum <= width <= self.side
            or not self.minimum <= height <= self.side
            or width % self.stride or height % self.stride
            or width * height > self.pixels):
            raise PixelLimitError(self.error(width, height, operation))
        return width, height

    def record(self):
        return {"pixels":self.pixels,"side":self.side,"minimum":self.minimum,"stride":self.stride}

# Workspace and Library share the modern raster budget. The legacy project
# format and AI model output budgets are intentionally independent.
MODERN = PixelBudget(64_000_000, 16_384)
LEGACY = PixelBudget(32_000_000, 16_384)
UPSCALE = PixelBudget(32_000_000, MODERN.side)
GENERATE = PixelBudget(1536 * 1024, 1536, 256, 16)
OUTPAINT_TILE = PixelBudget(1024 * 1024, 1536, 256, 16)

def browser_policy():
    return {"modern":MODERN.record(),"legacy":LEGACY.record(),"upscale":UPSCALE.record(),
            "generate":GENERATE.record(),"outpaintTile":OUTPAINT_TILE.record(),"uploadBytes":MAX_UPLOAD_BYTES}

@contextmanager
def checked_image(source, budget=MODERN, operation="Image"):
    # Pillow opens headers lazily. Check dimensions before EXIF transpose,
    # conversion, thumbnailing, load or creating expanded raster buffers.
    from PIL import Image
    try:
        with Image.open(source) as image:
            budget.validate(*image.size, operation)
            yield image
    except Image.DecompressionBombError as exc:
        raise PixelLimitError(f"{operation}: exceeds the safe image size limit ({budget.pixels:,} pixels).") from exc

def image_size(source, budget=MODERN, operation="Image"):
    with checked_image(source, budget, operation) as image:
        return image.size
