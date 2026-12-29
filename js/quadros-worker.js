// Separação de takes fora da página: lê o MP4/MOV (mp4box) e decodifica TODOS os quadros com o WebCodecs
// dentro deste worker. Não depende de a aba estar visível (tocar o vídeo ou requestVideoFrameCallback
// param quando a aba fica em segundo plano ou a janela é minimizada) e não pula quadro nenhum.
import { createFile, DataStream, Endianness } from '../vendor/mp4box.min.mjs';
import { cabecalho } from './leitor.js?v=105';
import { SW, SH, THUMB_W, THUMB_H, coverRect, amostra } from './quadro.js?v=86';
import { Cortes, Fusoes, paraYuv, juntarCortes, CW, CH } from './cortes.js?v=104';
const OCR_W = 320, OCR_H = 576, OCR_PASSO = 0.5, QUADRO_PASSO = 0.25;

self.onmessage = async (e) => {
  const { id, file, ocr = true } = e.data;
  try {
    const r = await analisar(file, p => self.postMessage({ id, prog: p }), ocr);
    self.postMessage({ id, ok: true, r });
  } catch (err) {
    self.postMessage({ id, ok: false, err: String(err && err.message || err), naoSuporta: !!(err && err.naoSuporta) });
  }
};

const naoSuporta = (m) => { const e = new Error(m); e.naoSuporta = true; return e; };

function demux(buf) {
  return new Promise((res, rej) => {
    const mp4 = createFile();
    let info = null; const amostras = [];
    mp4.onError = (m) => rej(naoSuporta('Contêiner não lido: ' + m));
    mp4.onReady = (i) => {
      info = i;
      const tr = i.videoTracks && i.videoTracks[0];
      if (!tr) { rej(naoSuporta('Sem faixa de vídeo')); return; }
      mp4.setExtractionOptions(tr.id, null, { nbSamples: 1e9 });
      mp4.start();
    };
    mp4.onSamples = (_id, _u, ss) => { for (const s of ss) amostras.push(s); };
    buf.fileStart = 0;
    mp4.appendBuffer(buf);
    mp4.flush();
    if (!info) { rej(naoSuporta('Não é MP4/MOV')); return; }
    res({ mp4, info, amostras });
  });
}

function descricao(mp4, trackId) {
  const trak = mp4.getTrackById(trackId);
  for (const en of trak.mdia.minf.stbl.stsd.entries) {
    const box = en.avcC || en.hvcC || en.vpcC || en.av1C;
    if (box) { const s = new DataStream(undefined, 0, Endianness.BIG_ENDIAN); box.write(s); return new Uint8Array(s.buffer, 8); }
  }
  return undefined;
}

// início da linha do tempo (lista de edição), para os tempos baterem com o <video> do navegador
function inicioMidia(mp4, tr, amostras) {
  try {
    const el = mp4.getTrackById(tr.id).edts?.elst?.entries || [];
    const ent = el.find(x => x.media_time >= 0);
    if (ent) return ent.media_time / tr.timescale;
  } catch {}
  let m = Infinity; for (const s of amostras) m = Math.min(m, s.cts); return isFinite(m) ? m / tr.timescale : 0;
}

const paraDataURL = (blob) => new FileReaderSync().readAsDataURL(blob);

