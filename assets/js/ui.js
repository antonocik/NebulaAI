/* Rendering + interaction layer. Chat orchestration lives in main.js. */

import { $, $$, el, esc, icon, clockTime, timeAgo, fmtBytes } from './util.js';
import { renderMarkdown } from './markdown.js';
import {
  state, save, storageBytes, activeConv, setActive, createConversation,
  deleteConversation, togglePin, renameConversation, clearGallery, removeGallery,
} from './store.js';
import { SUGGESTIONS, PROMPTS, SKILL_CATALOG } from './content.js';
import { MODE_LABEL } from './skills.js';
import { availableModels } from './providers.js';

export const refs = {
  app: $('#app'),
  sidebar: $('#sidebar'),
  studio: $('#studio'),
  scrim: $('#scrim'),
  convList: $('#convList'),
  pinnedList: $('#pinnedList'),
  pinnedGroup: $('[data-group="pinned"]'),
  convEmpty: $('#convEmpty'),
  convSearch: $('#convSearch'),
  messages: $('#messages'),
  welcome: $('#welcome'),
  suggestGrid: $('#suggestGrid'),
  chatScroll: $('#chatScroll'),
  chatTitle: $('#chatTitle'),
  chatSub: $('#chatSub'),
  statusChip: $('#statusChip'),
  statusText: $('#statusText'),
  composer: $('#composer'),
  input: $('#input'),
  sendBtn: $('#sendBtn'),
  modelSelect: $('#modelSelect'),
  charCount: $('#charCount'),
  galleryGrid: $('#galleryGrid'),
  galleryEmpty: $('#galleryEmpty'),
  promptList: $('#promptList'),
  promptSearch: $('#promptSearch'),
  skillList: $('#skillList'),
  skillCatalog: $('#skillCatalog'),
  skillBadge: $('#skillBadge'),
  modalRoot: $('#modalRoot'),
  modalPanel: $('#modalPanel'),
  modalBody: $('#modalBody'),
  modalTitle: $('#modalTitle'),
  toasts: $('#toasts'),
  storageLabel: $('#storageLabel'),
  storageBar: $('#storageBar'),
};

export const emit = (name, detail) =>
  document.dispatchEvent(new CustomEvent(`nebula:${name}`, { detail }));

/* ---------------- toasts ---------------- */

const TOAST_ICON = { ok: 'check', err: 'alert', info: 'sparkle' };

export function toast(message, kind = 'info', ms = 3400) {
  const node = el('div', { class: 'toast', dataset: { kind }, role: 'status' },
    `${icon(TOAST_ICON[kind] || 'sparkle', 15)}<span>${esc(message)}</span>`);
  refs.toasts.appendChild(node);
  setTimeout(() => {
    node.classList.add('out');
    setTimeout(() => node.remove(), 260);
  }, ms);
}

/* ---------------- modal core ---------------- */

let cleanup = null;
let lastFocus = null;

export function openModal({ title = '', kind = 'default', html = '', onMount, hideHead = false }) {
  lastFocus = document.activeElement;
  refs.modalRoot.hidden = false;
  refs.modalPanel.dataset.kind = kind;
  refs.modalTitle.textContent = title;
  refs.modalPanel.querySelector('.modal-head').hidden = hideHead;
  refs.modalBody.innerHTML = html;
  cleanup = onMount?.(refs.modalBody, refs.modalPanel) || null;
  const target = refs.modalPanel.querySelector('[autofocus]') || refs.modalPanel.querySelector('button, input, textarea, select');
  requestAnimationFrame(() => target?.focus());
  return refs.modalPanel;
}

export function closeModal() {
  if (refs.modalRoot.hidden) return;
  try { cleanup?.(); } finally { cleanup = null; }
  refs.modalRoot.hidden = true;
  refs.modalBody.innerHTML = '';
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  lastFocus = null;
}

export const modalOpen = () => !refs.modalRoot.hidden;

export function confirmDialog({ title = 'Konfirmasi', message = '', confirmLabel = 'Lanjutkan', danger = true }) {
  return new Promise((resolve) => {
    openModal({
      title,
      kind: 'confirm',
      html:
        `<p class="confirm-text">${esc(message)}</p>` +
        `<div class="btn-row" style="justify-content:flex-end;margin-top:18px">` +
          '<button class="btn" data-no>Batal</button>' +
          `<button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(confirmLabel)}</button>` +
        '</div>',
      onMount(body) {
        body.querySelector('[data-no]').addEventListener('click', () => { closeModal(); resolve(false); });
        body.querySelector('[data-yes]').addEventListener('click', () => { closeModal(); resolve(true); });
      },
    });
  });
}

