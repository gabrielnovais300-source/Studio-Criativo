// Legenda no padrão do estúdio dentro da timeline: o clipe de legenda com um estilo "Estúdio · …" é desenhado
// pela mesma função que escreve a legenda no vídeo final do estúdio (js/ponte-legenda.js), então sai igual.
// Também traz o "cobrir com o fundo ao redor" que o estúdio usa para esconder letreiro queimado no vídeo cru.
import { canvas, clamp } from '../core/util.js';
import { mediaEvents } from '../engine/media.js';

let L = null, preencher = null, fontes = false;
try {
  L = await import('../../../js/ponte-legenda.js?v=77');
  ({ preencher } = await import('../../../js/textos.js?v=77'));
} catch (e) { console.warn('[estúdio] estilos de legenda do estúdio indisponíveis', e); }

// as letras do estúdio (Montserrat e Poppins dos modelos): depois de carregadas, a legenda é redesenhada
if (L && typeof document !== 'undefined' && document.fonts) {
  document.fonts.ready
    .then(() => Promise.all(['900 93px Montserrat', '800 97px Montserrat', 'italic 700 86px Montserrat', 'italic 600 106px Poppins', '400 128px "Bebas Neue"', '400 150px Anton', 'italic 800 82px "Playfair Display"', '700 104px Caveat'].map((f) => document.fonts.load(f).catch(() => null))))
    .then(() => { fontes = true; mediaEvents.emit('updated', 'fonts'); });
}

export const estiloDoEstudio = (id) => !!(L && L.ehEstilo(id));
export const nomesDosEstilos = () => (L ? Object.fromEntries(Object.entries(L.ESTILOS).map(([k, v]) => [k, v.nome])) : {});

/** Fonte da legenda (como o renderText da timeline devolve): { img, w, h } em pixels do projeto. */
export function legendaDoEstudio(clip, local, cache) {
  const C = clip.caption, T = clip.text, E = L.ESTILOS[C.style];
  const escala = clamp((T.size || E.base) / E.base, 0.2, 4);
  const ws = C.words || [], texto = ws.length ? ws.map((w) => w.text).join(' ') : (T.content || '');
  const cur = L.ehKaraoke(C.style) ? L.palavraDaVez(ws, local) : -1;
  const entrada = L.ESTILOS[C.style].estilo === 'mov' ? 1 : L.fatorDeEntrada(C.entrada, local);
  const extra = L.chaveExtra ? L.chaveExtra(C.style, ws, local) : 0;
  const key = JSON.stringify([C.style, texto, cur, escala, C.highlight, fontes, ws.length ? 0 : clip.duration, entrada, extra]);
  const ent = cache.get(clip.id);
  if (ent && ent.key === key) return ent.src;
  const F = L.faixa(C.style, escala);
  const c = ent?.c || canvas(4, 4); c.width = F.w; c.height = F.h;
  const g = c.getContext('2d');
  L.desenharLegenda(g, C.style, { texto, palavras: ws, t: local, dur: clip.duration, cor: C.highlight, escala, entrada });
  const src = { img: c, w: F.w, h: F.h };
  cache.set(clip.id, { key, c, src, w: F.w, h: F.h });
  return src;
}

/** Cobre um retângulo com o fundo ao redor (o mesmo preenchimento do estúdio). false = indisponível. */
export function cobrirComFundo(ctx, x, y, w, h) {
  if (!preencher) return false;
  preencher(ctx, x, y, w, h); return true;
}
