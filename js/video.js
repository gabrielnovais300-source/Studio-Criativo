// Análise dos vídeos crus no navegador: acha cortes e transições internas, separa os planos
// contínuos ("shots") e guarda miniaturas. Equivale ao "detect_dry_cuts" do programa Python,
// mas sem PySceneDetect/YOLO e marcando os trechos instáveis (transições, borrões) para nunca usar.

import { SW, SH, BW, BH, THUMB_W, THUMB_H, coverRect, blockMeans, amostra } from './quadro.js?v=86';
import { Cortes, Fusoes, paraYuv, juntarCortes, CW, CH } from './cortes.js?v=104';
import { lendoQuadros, pesado } from './vez.js?v=105';
import { detectarTextos, PASSO, tratarTexto } from './textos.js?v=105';
// os quadros vão para o detector de texto em segundo plano (não seguram a separação do próximo vídeo)
function textosDe(ocr, shots) {
  if (!ocr || !ocr.length || !tratarTexto()) return null;
  return detectarTextos(ocr, shots).catch(e => { console.warn('detector de texto:', e && e.message || e); return null; });
}

function waitEvent(el, ev, timeoutMs = 20000) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => { cleanup(); rej(new Error('Tempo esgotado esperando ' + ev)); }, timeoutMs);
    const ok = () => { cleanup(); res(); };
    const bad = () => { cleanup(); rej(new Error('Não consegui ler o vídeo (formato não suportado?)')); };
    function cleanup() { clearTimeout(t); el.removeEventListener(ev, ok); el.removeEventListener('error', bad); }
    el.addEventListener(ev, ok, { once: true }); el.addEventListener('error', bad, { once: true });
  });
}

let stage = null;
export function videoStage() {
  if (!stage) {
    stage = document.createElement('div');
    stage.style.cssText = 'position:fixed;left:0;bottom:0;width:4px;height:4px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1';
    document.body.appendChild(stage);
  }
  return stage;
}

export async function openVideo(file) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.crossOrigin = 'anonymous';
  v.src = URL.createObjectURL(file);
  v.style.cssText = 'width:4px;height:4px';
  videoStage().appendChild(v);
  await waitEvent(v, 'loadedmetadata');
  if (v.readyState < 2) await waitEvent(v, 'loadeddata').catch(() => {});
  return v;
}

export async function seek(v, t) {
  t = Math.max(0, Math.min(t, (v.duration || 0) - 0.001));
  if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) return;
  const p = waitEvent(v, 'seeked', 15000);
  v.currentTime = t;
  await p;
}

