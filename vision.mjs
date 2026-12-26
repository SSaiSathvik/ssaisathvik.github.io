const $ = (id) => document.getElementById(id);
let stream,
  timer,
  ready,
  cv,
  models,
  request = 0,
  picture;
const camera = $("camera"),
  canvas = $("screen"),
  ctx = canvas.getContext("2d", { willReadFrequently: true });
function status(msg) {
  $("status").textContent = msg;
}
async function loadCV() {
  const script = document.createElement("script");
  script.src =
    "https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.12.0-release.1/dist/opencv.js";
  script.integrity =
    "sha384-i8A4fJEsRcMFMyEEDNri/2MR12DhkFLlUF+9oxUrxs6prIcRj7YtWAQ1OJ+iE0C7";
  script.crossOrigin = "anonymous";
  const runtime = new Promise((resolve, reject) => {
    script.onerror = reject;
    script.onload = () => {
      window.cv.then((lib) => {
        cv = lib;
        resolve();
      });
    };
    setTimeout(() => reject(Error("Timeout")), 150000);
  });
  document.head.append(script);
  const resources = await Promise.all(
    ["frontalface_default", "eye", "smile"].map(async (key) => {
      const res = await fetch("models/" + key + ".bin");
      if (!res.ok) throw Error(key);
      const raw = res.body.pipeThrough(new DecompressionStream("gzip"));
      return [
        key + ".xml",
        new Uint8Array(await new Response(raw).arrayBuffer()),
      ];
    }),
  );
  await runtime;
  models = resources.map(([file, data]) => {
    cv.FS_createDataFile("/", file, data, true, false, false);
    const cc = new cv.CascadeClassifier();
    if (!cc.load("/" + file)) throw Error(file);
    return cc;
  });
  $("start").disabled = false;
}
function detect(gray, index, dx = 0, dy = 0) {
  const boxes = new cv.RectVector(),
    hits = [];
  try {
    models[index].detectMultiScale(
      gray,
      boxes,
      [1.3, 1.1, 1.7][index],
      [5, 3, 20][index],
      0,
      new cv.Size(0, 0),
      new cv.Size(0, 0),
    );
    for (let i = 0; i < boxes.size(); i++) {
      const r = boxes.get(i);
      hits.push([r.x + dx, r.y + dy, r.width, r.height, index]);
      if (index === 0) {
        const region = gray.roi(r);
        try {
          hits.push(
            ...detect(region, 1, r.x, r.y),
            ...detect(region, 2, r.x, r.y),
          );
        } finally {
          region.delete();
        }
      }
    }
    return hits;
  } finally {
    boxes.delete();
  }
}
function draw(src) {
  const start = performance.now(),
    w = src.videoWidth || src.naturalWidth,
    h = src.videoHeight || src.naturalHeight;
  const scale = Math.min(Number($("scale").value) / w, 850 / h);
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  const rgba = cv.imread(canvas),
    gray = new cv.Mat();
  try {
    cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
    const counts = [0, 0, 0];
    for (const [x, y, width, height, kind] of detect(gray, 0)) {
      counts[kind]++;
      ctx.strokeStyle = ["#327dff", "#24f08a", "#ff3b55"][kind];
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, width, height);
    }
    $("counts").replaceChildren(
      ...counts.map((num, i) => {
        const node = document.createElement("span");
        node.textContent = ["Faces", "Eyes", "Smiles"][i] + " " + num;
        return node;
      }),
    );
    $("rate").textContent =
      canvas.width +
      " × " +
      canvas.height +
      " · " +
      Math.round(performance.now() - start) +
      " ms per frame";
  } finally {
    gray.delete();
    rgba.delete();
  }
}
export function stopCamera() {
  ++request;
  clearTimeout(timer);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  camera.srcObject = null;
  $("start").textContent = "Start camera";
}
function fail() {
  stopCamera();
  status("Detector could not load. Check your connection. ");
 const retry=document.createElement("button");retry.textContent="Retry";
 retry.onclick=()=>location.reload();$("status").append(retry);
}
async function photo(file) {
  stopCamera();
  const token = request,
    img = new Image(),
    url = file ? URL.createObjectURL(file) : "portrait.jpg";
  try {
    img.src = url;
    await img.decode();
    if (token !== request) return;
    picture = img;
    canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
ctx.drawImage(img,0,0);$("counts").replaceChildren();$("rate").textContent="";
status("Loading OpenCV (11 MB on first visit)…");
    try {
      await ready;
      if (token !== request) return;
      draw(img);
      status(
        file
          ? "Your photo · processed locally"
          : "Sample portrait · processed locally",
      );
    } catch {
      fail();
    }
  } catch {
    status("Could not read this image. Choose a JPEG, PNG or WebP file.");
  } finally {
    if (file) URL.revokeObjectURL(url);
  }
}
export function initVision() {
  if (!ready) {
    ready = loadCV();
    ready.catch(()=>{if(!$("vision").hidden) fail()});
  }
  photo();
}
$("sample").onclick = () => photo();
$("photo").onchange = (e) => {
  const file = e.target.files[0];
  if (file) photo(file);
  e.target.value = "";
};
$("scale").onchange = () => {
  if (!stream && models && picture) draw(picture);
};
$("start").onclick = async () => {
  if (stream) {
    photo();
    return;
  }
  const id = ++request;
  status("Waiting for camera permission…");
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 } },
      audio: false,
    });
    if (id !== request) {
      media.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = media;
    camera.srcObject = media;
    await camera.play();
    if (id !== request) return;
    $("start").textContent = "Stop camera";
    status("Camera on · live local detection");
    media.getVideoTracks()[0].onended = () => {
      if (request === id) photo();
    };
    function tick() {
      if (request !== id) return;
      try {
        draw(camera);
        timer = setTimeout(tick, 45);
      } catch {
        fail();
      }
    }
    tick();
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
    canvas.width = canvas.width;
    $("counts").replaceChildren();
    $("rate").textContent = "";
    status("Paused. Choose a photo or restart the camera.");
  }
});
