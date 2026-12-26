// v99: as músicas do produto, guardadas por público (feminino / masculino) neste computador.
// Aceita os arquivos soltos ou um .zip com as pastas Masculino e Feminino (lido em pedaços, sem abrir o .zip inteiro na
// memória). De cada MP3 fica só o começo (90 s, sem a capa): um criativo tem ~30 s, e a música inteira ocupava ~50 MB de
// memória aberta em cada vídeo gerado.
export const SEGUNDOS = 90;
const EXT = /\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i;
// 'H' = masculino, 'M' = feminino, '' = não diz (vale para os dois até a pessoa escolher)
export function publicoDoCaminho(p) { const s = String(p || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return /(^|\/|\b)(masc\w*|homem|homens|men)\b/.test(s) ? 'H' : /(^|\/|\b)(fem\w*|mulher(es)?|women)\b/.test(s) ? 'M' : ''; }

const u16 = (d, o) => d.getUint16(o, true), u32 = (d, o) => d.getUint32(o, true);
// lista e lê um .zip direto do arquivo (diretório central no fim; cada item só quando é a vez dele)
export async function abrirZip(file) {
  const fim = Math.min(file.size, 65557 + 22), cauda = new DataView(await file.slice(file.size - fim).arrayBuffer());
  let e = -1; for (let i = cauda.byteLength - 22; i >= 0; i--) if (u32(cauda, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('este .zip não abriu');
  const n = u16(cauda, e + 10), tam = u32(cauda, e + 12), ini = u32(cauda, e + 16), dir = new DataView(await file.slice(ini, ini + tam).arrayBuffer()), out = [];
  for (let i = 0, o = 0; i < n && o + 46 <= dir.byteLength; i++) {
    if (u32(dir, o) !== 0x02014b50) break;
    const met = u16(dir, o + 10), comp = u32(dir, o + 20), cru = u32(dir, o + 24), ln = u16(dir, o + 28), lx = u16(dir, o + 30), lc = u16(dir, o + 32), pos = u32(dir, o + 42);
    // o Finder do Mac grava os nomes em UTF-8 sem avisar no arquivo
    const nome = new TextDecoder('utf-8').decode(new Uint8Array(dir.buffer, dir.byteOffset + o + 46, ln)).normalize('NFC'); o += 46 + ln + lx + lc;
    if (nome.endsWith('/') || /(^|\/)(__MACOSX\/|\.)/.test(nome)) continue;
    out.push({ nome, tamanho: cru, ler: async () => {
      const h = new DataView(await file.slice(pos, pos + 30).arrayBuffer()), a = pos + 30 + u16(h, 26) + u16(h, 28), blob = file.slice(a, a + comp);
      if (met === 0) return new Uint8Array(await blob.arrayBuffer());
      if (met === 8) return new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      throw new Error('compactação não suportada');
    } });
  }
  return out;
}
// começo do MP3 (seg segundos), sem a etiqueta ID3 (a capa do álbum chega a 1 MB). Outro formato: devolve como veio
const BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], FR = [44100, 48000, 32000];
export function cortarMp3(b, seg = SEGUNDOS) {
  let i = 0; if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) i = 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127));
  const quadro = o => { if (o + 4 > b.length || b[o] !== 0xFF || (b[o + 1] & 0xE0) !== 0xE0) return null; const v = (b[o + 1] >> 3) & 3, l = (b[o + 1] >> 1) & 3, br = b[o + 2] >> 4, fr = (b[o + 2] >> 2) & 3; if (v === 1 || l !== 1 || br === 0 || br === 15 || fr === 3) return null;
    const hz = FR[fr] >> (v === 3 ? 0 : v === 2 ? 1 : 2), kb = (v === 3 ? BR1 : BR2)[br], am = v === 3 ? 1152 : 576; return { t: Math.floor(am / 8 * kb * 1000 / hz) + ((b[o + 2] >> 1) & 1), s: am / hz }; };
  while (i < b.length && i < 1 << 22) { const q = quadro(i); if (q && quadro(i + q.t)) break; i++; } // acha o 1º quadro de verdade
  let o = i, s = 0, n = 0; for (;;) { const q = quadro(o); if (!q || o + q.t > b.length) break; o += q.t; s += q.s; n++; if (s >= seg) break; }
  return n > 40 ? { bytes: b.slice(i, o), seg: s } : null;
}
// a mesma música com nomes um pouco diferentes ("SnapSave.io - Pense em mim (128 kbps)" = "Pense em mim")
export const chaveMusica = n => nomeLimpo(n).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\.[a-z0-9]{2,4}$/, '').replace(/snapsave\.io|\(?\d+ ?kbps\)?|\((official|music) video\)|\(lyrics\)|\(video clipe\) oficial/g, '').replace(/[^a-z0-9]+/g, '').slice(0, 40);
export const nomeLimpo = n => String(n || '').split('/').pop().normalize('NFC');
// arquivos escolhidos (áudios e/ou .zip) → um por vez: { nome, publico, blob, seg }
export async function* lerMusicas(files, publicoAtual = '') {
  const um = (nome, bytes, tipo, caminho) => { const c = /\.mp3$/i.test(nome) || (bytes[0] === 0x49 && bytes[1] === 0x44) ? cortarMp3(bytes) : null; return { nome: nomeLimpo(nome), publico: publicoDoCaminho(caminho) || publicoAtual || '', blob: new Blob([c ? c.bytes : bytes], { type: c ? 'audio/mpeg' : tipo || 'audio/mpeg' }), seg: c ? c.seg : 0 }; };
  for (const f of files) {
    if (/\.zip$/i.test(f.name) || /zip/.test(f.type || '')) { for (const it of await abrirZip(f)) if (EXT.test(it.nome)) yield um(it.nome, await it.ler(), '', it.nome.includes('/') ? it.nome.slice(0, it.nome.lastIndexOf('/')) : ''); }
    else if (/^audio\//.test(f.type || '') || EXT.test(f.name)) yield um(f.name, new Uint8Array(await f.arrayBuffer()), f.type, (f.webkitRelativePath || '').split('/').slice(0, -1).join('/'));
  }
}
