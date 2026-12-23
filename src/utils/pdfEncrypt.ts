/**
 * Pure TypeScript Standard PDF 1.4 RC4-128 Security Handler (ISO 32000-1 Section 7.6.3).
 * Encrypts generated PDFs 100% locally in memory with zero external servers or binaries.
 */

const PDF_PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

// Minimal RFC 1321 MD5 implementation over Uint8Array
function md5(input: Uint8Array): Uint8Array {
  const s = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
  }

  const origLen = input.length;
  const bitLen = origLen * 8;
  const padLen = ((56 - ((origLen + 1) % 64)) + 64) % 64;
  const padded = new Uint8Array(origLen + 1 + padLen + 8);
  padded.set(input, 0);
  padded[origLen] = 0x80;

  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 8, bitLen >>> 0, true);
  dv.setUint32(padded.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let offset = 0; offset < padded.length; offset += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) {
      M[j] = dv.getUint32(offset + j * 4, true);
    }

    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;

    for (let i = 0; i < 64; i++) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }

      F = (F + A + K[i] + M[g]) >>> 0;
      A = D;
      D = C;
      C = B;
      const rot = s[i];
      B = (B + (((F << rot) | (F >>> (32 - rot))) >>> 0)) >>> 0;
    }

    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;

  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % key.length]) & 0xff;
    const tmp = S[i];
    S[i] = S[j];
    S[j] = tmp;
  }

  const out = new Uint8Array(data.length);
  let i = 0;
  j = 0;
  for (let k = 0; k < data.length; k++) {
    i = (i + 1) & 0xff;
    j = (j + S[i]) & 0xff;
    const tmp = S[i];
    S[i] = S[j];
    S[j] = tmp;
    out[k] = data[k] ^ S[(S[i] + S[j]) & 0xff];
  }
  return out;
}

function padPassword(password: string): Uint8Array {
  const encoded = new TextEncoder().encode(password);
  const out = new Uint8Array(32);
  const copyLen = Math.min(32, encoded.length);
  out.set(encoded.subarray(0, copyLen), 0);
  if (copyLen < 32) {
    out.set(PDF_PADDING.subarray(0, 32 - copyLen), copyLen);
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) {
    s += bytes[i].toString(16).padStart(2, '0');
  }
  return s;
}

function escapePdfLiteralString(bytes: Uint8Array): Uint8Array {
  const result: number[] = [0x28]; // '('
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      result.push(0x5c, b);
    } else if (b === 0x0d) {
      result.push(0x5c, 0x72);
    } else if (b === 0x0a) {
      result.push(0x5c, 0x6e);
    } else {
      result.push(b);
    }
  }
  result.push(0x29); // ')'
  return new Uint8Array(result);
}

function decodePdfLiteralString(raw: Uint8Array): Uint8Array {
  // raw starts after '(' and ends before ')'
  const out: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const b = raw[i];
    if (b !== 0x5c) {
      out.push(b);
      continue;
    }
    i++;
    if (i >= raw.length) break;
    const esc = raw[i];
    if (esc === 0x6e) out.push(0x0a);
    else if (esc === 0x72) out.push(0x0d);
    else if (esc === 0x74) out.push(0x09);
    else if (esc === 0x62) out.push(0x08);
    else if (esc === 0x66) out.push(0x0c);
    else if (esc >= 0x30 && esc <= 0x37) {
      let oct = String.fromCharCode(esc);
      if (i + 1 < raw.length && raw[i + 1] >= 0x30 && raw[i + 1] <= 0x37) {
        oct += String.fromCharCode(raw[++i]);
      }
      if (i + 1 < raw.length && raw[i + 1] >= 0x30 && raw[i + 1] <= 0x37) {
        oct += String.fromCharCode(raw[++i]);
      }
      out.push(parseInt(oct, 8) & 0xff);
    } else if (esc === 0x0d && i + 1 < raw.length && raw[i + 1] === 0x0a) {
      i++; // line continuation
    } else if (esc === 0x0a || esc === 0x0d) {
      // line continuation
    } else {
      out.push(esc);
    }
  }
  return new Uint8Array(out);
}