/* ---------------- sidebar ---------------- */

function convRow(conv) {
  const current = conv.id === state.activeId;
  return (
    `<li class="conv-row">` +
      `<button class="conv-item" type="button" data-conv="${conv.id}" aria-current="${current}">` +
        icon('chat', 14) +
        `<span class="conv-text">${esc(conv.title)}</span>` +
      '</button>' +
      '<span class="conv-tools">' +
        `<button class="conv-tool" type="button" data-pin="${conv.id}" aria-pressed="${conv.pinned}" title="Sematkan" aria-label="Sematkan percakapan">${icon('pin', 13)}</button>` +
        `<button class="conv-tool" type="button" data-del="${conv.id}" title="Hapus" aria-label="Hapus percakapan">${icon('trash', 13)}</button>` +
      '</span>' +
    '</li>'
  );
}

export function renderSidebar() {
  const query = (refs.convSearch.value || '').trim().toLowerCase();
  const matches = state.conversations.filter((conv) => !query || conv.title.toLowerCase().includes(query));
  const pinned = matches.filter((conv) => conv.pinned);
  const rest = matches.filter((conv) => !conv.pinned);

  refs.convList.innerHTML = rest.map(convRow).join('');
  refs.pinnedList.innerHTML = pinned.map(convRow).join('');
  refs.pinnedGroup.hidden = pinned.length === 0;
  refs.convEmpty.hidden = matches.length > 0;
  refs.convEmpty.innerHTML = query
    ? 'Tidak ada percakapan yang cocok.'
    : 'Belum ada percakapan.<br>Mulai dari kotak di bawah.';
  renderStorage();
}

export function renderStorage() {
  const bytes = storageBytes();
  refs.storageLabel.textContent = fmtBytes(bytes);
  const pct = Math.min(100, (bytes / (5 * 1024 * 1024)) * 100);
  refs.storageBar.style.width = `${Math.max(pct, bytes ? 3 : 0)}%`;
}

export function renderHeader() {
  const conv = activeConv();
  refs.chatTitle.textContent = conv?.title || 'Percakapan baru';
  const count = conv?.messages.length || 0;
  refs.chatSub.textContent = count
    ? `${count} pesan · ${timeAgo(conv.updatedAt)}`
    : 'Nebula AI siap membantu';
  document.title = conv?.messages.length ? `${conv.title} — Nebula AI` : 'Nebula AI — Studio Kreatif';
}

export function renderModelSelect() {
  const models = availableModels(state.settings);
  const current = models.some((model) => model.id === state.settings.model)
    ? state.settings.model
    : models[0].id;
  refs.modelSelect.innerHTML = models
    .map((model) => `<option value="${esc(model.id)}"${model.id === current ? ' selected' : ''}>${esc(model.label)} · ${esc(model.hint)}</option>`)
    .join('');
  refs.modelSelect.value = current;
  state.settings.model = current;
}

/* ---------------- welcome ---------------- */

export function renderSuggestions() {
  refs.suggestGrid.innerHTML = SUGGESTIONS.map((item, index) =>
    `<button class="suggest" type="button" data-suggest="${index}">` +
      `<span class="suggest-top"><span class="suggest-tag">${esc(item.tag)}</span>` +
        `<span class="suggest-arrow">${icon('arrowRight', 13)}</span></span>` +
      `<p>${esc(item.prompt.split('\n')[0].slice(0, 120))}</p>` +
    '</button>').join('');
}

/* ---------------- messages ---------------- */

const ACTIONS = (msg) =>
  `<div class="msg-actions">` +
    `<button class="act" type="button" data-act="copy" data-id="${msg.id}" title="Salin">${icon('copy', 13)}<span>Salin</span></button>` +
    `<button class="act" type="button" data-act="regen" data-id="${msg.id}" title="Buat ulang jawaban">${icon('refresh', 13)}<span>Ulangi</span></button>` +
    `<button class="act" type="button" data-act="speak" data-id="${msg.id}" title="Bacakan">${icon('volume', 13)}<span>Bacakan</span></button>` +
  '</div>';

