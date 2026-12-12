// Worker do Qwen 3.5 (visão + linguagem) no navegador: roda na placa de vídeo do aparelho por WebGPU,
// sem servidor e sem chave. O modelo vem do Hugging Face na 1ª vez (~2,2 GB) e fica no cache do navegador.
// A biblioteca (Transformers.js 4) e o motor ONNX vêm do jsDelivr; o app não carrega cópia própria dela.
const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
let T = null;
const post = (m) => self.postMessage(m);
let proc = null, model = null, carregando = null, qual = '';

async function carregar(modelo, host, device, ort, lib) {
  if (model && qual === modelo) return;
  if (!carregando) carregando = (async () => {
    if (!T) { T = await import(lib || LIB); T.env.allowLocalModels = false; T.env.allowRemoteModels = true; T.env.useBrowserCache = true; }
    const { AutoProcessor, Qwen3_5ForConditionalGeneration, env } = T;
    if (host) { env.remoteHost = host; env.remotePathTemplate = '{model}/'; } // espelho do modelo (testes)
    if (ort) env.backends.onnx.wasm.wasmPaths = ort; // motor ONNX local (testes); o padrão vem do jsDelivr
    let f16 = false;
    if (device !== 'wasm') {
      if (!self.navigator || !navigator.gpu) throw new Error('sem_webgpu');
      const ad = await navigator.gpu.requestAdapter(); if (!ad) throw new Error('sem_webgpu');
      f16 = ad.features.has('shader-f16');
    }
    const arquivos = new Map();
    const prog = (p) => { if (p && p.status === 'progress' && p.total) { arquivos.set(p.file, [p.loaded, p.total]); let a = 0, b = 0; for (const [x, y] of arquivos.values()) { a += x; b += y; } post({ tipo: 'baixando', feito: a, total: b }); } };
    proc = await AutoProcessor.from_pretrained(modelo, { progress_callback: prog });
    model = await Qwen3_5ForConditionalGeneration.from_pretrained(modelo, {
      dtype: { embed_tokens: 'q4', vision_encoder: f16 ? 'fp16' : 'fp32', decoder_model_merged: 'q4' },
      device: device === 'wasm' ? 'wasm' : 'webgpu', progress_callback: prog });
    qual = modelo;
  })().finally(() => { carregando = null; });
  return carregando;
}

async function perguntar(url, perguntas, lado, maxTokens) {
  let img = null;
  if (url) { // sem imagem: pergunta só de texto (ex.: revisar a legenda)
    img = await T.RawImage.read(url);
    const k = lado / Math.max(img.width, img.height);
    img = await img.resize(Math.max(32, Math.round(img.width * k / 32) * 32), Math.max(32, Math.round(img.height * k / 32) * 32));
  }
  const out = [];
  for (let i = 0; i < perguntas.length; i++) {
    const conversa = [{ role: 'user', content: [...(img ? [{ type: 'image' }] : []), { type: 'text', text: perguntas[i] }] }];
    const texto = proc.apply_chat_template(conversa, { add_generation_prompt: true, enable_thinking: false });
    const inputs = img ? await proc(texto, img) : await proc(texto);
    const ids = await model.generate({ ...inputs, max_new_tokens: Array.isArray(maxTokens) ? maxTokens[i] : maxTokens, do_sample: false });
    out.push(proc.batch_decode(ids.slice(null, [inputs.input_ids.dims.at(-1), null]), { skip_special_tokens: true })[0].trim());
  }
  return out;
}

self.onmessage = async (e) => {
  const { id, cmd, modelo, host, device, ort, lib } = e.data;
  try {
    await carregar(modelo, host, device, ort, lib);
    if (cmd === 'load') return post({ id, ok: true });
    if (cmd === 'ask') return post({ id, ok: true, respostas: await perguntar(e.data.url, e.data.perguntas, e.data.lado || 768, e.data.maxTokens || 40) });
    post({ id, ok: false, erro: 'comando desconhecido' });
  } catch (err) { post({ id, ok: false, erro: String(err && err.message || err) }); }
};
