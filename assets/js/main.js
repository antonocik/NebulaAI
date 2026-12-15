/* Nebula AI — application wiring. */

import {
  $, $$, esc, icon, debounce, perFrame, slugify, downloadBlob, downloadUrl, copyText,
} from './util.js';
import {
  state, save, saveNow, ensureConversation, activeConv, setActive, createConversation,
  deleteConversation, togglePin, renameConversation, addMessage, updateMessage,
  removeMessagesFrom, addGallery, clearGallery, removeGallery,
} from './store.js';
import { renderMarkdown, stripMarkdown } from './markdown.js';
import { streamChat, generateImage, createClip } from './providers.js';
import {
  refs, toast, openModal, closeModal, modalOpen, confirmDialog,
  renderSidebar, renderHeader, renderModelSelect, renderSuggestions, renderMessages,
  messageNode, mediaCardHtml, renderGallery, setGalleryFilter, renderPrompts, renderSkills,
  scrollToBottom, setStatus, renderStorage,
} from './ui.js';
import { openPalette, openSettings, openShortcuts, openLightbox, openSkillImport } from './modals.js';
import {
  installFromCatalog, removeSkill, setSkillEnabled, chatSkillBlock, promptSkillSuffix,
} from './skills.js';
import { PROMPTS, SUGGESTIONS } from './content.js';

let mode = 'chat';
let busy = false;
let controller = null;
let lastBreakpoint = '';

/* ---------------- theme + layout ---------------- */

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const setting = state.settings.theme;
  const dark = setting === 'auto' ? darkQuery.matches : setting === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $$('meta[name="theme-color"]').forEach((meta) => {
    meta.content = dark ? '#07070f' : '#f6f5fb';
  });
}

function applyAppearance() {
  document.documentElement.dataset.accent = state.settings.accent;
  document.documentElement.dataset.motion = state.settings.motion ? 'reduced' : 'full';
  applyTheme();
  drawStarfieldOnce();
}

function breakpoint() {
  if (window.innerWidth <= 640) return 'phone';
  if (window.innerWidth <= 900) return 'tablet';
  if (window.innerWidth <= 1120) return 'small';
  return 'desktop';
}

const sidebarOpen = () => !refs.app.classList.contains('hide-side');
const studioOpen = () => !refs.app.classList.contains('hide-studio');

function updateScrim() {
  const needs = (window.innerWidth <= 900 && sidebarOpen()) || (window.innerWidth <= 1120 && studioOpen());
  refs.scrim.hidden = !needs;
  $$('[data-act="toggle-sidebar"]').forEach((button) => button.setAttribute('aria-pressed', String(sidebarOpen())));
  $$('[data-act="toggle-studio"]').forEach((button) => button.setAttribute('aria-pressed', String(studioOpen())));
}

function applyLayoutDefaults() {
  const size = breakpoint();
  if (size === 'desktop') {
    refs.app.classList.remove('hide-side', 'hide-studio');
  } else if (size === 'small') {
    refs.app.classList.add('hide-studio');
    refs.app.classList.remove('hide-side');
  } else {
    refs.app.classList.add('hide-side', 'hide-studio');
  }
  lastBreakpoint = size;
  updateScrim();
}

function toggleSidebar() {
  refs.app.classList.toggle('hide-side');
  updateScrim();
}

function toggleStudio() {
  refs.app.classList.toggle('hide-studio');
  updateScrim();
}

/* ---------------- starfield ---------------- */

let stars = [];
let starRaf = 0;
const starCanvas = $('#starfield');
const starCtx = starCanvas?.getContext('2d');

