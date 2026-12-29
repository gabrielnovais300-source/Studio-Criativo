// v99: o passo a passo. Uma pergunta por tela: quem analisa → áudio → vídeos crus → brindes (se tiver) → os vídeos.
// As caixas de áudio, roteiro e vídeo são as MESMAS do modo completo: elas só mudam de lugar enquanto o passo a passo
// está aberto (e voltam quando a pessoa abre o modo completo). Todo o trabalho continua em js/main.js (A = o que ele oferece).
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NOMES = ['Quem analisa', 'Narração', 'Vídeos', 'Brindes', 'Pronto'];
const MODO_K = 'estudio-modo';

export function montarPassos(A) {
  const S = A.S; let p = 1, voz = false, temBr = null, geraT = 0, conta = null, iniciou = false, mexeuQtd = false, verT = 0, pcTxt = '', vozErro = '';
  const casa = new Map(); // de onde cada caixa saiu
  const levar = (id, para) => { const e = $(id); if (!e || casa.has(id)) return; const m = document.createComment(id); e.before(m); casa.set(id, m); $(para).append(e); };
  const devolver = () => { for (const [id, m] of casa) { m.after($(id)); m.remove(); } casa.clear(); };
  const simples = () => document.body.classList.contains('simples');
  const plural = (n, um, uns) => `${n} ${n === 1 ? um : uns}`;

  // ---------- o que cada passo precisa ----------
  const temAudio = () => !!(S.narration || (S.narrFiles && S.narrFiles.length)), temVideo = () => A.nVideos() > 0;
  const textoRot = () => $('roteiro').value.trim();
  const nAudios = () => temAudio() ? 1 + S.fila.length : 0;
  const gerando = () => A.VMS.rodando, acabou = () => iniciou && !gerando() && A.VMS.itens.length > 0;
  const brOk = () => A.videosBrinde() > 0;

  const TELAS = {
    1: { t: 'Quem analisa os seus vídeos?', s: 'Só o que você escolher trabalha, do começo ao fim. Dá para trocar depois.' },
    2: { t: () => voz ? 'Escreva ou cole os roteiros' : 'Envie a narração', s: () => voz ? 'A voz lê exatamente este texto. Cada roteiro vira um criativo.' : 'Um áudio ou vários. Os silêncios saem sozinhos.' },
    3: { t: 'Envie os vídeos crus', s: 'Todos os do produto, de uma vez. Enquanto você segue, eles viram takes.' },
    4: { t: () => temBr && A.itensBrinde().some(i => i.nome) ? (S.brinde.auto ? `Sua narração cita ${plural(A.itensBrinde().length, 'brinde', 'brindes')}` : 'Mande o vídeo de cada brinde') : temBr ? 'Quais são os brindes?' : 'Este produto tem brinde?',
      s: () => temBr ? 'Cada vídeo aparece na hora em que a voz fala o nome do brinde.' : A.ouvindo() ? 'Ainda estou ouvindo a narração. Se ela citar brindes, os nomes aparecem aqui.' : 'Relógio, cinto, óculos… o que vai de presente junto com o produto.' },
    5: { t: () => gerando() ? 'Gerando os vídeos' : acabou() ? (A.VMS.cancelado ? 'Geração parada' : 'Vídeos prontos') : A.pronto() ? 'Tudo pronto' : 'Preparando', s: () => gerando() ? 'Cada um baixa sozinho assim que fica pronto. Pode deixar rodando.' : acabou() ? 'Eles estão na pasta Downloads.' : A.pronto() ? 'Cada vídeo baixa sozinho assim que fica pronto.' : 'Assim que terminar, os vídeos começam a sair sozinhos.' },
  };
  const tx = v => typeof v === 'function' ? v() : v;

  function ir(n, foco = true) {
    p = Math.max(1, Math.min(5, n)); if (p !== 5) pararConta();
    if (p === 4) entrarBrindes(); if (p === 5) { A.semBrindeSeVazio(temBr === true); A.seguir(); }
    ver(); if (foco) { $('psT').focus({ preventScroll: true }); scrollTo({ top: 0 }); }
  }
  // até onde dá para voltar/avançar pela trilha
  const alcanca = n => n === 1 || (A.motor() && (n === 2 || (temAudio() && (n === 3 || (temVideo() && (n === 4 || (n === 5 && (p >= 4 || iniciou))))))));

  function ver() {
    if (!simples()) return;
    const T = TELAS[p]; $('psT').textContent = tx(T.t); $('psSub').textContent = tx(T.s);
    for (const c of document.querySelectorAll('#passos .ps-corpo')) c.hidden = +c.dataset.ps !== p;
    $('psTrilha').innerHTML = NOMES.map((n, i) => `<li${i + 1 === p ? ' aria-current="step"' : i + 1 < p ? ' data-ok' : ''}><button type="button" data-n="${i + 1}"${alcanca(i + 1) && !gerando() ? '' : ' disabled'}><i>${i + 1}</i><span>${n}</span></button></li>`).join('');
    const volta = $('psVolta'), vai = $('psVai'); volta.hidden = p === 1; volta.textContent = 'Voltar'; vai.disabled = false; vai.className = 'btn pri big';
    if (p === 1) verMotor(vai); if (p === 2) verAudio(vai); if (p === 3) { vai.textContent = 'Continuar'; vai.disabled = !temVideo(); } if (p === 4) verBrindes(vai); if (p === 5) verGerar(vai, volta);
    fundo();
  }
  // uma linha só, no pé da tela, com o que está acontecendo por trás
  function fundo() { const t = p === 5 ? '' : A.agora(); const e = $('psFundo'); if (e.textContent !== t) e.textContent = t; e.hidden = !t; }

  // ---------- 1 · quem analisa ----------
  function verMotor(vai) {
    const m = A.motor(); for (const b of $('psMotor').children) { b.setAttribute('aria-checked', b.dataset.m === m ? 'true' : 'false'); b.disabled = b.dataset.m === 'pc' && !A.temPc(); }
    $('psMclaude').textContent = A.claudeTxt(); $('psMpc').textContent = A.temPc() ? pcTxt : 'Só no site e no app do Mac.'; $('psMlogica').textContent = '';
    vai.textContent = 'Continuar'; vai.disabled = !m;
  }
  async function verPc() { if (!A.temPc() || !(A.motor() === 'pc' || A.temAppMac())) return; const t = await A.pcTxt(); if (t !== pcTxt) { pcTxt = t; if (p === 1) ver(); } }
  $('psMotor').addEventListener('click', async e => { const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; for (const x of $('psMotor').children) x.setAttribute('aria-checked', x === b ? 'true' : 'false'); if (b.dataset.m === 'pc') pcTxt = 'Procurando o Ollama…'; await A.definirMotor(b.dataset.m); ver(); verPc(); });
  $('psMotor').addEventListener('keydown', e => { const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const L = [...$('psMotor').children].filter(b => !b.disabled), i = L.indexOf(document.activeElement); const b = L[(i + d + L.length) % L.length]; b.focus(); b.click(); });

  // ---------- 2 · narração ----------
  function verAudio(vai) {
    $('psAudio').hidden = voz; $('psTemRot').hidden = voz || !A.temVoz(); $('psRot').hidden = !voz;
    if (voz && !A.gerandoVoz() && textoRot() && !S.narrGerada) { vai.textContent = 'Criar a voz'; vai.disabled = false; return; }
    vai.textContent = A.gerandoVoz() ? 'Criando a voz…' : 'Continuar'; vai.disabled = A.gerandoVoz() || !temAudio() || (voz && !S.narrGerada);
  }
  $('psTemRot').addEventListener('click', () => { voz = true; ver(); $('roteiro').focus(); });
  $('psTemAud').addEventListener('click', () => { voz = false; ver(); });
  document.addEventListener('roteiros-prontos', () => { if (simples() && p === 2) { S.narrGerada = false; voz = true; ver(); } }); // Word ou TXT solto na caixa do áudio: abre a tela do roteiro
  $('roteiro').addEventListener('input', () => { if (simples() && p === 2) { S.narrGerada = false; ver(); } });

  // ---------- 4 · brindes ----------
  function entrarBrindes() {
    const c = A.citados();
    const nomes = L => L.map(x => x.nome).join('|'), livre = S.brinde.auto || !S.brinde.itens.some(i => i.nome); // nomes digitados à mão não são trocados
    if (c.length && !brOk() && temBr !== false && livre && nomes(c) !== nomes(S.brinde.itens)) { S.brinde.itens = c.map((b, i) => ({ id: 'b' + (i + 1), nome: b.nome })); S.brinde.auto = true; temBr = true; A.nomesBrinde(); }
    if (temBr === null && (S.brinde.tem || brOk())) temBr = true;
  }
  function verBrindes(vai) {
    $('psTemBr').hidden = !!temBr; $('psBr').hidden = !temBr; if (temBr) listaBrindes();
    const falta = temBr && !brOk(); vai.hidden = temBr === null; if (temBr === null) return;
    vai.textContent = A.lendoBrinde() ? 'Continuar' : falta ? 'Seguir sem brinde' : 'Continuar'; if (falta) vai.className = 'btn big';
  }
  let listaHtml = null;
  function listaBrindes() {
    const ul = $('psBrLista'), at = document.activeElement; if (at && at.closest && at.closest('#psBrLista') && at.matches('input[data-nome]')) return; // digitando: não redesenha
    const L = A.itensBrinde();
    // v110: só redesenha quando algo mudou (a tela confere a cada 0,9 s; redesenhar à toa perdia o clique no botão)
    const html = L.map((it, i) => { const e = A.estadoBrinde(it.id); return `<li data-id="${esc(it.id)}"${e.ok ? ' class="ok"' : ''}><span class="ps-br-im">${e.img ? `<img src="${e.img}" alt="">` : `<i>${i + 1}</i>`}</span><span class="ps-br-tx"><input data-nome value="${esc(it.nome)}" placeholder="Nome do brinde, ex.: relógio tático" aria-label="Nome do brinde ${i + 1}" autocomplete="off"><small>${esc(e.txt)}</small></span><label class="btn sm${e.ok ? ' ghost' : ''}"><input type="file" data-vid accept="video/*,.mp4,.mov,.webm,.m4v" multiple>${e.ok ? 'Trocar' : 'Enviar vídeo'}</label>${L.length > 1 ? `<button type="button" class="ps-x" data-x aria-label="Tirar ${esc(it.nome || 'este brinde')}">×</button>` : ''}</li>`; }).join(''); if (html !== listaHtml) { ul.innerHTML = html; listaHtml = html; }
    const comum = A.videoComum(); $('psTodosT').textContent = comum ? `${comum} · trocar` : 'Tenho um vídeo só com todos'; $('psTodos').classList.toggle('has', !!comum); $('psTodos').hidden = L.length < 2 && !comum;
    const et = A.erroTodos(), tt = et || (L.length < 2 && comum ? 'Como é um brinde só, o vídeo inteiro é dele.' : 'A IA grátis acha cada brinde no vídeo e mostra só o que a voz está falando.'), tE = $('psTodos').querySelector('small'); if (tE.textContent !== tt) tE.textContent = tt;
  }
  $('psTemBr').addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (!b) return; if (b.dataset.b === 'nao') { temBr = false; ir(5); return; } temBr = true; if (!S.brinde.itens.length) S.brinde.itens.push({ id: 'b1', nome: '' }); A.nomesBrinde(); ver(); const i = $('psBrLista').querySelector('input[data-nome]'); if (i && !i.value) i.focus(); });
  const idDe = e => { const li = e.target.closest('[data-id]'); return li && li.dataset.id; };
  $('psBrLista').addEventListener('change', e => { const id = idDe(e); if (!id) return; if (e.target.matches('[data-nome]')) { A.nomeBrinde(id, e.target.value.trim()); setTimeout(ver, 0); } else if (e.target.matches('[data-vid]')) { const f = [...e.target.files]; e.target.value = ''; if (f.length) { A.receberBrindes(f, id); setTimeout(ver, 60); } } });
  $('psBrLista').addEventListener('click', e => { if (!e.target.closest('[data-x]')) return; A.tirarBrinde(idDe(e)); ver(); });
  $('psBrLista').addEventListener('focusout', () => setTimeout(() => { if (p === 4 && simples()) ver(); }, 0));
  $('psBrMais').addEventListener('click', () => { A.novoBrinde(); ver(); const L = $('psBrLista').querySelectorAll('input[data-nome]'); L[L.length - 1].focus(); });
  $('psTodosIn').addEventListener('change', e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) { A.receberBrindes(f, 'todos'); setTimeout(ver, 60); } });
  for (const [ev, on] of [['dragover', 1], ['dragleave', 0], ['drop', 0]]) $('psBr').addEventListener(ev, e => {
    const z = e.target.closest('#psBrLista [data-id], #psTodos'); e.preventDefault(); if (!z) return; z.classList.toggle('over', !!on); if (ev !== 'drop') return;
    const f = [...(e.dataTransfer && e.dataTransfer.files || [])]; if (f.length) { A.receberBrindes(f, z.id === 'psTodos' ? 'todos' : z.dataset.id); setTimeout(ver, 60); } });

  // ---------- 5 · gerar ----------
  const alvo = () => A.VMS.rodando || acabou() ? (A.total() || A.VMS.itens.length) : A.pedidos();
  function verGerar(vai, volta) {
    const I = A.VMS.itens, feitos = I.filter(i => i.estado === 'ok' || i.estado === 'aviso').length, N = alvo(), g = gerando(), fim = acabou(), pronto = A.pronto();
    $('psN').textContent = feitos; $('psDe').textContent = `de ${plural(N, 'vídeo pronto', 'vídeos prontos')}`; $('psBar').style.width = `${Math.round(100 * (g || fim ? Math.max(A.fracao(), feitos / Math.max(1, N)) : pronto ? 0 : A.preparo()))}%`;
    const nos = $('psLista'); const html = Array.from({ length: Math.min(N, 60) }, (_, i) => { const it = I[i], e = it ? it.estado : 'fila', nome = it ? it.nome : A.nomeDe(i), im = it && it.capa; return `<li data-e="${e}"><button type="button" data-nome="${esc(nome)}"${e === 'erro' && !g ? '' : ' disabled'} title="${esc(it ? it.txt || '' : 'na fila')}">${im ? `<img src="${im}" alt="">` : ''}<b>${esc(nome)}</b><span>${{ ok: 'baixado', aviso: 'baixado', fazendo: 'gravando', erro: 'refazer' }[e] || ''}</span></button></li>`; }).join('');
    if (nos.dataset.h !== html) { nos.innerHTML = html; nos.dataset.h = html; }
    $('psOpg').hidden = g || fim; if (document.activeElement !== $('psQtd')) $('psQtd').value = A.pedidos(); $('psMus').innerHTML = A.musicaTxt();
    $('psAgora').textContent = g || fim ? A.geracaoTxt() : pronto ? '' : A.agora() || 'Preparando…';
    volta.textContent = g ? 'Cancelar' : 'Voltar'; volta.hidden = fim;
    if (g) { vai.textContent = A.VMS.pausado ? 'Continuar' : 'Pausar'; vai.className = 'btn big'; }
    else if (fim) vai.textContent = 'Começar outro produto';
    else { vai.textContent = !pronto ? 'Preparando…' : conta ? `Gerar os ${N} vídeos (${conta.s})` : `Gerar os ${N} vídeos`; vai.disabled = !pronto; }
  }
  $('psQtd').addEventListener('input', () => { mexeuQtd = true; pararConta(); A.definirQtd(+$('psQtd').value); });
  $('psQtd').addEventListener('change', () => { ver(); if (A.pronto() && !iniciou) contar(8); });
  $('psLista').addEventListener('click', e => { const b = e.target.closest('[data-nome]'); if (b) A.refazer(b.dataset.nome); });
  function pararConta() { if (conta) { clearInterval(conta.t); conta = null; } }
  function contar(s = 5) { if (conta || iniciou || gerando()) return; conta = { s, t: setInterval(() => { conta.s--; if (conta.s <= 0) { gerar(); return; } ver(); }, 1000) }; ver(); }
  function gerar() { pararConta(); if (gerando()) return; iniciou = true; A.gerar(); setTimeout(ver, 80); }

  // ---------- botões do pé ----------
  $('psVai').addEventListener('click', () => {
    if (p === 2 && voz && !S.narrGerada) { vozErro = ''; A.criarVoz().then(() => { ver(); if (p === 2 && S.narrGerada) ir(3); }).catch(e => { vozErro = String(e && e.message || e); ver(); }); setTimeout(ver, 60); return; }
    if (p < 5) { ir(p + 1); return; }
    if (gerando()) { A.pausar(); setTimeout(ver, 40); return; }
    if (acabou()) { A.recomecar(); return; }
    gerar();
  });
  $('psVolta').addEventListener('click', () => { if (p === 5 && gerando()) { A.cancelar(); setTimeout(ver, 100); return; } if (p === 4 && temBr && !brOk() && !S.brinde.auto) { temBr = null; ver(); return; } ir(p - 1); });
  $('psTrilha').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b && !b.disabled) ir(+b.dataset.n); });

  // ---------- trocar de modo ----------
  function modo(v, { ir: vaiPara = true } = {}) {
    const s = v !== 'completo'; try { localStorage.setItem(MODO_K, s ? 'simples' : 'completo'); } catch {}
    document.body.classList.toggle('simples', s); $('btnModo').textContent = s ? 'Modo completo' : 'Passo a passo';
    if (s) { levar('dropNarr', 'psAudio'); levar('pGen', 'psRotIn'); levar('vidBox1', 'psVideo'); levar('publicoNarr', 'psPub'); $('pGen').hidden = false; A.go('passos'); if (gerando() || A.VMS.itens.length) { iniciou = true; p = 5; } ver(); verPc(); }
    else { pararConta(); devolver(); A.abaAudio(); if (vaiPara) A.go(gerando() ? 's6' : temVideo() || temAudio() ? 's6' : 'home'); }
  }
  $('btnModo').addEventListener('click', () => modo(simples() ? 'completo' : 'simples'));
  document.addEventListener('motor', () => { ver(); });

  let tick = 0;
  setInterval(() => { if (!simples() || document.visibilityState !== 'visible') return; tick++; if (p === 5 && !iniciou && !conta && !gerando() && A.pronto() && document.activeElement !== $('psQtd')) contar(mexeuQtd ? 8 : 5); if (p === 5 || p === 4 || (p === 2 && voz)) ver(); else fundo(); if (p === 4 && temBr === null && tick % 2 === 0) { entrarBrindes(); if (temBr) ver(); } if (p === 1 && tick % 4 === 0) verPc(); }, 900);

  let salvo = 'simples'; try { salvo = localStorage.getItem(MODO_K) === 'completo' ? 'completo' : 'simples'; } catch {}
  return {
    simples, ver: () => { clearTimeout(verT); verT = setTimeout(ver, 30); }, modo, inicio: () => modo(salvo, { ir: false }), salvo,
    liberado: () => p === 5,
    // tudo pronto (áudio, takes e brindes): começa sozinho, com uns segundos para mudar a quantidade
    pronto: () => { ver(); if (p === 5 && !iniciou) contar(mexeuQtd ? 8 : 5); },
  };
}
