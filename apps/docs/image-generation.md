# Create images locally

Open **Create images** (`/images`) to turn a text description into one PNG using ComfyUI on the same machine as LocalKnowledge. Ollama chat models do not provide this image workflow. No account, API key, cloud endpoint or automatic model download is used by this feature.

## Set up ComfyUI first

Follow the [official manual installation guide](https://docs.comfy.org/installation/manual_install) in a separate Python environment. Install the dependencies for your hardware. On machines without a supported GPU, the engine can run on CPU, which is slow; no latency or hardware minimum has been benchmarked here.

Place a trusted, licensed **SD1.x or SDXL checkpoint in `.safetensors` format** under `ComfyUI/models/checkpoints`. This first workflow uses a checkpoint containing the model, CLIP and VAE. It does not support FLUX, separate-component models, LoRA, image editing or arbitrary imported workflows. Listing a checkpoint does not prove that its architecture is compatible. Model files and dependencies can require several GB; install them deliberately, not through this application.

From the ComfyUI installation directory, start the engine:

```sh
python main.py --listen 127.0.0.1 --port 8188
```

For CPU operation, add `--cpu`. See [official startup options](https://github.com/Comfy-Org/ComfyUI/blob/master/comfy/cli_args.py). Keep the engine loopback-only. The LocalKnowledge server uses `http://127.0.0.1:8188` by default; set `LKA_COMFYUI_BASE_URL` in its shell for another loopback port, then restart LocalKnowledge. Paths, credentials, query strings, remote hosts and redirects are rejected.

## Generate and save

1. Open **Create images** and click **Check connection**.
2. Select an installed checkpoint and enter a description. English prompts usually suit SD checkpoints better; the app does not translate or send prompts to another model.
3. Start with **512 × 512**, 20 steps. Advanced options provide a negative prompt and a repeatable seed; blank seed selects a random value. The seed alone does not guarantee identical output across engine/hardware versions.
4. Click **Generate image**. One job runs at a time per runtime, with a 30-minute deadline. Elapsed time includes the ComfyUI queue; there is no fabricated progress percentage. You can navigate away and return while the server keeps running.
5. View the image, download PNG, or delete it from the local gallery. Up to 200 images can be saved. On server restart, completed images remain; in-flight jobs are not recovered and may still exist in ComfyUI.

**Stop waiting** aborts this app's request and attempts cancellation by job ID. On older ComfyUI versions, a running job may continue. Check the ComfyUI queue before retrying; the app never sends a global interrupt that might stop unrelated jobs.

## Privacy and storage

Only the entered prompts and generation options go to local ComfyUI. Knowledge-base documents and chat history are not attached. The workflow consists of fixed built-in nodes; arbitrary client-provided workflows and code are rejected. ComfyUI itself and its installed nodes/models are trusted local components, not sandboxed by LocalKnowledge.

Images and prompt/settings metadata are saved in `dataDir/generated-images`; ComfyUI also retains its output copy and history. PNG metadata may embed the prompt. Deleting a gallery image does not delete the ComfyUI copy or backups. SQLite backup does not include generated images: copy the full data directory while idle for a complete backup. These files are not application-encrypted. Image endpoints use the same runtime-wide token/Origin/Host rules as document endpoints; there is no per-customer tenant isolation.

The image is AI-generated, not a document citation or verified fact. If the engine is unavailable or generation fails, the interface reports the error instead of showing a placeholder as a generated result.

## API

- `GET /api/images/status`: engine/model availability and active job.
- `POST /api/images/jobs`: create a job (`prompt`, `checkpoint`, optional `negativePrompt`, `width`, `height`, `steps`, `seed`); returns 202.
- `GET /api/images/jobs/:id`: poll status.
- `POST /api/images/jobs/:id/cancel`: stop waiting, body `{}`.
- `GET /api/images`: saved gallery metadata.
- `GET /api/images/:id/file`: authenticated PNG download; token never goes in the URL.
- `DELETE /api/images/:id`: delete this application's saved copy.

Integration follows the [official ComfyUI HTTP API](https://docs.comfy.org/development/comfyui-server/comms_routes).