function seedStars() {
  if (!starCanvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  starCanvas.width = window.innerWidth * dpr;
  starCanvas.height = window.innerHeight * dpr;
  starCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  stars = Array.from({ length: 120 }, () => ({
    x: Math.random() * window.innerWidth,
    y: Math.random() * window.innerHeight,
    r: Math.random() * 1.1 + 0.25,
    phase: Math.random() * Math.PI * 2,
    speed: Math.random() * 0.6 + 0.2,
  }));
}

function drawStarfieldOnce(time = 0) {
  if (!starCtx) return;
  const reduced = state.settings.motion;
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent-2').trim() || '#22d3ee';
  starCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  stars.forEach((star) => {
    const alpha = reduced ? 0.45 : 0.25 + 0.4 * Math.sin(time / 1100 * star.speed + star.phase);
    starCtx.globalAlpha = Math.max(0.05, alpha);
    starCtx.fillStyle = star.r > 0.95 ? accent : '#ffffff';
    starCtx.beginPath();
    starCtx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
    starCtx.fill();
  });
  starCtx.globalAlpha = 1;
}

function animateStarfield(time) {
  drawStarfieldOnce(time);
  starRaf = state.settings.motion ? 0 : requestAnimationFrame(animateStarfield);
}

function startStarfield() {
  seedStars();
  cancelAnimationFrame(starRaf);
  if (state.settings.motion) drawStarfieldOnce();
  else starRaf = requestAnimationFrame(animateStarfield);
}

/* ---------------- composer ---------------- */

function autogrow() {
  const input = refs.input;
  input.style.height = 'auto';
  input.style.height = `${Math.min(input.scrollHeight, 208)}px`;
}

function updateCharCount() {
  refs.charCount.textContent = String(refs.input.value.length);
}

const MODE_COPY = {
  chat: { placeholder: 'Tanya apa saja ke Nebula AI…', hint: 'Enter kirim · Shift+Enter baris baru' },
  image: { placeholder: 'Deskripsikan gambar yang kamu bayangkan…', hint: 'Enter membuat gambar · Shift+Enter baris baru' },
  video: { placeholder: 'Deskripsikan adegan untuk klip video…', hint: 'Enter membuat klip · Shift+Enter baris baru' },
};

function setMode(next) {
  mode = next;
  refs.composer.dataset.mode = next;
  $$('.seg').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === next)));
  refs.input.placeholder = MODE_COPY[next].placeholder;
  $('#composerHint').textContent = MODE_COPY[next].hint;
  const conv = activeConv();
  if (conv) conv.mode = next;
}

function setBusy(next) {
  busy = next;
  refs.composer.dataset.busy = next ? '1' : '0';
  refs.sendBtn.setAttribute('aria-label', next ? 'Hentikan jawaban' : 'Kirim pesan');
  refs.sendBtn.title = next ? 'Hentikan (Esc)' : 'Kirim (Enter)';
}

/* ---------------- conversation helpers ---------------- */

function openConversation(id) {
  if (busy) controller?.abort();
  setActive(id);
  renderSidebar();
  renderHeader();
  renderMessages(activeConv());
  setMode(activeConv()?.mode || 'chat');
  if (window.innerWidth <= 900) {
    refs.app.classList.add('hide-side');
    updateScrim();
  }
}

function newChat() {
  const current = activeConv();
  if (current && current.messages.length === 0) {
    refs.input.focus();
    if (window.innerWidth <= 900) { refs.app.classList.add('hide-side'); updateScrim(); }
    return;
  }
  const conv = createConversation();
  renderSidebar();
  renderHeader();
  renderMessages(conv);
  refs.input.value = '';
  autogrow();
  updateCharCount();
  setMode('chat');
  refs.input.focus();
  if (window.innerWidth <= 900) { refs.app.classList.add('hide-side'); updateScrim(); }
}

function buildApiMessages(conv) {
  const messages = [];
  const systemPrompt = state.settings.systemPrompt.trim() + chatSkillBlock();
  if (systemPrompt.trim()) {
    messages.push({ role: 'system', content: systemPrompt.trim() });
  }
  const history = conv.messages.filter((msg) =>
    (msg.role === 'user' || msg.role === 'assistant') && msg.content && msg.content.trim());
  const tail = [];
  let budget = 14000;
  for (let index = history.length - 1; index >= 0 && tail.length < 18; index -= 1) {
    const msg = history[index];
    const text = msg.content.slice(0, 4000);
    budget -= text.length;
    tail.unshift({ role: msg.role, content: text });
    if (budget <= 0) break;
  }
  return messages.concat(tail);
}

function createAssistantMessage(conv) {
  const msg = addMessage(conv, { role: 'assistant', content: '', model: state.settings.model });
  const node = messageNode(msg);
  refs.welcome.hidden = true;
  refs.messages.appendChild(node);
  const content = node.querySelector('.msg-content');
  content.classList.add('is-streaming');
  content.innerHTML = '<div class="typing" aria-label="Nebula sedang menulis"><i></i><i></i><i></i></div>';
  scrollToBottom(true);
  return { msg, node, content };
}

function finalizeMessage(conv, msg, node, text, model) {
  const content = node.querySelector('.msg-content');
  content.classList.remove('is-streaming');
  content.innerHTML = renderMarkdown(text);
  const badge = node.querySelector('.model-badge');
  if (badge && model) badge.textContent = model;
  updateMessage(conv, msg.id, { content: text, model: model || msg.model });
}

