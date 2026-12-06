// Quadro exato para exportar, do jeito do gravador do estúdio.
// A exportação original buscava (seek) cada quadro: o navegador decodifica de novo desde o último quadro-chave do
// vídeo cru, o que é lento em vídeo baixado (quadro-chave a cada vários segundos), e desistia depois de 1,5 s,
// desenhando a miniatura borrada no lugar. Aqui o vídeo anda para a frente tocando um quadro por vez (decodifica em
// sequência) e só busca quando precisa; a espera é de verdade, e nunca entra miniatura no vídeo exportado.
//
// Regra do quadro: no instante st vale o quadro do vídeo cru que está no ar naquele instante (o último que começou
// até st). Nada é adivinhado:
//  · cada quadro copiado leva o carimbo de tempo do próprio quadro (VideoFrame.timestamp) e a imagem sai desse
//    mesmo VideoFrame, então imagem e tempo são sempre do mesmo quadro;
//  · o vídeo fica um quadro adiante: se o quadro seguinte começa depois de st, o anterior é o certo;
//  · isso só vale quando os dois quadros são vizinhos de verdade. Se o navegador pode ter pulado um quadro entre
//    eles (máquina ocupada), o quadro é conferido com uma busca.
const M = 2e-5;       // folga de comparação (20 µs): o carimbo do quadro vem em microssegundos
const PERTO = 0.75;   // até aqui vale a pena andar tocando; mais longe, busca
const temRVFC = typeof HTMLVideoElement !== 'undefined' && 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
const temVF = typeof VideoFrame !== 'undefined';
let palco = null; const noPalco = new Set();
/** Contagem do que foi preciso fazer (para conferir e medir): buscas, passos e passos com possível pulo de quadro. */
export const conta = { buscas: 0, passos: 0, pulos: 0, semConfirmar: 0 };

// o navegador só entrega quadro a quadro de vídeo que está na página: um cantinho de 4 px, quase transparente
function noCanto(v) {
  if (!noPalco.has(v)) {
    if (!palco) { palco = document.createElement('div'); palco.style.cssText = 'position:fixed;left:0;bottom:0;width:4px;height:4px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1'; document.body.appendChild(palco); }
    v.style.cssText = 'width:4px;height:4px'; palco.appendChild(v); noPalco.add(v);
  }
  v._usoQ = performance.now();
  // solta as cópias de quem já saiu de cena (o elemento em si é liberado pela timeline depois de 20 s parado)
  for (const o of noPalco) {
    if (o === v) continue;
    if (!o.getAttribute('src')) { o.remove(); o._q = null; o._tela = null; noPalco.delete(o); }
    else if (o._q && performance.now() - o._usoQ > 4000) { o._q = null; o._tela = null; }
  }
}

function esperarDados(v, limite = 15000) {
  if (v.readyState >= 2) return Promise.resolve();
  return new Promise((res) => {
    const fim = () => { v.removeEventListener('loadeddata', fim); v.removeEventListener('canplay', fim); v.removeEventListener('error', fim); clearTimeout(r); res(); };
    v.addEventListener('loadeddata', fim); v.addEventListener('canplay', fim); v.addEventListener('error', fim); const r = setTimeout(fim, limite);
  });
}
// espera o navegador entregar um quadro (ou um tempo curto, se ele não avisar); devolve o aviso, se veio
function proximoQuadro(v, ms = 60) {
  return new Promise((res) => {
    let fim = false; const ok = (agora, meta) => { if (!fim) { fim = true; clearTimeout(r); res(meta || null); } };
    const r = setTimeout(ok, ms);
    if (temRVFC) v.requestVideoFrameCallback(ok);
  });
}
const carimbo = (v) => { let f = null; try { f = new VideoFrame(v); return f.timestamp / 1e6; } catch { return null; } finally { if (f) f.close(); } };
const descartados = (v) => { try { return v.getVideoPlaybackQuality().droppedVideoFrames; } catch { return -1; } };

