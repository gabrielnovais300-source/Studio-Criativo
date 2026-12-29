// v104: o que a fala pode pedir além da roupa (casa, cozinha, criança, bicho, água, carro, pele…). A ideia veio do Corte Seco:
// uma lista de conceitos em que cada um tem as palavras da fala e as frases que descrevem a imagem. Aqui as frases já vêm
// transformadas em números (data/conceitos.json) no MESMO modelo que já olha os takes: não baixa nem roda nada a mais.
// Usado nos dois lados: na análise (o que cada take mostra, no navegador e na IA do computador) e na montagem (js/planner.js).
const sa = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// [chave, nome, palavras da fala (sem acento), frases em inglês para o modelo de imagem, chaves parecidas que não competem]
export const CONCEITOS = [
  ['sofa', 'o sofá', 'sofas?|estofad\\w*|poltronas?', ['a photo of a sofa in a living room', 'a couch covered with a sofa cover', 'an armchair'], 'almofada sala descanso'],
  ['almofada', 'as almofadas', 'almofad\\w*|travesseiros?', ['throw pillows on a sofa', 'a decorative cushion', 'a pillow'], 'sofa cama sala'],
  ['cama', 'a cama', 'camas?|lenco(l|is)|edredo(m|ns)|cobertor\\w*|colchas?|colchao|quarto', ['a photo of a bed in a bedroom', 'a bed with sheets and a blanket'], 'almofada dormindo sala'],
  ['sala', 'a casa', 'salas?|casa|decora\\w*|ambientes?|moveis|cantinhos?|lar', ['the inside of a cozy home', 'a decorated living room'], 'sofa almofada cama mesa cortina tapete cozinha familia descanso'],
  ['cortina', 'a cortina', 'cortinas?|persianas?|janelas?', ['curtains hanging on a window', 'a window with blinds'], 'sala cama'],
  ['tapete', 'o tapete', 'tapetes?|carpetes?|chao|piso', ['a rug on the floor', 'a carpet in a room'], 'sala limpeza'],
  ['mesa', 'a mesa', 'mesas?|cadeiras?|jantar', ['a dining table with chairs', 'a tablecloth on a table'], 'sala comida cozinha'],
  ['banheiro', 'o banheiro', 'banheiros?|chuveiros?|box|vaso sanitario|privada', ['a photo of a bathroom', 'a shower or a bathroom sink'], 'agua limpeza'],
  ['cozinha', 'a cozinha', 'cozinh\\w*|fogao|geladeiras?|forno|airfryer', ['a photo of a kitchen', 'a kitchen counter with appliances'], 'comida panela mesa'],
  ['comida', 'a comida', 'comidas?|receitas?|legumes?|verduras?|carnes?|frutas?|aliment\\w*|refeic\\w*|fati\\w*|cort(a|ar) (legum|carn|cebol|tomat)\\w*', ['food being prepared', 'a plate of food', 'cutting vegetables on a board'], 'cozinha panela mesa bebida'],
  ['panela', 'a panela', 'panelas?|frigideiras?|antiaderente|cacarolas?', ['a frying pan on a stove', 'a cooking pot'], 'cozinha comida'],
  ['bebida', 'a bebida', 'cafe(zinho)?|sucos?|cervejas?|bebidas?|vinhos?', ['a cup of coffee', 'a drink in a glass', 'pouring a drink'], 'comida mesa agua'],
  ['limpeza', 'a limpeza', 'limp\\w*|sujeiras?|suj[oa]s?|manch\\w*|poeira|gordura|encardid\\w*', ['a hand cleaning a surface with a cloth', 'a dirty stain on a surface', 'a person cleaning the floor'], 'agua banheiro cozinha tapete lavar'],
  ['agua', 'água no produto', 'agua|molh\\w*|derram\\w*|liquidos?|impermeave\\w*|respingos?', ['water being poured on fabric', 'liquid spilled on a surface', 'water drops on a surface'], 'limpeza banheiro praia chuva lavar bebida'],
  ['lavar', 'a lavagem', 'lav(a|ar|ou|agem|avel|aveis)|maquina de lavar|sec(a|ar|agem) (rapid|rapidinho)\\w*|encolh\\w*|manutencao|(cuidar|cuidado) (d|com )?(ela|ele|a capa)\\b', ['a washing machine', 'clothes hanging to dry', 'washing by hand in water'], 'agua limpeza'],
  ['renda', 'a renda e o babado', 'rend(a|as|ad[oa]s?)|bordad\\w*|babados?|preguead\\w*|franjas?|barrados?', ['a close-up of lace trim', 'ruffled fabric edge with lace', 'embroidered fabric'], 'floral detalhe'],
  ['floral', 'a estampa', 'flora(l|is)|flor(es)?|florid\\w*|estamp\\w*', ['fabric with a floral print', 'a patterned fabric with flowers'], 'renda planta'],
  ['base', 'a base antiderrapante', 'antiderrapante\\w*|nao (escorrega|sai do lugar|desliza)\\w*|parte de baixo', ['the underside of a fabric with anti-slip rubber dots', 'a non-slip rubber sole or base'], 'detalhe tapete'],
  ['crianca', 'a criança', 'criancas?|criancada|filh[oa]s?|bebes?|menin[oa]s?|net(o|os|a|as|inho|inha)', ['a photo of a child', 'a baby', 'kids playing'], 'familia brinquedo'],
  ['bicho', 'o bichinho', 'cachorr\\w*|gat(o|os|a|as|inho|inha|inhos)|pets?|bichinh\\w*|bichos?|dog|caes|cao', ['a photo of a dog', 'a photo of a cat', 'a pet at home'], ''],
  ['familia', 'a família', 'familias?|visitas?|amig[oa]s reunid\\w*|parentes', ['a family together at home', 'a group of people sitting together'], 'crianca sala mesa descanso'],
  ['descanso', 'alguém descansando', 'descans\\w*|relax\\w*|assisti\\w*|cochil\\w*|deit\\w*|aconcheg\\w*', ['a person relaxing on a couch', 'a person lying down resting'], 'sofa cama dormindo familia sala'],
  ['dormindo', 'alguém dormindo', 'dorm\\w*|sono|insonia', ['a person sleeping in bed', 'someone asleep'], 'cama descanso'],
  ['brinquedo', 'o brinquedo', 'brinqued\\w*|brinc(a|ar|ando|adeira)\\w*|pelucias?', ['toys', 'a teddy bear', 'a child playing with toys'], 'crianca'],
  ['carro', 'o carro', 'carros?|motoristas?|dirig\\w*|volante|porta ?malas|banco do carro|automotiv\\w*', ['a photo of a car', 'the inside of a car', 'a person driving'], 'viagem moto'],
  ['moto', 'a moto ou a bike', 'motos?|motociclet\\w*|bikes?|bicicletas?|capacetes?', ['a motorcycle', 'a person riding a bicycle'], 'carro viagem'],
  ['viagem', 'a viagem', 'viage(m|ns)|viaj\\w*|aeroporto|malas?|passeios?|estrada', ['a suitcase', 'a person traveling with luggage', 'a road trip'], 'carro moto praia'],
  ['tela', 'a tela', 'celula\\w*|aplicativo|app|computador\\w*|notebooks?|televis\\w*|tv', ['a phone screen', 'a person using a laptop', 'a television'], ''],
  ['pele', 'o rosto e a pele', 'pele|rosto|rugas?|acne|espinhas?|serum|skincare|facia(l|is)|maquiage(m|ns)|hidratante', ["a close-up of a person's face and skin", 'applying cream on the face', 'makeup'], 'cabelo olhos boca'],
  ['cabelo', 'o cabelo', 'cabel(o|os|udo|inho)|cachos?|fios de cabelo|progressiva|shampoo|condicionador', ['a close-up of hair', 'a person brushing their hair'], 'pele'],
  ['boca', 'o sorriso', 'dentes?|sorris\\w*|boca|labios?|batom', ['a close-up of a smile with teeth', 'a person brushing teeth', 'lips'], 'pele'],
  ['olhos', 'os olhos', 'olhos|cilios|sobrancelh\\w*|enxerg\\w*|vista cansada', ["a close-up of a person's eyes", 'a person wearing glasses'], 'pele'],
  ['dor', 'a dor', 'dor(es)?|coluna|lombar|postura|joelheira|dormencia|varizes', ['a person touching their sore back', 'a person with knee pain'], ''],
  ['praia', 'praia ou piscina', 'praias?|piscinas?|\\bmar\\b|areia', ['a photo of a beach', 'a swimming pool', 'people by the sea'], 'agua viagem'],
  ['frio', 'o frio', 'frio|inverno|neve|geladinho la fora|quentinh\\w*|aquec\\w*', ['a snowy winter scene', 'a person wearing warm winter clothes'], ''],
  ['chuva', 'a chuva', 'chuvas?|chov\\w*|temporal|guarda ?chuva', ['a rainy day', 'a person with an umbrella in the rain'], 'agua'],
  ['luz', 'a luz', 'luz|luzes|ilumin\\w*|led|leds|escuro|lumin\\w*', ['a glowing lamp in a dark room', 'colorful LED lights'], ''],
  ['ferramenta', 'a ferramenta', 'ferramentas?|parafus\\w*|furadeiras?|martelos?|chave de fenda|consert\\w*|instala\\w*', ['a hand using a tool', 'a power drill', 'tools on a workbench'], ''],
  ['pacote', 'a entrega', 'embalag\\w*|entrega\\w*|pacotes?|encomendas?|chega (rapid\\w*|na sua casa|em casa)', ['a person opening a delivery box', 'a cardboard package'], ''],
  ['planta', 'as plantas', 'plantas?|jardi(m|ns)|horta|vasos? de planta', ['potted plants', 'a garden'], 'floral'],
  ['transparente', 'o teste de transparência', 'transparen\\w*|opac[oa]s?|marca a (calcinha|pele)', ['a hand inside thin fabric showing that it is not see-through', 'sheer see-through fabric'], 'detalhe'],
  ['detalhe', 'o detalhe de perto', 'acabament\\w*|detalhes?|costuras?|reforcad\\w*|capricho', ['an extreme close-up of stitching', 'a macro close-up of small product details'], 'renda floral base transparente'],
  // v106: o gesto de arrumar/colocar o produto no lugar e o "antes" (velho, sem graça, rasgado). Só preferência: nunca passam por certeza sozinhos
  ['arrumar', 'alguém arrumando o produto', 'ajeit\\w*|arrum(a|ar|e|ando|ad[oa]|adinh[oa])s?|encaix\\w*|coloc(a|ar|ou|ando)|no lugar|firmes?|pratic(o|a|idade)', ['a person putting a cover on a sofa', 'hands adjusting a fabric cover on furniture', 'a person tidying up a living room'], 'sofa almofada sala cama base limpeza detalhe tapete'],
  ['antes', 'o antes (velho, sem graça)', 'velh[oa]s?|fei[oa]s?|sem graca|simples|rasgad[oa]s?|gast[oa]s?|desgastad[oa]s?|desbotad[oa]s?|sinais|cansad[oa]s?|vergonha|estragad[oa]s?|antig[oa]s?', ['an old worn out couch', 'a sofa with stains and torn fabric', 'a plain old sofa without a cover'], 'sofa almofada sala limpeza descanso'],
].map(([id, nome, palavras, frases, irmaos]) => ({ id, nome, re: new RegExp(`\\b(${palavras})\\b`), frases, irmaos: irmaos.split(' ').filter(Boolean) }));
export const NEGATIVAS = ['a photo of a person', 'a photo of a person standing outdoors', 'a close-up photo of clothing', 'a person wearing pants', 'a person wearing shorts', 'hands holding a garment', 'a plain background', 'a photo of an object', 'a street', 'a blurry photo'];
export const conceitoPor = Object.fromEntries(CONCEITOS.map(c => [c.id, c]));
const CTA = /\b(cliqu\w*|clica\w*|saiba mais|toque (em|no|aqui)|arrasta|link)\b/, _c = new Map();
// conceitos que a fala pede, na ordem em que são ditos ("a criança derramou água no sofá" → criança, água, sofá)
export function conceitosDaFala(fala) {
  const k = String(fala || ''); let r = _c.get(k); if (r) return r; const f = sa(k);
  r = CTA.test(f) ? [] : CONCEITOS.map(c => { const m = c.re.exec(f); return m && { c, i: m.index }; }).filter(Boolean).sort((a, b) => a.i - b.i).map(x => x.c.id);
  if (_c.size > 4000) _c.clear(); _c.set(k, r); return r;
}
// a descrição escrita pela IA do computador (ou pelo Claude) fala deste conceito?
export function descreveConceito(shot, id) { const c = conceitoPor[id]; return !!c && c.re.test(sa(`${shot.desc || ''} ${(shot.objetos || []).join(' ')}`)); }