function showError(conv, msg, node, error, retry) {
  const content = node.querySelector('.msg-content');
  content.classList.remove('is-streaming', 'markdown');
  content.innerHTML =
    `<div class="error-card">${icon('alert', 16)}<div><b>Gagal mendapat jawaban</b>${esc(error.message || error)}` +
      `<div class="retry"><button class="btn small" type="button" data-retry="${msg.id}">${icon('refresh', 14)} Coba lagi</button></div>` +
    '</div></div>';
  updateMessage(conv, msg.id, { content: '', error: true });
  retry?.();
}

/* ---------------- chat ---------------- */

async function runChat(conv) {
  setBusy(true);
  setStatus('busy', 'Menulis…');
  const { msg, node, content } = createAssistantMessage(conv);
  controller = new AbortController();
  let started = false;

  const paint = perFrame(() => {
    content.innerHTML = renderMarkdown(msg.content);
    scrollToBottom();
  });

  try {
    const result = await streamChat({
      messages: buildApiMessages(conv),
      settings: state.settings,
      temperature: state.settings.temperature,
      signal: controller.signal,
      onDelta(piece) {
        if (!started) {
          started = true;
          content.innerHTML = '';
        }
        msg.content += piece;
        paint();
      },
      onModel(name) { msg.model = name; },
    });
    finalizeMessage(conv, msg, node, result.text, result.model);
    setStatus('idle', 'Siap');
    if (state.settings.autoSpeak) speak(result.text);
  } catch (error) {
    if (error?.name === 'AbortError') {
      if (msg.content.trim()) {
        finalizeMessage(conv, msg, node, msg.content, msg.model);
        toast('Jawaban dihentikan', 'info');
      } else {
        node.remove();
        removeMessagesFrom(conv, msg.id);
      }
      setStatus('idle', 'Dihentikan');
    } else {
      showError(conv, msg, node, error);
      setStatus('error', 'Gagal');
      toast(error.message || 'Terjadi kesalahan', 'err', 5000);
    }
  } finally {
    controller = null;
    setBusy(false);
    renderSidebar();
    renderHeader();
    save();
  }
}

/* ---------------- media ---------------- */

function progressCard(card, percent, label) {
  const bar = card?.querySelector('[data-progress-bar]');
  const text = card?.querySelector('[data-progress-label]');
  if (bar) bar.style.width = `${Math.min(99, percent)}%`;
  if (text && label) text.textContent = label;
}

function swapCard(card, media) {
  const holder = document.createElement('div');
  holder.innerHTML = mediaCardHtml(media);
  card.replaceWith(holder.firstElementChild);
}

function addMediaMessage(conv, media) {
  const msg = addMessage(conv, { role: 'assistant', content: '', media });
  const node = messageNode(msg);
  refs.welcome.hidden = true;
  refs.messages.appendChild(node);
  scrollToBottom(true);
  return { msg, node, card: node.querySelector('.media-card') };
}

async function runImage(conv, prompt, { aspect = '1:1', appendGallery = true } = {}) {
  setBusy(true);
  setStatus('busy', 'Menggambar…');
  const media = { type: 'image', status: 'loading', aspect, prompt, progress: 8, label: 'Menyiapkan kanvas…' };
  const { msg, card } = addMediaMessage(conv, media);

  let percent = 8;
  const ticker = setInterval(() => {
    percent = Math.min(92, percent + Math.random() * 9);
    progressCard(card, percent, percent > 70 ? 'Menyelesaikan detail…' : 'Melukis…');
  }, 700);

  try {
    const result = await generateImage(prompt + promptSkillSuffix('image'), { aspect });
    clearInterval(ticker);
    const done = { type: 'image', status: 'done', aspect, prompt, url: result.url, seed: result.seed };
    updateMessage(conv, msg.id, { media: done });
    swapCard(card, done);
    scrollToBottom();
    if (appendGallery) addGallery({ type: 'image', url: result.url, prompt, aspect, seed: result.seed });
    renderGallery();
    setStatus('idle', 'Siap');
  } catch (error) {
    clearInterval(ticker);
    const failed = { ...media, status: 'error', error: error.message };
    updateMessage(conv, msg.id, { media: failed });
    swapCard(card, failed);
    setStatus('error', 'Gagal');
    toast(error.message, 'err', 5000);
  } finally {
    setBusy(false);
    renderSidebar();
    save();
  }
}

