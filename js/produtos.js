// v114: O PRODUTO PRINCIPAL, QUALQUER UM. Antes, um produto fora das listas (uma carretilha, um fone, uma lanterna) era tratado como
// roupa: a seleção procurava "corpo inteiro" e "peça vestida" e mostrava a pessoa em vez do produto. Aqui cada produto tem as palavras
// da fala e o que procurar na imagem; as frases já vêm transformadas em números (data/produtos.json) no MESMO modelo que já olha os
// takes: não baixa, não roda e não gasta nada a mais. js/visao.js mede quanto cada take mostra o produto; js/planner.js usa.
const sa = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// [chave, nome, palavras da fala (sem acento), o que é (inglês, para o modelo de imagem), família]
const L = [
  // pesca, camping, esporte
  ['carretilha', 'Carretilha', 'carretilhas?', 'baitcasting fishing reel;fishing reel', 'outro'],
  ['molinete', 'Molinete', 'molinetes?', 'spinning fishing reel;fishing reel', 'outro'],
  ['vara', 'Vara de pesca', 'varas? (de|pra|para) pesc\\w*|varas? telescopicas?|kits? (de )?pesca', 'fishing rod;fishing rod with a reel', 'outro'],
  ['isca', 'Isca', 'iscas?|sapinhos? de borracha|jumping jigs?', 'fishing lure;colorful artificial fishing baits', 'outro'],
  ['anzol', 'Anzol', 'anzo(l|is)|linhas? de pesca|multifilamento', 'fishing hook;spool of fishing line', 'outro'],
  ['barraca', 'Barraca', 'barracas?|gazebos?', 'camping tent', 'outro'],
  ['sacodormir', 'Saco de dormir', 'sacos? de dormir', 'sleeping bag', 'outro'],
  ['cadeiracamp', 'Cadeira dobrável', 'cadeiras? (dobrave\\w*|de praia|de camping|portate\\w*)', 'folding camping chair', 'outro'],
  ['rede', 'Rede de descanso', 'redes? de (descanso|dormir|balanco)', 'hammock', 'outro'],
  ['coolertermico', 'Caixa térmica', 'caixas? termicas?|cooler(es)? termicos?', 'cooler box', 'outro'],
  ['binoculo', 'Binóculo', 'binoculos?|monoculos?|telescopios?', 'pair of binoculars;telescope', 'outro'],
  ['canivete', 'Canivete', 'canivetes?|facoes|facao|facas? (tatica|de caca|de pesca)s?', 'folding pocket knife;hunting knife', 'outro'],
  ['halter', 'Halter', 'halter(es)?|anilhas?|kettlebells?', 'dumbbell;gym weights', 'outro'],
  ['elasticotreino', 'Elástico de treino', 'elasticos? (de|para|pra) (treino|exercicio)s?|mini ?bands?|extensor(es)?', 'resistance band for exercise', 'outro'],
  ['cordapular', 'Corda de pular', 'cordas? de pular', 'jump rope', 'outro'],
  ['tapeteyoga', 'Tapete de yoga', 'tapetes? de (yoga|ioga|exercicio)s?|colchonetes?', 'yoga mat', 'outro'],
  ['bola', 'Bola', 'bolas?', 'sports ball', 'outro'],
  ['bicicleta', 'Bicicleta', 'bicicletas?|bikes?', 'bicycle', 'outro'],
  ['patinete', 'Patinete', 'patinetes?|skates?|patins', 'scooter;skateboard', 'outro'],
  ['capacete', 'Capacete', 'capacetes?', 'motorcycle helmet;helmet', 'outro'],
  ['joelheira', 'Joelheira', 'joelheiras?|tornozeleiras?|cotoveleiras?|munhequeiras?', 'knee brace;elastic support brace', 'outro'],
  ['cinta', 'Cinta', 'cintas? (modelador\\w*|lombar|postural)|corretor(es)? (de )?postura\\w*|colete postural', 'waist trainer belt;posture corrector', 'outro'],
  ['luva', 'Luva', 'luvas?', 'pair of gloves', 'outro'],
  // luz, casa, organização
  ['lanterna', 'Lanterna', 'lanternas?', 'flashlight;led torch', 'outro'],
  ['luminaria', 'Luminária', 'luminarias?|abajur(es)?|lustres?|refletor(es)?|arandelas?', 'lamp;led light fixture', 'outro'],
  ['fitaled', 'Fita de LED', 'fitas? (de )?led', 'led strip lights', 'outro'],
  ['ventilador', 'Ventilador', 'ventilador(es)?|climatizador(es)?|circulador(es)? de ar', 'electric fan;portable air cooler', 'outro'],
  ['umidificador', 'Umidificador', 'umidificador(es)?|difusor(es)?|aromatizador(es)?', 'humidifier with mist;aroma diffuser', 'outro'],
  ['aquecedor', 'Aquecedor', 'aquecedor(es)?', 'electric heater', 'outro'],
  ['aspirador', 'Aspirador', 'aspirador(es)?', 'vacuum cleaner;handheld vacuum', 'outro'],
  ['roboaspirador', 'Robô aspirador', 'robos? aspirador(es)?', 'robot vacuum cleaner', 'outro'],
  ['mop', 'Mop', 'mops?|esfregao|rodos?|vassouras?', 'mop with a bucket;floor squeegee', 'outro'],
  ['escovalimpeza', 'Escova de limpeza', 'escovas? (de limpeza|eletrica de limpeza|giratoria)|escovas? eletricas?', 'electric cleaning brush', 'outro'],
  ['tiralimpa', 'Removedor de pelos', 'tira ?pelos?|removedor(es)? de (pelo|bolinha)s?|papa ?bolinhas?', 'lint remover', 'outro'],
  ['ferropassar', 'Ferro de passar', 'ferros? (de passar|a vapor)|passadeiras?|vaporizador(es)?|vaporizadeiras?', 'clothes iron;garment steamer', 'outro'],
  ['organizador', 'Organizador', 'organizador(es)?|caixas? organizadoras?|sapateiras?|porta ?trecos?|cabideiros?|araras?', 'storage organizer;storage box', 'outro'],
  ['prateleira', 'Prateleira', 'prateleiras?|estantes?|nichos?', 'shelf', 'outro'],
  ['mesadobravel', 'Mesa dobrável', 'mesas? (dobrave\\w*|portate\\w*|de notebook|de apoio)|mesinhas?', 'small folding table', 'outro'],
  ['cadeira', 'Cadeira', 'cadeiras? (gamer|de escritorio|ergonomica)s?', 'office chair;gaming chair', 'outro'],
  ['espelho', 'Espelho', 'espelhos?', 'mirror', 'outro'],
  ['quadro', 'Quadro', 'quadros? decorativ\\w*|quadros?', 'framed wall art', 'outro'],
  ['relogioparede', 'Relógio de parede', 'relogios? de parede|despertador(es)?', 'wall clock;alarm clock', 'outro'],
  ['varal', 'Varal', 'vara(l|is)', 'clothes drying rack', 'outro'],
  ['papelparede', 'Papel de parede', 'papel de parede|paineis? (3d|adesivos?)|adesivos? (de parede|3d)', 'wallpaper;adhesive wall panel', 'outro'],
  ['mosquiteiro', 'Tela mosquiteira', 'mosquiteir\\w*|telas? (mosquiteira|magnetica)s?', 'mosquito net;magnetic screen door', 'outro'],
  ['matainseto', 'Mata-mosquito', 'mata ?(mosquito|inseto|barata)s?|repelentes?|raquetes? eletricas?', 'electric mosquito killer lamp;electric fly swatter', 'outro'],
  ['guardachuva', 'Guarda-chuva', 'guarda ?chuvas?|sombrinhas?', 'umbrella', 'outro'],
  ['ducha', 'Chuveiro', 'chuveiros?|duchas?|cabecas? de chuveiro', 'shower head', 'outro'],
  ['torneira', 'Torneira', 'torneiras?|filtros? de (agua|torneira)|purificador(es)?', 'kitchen faucet;water filter', 'outro'],
  ['saboneteira', 'Dispenser', 'saboneteiras?|dispensers?|porta ?(escova|sabonete|papel)s?', 'soap dispenser;bathroom organizer', 'outro'],
  ['mangueira', 'Mangueira', 'mangueiras?|esguichos?', 'garden hose', 'outro'],
  ['lavadora', 'Lavadora', 'lavadoras?( de alta pressao)?|lava ?jatos?', 'pressure washer', 'outro'],
  ['cortagrama', 'Aparador de grama', 'aparador(es)? de grama|cortador(es)? de grama|rocadeiras?', 'grass trimmer;lawn mower', 'outro'],
  ['pulverizador', 'Pulverizador', 'pulverizador(es)?|borrifador(es)?', 'spray bottle;garden sprayer', 'outro'],
  ['vaso', 'Vaso', 'vasos?|plantas? artificia\\w*|flores artificia\\w*', 'flower pot;artificial plant', 'outro'],
  ['cadeado', 'Cadeado', 'cadeados?|fechaduras?|trancas?', 'padlock;door lock', 'outro'],
  // cozinha
  ['frigideira', 'Frigideira', 'frigideiras?|omeleteiras?', 'frying pan', 'outro'],
  ['panela', 'Panela', 'panelas?|cacarolas?|jogos? de panelas?|wok', 'cooking pot;set of cookware', 'outro'],
  ['airfryer', 'Air fryer', 'air ?fryers?|fritadeiras?', 'air fryer', 'outro'],
  ['liquidificador', 'Liquidificador', 'liquidificador(es)?|mixers?|mini ?blenders?|batedeiras?', 'blender;portable blender', 'outro'],
  ['processador', 'Processador', 'processador(es)?|triturador(es)?|picador(es)?|moedor(es)?', 'food processor;vegetable chopper', 'outro'],
  ['cortador', 'Cortador', 'cortador(es)?( de (legumes?|frutas?))?|fatiador(es)?|ralador(es)?|mandolin(e|a)s?|descascador(es)?', 'vegetable slicer;grater', 'outro'],
  ['faca', 'Faca', 'facas?|cutelos?|jogos? de facas?|afiador(es)?', 'kitchen knife;knife sharpener', 'outro'],
  ['tabua', 'Tábua', 'tabuas?( de (corte|carne))?', 'cutting board', 'outro'],
  ['cafeteira', 'Cafeteira', 'cafeteiras?|maquinas? de cafe|coador(es)? de cafe|prensa francesa', 'coffee maker;espresso machine', 'outro'],
  ['chaleira', 'Chaleira', 'chaleiras?|bules?', 'kettle;teapot', 'outro'],
  ['torradeira', 'Torradeira', 'torradeiras?|sanduicheiras?|grills?|waffleiras?', 'toaster;sandwich maker', 'outro'],
  ['garrafa', 'Garrafa', 'garrafas?|squeezes?|garrafinhas?|coqueteleiras?', 'water bottle;thermos bottle', 'outro'],
  ['copo', 'Copo', 'copos? (termicos?|stanley)|copos?|canecas?|tacas?', 'tumbler cup;mug', 'outro'],
  ['pote', 'Potes', 'potes?|marmitas?|marmiteiras?|vasilhas?|tigelas?', 'food storage containers;lunch box', 'outro'],
  ['talher', 'Talheres', 'talher(es)?|colher(es)?|utensilios? de cozinha|espatulas?|faqueiros?', 'cutlery set;kitchen utensils', 'outro'],
  ['abridor', 'Abridor', 'abridor(es)?|saca ?rolhas?', 'can opener;corkscrew', 'outro'],
  ['balanca', 'Balança', 'balancas?', 'digital scale', 'outro'],
  ['forma', 'Forma', 'formas?( de (bolo|silicone|gelo))?|assadeiras?', 'baking pan;silicone mold', 'outro'],
  ['escorredor', 'Escorredor', 'escorredor(es)?|porta ?temperos?', 'dish drying rack;spice rack', 'outro'],
  ['churrasqueira', 'Churrasqueira', 'churrasqueiras?|espetos?|kits? churrasco', 'barbecue grill;barbecue tools', 'outro'],
  ['seladora', 'Seladora', 'seladoras?', 'vacuum sealer machine', 'outro'],
  // beleza, cuidado, saúde
  ['secador', 'Secador', 'secador(es)?|escovas? (secadora|alisadora)s?', 'hair dryer;hot air brush', 'outro'],
  ['chapinha', 'Chapinha', 'chapinhas?|pranchas?( de cabelo)?|babyliss|modelador(es)? de cachos?', 'hair straightener;curling iron', 'outro'],
  ['barbeador', 'Barbeador', 'barbeador(es)?|aparador(es)?( de (pelo|barba)s?)?|maquinas? de (cortar cabelo|barbear|cabelo)|maquininhas?', 'electric shaver;hair clipper', 'outro'],
  ['depilador', 'Depilador', 'depilador(es)?|depiladoras?', 'epilator;hair removal device', 'outro'],
  ['creme', 'Creme', 'cremes?|serum|seruns|hidratantes?|pomadas?|locao|locoes|protetor(es)? solar(es)?|gel|mascaras? facia\\w*', 'jar of face cream;serum bottle;lotion bottle', 'outro'],
  ['shampoo', 'Shampoo', 'shampoos?|condicionador(es)?|tonicos? capilar(es)?|leave ?in', 'shampoo bottle', 'outro'],
  ['perfume', 'Perfume', 'perfumes?|colonias?|body ?splash', 'perfume bottle', 'outro'],
  ['batom', 'Batom', 'batons?|batom|gloss', 'lipstick', 'outro'],
  ['maquiagem', 'Maquiagem', 'maquiage(m|ns)|bases? (liquida|facial)|paletas?|rimel|corretivos?|delineador(es)?|pinceis', 'makeup kit;cosmetic products', 'outro'],
  ['esmalte', 'Esmalte', 'esmaltes?|unhas? posticas?|kits? de unhas?|lixas? eletricas?', 'nail polish;nail drill', 'outro'],
  ['massageador', 'Massageador', 'massageador(es)?|pistolas? de massage\\w*|massageadoras?', 'massage gun;body massager', 'outro'],
  ['escovadente', 'Escova de dente', 'escovas? de dentes?|irrigador(es)? (oral|bucal|denta\\w*)?|creme dental|pasta de dente|clareador(es)? dental', 'electric toothbrush;toothpaste', 'outro'],
  ['suplemento', 'Suplemento', 'suplementos?|capsulas?|vitaminas?|creatina|whey|gomas?|colageno|encapsulados?|gotas?', 'supplement bottle;pills and capsules', 'outro'],
  ['medidor', 'Medidor', 'medidor(es)? de pressao|oximetros?|termometros?|aparelhos? de pressao', 'blood pressure monitor;digital thermometer', 'outro'],
  ['peruca', 'Peruca', 'perucas?|apliques?|mega ?hair', 'hair wig', 'outro'],
  // eletrônicos
  ['fone', 'Fone', 'fones?( de ouvido)?|headphones?|headsets?|earbuds?|airpods?', 'wireless earbuds;headphones', 'outro'],
  ['caixasom', 'Caixa de som', 'caixas? de som|caixinhas? de som|soundbars?|alto ?falantes?', 'bluetooth speaker;loudspeaker', 'outro'],
  ['smartwatch', 'Smartwatch', 'smart ?watch\\w*|relogios? inteligentes?', 'smartwatch', 'outro'],
  ['celular', 'Celular', 'celular(es)?|smartphones?|iphones?', 'smartphone', 'outro'],
  ['carregador', 'Carregador', 'carregador(es)?|power ?banks?|baterias? portate\\w*|cabos? (usb|de carregar|magnetico)s?', 'phone charger;power bank', 'outro'],
  ['suportecel', 'Suporte', 'suportes?( (de|para|pra) (o )?(celular|carro|tv|notebook|parede))?', 'phone holder;phone stand', 'outro'],
  ['camera', 'Câmera', 'cameras?( de seguranca)?|filmadoras?|babas? eletronicas?', 'security camera;digital camera', 'outro'],
  ['drone', 'Drone', 'drones?', 'drone', 'outro'],
  ['projetor', 'Projetor', 'projetor(es)?|mini projetor', 'video projector', 'outro'],
  ['tvbox', 'TV Box', 'tv ?box|controles? remotos?|fire ?stick', 'tv box device;remote control', 'outro'],
  ['controle', 'Controle', 'controles?( (de|sem) (fio|video ?game|jogo)s?)?|joysticks?|gamepads?', 'video game controller;joystick', 'outro'],
  ['videogame', 'Video game', 'video ?games?|consoles?|mini ?games?', 'handheld game console;video game console', 'outro'],
  ['teclado', 'Teclado', 'teclados?', 'computer keyboard', 'outro'],
  ['mouse', 'Mouse', 'mouses?|mouse ?pads?', 'computer mouse', 'outro'],
  ['notebook', 'Notebook', 'notebooks?|laptops?|tablets?', 'laptop computer;tablet', 'outro'],
  ['impressora', 'Impressora', 'impressoras?|mini ?impressoras?', 'small printer', 'outro'],
  ['microfone', 'Microfone', 'microfones?', 'microphone', 'outro'],
  ['tripe', 'Tripé', 'tripes?|ring ?lights?|bastao de selfie', 'camera tripod;ring light', 'outro'],
  ['tomada', 'Tomada', 'tomadas?|extensao|extensoes|filtros? de linha|adaptador(es)?', 'power strip;smart plug', 'outro'],
  ['campainha', 'Campainha', 'campainhas?|interfones?|alarmes?|sensor(es)?', 'video doorbell;motion sensor', 'outro'],
  ['radio', 'Rádio', 'radios?|walkie ?talkies?|radinhos?', 'portable radio;walkie talkie', 'outro'],
  // ferramentas, carro, moto
  ['furadeira', 'Furadeira', 'furadeiras?|parafusadeiras?|martelete', 'power drill;cordless screwdriver', 'outro'],
  ['serra', 'Serra', 'serras?|motosserras?|serrotes?|mini serra|esmerilhadeiras?|lixadeiras?', 'chainsaw;electric saw;angle grinder', 'outro'],
  ['ferramentas', 'Kit de ferramentas', 'ferramentas?|kits? (de )?ferramentas?|chaves? (de fenda|inglesa|catraca)s?|alicates?|soquetes?|maletas?', 'tool set;screwdriver;wrench', 'outro'],
  ['martelo', 'Martelo', 'martelos?|machados?|machadinhas?', 'hammer;axe', 'outro'],
  ['trena', 'Trena', 'trenas?( a laser)?|nive(l|is) a laser', 'measuring tape;laser level', 'outro'],
  ['solda', 'Máquina de solda', 'maquinas? de solda|ferros? de solda|inversoras?', 'welding machine;soldering iron', 'outro'],
  ['compressor', 'Compressor', 'compressor(es)?|calibrador(es)?|bombas? de (ar|encher)|infla\\w* (portati\\w*|de pneu)', 'portable air compressor;tire inflator', 'outro'],
  ['macaco', 'Macaco hidráulico', 'macacos? hidraulicos?', 'hydraulic car jack', 'outro'],
  ['cola', 'Cola', 'colas?|fitas? (adesiva|vedante|dupla face|isolante)s?|selantes?|silicone (em )?spray|impermeabilizantes?', 'tube of glue;roll of tape;spray can', 'outro'],
  ['escada', 'Escada', 'escadas?', 'folding ladder', 'outro'],
  ['tinta', 'Tinta', 'tintas?|pistolas? de pintura|rolos? de pintura', 'paint sprayer;paint bucket', 'outro'],
  ['capacarro', 'Capa de carro', 'capas? (de|para|pra) (o )?(carro|moto|banco|volante)s?', 'car cover;car seat cover', 'outro'],
  ['centralmultimidia', 'Central multimídia', 'centra(l|is) multimidia|som automotivo', 'car touchscreen stereo', 'outro'],
  ['farol', 'Farol', 'faro(l|is)|lampadas? (de led|automotiva)s?|lampadas?', 'car headlight;led bulb', 'outro'],
  ['pneu', 'Pneu', 'pneus?|calotas?|rodas?', 'car tire;car wheel', 'outro'],
  ['cera', 'Cera automotiva', 'ceras?|polidor(es)?|limpa ?(vidro|pneu|estofado)s?|tira ?riscos?', 'car polishing product;car wax', 'outro'],
  ['bauletomoto', 'Baú de moto', 'baus?|bauletos?|mochilas? de moto', 'motorcycle top case', 'outro'],
  // bolsas, malas, acessórios
  ['mochila', 'Mochila', 'mochilas?', 'backpack', 'acessorio'],
  ['bolsa', 'Bolsa', 'bolsas?|pochetes?|necessaires?', 'handbag;shoulder bag', 'acessorio'],
  ['mala', 'Mala', 'malas?( de viagem)?', 'suitcase', 'acessorio'],
  ['carteira', 'Carteira', 'carteiras?', 'leather wallet', 'acessorio'],
  ['relogio', 'Relógio', 'relogios?', 'wristwatch;digital watch', 'acessorio'],
  ['oculos', 'Óculos', 'oculos', 'sunglasses', 'acessorio'],
  ['cinto', 'Cinto', 'cintos?', 'leather belt', 'acessorio'],
  ['bone', 'Boné', 'bones?|chapeus?', 'baseball cap;hat', 'acessorio'],
  ['joia', 'Joia', 'colar(es)?|pulseiras?|brincos?|aneis|anel|correntes?|joias?|aliancas?', 'jewelry necklace;ring;bracelet', 'acessorio'],
  ['isqueiro', 'Isqueiro', 'isqueiros?|macaricos?', 'lighter;blow torch', 'outro'],
  // bebê, pet, brinquedo, papelaria, costura
  ['carrinho', 'Carrinho de bebê', 'carrinhos? de bebe|bebes? conforto|cadeirinhas?', 'baby stroller;baby car seat', 'outro'],
  ['mamadeira', 'Mamadeira', 'mamadeiras?|chupetas?|extrator(es)? de leite|bombinhas?', 'baby bottle;breast pump', 'outro'],
  ['fralda', 'Fralda', 'fraldas?', 'diapers', 'outro'],
  ['brinquedo', 'Brinquedo', 'brinquedos?|bonecas?|bonecos?|quebra ?cabecas?|blocos? de montar|carrinhos?( de controle remoto)?|pelucias?|massinhas?', 'toy;stuffed animal;toy car', 'outro'],
  ['pet', 'Acessório de pet', 'coleiras?|caminhas? (de|para|pra) (cachorro|gato|pet)s?|comedouros?|bebedouros?|arranhador(es)?|guias? (de|para|pra) cachorro|peitora(l|is)', 'pet collar;pet bed;pet feeder', 'outro'],
  ['racao', 'Ração', 'racao|racoes|petiscos?|tapetes? higienicos?|areia (de|para) gato', 'bag of pet food', 'outro'],
  ['maqcostura', 'Máquina de costura', 'maquinas? de costura', 'sewing machine', 'outro'],
  ['caneta', 'Caneta', 'canetas?|lapis|canetinhas?|marcador(es)?|cadernos?|livros?|agendas?|planners?', 'pens;notebook;book', 'outro'],
  ['violao', 'Violão', 'violao|violoes|guitarras?|ukuleles?|teclado musical', 'guitar', 'outro'],
  ['piscina', 'Piscina', 'piscinas?( inflave\\w*)?|boias?', 'inflatable pool', 'outro'],
  ['capachuva', 'Capa de chuva', 'capas? de chuva', 'raincoat', 'outro'],
];
export const PRODUTOS = L.map(([id, nome, palavras, en, perfil]) => ({ id, nome, re: new RegExp(`\\b(${palavras})\\b`), en: en.split(';'), perfil }));
export const produtoPor = Object.fromEntries(PRODUTOS.map(p => [p.id, p]));

