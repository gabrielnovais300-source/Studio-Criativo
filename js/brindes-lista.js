// v111: A LISTA DE BRINDES, uma só para o passo a passo e para o modo completo: foto, nome, o que está acontecendo com o vídeo, enviar,
// trocar, tirar, "outro brinde" e "um vídeo só com todos". O trabalho continua em js/main.js (A = o que ele oferece).
// Cada linha é criada uma vez e só atualizada: redesenhar a lista inteira perdia o clique no botão e o vídeo escolhido.
const VIDEOS = 'video/*,.mp4,.mov,.webm,.m4v';

export function montarListaBrindes({ raiz, ul, mais, todos, A, depois = () => {} }) {
  const linhas = new Map(), tTit = todos.querySelector('b'), tSub = todos.querySelector('small'), tIn = todos.querySelector('input');
  const texto = (e, t) => { if (e.textContent !== t) e.textContent = t; };
  const nome = li => li.querySelector('[data-nome]');

  function criar(id) {
    const li = document.createElement('li'); li.dataset.id = id;
    li.innerHTML = `<span class="ps-br-im"></span><span class="ps-br-tx"><input data-nome placeholder="Nome do brinde, ex.: relógio tático" autocomplete="off"><small></small></span><label class="btn sm"><input type="file" data-vid accept="${VIDEOS}" multiple></label><button type="button" class="ps-x" data-x>×</button>`;
    li.querySelector('label').append(document.createTextNode('')); linhas.set(id, li); return li;
  }
  function ver() {
    const L = A.itensBrinde();
    for (const [id, li] of linhas) if (!L.some(it => it.id === id)) { li.remove(); linhas.delete(id); }
    L.forEach((it, i) => {
      const li = linhas.get(it.id) || criar(it.id), e = A.estadoBrinde(it.id), im = li.firstChild, n = nome(li), b = li.querySelector('label'), x = li.querySelector('[data-x]'), foto = e.img || String(i + 1);
      if (ul.children[i] !== li) ul.insertBefore(li, ul.children[i] || null);
      li.classList.toggle('ok', !!e.ok); li.classList.toggle('falta', !!e.falta);
      if (im.dataset.f !== foto) { im.dataset.f = foto; const f = document.createElement(e.img ? 'img' : 'i'); if (e.img) { f.src = e.img; f.alt = ''; } else f.textContent = foto; im.replaceChildren(f); }
      if (document.activeElement !== n && n.value !== it.nome) n.value = it.nome; // quem está digitando não perde o texto
      n.setAttribute('aria-label', `Nome do brinde ${i + 1}`); texto(li.querySelector('small'), e.txt);
      b.classList.toggle('ghost', !!e.ok); const bt = e.ok ? 'Trocar' : 'Enviar vídeo'; if (b.lastChild.data !== bt) b.lastChild.data = bt;
      x.hidden = L.length < 2; x.setAttribute('aria-label', `Tirar ${it.nome || 'este brinde'}`);
    });
    const comum = A.videoComum(); texto(tTit, comum ? `${comum} · trocar` : 'Tenho um vídeo só com todos'); todos.classList.toggle('has', !!comum); todos.hidden = L.length < 2 && !comum;
    texto(tSub, A.erroTodos() || (L.length < 2 && comum ? 'Como é um brinde só, o vídeo inteiro é dele.' : 'A IA grátis acha cada brinde no vídeo e mostra só o que a voz está falando.'));
  }
  const digitando = () => { const a = document.activeElement; return !!(a && a.matches && a.matches('[data-nome]') && ul.contains(a)); };
  function focar(i) { const li = ul.children[i < 0 ? ul.children.length + i : i]; if (li) nome(li).focus(); }

  // a janela de escolher o vídeo sai sempre DESTE campo, que nunca sai da página enquanto ela está aberta
  const arq = Object.assign(document.createElement('input'), { type: 'file', accept: VIDEOS, multiple: true, hidden: true, tabIndex: -1 }); document.body.append(arq);
  let para = null;
  const enviar = (files, id) => { const f = [...files]; if (f.length && id) { A.receberBrindes(f, id); setTimeout(depois, 60); } };
  const idDe = e => { const li = e.target.closest('[data-id]'); return li && li.dataset.id; };
  arq.addEventListener('change', () => { const f = [...arq.files]; arq.value = ''; enviar(f, para); });
  ul.addEventListener('click', e => {
    const id = idDe(e); if (!id) return;
    if (e.target.closest('[data-x]')) { A.tirarBrinde(id); depois(); return; }
    if (e.target.closest('input[type=file]')) { e.preventDefault(); para = id; arq.value = ''; arq.click(); }
  });
  ul.addEventListener('change', e => {
    const id = idDe(e); if (!id) return;
    if (e.target.matches('[data-nome]')) { A.nomeBrinde(id, e.target.value.trim()); setTimeout(depois, 0); }
    else if (e.target.matches('[data-vid]')) { const f = [...e.target.files]; e.target.value = ''; enviar(f, id); }
  });
  ul.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-nome]')) { e.preventDefault(); e.target.blur(); } });
  ul.addEventListener('focusout', () => setTimeout(depois, 0));
  mais.addEventListener('click', () => { A.novoBrinde(); depois(); ver(); focar(-1); });
  tIn.addEventListener('change', () => { const f = [...tIn.files]; tIn.value = ''; enviar(f, 'todos'); });
  for (const [ev, on] of [['dragover', 1], ['dragleave', 0], ['drop', 0]]) raiz.addEventListener(ev, e => {
    const li = e.target.closest('[data-id]'), z = li && ul.contains(li) ? li : e.target.closest('.ps-todos'); e.preventDefault(); if (!z) return; z.classList.toggle('over', !!on); if (ev !== 'drop') return;
    enviar(e.dataTransfer && e.dataTransfer.files || [], z === todos ? 'todos' : z.dataset.id);
  });
  return { ver, digitando, focar };
}
