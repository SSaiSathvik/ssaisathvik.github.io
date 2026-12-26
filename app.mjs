import { pack } from "./bitpack.mjs";
import { initVision, stopCamera } from "./vision.mjs?v=4";
const $ = (id) => document.getElementById(id);
const { sin, cos, PI } = Math;
// Draw a toroidal knot with shaded strands and a slow phase shift.
function drawWave(t = 0) {
  const canvas = $("wave"),
    dpr = Math.min(devicePixelRatio || 1, 2);
  if (!canvas.clientWidth) return;
  const w = (canvas.width = canvas.clientWidth * dpr),
    h = (canvas.height = canvas.clientHeight * dpr);
  const c = canvas.getContext("2d"),
    s = Math.min(w, h) / 6.6;
  c.translate(w / 2, h / 2);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 3.4 * s);
  glow.addColorStop(0, "#322961");
  glow.addColorStop(1, "#0d101900");
  c.fillStyle = glow;
  c.fillRect(-w / 2, -h / 2, w, h);
  for (let i = 0; i < 64; i++) {
    const a = (2 * PI * i) / 64;
    c.beginPath();
    for (let j = 0; j <= 480; j++) {
      const u = (2 * PI * j) / 480,
        r = 1.78 + 0.7 * cos(3 * u + t) + 0.48 * cos(a + 5 * u);
      const x = r * cos(2 * u + 0.33),
        y = r * sin(2 * u + 0.33),
        z = sin(3 * u + t) + 0.6 * sin(a + 5 * u);
      c.lineTo(x * s, (0.81 * y + 0.58 * z) * s);
    }
    const g = c.createLinearGradient(-s * 2, -s * 2, s * 2, s * 2);
    g.addColorStop(0, "#89eaff");
    g.addColorStop(0.48, "#9282ff");
    g.addColorStop(1, "#ffc4ee");
    c.globalAlpha = 0.3 + 0.2 * cos(a);
    c.lineWidth = dpr * 0.85;
    c.strokeStyle = g;
    c.stroke();
  }
}
let last = 0;
function animate(time) {
  if (
    time - last > 120 &&
    !document.hidden &&
    !$("home").hidden &&
    scrollY < 800
  ) {
    drawWave(time * 0.00015);
    last = time;
  }
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    requestAnimationFrame(animate);
}
window.addEventListener("resize", () => drawWave());
requestAnimationFrame(animate);
for (let i = 0; i < 16; i++) {
  let h = 14 + 75 * Math.abs(sin(i * 0.49) * cos(i * 0.17));
  $("blocks").innerHTML +=
    '<rect rx="2" x="' +
    (55 + 12 * i) +
    '" y="' +
    (75 - h / 2) +
    '" width="8" height="' +
    h +
    '" fill="hsl(' +
    (245 + i * 2) +
    ' 89% 76%)"/>';
}
for (let i = 0; i < 30; i++) {
  const path = Array.from({ length: 201 }, (_, x) => [
    x + 50,
    75 + 44 * sin(x / 64) * sin(x / 20 + i * 0.085) * sin(x / 44 + i * 0.11),
  ]).join(" ");
  $("signal").innerHTML +=
    '<polyline points="' +
    path +
    '" stroke="#ffacd8" stroke-opacity=".64" fill="none"/>';
  $("lens").innerHTML +=
    '<ellipse cx="150" cy="75" rx="47" ry="21" transform="rotate(' +
    i * 6 +
    ' 150 75)" fill="none" stroke="#63dfed" stroke-opacity=".42"/>';
}
let data, name, result;
function chart() {
  const b = result.blocks[Number($("which").value)];
  $("bars").replaceChildren();
  if (!b) {
    $("cost").textContent =
      "Empty input has only the 10-byte archive overhead.";
    return;
  }
  const labels = ["Raw", "Huffman", "Run-length"];
  b.sizes.forEach((size, i) => {
    const bar = document.createElement("div");
    bar.className = "bar" + (b.mode === i ? " best" : "");
    bar.innerHTML =
      labels[i] +
      (b.mode === i ? " · selected" : "") +
      "<strong>" +
      size.toLocaleString() +
      ' B</strong><div class="track"><div style="width:' +
      (size / Math.max(...b.sizes)) * 100 +
      '%"></div></div>';
    $("bars").append(bar);
  });
  $("cost").textContent =
    "CRC-32 · " +
    result.crc.toString(16).padStart(8, "0").toUpperCase() +
    " · " +
    result.blocks.length +
    " block(s)";
}
function render(bytes, filename) {
  data = bytes;
  name = filename;
  result = pack(data);
  const saved = data.length ? 100 * (1 - result.bytes.length / data.length) : 0;
  $("ratio").textContent = data.length
    ? saved === 0
      ? "Same size"
      : Math.abs(saved).toFixed(2) + "% " + (saved < 0 ? "larger" : "smaller")
    : "Empty input";
  $("sizes").textContent =
    data.length.toLocaleString() +
    " B → " +
    result.bytes.length.toLocaleString() +
    " B";
  $("which").replaceChildren(
    ...result.blocks.map(
      (_, i) => new Option(i + 1 + " of " + result.blocks.length, i),
    ),
  );
  $("which").disabled = !result.blocks.length;
  $("origin").textContent = "Input · " + name;
  $("download").disabled = false;
  chart();
}
$("which").onchange = chart;
const presets = document.querySelectorAll("[data-preset]");
function choose(i) {
  presets.forEach((el) =>
    el.setAttribute("aria-pressed", Number(el.dataset.preset) === i),
  );
  $("binary").value = "";
  $("plain").disabled = i >= 2;
}
function preset(i) {
  choose(i);
  if (i < 2) {
    $("plain").value =
      i === 0
        ? "A short code for a common letter saves space. A longer code for a rare letter costs less than you might think. ".repeat(
            18,
          )
        : ("A".repeat(128) + "B".repeat(128)).repeat(16);
    render(new TextEncoder().encode($("plain").value), "example.txt");
  } else {
    const random = crypto.getRandomValues(new Uint8Array(32768));
    const bytes = i === 2 ? random : new Uint8Array(32768 * 3);
    if (i === 3) {
      for (let j = 0; j < 32768; j++) {
        bytes[j] = 65 + ((j >> 7) % 2);
        bytes[32768 + j] = random[j] % 16;
      }
      bytes.set(random, 65536);
    }
    $("plain").value =
      i === 2
        ? "32 KiB of random bytes. Select Text to edit a sample."
        : "Three blocks: repeated runs, a 16-symbol alphabet and random bytes. Switch blocks to compare the selected encodings.";
    render(bytes, i === 2 ? "random.bin" : "mixed.bin");
  }
}
presets.forEach((el) => (el.onclick = () => preset(Number(el.dataset.preset))));
$("plain").oninput = () => {
  choose(-1);
  render(new TextEncoder().encode($("plain").value), "text.txt");
};
$("binary").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  if (f.size > 2097152) {
    $("origin").textContent =
      "Choose a file up to 2 MiB. Previous input: " + name;
    e.target.value = "";
    return;
  }
  try {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (e.target.files[0] !== f) return;
    choose(-1);
    $("plain").value =
      "Using " + f.name + ". Type here to replace this file with text.";
    $("plain").placeholder = $("plain").value;
    $("plain").value = "";
    render(bytes, f.name);
  } catch {
    $("origin").textContent =
      "Could not read the file. Previous input: " + name;
  }
};
$("download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([result.bytes], { type: "application/octet-stream" }),
  );
  a.download = name + ".bpk";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