// AS PARTES que a fala cita num produto que não é de vestir. [chave, nome, palavras, frases em inglês]
export const ASPECTOS = [
  ['manivela', 'a manivela', 'manivelas?|manopl\\w*|empunhadur\\w*|cabos?( (de|em) \\w+)?|knobs?', ['a close-up of a handle', 'a hand turning a crank handle', 'a hand gripping a handle']],
  ['botao', 'os botões', 'bot(ao|oes)|regul\\w*|ajust\\w*|velocidades?|niveis|modos?|liga\\w*|desliga\\w*|freios?( magnetico)?', ['a finger pressing a button on a device', 'a close-up of a control knob', 'adjusting a dial on a device']],
  ['linha', 'a linha e o carretel', 'linhas?|carrete(l|is)|recolhimento|recolh\\w*|bobinas?', ['a close-up of a spool of line', 'thread wound on a spool']],
  ['engrenagem', 'o mecanismo por dentro', 'rolamentos?|engrenage(m|ns)|mecanismos?|por dentro|motor(es)?|potente|potencia|gira\\w*', ['a close-up of metal gears and bearings', 'the inside mechanism of a device', 'a small electric motor']],
  ['metal', 'o material de perto', 'alumini\\w*|aco|inox\\w*|metal\\w*|carbono|titanio|ferro|grafite|abs', ['a close-up of a shiny metal surface', 'brushed aluminum texture']],
  ['bateria', 'a bateria e o carregador', 'baterias?|recarreg\\w*|carrega\\w*|usb|sem fio|tomada|pilhas?|autonomia', ['a charging cable plugged into a device', 'a battery']],
  ['lamina', 'a lâmina', 'laminas?|afiad\\w*|corta\\w*|corte\\b', ['a close-up of a sharp blade', 'cutting something with a blade']],
  ['visor', 'o visor', 'viso(r|res)|display\\w*|telas?|touch\\w*|digita(l|is)', ['a close-up of a digital display', 'a touch screen on a device']],
  ['jato', 'o jato', 'jatos?|bicos?|spray\\w*|press(ao|ur\\w*)|borrif\\w*', ['a water jet from a nozzle', 'spraying liquid from a nozzle']],
  ['maos', 'o produto na mão', 'leve\\b|levinh\\w*|compact\\w*|portati\\w*|peso|gramas|pequen\\w*|confort\\w*|ergonomic\\w*|encaix\\w*|palma da mao|na mao', ['a hand holding a small product', 'a product in the palm of a hand']],
  ['uso', 'o produto em uso', 'us(a|ar|ando|o)\\b|funciona\\w*|na pratica|resultado\\w*|arremess\\w*|lanc\\w*|puxa\\w*|pesc(a|ar|ando|aria)\\w*|performance|desempenho|instala\\w*|mont(a|ar|agem)\\b', ['hands using a device', 'a person demonstrating how a product works']],
  ['peixe', 'o peixe', 'peix\\w*|tucunare\\w*|tilapias?|traira\\w*|dourado|robalo\\w*|fisg\\w*|pescador\\w*', ['a person holding a big fish', 'a fish being pulled out of the water']],
  ['kitcaixa', 'tudo o que vem na caixa', 'na caixa|kit completo|acompanha\\w*|vem com|acessorios|estojos?|maletas?|bolsinha', ['a set of products laid out on a table', 'a product in its open box with accessories']],
].map(([id, nome, palavras, frases]) => ({ id, nome, re: new RegExp(`\\b(${palavras})\\b`), frases }));
export const aspectoPor = Object.fromEntries(ASPECTOS.map(a => [a.id, a]));