function changeRatio(a, b) {
  let ch = 0; const n = a.length / 3;
  for (let i = 0; i < a.length; i += 3) {
    const d = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
    if (d > 10) ch++;
  }
  return ch / n;
}
// Percorre o vídeo tocando acelerado e lendo cada quadro apresentado.
async function sampleByPlayback(v, onProgress, rate = 2) {
  const small = document.createElement('canvas'); small.width = SW; small.height = SH;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  const th = document.createElement('canvas'); th.width = THUMB_W; th.height = THUMB_H;
  const tctx = th.getContext('2d', { willReadFrequently: true });
  const samples = []; const thumbs = []; let nextThumb = 0;
  // 2 quadros por segundo, maiores, para o detector de escrita (em JPEG, para não encher a memória)
  const oc = document.createElement('canvas'); oc.width = 320; oc.height = 576; const octx = oc.getContext('2d', { willReadFrequently: true });
  const ocrP = []; let nextOcr = 0; const comOcr = tratarTexto();
  const cc = document.createElement('canvas'); cc.width = CW; cc.height = CH; const cctx = cc.getContext('2d', { willReadFrequently: true }), cortes = new Cortes(), fusoes = new Fusoes();
  const dur = v.duration;
  await seek(v, 0);
  return await new Promise((resolve, reject) => {
    let finished = false, lastT = -1, stall = null;
    const finish = () => { if (finished) return; finished = true; clearInterval(stall); v.pause(); juntarCortes(samples, cortes, fusoes); Promise.all(ocrP).then(ocr => resolve({ samples, thumbs, ocr: ocr.filter(Boolean) })); };
    let fd = 1 / 30, gaps = [], prevGy = null;
    const grab = (mediaTime) => {
      if (mediaTime <= lastT + 1e-4) return;
      if (lastT >= 0) {
        // Com o navegador carregado (dois vídeos ao mesmo tempo, computador lento) ele pula quadros e um corte
        // curto pode passar entre duas amostras: mede o intervalo real e toca mais devagar até ver quase todos.
        const gp = mediaTime - lastT;
        if (gp > 0.008 && gp < fd) fd = gp; // menor intervalo visto = duração de um quadro
        gaps.push(gp); if (gaps.length > 15) gaps.shift();
        if (gaps.length === 15) {
          const med = gaps.slice().sort((x, y) => x - y)[7];
          if (med > fd * 2.2 && v.playbackRate > 1) { v.playbackRate = Math.max(1, v.playbackRate * 0.75); gaps = []; }
          else if (med <= fd * 1.25 && v.playbackRate < 2.5) { v.playbackRate = Math.min(2.5, v.playbackRate * 1.2); gaps = []; }
        }
      }
      lastT = mediaTime;
      const [x, y, w, h] = coverRect(v.videoWidth, v.videoHeight, SW, SH);
      sctx.drawImage(v, x, y, w, h);
      const d = sctx.getImageData(0, 0, SW, SH).data;
      const am = amostra(mediaTime, d, prevGy); prevGy = am.gy; samples.push(am.s);
      { const [cx, cy, cw, ch] = coverRect(v.videoWidth, v.videoHeight, CW, CH); cctx.drawImage(v, cx, cy, cw, ch); const yuv = paraYuv(cctx.getImageData(0, 0, CW, CH).data); cortes.quadro(yuv); fusoes.quadro(yuv, mediaTime); }
      if (mediaTime >= nextThumb) {
        const [tx, ty, tw, tht] = coverRect(v.videoWidth, v.videoHeight, THUMB_W, THUMB_H);
        tctx.drawImage(v, tx, ty, tw, tht);
        const t = mediaTime;
        thumbs.push({ t, url: th.toDataURL('image/jpeg', 0.72) });
        nextThumb = t + 0.5;
      }
      if (comOcr && mediaTime >= nextOcr && ocrP.length < 2400) {
        const [ox, oy, ow, oh] = coverRect(v.videoWidth, v.videoHeight, 320, 576);
        octx.drawImage(v, ox, oy, ow, oh); const t = mediaTime;
        ocrP.push(new Promise(r => oc.toBlob(blob => r(blob ? { t, blob } : null), 'image/jpeg', 0.9))); nextOcr = Math.max(nextOcr + PASSO, t + PASSO * 0.6);
      }
      onProgress && onProgress(Math.min(1, mediaTime / dur));
    };
    if ('requestVideoFrameCallback' in v) {
      const cb = (now, meta) => { if (finished) return; grab(meta.mediaTime); if (!v.ended) v.requestVideoFrameCallback(cb); };
      v.requestVideoFrameCallback(cb);
    } else {
      const loop = () => { if (finished) return; grab(v.currentTime); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    v.addEventListener('ended', finish, { once: true });
    let lastSeen = -1, still = 0;
    stall = setInterval(() => { // se o navegador travar a reprodução, termina com o que tem
      if (v.currentTime === lastSeen) { still++; if (still > 16) { if (v.currentTime > dur - 0.3) finish(); else { v.play().catch(() => {}); if (still > 40) finish(); } } }
      else { still = 0; lastSeen = v.currentTime; }
    }, 250);
    v.playbackRate = rate;
    v.play().catch(err => reject(new Error('O navegador não deixou tocar o vídeo para análise: ' + err.message)));
  });
}

// "impressão digital" do quadro (dHash 8×12 sobre a grade de médias): quadros quase iguais têm hash parecido
function dhash(b) {
  const nx = SW / BW, ny = SH / BH; let bits = '';
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx - 1; x++) {
    const k = (y * nx + x) * 3, l = k + 3;
    bits += (b[k] + b[k + 1] + b[k + 2]) > (b[l] + b[l + 1] + b[l + 2]) ? '1' : '0';
  }
  let hex = ''; for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4).padEnd(4, '0'), 2).toString(16);
  return hex;
}
export function hashDist(a, b) {
  if (!a || !b || a.length !== b.length) return 99; let d = 0;
  for (let i = 0; i < a.length; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { d += x & 1; x >>= 1; } }
  return d; // de 0 a 96
}
export const MOTIVOS = { transicao: 'transição ou corte', borrado: 'borrado', preto: 'tela preta', curto: 'curto demais (< 0,5 s)', parado: 'parado (foto ou congelado)' };

// o quanto o cenário mudou: só os blocos da borda (as 2 colunas de cada lado), que a pessoa e a peça quase não cobrem
const FUNDO_OUTRO = 0.62, RAMPA = 0.72, FUSAO_ANTES = 0.1;
function mudouFundo(a, b) {
  const nx = SW / BW, ny = SH / BH; let ch = 0, k = 0;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    if (x > 1 && x < nx - 2) continue;
    const i = (y * nx + x) * 3; k++;
    if ((Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3 > 14) ch++;
  }
  return ch / k;
}

// troca de cena sem corte seco (fusão, a cena nova entrando de lado ou por cima): o CENÁRIO estava parado, muda num
// degrau de até 0,4 s e fica parado de novo em outra imagem. Pessoa, peça ou câmera em movimento não fazem degrau
const DEGRAU = 0.55, PARADO = 0.25;
const trocouCenario = (perto, ta, tb) => { const A = perto(ta), B = perto(tb), A2 = perto(ta - 0.2), B2 = perto(tb + 0.2);
  const muda = mudouFundo(A.b, B.b); return muda >= DEGRAU && mudouFundo(A2.b, A.b) <= PARADO * muda / DEGRAU && mudouFundo(B.b, B2.b) <= PARADO * muda / DEGRAU; };

