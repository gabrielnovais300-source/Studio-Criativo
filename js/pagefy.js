// Estúdio dentro da Pagefy: o mesmo menu das outras telas (Gerador, Copy Studio, Garimpo) e o produto que vem de lá.
// A aba Criativos da Pagefy abre este site com o produto depois do # do endereço (public/criativos/index.html da Pagefy).
// Não aparece no app do Mac nem dentro do Claude. Se este arquivo falhar, o estúdio funciona igual a antes.
// Para mudar uma aba, mude também na Pagefy: MenuPagefy.tsx, copy-studio/index.html e pulso/menu.js.
(() => {
  const FORA = !!(window.__estudioApp || window.claude) || !/^https?:$/.test(location.protocol);
  const K = 'pagefy-produto', K_TODOS = 'pagefy-produtos', K_VISTO = 'pagefy-visto';
  const ler = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const por = (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch {} };
  const txt = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
  const lista = (v, n, tam) => (Array.isArray(v) ? v : []).map(t => txt(t, tam)).filter(Boolean).slice(0, n);
  const limpo = (p) => p && txt(p.nome, 160) ? { nome: txt(p.nome, 160), origem: txt(p.origem, 20), secao: p.secao === 'masculino' ? 'masculino' : 'feminino', oferta: txt(p.oferta, 200), preco: txt(p.preco, 20), desconto: txt(p.desconto, 4), cores: lista(p.cores, 12, 40), infos: txt(p.infos, 900), pontos: lista(p.pontos, 10, 400), roteiros: lista(p.roteiros, 20, 1500) } : null;
  // identidade do que chegou: mudou o produto ou algum roteiro, o cartão volta a aparecer
  const marca = (p) => { let h = 5381; for (const c of JSON.stringify([p.nome, p.preco, p.oferta, p.roteiros])) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); };

  // ---------- chegada (roda no <head>, antes do tema e do app) ----------
  // aba Timeline das outras telas: abre o editor sozinho, sem passar pelas etapas
  const querTl = location.hash === '#timeline'; if (querTl) try { history.replaceState(null, '', location.pathname + location.search); } catch {}
  const m = /^#pagefy=([\w-]+)$/.exec(location.hash);
  if (m) {
    try {
      const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
      if (o.auto === true) try { sessionStorage.setItem('pagefy-auto', '1'); } catch {}
      if (o.publico === 'masculino' || o.publico === 'feminino') try { sessionStorage.setItem('pagefy-publico', o.publico); } catch {}
      const L = lista_produtos(o); if (L.length) { por(K_TODOS, L); por(K, L[0]); } else { try { localStorage.removeItem(K_TODOS); localStorage.removeItem(K); } catch {} }
      if (o.tema === 'claro' || o.tema === 'escuro') por('estudio-tema', o.tema === 'claro' ? 'light' : 'dark');
    } catch {}
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
  }
  function lista_produtos(o) { return (o && Array.isArray(o.produtos) ? o.produtos : []).slice(0, 2).map(limpo).filter(Boolean); }

  // ---------- menu (chamado logo depois do topo) ----------
  let mexeu = false; // já há arquivo nesta tela: sair daqui perderia o trabalho
  window.pagefyMenu = () => {
    const topo = document.querySelector('header.top'), marcaEst = topo && topo.querySelector('.brand');
    if (FORA || !marcaEst || topo.querySelector('.pgm')) return;
    const c = document.createElement('template'); c.innerHTML = MENU; marcaEst.before(c.content); topo.classList.add('com-pgm');
    topo.querySelector('#pgmAqui').onclick = () => marcaEst.click();
    topo.querySelector('#pgmTl').onclick = (e) => timeline(e.currentTarget);
    document.addEventListener('change', e => { if (e.target.type === 'file') mexeu = true; }, true);
    document.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files.length) mexeu = true; }, true);
    topo.addEventListener('click', e => { const a = e.target.closest('.pgm a,.pgm-marca'); if (a) { a.target = mexeu ? '_blank' : ''; a.rel = 'noopener'; } }, true); // com vídeo aberto, a Pagefy abre em outra guia
  };

  // ---------- cartão do produto ----------
  const $ = (id) => document.getElementById(id);
  const el = (t, p = {}, ...f) => { const e = Object.assign(document.createElement(t), p); e.append(...f.filter(Boolean)); return e; };
  function cartao() {
    if (FORA || !$('main') || !$('roteiro')) return;
    const L = (ler(K_TODOS) || []).map(limpo).filter(Boolean), p = L[0]; if (!p || ler(K_VISTO) === marca(p)) return;
    const n = p.roteiros.length, qtd = el('select', { id: 'pgmQtd' }), st = el('p', { className: 'pgm-st', hidden: true }); st.setAttribute('role', 'status');
    for (let i = 1; i <= (n || 6); i++) qtd.append(el('option', { value: i, textContent: i, selected: i === (n ? Math.min(4, n) : 2) }));
    const usar = el('button', { type: 'button', className: 'btn pri', textContent: n ? 'Usar os roteiros' : 'Criar os roteiros' }), nao = el('button', { type: 'button', className: 'btn', textContent: 'Agora não' });
    const dados = [p.secao === 'masculino' ? 'Masculino' : 'Feminino', p.oferta, p.preco && (/R\$/.test(p.preco) ? p.preco : 'R$ ' + p.preco), n ? n + (n > 1 ? ' roteiros prontos' : ' roteiro pronto') : 'sem roteiros ainda'].filter(Boolean).join(' · ');
    const cx = el('section', { className: 'pgm-prod', id: 'pgmProd' }, el('div', { className: 'pgm-pt' }, el('small', { textContent: 'Produto da Pagefy' + (p.origem ? ' · ' + p.origem : '') }), el('b', { textContent: p.nome }), el('span', { textContent: dados })),
      el('div', { className: 'pgm-pa' }, el('label', { htmlFor: 'pgmQtd', textContent: 'Quantos criativos' }), qtd, usar, nao), st);
    cx.setAttribute('aria-label', 'Produto que veio da Pagefy');
    if (L[1]) { const o = el('button', { type: 'button', className: 'pgm-ou', textContent: 'Usar outro: ' + L[1].nome + ' (' + L[1].origem + ')' }); o.onclick = () => { por(K_TODOS, [L[1], L[0]]); por(K, L[1]); cx.remove(); cartao(); }; cx.append(o); }
    const dizer = (t) => { st.textContent = t; st.hidden = !t; };
    const fechar = () => { por(K_VISTO, JSON.stringify(marca(p))); cx.remove(); };
    nao.onclick = fechar;
    usar.onclick = async () => {
      usar.disabled = true;
      try {
        const pub = document.querySelector('#publicoNarr [data-v="' + (p.secao === 'masculino' ? 'H' : 'M') + '"]'); if (pub && pub.getAttribute('aria-pressed') !== 'true') pub.click();
        for (const [id, v] of [['preco', p.preco], ['desconto', p.desconto]]) if (v && $(id) && !$(id).value.trim()) { $(id).value = v.replace(/^R\$\s*/, ''); $(id).dispatchEvent(new Event('input', { bubbles: true })); }
        const antes = todos();
        if (n) { // entra pelo mesmo caminho de "Abrir Word ou TXT": pergunta se já houver roteiro, e tem o Desfazer
          const dt = new DataTransfer(); dt.items.add(new File([p.roteiros.slice(0, +qtd.value).map((t, i) => 'ROTEIRO ' + (i + 1) + '\n' + t).join('\n\n')], 'roteiros da Pagefy.txt', { type: 'text/plain' }));
          const era = mexeu; $('rotArq').files = dt.files; $('rotArq').dispatchEvent(new Event('change', { bubbles: true })); mexeu = era;
          if (!await ate(() => todos() !== antes, 60000)) { usar.disabled = false; return; }
        } else {
          por(K, p); $('pfN').value = [...$('pfN').options].some(o => o.value === qtd.value) ? qtd.value : '4';
          dizer('Criando os roteiros. Leva alguns segundos.'); $('btnPfRot').click();
          await ate(() => /\b(ok|err)\b/.test($('stPf').className), 180000);
          if (/\berr\b/.test($('stPf').className) || todos() === antes) { dizer($('stPf').textContent || 'Não consegui criar os roteiros. Tente de novo.'); usar.disabled = false; return; }
        }
        abrirRoteiros = true; mostrar(); fechar();
      } catch (e) { dizer('Não consegui usar os roteiros: ' + (e.message || e)); usar.disabled = false; }
    };
    $('main').prepend(cx); if (scrollY < 400) scrollTo(0, 0);
    // aberto pelo piloto do Copy Studio: com o estúdio sem roteiro nenhum, eles entram sozinhos, todos
    let auto = false; try { auto = sessionStorage.getItem('pagefy-auto') === '1'; sessionStorage.removeItem('pagefy-auto'); } catch {}
    if (auto && n && !todos().replace(/\u0000/g, '').trim()) { qtd.value = String(n); usar.click(); }
  }
  const todos = () => [$('roteiro').value, ...[...document.querySelectorAll('#rotExtras textarea')].map(t => t.value)].join('\u0000');
  const ate = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms;) { if (f()) return true; await new Promise(r => setTimeout(r, 150)); } return false; };
  // no passo a passo, a tela da narração abre pedindo o áudio: com os roteiros no lugar, ela já abre neles
  let abrirRoteiros = false;
  const mostrar = () => { const b = $('psTemRot'); if (abrirRoteiros && b && b.getClientRects().length) { abrirRoteiros = false; b.click(); } };
  // o app põe #passos no endereço durante a abertura e o Chrome rola até lá, escondendo o cartão: volta ao começo
  if (!FORA) addEventListener('load', () => setTimeout(() => { if ($('pgmProd') && scrollY < 600) scrollTo(0, 0); }, 60));
  // ---------- Timeline (opcional): o mesmo editor da etapa Exportar ----------
  // Com um criativo montado, abre nele. Sem nenhum, abre vazio (9:16) para você trazer os seus vídeos. Não muda nem trava etapa nenhuma.
  async function timeline(botao) {
    const T = window.__tl, fr = $('tlFrame'), tela = $('tlTela'); if (!T || !fr || !tela) return;
    if ($('btnTl6') && !$('btnTl6').disabled) return void T.abrir(null, botao);
    const prontos = [...document.querySelectorAll('[data-q="tl"]')]; if (prontos.length) return void prontos.at(-1).click();
    const E = T.estado, fechar = () => { try { const w = fr.contentWindow; w && w.__fluxcut && w.__fluxcut.salvar(); } catch {} if (E.historia) history.back(); };
    tela.hidden = false; document.body.classList.add('tl-aberta'); $('tlEspera').hidden = false; $('tlMsg').textContent = 'Abrindo a timeline…'; $('tlSub').textContent = 'Traga os seus vídeos e áudios para dentro dela. O estúdio continua igual aqui atrás.';
    for (const x of document.body.children) if (x !== tela && x.id !== 'toasts' && !/^(DIALOG|SCRIPT)$/.test(x.tagName)) x.inert = true; // igual ao estúdio: o que fica atrás não recebe foco
    E.foco = botao || $('pgmTl'); if (!E.historia) try { history.pushState({ timeline: true }, ''); E.historia = true; } catch {}
    window.__estudioTimeline = { voltar: fechar }; // sem projeto: o editor abre o último que você fez nele, ou um novo
    if (!(E.viva && fr.contentWindow && fr.contentWindow.__fluxcut)) { E.viva = true; fr.src = 'timeline/index.html?v=109'; }
    if (await ate(() => { try { return !!fr.contentWindow.__fluxcut; } catch { return false; } }, 25000)) { $('tlEspera').hidden = true; try { fr.focus(); } catch {} }
    else { $('tlMsg').textContent = 'A timeline está demorando para abrir.'; $('tlSub').textContent = 'Volte ao estúdio e tente de novo.'; }
  }
  addEventListener('DOMContentLoaded', () => { // o app (módulo) já rodou aqui
    // público escolhido no Garimpo ou no Copy Studio: já chega marcado aqui, enquanto não há roteiro nem vídeo na tela
    try { const pb = sessionStorage.getItem('pagefy-publico'); sessionStorage.removeItem('pagefy-publico'); const bt = pb && !todos().replace(/\u0000/g, '').trim() && document.querySelector('#publicoNarr [data-v="' + (pb === 'masculino' ? 'H' : 'M') + '"]'); if (bt && bt.getAttribute('aria-pressed') !== 'true') bt.click(); } catch {}
    if (querTl && !FORA) setTimeout(() => timeline(), 0);
    cartao(); const alvo = document.querySelector('[data-ps="2"]'); if (alvo) new MutationObserver(mostrar).observe(alvo, { attributes: true, subtree: true, attributeFilter: ['hidden', 'class'] });
  });
  const MENU = `<a class="pgm-marca" href="https://pagefy-xi.vercel.app/" aria-label="Pagefy, página inicial"><i aria-hidden="true"><svg viewBox="6 6 288 290" height="18"><path class="logo-escuro" d="M114.1 197.0C113.9 197.0 113.7 196.8 113.8 196.6C113.8 196.4 119.4 190.6 126.2 183.8C142.4 167.5 168.1 141.3 174.2 134.8C176.7 132.3 178.0 130.9 181.5 127.6L183.4 125.8L191.8 125.6C200.7 125.5 202.8 125.3 205.9 124.2C211.2 122.4 215.6 118.7 218.3 113.6C218.7 112.9 219.0 112.2 219.0 112.0C219.0 111.8 219.1 111.4 219.3 111.0C219.5 110.6 220.0 109.0 220.3 107.3C221.1 103.8 221.1 101.1 220.2 97.8C219.4 94.7 218.9 93.4 217.0 90.1C216.4 88.9 212.8 85.4 211.2 84.3C208.3 82.5 205.0 81.2 201.3 80.7C199.5 80.4 186.0 80.3 125.6 80.3C57.5 80.3 51.7 80.4 47.0 80.8C44.3 81.0 41.8 81.3 41.7 81.3C41.5 81.4 40.1 81.7 38.6 81.9C33.2 82.9 28.7 84.0 25.3 85.2C24.9 85.4 24.0 85.6 23.4 85.8C22.7 86.0 22.0 86.3 21.9 86.4C21.7 86.5 21.1 86.8 20.6 87.0C18.8 87.5 11.6 90.9 10.4 91.7C9.6 92.3 9.1 92.3 8.7 91.8C8.5 91.5 8.6 91.0 9.2 89.3C10.5 85.6 10.9 84.6 11.7 82.6C13.5 78.1 14.1 76.7 14.7 75.3C16.0 72.4 16.7 71.1 17.9 68.2C19.4 64.9 21.4 60.9 23.4 57.3C24.2 56.0 24.9 54.7 25.0 54.5C25.1 54.2 25.4 53.7 25.8 53.2C26.1 52.7 26.7 51.6 27.2 50.8C27.9 49.5 31.4 44.3 33.0 42.1C37.7 35.5 39.7 33.2 44.2 28.7C47.4 25.5 52.2 21.7 55.2 19.9C55.7 19.7 56.5 19.2 57.0 18.9C57.4 18.6 58.8 17.9 60.0 17.2C61.9 16.1 62.6 15.8 65.6 14.5C66.1 14.2 67.1 13.8 67.8 13.5C68.4 13.2 69.1 13.0 69.3 13.0C69.4 13.0 70.1 12.7 70.8 12.5C72.3 11.9 73.9 11.5 78.7 10.4C82.3 9.5 85.8 9.0 89.8 8.6C93.5 8.2 100.8 8.2 147.5 8.2C198.9 8.2 201.0 8.2 205.6 8.7C210.9 9.3 214.7 9.9 218.3 10.8C219.7 11.2 221.4 11.6 222.1 11.8C224.3 12.4 229.5 14.1 230.6 14.6C231.1 14.8 231.5 15.0 231.6 15.0C231.7 15.0 233.1 15.6 234.8 16.4C236.5 17.2 238.0 18.0 238.2 18.0C238.4 18.1 239.5 18.7 240.6 19.3C241.7 19.9 242.9 20.6 243.2 20.8C244.0 21.1 246.2 22.5 247.8 23.6C256.1 29.2 265.9 38.3 271.3 45.5C274.5 49.9 279.0 57.4 281.0 61.6C281.5 62.8 282.2 64.3 282.4 64.8C283.7 67.5 285.1 71.2 286.0 74.1C288.7 83.1 289.6 87.5 290.1 96.3C290.5 101.6 290.5 103.2 290.2 107.7C289.9 113.0 289.0 119.7 288.4 122.3C288.1 123.2 287.6 125.2 287.2 126.8C286.8 128.5 286.2 130.7 285.8 131.7C285.5 132.7 285.1 133.9 285.0 134.3C284.9 134.7 284.6 135.4 284.4 135.9C284.1 136.3 284.0 136.8 284.0 137.0C284.0 137.1 283.8 137.6 283.6 138.0C283.4 138.5 283.0 139.5 282.6 140.4C281.2 143.8 280.7 144.9 279.6 147.1C277.6 150.8 277.3 151.3 275.9 153.6C275.3 154.4 274.4 155.9 273.7 156.8C267.9 165.8 257.4 176.2 248.1 182.3C246.8 183.1 245.4 184.0 244.9 184.4C244.5 184.7 244.0 185.0 243.9 185.0C243.8 185.0 243.1 185.3 242.4 185.8C240.9 186.7 234.4 190.0 233.9 190.0C233.8 190.0 233.4 190.1 233.0 190.3C232.3 190.7 231.6 191.0 226.5 192.7C224.5 193.4 222.8 194.0 222.6 194.0C222.4 194.0 221.4 194.2 220.4 194.4C215.7 195.7 209.9 196.6 205.1 197.0C201.7 197.2 115.1 197.2 114.1 197.0Z"></path><path class="logo-cor" d="M9.0 293.4C8.7 293.1 8.4 292.7 8.4 292.6C8.4 292.4 8.4 277.8 8.4 260.0C8.4 228.6 8.5 221.8 9.2 217.7C9.7 214.5 10.2 212.0 10.6 210.6C10.8 209.8 11.2 208.1 11.5 206.8C12.3 203.4 13.4 199.6 14.4 197.1C17.6 188.8 18.6 186.5 21.0 182.0C25.1 174.6 26.5 172.2 30.0 167.6C33.4 162.9 34.8 161.3 39.1 156.7C46.0 149.6 54.6 142.6 60.7 139.3C61.5 138.9 62.9 138.1 64.0 137.5C67.1 135.7 70.5 134.1 72.3 133.4C73.3 133.0 74.3 132.6 74.6 132.4C75.9 131.8 84.2 129.1 86.8 128.5C89.3 127.9 92.2 127.3 93.7 127.1C94.3 127.0 95.6 126.8 96.6 126.6C97.5 126.4 99.8 126.1 101.6 126.0C105.2 125.7 181.3 125.6 182.0 125.8C182.3 125.9 182.5 126.1 182.5 126.3C182.5 126.5 181.2 127.8 179.8 129.2C178.3 130.6 175.9 133.0 174.5 134.6C173.0 136.1 169.8 139.4 167.4 142.0C144.1 165.7 137.4 172.5 124.7 185.3C116.7 193.4 108.2 201.9 105.8 204.3C103.4 206.7 100.4 209.8 99.1 211.2C97.7 212.6 86.7 223.9 74.6 236.2C62.5 248.4 47.6 263.6 41.5 269.8C29.8 281.7 27.7 283.8 23.6 286.9C19.0 290.5 17.3 291.4 11.8 293.3C9.7 294.0 9.6 294.0 9.0 293.4Z"></path></svg></i><span>Pagefy</span></a><nav class="pgm" aria-label="Etapas da Pagefy"><a href="https://pagefy-xi.vercel.app/garimpo/index.html" title="Etapa 1: achar o produto, os vídeos e montar a ficha"><b class="pgm-n" aria-hidden="true">1</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16l-6 7.5V18l-4 2v-7.5z"/></svg><span>Garimpo</span></a><a href="https://pagefy-xi.vercel.app/copy-studio/index.html" title="Etapa 2: descrição, roteiros, imagens e CSV"><b class="pgm-n" aria-hidden="true">2</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h9M4 18h6m8-6 3 3-5 5h-3v-3l5-5Z"/></svg><span>Copy Studio</span></a><button type="button" id="pgmAqui" title="Etapa 3: os vídeos. Dá para começar direto por aqui" aria-current="page"><b class="pgm-n" aria-hidden="true">3</b><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm4 4.5v5l4.5-2.5-4.5-2.5Z"/></svg><span>Criativos</span></button><button type="button" class="pgm-op" id="pgmTl" title="Opcional: editar um vídeo à mão"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8h9M15 8h5.5M3.5 16h4M10 16h10.5M12.5 4v16"/></svg><span>Timeline</span></button><a href="https://pagefy-xi.vercel.app/gerador" title="Página a partir dos prints, sem o Copy Studio"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5h8l4 4V20.5H6zM14 3.5v4h4M9 12h6M9 16h4"/></svg><span>Gerador</span></a></nav>`;
})();
