// MediaPipe face oval, eyelids and lips. Work in normalized image coordinates.
const oval = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109,
];
const eyes = [
  [33, 160, 158, 133, 153, 144, 159, 145],
  [362, 385, 387, 263, 373, 380, 386, 374],
];
const lips = [61, 40, 37, 0, 267, 270, 291, 321, 314, 17, 84, 91];
function bounds(points, ids, pad, minHeight = 0) {
  const xs = ids.map((i) => points[i].x),
    ys = ids.map((i) => points[i].y);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x,
    h = Math.max(...ys) - y;
  const height = Math.max(h, minHeight);
  return [
    x - pad * w,
    y + (h - height) / 2 - pad * height,
    w * (1 + 2 * pad),
    height * (1 + 2 * pad),
  ];
}
function distance([x, y, w, h], [a, b, c, d]) {
  return Math.hypot((x + w / 2 - a - c / 2) / w, (y + h / 2 - b - d / 2) / h);
}
export class Tracker {
  tracks = [];
  update(result, width, height, threshold, video, time) {
    const prior = video ? this.tracks.slice() : [],
      next = [],
      hits = [];
    result.faceLandmarks.forEach((points, i) => {
      const face = bounds(points, oval, 0.05);
      if (face[2] * width < 45 || face[3] * height < 45) return;
      let best = 0.38,
        match = -1;
      prior.forEach((t, j) => {
        const delta = distance(face, t.boxes[0]);
        if (delta < best && time - t.time < 1500) {
          best = delta;
          match = j;
        }
      });
      const prev = match < 0 ? null : prior.splice(match, 1)[0];
      const boxes = [
        face,
        ...eyes.map((ids) => bounds(points, ids, 0.18, face[3] * 0.067)),
        bounds(points, lips, 0.13, face[3] * 0.055),
      ];
      const alpha = best > 0.09 ? 0.82 : 0.55;
      if (prev)
        boxes.forEach((b, j) =>
          b.forEach(
            (v, k) => (b[k] = alpha * v + (1 - alpha) * prev.boxes[j][k]),
          ),
        );
      const scores = Object.fromEntries(
        (result.faceBlendshapes?.[i]?.categories || []).map((c) => [
          c.categoryName,
          c.score,
        ]),
      );
      const l = scores.mouthSmileLeft || 0,
        r = scores.mouthSmileRight || 0;
      const raw = 0.4 * (l + r) + 0.2 * Math.min(l, r);
      const score = prev?.score != null ? 0.55 * raw + 0.45 * prev.score : raw;
      const positive =
        score >= (prev?.smile ? threshold - 0.12 : threshold) &&
        Math.min(l, r) > threshold * 0.45;
      const streak = positive ? (prev?.streak || 0) + 1 : 0;
      const smile = streak >= (video ? 2 : 1);
      next.push({ boxes, time, score, smile, streak });
      boxes.forEach(([x, y, w, h], j) => {
        if (j === 3 && !smile) return;
        if (
          j > 0 &&
          (x + w / 2 < 0 || y + h / 2 < 0 || x + w / 2 > 1 || y + h / 2 > 1)
        )
          return;
        const left = Math.max(0, x),
          top = Math.max(0, y);
        hits.push([
          left * width,
          top * height,
          (Math.min(1, x + w) - left) * width,
          (Math.min(1, y + h) - top) * height,
          [0, 1, 1, 2][j],
        ]);
      });
    });
    this.tracks = video ? next : [];
    return hits;
  }
}

export class HaarFilter {
  previous = [];
  update(hits, live) {
    // Cascade output is grouped by parent face, followed by its features.
    const output = [],
      current = [];
    for (let i = 0; i < hits.length;) {
      const face = hits[i++],
        [x, y, w, h] = face;
      if (face[4] !== 0) continue;
      output.push(face);
      const best = [];
      while (i < hits.length && hits[i][4] !== 0) {
        const box = hits[i++],
          [a, b, c, d, k] = box;
        const u = (a + c / 2 - x) / w,
          v = (b + d / 2 - y) / h,
          size = c / w;
        const slot = k === 2 ? 2 : Number(u > 0.5);
        if (
          k === 1 &&
          (Math.abs(u - 0.5) < 0.055 ||
            Math.abs(u - 0.5) > 0.4 ||
            v < 0.17 ||
            v > 0.55 ||
            size < 0.1 ||
            size > 0.42)
        )
          continue;
        if (
          k === 2 &&
          (Math.abs(u - 0.5) > 0.18 ||
            v < 0.58 ||
            v > 0.93 ||
            size < 0.26 ||
            size > 0.85)
        )
          continue;
        const score = Math.hypot(
          u - [0.3, 0.7, 0.5][slot],
          v - (slot === 2 ? 0.76 : 0.38),
        );
        if (!best[slot] || score < best[slot].score)
          best[slot] = { box, score };
      }
      for (const eye of best.slice(0, 2)) if (eye) output.push(eye.box);
      if (best[2]) {
        if (
          !live ||
          this.previous.some(
            ([a, b, c]) =>
              Math.abs(c - w) < w * 0.3 && Math.hypot(a - x, b - y) < w * 0.3,
          )
        )
          output.push(best[2].box);
        current.push(face);
      }
    }
    this.previous = current;
    return output;
  }
}