// copia o quadro que está à mostra para uma tela e devolve o tempo dele.
//  · caminho exato: a imagem sai do próprio VideoFrame, então imagem e carimbo são do mesmo quadro por construção;
//  · vídeo com rotação nos metadados (celular gravado em pé): o elemento <video> é quem sabe desenhar na posição
//    certa, então a imagem sai dele e o carimbo é lido antes e depois da cópia (exato = false: quem chama espera a
//    tela assentar antes de copiar).
function copiar(v, tela, avisado = null) {
  const c = tela || document.createElement('canvas');
  if (c.width !== v.videoWidth || c.height !== v.videoHeight) { c.width = v.videoWidth || 2; c.height = v.videoHeight || 2; }
  const g = c._g || (c._g = c.getContext('2d', { alpha: false }));
  if (!temVF) { g.drawImage(v, 0, 0, c.width, c.height); return { c, mt: avisado, exato: false }; }
  let f = null;
  try {
    f = new VideoFrame(v);
    if (f.displayWidth === v.videoWidth && f.displayHeight === v.videoHeight && !f.rotation && !f.flip) {
      g.drawImage(f, 0, 0, c.width, c.height);
      return { c, mt: f.timestamp / 1e6, exato: true };
    }
  } catch { /* sem quadro ainda: cai no elemento */ } finally { if (f) f.close(); }
  let mt = null;
  for (let i = 0; i < 4; i++) {
    const a = carimbo(v); g.drawImage(v, 0, 0, c.width, c.height); const b = carimbo(v);
    mt = b; if (a === b) break;
  }
  return { c, mt: mt ?? avisado, exato: false };
}
const telasDe = (q) => (q ? [q.cur && q.cur.c, q.prev && q.prev.c, q.sobra].filter(Boolean) : []);

// busca: espera o vídeo chegar de verdade e copia o quadro que ficou à mostra
async function buscar(v, t, limite = 15000) {
  const telas = telasDe(v._q), fd = v._q ? v._q.fd : 0; conta.buscas++;
  if (!v.paused) v.pause();
  // escuta os avisos de quadro durante a busca: o do quadro que ficar à mostra traz a contagem do navegador,
  // que no passo seguinte diz se o próximo quadro é mesmo o vizinho
  let ultimo = null, ouvindo = temRVFC;
  const ouvir = (agora, meta) => { ultimo = meta; if (ouvindo) v.requestVideoFrameCallback(ouvir); };
  if (temRVFC) v.requestVideoFrameCallback(ouvir);
  await new Promise((res) => {
    let fim = false; const ok = () => { if (!fim) { fim = true; v.removeEventListener('seeked', ok); clearTimeout(r); res(); } };
    v.addEventListener('seeked', ok); const r = setTimeout(ok, limite);
    v.currentTime = t + M; // 20 µs adiante: no limite exato entre dois quadros vale o que começa ali
  });
  await esperarDados(v, 4000);
  // o quadro novo pode chegar à tela um instante depois do aviso de "chegou": espera até o carimbo bater com a busca
  let k = null;
  for (let i = 0; i < 30; i++) {
    k = copiar(v, telas[0]);
    if (k.mt == null || (k.mt <= t + 0.002 && t - k.mt < 0.25)) break;
    await proximoQuadro(v, 40);
  }
  if (!k.exato) { await proximoQuadro(v, 50); const c2 = copiar(v, k.c); if (c2.mt != null) k = c2; } // imagem vinda do elemento: deixa a tela assentar
  if (k.mt == null) k.mt = t; // sem carimbo: confia na busca
  const doQuadro = () => ultimo && Math.abs(ultimo.mediaTime - k.mt) < 2e-6;
  if (temRVFC && !doQuadro()) await new Promise((r) => setTimeout(r, 34)); // o aviso deste quadro pode vir logo depois
  ouvindo = false;
  v._q = { cur: { mt: k.mt, c: k.c, pf: doQuadro() ? ultimo.presentedFrames : null, df: descartados(v), ate: t }, prev: null, fim: false, fd, sobra: telas[1] || null };
}

