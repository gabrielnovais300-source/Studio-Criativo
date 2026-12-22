// Separação de takes fora da página: lê o MP4/MOV (mp4box) e decodifica TODOS os quadros com o WebCodecs
// dentro deste worker. Não depende de a aba estar visível (tocar o vídeo ou requestVideoFrameCallback
// param quando a aba fica em segundo plano ou a janela é minimizada) e não pula quadro nenhum.
import { createFile, DataStream, Endianness } from '../vendor/mp4box.min.mjs';
import { SW, SH, THUMB_W, THUMB_H, coverRect, amostra } from './quadro.js?v=86';
const OCR_W = 320, OCR_H = 576, OCR_PASSO = 1.0;

self.onmessage = async (e) => {
  const { id, file, ocr = true } = e.data;
  try {
    const r = await analisar(file, p => self.postMessage({ id, prog: p }), ocr);
    self.postMessage({ id, ok: true, r }, (r.ocr || []).map(q => q.bmp));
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

async function analisar(file, onProg, comOcr = true) {
  if (typeof VideoDecoder === 'undefined' || typeof OffscreenCanvas === 'undefined') throw naoSuporta('Sem WebCodecs');
  const buf = await file.arrayBuffer();
  const { mp4, info, amostras } = await demux(buf);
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

  const small = new OffscreenCanvas(SW, SH), sctx = small.getContext('2d', { willReadFrequently: true });
  const th = new OffscreenCanvas(THUMB_W, THUMB_H), tctx = th.getContext('2d');
  // 1 quadro por segundo, maior (320×576), para o detector de texto queimado (js/textos.js)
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

  const samples = [], thumbs = [], pend = [], ocr = [];
  let prevGy = null, nextThumb = 0, nextOcr = 0, erro = null, n = 0;
  const total = amostras.length;
  const dec = new VideoDecoder({
    output: (fr) => {
      try {
        const t = Math.max(0, fr.timestamp / 1e6 - t0);
        desenhar(sctx, fr, SW, SH);
        const d = sctx.getImageData(0, 0, SW, SH).data;
        const am = amostra(t, d, prevGy); prevGy = am.gy; samples.push(am.s);
        if (t >= nextThumb) {
          desenhar(tctx, fr, THUMB_W, THUMB_H);
          const p = th.convertToBlob({ type: 'image/jpeg', quality: 0.72 }).then(b => thumbs.push({ t, url: paraDataURL(b) }));
          pend.push(p); nextThumb = t + 0.5;
        }
        if (comOcr && t >= nextOcr && ocr.length < 400) { desenhar(octx, fr, OCR_W, OCR_H); ocr.push({ t, bmp: oc.transferToImageBitmap() }); nextOcr = t + OCR_PASSO; }
      } catch (err) { erro = erro || err; }
      finally { fr.close(); }
      if (++n % 15 === 0) onProg(Math.min(0.99, n / total));
    },
    error: (err) => { erro = erro || err; },
  });
  dec.configure(cfg);
  for (const s of amostras) {
    if (erro) break;
    dec.decode(new EncodedVideoChunk({ type: s.is_sync ? 'key' : 'delta', timestamp: Math.round(1e6 * s.cts / s.timescale), duration: Math.round(1e6 * s.duration / s.timescale), data: s.data }));
    s.data = null; // libera a memória do quadro comprimido
    while (dec.decodeQueueSize > 24 && !erro) await new Promise(r => dec.addEventListener('dequeue', r, { once: true }));
  }
  if (!erro) await dec.flush().catch(err => { erro = erro || err; });
  try { dec.close(); } catch {}
  await Promise.all(pend);
  if (erro) { for (const q of ocr) try { q.bmp.close(); } catch {} throw erro; }
  if (samples.length < 5) { for (const q of ocr) try { q.bmp.close(); } catch {} throw new Error('Não consegui ler os quadros deste vídeo.'); }
  samples.sort((a, b) => a.t - b.t); thumbs.sort((a, b) => a.t - b.t); ocr.sort((a, b) => a.t - b.t);
  onProg(1);
  return { samples, thumbs, ocr, duration: dur, width: largura, height: altura };
}
