// AI-05g: speech to text on the website, in its own worker of the page (the clinic's database worker stays free meanwhile).
// The same free, open-source model as the computer program (main/speech.js: Whisper large-v3 turbo fine-tuned for Arabic dialects,
// Egyptian among them, in its 8-bit ONNX copy) runs here with Transformers.js and ONNX Runtime compiled to WebAssembly, on the device's
// own processor. The model is downloaded once from Hugging Face into the browser's own store for the site (Cache Storage,
// "transformers-cache"); after that it is read from there, without the internet. The sound never leaves the device.
//
// The page asks { id, op, ... } and gets { id, ok, value } or { id, ok: false, error } (an error is a key of renderer/i18n.js);
// while working it gets { event: 'progress', p } with p = { stage: 'download', done, mb } or { stage: 'listen', seconds }.
//   has { model: { id, files } }                          -> true when this browser keeps the whole model
//   download { model: { id, dtype } }                     -> true
//   remove { model: { id } }                              -> true
//   transcribe { model, lang, samples, download }         -> { text, seconds, took_s }
import * as T from './transformers.js';

const RATE = 16000;
const IDLE_MS = 10 * 60 * 1000;
const CACHE = 'transformers-cache';
const LANGS = { ar: 'arabic', en: 'english', auto: null };
const SMALL = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json'];
const url = (id, f) => `https://huggingface.co/${id}/resolve/main/${f}`;   // how Transformers.js names what it keeps

// set in load(): a kept model is read from the browser's store only, never the internet (so it works offline); the internet only for the first download
T.env.allowLocalModels = false;
T.env.allowRemoteModels = false;
T.env.localModelPath = new URL('./models/', import.meta.url).href;   // (nothing is there: a file missing from the store is "not found", not fetched from Hugging Face)
T.env.useBrowserCache = true;
T.env.backends.onnx.wasm.wasmPaths = new URL('./', import.meta.url).href;   // ONNX Runtime's own files come with the site, not from a CDN
// every processor core when the page is isolated (desktop-web/sw.js gives it the headers); one core otherwise (slower, still works)
T.env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, (self.navigator.hardwareConcurrency || 4))) : 1;

let loaded = null, busy = false, idle = null;
const post = (m) => self.postMessage(m);

async function has(model) {
  if (!self.caches || !model || !Array.isArray(model.files)) return false;
  const c = await caches.open(CACHE);
  for (const f of [...SMALL, ...model.files]) if (!(await c.match(url(model.id, f)))) return false;
  return true;
}
async function release() { const l = loaded; loaded = null; clearTimeout(idle); if (l) await l.model.dispose().catch(() => {}); }
const keepWarm = () => { clearTimeout(idle); idle = setTimeout(() => { if (!busy) release(); }, IDLE_MS); };

async function load(model, download) {
  if (loaded && loaded.id === model.id) return loaded;
  await release();
  const kept = await has(model);
  if (!kept && !download) throw new Error('sttNotDownloaded');
  T.env.allowLocalModels = kept; T.env.allowRemoteModels = !kept;
  const seen = {};
  let said = -1;
  const o = { progress_callback: (p) => {   // the model files only (the small ones would show 100% at once); one message per percent
    if (!p || p.status !== 'progress' || !(p.total > 1e6)) return;
    seen[p.file] = { loaded: p.loaded, total: p.total };
    const all = Object.values(seen), total = all.reduce((s, x) => s + x.total, 0), got = all.reduce((s, x) => s + x.loaded, 0);
    const done = Math.floor((got / total) * 100);
    if (done !== said) { said = done; post({ event: 'progress', p: { stage: 'download', done, mb: Math.round(total / 1e6) } }); }
  } };
  let parts;
  try {
    parts = await Promise.all([T.AutoTokenizer.from_pretrained(model.id, o), T.AutoProcessor.from_pretrained(model.id, o),
      T.AutoModelForSpeechSeq2Seq.from_pretrained(model.id, { ...o, dtype: model.dtype, device: 'wasm' })]);
  } catch (e) {
    console.error(e);
    throw new Error(kept ? 'sttBrokenCopy' : 'sttDownloadFailed');
  } finally { T.env.allowLocalModels = false; T.env.allowRemoteModels = false; }
  const [tokenizer, processor, m] = parts;
  loaded = { id: model.id, model: m, pipe: new T.AutomaticSpeechRecognitionPipeline({ task: 'automatic-speech-recognition', model: m, tokenizer, processor }) };
  return loaded;
}

async function once(fn) {
  if (busy) throw new Error('sttBusy');
  busy = true;
  try { return await fn(); } finally { busy = false; keepWarm(); }
}

const ops = {
  has: ({ model }) => has(model),
  download: ({ model }) => once(async () => { await load(model, true); return true; }),
  async remove({ model }) {
    if (busy) throw new Error('sttBusy');
    if (loaded && loaded.id === model.id) await release();
    if (self.caches) { const c = await caches.open(CACHE); for (const r of await c.keys()) if (r.url.includes(`/${model.id}/`)) await c.delete(r); }
    return true;
  },
  transcribe: ({ model, lang, samples, download }) => {
    const s = samples instanceof Float32Array ? samples : null;
    if (!s || s.length < RATE / 2) throw new Error('sttTooShort');
    return once(async () => {
      const { pipe } = await load(model, !!download);
      const seconds = Math.round(s.length / RATE);
      post({ event: 'progress', p: { stage: 'listen', seconds } });
      const started = Date.now();
      const out = await pipe(s, { task: 'transcribe', ...(LANGS[lang] ? { language: LANGS[lang] } : {}), chunk_length_s: 30, stride_length_s: 5 });
      const text = String((out && out.text) || '').replace(/\s+/g, ' ').trim().slice(0, 60000);
      if (!text) throw new Error('sttNothingHeard');
      return { text, seconds, took_s: Math.round((Date.now() - started) / 1000) };
    });
  },
};

self.onmessage = async ({ data }) => {
  const { id, op } = data || {};
  try {
    if (!ops[op]) throw new Error('notAllowed');
    post({ id, ok: true, value: await ops[op](data) });
  } catch (e) { post({ id, ok: false, error: String((e && e.message) || e) }); }
};
