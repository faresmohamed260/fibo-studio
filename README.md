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

### Developer frontend release gate

Edit version-controlled inputs in `frontend/`, never generated JS or HTML. Build into a new external directory with `python -B tools/build_web.py build <directory>` and replace only the reviewed candidate's `studio-source/web` with that output. Use `python -B tools/build_web.py verify-source studio-source/web` to prove the exact build. Refresh release pins with the existing reviewed source revision arguments; the tool rejects source/artifact drift before writing either manifest. Install and update still use prebuilt, hash-pinned artifacts.

Before native Pinokio qualification or publication, run `python -B tools/verify_frontend_release.py --artifacts <new-external-directory>` using the existing Studio Python environment, Node.js and a compatible Chromium (set FIBO_QA_CHROME if needed). A successful gate produces passed.json identifying the exact module and manifests. It runs the source and terminal contract checks and the full browser visual suite; missing or changed baselines, skipped/incomplete checks and changed candidate bytes are failures. Do not record new baselines to bypass a failure. Review screenshot differences with the owner before updating references. Run the existing backend regression and native Pinokio gates separately. Never alter model/runtime mirrors for a frontend release.
