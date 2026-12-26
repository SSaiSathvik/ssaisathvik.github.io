# Sai Sathvik Suragani · Portfolio

[Visit the site](https://ssaisathvik.github.io/) · [BitPack](https://ssaisathvik.github.io/#bitpack) · [Vennela](https://ssaisathvik.github.io/#vennela) · [Face detection](https://ssaisathvik.github.io/#vision)

Serve the repository root with `python -m http.server 8000` and visit http://localhost:8000/. Use a modern browser with WebAssembly and DecompressionStream. Camera access requires localhost or HTTPS.

- BitPack encodes BPK1 archives locally in JavaScript. The demo limits input to 2 MiB. Use the [C17 command line tool](https://github.com/SSaiSathvik/BitPack) to decompress them.
- Vennela demonstrates routing with three scripted scenarios. [The Python app](https://github.com/SSaiSathvik/Vennela) uses local Ollama models.
- The [vision demo](https://github.com/SSaiSathvik/Face-and-Eye-Detection) defaults to MediaPipe Face Landmarker (Tasks Vision 0.10.21 from jsDelivr, float16 model v1 from Google). It uses a separate video tracking mode, smooths boxes across nearby frames and requires sustained bilateral mouth-corner movement for a smile. The sensitivity setting adjusts the threshold. This is a visual heuristic, not an emotion classification. If landmark initialization fails, filtered OpenCV runs automatically. It selects at most one eye per side and one plausible mouth region per face, requiring consecutive smile detections during video. Choose Original to compare against the OpenCV.js 4.12.0 Haar cascades used by the Python project. Webcam access starts only on request. Image pixels stay in the browser. Switching tabs or leaving the demo stops capture.

## Credits

The sample is a synthetic portrait of a fictional Indian man generated with OpenAI image generation. The models directory contains gzip-compressed, unmodified OpenCV 4.12.0 Haar XML classifiers for frontal faces, eyes and smiles. Each retains its original notices. See [OpenCV cascade sources](https://github.com/opencv/opencv/tree/4.12.0/data/haarcascades) and [license notices](NOTICES.txt).

Run `node tracking.test.mjs` to check tracking, smile thresholds, face order changes and loss of tracking without a camera.