export function mediaCardHtml(media) {
  const aspect = media.aspect || '1:1';
  const prompt = esc(media.prompt || '');
  const status = media.status || 'done';

  if (status === 'loading') {
    return (
      `<div class="media-card" data-media="${media.id || ''}">` +
        `<div class="media-frame" data-aspect="${aspect}">` +
          '<div class="media-loading"><div class="ld-inner">' +
            '<div class="ld-ring"></div>' +
            `<span data-progress-label>${esc(media.label || 'Menyiapkan…')}</span>` +
            `<div class="ld-bar"><span data-progress-bar style="width:${media.progress || 8}%"></span></div>` +
          '</div></div>' +
        '</div>' +
        `<div class="media-bar"><span class="mb-prompt">${prompt}</span>` +
          `<span class="badge-live"><i></i>${media.type === 'video' ? 'merender' : 'menggambar'}</span>` +
        '</div>' +
      '</div>'
    );
  }

  if (status === 'error') {
    return (
      `<div class="media-card" data-media="${media.id || ''}">` +
        '<div class="error-card" style="border-radius:0;border:0">' +
          icon('alert', 16) +
          `<div><b>${media.type === 'video' ? 'Klip gagal dibuat' : 'Gambar gagal dibuat'}</b>${esc(media.error || 'Coba lagi dengan prompt lain.')}</div>` +
        '</div>' +
      '</div>'
    );
  }

  if (media.type === 'video') {
    const src = media.url || '';
    return (
      `<div class="media-card" data-media="${media.id || ''}">` +
        `<div class="media-frame" data-aspect="${aspect}">` +
          (src
            ? `<video src="${src}" poster="${esc(media.poster || '')}" controls loop playsinline preload="metadata"></video>`
            : `<img src="${esc(media.poster || '')}" alt="${prompt}" loading="lazy" data-media-act="zoom" />` +
              '<span class="media-note">Klip hanya tersimpan selama sesi ini — keyframe tetap tersimpan.</span>') +
        '</div>' +
        `<div class="media-bar"><span class="mb-prompt">${prompt}</span>` +
          `<button class="act" type="button" data-media-act="zoom" title="Perbesar">${icon('expand', 13)}</button>` +
          `<button class="act" type="button" data-media-act="download" title="Unduh klip">${icon('download', 13)}</button>` +
        '</div>' +
      '</div>'
    );
  }

  return (
    `<div class="media-card" data-media="${media.id || ''}">` +
      `<div class="media-frame" data-aspect="${aspect}">` +
        `<img src="${esc(media.url)}" alt="${prompt}" loading="lazy" data-media-act="zoom" />` +
      '</div>' +
      `<div class="media-bar"><span class="mb-prompt">${prompt}</span>` +
        `<button class="act" type="button" data-media-act="variation" title="Buat variasi">${icon('sparkle', 13)}</button>` +
        `<button class="act" type="button" data-media-act="zoom" title="Perbesar">${icon('expand', 13)}</button>` +
        `<button class="act" type="button" data-media-act="download" title="Unduh">${icon('download', 13)}</button>` +
      '</div>' +
    '</div>'
  );
}

export function messageNode(msg) {
  const isUser = msg.role === 'user';
  const node = el('article', { class: 'msg', dataset: { role: msg.role, id: msg.id } });
  const media = msg.media ? mediaCardHtml(msg.media) : '';
  node.innerHTML =
    `<div class="avatar ${isUser ? 'me' : 'ai'}" aria-hidden="true">${isUser ? 'K' : ''}</div>` +
    '<div class="msg-body">' +
      '<div class="msg-meta">' +
        `<span class="who">${isUser ? 'Kamu' : 'Nebula AI'}</span>` +
        '<span class="meta-dot"></span>' +
        `<span>${clockTime(msg.createdAt)}</span>` +
        (msg.model ? `<span class="model-badge">${esc(msg.model)}</span>` : '') +
      '</div>' +
      `<div class="msg-content${isUser ? '' : ' markdown'}">${isUser ? esc(msg.content) : renderMarkdown(msg.content)}</div>` +
      media +
      (isUser ? '' : ACTIONS(msg)) +
    '</div>';
  return node;
}

export function renderMessages(conv) {
  refs.messages.innerHTML = '';
  refs.welcome.hidden = Boolean(conv && conv.messages.length);
  if (!conv) return;
  const fragment = document.createDocumentFragment();
  conv.messages.forEach((msg) => fragment.appendChild(messageNode(msg)));
  refs.messages.appendChild(fragment);
  scrollToBottom(true);
}

export function nearBottom(threshold = 140) {
  const node = refs.chatScroll;
  return node.scrollHeight - node.scrollTop - node.clientHeight < threshold;
}

export function scrollToBottom(force = false) {
  if (!force && !nearBottom()) return;
  requestAnimationFrame(() => {
    refs.chatScroll.scrollTop = refs.chatScroll.scrollHeight;
  });
}

/* ---------------- gallery ---------------- */

let galleryFilter = 'all';

