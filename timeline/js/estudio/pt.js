// Textos da tela em português. A timeline (FluxCut Studio) escreve tudo em inglês; aqui os textos conhecidos da
// interface são trocados na hora em que aparecem. O que é seu não é tocado: nomes de arquivos, de trilhas, de
// projetos, o que está escrito nos campos. O que não está nesta lista continua em inglês (painéis de IA e afins).
const D = {
  // ---- barra de cima
  'File': 'Arquivo', 'Edit': 'Editar', 'Clip': 'Clipe', 'View': 'Ver', 'AI': 'IA', 'Color': 'Cor', 'Audio': 'Áudio', 'Image': 'Imagem', 'Video': 'Vídeo',
  '✨ Ask AI': '✨ Pedir à IA', '⬇ Export': '⬇ Exportar', 'new project': 'projeto novo', '● unsaved': '● salvando…', 'save failed': 'não salvou',
  'not saved (storage blocked)': 'sem salvar (o navegador bloqueou o armazenamento)', 'Project name': 'Nome do projeto', 'Export (Ctrl+E)': 'Exportar (Ctrl+E)',
  'Tell the AI what to do: runs on this device (Ctrl+J)': 'Diga à IA o que fazer: roda neste aparelho (Ctrl+J)',
  // Arquivo
  'New project': 'Projeto novo', 'Open / recent projects…': 'Abrir / projetos recentes…', 'Save': 'Salvar', 'Import media…': 'Trazer mídia…', 'Load demo media': 'Carregar mídia de exemplo',
  'Export project file (.fluxcut)…': 'Exportar arquivo do projeto (.fluxcut)…', 'Import project file…': 'Abrir arquivo de projeto…', 'Brand kit…': 'Kit da marca…',
  'Apply brand kit to this project': 'Aplicar o kit da marca neste projeto', 'Thumbnail maker…': 'Criar miniatura…', 'Export video / image…': 'Exportar vídeo / imagem…',
  'Install app on this device…': 'Instalar como aplicativo…',
  // Editar
  'Undo': 'Desfazer', 'Redo': 'Refazer', 'History…': 'Histórico…', 'History': 'Histórico', 'Cut': 'Recortar', 'Copy': 'Copiar', 'Paste': 'Colar', 'Paste attributes': 'Colar atributos',
  'Duplicate': 'Duplicar', 'Select all': 'Selecionar tudo', 'Delete': 'Apagar', 'Ripple delete': 'Apagar e fechar o buraco',
  // Clipe
  'Split at playhead': 'Cortar na agulha', 'Split all tracks': 'Cortar todas as trilhas', 'Detach audio': 'Separar o áudio', 'Link / Unlink': 'Ligar / desligar', 'Group': 'Agrupar', 'Ungroup': 'Desagrupar',
  'Add title': 'Pôr um título', 'Add adjustment layer': 'Pôr camada de ajuste', 'Ken Burns on selection': 'Ken Burns na seleção', 'Freeze frame → Image Studio': 'Congelar quadro → Estúdio de imagem',
  'Add marker': 'Pôr marcador', 'Set In': 'Marcar entrada', 'Set Out': 'Marcar saída',
  // Ver
  'Zoom timeline in': 'Aproximar a timeline', 'Zoom timeline out': 'Afastar a timeline', 'Zoom to fit': 'Ver tudo', 'Toggle safe zones': 'Mostrar zonas seguras',
  'Keyboard shortcuts': 'Atalhos do teclado', 'About FluxCut': 'Sobre o FluxCut', 'About FluxCut Studio': 'Sobre o FluxCut Studio',
  // IA (menu)
  '✨ Ask AI (type what you want)…': '✨ Pedir à IA (escreva o que quer)…', '💻 Online & offline mode…': '💻 Modo online e offline…', '🧠 Built-in AI & offline models…': '🧠 IA embutida e modelos offline…',
  '🎙 Record voiceover…': '🎙 Gravar narração…', '🖥 Record screen…': '🖥 Gravar a tela…', '🎯 Track an object…': '🎯 Seguir um objeto…', '🎬 Smart Director': '🎬 Diretor automático',
  '🎮 Highlights & Shorts': '🎮 Melhores momentos e Shorts', '🎓 Tutorial tools': '🎓 Ferramentas de tutorial',
  // ---- painel da esquerda
  'Media': 'Mídia', 'AI tools': 'IA', '✨ AI': '✨ IA', '🎬 Director': '🎬 Diretor', '🎮 Highlights': '🎮 Destaques', '🎓 Tutorial': '🎓 Tutorial', 'Library': 'Biblioteca',
  'Import media': 'Trazer mídia', ' — click or drop files': ' — clique ou solte os arquivos', 'All': 'Tudo', 'Proxy': 'Leve', '✨ Demo': '✨ Exemplo', 'No media yet.': 'Nenhuma mídia ainda.',
  'Generate demo clips, photos and music': 'Gera clipes, fotos e música de exemplo', 'Play back with low-res proxies when available (export always uses originals)': 'Toca com cópias leves quando houver (a exportação usa sempre os originais)',
  'Proxy playback on': 'Tocando com cópias leves', 'Proxy playback off — full-res originals': 'Tocando os originais em tamanho cheio',
  'Insert at playhead': 'Inserir na agulha', 'Append to timeline': 'Pôr no fim da timeline', 'Add to the end of the timeline': 'Põe no fim da timeline', 'Add audio only': 'Pôr só o áudio',
  'Edit in Image Studio': 'Editar no Estúdio de imagem', 'Create edit proxy (smooth playback)': 'Criar cópia leve (toca mais liso)', 'Rebuild edit proxy': 'Refazer a cópia leve', 'Create proxy': 'Criar cópia leve',
  'Rename…': 'Renomear…', 'Remove from project': 'Tirar do projeto', 'Relink to file…': 'Religar a um arquivo…', '🔌 Reconnect (grant file access)': '🔌 Reconectar (permitir o acesso ao arquivo)',
  '🎮 Find highlights…': '🎮 Achar os melhores momentos…', 'Offline — right-click → Reconnect / Relink': 'Fora do ar — botão direito → Reconectar / Religar', 'Has an edit proxy': 'Tem cópia leve',
  'Linked to the file on disk (not copied)': 'Ligado ao arquivo no disco (sem cópia)', 'Long recording — streamed in segments': 'Gravação longa — lida em pedaços', 'Reconnected': 'Reconectado', 'Relinked': 'Religado',
  'Relink failed': 'Não deu para religar', 'Still offline — use Relink': 'Continua fora do ar — use Religar', 'Asset name': 'Nome da mídia', 'Remove asset': 'Tirar a mídia', 'Different file?': 'Arquivo diferente?', 'Relink': 'Religar',
  // ---- visor
  'Start your edit': 'Comece a edição', 'Drop videos, photos or music anywhere — or let AI build a first cut.': 'Solte vídeos, fotos ou música em qualquer lugar — ou deixe a IA montar um primeiro corte.',
  '⬆ Import media': '⬆ Trazer mídia', '✨ Load demo media': '✨ Carregar exemplo', '🤖 AI Auto-Edit': '🤖 Edição automática',
  'Go to start (Home)': 'Ir para o começo (Home)', 'Previous frame (←)': 'Quadro anterior (←)', 'Shuttle reverse (J)': 'Voltar rápido (J)', 'Play/Pause (Space)': 'Tocar / pausar (Espaço)',
  'Shuttle forward (L)': 'Avançar rápido (L)', 'Next frame (→)': 'Próximo quadro (→)', 'Go to end (End)': 'Ir para o fim (End)', 'Loop (in/out if set)': 'Repetir (entre entrada e saída, se marcadas)',
  "Safe zones (')": "Zonas seguras (')", 'Snapshot current frame (PNG)': 'Salvar este quadro (PNG)', 'Fullscreen': 'Tela cheia', 'Sequence aspect ratio': 'Formato do vídeo', 'Preview resolution': 'Qualidade da prévia',
  'Viewer zoom (wheel to zoom, middle-drag to pan)': 'Zoom do visor (roda do mouse aproxima; arrastar com o botão do meio move)', 'Fit': 'Ajustar', 'Full': 'Cheia', 'Frame saved as PNG': 'Quadro salvo em PNG',
  'Transform': 'Transformar', 'Move': 'Mover',
  // ---- timeline: ferramentas
  'Selection (V)': 'Selecionar (V)', 'Razor (C)': 'Lâmina (C)', 'Ripple trim (B)': 'Aparar empurrando (B)', 'Roll edit (N)': 'Mover o corte (N)', 'Slip (Y)': 'Deslizar o trecho (Y)', 'Hand (H)': 'Mão (H)',
  'Split at playhead (Ctrl+K)': 'Cortar na agulha (Ctrl+K)', 'Ripple delete (Shift+Del)': 'Apagar e fechar o buraco (Shift+Del)', 'Detach audio (Ctrl+Shift+D)': 'Separar o áudio (Ctrl+Shift+D)',
  'Link / unlink (Ctrl+L)': 'Ligar / desligar (Ctrl+L)', 'Group (Ctrl+G)': 'Agrupar (Ctrl+G)', 'Add marker (M)': 'Pôr marcador (M)', 'Snapping (S)': 'Ímã (S)',
  'Magnetic timeline: close gaps automatically': 'Timeline magnética: fecha os buracos sozinha', 'Linked selection': 'Seleção ligada (vídeo e áudio juntos)', 'Show volume envelopes / keyframes': 'Mostrar a linha de volume',
  'Add video track': 'Nova trilha de vídeo', 'Add text/caption track': 'Nova trilha de texto / legenda', 'Add adjustment track': 'Nova trilha de ajuste', 'Add audio track': 'Nova trilha de áudio',
  'Zoom out (-)': 'Afastar (-)', 'Zoom to fit (\\)': 'Ver tudo (\\)', 'Zoom in (+)': 'Aproximar (+)', 'Tracks': 'Trilhas',
  'Double-click to rename': 'Dois cliques para renomear', 'Lock track': 'Travar a trilha', 'Toggle visibility': 'Mostrar / esconder', 'Mute': 'Sem som', 'Mute embedded audio': 'Tirar o som do vídeo', 'Solo': 'Só esta',
  'Track name': 'Nome da trilha', 'Clip name': 'Nome do clipe', 'Marker label': 'Nome do marcador',
  // menu do clipe / da régua
  'Rename…': 'Renomear…', 'Disable clip': 'Desligar o clipe', 'Enable clip': 'Ligar o clipe', 'Add Cross Dissolve': 'Pôr fusão (Cross Dissolve)', 'Remove transition': 'Tirar a transição',
  'Ken Burns (auto pan & zoom)': 'Ken Burns (zoom e movimento automáticos)', 'Close gaps on track': 'Fechar os buracos da trilha', 'Paste here': 'Colar aqui', 'Add marker here': 'Pôr marcador aqui',
  'Set In point here': 'Marcar a entrada aqui', 'Set Out point here': 'Marcar a saída aqui', 'Clear In/Out': 'Limpar entrada e saída', 'Delete marker': 'Apagar o marcador',
  'Move track up': 'Subir a trilha', 'Move track down': 'Descer a trilha', 'Delete track': 'Apagar a trilha', 'Track height': 'Altura da trilha',
  // ---- inspetor
  'Inspector · Effect Controls': 'Inspetor · Controles', 'Inspector': 'Inspetor', '🎛 Inspector': '🎛 Inspetor', 'Select a clip to edit its properties, keyframes and effects.': 'Selecione um clipe para mexer nas propriedades, nos keyframes e nos efeitos.',
  'Sequence Settings': 'Ajustes do vídeo', 'Resolution': 'Resolução', 'Frame rate': 'Quadros/s', 'Background': 'Fundo', 'Master gain': 'Volume geral', 'Graph Editor': 'Curvas',
  'Graph Editor — click a property label': 'Curvas — clique no nome de uma propriedade', 'No property selected': 'Nenhuma propriedade escolhida',
  'Position X': 'Posição X', 'Position Y': 'Posição Y', 'Scale': 'Escala', 'Scale X': 'Escala X', 'Scale Y': 'Escala Y', 'Uniform scale': 'Escala igual nos dois lados', 'Rotation': 'Rotação', 'Anchor X': 'Âncora X', 'Anchor Y': 'Âncora Y',
  'Reset transform': 'Voltar ao normal', 'Fit mode': 'Encaixe', 'Fit (letterbox)': 'Caber inteiro (com bordas)', 'Fill (crop)': 'Preencher (corta as sobras)', 'Stretch': 'Esticar', 'Native size': 'Tamanho original', 'Fill frame': 'Preencher o quadro',
  'Crop': 'Recorte', 'Left': 'Esquerda', 'Right': 'Direita', 'Top': 'Cima', 'Bottom': 'Baixo', 'Reset crop': 'Tirar o recorte', 'Opacity & Blend': 'Opacidade e mistura', 'Opacity': 'Opacidade', 'Blend mode': 'Mistura',
  'Speed & Time Remapping': 'Velocidade', 'Speed (velocity)': 'Velocidade', 'Speed': 'Velocidade', 'Reverse': 'De trás para a frente', 'Frame blend (smooth slow-mo)': 'Mistura de quadros (câmera lenta mais lisa)',
  'Duration (s)': 'Duração (s)', 'Fit speed': 'Ajustar a velocidade', 'Speed ramp': 'Rampa de velocidade', 'Clear ramp': 'Tirar a rampa',
  'Keyframe Speed (⏱) to build velocity ramps; right-click the label to open its curve in the Graph Editor.': 'Ponha keyframes na Velocidade (⏱) para fazer rampas; clique com o botão direito no nome para abrir a curva.',
  '+ Add effect…': '+ Pôr efeito…', 'Preset…': 'Predefinido…', 'Drag cards to reorder · toggle with the checkbox · stack runs top → bottom': 'Arraste para mudar a ordem · ligue e desligue na caixinha · roda de cima para baixo',
  'Toggle effect': 'Ligar / desligar o efeito', 'Reset effect': 'Voltar o efeito ao normal', 'Duplicate effect': 'Duplicar o efeito', 'Remove effect': 'Tirar o efeito', 'Move up': 'Subir', 'Move down': 'Descer', 'Reset': 'Voltar ao normal',
  'Mode': 'Modo', 'Pixelate': 'Pixelar', 'Blur': 'Desfocar', 'Black box': 'Caixa preta', 'Fill from surroundings': 'Cobrir com o fundo ao redor', '+ Region at playhead': '+ Região na agulha', 'Whole clip': 'O clipe todo',
  'Jump to start': 'Ir para o começo', 'Region': 'Região', 'Shape': 'Forma', 'Ellipse': 'Elipse', 'Rectangle': 'Retângulo', 'Invert': 'Inverter',
  'Volume (dB)': 'Volume (dB)', 'Pan': 'Lado (esq./dir.)', 'Fade in (s)': 'Entrada suave (s)', 'Fade out (s)': 'Saída suave (s)', 'Fade curve': 'Curva da suavização', 'Constant power': 'Potência constante', 'Linear': 'Linear',
  'Mute clip': 'Clipe sem som', 'Noise reduction': 'Redução de ruído', 'Stem': 'Parte do som', 'Full mix': 'Som completo', 'Vocals (dialogue)': 'Voz (fala)', 'Music / Instruments': 'Música / instrumentos',
  '🔊↧ Detach audio': '🔊↧ Separar o áudio', 'Clear envelope': 'Limpar a linha de volume', '🎙 Voice cleanup': '🎙 Limpeza da voz', 'Voice cleanup': 'Limpeza da voz', 'Voice preset': 'Predefinição de voz',
  'Low cut (Hz)': 'Corte de graves (Hz)', 'Warmth (dB)': 'Calor (dB)', 'Presence (dB)': 'Presença (dB)', 'Leveler': 'Nivelador', 'Off': 'Desligado',
  'Timeline: drag the yellow line for gain, Ctrl+click to add envelope points, drag white squares for fades, double-click a point to delete.': 'Na timeline: arraste a linha amarela para o volume, Ctrl+clique põe pontos, os quadradinhos brancos fazem a entrada e a saída suaves, dois cliques num ponto apagam.',
  'Audio is detached to an audio track. Select the linked audio clip to edit it.': 'O áudio está separado numa trilha de áudio. Selecione o clipe de áudio ligado para mexer nele.',
  'Text': 'Texto', 'Caption Style': 'Estilo da legenda', 'Font': 'Letra', 'Size / weight': 'Tamanho / peso', 'Regular': 'Normal', 'Medium': 'Médio', 'Semi': 'Semi', 'Bold': 'Negrito',
  'Italic': 'Itálico', 'Center': 'Centro', 'Stroke': 'Contorno', 'Shadow / glow': 'Sombra / brilho', 'Spacing': 'Espaçamento', 'Animate in': 'Entrada', 'Animate out': 'Saída', 'Anim duration': 'Duração (s)',
  'None': 'Nenhuma', 'Fade': 'Suave', 'Pop': 'Pulo', 'Slide Up': 'Sobe', 'Slide Left': 'Vem do lado', 'Typewriter': 'Máquina de escrever', 'Bounce': 'Quique', 'Blur In': 'Desfoque',
  'Style': 'Estilo', 'Highlight': 'Cor do destaque', 'Words / line': 'Palavras por linha', 'Full text (word timings are kept when the word count matches):': 'Texto todo (os tempos de cada palavra ficam se o número de palavras for o mesmo):',
  'Delete word': 'Apagar a palavra', 'Word Highlight': 'Palavra em destaque', 'Karaoke Fill': 'Karaokê', 'Word Pop': 'Palavra que pula', 'Boxed Word': 'Palavra na caixa', 'Plain': 'Simples',
  'Transition In': 'Transição de entrada', 'Type': 'Tipo', 'Transition duration': 'Duração da transição', 'Remove': 'Tirar',
  'Centered on the cut with the previous clip on this track. Audio clips get a constant-power crossfade.': 'Fica centrada no corte com o clipe anterior desta trilha. Clipes de áudio ganham uma passagem suave.',
  'Adjustment Layer': 'Camada de ajuste', 'Applies its effect stack to every track below it.': 'Aplica os efeitos dela em todas as trilhas de baixo.', 'Solid': 'Cor lisa', 'Solid color': 'Cor', 'Shape / Sticker': 'Forma / figurinha',
  'Kind': 'Tipo', 'Fill': 'Preenchimento', 'Width': 'Largura', 'Height': 'Altura', 'Corner radius': 'Canto arredondado', 'Emoji': 'Emoji', 'Triangle': 'Triângulo', 'Arrow': 'Seta', 'Star': 'Estrela', 'Sticker (emoji)': 'Figurinha (emoji)',
  // transições e efeitos (nomes)
  'Cross Dissolve': 'Fusão', 'Dip to Black': 'Passa pelo preto', 'Dip to White': 'Passa pelo branco', 'Wipe Left': 'Cortina para a esquerda', 'Wipe Right': 'Cortina para a direita', 'Wipe Up': 'Cortina para cima', 'Wipe Down': 'Cortina para baixo',
  'Push Left': 'Empurra para a esquerda', 'Push Up': 'Empurra para cima', 'Slide Right': 'Desliza para a direita', 'Zoom In': 'Aproxima', 'Zoom Out': 'Afasta', 'Blur Dissolve': 'Fusão desfocada', 'Whip Pan': 'Chicote', 'Iris Circle': 'Círculo',
  'Flash': 'Clarão', 'Glitch': 'Falha', 'Spin': 'Giro', 'Basic Correction': 'Correção básica', 'Exposure': 'Exposição', 'Contrast': 'Contraste', 'Shadows': 'Sombras', 'Whites': 'Brancos', 'Blacks': 'Pretos',
  'Temperature': 'Temperatura', 'Tint': 'Matiz', 'Saturation': 'Saturação', 'Vibrance': 'Vibração', 'Color Wheels (Lift/Gamma/Gain)': 'Rodas de cor', 'Gaussian Blur': 'Desfoque', 'Directional Blur': 'Desfoque direcional',
  'Sharpen': 'Nitidez', 'Vignette': 'Vinheta', 'Film Grain': 'Grão de filme', 'Chroma Key': 'Chroma key (fundo verde)', 'Mask': 'Máscara', 'Camera Shake': 'Tremor de câmera', 'Zoom Punch': 'Soco de zoom',
  'Redact (blur / pixelate regions)': 'Cobrir regiões (desfocar / pixelar / fundo)', 'Glitch / RGB Split': 'Falha / RGB', 'Magnifier (lens zoom)': 'Lupa', 'Spotlight': 'Holofote', 'AI Cutout (Background Removal)': 'Recorte por IA (tira o fundo)',
  'Amount': 'Quanto', 'Radius': 'Raio', 'Intensity': 'Intensidade', 'Frequency': 'Frequência', 'Feather': 'Suavizar a borda', 'Blurriness': 'Desfoque', 'Brightness': 'Brilho', 'Similarity': 'Semelhança', 'Size': 'Tamanho',
  'Pixel / blur size': 'Tamanho do pixel / desfoque', 'Padding %': 'Folga %', 'Privacy': 'Privacidade', 'Motion': 'Movimento', 'Stylize': 'Estilo', 'Keying': 'Recorte', 'Look': 'Visual', 'Effects': 'Efeitos', 'Transitions': 'Transições',
  // ---- exportar
  'Export': 'Exportar', 'Image / Thumbnail': 'Imagem / miniatura', 'Preset': 'Predefinido', 'Custom': 'Do meu jeito', 'Format': 'Formato', 'Aspect': 'Formato da tela', 'Bitrate (Mbps)': 'Taxa (Mbps)',
  'blank = auto': 'vazio = automático', 'Range': 'Trecho', 'Entire sequence': 'O vídeo todo', 'In → Out': 'Da entrada à saída', 'Loudness': 'Volume padrão', 'Leave as is': 'Deixar como está', 'Include mixed audio': 'Incluir o áudio',
  'Cancel': 'Cancelar', 'Close': 'Fechar', 'OK': 'OK', 'Loading muxer…': 'Preparando o gravador…', 'Mixing audio…': 'Misturando o áudio…', 'Done': 'Pronto', 'Export cancelled': 'Exportação cancelada',
  'Fast export unavailable — recording in real time…': 'A exportação rápida não está disponível — gravando em tempo real…', 'Timeline is empty — nothing to export': 'A timeline está vazia — não há o que exportar',
  'Nothing to export — the timeline is empty.': 'A timeline está vazia — não há o que exportar.', 'Normalizing loudness…': 'Ajustando o volume…', 'Image exported': 'Imagem exportada', 'PNG (lossless)': 'PNG (sem perda)',
  // ---- projetos, avisos
  'Projects': 'Projetos', 'No saved projects yet.': 'Nenhum projeto salvo ainda.', 'Delete project': 'Apagar o projeto', 'Project saved': 'Projeto salvo', 'New project': 'Projeto novo', 'Untitled Project': 'Projeto sem nome',
  'Audio detached': 'Áudio separado', 'Select a video clip with audio': 'Selecione um clipe de vídeo com som', 'Effect added': 'Efeito colocado', 'Media offline': 'Mídia fora do ar',
  'Media is offline — reconnect it in the Media bin first.': 'A mídia está fora do ar — reconecte no painel Mídia primeiro.', 'Cannot decode video (unsupported codec?)': 'Não consegui abrir o vídeo (formato não suportado?)',
  // ---- atalhos
  'Play / pause': 'Tocar / pausar', 'Shuttle reverse / stop / forward (repeat to speed up)': 'Voltar / parar / avançar (repita para acelerar)', 'Step 1 frame (Shift = 10)': 'Andar 1 quadro (Shift = 10)',
  'Nudge selection 1 frame': 'Empurrar a seleção 1 quadro', 'Previous / next edit point': 'Corte anterior / próximo', 'Split at playhead (Shift = all tracks)': 'Cortar na agulha (Shift = todas as trilhas)',
  'Delete / ripple delete': 'Apagar / apagar fechando o buraco', 'Copy / cut / paste': 'Copiar / recortar / colar', 'Duplicate while moving': 'Duplicar arrastando', 'Undo / redo': 'Desfazer / refazer',
  'Group / ungroup': 'Agrupar / desagrupar', 'Link / unlink': 'Ligar / desligar', 'Select · Razor · Ripple · Roll · Slip · Hand': 'Selecionar · Lâmina · Aparar · Mover corte · Deslizar · Mão', 'Toggle snapping': 'Ligar / desligar o ímã',
  'Marker · In · Out': 'Marcador · entrada · saída', 'Add title · Freeze frame': 'Título · congelar quadro', 'Zoom timeline / fit': 'Zoom da timeline / ver tudo', 'Zoom timeline at cursor': 'Zoom da timeline no cursor',
  'Save · Export · Import': 'Salvar · exportar · trazer mídia', '✨ Ask AI: type what you want (runs on this device)': '✨ Pedir à IA: escreva o que quer (roda neste aparelho)', 'Safe zones': 'Zonas seguras', 'Space': 'Espaço',
  'Toggle animation (stopwatch)': 'Animar esta propriedade (cronômetro)', 'Previous keyframe': 'Keyframe anterior', 'Next keyframe': 'Próximo keyframe', 'Add keyframe': 'Pôr keyframe', 'Delete keyframe': 'Apagar keyframe',
  'Value graph': 'Curva de valor', 'Speed graph': 'Curva de velocidade', 'Collapse': 'Recolher', 'Keyframe interpolation': 'Passagem entre keyframes', 'Show / hide the Inspector': 'Mostrar / esconder o inspetor', 'Close panel': 'Fechar o painel',
  'Double-click to reset': 'Dois cliques para zerar', 'Track gain': 'Volume da trilha', 'Track pan': 'Lado da trilha', 'Reset track gain': 'Zerar o volume da trilha', 'Pan (dbl-click center)': 'Lado (dois cliques centralizam)',
  // ---- histórico (nomes das ações)
  'Move clips': 'Mover clipes', 'Trim': 'Aparar', 'Ripple trim': 'Aparar empurrando', 'Roll edit': 'Mover o corte', 'Slip': 'Deslizar o trecho', 'Split': 'Cortar', 'Rename clip': 'Renomear clipe', 'Rename track': 'Renomear trilha',
  'Rename marker': 'Renomear marcador', 'Move marker': 'Mover marcador', 'Toggle clip': 'Ligar / desligar clipe', 'Mute track': 'Trilha sem som', 'Solo track': 'Só esta trilha', 'Toggle track visibility': 'Mostrar / esconder trilha',
  'Reorder track': 'Mudar a ordem das trilhas', 'Rename project': 'Renomear projeto', 'Change speed': 'Mudar a velocidade', 'Add effect': 'Pôr efeito', 'Nudge': 'Empurrar', 'Link': 'Ligar', 'Unlink': 'Desligar',
  'Edit text': 'Mudar o texto', 'Font size': 'Tamanho da letra', 'Text color': 'Cor do texto', 'Caption style': 'Estilo da legenda', 'Highlight color': 'Cor do destaque', 'Words per line': 'Palavras por linha',
  'Edit caption word': 'Mudar palavra da legenda', 'Delete caption word': 'Apagar palavra da legenda', 'Rewrite captions': 'Reescrever a legenda', 'Close gaps': 'Fechar os buracos', 'Audio fade': 'Suavizar o áudio', 'Clip volume': 'Volume do clipe',
};

