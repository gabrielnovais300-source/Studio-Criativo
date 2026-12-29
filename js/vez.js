// v105: UMA TAREFA PESADA POR VEZ. Transcrição (Whisper), leitura dos takes, separação dos vídeos crus, prova e apagador de escrita e
// a IA do computador (Ollama ou Qwen) disputam a mesma placa de vídeo e, no Mac, a mesma memória. Rodando juntas, passavam da memória
// do computador: tela preta e reinício. Aqui elas entram numa fila só: a próxima começa quando a anterior acaba, e antes de um modelo
// grande abrir, os outros que estão parados saem da memória. As contas são as mesmas; muda só a ordem.
//
// Regra para não travar: quem está com a vez NUNCA pede a vez de novo lá dentro (por isso só as pontas usam isto: um pedido ao modelo,
// a leitura de um vídeo, a transcrição de um áudio).
const fila = [], modelos = new Map(); let dono = null, ordem = 0;
const agora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// ---------- modelos na memória ----------
// nome → { grande, aberto(), emUso(), soltar() }. "grande" = perto de 1 GB para cima (Whisper Turbo, Ollama, Qwen): quem está parado sai
// antes de outro modelo entrar, e nunca ficam dois grandes juntos
export function registrarModelo(nome, m) { modelos.set(nome, m); }
async function liberar(quem) {
  const eu = modelos.get(quem) || {}; let saiu = false;
  for (const [nome, m] of modelos) {
    if (nome === quem) continue;
    try { if (!m.aberto() || m.emUso() || !(eu.grande || m.grande)) continue; await m.soltar(); saiu = true; anotar('soltou', nome); } catch (e) { console.info('não soltou', nome, e && e.message || e); }
  }
  if (saiu) await dormir(300); // o navegador devolve a memória da placa um instante depois
}

// ---------- a fila ----------
// prio maior passa na frente. juntos: quantos pedidos IGUAIS podem dividir a mesma vez (só para o que roda no processador, em núcleos
// separados). limite: se quem está com a vez passar disto, os outros deixam de esperar (nunca trava o estúdio)
export function pesado(nome, fn, { modelo = '', prio = 0, juntos = 1, limite = 240000, signal = null } = {}) {
  return new Promise((ok, erro) => {
    const t = { nome, fn, modelo, prio, juntos, limite, n: ++ordem, ok, erro, signal };
    if (signal) { if (signal.aborted) { erro(parado()); return; } t.ab = () => { const i = fila.indexOf(t); if (i >= 0) { fila.splice(i, 1); erro(parado()); } }; signal.addEventListener('abort', t.ab, { once: true }); }
    fila.push(t); girar();
  });
}
const parado = () => { try { return new DOMException('cancelado', 'AbortError'); } catch { const e = new Error('cancelado'); e.name = 'AbortError'; return e; } };
function girar() {
  while (fila.length) {
    let i = 0; for (let k = 1; k < fila.length; k++) if (fila[k].prio > fila[i].prio || (fila[k].prio === fila[i].prio && fila[k].n < fila[i].n)) i = k;
    const t = fila[i]; if (dono && !(dono.nome === t.nome && dono.ativos < t.juntos)) return; // o próximo é outro (ou não cabe mais): espera a vez acabar
    fila.splice(i, 1); rodar(t);
  }
}
function rodar(t) {
  if (t.signal && t.ab) t.signal.removeEventListener('abort', t.ab);
  const novo = !dono, eu = dono || (dono = { nome: t.nome, ativos: 0, desde: agora() }), t0 = agora(); eu.ativos++;
  if (novo) eu.pronto = liberar(t.modelo || t.nome);
  let solto = false; const passar = () => { if (solto) return; solto = true; clearTimeout(rel); eu.ativos--; if (!eu.ativos && dono === eu) dono = null; girar(); };
  const rel = setTimeout(() => { anotar('demorou', t.nome); passar(); }, t.limite);
  (async () => {
    try { await eu.pronto; anotar('começou', t.nome); t.ok(await t.fn()); } catch (e) { t.erro(e); }
    finally { anotar('acabou', t.nome, agora() - t0); passar(); }
  })();
}
export const estado = () => ({ dono: dono && dono.nome, ha: dono ? Math.round(agora() - dono.desde) : 0, fila: fila.map(t => t.nome) });