async function runVideo(conv, prompt) {
  setBusy(true);
  setStatus('busy', 'Merender klip…');
  const aspect = '16:9';
  const media = { type: 'video', status: 'loading', aspect, prompt, progress: 6, label: 'Menyiapkan keyframe…' };
  const { msg, node, card } = addMediaMessage(conv, media);
  const frame = card.querySelector('.media-frame');

  try {
    const result = await createClip({
      prompt: prompt + promptSkillSuffix('video'),
      aspect,
      frames: 3,
      onProgress(label, percent) {
        progressCard(card, percent, label);
        const badge = card.querySelector('.badge-live');
        if (badge) badge.innerHTML = `<i></i>${esc(label.split(' ')[0].toLowerCase())}`;
      },
      onCanvas(canvas) {
        canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
        const loader = frame.querySelector('.media-loading');
        frame.insertBefore(canvas, loader || null);
        if (loader) {
          loader.style.background = 'transparent';
          loader.style.animation = 'none';
          loader.style.alignItems = 'end';
          loader.style.paddingBottom = '14px';
        }
      },
    });

    if (!result.blob) {
      const still = { type: 'image', status: 'done', aspect, prompt, url: result.poster, seed: null };
      updateMessage(conv, msg.id, { media: still });
      swapCard(card, still);
      addGallery({ type: 'image', url: result.poster, prompt, aspect });
      toast('Peramban ini belum mendukung perekaman klip — keyframe ditampilkan.', 'info', 5000);
    } else {
      const done = {
        type: 'video', status: 'done', aspect, prompt,
        url: result.url, poster: result.poster, transient: true,
      };
      updateMessage(conv, msg.id, { media: done });
      swapCard(card, done);
      addGallery({ type: 'video', url: result.url, poster: result.poster, prompt, aspect, transient: true });
      toast('Klip siap diputar dan diunduh', 'ok');
    }
    renderGallery();
    setStatus('idle', 'Siap');
    scrollToBottom();
  } catch (error) {
    const failed = { ...media, status: 'error', error: error.message };
    updateMessage(conv, msg.id, { media: failed });
    swapCard(card, failed);
    setStatus('error', 'Gagal');
    toast(error.message, 'err', 5000);
  } finally {
    setBusy(false);
    renderSidebar();
    save();
    node?.setAttribute('data-done', '1');
  }
}

/* ---------------- send / regenerate ---------------- */

async function respond(conv, kind, prompt, { appendUser = false } = {}) {
  if (appendUser) {
    addMessage(conv, { role: 'user', content: prompt });
    renderMessages(conv);
    renderHeader();
    renderSidebar();
  }
  if (kind === 'image') await runImage(conv, prompt);
  else if (kind === 'video') await runVideo(conv, prompt);
  else await runChat(conv);
}

async function sendMessage() {
  if (busy) {
    controller?.abort();
    return;
  }
  const text = refs.input.value.trim();
  if (!text) {
    refs.input.focus();
    return;
  }
  const conv = ensureConversation();
  refs.input.value = '';
  autogrow();
  updateCharCount();
  await respond(conv, mode, text, { appendUser: true });
}

async function regenerate(messageId) {
  const conv = activeConv();
  if (!conv) return;
  const index = conv.messages.findIndex((msg) => msg.id === messageId);
  if (index < 0) return;
  const target = conv.messages[index];
  const kind = target.media ? target.media.type : 'chat';
  const prompt = target.media?.prompt || [...conv.messages.slice(0, index)].reverse().find((msg) => msg.role === 'user')?.content;
  if (!prompt) return;
  removeMessagesFrom(conv, messageId);
  renderMessages(conv);
  await respond(conv, kind, prompt, { appendUser: false });
}

/* ---------------- speech ---------------- */

let speaking = false;

function speak(text) {
  if (!('speechSynthesis' in window)) {
    toast('Peramban ini tidak mendukung suara', 'err');
    return;
  }
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(stripMarkdown(text).slice(0, 4000));
  utterance.lang = 'id-ID';
  utterance.rate = 1.03;
  utterance.onstart = () => { speaking = true; };
  utterance.onend = () => { speaking = false; };
  speechSynthesis.speak(utterance);
  speaking = true;
}

function stopSpeaking() {
  speechSynthesis.cancel();
  speaking = false;
}

/* ---------------- voice input ---------------- */

