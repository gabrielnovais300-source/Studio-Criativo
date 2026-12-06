// Prévia sem engasgar nos cortes: enquanto toca (ou com a agulha parada perto de um corte), os próximos clipes
// de vídeo já ficam com o elemento criado e parado no primeiro quadro. Sem isso, a cada corte o navegador ainda
// estaria abrindo o vídeo e a prévia mostraria a miniatura borrada por alguns quadros.
import { trackClips, srcTime } from '../core/model.js';
import { runtime, videoFor } from '../engine/media.js';

const ADIANTE = 2.5;   // segundos à frente da agulha
const MAXIMO = 3;      // clipes aquecidos por vez
/** Contagem para conferência: quadros da prévia em que o vídeo ainda não estava pronto. */
export const previa = { quadros: 0, semVideo: 0, miniatura: 0 };

export function aquecer(project, t) {
  let n = 0;
  for (const tr of project.tracks) {
    if (tr.kind === 'audio' || tr.hidden) continue;
    for (const c of trackClips(project, tr.id)) {
      if (c.start <= t) continue;
      if (c.start > t + ADIANTE || n >= MAXIMO) break;
      if (c.type !== 'video' || c.enabled === false) continue;
      const a = project.assets[c.assetId], r = a && runtime(a.id); if (!r || !r.url) continue;
      const v = videoFor(c.id, a); if (!v) continue;
      n++;
      const st = Math.max(0, srcTime(c, 0));
      if (v.paused && !v.seeking && Math.abs(v.currentTime - st) > 0.03) { v.currentTime = st; continue; }
      // já está parado no primeiro quadro: guarda uma cópia dele. Se na hora do corte o navegador ainda estiver
      // começando a tocar, a prévia mostra esse quadro (o certo) em vez da miniatura borrada.
      if (v.paused && !v.seeking && v.readyState >= 2 && v.videoWidth && !(v._aq && Math.abs(v._aq.st - st) < 0.03)) {
        const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        const cv = (v._aq && v._aq.c) || document.createElement('canvas');
        cv.width = Math.max(2, Math.round(v.videoWidth * k)); cv.height = Math.max(2, Math.round(v.videoHeight * k));
        cv.getContext('2d', { alpha: false }).drawImage(v, 0, 0, cv.width, cv.height);
        v._aq = { c: cv, st };
      }
    }
  }
}
