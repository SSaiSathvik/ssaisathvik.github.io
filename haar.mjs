let cv, models;
export async function loadCV() {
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
export function haarBoxes(canvas) {
  const rgba = cv.imread(canvas),
    gray = new cv.Mat();
  try {
    cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
    return detect(gray, 0);
  } finally {
    gray.delete();
    rgba.delete();
  }
}
