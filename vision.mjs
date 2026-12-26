import { Tracker, HaarFilter } from "./tracking.mjs?v=4";
const $ = (id) => document.getElementById(id);
const canvas = $("screen"),
  ctx = canvas.getContext("2d", { willReadFrequently: true }),
  camera = $("camera");
const start = $("start"),
  engine = $("engine"),
  sensitivity = $("sensitivity");
let stream,
  frameId,
  picture,
  pictureLabel,
  request = 0,
  tracker = new Tracker(),
  sourceTime = -1;
let mesh,
  haar,
  mode = "IMAGE",
  loading = Promise.resolve(),
  boxesFor;
const base = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
async function setup(kind, live) {
  if (kind !== "mesh") {
    if (!haar) {
      const module = await import("./haar.mjs");
      await module.loadCV();
      haar = module.haarBoxes;
    }
    const filter = new HaarFilter();
    return kind === "haar" ? haar : (frame) => filter.update(haar(frame), live);
  }
  if (!mesh) {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) throw Error("WebGL unavailable");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const { FaceLandmarker, FilesetResolver } = await import(
      base + "/vision_bundle.mjs"
    );
    const files = await FilesetResolver.forVisionTasks(base + "/wasm");
    mesh = await FaceLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath:
          "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
        delegate: "CPU",
      },
      runningMode: "IMAGE",
      numFaces: 3,
      outputFaceBlendshapes: true,
      minFaceDetectionConfidence: 0.62,
      minFacePresenceConfidence: 0.62,
      minTrackingConfidence: 0.6,
    });
  }
  const next = live ? "VIDEO" : "IMAGE";
  if (mode !== next) {
    await mesh.setOptions({ runningMode: next });
    mode = next;
  }
  return (frame) => {
    const now = performance.now();
    const result = live ? mesh.detectForVideo(frame, now) : mesh.detect(frame);
    return tracker.update(
      result,
      frame.width,
      frame.height,
      Number(sensitivity.value),
      live,
      now,
    );
  };
}
function status(text) {
  $("status").textContent = text;
}
function clear() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  $("counts").replaceChildren();
  $("rate").textContent = "";
}
function paint(src) {
  const w = src.videoWidth || src.naturalWidth,
    h = src.videoHeight || src.naturalHeight;
  const factor = Math.min(Number($("scale").value) / w, 1024 / h);
  const width = Math.max(1, Math.round(w * factor)),
    height = Math.max(1, Math.round(h * factor));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
    tracker = new Tracker();
  }
  ctx.drawImage(src, 0, 0, width, height);
}
function draw(src) {
  const before = performance.now();
  paint(src);
  const counts = [0, 0, 0];
  for (const [x, y, w, h, kind] of boxesFor(canvas)) {
    counts[kind]++;
    ctx.strokeStyle = ["#327dff", "#24f08a", "#ff3b55"][kind];
    ctx.lineWidth = Math.max(2, canvas.width / 260);
    ctx.strokeRect(x, y, w, h);
  }
  const root = $("counts");
  counts.forEach((num, i) => {
    let node = root.children[i];
    if (!node) {
      node = document.createElement("span");
      root.append(node);
    }
    const label = ["Faces", "Eyes", "Smiles"][i] + " " + num;
    if (node.textContent !== label) node.textContent = label;
  });
  $("rate").textContent =
    canvas.width +
    " × " +
    canvas.height +
    " · " +
    Math.round(performance.now() - before) +
    " ms per frame";
}
export function stopCamera() {
  ++request;
  if (camera.cancelVideoFrameCallback) camera.cancelVideoFrameCallback(frameId);
  cancelAnimationFrame(frameId);
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  camera.srcObject = null;
  tracker = new Tracker();
  sourceTime = -1;
  start.textContent = "Start camera";
  start.disabled = false;
  boxesFor = null;
  clear();
}
function fallback() {
  engine.value = "filtered";
  $("compat").hidden = false;
  $("sensitivityLabel").hidden = true;
  if ($("scale").value === "640") $("scale").value = "400";
  status("Loading OpenCV…");
}
function fail(id, error) {
  if (id === request && engine.value === "mesh" && boxesFor) {
    fallback();
    if (stream) play(++request);
    else if (picture) showPhoto(picture, pictureLabel);
    return;
  }
  if (id !== request) return;
  console.error("Detector initialization or inference failed", error);
  stopCamera();
  status("Detection unavailable. Try the other detector or reload. ");
  const retry = document.createElement("button");
  retry.textContent = "Reload";
  retry.onclick = () => location.reload();
  $("status").append(retry);
}
async function prepare(id, live) {
  const kind = engine.value;
  $("sensitivityLabel").hidden = kind !== "mesh";
  boxesFor = null;
  status("Loading " + (kind !== "mesh" ? "OpenCV" : "MediaPipe") + "…");
  // Serialize mode switches so a late model load cannot overwrite a newer selection.
  const job = loading.then(async () => {
    if (id !== request) return null;
    try {
      return await setup(kind, live);
    } catch (error) {
      if (kind !== "mesh" || id !== request) throw error;
      fallback();
      return setup("filtered", live);
    }
  });
  loading = job.catch(() => {});
  const run = await job;
  if (id !== request) return false;
  boxesFor = run;
  return true;
}
async function showPhoto(img, label) {
  stopCamera();
  const id = request;
  picture = img;
  pictureLabel = label;
  paint(img);
  try {
    if (!(await prepare(id, false))) return;
    draw(img);
    status(label + " · processed locally");
  } catch (e) {
    fail(id, e);
  }
}
async function photo(file) {
  stopCamera();
  const id = request,
    img = new Image(),
    url = file ? URL.createObjectURL(file) : "portrait.jpg";
  try {
    img.src = url;
    await img.decode();
    if (id === request)
      await showPhoto(img, file ? "Your photo" : "Sample portrait");
  } catch {
    if (id === request) status("Choose a readable JPEG, PNG or WebP file.");
  } finally {
    if (file) URL.revokeObjectURL(url);
  }
}
export function initVision() {
  photo();
}
$("sample").onclick = () => photo();
$("photo").onchange = (e) => {
  const file = e.target.files[0];
  if (file) photo(file);
  e.target.value = "";
};
$("scale").onchange = sensitivity.onchange = () => {
  tracker = new Tracker();
  if (!stream && boxesFor && picture) draw(picture);
};
function nextFrame(id) {
  const tick = () => {
    if (id !== request || !stream) return;
    try {
      if (camera.readyState >= 2 && camera.currentTime !== sourceTime) {
        sourceTime = camera.currentTime;
        draw(camera);
      }
      nextFrame(id);
    } catch (e) {
      fail(id, e);
    }
  };
  frameId = camera.requestVideoFrameCallback
    ? camera.requestVideoFrameCallback(tick)
    : requestAnimationFrame(tick);
}
async function play(id) {
  try {
    if (!(await prepare(id, true))) return;
    status(
      "Camera on · " +
        (engine.value === "mesh"
          ? "landmark tracking"
          : engine.value === "filtered"
            ? "filtered OpenCV"
            : "original Haar detection"),
    );
    nextFrame(id);
  } catch (e) {
    fail(id, e);
  }
}
engine.onchange = () => {
  $("compat").hidden = true;
  if (stream) {
    tracker = new Tracker();
    clear();
    play(++request);
  } else if (picture) showPhoto(picture, pictureLabel);
  else photo();
};
start.disabled = false;
start.onclick = async () => {
  if (stream || start.textContent === "Cancel camera") {
    photo();
    return;
  }
  stopCamera();
  const id = request;
  start.textContent = "Cancel camera";
  status("Waiting for camera permission…");
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: { ideal: "user" },
      },
      audio: false,
    });
    if (id !== request) {
      media.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = media;
    camera.srcObject = media;
    start.textContent = "Stop camera";
    media.getVideoTracks()[0].onended = () => {
      if (stream === media) photo();
    };
    await camera.play();
    if (id === request) await play(id);
  } catch {
    if (id === request) {
      stopCamera();
      status("Camera unavailable. Check permissions or choose a photo.");
    }
  }
};
window.addEventListener("pagehide", stopCamera);
document.addEventListener("visibilitychange", () => {
  if (document.hidden && !$("vision").hidden) {
    stopCamera();
    status("Paused. Choose a photo or restart the camera.");
  }
});
