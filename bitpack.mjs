// BPK1 browser encoder. Ties use the node IDs from BitPack's src/huffman.c.
function huffman(bytes) {
  const freq = new Uint32Array(256),
    queue = [],
    codes = [];
  for (const b of bytes) freq[b]++;
  freq.forEach((w, id) => {
    if (w) queue.push({ w, id });
  });
  const out = [queue.length - 1];
  for (const { id, w } of queue) out.push(id, w & 255, w >> 8);
  let id = 256;
  while (queue.length > 1) {
    queue.sort((a, b) => a.w - b.w || a.id - b.id);
    const [a, b] = queue.splice(0, 2);
    queue.push({ a, b, id: id++, w: a.w + b.w });
  }
  function walk(node, code) {
    if (node.id < 256) codes[node.id] = code;
    else {
      walk(node.a, code + "0");
      walk(node.b, code + "1");
    }
  }
  walk(queue[0], "");
  let v = 0,
    n = 0;
  for (const b of bytes)
    for (const bit of codes[b]) {
      v = v * 2 + Number(bit);
      if (++n === 8) {
        out.push(v);
        v = n = 0;
      }
    }
  if (n) out.push(v << (8 - n));
  return out;
}
function runs(bytes) {
  const pairs = [];
  for (let i = 0; i < bytes.length;) {
    let n = 1;
    while (n < 255 && bytes[i + n] === bytes[i]) n++;
    pairs.push(n, bytes[i]);
    i += n;
  }
  return pairs;
}
export function pack(data) {
  const out = [66, 80, 75, 49],
    blocks = [];
  let crc = -1;
  for (let i = 0; i < data.length; i += 32768) {
    const block = data.subarray(i, i + 32768),
      n = block.length;
    const options = [block, huffman(block), runs(block)];
    const sizes = options.map((a) => a.length);
    const mode = sizes[1] < Math.min(n, sizes[2]) ? 1 : sizes[2] < n ? 2 : 0;
    blocks.push({ sizes, mode });
    out.push(n & 255, n >> 8, mode);
    for (const b of options[mode]) out.push(b);
    for (const b of block) {
      crc ^= b;
      for (let j = 0; j < 8; j++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  crc = ~crc >>> 0;
  out.push(0, 0, crc & 255, (crc >>> 8) & 255, (crc >>> 16) & 255, crc >>> 24);
  return { bytes: Uint8Array.from(out), blocks, crc };
}