// v104: primeiro os cortes secos (js/cortes.js, quadro a quadro): cada cena entre dois cortes é olhada sozinha, então o take
// começa no 1º quadro da cena e vai até o último. Antes, 0,12 s de cada lado do corte ia fora e a nitidez de uma cena era
// comparada com a da vizinha: em vídeo de cortes rápidos, 58% da imagem boa era descartada.
export const CHANCE = 0.3, FUNDE = 0.5, AGITO = 20;
export function cortesSecos(samples) { // [i, j]: último quadro da cena que sai, primeiro da que entra (quadros misturados ficam de fora)
  const C = []; for (let i = 1; i < samples.length; i++) { if (!(samples[i].corte >= CHANCE)) continue; const u = C[C.length - 1]; if (u && i - u[1] <= 2 && samples[i].t - samples[u[1]].t < 0.09) u[1] = i; else C.push([i - 1, i]); }
  return C;
}
export function detectShots(samples, dur) {
  const C = samples.some(x => x.corte !== undefined) ? cortesSecos(samples) : [];
  if (!C.length && !samples.some(x => x.corte !== undefined)) return cenaEmTakes(samples, 0.05, dur - 0.05, dur);
  const s = samples.map(x => x.sharp).sort((x, y) => x - y), op = { medSharp: s[s.length >> 1] }, R = { cuts: [], unstable: [], shots: [], rejeitados: [] }; let de = 0, a = 0.05;
  for (const [i, j] of [...C, [samples.length - 1, -1]]) {
    const b = j < 0 ? dur - 0.05 : samples[i + 1].t - 0.02, r = cenaEmTakes(samples.slice(de, i + 1), a, b, dur, op); // 0,02 s = ainda é o último quadro da cena
    for (const k in R) R[k].push(...r[k]);
    if (j < 0) break; R.cuts.push((samples[i].t + samples[j].t) / 2); R.unstable.push([b, samples[j].t + 0.01]); de = j; a = samples[j].t + 0.01;
  }
  R.cuts.sort((x, y) => x - y); R.unstable.sort((x, y) => x[0] - y[0]); return R;
}
// cortes, trechos instáveis e takes (com o motivo de cada descarte) a partir da série de quadros de uma cena (ou do vídeo todo)
function cenaEmTakes(samples, ini0, fim0, dur, { medSharp: medV = 0 } = {}) {
  const preciso = medV > 0; // o detector de corte seco já passou: aqui dentro só sobra transição (fusão, chicote), que leva a outro cenário
  const n = samples.length; if (n < 3) return { cuts: [], unstable: [], shots: [], rejeitados: fim0 - ini0 >= 0.15 ? [{ start: +ini0.toFixed(3), end: +fim0.toFixed(3), motivos: ['curto'] }] : [] };
  const r = new Float32Array(n);
  for (let i = 1; i < n; i++) r[i] = changeRatio(samples[i].b, samples[i - 1].b);
  const cuts = [], cutR = [], unstable = [];
  const med = (a) => { const s = Array.from(a).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
  // borrão de movimento (chicote, transição "fluida" que não vira corte): nitidez caindo abaixo de 40% da mediana do vídeo
  const medSharp = medV || med(samples.map(x => x.sharp));
  const T = i => samples[Math.max(0, Math.min(n - 1, i))].t;
  const pico = (a, b) => { let m = 0; for (const x of samples) if (x.t > a && x.t <= b) m = Math.max(m, x.sharp); return m; };
  // corte de verdade muda a cena: 0,5 s antes e 0,5 s depois são imagens diferentes. Se antes e depois são
  // praticamente a mesma imagem, o salto foi do movimento da câmera (zoom/pan rápido) ou um clarão, não corte seco
  const perto = (t) => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (samples[m].t < t) lo = m + 1; else hi = m; } return samples[lo]; };
  const mesmaCena = (i) => { const a = perto(samples[i - 1].t - 0.5), b = perto(samples[i].t + 0.5); return a !== b && changeRatio(a.b, b.b) < 0.12; };
  // v94 (medido nas 235 cenas dos criativos de referência): puxar a peça, trocar o kit na mão e girar o corpo mudam
  // quase a imagem toda, mas o CENÁRIO (as bordas do quadro) continua o mesmo. Transição de verdade leva a outro
  // cenário. Sem essa conta, 111 das 235 cenas eram descartadas como "transição" ou "borrado".
  const outraCena = (ta, tb) => { const a = perto(ta), b = perto(tb); return a !== b && (mudouFundo(a.b, b.b) >= FUNDO_OUTRO || changeRatio(a.b, b.b) >= 0.9); };
  for (let i = 1; i < n; i++) {
    const lo = Math.max(1, i - 6), hi = Math.min(n, i + 7);
    const around = []; for (let k = lo; k < hi; k++) if (Math.abs(k - i) > 1) around.push(r[k]);
    const base = med(around);
    const isPeak = r[i] >= (r[i - 1] || 0) && r[i] >= (r[i + 1] || 0);
    // mudança quase total é corte mesmo em cena agitada (amostras espaçadas somam muito movimento na base)
    if (r[i] >= 0.42 && r[i] >= Math.min(0.75, base * 2.2 + 0.1) && isPeak && !mesmaCena(i) && (!preciso || outraCena(samples[i - 1].t - 0.3, samples[i].t + 0.3))) {
      const t0 = samples[i - 1].t, t1 = samples[i].t, t = (t0 + t1) / 2;
      // o corte está em algum ponto entre as duas amostras: descarta o intervalo inteiro (+ folga), não só ±0,12 s do meio
      const a = Math.min(t - 0.12, t0 - 0.04), b = Math.max(t + 0.12, t1 + 0.04);
      if (!cuts.length || t - cuts[cuts.length - 1] > 0.25) { cuts.push(t); cutR.push([a, b]); }
      else cutR[cutR.length - 1][1] = Math.max(cutR[cutR.length - 1][1], b);
    }
    // "corte de zoom" e efeitos rápidos do Douyin (zoom, espelho, troca de roupa): a imagem inteira muda de uma vez,
    // pixel a pixel, mas as cores quase não mudam — a grade de médias não percebe. Pico isolado da diferença de brilho.
    const nbD = []; for (let k = lo; k < hi; k++) if (Math.abs(k - i) > 1) nbD.push(samples[k].dif || 0);
    const dif = samples[i].dif || 0;
    if (dif >= 15 && dif >= med(nbD) * 2.6 + 3 && samples[i].t - samples[i - 1].t <= 0.1 && (!preciso || samples[i].corte >= 0.05)) unstable.push([samples[i - 1].t - 0.04, samples[i].t + 0.04, 'transicao']);
    // lacuna: o navegador pulou muitos quadros e a imagem mudou no meio — não dá pra saber o que houve ali
    if (samples[i].t - samples[i - 1].t > 0.25 && r[i] >= 0.35) unstable.push([samples[i - 1].t, samples[i].t, 'transicao']);
    // transição/borrão: vários quadros seguidos mudando muito
    if (r[i] >= 0.45 && i >= 2 && r[i - 1] >= 0.45 && outraCena(T(i - 2) - 0.35, T(i + 1) + 0.35)) unstable.push([T(i - 2), T(i + 1), 'transicao']);
    if (samples[i].sharp < Math.max(8, 0.4 * medSharp) && samples[i].luma > 20) unstable.push([T(i - 1), T(i + 1), 'borrado']);
    // borrão de zoom/chicote mais leve (transição "fluida" do Douyin): bem menos nítido que o melhor quadro dos
    // ±0,6 s em volta E a imagem mudando ao mesmo tempo — é efeito de transição, não plano limpo
    const NIT = outraCena(samples[i].t - 0.45, samples[i].t + 0.45) ? 1 : 0.62; // mão ou peça em movimento borra um pouco: isso é vida, não defeito
    if (r[i] >= 0.3 && samples[i].sharp < 0.72 * NIT * pico(samples[i].t - 0.6, samples[i].t + 0.6)) unstable.push([T(i - 1), T(i + 1), 'borrado']);
    // vale de nitidez (nítido antes, nítido depois, mole no meio): fusão com desfoque ou chicote, mesmo quando o fundo
    // fica igual e só a peça muda (a mudança de cor não chega a 70% da tela)
    { const tt = samples[i].t, L = pico(tt - 0.6, tt - 0.15), R = pico(tt + 0.15, tt + 0.6);
      if (L > 0 && R > 0 && samples[i].sharp < 0.8 * NIT * Math.min(L, R)) unstable.push([T(i - 1), T(i + 1), 'borrado']); }
    if (samples[i].luma < 12) unstable.push([T(i - 1), T(i + 1), 'preto']); // tela preta
  }
  for (const [a, b] of cutR) unstable.push([a, b, 'transicao']);
  // fusão/troca lenta (o vídeo cru troca de pessoa ou de peça sem corte seco): em 0,4 s quase tudo muda,
  // mas quadro a quadro muda pouco — vira trecho instável e separa os takes (nada de um take "99% certo")
  for (let i = 1, j = 0; i < n; i++) {
    while (j + 1 < i && samples[j + 1].t <= samples[i].t - 0.4) j++;
    if (samples[i].t - samples[j].t < 0.3) continue;
    const longo = changeRatio(samples[i].b, samples[j].b);
    if (longo < 0.7) continue;
    let mx = 0; for (let k = j + 1; k <= i; k++) mx = Math.max(mx, r[k]);
    // mudou quase tudo em 0,4 s sem nenhum salto seco no meio = fusão (o corte seco já é tratado acima).
    // A fusão começa bem antes de ficar evidente (a outra cena entra transparente): recua 0,5 s
    // v94: movimento rápido também muda quase tudo em 0,4 s; só conta quando o cenário trocou (trocouCenario)
    // cena nova entrando de lado: há um salto, mas não o bastante para contar como corte seco
    if (mx >= 0.45 && cuts.some(c => c > samples[j].t - 0.3 && c < samples[i].t + 0.3)) continue;
    if (preciso && !samples.some(x => x.fusao >= 0.1 && x.t > samples[j].t - 0.15 && x.t < samples[i].t + 0.15)) continue; // v104: nenhum quadro é mistura de duas cenas: foi movimento
    if (trocouCenario(perto, samples[j].t, samples[i].t)) unstable.push([samples[j].t - FUSAO_ANTES, samples[i].t + 0.1, 'transicao']);
  }
  // v104: fusão medida quadro a quadro (js/cortes.js): pega também a troca rápida dentro do mesmo estúdio
  // câmera na mão balançando muito também parece mistura de duas imagens: com a tela inteira mexendo sem parar, a medida não vale
  const agito = (i) => { const w = []; for (let k = i; k >= 0 && samples[i].t - samples[k].t <= 0.6; k--) w.push(samples[k].dif || 0); for (let k = i + 1; k < n && samples[k].t - samples[i].t <= 0.6; k++) w.push(samples[k].dif || 0); return med(w); };
  if (preciso) for (let i = 0; i < n; i++) if (samples[i].fusao >= FUNDE && agito(i) < AGITO) unstable.push([samples[i].t - 0.07, samples[i].t + 0.08, 'transicao']);
  // une trechos instáveis (guarda os motivos)
  unstable.sort((a, b) => a[0] - b[0]);
  const U = [];
  for (const [a, b, why] of unstable) {
    const last = U[U.length - 1];
    if (last && a <= last[1] + 0.05) { last[1] = Math.max(last[1], b); last[2].add(why); } else U.push([a, b, new Set([why])]);
  }
  // Desfoque de entrada/saída colado num corte ou transição (efeito comum nos vídeos do Douyin): nos primeiros
  // quadros depois do corte a imagem ainda está se formando (a nitidez sobe em rampa). Estende o trecho enquanto
  // a nitidez estiver abaixo de 85% da melhor dos 0,4 s seguintes (ou anteriores, antes do corte), até 0,45 s.
  for (const u of U) {
    const [a, b] = u; let fim = b, ini = a;
    for (let i = 0; i < n; i++) {
      const x = samples[i]; if (x.t <= b) continue; if (x.t > b + 0.45) break;
      if (x.sharp < RAMPA * pico(x.t, x.t + 0.4)) fim = i + 1 < n ? samples[i + 1].t : x.t + 0.04;
      else { fim = Math.max(fim, x.t); break; } // o take começa num quadro que foi visto e está nítido
    }
    for (let i = n - 1; i >= 0; i--) {
      const x = samples[i]; if (x.t >= a) continue; if (x.t < a - 0.45) break;
      if (x.sharp < RAMPA * pico(x.t - 0.4, x.t - 1e-6)) ini = i > 0 ? samples[i - 1].t : x.t - 0.04;
      else { ini = Math.min(ini, x.t); break; } // e termina num quadro que foi visto e está nítido
    }
    if (fim > b + 0.07 || ini < a - 0.07) u[2].add('borrado');
    u[0] = ini; u[1] = fim;
  }
  U.sort((x, y) => x[0] - y[0]);
  for (let i = U.length - 1; i > 0; i--) if (U[i][0] <= U[i - 1][1] + 0.05) { U[i - 1][1] = Math.max(U[i - 1][1], U[i][1]); for (const w of U[i][2]) U[i - 1][2].add(w); U.splice(i, 1); }
  // só o corte seco entre duas cenas (±0,12 s) não é um trecho: não aparece como descartado
  const rejeitados = U.filter(([a, b, why]) => b - a >= 0.08 && !(why.size === 1 && why.has('transicao') && b - a < 0.3)).map(([a, b, why]) => ({ start: +Math.max(ini0 > 0.06 ? ini0 : 0, a).toFixed(3), end: +Math.min(fim0 < dur - 0.06 ? fim0 : dur, b).toFixed(3), motivos: [...why] }));
  // takes = partes estáveis entre os trechos instáveis
  const parts = []; let s = ini0;
  for (const [a, b] of U) { if (Math.min(a, fim0) > s) parts.push([s, Math.min(a, fim0)]); s = Math.max(s, b); }
  if (fim0 > s) parts.push([s, fim0]);
  const shots = [];
  for (const [a, b] of parts) {
    if (b - a < 0.5) { if (b - a >= 0.15) rejeitados.push({ start: +a.toFixed(3), end: +b.toFixed(3), motivos: ['curto'] }); continue; }
    let m = 0, mx = 0, k = 0, sh = 0, lu = 0, mid = null;
    for (let i = 1; i < n; i++) if (samples[i].t >= a && samples[i].t <= b) {
      m += r[i]; mx = Math.max(mx, r[i]); sh += samples[i].sharp; lu += samples[i].luma; k++;
      if (!mid || Math.abs(samples[i].t - (a + b) / 2) < Math.abs(mid.t - (a + b) / 2)) mid = samples[i];
    }
    const motion = k ? m / k : 0;
    // parado = nenhum bloco da imagem muda (foto, congelado, tela estática): regra "só takes com movimento real"
    if (k >= 4 && mx < 0.012 && motion < 0.004) { rejeitados.push({ start: +a.toFixed(3), end: +b.toFixed(3), motivos: ['parado'] }); continue; }
    const luma = k ? lu / k : 128;
    // curva de movimento a cada 0,1 s (para a janela do take começar junto com a ação da pessoa)
    const curva = []; for (let t = a; t < b - 1e-6; t += 0.1) { let mm = 0, nn = 0; for (let i = 1; i < n; i++) if (samples[i].t >= t && samples[i].t < t + 0.1) { mm += r[i]; nn++; } curva.push(+(nn ? mm / nn : (curva.length ? curva[curva.length - 1] : motion)).toFixed(3)); }
    // pose e cor a cada 0,1 s (para casar o corte com o take anterior: mesmo ângulo, outra cor)
    const pose = [], corAm = []; let si = 0;
    for (let t = a; t < b - 1e-6; t += 0.1) {
      while (si + 1 < n && Math.abs(samples[si + 1].t - t) <= Math.abs(samples[si].t - t)) si++;
      pose.push(samples[si].pose || null); corAm.push(samples[si].cor || null);
    }
    shots.push({ start: +a.toFixed(3), end: +b.toFixed(3), motion, curva, pose, corAm, sharp: k ? sh / k : 0, luma: +luma.toFixed(1),
      exposicao: luma < 38 ? 'escuro' : luma > 232 ? 'estourado' : 'ok', hash: mid ? dhash(mid.b) : '' });
  }
  rejeitados.sort((x, y) => x.start - y.start);
  return { cuts, unstable: U.map(([a, b]) => [a, b]), shots, rejeitados };
}

