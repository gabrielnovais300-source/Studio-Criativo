// Estúdio de Criativos ⇄ timeline: o que o estúdio entrega quando abre esta página dentro dele.
// O estúdio deixa em window.__estudioTimeline o projeto montado e os arquivos (os mesmos que já estão abertos
// lá); a timeline usa esses arquivos direto da memória, sem copiar nada para o armazenamento do navegador.
const cache = new Map();

export function entrega() {
  try { if (window.parent !== window && window.parent.__estudioTimeline) return window.parent.__estudioTimeline; } catch { /* outra origem */ }
  try { if (window.opener && window.opener.__estudioTimeline) return window.opener.__estudioTimeline; } catch { /* outra origem */ }
  return null;
}
export const dentroDoEstudio = () => !!entrega();

/** Arquivo de uma mídia entregue pelo estúdio (ou null). Refeito neste documento para valer como Blob aqui. */
export function midiaDoEstudio(id) {
  const e = entrega(), b = e && e.midia && e.midia.get ? e.midia.get(id) : null;
  if (!b || typeof b.size !== 'number') return null;
  const c = cache.get(id);
  if (c && c.origem === b) return c.arq;
  const arq = new File([b], b.name || id, { type: b.type || '', lastModified: b.lastModified || 0 });
  cache.set(id, { origem: b, arq });
  return arq;
}