// um quadro adiante, tocando. true = andou (ou o vídeo acabou); false = travou (quem chamou busca)
function passo(v, limite = 2500) {
  const q = v._q;
  return new Promise((res) => {
    let fim = false;
    const acabar = (ok) => { if (fim) return; fim = true; clearTimeout(r); v.removeEventListener('ended', noFim); if (!v.paused) v.pause(); res(ok); };
    const noFim = () => { q.fim = true; acabar(true); };
    const quadro = (agora, meta) => {
      if (fim) return;
      const ts = temVF ? carimbo(v) : meta.mediaTime;
      if (ts == null || ts <= q.cur.mt + M) { // ainda é o mesmo quadro: atualiza a contagem dele e espera o próximo
        if (ts != null && Math.abs(meta.mediaTime - q.cur.mt) < 2e-6) { q.cur.pf = meta.presentedFrames; q.cur.df = descartados(v); }
        v.requestVideoFrameCallback(quadro); return;
      }
      v.pause(); // congela: o próximo só anda quando for pedido
      const guardar = (k) => {
        if (fim) return;
        if (k.mt == null) k.mt = ts;
        const d = k.mt - q.cur.mt, df = descartados(v);
        // vizinho de verdade? O navegador não descartou quadro e:
        //  · já se sabe quanto dura um quadro deste vídeo → o intervalo entre os dois é de um quadro só;
        //  · ainda não se sabe → o navegador apresentou exatamente um quadro a mais (é daí que a duração é medida).
        const doAviso = Math.abs(meta.mediaTime - k.mt) < 2e-6, semDescarte = df >= 0 && df === q.cur.df;
        const umSo = doAviso && q.cur.pf != null && meta.presentedFrames - q.cur.pf === 1;
        const vizinho = semDescarte && (q.fd ? d <= 1.6 * q.fd : umSo);
        if (semDescarte && umSo && d > 0.004 && d < 0.5) q.fd = q.fd ? Math.min(q.fd, d) : d;
        conta.passos++; if (!vizinho) conta.pulos++;
        q.sobra = null; q.prev = q.cur; q.cur = { mt: k.mt, c: k.c, salto: !vizinho, pf: doAviso ? meta.presentedFrames : null, df };
        acabar(true);
      };
      const tela = q.prev ? q.prev.c : q.sobra, k = copiar(v, tela, meta.mediaTime);
      if (k.exato) guardar(k);
      else proximoQuadro(v, 50).then(() => guardar(copiar(v, k.c, meta.mediaTime))); // imagem vinda do elemento: deixa a tela assentar
    };
    const r = setTimeout(() => acabar(false), limite);
    v.addEventListener('ended', noFim, { once: true });
    v.requestVideoFrameCallback(quadro); v.play().catch(() => acabar(false));
  });
}

// decide com o que já foi copiado; anda um quadro por vez enquanto precisar. true = v._tela está certo
async function resolver(v, st) {
  for (let i = 0; i < 120; i++) {
    const q = v._q; if (!q || !q.cur) return false;
    if (q.prev && st >= q.prev.mt - M && st < q.cur.mt - M) {
      // pode ter havido um quadro entre os dois: confere com uma busca (a não ser que uma busca já tenha dito que,
      // até este instante, o quadro anterior é o certo)
      if (q.cur.salto && st > q.prev.mt + M && !(q.prev.ate != null && st <= q.prev.ate + M)) return false;
      v._tela = q.prev.c; return true;
    }
    if (st >= q.cur.mt - M && (st <= q.cur.mt + M || q.fim)) { v._tela = q.cur.c; return true; } // começo exato do quadro, ou o vídeo acabou
    if (!(temRVFC && !q.fim && st >= q.cur.mt - M && st - q.cur.mt < PERTO && !v.seeking)) return false;
    if (!(await passo(v))) return false;
  }
  return false;
}

/** Deixa em v._tela o quadro do instante st (segundos do vídeo cru): o quadro que está no ar naquele instante. */
export async function irPara(v, st) {
  noCanto(v);
  await esperarDados(v);
  st = Math.max(0, Math.min(st, (v.duration || 1e9) - 0.001));
  if (await resolver(v, st)) return;
  await buscar(v, st);
  if (await resolver(v, st)) return;     // confirma com o quadro seguinte
  // não deu para confirmar (pulo de quadro de novo, sem aviso de quadro, fim do arquivo): vale o quadro da busca,
  // que é o último copiado que começa até st
  const q = v._q; conta.semConfirmar++;
  v._tela = (q.prev && st < q.cur.mt - M ? q.prev : q.cur).c;
}