// takes quase iguais (mesmo enquadramento e conteúdo), em qualquer vídeo: evita dois seguidos iguais
export function marcarParecidos(videos, limiar = 10) {
  const all = videos.flatMap(v => v.shots);
  for (const s of all) s.parecidos = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    if (hashDist(all[i].hash, all[j].hash) <= limiar) { all[i].parecidos.push(all[j].id); all[j].parecidos.push(all[i].id); }
  }
}

// Letreiro queimado (texto chinês, marca) fica parado enquanto o resto do vídeo muda:
// mede, em faixas da borda, quantos pixels são fixos E têm contorno forte.
export async function detectOverlay(thumbs) {
  const pick = thumbs.length <= 24 ? thumbs : Array.from({ length: 24 }, (_, i) => thumbs[Math.floor(i * (thumbs.length - 1) / 23)]);
  if (pick.length < 6) return { crop: 'C', score: {} };
  const c = document.createElement('canvas'); c.width = THUMB_W; c.height = THUMB_H;
  const g = c.getContext('2d', { willReadFrequently: true });
  // frequência com que cada pixel é contorno forte: letreiro fica "sempre com contorno" no mesmo lugar,
  // mesmo quando o texto troca de uma cena pra outra
  const N = THUMB_W * THUMB_H, edge = new Float32Array(N); let n = 0;
  for (const t of pick) {
    const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = t.url; });
    if (!im) continue; n++;
    g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, THUMB_W, THUMB_H).data;
    const y = new Float32Array(N); for (let i = 0; i < N; i++) y[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3;
    for (let r = 1; r < THUMB_H - 1; r++) for (let x = 1; x < THUMB_W - 1; x++) {
      const i = r * THUMB_W + x;
      if (Math.abs(y[i + 1] - y[i - 1]) + Math.abs(y[i + THUMB_W] - y[i - THUMB_W]) > 70) edge[i]++;
    }
  }
  const band = (x0, x1, y0, y1) => {
    let hit = 0, tot = 0;
    for (let r = Math.max(1, y0); r < Math.min(THUMB_H - 1, y1); r++) for (let x = Math.max(1, x0); x < Math.min(THUMB_W - 1, x1); x++) { tot++; if (edge[r * THUMB_W + x] / n >= 0.45) hit++; }
    return tot ? hit / tot : 0;
  };
  const score = { esquerda: band(0, 20, 8, 184), direita: band(88, 108, 8, 184), centro: band(34, 74, 40, 150), topo: band(20, 88, 0, 22) };
  let crop = 'C';
  const base = score.centro + 0.002;
  if (score.esquerda > 0.012 && score.esquerda > 3 * base && score.esquerda >= score.direita) crop = 'L';
  else if (score.direita > 0.012 && score.direita > 3 * base) crop = 'R';
  else if (score.topo > 0.01 && score.topo > 3 * base) crop = 'Z';
  return { crop, score };
}