function decodePdfHexString(raw: Uint8Array): Uint8Array {
  let hex = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = String.fromCharCode(raw[i]);
    if (/[0-9a-fA-F]/.test(ch)) hex += ch;
  }
  if (hex.length % 2 === 1) hex += '0';
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function encryptNonStreamHeaderBytes(header: Uint8Array, objKey: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < header.length) {
    const b = header[i];
    // Skip comments
    if (b === 0x25) {
      while (i < header.length && header[i] !== 0x0a && header[i] !== 0x0d) {
        out.push(header[i++]);
      }
      continue;
    }
    // Literal string (...)
    if (b === 0x28) {
      let depth = 1;
      const start = i + 1;
      i++;
      while (i < header.length && depth > 0) {
        if (header[i] === 0x5c) {
          i += 2;
          continue;
        }
        if (header[i] === 0x28) depth++;
        else if (header[i] === 0x29) depth--;
        i++;
      }
      const rawInner = header.subarray(start, i - 1);
      const plain = decodePdfLiteralString(rawInner);
      const cipher = rc4(objKey, plain);
      const escaped = escapePdfLiteralString(cipher);
      for (let k = 0; k < escaped.length; k++) out.push(escaped[k]);
      continue;
    }
    // Hex string <...> (not dictionary << >>)
    if (b === 0x3c && header[i + 1] !== 0x3c) {
      const start = i + 1;
      i++;
      while (i < header.length && header[i] !== 0x3e) {
        i++;
      }
      const rawInner = header.subarray(start, i);
      if (i < header.length) i++; // skip '>'
      const plain = decodePdfHexString(rawInner);
      const cipher = rc4(objKey, plain);
      const hex = new TextEncoder().encode(`<${toHex(cipher)}>`);
      for (let k = 0; k < hex.length; k++) out.push(hex[k]);
      continue;
    }
    if (b === 0x3c && header[i + 1] === 0x3c) {
      out.push(0x3c, 0x3c);
      i += 2;
      continue;
    }
    out.push(b);
    i++;
  }
  return new Uint8Array(out);
}

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array, fromIndex = 0): number {
  outer: for (let i = fromIndex; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function lastIndexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = haystack.length - needle.length; i >= 0; i--) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

/**
 * Encrypts a PDF byte array saved with `useObjectStreams: false` using
 * PDF 1.4 RC4-128 standard password encryption.
 */
export function encryptPdfBytes(rawPdfBytes: Uint8Array, userPassword: string): Uint8Array {
  const pwd = userPassword.trim();
  if (!pwd) return rawPdfBytes;

  const enc = new TextEncoder();
  const dec = new TextDecoder('latin1');

  if (typeof crypto === 'undefined' || !crypto.getRandomValues) {
    throw new Error('Cryptographic random number generator is unavailable.');
  }

  // Generate 16-byte document ID using CSPRNG
  const docId = new Uint8Array(16);
  crypto.getRandomValues(docId);

  // Permissions: -4 (0xFFFFFFFC) allows printing & accessibility once unlocked
  const P = -4;
  const pBytes = new Uint8Array(4);
  new DataView(pBytes.buffer).setInt32(0, P, true);

  // Algorithm 3: Compute /O with a 32-byte cryptographically random owner secret
  const paddedOwner = new Uint8Array(32);
  crypto.getRandomValues(paddedOwner);
  const paddedUser = padPassword(pwd);
  let ownerDigest = md5(paddedOwner);
  for (let r = 0; r < 50; r++) ownerDigest = md5(ownerDigest);
  let O = rc4(ownerDigest, paddedUser);
  for (let k = 1; k <= 19; k++) {
    const tmpKey = new Uint8Array(16);
    for (let j = 0; j < 16; j++) tmpKey[j] = ownerDigest[j] ^ k;
    O = rc4(tmpKey, O);
  }

  // Algorithm 2: Compute 16-byte file encryption key
  const keyInput = new Uint8Array(32 + 32 + 4 + 16);
  keyInput.set(paddedUser, 0);
  keyInput.set(O, 32);
  keyInput.set(pBytes, 64);
  keyInput.set(docId, 68);
  let fileKey = md5(keyInput);
  for (let r = 0; r < 50; r++) fileKey = md5(fileKey);

  // Algorithm 5: Compute /U (32 bytes)
  const uInput = new Uint8Array(32 + 16);
  uInput.set(PDF_PADDING, 0);
  uInput.set(docId, 32);
  let U = rc4(fileKey, md5(uInput));
  for (let k = 1; k <= 19; k++) {
    const tmpKey = new Uint8Array(16);
    for (let j = 0; j < 16; j++) tmpKey[j] = fileKey[j] ^ k;
    U = rc4(tmpKey, U);
  }
  const fullU = new Uint8Array(32);
  fullU.set(U, 0);

  // Locate trailer dict to preserve /Root and optional /Info
  const trailerBytes = enc.encode('trailer');
  const trailerPos = lastIndexOfBytes(rawPdfBytes, trailerBytes);
  if (trailerPos === -1) return rawPdfBytes;

  const trailerSlice = dec.decode(rawPdfBytes.subarray(trailerPos));
  const rootMatch = trailerSlice.match(/\/Root\s+(\d+\s+\d+\s+R)/);
  const infoMatch = trailerSlice.match(/\/Info\s+(\d+\s+\d+\s+R)/);
  if (!rootMatch) return rawPdfBytes;

  // Parse all indirect objects before xref
  const xrefMarker = lastIndexOfBytes(rawPdfBytes, enc.encode('xref'));
  const bodyEnd = xrefMarker !== -1 ? xrefMarker : trailerPos;
  const bodyText = dec.decode(rawPdfBytes.subarray(0, bodyEnd));

  const objHeaderRegex = /(\d+)\s+(\d+)\s+obj\b/g;
  const endobjBytes = enc.encode('endobj');
  const streamBytes = enc.encode('stream');
  const endstreamBytes = enc.encode('endstream');

  const objects: { num: number; gen: number; data: Uint8Array }[] = [];
  let maxObjNum = 0;
  let match: RegExpExecArray | null;

  while ((match = objHeaderRegex.exec(bodyText)) !== null) {
    const objNum = parseInt(match[1], 10);
    const genNum = parseInt(match[2], 10);
    if (objNum > maxObjNum) maxObjNum = objNum;

    const contentStart = match.index + match[0].length;
    const endPos = indexOfBytes(rawPdfBytes, endobjBytes, contentStart);
    if (endPos === -1 || endPos > bodyEnd) break;

    const objBody = rawPdfBytes.subarray(contentStart, endPos);

    // Compute per-object RC4 key (Algorithm 1)
    const objKeyInput = new Uint8Array(fileKey.length + 5);
    objKeyInput.set(fileKey, 0);
    objKeyInput[fileKey.length] = objNum & 0xff;
    objKeyInput[fileKey.length + 1] = (objNum >> 8) & 0xff;
    objKeyInput[fileKey.length + 2] = (objNum >> 16) & 0xff;
    objKeyInput[fileKey.length + 3] = genNum & 0xff;
    objKeyInput[fileKey.length + 4] = (genNum >> 8) & 0xff;
    const objKey = md5(objKeyInput);

    const streamPos = indexOfBytes(objBody, streamBytes);
    let encryptedBody: Uint8Array;

    if (streamPos !== -1) {
      const headerPart = objBody.subarray(0, streamPos);
      let afterStream = streamPos + streamBytes.length;
      if (objBody[afterStream] === 0x0d && objBody[afterStream + 1] === 0x0a) afterStream += 2;
      else if (objBody[afterStream] === 0x0a || objBody[afterStream] === 0x0d) afterStream += 1;

      const endStreamPos = lastIndexOfBytes(objBody, endstreamBytes);
      let rawStreamEnd = endStreamPos;
      if (rawStreamEnd > afterStream && objBody[rawStreamEnd - 1] === 0x0a) rawStreamEnd--;
      if (rawStreamEnd > afterStream && objBody[rawStreamEnd - 1] === 0x0d) rawStreamEnd--;

      const encHeader = encryptNonStreamHeaderBytes(headerPart, objKey);
      const rawStream = objBody.subarray(afterStream, Math.max(afterStream, rawStreamEnd));
      const encStream = rc4(objKey, rawStream);

      const streamIntro = enc.encode('stream\n');
      const streamOutro = enc.encode('\nendstream\n');
      encryptedBody = new Uint8Array(
        encHeader.length + streamIntro.length + encStream.length + streamOutro.length
      );
      let p = 0;
      encryptedBody.set(encHeader, p); p += encHeader.length;
      encryptedBody.set(streamIntro, p); p += streamIntro.length;
      encryptedBody.set(encStream, p); p += encStream.length;
      encryptedBody.set(streamOutro, p);
    } else {
      encryptedBody = encryptNonStreamHeaderBytes(objBody, objKey);
    }

    objects.push({ num: objNum, gen: genNum, data: encryptedBody });
    objHeaderRegex.lastIndex = endPos + endobjBytes.length;
  }

  const encryptObjNum = maxObjNum + 1;
  const encryptDictStr =
    `\n<<\n/Filter /Standard\n/V 2\n/R 3\n/Length 128\n/P ${P}\n/O <${toHex(O)}>\n/U <${toHex(fullU)}>\n>>\n`;
  objects.push({
    num: encryptObjNum,
    gen: 0,
    data: enc.encode(encryptDictStr),
  });

  // Rebuild clean PDF with accurate xref table
  const chunks: Uint8Array[] = [];
  const headerChunk = enc.encode('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
  chunks.push(headerChunk);

  let cursor = headerChunk.length;
  const offsets = new Map<number, { offset: number; gen: number }>();

  for (const obj of objects) {
    offsets.set(obj.num, { offset: cursor, gen: obj.gen });
    const prefix = enc.encode(`${obj.num} ${obj.gen} obj`);
    const suffix = enc.encode('\nendobj\n');
    chunks.push(prefix, obj.data, suffix);
    cursor += prefix.length + obj.data.length + suffix.length;
  }

  const xrefStart = cursor;
  const totalObjects = encryptObjNum + 1;
  let xrefStr = `xref\n0 ${totalObjects}\n0000000000 65535 f \n`;
  for (let i = 1; i < totalObjects; i++) {
    const entry = offsets.get(i);
    if (entry) {
      xrefStr += `${String(entry.offset).padStart(10, '0')} ${String(entry.gen).padStart(5, '0')} n \n`;
    } else {
      xrefStr += `0000000000 00000 f \n`;
    }
  }

  const docIdHex = toHex(docId);
  const infoLine = infoMatch ? `/Info ${infoMatch[1]}\n` : '';
  const trailerStr =
    `${xrefStr}trailer\n<<\n/Size ${totalObjects}\n/Root ${rootMatch[1]}\n${infoLine}/Encrypt ${encryptObjNum} 0 R\n/ID [<${docIdHex}> <${docIdHex}>]\n>>\nstartxref\n${xrefStart}\n%%EOF\n`;

  chunks.push(enc.encode(trailerStr));

  const totalBytes = chunks.reduce((acc, c) => acc + c.length, 0);
  const output = new Uint8Array(totalBytes);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  return output;
}
