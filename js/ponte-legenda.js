// Legenda do estúdio dentro da timeline. A função que escreve a legenda no vídeo final é a mesma que
// escreve aqui: ela desenha numa faixa de 1080 px de largura, e a timeline trata essa faixa como um clipe
// (move, corta, anima). Assim a legenda na timeline sai igual, pixel a pixel, à do "Gravar vídeo final".
// Usado pelos dois lados: a ponte (monta o projeto) e a timeline (desenha o clipe).
import { W, H, POS, drawCaption } from './render.js?v=105';
import { LEGENDAS_NOVAS, legendaPorPalavra, paletaDe, chaveDaLegenda } from './presets.js?v=86';
import { drawCaptionMov, MOV_POS } from './mov.js?v=103';

// id do estilo na timeline → estilo do estúdio, tamanho da letra medido nos modelos e altura da faixa
export const ESTILOS = {
  est_caixa_alta: { nome: 'Estúdio · Caixa alta', estilo: 'caixa_alta', base: 93, alt: 2.4 },
  est_italico: { nome: 'Estúdio · Itálico', estilo: 'italico', base: 86, alt: 2.4 },
  est_karaoke: { nome: 'Estúdio · Karaokê (palavra maior)', estilo: 'karaoke', base: 70, alt: 5.2 },
  est_karaoke_cor: { nome: 'Estúdio · Karaokê (só a cor)', estilo: 'karaoke_cor', base: 70, alt: 4.4 },
  est_mov: { nome: 'Estúdio · Modelo do .mov', estilo: 'mov', base: 106, cima: 2.4, baixo: 0.7 },
  // estilos novos (presets.js)
  ...Object.fromEntries(Object.entries(LEGENDAS_NOVAS).map(([k, v]) => ['est_' + k, { nome: 'Estúdio · ' + v.nome, estilo: k, base: v.base, alt: v.alt }])),
};
export const idDoEstilo = (legenda) => Object.keys(ESTILOS).find(k => ESTILOS[k].estilo === legenda) || null;
export const ehEstilo = (id) => !!ESTILOS[id];
export const ehKaraoke = (id) => legendaPorPalavra(ESTILOS[id]?.estilo || ''); // acompanha a palavra falada
// o que mais muda o desenho com o tempo (o "pop" da legenda palavra por palavra), para quem guarda o desenho
export const chaveExtra = (id, palavras, t) => chaveDaLegenda(ESTILOS[id]?.estilo || '', palavras, t);

// Faixa onde a legenda é desenhada: largura do quadro, altura que cabe 2 linhas com contorno e sombra.
// ancora = altura da legenda no quadro (a dos modelos); y0 = onde essa altura cai dentro da faixa.
// O topo da faixa cai num pixel inteiro do quadro, então o desenho não é reamostrado ao compor.
export function faixa(id, escala = 1) {
  const E = ESTILOS[id]; const px = E.base * escala;
  if (E.estilo === 'mov') {
    const cima = Math.ceil(px * E.cima), baixo = Math.ceil(px * E.baixo), anc = MOV_POS.legenda * H, topo = Math.round(anc - cima);
    return { w: W, h: cima + baixo, y0: anc - topo, ancora: anc, topo };
  }
  const h = 2 * Math.ceil(px * E.alt / 2), anc = H * POS.legenda, topo = Math.round(anc - h / 2);
  return { w: W, h, y0: anc - topo, ancora: anc, topo };
}

// entrada da frase: 90% → 100% do tamanho em `dur` segundos a partir de t0 (a mesma conta do desenho final)
export function fatorDeEntrada(entrada, t) {
  if (!entrada || !(entrada.dur > 0)) return 1;
  return 0.9 + 0.1 * Math.min(1, Math.max(0, (t - entrada.t0) / entrada.dur));
}
// palavra da vez no karaokê (a mesma conta do desenho: acende 50 ms antes de a palavra começar)
export function palavraDaVez(palavras, t) {
  let cur = -1; (palavras || []).forEach((w, i) => { if (w && w.start != null && t >= w.start - 0.05) cur = i; });
  return cur;
}

// desenha a legenda na faixa (g já no tamanho da faixa, em pixels do projeto)
// o = { texto, palavras: [{start}] (tempos no mesmo relógio de t), t, dur (do clipe), cor (da palavra falada), paleta, escala,
//       entrada (0,9 a 1: a frase "assenta" nos primeiros 80 ms; 1 = já assentada) }
export function desenharLegenda(g, id, o) {
  const E = ESTILOS[id]; if (!E) return null;
  const esc = o.escala || 1, F = faixa(id, esc);
  if (!o.texto) return F;
  if (E.estilo === 'mov') { drawCaptionMov(g, o.texto, F.y0, esc); return F; }
  const pal = { ...paletaDe(o.paleta || 'rosa') }; if (o.cor) pal.cor = o.cor;
  drawCaption(g, o.texto, o.t || 0, 0, o.dur || 1, E.estilo, F.y0, o.palavras || [], pal, esc, o.entrada ?? 1);
  return F;
}