// Decodificação no worker (WebCodecs): segue rodando com a aba em segundo plano ou a janela minimizada.
let QW = null, qseq = 0; const qpend = new Map();
function quadrosWorker() {
  if (QW) return QW;
  QW = new Worker(new URL('./quadros-worker.js?v=105', import.meta.url), { type: 'module' });
  QW.onmessage = (e) => { const m = e.data, p = qpend.get(m.id); if (!p) return; if ('prog' in m) { p.onProg && p.onProg(m.prog); return; } qpend.delete(m.id); m.ok ? p.res(m.r) : p.rej(Object.assign(new Error(m.err), { naoSuporta: m.naoSuporta })); };
  QW.onerror = (e) => { for (const p of qpend.values()) p.rej(Object.assign(new Error(e.message || 'worker'), { naoSuporta: true })); qpend.clear(); QW = null; };
  return QW;
}
let semWorker = false;
export let ultimas = null; // amostras da última análise (testes)
export function modoLeitura(m) { semWorker = m === 'reproducao'; } // para testes
function quadrosNoWorker(file, onProg) {
  return new Promise((res, rej) => { const id = ++qseq; qpend.set(id, { res, rej, onProg }); quadrosWorker().postMessage({ id, file, ocr: tratarTexto() }); });
}

// a escrita passou a ser tratada depois de o vídeo já ter sido separado: lê o arquivo de novo só para procurar texto
export async function procurarEscrita(file, shots) { try { const q = await quadrosNoWorker(file, () => {}); return await textosDe(q.ocr, shots); } catch (e) { console.warn('procurar escrita:', e && e.message || e); return null; } }