const answers = [
  [
    "Compare the target with the middle value of a sorted array. If the target is larger, search the right half. Otherwise search the left half, stopping on a match or an empty range. Each step halves the search space, so the time complexity is O(log n).",
    "On a sorted array, check the middle value. Stop on a match. For a larger target go right, for a smaller one go left. Repeat until the range is empty.",
  ],
  [
    "Use a min-heap when you need repeated access to the smallest item. BitPack uses one to combine the two least frequent nodes while building a Huffman tree.",
    "A min-heap keeps the smallest item at the root. It is useful for priority queues and Huffman coding.",
  ],
  [
    "Overfitting happens when a model learns details specific to training data and performs poorly on new samples. Compare training and validation performance to spot a growing gap.",
    "A model can memorize its training examples but struggle with unseen data. Check performance on a separate validation set.",
  ],
];
let session = 0;
function clearChat() {
  session++;
  $("events").replaceChildren();
  $("chat").replaceChildren();
  $("send").disabled = false;
  $("chat").innerHTML =
    "<small>Vennela · Simulation</small><p>Send a question to watch the response stream here.</p>";
}
function msg(who, mine = false) {
  const el = document.createElement("div");
  el.className = "message" + (mine ? " mine" : "");
  const label = document.createElement("small");
  label.textContent = who;
  const p = document.createElement("p");
  el.append(label, p);
  $("chat").append(el);
  return p;
}
$("reset").onclick = clearChat;
$("send").onclick = async () => {
  const run = ++session,
    i = $("prompt").selectedIndex,
    mode = $("scenario").selectedIndex;
  const log = (s) => {
    let li = document.createElement("li");
    li.textContent = s;
    $("events").append(li);
  };
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  $("send").disabled = true;
  $("events").replaceChildren();
  if (!$("chat").querySelector(".message")) $("chat").replaceChildren();
  msg("You", true).textContent = $("prompt").value;
  log("Request sent to Gemma 3 4B");
  await wait(400);
  if (run !== session) return;
  if (mode === 1) {
    log("No text received. Retrying with Gemma 3 1B.");
    await wait(450);
    if (run !== session) return;
  }
  const reply = msg("Gemma 3 " + (mode === 1 ? "1B" : "4B") + " · Scripted");
  const words = answers[i][mode === 1 ? 1 : 0].split(" ");
  for (let j = 0; j < words.length; j++) {
    if (run !== session) return;
    if (j === 10 && mode === 2) {
      reply.append("…");
      log("Stream interrupted. Partial response kept. No retry.");
      break;
    }
    reply.append(words[j] + " ");
    $("chat").scrollTop = $("chat").scrollHeight;
    await wait(53);
  }
  if (run !== session) return;
  if (mode !== 2) log("Response complete.");
  $("send").disabled = false;
};
const title = document.title;
function route() {
  const id = location.hash.slice(1),
    pages = ["bitpack", "vennela", "vision"],
    isDemo = pages.includes(id);
  $("home").hidden = isDemo;
  $("demo").hidden = !isDemo;
  for (const page of pages) $(page).hidden = page !== id;
  document.title = isDemo
    ? $(id).querySelector("h2").textContent + " · Sai Sathvik Suragani"
    : title;
  if (id === "vision") initVision();
  else stopCamera();
  if (id !== "vennela") clearChat();
  if (!isDemo) drawWave();
  if (["work", "about", "contact"].includes(id)) $(id).scrollIntoView();
  else window.scrollTo(0, 0);
}
preset(3);
clearChat();
route();
window.addEventListener("hashchange", route);