// textos com pedaços que mudam (nomes, números)
const R = [
  [/^saved (.+)$/, 'salvo às $1'],
  [/^Restored “(.+)”$/, 'Reaberto: “$1”'],
  [/^Opened “(.+)”$/, 'Aberto: “$1”'],
  [/^Exported ([\d.]+) MB$/, 'Exportado: $1 MB'],
  [/^Frame (\d+)\/(\d+) · ETA (\d+)s$/, 'Quadro $1 de $2 · faltam uns $3 s'],
  [/^Mixing audio (\d+)s \/ (\d+)s…$/, 'Misturando o áudio: $1 s de $2 s…'],
  [/^Recording in real time… ([\d.]+)s$/, 'Gravando em tempo real… $1 s'],
  [/^Project \((\d+)×(\d+)\)$/, 'Do projeto ($1×$2)'],
  [/^(.+) · frame-accurate WebCodecs$/, '$1 · quadro a quadro'],
  [/^(.+) · real-time capture$/, '$1 · gravação em tempo real'],
  [/^(\d+(?:\.\d+)?) \(project\)$/, '$1 (do projeto)'],
  [/^(.+) \(change in the viewer or with AI Auto-Reframe\)$/, '$1 (mude no visor)'],
  [/^Captions \((\d+) words\)$/, 'Legenda ($1 palavras)'],
  [/^Effects \((\d+)\)$/, 'Efeitos ($1)'],
  [/^(\d+) region\(s\) · times are in source seconds \(now ([\d.]+)s\)$/, '$1 região(ões) · os tempos são do vídeo cru, em segundos (agora $2 s)'],
  [/^Imported (\d+) file\(s\)$/, '$1 arquivo(s) trazido(s)'],
  [/^Importing (.+)…$/, 'Trazendo $1…'],
  [/^Added “(.+)” to the timeline$/, '“$1” entrou na timeline'],
  [/^Delete “(.+)” from this browser\? Media used only by it stays cached\.$/, 'Apagar “$1” deste navegador? As mídias usadas só por ele continuam guardadas.'],
  [/^(\d+) media file\(s\) are offline \((.+)\) — right-click them in Media → Reconnect \/ Relink$/, '$1 mídia(s) fora do ar ($2). Abra a timeline pelo estúdio com os mesmos arquivos, ou clique com o botão direito nelas em Mídia → Reconectar / Religar.'],
  [/^Save failed: (.*)$/, 'Não salvou: $1'],
  [/^Speed ([\d.]+)×$/, 'Velocidade $1×'],
  [/^Aspect (.+)$/, 'Formato $1'],
  [/^Track gain (-?[\d.]+) dB \(dbl-click resets\)$/, 'Volume da trilha: $1 dB (dois cliques zeram)'],
  [/^Track gain (-?[\d.]+) dB$/, 'Volume da trilha: $1 dB'],
  [/^Exports the frame at the playhead \((.+)\)\. For layered photo edits use the Image workspace\.$/, 'Exporta o quadro em que a agulha está ($1).'],
  [/^(.+) — drag to scrub$/, (m, a) => `${D[a] || a} — arraste para mudar`],
  [/^(\d+)\. (.+)$/, (m, n, a) => `${n}. ${D[a] || a}`],
  [/^↷ (.+)$/, (m, a) => `↷ ${D[a] || a}`],
];