export async function analyzeVideo(file, onProgress, { prio = 1 } = {}) {
  if (!semWorker && typeof Worker !== 'undefined' && 'VideoDecoder' in self) {
    try {
      const q = await pesado('separação dos takes', () => quadrosNoWorker(file, onProgress), { prio, limite: 600000 }); // um vídeo por vez, e nunca junto com um modelo de IA
      ultimas = q.samples;
      const { cuts, unstable, shots, rejeitados } = detectShots(q.samples, q.duration);
      const overlay = await detectOverlay(q.thumbs).catch(() => ({ crop: 'C', score: {} }));
      return { name: file.name, duration: q.duration, width: q.width, height: q.height, cuts, unstable, shots, rejeitados, thumbs: q.thumbs, quadros: guardarQuadros(q.quadros, shots), overlay, via: 'webcodecs', textosP: textosDe(q.ocr, shots) };
    } catch (e) {
      if (!e.naoSuporta) throw e;
      console.info('separação de takes: usando o leitor do navegador para', file.name, '—', e.message);
    }
  }
  // leitor do navegador (formato que o WebCodecs não abre aqui): ele só toca com a aba à mostra
  if (typeof document !== 'undefined' && document.hidden) await new Promise(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
  const v = await openVideo(file);
  try {
    const dur = v.duration;
    const { samples, thumbs, ocr } = await sampleByPlayback(v, onProgress); // v86: a varredura inteira não segura a vez (demora o vídeo todo)
    if (samples.length < 5) throw new Error('Não consegui ler os quadros deste vídeo.');
    ultimas = samples;
    const { cuts, unstable, shots, rejeitados } = detectShots(samples, dur);
    const overlay = await detectOverlay(thumbs).catch(() => ({ crop: 'C', score: {} }));
    return { name: file.name, duration: dur, width: v.videoWidth, height: v.videoHeight, cuts, unstable, shots, rejeitados, thumbs, overlay, via: 'reproducao', textosP: textosDe(ocr, shots) };
  } finally {
    v.pause(); URL.revokeObjectURL(v.src); v.remove();
  }
}

// v112: o vídeo enviado no cartão de um brinde entra como foi enviado. Aqui só se lê a duração, o tamanho e algumas miniaturas (menos de
// um segundo, sem fila e sem IA): nada de separar takes, procurar objeto ou escrita
export async function lerVideoInteiro(file) {
  const v = await openVideo(file);
  try {
    const dur = v.duration; if (!(dur > 0) || !isFinite(dur) || !v.videoWidth) throw new Error('Não consegui ler o vídeo (formato não suportado?)');
    const th = document.createElement('canvas'); th.width = THUMB_W; th.height = THUMB_H; const g = th.getContext('2d'), thumbs = [], n = Math.max(1, Math.min(6, Math.ceil(dur)));
    for (let i = 0; i < n; i++) {
      const t = i ? i * dur / n : Math.min(0.1, dur / 2);
      try { await seek(v, t); g.drawImage(v, ...coverRect(v.videoWidth, v.videoHeight, THUMB_W, THUMB_H)); thumbs.push({ t, url: th.toDataURL('image/jpeg', 0.72) }); } catch (e) { console.info('miniatura do brinde', e && e.message || e); }
    }
    return { name: file.name, duration: dur, width: v.videoWidth, height: v.videoHeight, cuts: [], unstable: [], shots: [], rejeitados: [], thumbs, overlay: null, via: 'inteiro' };
  } finally { const u = v.src; v.pause(); v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(u); }
}

export function thumbAt(video, t) {
  const th = video.thumbs; if (!th || !th.length) return null;
  let best = th[0]; for (const x of th) if (Math.abs(x.t - t) < Math.abs(best.t - t)) best = x;
  return best.url;
}

// QUADRO NÍTIDO para o Claude olhar: a miniatura guardada tem só 108×192 (os detalhes — bolso, cordão, textura do
// tecido, fenda — somem). Aqui o quadro sai do vídeo original no tempo exato, em 288×512.
// 3 leitores em paralelo, cada um com UM <video> aberto (memória limitada); cada leitor fica no mesmo arquivo
// enquanto houver pedidos dele, e os pedidos são atendidos na ordem em que chegaram.
const GRAB_W = 3;
const grabFila = [], grabCache = new Map(), leitores = Array.from({ length: GRAB_W }, () => ({ vid: null, el: null, ocupado: false }));
async function lerQuadro(L, q) {
  try {
    if (L.vid !== q.vid.id || !L.el) { fecharLeitor(L); L.vid = q.vid.id; L.el = await openVideo(q.vid.file); }
    const v = L.el; await seek(v, Math.max(0, Math.min(q.t, (v.duration || q.t) - 0.05)));
    // o quadro sai da placa de vídeo sem segurar a página (createImageBitmap é assíncrono) e o JPEG é feito num
    // canvas na memória comum; na vez da leitura, a transcrição na placa espera (ver vez.js)
    return await lendoQuadros(async () => {
      const [dx, dy, dw, dh] = coverRect(v.videoWidth, v.videoHeight, q.W, q.H);
      const c = document.createElement('canvas'); c.width = q.W; c.height = q.H; const x = c.getContext('2d', { willReadFrequently: true });
      let bmp = null; try { bmp = await createImageBitmap(v); } catch {}
      x.drawImage(bmp || v, dx, dy, dw, dh); if (bmp) bmp.close();
      return c.toDataURL('image/jpeg', 0.86);
    });
  } catch { fecharLeitor(L); return thumbAt(q.vid, q.t); }
}
function fecharLeitor(L) { if (L.el) { try { L.el.pause(); URL.revokeObjectURL(L.el.src); L.el.remove(); } catch {} } L.el = null; L.vid = null; }
function proximoPedido(L) {
  if (!grabFila.length) return -1;
  // continua no arquivo que já está aberto, se ele tem pedido entre os próximos (sem atrasar a folha da vez)
  const perto = Math.min(grabFila.length, 16);
  for (let i = 0; i < perto; i++) if (grabFila[i].vid.id === L.vid) return i;
  const outros = new Set(leitores.filter(o => o !== L && o.vid).map(o => o.vid));
  for (let i = 0; i < perto; i++) if (!outros.has(grabFila[i].vid.id)) return i;
  return 0;
}
function girarLeitores() {
  for (const L of leitores) {
    if (L.ocupado) continue;
    const i = proximoPedido(L); if (i < 0) return;
    const q = grabFila.splice(i, 1)[0]; L.ocupado = true;
    lerQuadro(L, q).then(r => { L.ocupado = false; q.ok(r); if (!grabFila.length) fecharLeitor(L); else girarLeitores(); });
  }
}
// v104: na separação dos takes o vídeo já foi lido inteiro uma vez; os quadros que a análise vai olhar ficam guardados dali
// (4 por segundo na leitura; aqui sobram os de dentro dos takes). Ler de novo, um por um, era a parte mais lenta da análise.
const GUARDA_MAX = 200e6; let guardadosB = 0; // com muito vídeo cru, só os quadros que a análise olha
function guardarQuadros(quadros, shots) {
  if (!quadros || !quadros.length) return []; const fica = new Set(), perto = (x, s) => { let b = null; for (const q of quadros) if (q.t >= s.start && q.t <= s.end && (!b || Math.abs(q.t - x) < Math.abs(b.t - x))) b = q; if (b) fica.add(b); };
  for (const s of shots) { const d = s.end - s.start, nM = Math.max(1, Math.min(6, Math.round(d / 1.5))); for (const f of [0.2, 0.5, 0.8]) perto(s.start + d * f, s); perto(s.start + 0.15, s); for (let j = 0; j < nM; j++) perto(s.start + d * (j + 0.5) / nM, s); if (guardadosB < GUARDA_MAX) for (let x = s.start + 0.25; x < s.end; x += 0.5) perto(x, s); }
  const r = quadros.filter(q => fica.has(q) && q.blob); for (const q of r) guardadosB += q.blob.size; return r;
}
export function quadroPronto(vid, t, folga = 0.3) { // o quadro guardado mais perto deste instante, sem sair do take; null = precisa abrir o vídeo
  if (!vid || !vid.quadros || !vid.quadros.length) return null; const s = (vid.shots || []).find(x => t >= x.start - 0.02 && t <= x.end + 0.02); let b = null;
  for (const q of vid.quadros) if ((!s || (q.t >= s.start - 1e-3 && q.t <= s.end + 1e-3)) && (!b || Math.abs(q.t - t) < Math.abs(b.t - t))) b = q;
  return b && Math.abs(b.t - t) <= (s ? folga : 0.1) ? b : null;
}
export function quadroNitido(vid, t, W = 288, H = 512) {
  if (!vid || !vid.file || !Number.isFinite(t)) return Promise.resolve(thumbAt(vid, t));
  if (W <= 320) { const q = quadroPronto(vid, t); if (q) { if (!q.url) q.url = URL.createObjectURL(q.blob); // o quadro já está na memória: o endereço vale enquanto o vídeo estiver no projeto
      return Promise.resolve(q.url); } }
  const key = `${vid.id}|${t.toFixed(2)}|${W}`;
  if (grabCache.has(key)) return grabCache.get(key);
  const p = new Promise(ok => grabFila.push({ vid, t, W, H, ok }));
  grabCache.set(key, p); girarLeitores();
  return p;
}
// pede vários quadros de uma vez (já entram na fila, na ordem): a folha seguinte fica pronta enquanto o Claude olha esta
export function adiantarQuadros(lista) { for (const [vid, t] of lista) quadroNitido(vid, t); }
export function soltarQuadros() {
  for (const q of grabFila.splice(0)) q.ok(thumbAt(q.vid, q.t));
  for (const L of leitores) if (!L.ocupado) fecharLeitor(L);
  grabCache.clear();
}

// folha de contato para o Claude: cada célula = 2 quadros do shot + rótulo
export async function contactSheet(cells, { cols = 6, label = s => s.id, fw = 96, fh = 170 } = {}) {
  const pad = 6, lab = 22;
  const cw = fw * 2 + pad * 3, ch = fh + lab + pad * 2;
  const rows = Math.ceil(cells.length / cols);
  const c = document.createElement('canvas'); c.width = cols * cw; c.height = rows * ch;
  const g = c.getContext('2d', { willReadFrequently: true }); // folha na memória comum: exportar não espera a placa de vídeo
  g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
  const load = (url) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  for (let i = 0; i < cells.length; i++) {
    const s = cells[i], x0 = (i % cols) * cw, y0 = Math.floor(i / cols) * ch;
    const ims = await Promise.all(s.frames.map(load));
    ims.forEach((im, k) => { if (im) g.drawImage(im, x0 + pad + k * (fw + pad), y0 + pad + lab, fw, fh); });
    g.fillStyle = '#ffd400'; g.font = 'bold 17px Arial'; g.textBaseline = 'top';
    g.fillText(label(s), x0 + pad, y0 + 3);
  }
  return await new Promise(res => c.toBlob(res, 'image/jpeg', 0.85));
}