// O PRODUTO PELA FALA: vale quem é citado como O produto ("essa carretilha", "a carretilha X tem"), não o brinde nem o resto
const BRINDE_PERTO = /\b(brindes?|ganh\w*|gratis|de presente|leva junto|acompanha\w*|vem com)\b/;
export function produtosDaFala(texto) { // → [{ id, pontos }] do mais citado ao menos
  const t = sa(texto), pts = [];
  for (const p of PRODUTOS) {
    let n = 0; for (const m of t.matchAll(new RegExp(p.re.source, 'g'))) {
      const antes = t.slice(Math.max(0, m.index - 34), m.index), dep = t.slice(m.index + m[0].length, m.index + m[0].length + 26);
      if (BRINDE_PERTO.test(antes.slice(-26)) || /^[^.!?]{0,20}\b(de brinde|gratis|de presente)\b/.test(dep)) continue;
      n += /\b(ess[ae]s?|est[ae]s?|dess[ae]s?|ness[ae]s?|n?oss[ao]s?|minhas?|meus?|su[ao]s?|seus?|nov[ao]s?|melhor(es)?)( \w+)? $/.test(antes) ? 3 : /\b(as?|os?|d[ao]s?|uma?|\d+|dois|duas|tres|quatro) $/.test(antes) ? 1.5 : /\b(no|na|nos|nas|em|com|sem|e|ou|ate|tipo|igual) $/.test(antes) ? 0.3 : 1;
      n += Math.min(1.5, m[0].length / 14); // "caixa de som" diz mais do que "caixa"
    }
    if (n) pts.push({ id: p.id, pontos: +n.toFixed(2) });
  }
  return pts.sort((a, b) => b.pontos - a.pontos);
}
export function produtoDoNome(nome) { const n = sa(nome); let b = null; for (const p of PRODUTOS) { const m = p.re.exec(n); if (m && (!b || m.index < b.i || (m.index === b.i && m[0].length > b.t))) b = { id: p.id, i: m.index, t: m[0].length }; } return b ? b.id : ''; }
const CTA = /\b(cliqu\w*|clica\w*|saiba mais|toque (em|no|aqui)|arrasta|link)\b/;
export function aspectosDaFala(fala) { const f = sa(fala); return CTA.test(f) ? [] : ASPECTOS.map(a => { const m = a.re.exec(f); return m && { id: a.id, i: m.index }; }).filter(Boolean).sort((a, b) => a.i - b.i).map(x => x.id); }