// palavras que só valem num lugar da tela (fora dele querem dizer outra coisa)
const SO_AQUI = [
  ['#right', { 'Highlights': 'Altas luzes', 'Midtones': 'Meios-tons' }],
  ['.redact-box', { 'from': 'de', 'to': 'até' }],
];

// o que é do usuário e não se traduz
const PULA = 'input, textarea, .proj-name, .asset .nm, .th-row .nm, .proj-card .nm b, .redact-reg b, [data-seu]';
const PULA_ATRIBUTO = '.asset, .proj-card, [data-seu]'; // dicas e textos de exemplo dos campos são da interface: esses traduzem
const ATRIBUTOS = ['title', 'placeholder', 'aria-label'];

const tem = (d, k) => Object.prototype.hasOwnProperty.call(d, k);
function trad(txt, el) {
  if (!txt) return txt;
  const t = txt.trim(); if (t.length < 2) return txt;
  let o = tem(D, t) ? D[t] : (tem(D, txt) ? D[txt] : null);
  if (o == null && el) for (const [onde, d] of SO_AQUI) if (tem(d, t) && el.closest(onde)) { o = d[t]; break; }
  if (o == null) for (const [re, para] of R) if (re.test(t)) { o = t.replace(re, para); break; }
  return o == null || o === t ? txt : txt.replace(t, o);
}
function noTexto(n) {
  const p = n.parentElement; if (!p || p.closest(PULA) || p.tagName === 'SCRIPT' || p.tagName === 'STYLE') return;
  const v = n.nodeValue, o = trad(v, p); if (o !== v) n.nodeValue = o;
}
function noElemento(e) {
  if (e.nodeType !== 1 || e.closest(PULA_ATRIBUTO)) return;
  for (const a of ATRIBUTOS) { const v = e.getAttribute(a); if (v) { const o = trad(v, e); if (o !== v) e.setAttribute(a, o); } }
}
function varrer(raiz) {
  if (raiz.nodeType === 3) { noTexto(raiz); return; }
  if (raiz.nodeType !== 1) return;
  noElemento(raiz);
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) noTexto(n); else noElemento(n); }
}

/** Liga a tradução (uma vez). */
export function ligarPortugues() {
  if (typeof MutationObserver === 'undefined' || document.documentElement.dataset.pt) return;
  document.documentElement.dataset.pt = '1';
  varrer(document.body);
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === 'characterData') noTexto(m.target);
      else if (m.type === 'attributes') noElemento(m.target);
      else for (const n of m.addedNodes) varrer(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
}
