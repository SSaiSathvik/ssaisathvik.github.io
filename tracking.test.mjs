import assert from "node:assert/strict";
import { Tracker } from "./tracking.mjs";
import { readFileSync } from "node:fs";

function face(x) {
  return Array.from({ length: 478 }, (_, i) => ({
    x: x + Math.cos(i) * 0.12,
    y: 0.5 + Math.sin(i) * 0.18,
  }));
}
function frame(...people) {
  return {
    faceLandmarks: people.map(([x]) => face(x)),
    faceBlendshapes: people.map(([, l, r = l]) => ({
      categories: [
        { categoryName: "mouthSmileLeft", score: l },
        { categoryName: "mouthSmileRight", score: r },
      ],
    })),
  };
}
let t = new Tracker(),
  now = 0;
const count = (input, live = true, threshold = 0.55) =>
  t.update(input, 640, 480, threshold, live, (now += 33)).reduce(
    (a, b) => {
      a[b[4]]++;
      return a;
    },
    [0, 0, 0],
  );
const positive = frame([0.3, 0.9]),
  neutral = frame([0.3, 0.02]);
assert.deepEqual(count(neutral), [1, 2, 0]);
assert.deepEqual(count(positive), [1, 2, 0]);
assert.deepEqual(count(neutral), [1, 2, 0]);
assert.deepEqual(count(positive), [1, 2, 0]);
assert.deepEqual(count(positive), [1, 2, 1]);
assert.deepEqual(count(frame()), [0, 0, 0]);
assert.deepEqual(count(frame([0.3, 1, 0.05]), false), [1, 2, 0]);
assert.deepEqual(count(frame([0.3, 0.6]), false, 0.75), [1, 2, 0]);
assert.deepEqual(count(frame([0.3, 0.6]), false, 0.35), [1, 2, 1]);
assert.deepEqual(count(frame([0.3, 0.9], [0.7, 0])), [2, 4, 0]);
assert.deepEqual(count(frame([0.7, 0], [0.3, 0.9])), [2, 4, 1]);
now += 1800;
assert.deepEqual(count(positive), [1, 2, 0]);
console.log("Tracker checks passed");
if (process.argv[2]) {
  const frames = JSON.parse(readFileSync(process.argv[2]));
  t = new Tracker();
  for (const f of frames) console.log(count(f));
}

import { HaarFilter } from "./tracking.mjs";
const filter = new HaarFilter();
const hits = [
  [0, 0, 100, 100, 0],
  [20, 24, 20, 20, 1],
  [21, 25, 21, 21, 1],
  [60, 25, 20, 20, 1],
  [20, 15, 50, 25, 2],
  [25, 65, 50, 24, 2],
  [24, 63, 52, 23, 2],
];
assert.deepEqual(
  filter.update(hits, true).map((b) => b[4]),
  [0, 1, 1],
);
assert.deepEqual(
  filter.update(hits, true).map((b) => b[4]),
  [0, 1, 1, 2],
);
assert.deepEqual(filter.update([], true), []);
assert.equal(filter.update(hits, true).length, 3);
assert.equal(filter.update(hits, false).length, 4);