// v105: só o índice do vídeo entra na memória; os quadros comprimidos são lidos do disco aos poucos (até 6 MB por vez). Antes o arquivo
// inteiro ficava na memória duas vezes: um vídeo cru de 300 MB ocupava 600 MB enquanto era separado
const JANELA = 6e6;
async function indice(file) {
  try {
    const buf = await cabecalho(file), mp4 = createFile(); let info = null; mp4.onReady = (i) => { info = i; }; buf.fileStart = 0; mp4.appendBuffer(buf); mp4.flush();
    const tr = info && info.videoTracks && info.videoTracks[0], L = tr && mp4.getTrackSamplesInfo(tr.id); if (!L || !L.length || L.some(s => !(s.size > 0) || s.offset + s.size > file.size)) throw new Error('índice incompleto');
    let a = 0, b = -1, bytes = null; // [a, b] = amostras que estão no pedaço lido
    const ler = async (i) => {
      if (i < a || i > b) { let o0 = L[i].offset, o1 = o0 + L[i].size, k = i; while (k + 1 < L.length) { const n0 = Math.min(o0, L[k + 1].offset), n1 = Math.max(o1, L[k + 1].offset + L[k + 1].size); if (n1 - n0 > JANELA) break; o0 = n0; o1 = n1; k++; } bytes = null; bytes = { o: o0, u: new Uint8Array(await file.slice(o0, o1).arrayBuffer()) }; a = i; b = k; }
      return bytes.u.subarray(L[i].offset - bytes.o, L[i].offset - bytes.o + L[i].size);
    };
    return { mp4, info, amostras: L, ler };
  } catch (e) { // vídeo em fragmentos ou fora do comum: do jeito antigo, com o arquivo inteiro
    const d = await demux(await file.arrayBuffer()); return { ...d, ler: async (i) => { const s = d.amostras[i], u = s.data; s.data = null; return u; } };
  }
}