function setupVoice() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const button = $('#micBtn');
  if (!Recognition) {
    button.hidden = true;
    return;
  }
  const recognition = new Recognition();
  recognition.lang = 'id-ID';
  recognition.interimResults = true;
  recognition.continuous = false;
  let listening = false;
  let base = '';

  recognition.onresult = (event) => {
    let transcript = '';
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      transcript += event.results[index][0].transcript;
    }
    refs.input.value = `${base}${transcript}`.trimStart();
    autogrow();
    updateCharCount();
  };
  recognition.onend = () => {
    listening = false;
    button.setAttribute('aria-pressed', 'false');
  };
  recognition.onerror = (event) => {
    listening = false;
    button.setAttribute('aria-pressed', 'false');
    if (event.error !== 'aborted') toast('Input suara gagal dimulai', 'err');
  };

  button.addEventListener('click', () => {
    if (listening) {
      recognition.stop();
      return;
    }
    base = refs.input.value ? `${refs.input.value} ` : '';
    try {
      recognition.start();
      listening = true;
      button.setAttribute('aria-pressed', 'true');
      toast('Mendengarkan… bicara sekarang', 'info', 2200);
    } catch {
      toast('Mikrofon tidak bisa diakses', 'err');
    }
  });
}

/* ---------------- export ---------------- */

function exportConversation() {
  const conv = activeConv();
  if (!conv || !conv.messages.length) {
    toast('Belum ada percakapan untuk diekspor', 'info');
    return;
  }
  const lines = [`# ${conv.title}`, '', `_Diekspor ${new Date().toLocaleString('id-ID')} · Nebula AI_`, ''];
  conv.messages.forEach((msg) => {
    lines.push(`## ${msg.role === 'user' ? 'Kamu' : 'Nebula AI'}`);
    lines.push('');
    if (msg.content) lines.push(msg.content);
    if (msg.media) {
      lines.push('');
      lines.push(`**${msg.media.type === 'video' ? 'Klip video' : 'Gambar'}** — prompt: ${msg.media.prompt}`);
      if (msg.media.url) lines.push(`![${msg.media.type}](${msg.media.url})`);
    }
    lines.push('');
  });
  downloadBlob(new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' }), `${slugify(conv.title)}.md`);
  toast('Percakapan diekspor', 'ok');
}

/* ---------------- studio tabs ---------------- */

const PANES = { gallery: '#galleryPane', prompts: '#promptsPane', skills: '#skillsPane' };

function selectStudioTab(name) {
  $$('.studio-tab').forEach((item) => item.setAttribute('aria-selected', String(item.dataset.tab === name)));
  Object.entries(PANES).forEach(([pane, selector]) => {
    $(selector).hidden = pane !== name;
  });
  if (name === 'skills') renderSkills();
}

function openSkillsPanel() {
  refs.app.classList.remove('hide-studio');
  updateScrim();
  selectStudioTab('skills');
}

/* ---------------- palette ---------------- */

function paletteCommands() {
  const conversations = state.conversations.slice(0, 6).map((conv) => ({
    group: 'Percakapan',
    label: conv.title,
    icon: 'chat',
    hint: conv.pinned ? 'disematkan' : '',
    run: () => openConversation(conv.id),
  }));
  const prompts = PROMPTS.flatMap((group) => group.items.slice(0, 2).map((item) => ({
    group: 'Prompt',
    label: item.title,
    icon: item.mode === 'image' ? 'image' : item.mode === 'video' ? 'video' : 'sparkle',
    hint: group.category.toLowerCase(),
    run: () => usePrompt(item.prompt, item.mode),
  })));

  return [
    { group: 'Aksi', label: 'Percakapan baru', icon: 'plus', hint: 'Ctrl+Shift+O', run: newChat },
    { group: 'Aksi', label: 'Mode: Ngobrol', icon: 'chat', run: () => setMode('chat') },
    { group: 'Aksi', label: 'Mode: Gambar', icon: 'image', run: () => setMode('image') },
    { group: 'Aksi', label: 'Mode: Video', icon: 'video', run: () => setMode('video') },
    { group: 'Aksi', label: 'Ekspor percakapan', icon: 'download', run: exportConversation },
    { group: 'Tampilan', label: 'Tema gelap / terang', icon: 'moon', hint: 'Ctrl+Shift+L', run: toggleTheme },
    { group: 'Tampilan', label: 'Riwayat percakapan', icon: 'chat', hint: 'Ctrl+B', run: toggleSidebar },
    { group: 'Tampilan', label: 'Studio', icon: 'image', hint: 'Ctrl+J', run: toggleStudio },
    { group: 'Skill', label: 'Impor skill (JSON / URL)', icon: 'plus', run: openSkillImport },
    { group: 'Skill', label: 'Buka panel skill', icon: 'sparkle', run: openSkillsPanel },
    { group: 'Tampilan', label: 'Pengaturan', icon: 'settings', run: openSettings },
    { group: 'Tampilan', label: 'Pintasan keyboard', icon: 'command', hint: 'Ctrl+/', run: openShortcuts },
    ...conversations,
    ...prompts,
  ];
}

function usePrompt(prompt, promptMode = 'chat') {
  setMode(promptMode);
  refs.input.value = prompt;
  autogrow();
  updateCharCount();
  refs.input.focus();
  toast('Prompt dimasukkan ke kotak pesan', 'ok', 2000);
}

function toggleTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  state.settings.theme = dark ? 'light' : 'dark';
  applyTheme();
  save();
  toast(dark ? 'Mode terang aktif' : 'Mode gelap aktif', 'info', 1800);
}

