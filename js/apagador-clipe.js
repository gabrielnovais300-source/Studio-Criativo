// v101: um take já sem a escrita, como arquivo de vídeo (MP4) — é o que a timeline recebe no lugar do vídeo cru quando o
// trecho tinha legenda ou letreiro queimado. Mesmo tamanho do vídeo cru, sem recorte; começa no ponto de entrada do take.
import { Muxer, ArrayBufferTarget } from '../vendor/mp4-muxer.mjs';
import { fonteRapida, abrirTake } from './leitor.js?v=105';
import { remendosDoTake } from './apagador.js?v=114';
import { colarRemendos } from './remendo.js?v=101';

export async function clipeLimpo(x, nome = 'take', fps = 30) {
  const R = await remendosDoTake(x); if (!R) return null; // não havia escrita de verdade: serve o vídeo cru
  const fonte = await fonteRapida(x.vid.file); if (!fonte) { R.fechar(); throw new Error('o vídeo não abre direto do arquivo'); }
  const n = Math.max(1, Math.ceil((x.b - x.a) * fps - 1e-6)), L = await abrirTake(fonte, x.a, n, fps); let enc = null;
  try {
    const p = await L.quadro(0), W = p.videoWidth - p.videoWidth % 2, H = p.videoHeight - p.videoHeight % 2, c = new OffscreenCanvas(W, H), g = c.getContext('2d', { alpha: false });
    let cfg = null; for (const codec of ['avc1.640033', 'avc1.640028', 'avc1.4d0028']) { const t = { codec, width: W, height: H, bitrate: Math.min(40e6, W * H * fps * 0.25), framerate: fps, latencyMode: 'quality', avc: { format: 'avc' } }; if ((await VideoEncoder.isConfigSupported(t).catch(() => ({}))).supported) { cfg = t; break; } } if (!cfg) throw new Error('sem codificador');
    const alvo = new ArrayBufferTarget(), mux = new Muxer({ target: alvo, fastStart: 'in-memory', video: { codec: 'avc', width: W, height: H, frameRate: fps } }); let erro = null;
    enc = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: e => { erro = e; } }); enc.configure(cfg);
    for (let i = 0; i < n; i++) {
      const im = await L.quadro(i); g.drawImage(im, 0, 0, im.videoWidth, im.videoHeight); colarRemendos(g, R.em(im.currentTime), im.videoWidth, im.videoHeight, 0, 0, 1, 1);
      const f = new VideoFrame(c, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(f, { keyFrame: i % 15 === 0 }); f.close(); if (erro) throw erro;
      while (enc.encodeQueueSize > 8) await new Promise(r => setTimeout(r, 4));
    }
    await enc.flush(); if (erro) throw erro; mux.finalize(); return { file: new File([alvo.buffer], nome + '.mp4', { type: 'video/mp4' }), w: W, h: H, dur: n / fps };
  } finally { L.fechar(); R.fechar(); try { if (enc && enc.state !== 'closed') enc.close(); } catch {} }
}
