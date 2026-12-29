// Leitor de takes para a gravação (v97): lê do arquivo só o pedaço do take e decodifica com o WebCodecs, sem tocar o
// vídeo em tempo real. A gravação anda na velocidade do computador (não na do vídeo), cada quadro sai no instante
// exato e não depende de a janela estar visível. O que o WebCodecs não abrir volta para o jeito antigo (render.js).
import { createFile, DataStream, Endianness } from '../vendor/mp4box.min.mjs';

const naoDa = (m) => { const e = new Error(m); e.naoSuporta = true; return e; };
const abertos = new WeakMap(); // arquivo → Promise com o índice dos quadros (null = este vídeo vai pelo jeito antigo)

// só o cabeçalho (ftyp + moov): o arquivo inteiro nunca entra na memória
export async function cabecalho(file) {
  let p = 0, ftyp = null, moov = null;
  for (let i = 0; i < 200 && p + 8 <= file.size && !(ftyp && moov); i++) {
    const h = new DataView(await file.slice(p, Math.min(file.size, p + 16)).arrayBuffer());
    let tam = h.getUint32(0); const tipo = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
    if (tam === 1 && h.byteLength >= 16) tam = Number(h.getBigUint64(8)); else if (tam === 0) tam = file.size - p;
    if (tam < 8) throw naoDa('Arquivo fora do formato MP4/MOV');
    if (tipo === 'ftyp') ftyp = await file.slice(p, p + tam).arrayBuffer();
    if (tipo === 'moov') { if (tam > 80e6) throw naoDa('Índice grande demais'); moov = await file.slice(p, p + tam).arrayBuffer(); }
    p += tam;
  }
  if (!moov) throw naoDa('Sem índice de quadros');
  const a = ftyp ? new Uint8Array(ftyp) : new Uint8Array(0), b = new Uint8Array(moov), u = new Uint8Array(a.length + b.length);
  u.set(a, 0); u.set(b, a.length); return u.buffer;
}
function descricao(mp4, id) {
  for (const en of mp4.getTrackById(id).mdia.minf.stbl.stsd.entries) {
    const box = en.avcC || en.hvcC || en.vpcC || en.av1C;
    if (box) { const s = new DataStream(undefined, 0, Endianness.BIG_ENDIAN); box.write(s); return new Uint8Array(s.buffer, 8); }
  }
  return undefined;
}
async function abrirArquivo(file) {
  if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined') throw naoDa('Sem WebCodecs');
  const buf = await cabecalho(file), mp4 = createFile(); let info = null, falha = '';
  mp4.onReady = (i) => { info = i; }; mp4.onError = (m) => { falha = String(m); };
  buf.fileStart = 0; mp4.appendBuffer(buf); mp4.flush();
  const tr = info && info.videoTracks && info.videoTracks[0]; if (!tr) throw naoDa(falha || 'Sem faixa de vídeo');
  const amostras = mp4.getTrackSamplesInfo(tr.id) || []; if (!amostras.length) throw naoDa('Sem quadros no índice');
  const cfg = { codec: tr.codec, codedWidth: tr.video.width, codedHeight: tr.video.height, description: descricao(mp4, tr.id) };
  const sup = await VideoDecoder.isConfigSupported(cfg).catch(() => ({ supported: false })); if (!sup.supported) throw naoDa('Codec ' + tr.codec);
  // o mesmo zero da separação de takes (lista de edição), para os tempos do plano baterem
  let t0 = null; try { const en = (mp4.getTrackById(tr.id).edts?.elst?.entries || []).find(x => x.media_time >= 0); if (en) t0 = en.media_time / tr.timescale; } catch {}
  if (t0 === null) { let m = Infinity; for (const s of amostras) m = Math.min(m, s.cts); t0 = m / tr.timescale; }
  const M = tr.matrix || [65536, 0, 0, 0, 65536, 0], rot = ((Math.round(Math.atan2(M[1], M[0]) * 180 / Math.PI) % 360) + 360) % 360;
  if (rot % 90) throw naoDa('Rotação fora do comum');
  const q = amostras.map(s => ({ o: s.offset, n: s.size, k: !!s.is_sync, t: s.cts / s.timescale - t0, d: s.duration / s.timescale }));
  if (!q[0].k) throw naoDa('Sem quadro-chave no começo');
  return { file, cfg, rot, q };
}
export function fonteRapida(file) {
  if (!file) return Promise.resolve(null);
  if (!abertos.has(file)) abertos.set(file, abrirArquivo(file).catch(e => { console.info('gravação pelo jeito antigo:', file.name, e && e.message || e); return null; }));
  return abertos.get(file);
}
export function semRapido(file) { abertos.set(file, Promise.resolve(null)); } // este vídeo deu problema: segue pelo jeito antigo