/* ---------------- gallery ---------------- */

async function downloadGalleryItem(id) {
  const item = state.gallery.find((entry) => entry.id === id);
  if (!item) return;
  const ext = item.type === 'video' ? 'webm' : 'jpg';
  const ok = await downloadUrl(item.url, `nebula-${slugify(item.prompt || 'karya')}.${ext}`);
  toast(ok ? 'Unduhan dimulai' : 'Membuka berkas di tab baru', ok ? 'ok' : 'info');
}

async function clearGalleryWithConfirm() {
  if (!state.gallery.length) {
    toast('Galeri sudah kosong', 'info');
    return;
  }
  const ok = await confirmDialog({
    title: 'Bersihkan galeri?',
    message: 'Semua gambar dan klip di studio akan dihapus dari peramban ini.',
    confirmLabel: 'Bersihkan',
  });
  if (!ok) return;
  clearGallery();
  renderGallery();
  toast('Galeri dibersihkan', 'ok');
}

/* ---------------- events ---------------- */

function bindEvents() {
  /* rail / header / studio actions */
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-act]');
    if (!trigger) return;
    const action = trigger.dataset.act;
    const map = {
      'new-chat': newChat,
      palette: () => openPalette(paletteCommands()),
      'toggle-sidebar': toggleSidebar,
      'toggle-studio': toggleStudio,
      theme: toggleTheme,
      settings: openSettings,
      shortcuts: openShortcuts,
      export: exportConversation,
      'clear-gallery': clearGalleryWithConfirm,
      'install-skill': openSkillImport,
    };
    if (map[action]) {
      event.preventDefault();
      map[action]();
    }
  });

  refs.scrim.addEventListener('click', () => {
    refs.app.classList.add('hide-side', 'hide-studio');
    updateScrim();
  });

  /* composer */
  refs.composer.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage();
  });

  refs.input.addEventListener('input', () => {
    autogrow();
    updateCharCount();
  });

  refs.input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.isComposing) {
      const forceSend = event.ctrlKey || event.metaKey;
      if (forceSend || (!event.shiftKey && state.settings.sendOnEnter)) {
        event.preventDefault();
        sendMessage();
      }
    }
    if (event.key === 'Escape' && busy) {
      controller?.abort();
    }
  });

  $$('.seg').forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.mode));
  });

  $$('.mode-card').forEach((button) => {
    button.addEventListener('click', () => {
      setMode(button.dataset.mode);
      refs.input.focus();
    });
  });

  refs.modelSelect.addEventListener('change', () => {
    state.settings.model = refs.modelSelect.value;
    save();
    toast(`Model: ${refs.modelSelect.selectedOptions[0]?.textContent || ''}`, 'info', 2000);
  });

  /* suggestions + prompts */
  refs.suggestGrid.addEventListener('click', (event) => {
    const button = event.target.closest('[data-suggest]');
    if (!button) return;
    const item = SUGGESTIONS[Number(button.dataset.suggest)];
    if (item) usePrompt(item.prompt, item.mode);
  });

  refs.promptList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-prompt]');
    if (!button) return;
    usePrompt(decodeURIComponent(button.dataset.prompt), button.dataset.mode);
  });

  refs.promptSearch.addEventListener('input', debounce(() => renderPrompts(refs.promptSearch.value), 120));

  /* sidebar */
  refs.convSearch.addEventListener('input', debounce(renderSidebar, 120));

  [refs.convList, refs.pinnedList].forEach((list) => {
    list.addEventListener('click', async (event) => {
      const pin = event.target.closest('[data-pin]');
      if (pin) {
        togglePin(pin.dataset.pin);
        renderSidebar();
        return;
      }
      const del = event.target.closest('[data-del]');
      if (del) {
        const conv = state.conversations.find((item) => item.id === del.dataset.del);
        const ok = await confirmDialog({
          title: 'Hapus percakapan?',
          message: `"${conv?.title || 'Percakapan'}" akan dihapus dari peramban ini.`,
          confirmLabel: 'Hapus',
        });
        if (ok) {
          deleteConversation(del.dataset.del);
          renderSidebar();
          renderHeader();
          renderMessages(activeConv());
        }
        return;
      }
      const item = event.target.closest('[data-conv]');
      if (item) openConversation(item.dataset.conv);
    });

    list.addEventListener('dblclick', (event) => {
      const item = event.target.closest('[data-conv]');
      if (!item) return;
      const conv = state.conversations.find((entry) => entry.id === item.dataset.conv);
      if (!conv) return;
      openModal({
        title: 'Ubah nama percakapan',
        html:
          `<div class="field"><label for="renameInput">Nama</label>` +
          `<input id="renameInput" type="text" value="${esc(conv.title)}" autofocus maxlength="80" /></div>` +
          '<div class="btn-row" style="justify-content:flex-end"><button class="btn" data-cancel>Batal</button>' +
          '<button class="btn primary" data-save>Simpan</button></div>',
        onMount(body) {
          const input = body.querySelector('#renameInput');
          const commit = () => {
            renameConversation(conv.id, input.value || conv.title);
            renderSidebar();
            renderHeader();
            closeModal();
          };
          body.querySelector('[data-save]').addEventListener('click', commit);
          body.querySelector('[data-cancel]').addEventListener('click', closeModal);
          input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') commit();
          });
          input.select();
        },
      });
    });
  });

  /* studio tabs + filters */
  $$('.studio-tab').forEach((tab) => {
    tab.addEventListener('click', () => selectStudioTab(tab.dataset.tab));
  });

  /* skills panel */
  $('#skillsPane').addEventListener('click', (event) => {
    const install = event.target.closest('[data-skill-install]');
    if (install) {
      try {
        const { added, skipped } = installFromCatalog(install.dataset.skillInstall);
        renderSkills();
        toast(added.length ? `${added[0].name} terpasang` : `Dilewati — ${skipped[0]?.reason || 'tidak bisa dipasang'}`, added.length ? 'ok' : 'info');
      } catch (error) {
        toast(error.message, 'err');
      }
      return;
    }

    const toggle = event.target.closest('[data-skill-toggle]');
    if (toggle) {
      const skill = setSkillEnabled(toggle.dataset.skillToggle, toggle.getAttribute('aria-pressed') !== 'true');
      renderSkills();
      if (skill) toast(`${skill.name} ${skill.enabled ? 'diaktifkan' : 'dinonaktifkan'}`, 'info', 2000);
      return;
    }

    const remove = event.target.closest('[data-skill-remove]');
    if (remove) {
      const removed = removeSkill(remove.dataset.skillRemove);
      renderSkills();
      if (removed) toast(`${removed.name} dihapus`, 'info', 2200);
    }
  });

  $$('.fchip').forEach((chip) => {
    chip.addEventListener('click', () => setGalleryFilter(chip.dataset.filter));
  });

  refs.galleryGrid.addEventListener('click', async (event) => {
    const dl = event.target.closest('[data-gallery-dl]');
    if (dl) {
      event.stopPropagation();
      await downloadGalleryItem(dl.dataset.galleryDl);
      return;
    }
    const del = event.target.closest('[data-gallery-del]');
    if (del) {
      event.stopPropagation();
      const ok = await confirmDialog({
        title: 'Hapus karya?',
        message: 'Karya ini akan dihapus dari galeri.',
        confirmLabel: 'Hapus',
      });
      if (ok) {
        removeGallery(del.dataset.galleryDel);
        renderGallery();
      }
      return;
    }
    const item = event.target.closest('[data-gallery]');
    if (item) {
      const entry = state.gallery.find((galleryItem) => galleryItem.id === item.dataset.gallery);
      if (entry) openLightbox(entry);
    }
  });

  refs.galleryGrid.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const item = event.target.closest('[data-gallery]');
    if (!item) return;
    event.preventDefault();
    const entry = state.gallery.find((galleryItem) => galleryItem.id === item.dataset.gallery);
    if (entry) openLightbox(entry);
  });

  /* message actions */
  refs.messages.addEventListener('click', async (event) => {
    const retry = event.target.closest('[data-retry]');
    if (retry) {
      regenerate(retry.dataset.retry);
      return;
    }
    const copyBtn = event.target.closest('[data-copy-code]');
    if (copyBtn) {
      const code = copyBtn.closest('.code-block')?.querySelector('pre')?.textContent || '';
      const ok = await copyText(code);
      copyBtn.dataset.done = ok ? '1' : '0';
      copyBtn.querySelector('span').textContent = ok ? 'Tersalin' : 'Gagal';
      setTimeout(() => {
        copyBtn.dataset.done = '0';
        const label = copyBtn.querySelector('span');
        if (label) label.textContent = 'Salin';
      }, 1600);
      return;
    }

    const mediaButton = event.target.closest('[data-media-act]');
    if (mediaButton) {
      const msgEl = mediaButton.closest('.msg');
      const conv = activeConv();
      const msg = conv?.messages.find((item) => item.id === msgEl?.dataset.id);
      const media = msg?.media;
      if (!media) return;
      const action = mediaButton.dataset.mediaAct;
      if (action === 'zoom') {
        openLightbox({ ...media, prompt: media.prompt });
      } else if (action === 'download') {
        const ext = media.type === 'video' ? 'webm' : 'jpg';
        const ok = await downloadUrl(media.url, `nebula-${slugify(media.prompt)}.${ext}`);
        toast(ok ? 'Unduhan dimulai' : 'Membuka berkas di tab baru', ok ? 'ok' : 'info');
      } else if (action === 'variation') {
        await runImage(conv, media.prompt, { aspect: media.aspect });
      }
      return;
    }

    const action = event.target.closest('[data-act]');
    if (!action) return;
    const conv = activeConv();
    const msg = conv?.messages.find((item) => item.id === action.dataset.id);
    if (!msg) return;
    if (action.dataset.act === 'copy') {
      const ok = await copyText(msg.content);
      action.dataset.done = ok ? '1' : '0';
      const label = action.querySelector('span');
      if (label) label.textContent = ok ? 'Tersalin' : 'Gagal';
      setTimeout(() => {
        action.dataset.done = '0';
        if (label) label.textContent = 'Salin';
      }, 1600);
    } else if (action.dataset.act === 'regen') {
      regenerate(msg.id);
    } else if (action.dataset.act === 'speak') {
      if (speaking) {
        stopSpeaking();
        toast('Suara dihentikan', 'info', 1600);
      } else {
        speak(msg.content);
        toast('Membacakan jawaban…', 'info', 1600);
      }
    }
  });

  /* keyboard */
  document.addEventListener('keydown', (event) => {
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openPalette(paletteCommands());
    } else if (mod && event.shiftKey && event.key.toLowerCase() === 'o') {
      event.preventDefault();
      newChat();
    } else if (mod && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      toggleSidebar();
    } else if (mod && event.key.toLowerCase() === 'j') {
      event.preventDefault();
      toggleStudio();
    } else if (mod && event.shiftKey && event.key.toLowerCase() === 'l') {
      event.preventDefault();
      toggleTheme();
    } else if (mod && event.key === '/') {
      event.preventDefault();
      openShortcuts();
    } else if (event.key === 'Escape') {
      if (modalOpen()) closeModal();
      else if (busy) controller?.abort();
    } else if (event.key === 'Tab' && modalOpen()) {
      const focusable = $$('.modal button, .modal input, .modal textarea, .modal select, .modal a[href]')
        .filter((node) => !node.disabled && node.offsetParent !== null);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  refs.modalRoot.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) closeModal();
  });

  /* responsive + system events */
  window.addEventListener('resize', debounce(() => {
    const size = breakpoint();
    if (size !== lastBreakpoint) applyLayoutDefaults();
    updateScrim();
  }, 120));

  window.addEventListener('online', () => setStatus('idle', 'Siap'));
  window.addEventListener('offline', () => setStatus('offline', 'Offline'));

  document.addEventListener('nebula:settings', () => {
    applyAppearance();
    startStarfield();
    renderModelSelect();
  });

  document.addEventListener('nebula:data-imported', () => {
    renderSidebar();
    renderHeader();
    renderMessages(activeConv());
    renderGallery();
    applyAppearance();
  });

  window.addEventListener('beforeunload', saveNow);
}

/* ---------------- boot ---------------- */

function boot() {
  applyAppearance();
  startStarfield();
  applyLayoutDefaults();
  setMode(activeConv()?.mode || 'chat');
  setStatus(navigator.onLine ? 'idle' : 'offline', navigator.onLine ? 'Siap' : 'Offline');
  renderModelSelect();
  renderSuggestions();
  renderPrompts();
  renderSkills();
  renderGallery();
  renderSidebar();
  renderHeader();

  const conv = activeConv();
  if (conv) {
    while (conv.messages.length) {
      const last = conv.messages[conv.messages.length - 1];
      if (last.role === 'assistant' && !last.content && !last.media) conv.messages.pop();
      else break;
    }
    renderMessages(conv);
  } else {
    renderMessages(null);
  }

  refs.input.value = '';
  autogrow();
  updateCharCount();
  bindEvents();
  setupVoice();
  renderStorage();

  if (state.settings.theme === 'auto') {
    darkQuery.addEventListener?.('change', applyTheme);
  }
}

boot();
