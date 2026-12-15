/* Model + media providers. All calls are made straight from the browser. */

const FREE_AI_ENDPOINT = 'https://api.free.ai/v1/chat/completions';
const POLLINATIONS_ENDPOINT = 'https://text.pollinations.ai/openai';
const IMAGE_ENDPOINT = 'https://image.pollinations.ai/prompt';

export const ASPECTS = {
  '1:1': { w: 1024, h: 1024, label: 'Kotak 1:1' },
  '16:9': { w: 1280, h: 720, label: 'Lanskap 16:9' },
  '9:16': { w: 720, h: 1280, label: 'Potret 9:16' },
  '4:3': { w: 1152, h: 864, label: 'Klasik 4:3' },
};

export const MODELS = [
  { id: 'auto', label: 'Nebula Core', hint: 'cepat' },
  { id: 'auto-coding', label: 'Nebula Coder', hint: 'kode' },
  { id: 'auto-reasoning', label: 'Nebula Reasoner', hint: 'nalar' },
];

export function availableModels(settings) {
  const models = MODELS.map((model) => ({ ...model }));
  if (settings?.custom?.enabled && settings.custom.model) {
    models.push({ id: settings.custom.model, label: settings.custom.model, hint: 'kustom' });
  }
  return models;
}

function customEndpoint(base) {
  const clean = String(base || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (/\/chat\/completions$/.test(clean)) return clean;
  if (/\/v\d+$/.test(clean)) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

/**
 * Ordered list of OpenAI-compatible endpoints. The first one that answers wins,
 * so a hiccup from one free provider does not break the conversation.
 */
function targets(settings) {
  const list = [];
  if (settings?.custom?.enabled && settings.custom.baseUrl) {
    list.push({
      id: 'custom',
      url: customEndpoint(settings.custom.baseUrl),
      headers: settings.custom.apiKey
        ? { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.custom.apiKey}` }
        : { 'Content-Type': 'application/json' },
      model: settings.custom.model || settings.model,
    });
  }
  const wanted = settings?.model || 'auto';
  const model = MODELS.some((entry) => entry.id === wanted) ? wanted : 'auto';
  list.push({
    id: 'free.ai',
    url: FREE_AI_ENDPOINT,
    headers: { 'Content-Type': 'application/json' },
    model,
  });
  list.push({
    id: 'pollinations',
    url: POLLINATIONS_ENDPOINT,
    headers: { 'Content-Type': 'application/json' },
    model: 'openai',
  });
  return list;
}

function describeError(error) {
  if (error?.name === 'AbortError') return error;
  const message = String(error?.message || error);
  if (/Failed to fetch|NetworkError|Load failed/i.test(message)) {
    return new Error('Koneksi ke model gagal. Periksa jaringan, lalu coba lagi.');
  }
  return new Error(message);
}

/** Turn a provider error body into a short, human message. */
function friendlyError(status, raw) {
  let info = {};
  try {
    const data = JSON.parse(raw);
    info = { code: data?.error?.code || data?.code, message: data?.error?.message || data?.message };
  } catch { /* not JSON */ }

  const haystack = `${info.code || ''} ${info.message || ''}`;
  if (status === 429 || /RATE_LIMIT|FREE_LIMIT|rate limit|free limit|one request at a time|too many requests/i.test(haystack)) {
    const error = new Error('Batas gratis sedang tercapai — penyedia hanya melayani satu permintaan pada satu waktu. Tunggu beberapa detik lalu coba lagi, atau pasang endpoint sendiri di Pengaturan.');
    error.retryable = true;
    return error;
  }
  if (/invalid model/i.test(haystack)) {
    return new Error('Model tidak dikenali penyedia. Pilih model lain atau periksa nama model di Pengaturan.');
  }
  return new Error(info.message ? `Gagal (${status}): ${info.message.slice(0, 180)}` : `Gagal (HTTP ${status})`);
}

/** Retry once on provider rate limits; abortable. */
async function withRetry(run, { attempts = 2, delay = 2600, signal } = {}) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      lastError = error;
      if (!error.retryable || attempt === attempts - 1) throw error;
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, delay);
        signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new DOMException('Dibatalkan', 'AbortError'));
        }, { once: true });
      });
    }
  }
  throw lastError;
}

function pickContent(json) {
  const choice = json?.choices?.[0];
  const message = choice?.message || choice?.delta || {};
  return message.content ?? message.reasoning_content ?? (typeof json === 'string' ? json : '');
}

/** Non-streaming request, used as a fallback when SSE is unavailable. */
async function chatOnce(body, target, signal) {
  const res = await withRetry(async () => {
    const response = await fetch(target.url, {
      method: 'POST',
      headers: target.headers,
      body: JSON.stringify({ ...body, model: target.model, stream: false }),
      signal,
    });
    if (!response.ok) throw friendlyError(response.status, await response.text().catch(() => ''));
    return response;
  }, { signal });
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error('Jawaban penyedia tidak bisa dibaca. Coba lagi.');
  }
  const text = pickContent(data);
  if (!text || !String(text).trim()) throw new Error('Model tidak mengembalikan jawaban.');
  return { text: String(text), model: data?.model || target.model };
}

/** Typewriter replay for providers that only answer in one piece. */
async function replay(text, onDelta, signal) {
  const size = Math.max(3, Math.ceil(text.length / 220));
  for (let index = 0; index < text.length; index += size) {
    if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    onDelta(text.slice(index, index + size));
    await new Promise((resolve) => setTimeout(resolve, 14));
  }
}

async function readEventStream(res, target, onDelta, onModel) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let modelName = '';

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const raw of lines) {
      const line = raw.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        const json = JSON.parse(payload);
        if (json.model) modelName = json.model;
        const piece = json?.choices?.[0]?.delta?.content ?? '';
        if (piece) {
          text += piece;
          onDelta(piece);
        }
      } catch { /* partial JSON — ignore this frame */ }
    }
  }
  return { text, model: modelName || target.model };
}

async function streamRequest(body, target, signal, onDelta, onModel) {
  const res = await withRetry(async () => {
    let response;
    try {
      response = await fetch(target.url, {
        method: 'POST',
        headers: target.headers,
        body: JSON.stringify({ ...body, model: target.model, stream: true }),
        signal,
      });
    } catch (error) {
      throw describeError(error);
    }
    if (!response.ok) throw friendlyError(response.status, await response.text().catch(() => ''));
    return response;
  }, { signal });

  const type = res.headers.get('content-type') || '';
  if (!res.body || type.includes('application/json')) {
    const data = await res.json();
    const text = pickContent(data);
    if (!text) throw new Error('Model tidak mengembalikan jawaban.');
    onModel?.(data?.model || target.model);
    onDelta(String(text));
    return { text: String(text), model: data?.model || target.model };
  }

  const result = await readEventStream(res, target, onDelta, onModel);
  if (!result.text.trim()) throw new Error('Jawaban kosong dari model.');
  onModel?.(result.model);
  return result;
}

/**
 * Stream a chat completion. Calls `onDelta(chunk)` for every token batch and
 * resolves with the full text. Providers that cannot stream are replayed as a
 * typewriter so the UI keeps the same feel, and a failing provider falls back
 * to the next one in the chain.
 */
export async function streamChat({ messages, settings, temperature, signal, onDelta, onModel }) {
  const body = {
    messages,
    temperature: Number.isFinite(temperature) ? temperature : 0.7,
  };

  let emitted = false;
  const emit = (piece) => {
    emitted = true;
    onDelta(piece);
  };

  const failures = [];
  for (const target of targets(settings)) {
    try {
      if (settings?.streaming === false) {
        const result = await chatOnce(body, target, signal);
        onModel?.(result.model);
        await replay(result.text, emit, signal);
        return result;
      }
      return await streamRequest(body, target, signal, emit, onModel);
    } catch (error) {
      if (error?.name === 'AbortError' || emitted) throw error;
      failures.push(error);
    }
  }

  const limited = failures.find((error) => error.retryable);
  throw limited || failures[0] || new Error('Semua penyedia sedang tidak tersedia. Coba lagi nanti.');
}

export async function testConnection(settings) {
  const started = performance.now();
  const failures = [];
  for (const target of targets(settings)) {
    try {
      const result = await chatOnce(
        { model: target.model, messages: [{ role: 'user', content: 'Balas satu kata: siap' }] },
        target,
      );
      return { ms: Math.round(performance.now() - started), model: result.model, provider: target.id, text: result.text.slice(0, 60) };
    } catch (error) {
      failures.push(`${target.id}: ${error.message}`);
    }
  }
  throw new Error(failures.join(' · '));
}

/* ---------------- images ---------------- */

export function buildImageUrl(prompt, { aspect = '1:1', seed } = {}) {
  const size = ASPECTS[aspect] || ASPECTS['1:1'];
  const params = new URLSearchParams({
    width: String(size.w),
    height: String(size.h),
    seed: String(seed ?? Math.floor(Math.random() * 1_000_000)),
    nologo: 'true',
    model: 'sana',
    enhance: 'true',
  });
  return `${IMAGE_ENDPOINT}/${encodeURIComponent(prompt)}?${params.toString()}`;
}

export function loadImage(url, { crossOrigin = 'anonymous', timeout = 90_000 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('Gambar terlalu lama dimuat.'));
    }, timeout);
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error('Gambar gagal dimuat.'));
    };
    img.src = url;
  });
}

export async function generateImage(prompt, { aspect = '1:1', seed } = {}) {
  const url = buildImageUrl(prompt, { aspect, seed });
  await loadImage(url);
  return { url, aspect, seed };
}

/* ---------------- video (canvas + MediaRecorder) ---------------- */

const clipSize = (aspect) => ({
  '1:1': [720, 720],
  '16:9': [960, 540],
  '9:16': [540, 960],
  '4:3': [800, 600],
}[aspect] || [960, 540]);

export const canRecordClip = () =>
  typeof MediaRecorder !== 'undefined' &&
  typeof HTMLCanvasElement !== 'undefined' &&
  typeof HTMLCanvasElement.prototype.captureStream === 'function';

function drawCover(ctx, img, W, H, progress, drift) {
  const scale = Math.max(W / img.width, H / img.height) * (1.04 + 0.14 * progress);
  const w = img.width * scale;
  const h = img.height * scale;
  const x = (W - w) * (0.5 + 0.1 * Math.sin(progress * Math.PI + drift));
  const y = (H - h) * (0.5 + 0.1 * Math.cos(progress * Math.PI + drift));
  ctx.drawImage(img, x, y, w, h);
}

function paintFrame(ctx, images, W, H, elapsed, segment) {
  const index = Math.min(Math.floor(elapsed / segment), images.length - 1);
  const progress = Math.min(1, (elapsed - index * segment) / segment);
  ctx.fillStyle = '#05050b';
  ctx.fillRect(0, 0, W, H);
  drawCover(ctx, images[index], W, H, progress, index);

  if (index < images.length - 1 && progress > 0.7) {
    const alpha = (progress - 0.7) / 0.3;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawCover(ctx, images[index + 1], W, H, 0, index + 1);
    ctx.restore();
  }

  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.85);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
}

/**
 * Turn a prompt into a short cinematic clip: several generated keyframes are
 * cross-faded with a slow zoom, recorded from a canvas to WebM.
 */
export async function createClip({
  prompt,
  aspect = '16:9',
  frames = 3,
  segment = 2.4,
  onProgress,
  onCanvas,
  signal,
}) {
  const urls = Array.from({ length: frames }, () => buildImageUrl(prompt, { aspect }));
  const images = [];

  for (let index = 0; index < urls.length; index += 1) {
    if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
    onProgress?.(`Menyiapkan keyframe ${index + 1}/${urls.length}`, Math.round((index / urls.length) * 45));
    images.push(await loadImage(urls[index]));
  }

  const [W, H] = clipSize(aspect);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  onCanvas?.(canvas);

  if (!canRecordClip()) {
    return { blob: null, frames: urls, poster: urls[0], canvas: null };
  }

  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find((type) => MediaRecorder.isTypeSupported(type)) || 'video/webm';
  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks = [];
  recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
  const stopped = new Promise((resolve) => { recorder.onstop = resolve; });

  recorder.start(250);
  const total = images.length * segment;
  const started = performance.now();

  await new Promise((resolve) => {
    const tick = (now) => {
      if (signal?.aborted) return resolve();
      const elapsed = Math.min((now - started) / 1000, total);
      paintFrame(ctx, images, W, H, elapsed, segment);
      onProgress?.('Merender klip sinematik', 45 + Math.round((elapsed / total) * 55));
      if (elapsed >= total) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  recorder.stop();
  stream.getTracks().forEach((track) => track.stop());
  await stopped;

  if (signal?.aborted) throw new DOMException('Dibatalkan', 'AbortError');
  const blob = new Blob(chunks, { type: mime });
  return { blob, url: URL.createObjectURL(blob), frames: urls, poster: urls[0], mime, canvas };
}