async function analisar(file, onProg, comOcr = true) {
  if (typeof VideoDecoder === 'undefined' || typeof OffscreenCanvas === 'undefined') throw naoSuporta('Sem WebCodecs');
  const { mp4, info, amostras, ler } = await indice(file);
  const tr = info.videoTracks[0];
  if (!amostras.length) throw naoSuporta('Sem quadros');
  const cfg = { codec: tr.codec, codedWidth: tr.video.width, codedHeight: tr.video.height, description: descricao(mp4, tr.id), optimizeForLatency: false };
  const sup = await VideoDecoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
  if (!sup.supported) throw naoSuporta('Codec ' + tr.codec + ' não decodificável aqui');

  // rotação do contêiner (vídeo de celular gravado "deitado" com matriz de 90°)
  const M = tr.matrix || [65536, 0, 0, 0, 65536, 0];
  const ang = Math.round(Math.atan2(M[1], M[0]) * 180 / Math.PI);
  const rot = ((ang % 360) + 360) % 360; // 0, 90, 180, 270
  const t0 = inicioMidia(mp4, tr, amostras);
  const dur = (tr.duration && tr.timescale ? tr.duration / tr.timescale : 0) || (info.duration / info.timescale);
  const largura = rot % 180 ? tr.video.height : tr.video.width, altura = rot % 180 ? tr.video.width : tr.video.height;

  // v104: o quadro sai do vídeo UMA vez, em 216×384, e as medidas (54×96), os cortes (72×128) e a miniatura saem dessa cópia. Tirar
  // do quadro inteiro para cada uma custava 5 ms por vez num vídeo Full HD
  const MW = 216, MH = 384, mc = new OffscreenCanvas(MW, MH), mctx = mc.getContext('2d', { willReadFrequently: true, alpha: false }); mctx.imageSmoothingQuality = 'medium';
  const pula = amostras.length / Math.max(0.1, dur) > 45; // 60 quadros por segundo: um sim, um não (os Douyin de 60 são de 30 com quadro repetido)
  const small = new OffscreenCanvas(SW, SH), sctx = small.getContext('2d', { willReadFrequently: true });
  const th = new OffscreenCanvas(THUMB_W, THUMB_H), tctx = th.getContext('2d');
  const cc = new OffscreenCanvas(CW, CH), cctx = cc.getContext('2d', { willReadFrequently: true, alpha: false }), cortes = new Cortes(), fusoes = new Fusoes(); // cortes e fusões, quadro a quadro
  // 4 quadros por segundo, maiores (320×576): a análise dos takes olha estes, sem abrir o vídeo de novo (v104: era a parte mais
  // demorada); 2 por segundo vão também para o detector de escrita (js/textos.js). Em JPEG: ocupam ~25× menos memória
  const oc = new OffscreenCanvas(OCR_W, OCR_H), octx = oc.getContext('2d');
  const desenhar = (g, fr, W, H) => {
    const fw = fr.displayWidth, fh = fr.displayHeight;
    const vw = rot % 180 ? fh : fw, vh = rot % 180 ? fw : fh;
    const [x, y, w, h] = coverRect(vw, vh, W, H);
    g.save();
    if (!rot) g.drawImage(fr, x, y, w, h);
    else {
      g.translate(x + w / 2, y + h / 2); g.rotate(rot * Math.PI / 180);
      const dw = rot % 180 ? h : w, dh = rot % 180 ? w : h;
      g.drawImage(fr, -dw / 2, -dh / 2, dw, dh);
    }
    g.restore();
  };

  const samples = [], thumbs = [], pend = [], ocr = [], quadros = [];
  let prevGy = null, nextThumb = 0, nextOcr = 0, nextQ = 0, erro = null, n = 0, ordem = 0;
  const total = amostras.length;
  const dec = new VideoDecoder({
    output: (fr) => {
      try {
        if (pula && ordem++ % 2) return;
        const t = Math.max(0, fr.timestamp / 1e6 - t0);
        desenhar(mctx, fr, MW, MH); sctx.drawImage(mc, 0, 0, SW, SH);
        const d = sctx.getImageData(0, 0, SW, SH).data;
        const am = amostra(t, d, prevGy); prevGy = am.gy; samples.push(am.s);
        if (t >= nextThumb) {
          tctx.drawImage(mc, 0, 0, THUMB_W, THUMB_H);
          const p = th.convertToBlob({ type: 'image/jpeg', quality: 0.72 }).then(b => thumbs.push({ t, url: paraDataURL(b) }));
          pend.push(p); nextThumb = t + 0.5;
        }
        cctx.drawImage(mc, 0, 0, CW, CH); const yuv = paraYuv(cctx.getImageData(0, 0, CW, CH).data); cortes.quadro(yuv); fusoes.quadro(yuv, t);
        if (t >= nextQ - 1e-3 && quadros.length < 4800) {
          const le = comOcr && t >= nextOcr - 1e-3 && ocr.length < 2400, q = { t, blob: null }; if (le) { ocr.push(q); nextOcr = Math.max(nextOcr + OCR_PASSO, t + OCR_PASSO * 0.6); }
          desenhar(octx, fr, OCR_W, OCR_H); quadros.push(q); pend.push(oc.convertToBlob({ type: 'image/jpeg', quality: 0.9 }).then(blob => { q.blob = blob; })); nextQ = Math.max(nextQ + QUADRO_PASSO, t + QUADRO_PASSO * 0.6);
        }
      } catch (err) { erro = erro || err; }
      finally { fr.close(); }
      if (++n % 15 === 0) onProg(Math.min(0.99, n / total));
    },
    error: (err) => { erro = erro || err; },
  });
  dec.configure(cfg);
  for (let i = 0; i < amostras.length; i++) {
    if (erro) break; const s = amostras[i], dados = await ler(i);
    dec.decode(new EncodedVideoChunk({ type: s.is_sync ? 'key' : 'delta', timestamp: Math.round(1e6 * s.cts / s.timescale), duration: Math.round(1e6 * s.duration / s.timescale), data: dados }));
    while (dec.decodeQueueSize > 12 && !erro) await new Promise(r => dec.addEventListener('dequeue', r, { once: true }));
  }
  if (!erro) await dec.flush().catch(err => { erro = erro || err; });
  try { dec.close(); } catch {}
  await Promise.all(pend);
  if (erro) throw erro;
  if (samples.length < 5) { throw new Error('Não consegui ler os quadros deste vídeo.'); }
  juntarCortes(samples, cortes, fusoes);
  samples.sort((a, b) => a.t - b.t); thumbs.sort((a, b) => a.t - b.t); ocr.sort((a, b) => a.t - b.t); quadros.sort((a, b) => a.t - b.t);
  onProg(1);
  return { samples, thumbs, ocr, quadros, duration: dur, width: largura, height: altura };
}
