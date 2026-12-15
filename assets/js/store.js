/* Conversation + settings persistence (localStorage). */

import { uid } from './util.js';

const KEY = 'nebula.ai.v1';
const MAX_MESSAGES = 120;
const MAX_CONVERSATIONS = 60;

export const DEFAULT_SETTINGS = {
  theme: 'auto',
  accent: 'violet',
  temperature: 0.7,
  systemPrompt:
    'Kamu adalah Nebula AI, asisten yang ramah, ringkas, dan sangat teknis bila perlu. ' +
    'Jawab dalam bahasa yang dipakai pengguna. Gunakan markdown (judul, daftar, blok kode) bila membantu.',
  streaming: true,
  sendOnEnter: true,
  autoSpeak: false,
  motion: false,
  model: 'auto',
  custom: { enabled: false, baseUrl: '', apiKey: '', model: '' },
};

function mergeSettings(raw = {}) {
  return { ...DEFAULT_SETTINGS, ...raw, custom: { ...DEFAULT_SETTINGS.custom, ...(raw.custom || {}) } };
}

function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      settings: mergeSettings(parsed.settings),
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      activeId: parsed.activeId ?? null,
      gallery: Array.isArray(parsed.gallery) ? parsed.gallery : [],
      skills: Array.isArray(parsed.skills) ? parsed.skills : [],
    };
  } catch (err) {
    console.warn('Nebula: gagal membaca penyimpanan lokal', err);
    return null;
  }
}

export const state =
  loadState() || { settings: mergeSettings(), conversations: [], activeId: null, gallery: [], skills: [] };

function payload() {
  return JSON.stringify({
    settings: state.settings,
    conversations: state.conversations.slice(0, MAX_CONVERSATIONS).map((conv) => ({
      ...conv,
      messages: conv.messages.slice(-MAX_MESSAGES).map((msg) =>
        msg.media?.transient ? { ...msg, media: { ...msg.media, url: '' } } : msg),
    })),
    activeId: state.activeId,
    gallery: state.gallery.filter((item) => !item.transient).slice(0, 40),
    skills: state.skills,
  });
}

let timer = null;

function write() {
  try {
    localStorage.setItem(KEY, payload());
    return;
  } catch {
    /* quota exceeded — drop the oldest half and retry once */
  }
  if (state.conversations.length > 1) {
    state.conversations.length = Math.max(1, Math.floor(state.conversations.length / 2));
    try {
      localStorage.setItem(KEY, payload());
      return;
    } catch { /* still too big */ }
  }
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function save() {
  clearTimeout(timer);
  timer = setTimeout(write, 250);
}

export function saveNow() {
  clearTimeout(timer);
  write();
}

export function storageBytes() {
  try {
    return new Blob([localStorage.getItem(KEY) || '']).size;
  } catch {
    return 0;
  }
}

export const activeConv = () =>
  state.conversations.find((conv) => conv.id === state.activeId) || null;

export function titleFrom(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Percakapan baru';
  return clean.length > 48 ? `${clean.slice(0, 48).trimEnd()}…` : clean;
}

export function createConversation({ title = 'Percakapan baru', mode = 'chat' } = {}) {
  const conv = {
    id: uid('c'),
    title,
    mode,
    pinned: false,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: [],
  };
  state.conversations.unshift(conv);
  state.activeId = conv.id;
  save();
  return conv;
}

export const ensureConversation = () => activeConv() || createConversation();

export function setActive(id) {
  state.activeId = id;
  save();
}

export function deleteConversation(id) {
  const index = state.conversations.findIndex((conv) => conv.id === id);
  if (index < 0) return;
  state.conversations.splice(index, 1);
  if (state.activeId === id) state.activeId = state.conversations[0]?.id ?? null;
  save();
}

export function togglePin(id) {
  const conv = state.conversations.find((item) => item.id === id);
  if (!conv) return;
  conv.pinned = !conv.pinned;
  save();
}

export function renameConversation(id, title) {
  const conv = state.conversations.find((item) => item.id === id);
  if (!conv) return;
  conv.title = titleFrom(title);
  save();
}

export function addMessage(conv, message) {
  const msg = { id: uid('m'), createdAt: Date.now(), ...message };
  conv.messages.push(msg);
  conv.updatedAt = Date.now();
  if (message.role === 'user' && conv.title === 'Percakapan baru') conv.title = titleFrom(message.content);
  save();
  return msg;
}

export function updateMessage(conv, id, patch) {
  const msg = conv.messages.find((item) => item.id === id);
  if (!msg) return null;
  Object.assign(msg, patch);
  conv.updatedAt = Date.now();
  save();
  return msg;
}

export function removeMessagesFrom(conv, id) {
  const index = conv.messages.findIndex((item) => item.id === id);
  if (index < 0) return;
  conv.messages.splice(index);
  save();
}

export function addGallery(item) {
  const entry = { id: uid('g'), createdAt: Date.now(), ...item };
  state.gallery.unshift(entry);
  state.gallery = state.gallery.slice(0, 60);
  save();
  return entry;
}

export function removeGallery(id) {
  const index = state.gallery.findIndex((item) => item.id === id);
  if (index >= 0) {
    const [entry] = state.gallery.splice(index, 1);
    if (entry?.transient) URL.revokeObjectURL(entry.url);
    save();
  }
}

export function clearGallery() {
  state.gallery.forEach((item) => { if (item.transient) URL.revokeObjectURL(item.url); });
  state.gallery = [];
  save();
}

export function exportState() {
  return JSON.stringify(
    { exportedAt: new Date().toISOString(), app: 'Nebula AI', ...JSON.parse(payload()) },
    null,
    2,
  );
}

export function importState(json) {
  const parsed = JSON.parse(json);
  if (!parsed || typeof parsed !== 'object') throw new Error('Berkas tidak dikenali');
  if (Array.isArray(parsed.conversations)) state.conversations = parsed.conversations;
  if (parsed.settings) state.settings = mergeSettings(parsed.settings);
  if (Array.isArray(parsed.gallery)) state.gallery = parsed.gallery;
  if (Array.isArray(parsed.skills)) state.skills = parsed.skills;
  state.activeId = state.conversations[0]?.id ?? null;
  saveNow();
}