const FILA = 6; // quadros prontos à espera (a placa de vídeo tem poucos lugares)
// Quadros de um take, em ordem: quadro(i) devolve a imagem do instante ini + i/fps, pronta para o drawImage, com
// videoWidth, videoHeight e currentTime como um <video>. O quadro vale até o próximo pedido.
export async function abrirTake(fonte, ini, n, fps) {
  const { file, cfg, rot, q } = fonte, meio = 0.5 / fps, fim = ini + n / fps;
  let a = 0; for (let i = 0; i < q.length; i++) if (q[i].k && q[i].t <= ini + 1e-4) a = i;
  let b = a; for (let i = a; i < q.length; i++) if (q[i].t < fim + 1e-4) b = i;
  let o0 = Infinity, o1 = 0; for (let i = a; i <= b; i++) { o0 = Math.min(o0, q[i].o); o1 = Math.max(o1, q[i].o + q[i].n); }
  const junto = o1 - o0 < 120e6 ? new Uint8Array(await file.slice(o0, o1).arrayBuffer()) : null; // take longo demais: lê quadro a quadro
  if (junto && junto.length < o1 - o0) throw naoDa('Arquivo incompleto');
  const fila = []; let erro = null, acabou = false, fechado = false, p = a, pondo = false, atual = null, tela = null, acorda = null;
  const acordar = () => { if (acorda) { const f = acorda; acorda = null; f(); } };
  const dec = new VideoDecoder({
    output: (fr) => {
      const t = fr.timestamp / 1e6;
      if (fechado || t < ini - meio - 1e-4) { fr.close(); acordar(); return; } // só serve para chegar até o take
      fila.push({ fr, t }); acordar();
    },
    error: (e) => { erro = erro || e; acordar(); },
  });
  dec.addEventListener('dequeue', acordar);
  dec.configure(cfg);
  const alimentar = async () => {
    if (pondo) return; pondo = true;
    try {
      while (!erro && !fechado && p <= b && dec.decodeQueueSize < 10 && fila.length < FILA) {
        const s = q[p++], data = junto ? junto.subarray(s.o - o0, s.o - o0 + s.n) : new Uint8Array(await file.slice(s.o, s.o + s.n).arrayBuffer());
        if (fechado) return;
        dec.decode(new EncodedVideoChunk({ type: s.k ? 'key' : 'delta', timestamp: Math.round(s.t * 1e6), duration: Math.round(s.d * 1e6), data }));
      }
      if (p > b && !erro && !fechado) { p = b + 1; if (!alimentar.fim) { alimentar.fim = true; dec.flush().then(() => { acabou = true; acordar(); }, (e) => { erro = erro || e; acordar(); }); } }
    } catch (e) { erro = erro || e; acordar(); } finally { pondo = false; }
  };
  const espiar = async () => {
    for (;;) {
      if (erro) throw erro;
      if (fila.length) return fila[0];
      if (acabou) return null;
      alimentar();
      if (fila.length || acabou || erro) continue;
      await new Promise((res, rej) => { const t = setTimeout(() => { acorda = null; rej(new Error('o decodificador parou')); }, 8000); acorda = () => { clearTimeout(t); res(); }; });
    }
  };
  const mostrar = (x) => { // o quadro escolhido vira a imagem do take
    const fr = x.fr, tf = fr.colorSpace && fr.colorSpace.transfer; if (tf === 'pq' || tf === 'hlg') { fr.close(); throw naoDa('Vídeo HDR'); } // o <video> converte o HDR melhor
    if (atual && atual.close) atual.close();
    if (!rot) { fr.videoWidth = fr.displayWidth; fr.videoHeight = fr.displayHeight; fr.currentTime = x.t; atual = fr; return; }
    const w = fr.displayWidth, h = fr.displayHeight, W = rot % 180 ? h : w, H = rot % 180 ? w : h;
    if (!tela) tela = new OffscreenCanvas(W, H); const g = tela.getContext('2d', { alpha: false });
    g.save(); g.translate(W / 2, H / 2); g.rotate(rot * Math.PI / 180); g.drawImage(fr, -w / 2, -h / 2, w, h); g.restore(); fr.close();
    tela.videoWidth = W; tela.videoHeight = H; tela.currentTime = x.t; atual = tela;
  };
  return {
    async quadro(i) {
      const t = ini + i / fps;
      for (;;) {
        const f = await espiar(); if (!f) break;
        if (atual && (f.t > t + meio || f.t >= fim - 1e-3)) break; // é do futuro (ou já depois do fim do take)
        fila.shift(); mostrar(f);
      }
      alimentar();
      if (!atual) throw new Error('sem quadro neste ponto do vídeo');
      return atual;
    },
    fechar() {
      if (fechado) return; fechado = true; for (const f of fila) try { f.fr.close(); } catch {} fila.length = 0;
      if (atual && atual.close) try { atual.close(); } catch {} atual = null; try { if (dec.state !== 'closed') dec.close(); } catch {}
    },
  };
}