// leituras leves de quadro na página (um <video> parado num instante): só esperam um pouco se a placa estiver ocupada
export async function lendoQuadros(fn) { const t0 = Date.now(); while (dono && dono.nome === 'transcrição' && Date.now() - t0 < 2500) await dormir(200); return fn(); }

// ---------- pausa que funciona com a aba em segundo plano (o navegador atrasa os relógios da página, os do worker não) ----------
let rel = null, relN = 0; const relP = new Map();
export function dormir(ms) {
  if (rel === null) { try { rel = new Worker(URL.createObjectURL(new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' }))); rel.onmessage = e => { const f = relP.get(e.data); if (f) { relP.delete(e.data); f(); } }; rel.onerror = () => { rel = false; for (const f of relP.values()) f(); relP.clear(); }; } catch { rel = false; } }
  if (!rel) return new Promise(r => setTimeout(r, ms));
  return new Promise(r => { const i = ++relN; relP.set(i, r); rel.postMessage([i, ms]); });
}

// ---------- caixa-preta ----------
// O que estava rodando, gravado no navegador ANTES de cada etapa pesada. Se o computador cair no meio, na próxima abertura o estúdio
// sabe em que etapa foi, avisa e liga o modo leve (as mesmas contas, em porções menores e com mais respiro).
const CAIXA = 'estudio-caixa-preta', LEVE = 'estudio-modo-leve'; let linhas = [], gravou = 0;
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const anterior = typeof localStorage === 'undefined' ? null : ler(CAIXA);
function anotar(o, nome, ms) {
  linhas.push({ t: Date.now(), o, nome, ...(ms != null ? { s: +(ms / 1000).toFixed(1) } : {}) }); if (linhas.length > 60) linhas = linhas.slice(-60);
  if (o === 'acabou' && fila.length === 0) gravar(''); else if (o === 'começou' && (nome !== gravou.nome || Date.now() - gravou.t > 1500)) { gravou = { nome, t: Date.now() }; gravar(nome); }
}
if (typeof window !== 'undefined') setInterval(() => { if (dono) gravar(dono.nome); }, 4000); // batimento: outra aba do estúdio trabalhando não é uma queda
function gravar(fazendo) { try { localStorage.setItem(CAIXA, JSON.stringify({ fazendo, t: Date.now(), linhas: linhas.slice(-30) })); } catch {} }
export const caixaPreta = () => ({ agora: { fazendo: dono && dono.nome, linhas }, anterior });
if (typeof window !== 'undefined') {
  // fechar ou recarregar a página de propósito não é queda
  window.addEventListener('pagehide', () => { const c = ler(CAIXA); if (c && c.fazendo && dono) { try { localStorage.setItem(CAIXA, JSON.stringify({ ...c, fazendo: '', saiu: true })); } catch {} } });
  window.__vez = { pesado, registrarModelo, estado, caixaPreta };
}
// caiu no meio de uma etapa pesada da última vez? (sem pagehide: o computador reiniciou, o navegador ou a aba morreu)
export const caiuEm = anterior && anterior.fazendo && Date.now() - anterior.t > 12000 ? { etapa: anterior.fazendo, quando: anterior.t } : null;
if (caiuEm) { try { localStorage.setItem(LEVE, String(Date.now())); localStorage.setItem(CAIXA, JSON.stringify({ ...anterior, fazendo: '' })); } catch {} }
export const modoLeve = () => { try { const t = +localStorage.getItem(LEVE); return !!t && Date.now() - t < 30 * 864e5; } catch { return false; } }; // vale por 30 dias depois da última queda
export const definirModoLeve = (v) => { try { if (v) localStorage.setItem(LEVE, String(Date.now())); else localStorage.removeItem(LEVE); } catch {} };
