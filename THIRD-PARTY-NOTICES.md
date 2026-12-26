# Third-party notices

This launcher installs pinned third-party components. Their individual licenses and notices are not replaced by any Studio license. Refer to the exact asset manifest in release-manifest.json, the upstream source records in studio-source/docs, and the license files embedded in each package.

- BRIA FIBO 2.0 Edit Turbo: https://huggingface.co/briaai/Fibo-2.0-edit-turbo ; model weights CC BY-NC 4.0 https://creativecommons.org/licenses/by-nc/4.0/ . Comfy-Org's INT8 repack, including quantization changes: https://huggingface.co/Comfy-Org/Fibo-2.0 ; kept separate from the source code license. Commercial use requires BRIA's separate license.
- Model mirror attribution and original component terms: https://huggingface.co/faresmohamed260/fibo-studio-model-mirror-pilot/blob/e337c4c731861891eb8f38010406d3fb802ac721/NOTICES.md .
- ComfyUI source: GPLv3, https://github.com/Comfy-Org/ComfyUI/tree/dea870e1a36614b3614c0008a820734d0fecdf4f ; corresponding source and license remain in the original source archive.
- ComfyUI frontend and Comfy AIMDO corresponding source: https://github.com/faresmohamed260/fibo-studio-runtime-mirror/releases/tag/comfyui-frontend-with-source-1 and https://github.com/faresmohamed260/fibo-studio-runtime-mirror/releases/tag/comfy-aimdo-with-source-1 .
- The vendored bria-vgl and boltons packages retain their MIT/BSD notices in studio-source/runtime/vgl_vendor. The bundled Kandinsky node includes its own license in setup-custom-nodes.zip.
- Runtime mirror manifests and license texts: https://github.com/faresmohamed260/fibo-studio-runtime-mirror/releases . Python, CUDA, cuDNN, Microsoft distributable code and other binary components are subject to their own applicable terms.
- CUDA 13 license: https://docs.nvidia.com/cuda/archive/13.0.0/eula/index.html ; cuDNN terms: https://docs.nvidia.com/cudnn/latest/reference/eula/ ; CPython Windows license: https://github.com/python/cpython/blob/v3.12.9/PC/crtlicense.txt .

This repository publishes Studio launcher source, not a new copy of the separately hosted runtime or model mirror binaries. Existing mirror terms and notices remain applicable; this source publication makes no independent determination of redistribution authority for those separate assets.

The small release-bundled XGrammar dependency addendum is installed offline from the verified wheels in studio-source/docs/xgrammar-wheels. XGrammar and Apache TVM FFI are Apache-2.0 (https://github.com/mlc-ai/xgrammar and https://github.com/apache/tvm-ffi); jsonschema, jsonschema-specifications, referencing and rpds-py are MIT. Original wheel licenses and NOTICE files remain embedded; exact upstream URLs and SHA-256 values are in xgrammar-wheel-provenance.json. The separate runtime/model mirrors are unchanged.

- The existing frontend bundle contains React/React DOM 19.2.7 (MIT), with Studio's existing component code. The versioned upstream license is https://github.com/facebook/react/blob/v19.2.7/LICENSE and is retained in frontend/vendor/REACT-LICENSE.txt. The fragment was recovered from the already published Studio release, not downloaded from an anonymous converter; its only difference from the original baseline fragment is the previously released mask/reference hint. No new runtime dependency or vendor implementation is introduced.
