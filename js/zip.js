// ZIP simples (sem compressão): SRT + plano, e o .zip final com todos os criativos (C1.mp4, C2.mp4…).
// Vídeos entram como Blob/File sem serem copiados: o CRC é lido em pedaços e o .zip final só referencia os vídeos,
// então dá para juntar dezenas de MP4 sem estourar a memória.
const T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crcMais(c, u8) { for (let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return c; }
const PEDACO = 8 << 20;
async function crcDe(data) {
  let c = 0xFFFFFFFF;
  if (data instanceof Blob) for (let o = 0; o < data.size; o += PEDACO) c = crcMais(c, new Uint8Array(await data.slice(o, o + PEDACO).arrayBuffer()));
  else c = crcMais(c, data);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
// no máximo ~3,9 GB por .zip (o formato simples não passa de 4 GB): acima disso, sai em partes
export const LIMITE_ZIP = 3.9e9;

export async function makeZip(files, onProg) { // [{name, data: string|Uint8Array|Blob}]
  const enc = new TextEncoder(); const parts = []; const central = []; let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const size = data instanceof Blob ? data.size : data.length;
    const name = enc.encode(f.name); const crc = await crcDe(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dosTime, true); lh.setUint16(12, dosDate, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, size, true); lh.setUint32(22, size, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, dosTime, true); ch.setUint16(14, dosDate, true); ch.setUint32(16, crc, true); ch.setUint32(20, size, true); ch.setUint32(24, size, true);
    ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + size;
    if (onProg) onProg((i + 1) / files.length);
  }
  const csize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, csize, true); end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}
// divide a lista em grupos que cabem num .zip cada
export function emPartes(files) {
  const grupos = [[]]; let soma = 0;
  for (const f of files) {
    const t = (f.data instanceof Blob ? f.data.size : f.data.length) + 100;
    if (soma + t > LIMITE_ZIP && grupos[grupos.length - 1].length) { grupos.push([]); soma = 0; }
    grupos[grupos.length - 1].push(f); soma += t;
  }
  return grupos;
}
