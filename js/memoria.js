// Memória dos takes já analisados (v98): fica no próprio computador (IndexedDB). O mesmo vídeo cru, cortado no mesmo
// ponto, com o mesmo produto e a mesma IA não é analisado de novo — nem em outra leva, nem em outro dia.
const BANCO = 'estudio-takes', CAIXA = 'desc', MAX = 8000; let banco = null;
const abrir = () => banco || (banco = new Promise((ok) => {
  try {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(CAIXA); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
  } catch { ok(null); }
}));
export async function lembrar(chaves) { // Map chave → o que foi guardado
  const out = new Map(), db = await abrir(); if (!db || !chaves.length) return out;
  try {
    const cx = db.transaction(CAIXA).objectStore(CAIXA);
    await Promise.all(chaves.map(k => new Promise(ok => { const r = cx.get(k); r.onsuccess = () => { if (r.result && r.result.v) out.set(k, r.result.v); ok(); }; r.onerror = () => ok(); })));
  } catch {}
  return out;
}
export async function guardar(pares) { // [[chave, valor], …]
  const db = await abrir(); if (!db || !pares.length) return;
  try {
    const tx = db.transaction(CAIXA, 'readwrite'), cx = tx.objectStore(CAIXA), t = Date.now();
    for (const [k, v] of pares) cx.put({ v, t }, k);
    await new Promise(ok => { tx.oncomplete = tx.onerror = tx.onabort = () => ok(); });
    const n = await new Promise(ok => { const r = db.transaction(CAIXA).objectStore(CAIXA).count(); r.onsuccess = () => ok(r.result); r.onerror = () => ok(0); });
    if (n > MAX) db.transaction(CAIXA, 'readwrite').objectStore(CAIXA).clear(); // memória cheia: recomeça
  } catch {}
}

// v105: a leitura rápida de cada take (os números que o modelo de imagem devolve, ~100 KB por take), num banco à parte. Guarda os 600 mais
// novos (~60 MB); os mais antigos saem
const B2 = 'estudio-leitura', C2 = 'takes', MAX2 = 600; let banco2 = null, conta2 = 0;
const abrir2 = () => banco2 || (banco2 = new Promise((ok) => {
  try {
    const r = indexedDB.open(B2, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(C2).createIndex('t', 't'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); r.onblocked = () => ok(null);
  } catch { ok(null); }
}));
export async function lembrarLeitura(chaves) {
  const out = new Map(), db = await abrir2(); if (!db || !chaves.length) return out;
  try { const cx = db.transaction(C2).objectStore(C2); await Promise.all(chaves.map(k => new Promise(ok => { const r = cx.get(k); r.onsuccess = () => { if (r.result && r.result.v) out.set(k, r.result.v); ok(); }; r.onerror = () => ok(); }))); } catch {}
  return out;
}
export async function guardarLeitura(k, v) {
  const db = await abrir2(); if (!db) return;
  try {
    const tx = db.transaction(C2, 'readwrite'), cx = tx.objectStore(C2); cx.put({ v, t: Date.now() }, k);
    if (++conta2 % 40 === 1) { const r = cx.count(); r.onsuccess = () => { let sobra = r.result - MAX2; if (sobra <= 0) return; cx.index('t').openCursor().onsuccess = (e) => { const c = e.target.result; if (c && sobra-- > 0) { c.delete(); c.continue(); } }; }; }
  } catch {}
}
