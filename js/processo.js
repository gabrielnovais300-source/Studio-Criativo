// v104: UMA fonte só para "como o vídeo final é montado". O ritmo e os critérios são os que o estúdio usa de verdade na
// montagem (medidos nos criativos de referência); o texto vai junto em cada pedido para a IA do computador, para ela descrever e dar nota aos takes
// pelos mesmos critérios que escolhem o que entra no vídeo.
import { DE_VESTIR, exigencia, ritmoDaPeca } from './planner.js?v=114';
export function regrasDaMontagem(produto = '') {
  const s = ritmoDaPeca(produto).toFixed(1).replace('.', ',');
  return ` COMO O VÍDEO É MONTADO (é com estes critérios que cada trecho é escolhido): 1) cada vídeo cru é separado nos cortes secos e nas fusões, e um trecho nunca mistura duas cenas; 2) cada trecho fica cerca de ${s} segundo na tela e entra na palavra que cita o que ele mostra; 3) o que decide é a imagem mostrar claramente o que a fala diz naquele segundo, e só depois vêm nitidez e movimento; 4) a mesma cena não se repete e dois trechos seguidos não podem ser quase iguais; 5) a abertura e o fim mostram ${DE_VESTIR() ? 'a peça inteira em uso, de frente' : 'o produto inteiro no lugar onde é usado'}; 6) trecho borrado, escuro ou com escrita na tela perde para um limpo.`;
}
// o que a fala deste anúncio pede para ver (sem repetir), para a descrição usar as mesmas palavras. O nome da fibra fica de fora:
// não dá para ver se é poliéster ou algodão, e a IA pequena escreveria isso em qualquer tecido
const VISIVEL = new Set(['conceito', 'brinde', 'parte', 'prova', 'agua']);
export function pedidosDaFala(falas) {
  const v = new Map(); for (const f of falas || []) for (const i of exigencia(f).itens) if (VISIVEL.has(i.tipo)) v.set(i.tipo + i.chave, i.rotulo.replace(/^(na tela: |o brinde na tela: |antiodor: )/, '').replace(/^close (no|na|nos|nas) /, ''));
  return [...new Set(v.values())].slice(0, 14);
}
