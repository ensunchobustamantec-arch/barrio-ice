(() => {
  "use strict";
  // QR version 8-L, byte mode, two blocks of 97 data and 24 parity codewords.
  const size = 49, dataLength = 194, blockSize = 97, parityLength = 24;

  function multiply(a, b) {
    let product = 0;
    while (b) {
      if (b & 1) product ^= a;
      a = (a << 1) ^ (a & 128 ? 0x11d : 0);
      b >>= 1;
    }
    return product;
  }

  function parity(block) {
    const generator = new Uint8Array(parityLength);
    generator[parityLength - 1] = 1;
    for (let index = 0, root = 1; index < parityLength; index++, root = multiply(root, 2)) {
      for (let i = 0; i < generator.length; i++) generator[i] = multiply(generator[i], root) ^ (generator[i + 1] || 0);
    }
    const result = new Uint8Array(parityLength);
    for (const byte of block) {
      const factor = result[0] ^ byte;
      result.copyWithin(0, 1);
      result[result.length - 1] = 0;
      for (let i = 0; i < result.length; i++) result[i] ^= multiply(generator[i], factor);
    }
    return result;
  }

  function codewords(text) {
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > 192) throw new Error("El enlace es demasiado largo para el QR.");
    const bits = [];
    const append = (value, length) => {
      for (let i = length - 1; i >= 0; i--) bits.push(value >> i & 1);
    };
    append(4, 4);
    append(bytes.length, 8);
    for (const byte of bytes) append(byte, 8);
    append(0, 4);
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((word, bit) => (word << 1) | bit, 0));
    for (let pad = 0; data.length < dataLength; pad++) data.push(pad % 2 ? 0x11 : 0xec);
    const first = data.slice(0, blockSize), second = data.slice(blockSize);
    const words = [];
    first.forEach((byte, index) => words.push(byte, second[index]));
    const firstParity = parity(first), secondParity = parity(second);
    firstParity.forEach((byte, index) => words.push(byte, secondParity[index]));
    return words;
  }

  function matrix(text) {
    const grid = Array.from({ length: size }, () => Array(size).fill(null));
    const set = (x, y, black) => {
      if (x >= 0 && x < size && y >= 0 && y < size) grid[y][x] = Number(black);
    };
    for (let i = 0; i < size; i++) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let y = -4; y <= 4; y++) {
        for (let x = -4; x <= 4; x++) {
          const dist = Math.max(Math.abs(x), Math.abs(y));
          set(cx + x, cy + y, dist !== 2 && dist !== 4);
        }
      }
    }
    for (const [cx, cy] of [[24, 6], [6, 24], [24, 24], [42, 24], [24, 42], [42, 42]]) {
      for (let y = -2; y <= 2; y++) {
        for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
      }
    }
    const format = 0x77c4; // Low correction, mask 0.
    const bit = (value, index) => Boolean((value >> index) & 1);
    for (let i = 0; i < 6; i++) set(8, i, bit(format, i));
    set(8, 7, bit(format, 6));
    set(8, 8, bit(format, 7));
    set(7, 8, bit(format, 8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(format, i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(format, i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(format, i));
    set(8, size - 8, true);
    for (let i = 0; i < 18; i++) {
      const x = size - 11 + i % 3, y = Math.floor(i / 3), black = bit(0x85bc, i);
      set(x, y, black);
      set(y, x, black);
    }
    const words = codewords(text);
    let index = 0, upwards = true;
    for (let right = size - 1; right >= 1; right -= 2, upwards = !upwards) {
      if (right === 6) right = 5;
      for (let scan = 0; scan < size; scan++) {
        const y = upwards ? size - 1 - scan : scan;
        for (const x of [right, right - 1]) if (grid[y][x] === null) {
          const black = bit(words[index >> 3] || 0, 7 - index % 8);
          set(x, y, black !== ((x + y) % 2 === 0));
          index++;
        }
      }
    }
    return grid;
  }

  async function artwork(url, label, sede) {
    const canvas = document.createElement("canvas");
    canvas.width = 840;
    canvas.height = 1188;
    const ctx = canvas.getContext("2d"), grid = matrix(url);
    const gradient = ctx.createLinearGradient(0, 0, 840, 400);
    gradient.addColorStop(0, "#06121c");
    gradient.addColorStop(1, "#12384c");
    ctx.fillStyle = "#f5fbff";
    ctx.fillRect(0, 0, 840, 1188);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 840, 383);
    const logo = new Image();
    logo.src = "/assets/brand/logo-mark-192.webp";
    try {
      await logo.decode();
      const height = 112, width = logo.naturalWidth / logo.naturalHeight * height;
      ctx.drawImage(logo, (840 - width) / 2, 28, width, height);
    } catch { /* The brand name stays legible if the logo asset is offline. */ }
    ctx.textAlign = "center";
    ctx.fillStyle = "#b8edff";
    ctx.font = "bold 28px system-ui";
    ctx.fillText("BARRIO ICE", 420, 182);
    ctx.fillStyle = "#fff";
    ctx.font = "bold 61px system-ui";
    ctx.fillText(label, 420, 268, 730);
    ctx.font = "29px system-ui";
    ctx.fillText(sede || "Pide desde tu mesa", 420, 326, 730);
    const scale = 12, margin = (840 - (size + 8) * scale) / 2, start = 403;
    ctx.fillStyle = "#fff";
    ctx.fillRect(margin, start, (size + 8) * scale, (size + 8) * scale);
    ctx.fillStyle = "#000";
    grid.forEach((row, y) => row.forEach((black, x) => {
      if (black) ctx.fillRect(margin + (x + 4) * scale, start + (y + 4) * scale, scale, scale);
    }));
    ctx.fillStyle = "#06121c";
    ctx.font = "bold 30px system-ui";
    ctx.fillText("Escanea con la cámara de tu celular", 420, 1141, 760);
    return canvas;
  }

  async function pdf(canvas) {
    const image = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.98));
    if (!image) throw new Error("pdf");
    const imageBytes = new Uint8Array(await image.arrayBuffer());
    const encoder = new TextEncoder(), parts = [], offsets = [0];
    let length = 0;
    const add = (part) => {
      const bytes = typeof part === "string" ? encoder.encode(part) : part;
      parts.push(bytes);
      length += bytes.length;
    };
    const object = (value, stream) => {
      offsets.push(length);
      add((offsets.length - 1) + " 0 obj\n" + value);
      if (stream) { add("\nstream\n"); add(stream); add("\nendstream"); }
      add("\nendobj\n");
    };
    add("%PDF-1.4\n");
    object("<< /Type /Catalog /Pages 2 0 R >>");
    object("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    object("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 297 420] /Resources << /XObject << /QR 4 0 R >> >> /Contents 5 0 R >>");
    object("<< /Type /XObject /Subtype /Image /Width 840 /Height 1188 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " +
      imageBytes.length + " >>", imageBytes);
    const commands = "q 297 0 0 420 0 0 cm /QR Do Q\n";
    object("<< /Length " + commands.length + " >>", commands);
    const start = length;
    add("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
    for (const offset of offsets.slice(1)) add(String(offset).padStart(10, "0") + " 00000 n \n");
    add("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
    return new Blob(parts, { type: "application/pdf" });
  }

  window.BarrioTableQR = Object.freeze({ artwork, pdf });
})();
