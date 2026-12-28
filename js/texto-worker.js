// Worker que ACHA TEXTO QUEIMADO nos quadros (letreiro chinês, legenda, etiqueta do vídeo do fornecedor).
// Recebe quadros 320×576 (9:16) e devolve as caixas de texto de cada um, em frações do quadro. Quem decide o que é
// letreiro fixo (e o que é só a logo bordada na peça, que mexe junto com a pessoa) é o js/textos.js.
import { AutoModel, Tensor, env } from '../vendor/transformers.min.js';
import { criarDetector } from './texto-modelo.js?v=101';

const LW = 320, LH = 576, D = criarDetector(env, AutoModel, Tensor);
const tela = new OffscreenCanvas(LW, LH), g = tela.getContext('2d', { willReadFrequently: true });
async function detectar(q) { // q.bmp (imagem pronta) ou q.blob (JPEG, ocupa ~25× menos memória na fila)
  const im = q.bmp || await createImageBitmap(q.blob); g.drawImage(im, 0, 0, LW, LH); if (!q.bmp) im.close();
  return D.detectarPixels(g.getImageData(0, 0, LW, LH).data);
}

self.onmessage = async (e) => {
  const { cmd, id } = e.data;
  try {
    if (cmd === 'load') { await D.load(); self.postMessage({ type: 'ok', id }); return; }
    if (cmd === 'detectar') {
      const res = [];
      for (const q of e.data.quadros) { try { res.push({ t: q.t, caixas: await detectar(q) }); } finally { try { q.bmp && q.bmp.close(); } catch {} } }
      self.postMessage({ type: 'ok', id, res });
    }
  } catch (err) {
    for (const q of (e.data.quadros || [])) { try { q.bmp && q.bmp.close(); } catch {} }
    self.postMessage({ type: 'error', id, message: String(err && err.message || err) });
  }
};