export function renderGallery() {
  const items = state.gallery.filter((item) => galleryFilter === 'all' || item.type === galleryFilter);
  refs.galleryGrid.innerHTML = items.map((item) =>
    `<figure class="g-item" data-gallery="${item.id}" tabindex="0" role="button" aria-label="${esc(item.prompt || 'Karya')}">` +
      (item.type === 'video' && item.url
        ? `<video src="${item.url}" muted loop playsinline preload="metadata"></video>`
        : `<img src="${esc(item.url || item.poster || '')}" alt="${esc(item.prompt || '')}" loading="lazy" />`) +
      `<span class="g-kind">${item.type === 'video' ? 'video' : 'gambar'}</span>` +
      `<div class="g-ov">` +
        `<button class="act" type="button" data-gallery-dl="${item.id}" title="Unduh">${icon('download', 13)}</button>` +
        `<button class="act" type="button" data-gallery-del="${item.id}" title="Hapus">${icon('trash', 13)}</button>` +
      '</div>' +
    '</figure>').join('');
  refs.galleryEmpty.hidden = items.length > 0;
}

export function setGalleryFilter(filter) {
  galleryFilter = filter;
  $$('.fchip').forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.filter === filter)));
  renderGallery();
}

/* ---------------- prompts ---------------- */

export function renderPrompts(query = '') {
  const needle = query.trim().toLowerCase();
  const categories = PROMPTS
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        !needle || item.title.toLowerCase().includes(needle) || item.prompt.toLowerCase().includes(needle)),
    }))
    .filter((group) => group.items.length);

  refs.promptList.innerHTML = categories.length
    ? categories.map((group) =>
        `<div><div class="prompt-cat">${esc(group.category)}</div>` +
        group.items.map((item) =>
          `<button class="prompt-item" type="button" data-prompt="${encodeURIComponent(item.prompt)}" data-mode="${item.mode}">` +
            `<span class="prompt-item-top"><b>${esc(item.title)}</b><span class="prompt-mode">${esc(item.mode === 'chat' ? 'teks' : item.mode)}</span></span>` +
            `<p>${esc(item.prompt)}</p>` +
          '</button>').join('') +
        '</div>').join('')
    : '<p class="p-empty">Tidak ada prompt yang cocok.</p>';
}

/* ---------------- skills ---------------- */

const skillCard = (skill, { installed }) => {
  const actions = installed
    ? `<button class="switch" type="button" data-skill-toggle="${skill.id}" aria-pressed="${skill.enabled}" ` +
        `aria-label="Aktifkan ${esc(skill.name)}" title="${skill.enabled ? 'Nonaktifkan' : 'Aktifkan'}"></button>` +
      `<button class="skill-del" type="button" data-skill-remove="${skill.id}" aria-label="Hapus ${esc(skill.name)}">` +
        `${icon('trash', 13)}</button>`
    : `<button class="btn small" type="button" data-skill-install="${skill.id}">Pasang</button>`;

  return `<div class="skill-card${installed && !skill.enabled ? ' is-off' : ''}">` +
    `<span class="skill-ico">${icon(skill.icon, 15)}</span>` +
    `<div class="skill-tx"><b>${esc(skill.name)}<span class="skill-mode">${esc(MODE_LABEL[skill.mode] || skill.mode)}</span></b>` +
      `<p>${esc(skill.summary || 'Tanpa ringkasan.')}</p></div>` +
    `<div class="skill-act">${actions}</div>` +
  '</div>';
};

export function renderSkills() {
  const installed = state.skills;
  refs.skillList.innerHTML = installed.length
    ? installed.map((skill) => skillCard(skill, { installed: true })).join('')
    : '<p class="p-empty">Belum ada skill terpasang. Pilih dari katalog di bawah atau impor JSON.</p>';

  refs.skillCatalog.innerHTML = SKILL_CATALOG.map((entry) => {
    const taken = installed.some((skill) => skill.nameKey === entry.name.toLowerCase());
    if (taken) {
      return `<div class="skill-card is-taken">` +
        `<span class="skill-ico">${icon(entry.icon, 15)}</span>` +
        `<div class="skill-tx"><b>${esc(entry.name)}<span class="skill-mode">${esc(MODE_LABEL[entry.mode])}</span></b>` +
          `<p>${esc(entry.summary)}</p></div>` +
        `<div class="skill-act"><span class="skill-tag">${icon('check', 12)} Terpasang</span></div>` +
      '</div>';
    }
    return skillCard({ ...entry, id: entry.id }, { installed: false });
  }).join('');

  const active = installed.filter((skill) => skill.enabled).length;
  refs.skillBadge.hidden = active === 0;
  refs.skillBadge.textContent = String(active);
}

/* ---------------- status ---------------- */

export function setStatus(stateName, label) {
  refs.statusChip.dataset.state = stateName;
  refs.statusText.textContent = label;
}
