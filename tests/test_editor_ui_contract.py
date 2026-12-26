"""Final editor audit: server mask contract and source ownership checks."""
import unittest
from pathlib import Path
import sys
import re
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"studio-source"/"src"))
class FeatherContract(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        global np, Image, feather, inference_mask, composite
        import numpy as np
        from PIL import Image
        from mask_feather import feather, inference_mask, composite
    def setUp(self):
        self.mask=np.zeros((64,128),np.uint8)
        self.mask[:, :64]=255
    def alpha(self,radius,mask=None):
        return np.asarray(feather(Image.fromarray(self.mask if mask is None else mask),radius))
    def test_hard_mask_zero_feather(self):
        np.testing.assert_array_equal(self.alpha(0),self.mask)
    def test_nonzero_finite_support_and_edge(self):
        a=self.alpha(20)
        self.assertTrue(np.all(a[:,:44]==255))
        self.assertTrue(np.all(a[:,84:]==0))
        self.assertTrue(0<a[32,64]<a[32,63]<255)
        np.testing.assert_array_equal(a[0],a[32])
    def test_full_mask_remains_opaque(self):
        a=self.alpha(20,np.full_like(self.mask,255))
        self.assertTrue(np.all(a==255))
    def test_invert_preserves_complement(self):
        np.testing.assert_array_equal(self.alpha(20,255-self.mask),255-self.alpha(20))
    def test_inference_includes_entire_feather_support(self):
        a=Image.fromarray(self.alpha(20))
        out=np.asarray(inference_mask(a,Image.fromarray(self.mask)))
        self.assertTrue(np.all(out[np.asarray(a)>0]==255))
        self.assertTrue(np.all(out[:,84:]==0))
    def test_real_composite_preserves_source_pixels_and_existing_alpha(self):
        source=np.zeros((64,128,4),np.uint8)
        source[:,:,:3]=[10,30,50]
        source[:,:,3]=np.arange(128,dtype=np.uint8)
        rendered=Image.new("RGB",(128,64),(200,160,100))
        a=self.alpha(20)
        actual=np.asarray(composite(Image.fromarray(source),rendered,Image.fromarray(a)))
        np.testing.assert_array_equal(actual[a==0],source[a==0])
        np.testing.assert_array_equal(actual[:,:,3],source[:,:,3])
        self.assertFalse(np.array_equal(actual[a>0,:3],source[a>0,:3]))
class SourceOwnership(unittest.TestCase):
    def setUp(self):
        self.html=(ROOT/"frontend/studio.html").read_text("utf-8")
        self.script=(ROOT/"frontend/studio.js.part").read_text("utf-8")
    def test_legacy_move_rule_has_one_owner(self):
        self.assertEqual(len(re.findall(r"#move-options\s*\{\s*display\s*:\s*none\s*!important\s*;?\s*\}",self.html)),1)
    def test_ai_polish_specific_rule_not_duplicated(self):
        # Repeated identical selector and declaration target the same component.
        self.assertEqual(len(re.findall(r"#background-inputs\s+#upscale-factor\s*\{\s*display\s*:\s*none\s*!important\s*;?\s*\}",self.html)),1)
    def test_writer_payload_owner(self):
        self.assertEqual(len(re.findall(r"vgl_writer\s*:\s*studioPromptProcessing\(\)",self.script)),2)
    def test_no_hidden_writer_overrides(self):
        self.assertIsNone(re.search(r"function\s+syncWriterNote\s*\(",self.script),"Redundant hidden writer owner remains")
    def test_single_surface_token_owner(self):
        for name in ("panel","popover","border","divider","radius","shadow","popover-radius","popover-shadow","control-radius"):
            self.assertEqual(len(re.findall(r"--surface-"+name+r"\s*:",self.html)),1,name)
    def test_guarded_prompt_insertion_boundary(self):
        # A truly supported future implementation may remove execCommand.
        calls=len(re.findall(r"document\.execCommand\(",self.script))
        self.assertLessEqual(calls,1)
        if calls:
            self.assertIn("document.queryCommandSupported(command)",self.script)
            self.assertIn('function pastePlainPrompt(event)',self.script)
if __name__=="__main__":unittest.main(verbosity=2)
