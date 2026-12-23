# FIBO Studio

A local AI photo editor using a private ComfyUI worker. Windows x64 release for Pinokio.

## Install
1. Install and initialize [Pinokio](https://desktop.pinokio.co/download.html).
2. Import https://github.com/faresmohamed260/fibo-studio in Pinokio and select **Install / Resume**.
3. After installation completes, select **Start**, then **Open Studio**.

The Windows launcher installs its own pinned Python environments, ComfyUI, custom nodes and models. A separate ComfyUI installation is not required. AI processing needs a compatible NVIDIA GPU and driver; editor readiness is separate from AI readiness. The test machine used an RTX 3060 with 12 GB VRAM; other configurations are not yet qualified. The download inventory is about 21.5 GB before extraction and activation, and additional free disk space is needed. Values are not universal hardware requirements.

Use **Stop** for a graceful shutdown. **Repair** restores damaged pinned files; **Apply checked-out release** applies the reviewed revision while preserving user data. Back up your projects before an update.

## License and attribution
This is an unofficial Studio integration, not an official BRIA or ComfyUI product. Model and dependency licenses remain separate from Studio's original code. FIBO 2.0 Edit Turbo weights and the Comfy-Org INT8 repack are provided under CC BY-NC 4.0; the model is for non-commercial use only unless a separate BRIA agreement is obtained. See THIRD-PARTY-NOTICES.md for original sources and terms. No blanket grant to relicense the bundled third-party material is made.

## Verification
The Windows candidate passed a fresh standard-account native Pinokio Install, editor save/reopen/export, four actual GPU edits, graceful Stop, Repair with preserved project files, same-revision Update, restart, and final Stop. Verified local payloads were used to conserve bandwidth; public source accessibility and hashes were checked separately. No claim of different-machine, Linux or macOS qualification, or a full uninterrupted Internet install.
