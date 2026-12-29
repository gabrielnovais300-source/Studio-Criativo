// Entrada do Estúdio de Criativos: abre o projeto que o estúdio montou, devolve o vídeo exportado e leva de volta.
import { store } from '../core/store.js';
import * as storage from '../core/storage.js';
import { h } from '../core/util.js';
import { confirmDlg, toast } from '../ui/common.js';
import { entrega } from './midia.js';

let assinar = null;
try { ({ assinar } = await import('../../../js/ponte.js?v=88')); } catch (e) { console.warn('[estúdio] ponte indisponível', e); }

/**
 * Abre o projeto entregue pelo estúdio. Regra:
 *  · timeline nunca mexida à mão → sempre refeita a partir do estúdio;
 *  · mexida à mão e o estúdio não mudou → abre como você deixou;
 *  · mexida à mão e o estúdio mudou → pergunta.
 * → true se abriu um projeto do estúdio.
 */
export async function receber({ openProject, save }) {
  const E = entrega(); if (!E || !E.projeto) return false;
  const novo = JSON.parse(JSON.stringify(E.projeto));
  const aberto = store.project && store.project.id === novo.id && store.project.estudio ? store.project : null;
  let salvo = null;
  if (!aberto) { try { salvo = await storage.loadProject(novo.id); } catch { salvo = null; } }
  const base = aberto || salvo; let usar = novo;
  if (base && assinar && base.estudio && base.estudio.assinatura) {
    const hOrig = base.estudio.assinatura, editado = assinar(base) !== hOrig, mudou = novo.estudio.assinatura !== hOrig;
    if (!mudou) usar = base;
    else if (editado) {
      const refazer = await confirmDlg('Os takes mudaram no estúdio',
        'Você já mexeu nesta timeline e, depois disso, a seleção de takes, a legenda ou os selos mudaram no estúdio. Refazer a partir do estúdio apaga o que você mudou aqui.',
        'Refazer a partir do estúdio', 'Manter a minha timeline');
      usar = refazer ? novo : base;
    }
  }
  if (usar !== aberto) { await openProject(usar, true); try { await save(false); } catch {} }
  const r = usar.estudio && usar.estudio.resumo;
  const n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
  if (usar === novo && r) toast(`Timeline montada: ${n(r.takes, 'take', 'takes')}, ${n(r.legendas, 'legenda', 'legendas')}, ${n(r.selos, 'selo', 'selos')}. Cada corte no mesmo quadro do estúdio.`, 'ok', 5200);
  else if (usar !== novo) toast('Timeline aberta como você deixou.', 'ok');
  try { E.aberto && E.aberto({ id: usar.id, refeito: usar === novo }); } catch {}
  return true;
}

/** Aberta pela aba Timeline, sem nenhum criativo montado. */
export const solta = () => { const E = entrega(); return !!E && !E.projeto; };

/** Botão "← Estúdio" na barra de cima (só quando a timeline está aberta dentro do estúdio). */
export function botaoVoltar(save) {
  if (!entrega()) return null;
  return h('button.btn.small.voltar-btn', { title: 'Voltar ao Estúdio de Criativos (a timeline fica salva)', onclick: async () => { try { await save(false); } catch {} const E = entrega(); if (E && E.voltar) E.voltar(); } }, '← Estúdio');
}

/** Entrega ao estúdio o vídeo exportado aqui (ele aparece na etapa Exportar e entra na leva). */
export function exportado(blob, nome, soUmTrecho = false) {
  const E = entrega(); if (!E || !E.exportado) return;
  try { E.exportado(blob, nome, JSON.parse(JSON.stringify(store.project)), soUmTrecho); } catch (e) { console.warn('[estúdio] não consegui entregar o vídeo', e); }
}

/** Taxa de bits padrão da exportação quando o projeto veio do estúdio (9 Mbps, como no "Gravar vídeo final"). */
export const mbpsDoEstudio = () => (store.project.estudio && store.project.estudio.mbps) || 0;

export function instalar({ openProject, save }) {
  window.__fluxcut = {
    store, receber: () => receber({ openProject, save }), salvar: () => save(false),
    // quadro exato no tempo t (PNG), como a exportação desenha: serve para conferir contra o estúdio
    quadro: async (t, width, height) => (await import('../engine/export.js')).exportStill({ width: width || store.project.settings.width, height: height || store.project.settings.height, t }),
    contaDosQuadros: async () => ({ ...(await import('./quadros.js')).conta }),
    contaDaPrevia: async () => (await import('./aquecer.js')).previa,
  };
}
