/* Overlay views: command palette, settings, shortcuts, media lightbox. */

import { esc, icon, downloadUrl, debounce, slugify } from './util.js';
import { state, save, exportState, importState, storageBytes } from './store.js';
import { openModal, closeModal, confirmDialog, toast, renderModelSelect, renderStorage, renderSkills } from './ui.js';
import { SHORTCUTS } from './content.js';
import { testConnection } from './providers.js';
import { parseSkillJson, fetchSkillJson, installSkills } from './skills.js';

const ACCENTS = [
  { id: 'violet', color: '#8b5cf6' },
  { id: 'cyan', color: '#22d3ee' },
  { id: 'lime', color: '#a3e635' },
  { id: 'amber', color: '#fbbf24' },
  { id: 'rose', color: '#fb7185' },
];

const MOD = navigator.platform?.toLowerCase().includes('mac') ? '⌘' : 'Ctrl';
const keyLabel = (key) => (key === 'Ctrl' ? MOD : key);

/* ---------------- command palette ---------------- */

export function openPalette(commands) {
  const panel = openModal({
    title: 'Palet perintah',
    kind: 'palette',
    hideHead: true,
    html:
      `<div class="palette-field">${icon('search', 17)}` +
        '<input id="paletteInput" type="text" autofocus placeholder="Cari perintah, percakapan, atau prompt…" aria-label="Cari perintah" />' +
      '</div>' +
      '<div class="palette-list" id="paletteList" role="listbox" aria-label="Hasil perintah"></div>',
    onMount(body) {
      const input = body.querySelector('#paletteInput');
      const list = body.querySelector('#paletteList');
      let results = [];
      let cursor = 0;

      const render = () => {
        const query = input.value.trim().toLowerCase();
        results = commands.filter((command) => {
          if (!query) return true;
          const haystack = `${command.label} ${command.group} ${command.keywords || ''}`.toLowerCase();
          return haystack.includes(query);
        });
        cursor = Math.min(cursor, Math.max(0, results.length - 1));

        if (!results.length) {
          list.innerHTML = '<p class="p-empty">Tidak ada yang cocok.</p>';
          return;
        }
        let html = '';
        let group = '';
        results.forEach((command, index) => {
          if (command.group !== group) {
            group = command.group;
            html += `<div class="p-group">${esc(group)}</div>`;
          }
          html +=
            `<button class="p-item" type="button" role="option" data-index="${index}" aria-selected="${index === cursor}">` +
              icon(command.icon || 'sparkle', 15) +
              `<span>${esc(command.label)}</span>` +
              (command.hint ? `<span class="p-hint">${esc(command.hint)}</span>` : '') +
            '</button>';
        });
        list.innerHTML = html;
        list.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
      };

      const run = (index) => {
        const command = results[index];
        if (!command) return;
        closeModal();
        setTimeout(() => command.run(), 40);
      };

      input.addEventListener('input', () => { cursor = 0; render(); });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          cursor = Math.min(cursor + 1, results.length - 1);
          render();
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          cursor = Math.max(cursor - 1, 0);
          render();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          run(cursor);
        }
      });
      list.addEventListener('click', (event) => {
        const item = event.target.closest('[data-index]');
        if (item) run(Number(item.dataset.index));
      });

      render();
      return () => {};
    },
  });
  return panel;
}

/* ---------------- settings ---------------- */

function segGroup(key, options) {
  return `<div class="seg-group" data-seg="${key}">` +
    options.map(([value, label]) =>
      `<button type="button" data-val="${value}" aria-pressed="${String(state.settings[key]) === String(value)}">${label}</button>`).join('') +
    '</div>';
}

function switchRow(key, title, note, path = key) {
  const value = path.includes('.')
    ? path.split('.').reduce((acc, part) => acc?.[part], state.settings)
    : state.settings[path];
  return (
    '<div class="set-row">' +
      `<div class="set-tx"><b>${esc(title)}</b><small>${esc(note)}</small></div>` +
      `<div class="set-ctl"><button class="switch" type="button" data-switch="${path}" aria-pressed="${Boolean(value)}" aria-label="${esc(title)}"></button></div>` +
    '</div>'
  );
}

export function openSettings() {
  const settings = state.settings;
  const html =
    '<div class="set-group"><h3>Tampilan</h3>' +
      `<div class="set-row"><div class="set-tx"><b>Tema</b><small>Ikuti sistem atau pilih manual.</small></div>` +
        `<div class="set-ctl">${segGroup('theme', [['auto', 'Auto'], ['light', 'Terang'], ['dark', 'Gelap']])}</div></div>` +
      `<div class="set-row"><div class="set-tx"><b>Aksen</b><small>Warna sorotan antarmuka.</small></div>` +
        '<div class="set-ctl"><div class="swatches" data-swatches>' +
          ACCENTS.map((accent) =>
            `<button class="swatch" type="button" data-accent="${accent.id}" style="background:${accent.color}" aria-pressed="${settings.accent === accent.id}" aria-label="Aksen ${accent.id}"></button>`).join('') +
        '</div></div></div>' +
      switchRow('motion', 'Kurangi animasi', 'Matikan gerakan latar dan transisi.')
    + '</div>' +

    '<div class="set-group"><h3>Model</h3>' +
      `<div class="set-row"><div class="set-tx"><b>Kreativitas</b><small>Temperatur ${Number(settings.temperature).toFixed(1)} — makin tinggi makin liar.</small></div>` +
        `<div class="set-ctl"><input type="range" id="setTemp" min="0" max="1.5" step="0.1" value="${settings.temperature}" aria-label="Temperatur" /></div></div>` +
      switchRow('streaming', 'Streaming', 'Tampilkan jawaban sambil ditulis.') +
      switchRow('autoSpeak', 'Bacakan otomatis', 'Suara untuk setiap jawaban baru.') +
      `<div class="field"><label for="setSystem">System prompt</label>` +
        `<textarea id="setSystem" rows="3">${esc(settings.systemPrompt)}</textarea>` +
        '<span class="hint">Dikirim sebagai pesan sistem di setiap percakapan.</span></div>' +
    '</div>' +

    '<div class="set-group"><h3>Endpoint kustom (opsional)</h3>' +
      switchRow('custom.enabled', 'Pakai endpoint sendiri', 'OpenAI-compatible, dipanggil langsung dari peramban.', 'custom.enabled') +
      `<div class="field"><label for="setBase">Base URL</label><input id="setBase" type="url" placeholder="https://api.openai.com/v1" value="${esc(settings.custom.baseUrl)}" /></div>` +
      `<div class="field"><label for="setKey">API key</label><input id="setKey" type="password" placeholder="sk-…" value="${esc(settings.custom.apiKey)}" /></div>` +
      `<div class="field"><label for="setModel">Nama model</label><input id="setModel" type="text" placeholder="gpt-4o-mini" value="${esc(settings.custom.model)}" /></div>` +
      '<div class="btn-row"><button class="btn small" type="button" id="setTest">Uji koneksi</button>' +
        '<span class="hint" id="setTestOut" role="status"></span></div>' +
      '<p class="hint" style="margin-top:10px">Kunci disimpan hanya di peramban ini. Jangan pakai endpoint yang tidak kamu percaya.</p>' +
    '</div>' +

    '<div class="set-group"><h3>Data</h3>' +
      '<div class="btn-row">' +
        '<button class="btn small" type="button" id="setExport">Ekspor semua</button>' +
        '<button class="btn small" type="button" id="setImport">Impor</button>' +
        '<input type="file" id="setFile" accept="application/json,.json" hidden />' +
        '<button class="btn small danger" type="button" id="setReset">Hapus semua percakapan</button>' +
      '</div>' +
      `<p class="hint" style="margin-top:10px">Tersimpan di peramban ini (${(storageBytes() / 1024).toFixed(0)} KB). Tidak ada server, tidak ada akun.</p>` +
    '</div>';

  openModal({
    title: 'Pengaturan',
    html,
    onMount(body) {
      const persist = () => { save(); document.dispatchEvent(new CustomEvent('nebula:settings')); };

      body.querySelectorAll('[data-seg="theme"] button').forEach((button) => {
        button.addEventListener('click', () => {
          state.settings.theme = button.dataset.val;
          $$('[data-seg="theme"] button', body).forEach((item) =>
            item.setAttribute('aria-pressed', String(item.dataset.val === button.dataset.val)));
          persist();
        });
      });

      body.querySelectorAll('[data-accent]').forEach((button) => {
        button.addEventListener('click', () => {
          state.settings.accent = button.dataset.accent;
          $$('[data-accent]', body).forEach((item) =>
            item.setAttribute('aria-pressed', String(item.dataset.accent === button.dataset.accent)));
          persist();
        });
      });

      body.querySelectorAll('[data-switch]').forEach((button) => {
        button.addEventListener('click', () => {
          const path = button.dataset.switch;
          const next = button.getAttribute('aria-pressed') !== 'true';
          if (path.includes('.')) {
            const [head, tail] = path.split('.');
            state.settings[head][tail] = next;
          } else {
            state.settings[path] = next;
          }
          button.setAttribute('aria-pressed', String(next));
          persist();
        });
      });

      const temp = body.querySelector('#setTemp');
      temp.addEventListener('input', debounce(() => {
        state.settings.temperature = Number(temp.value);
        const note = temp.closest('.set-row').querySelector('small');
        note.textContent = `Temperatur ${Number(temp.value).toFixed(1)} — makin tinggi makin liar.`;
        persist();
      }, 120));

      const system = body.querySelector('#setSystem');
      system.addEventListener('input', debounce(() => {
        state.settings.systemPrompt = system.value;
        persist();
      }, 400));

      const base = body.querySelector('#setBase');
      const key = body.querySelector('#setKey');
      const model = body.querySelector('#setModel');
      [base, key, model].forEach((field) => {
        field.addEventListener('input', debounce(() => {
          state.settings.custom.baseUrl = base.value.trim();
          state.settings.custom.apiKey = key.value.trim();
          state.settings.custom.model = model.value.trim();
          renderModelSelect();
          persist();
        }, 400));
      });

      body.querySelector('#setTest').addEventListener('click', async (event) => {
        const button = event.currentTarget;
        const output = body.querySelector('#setTestOut');
        button.disabled = true;
        output.textContent = 'Menguji…';
        try {
          const result = await testConnection(state.settings);
          output.textContent = `OK · ${result.ms} ms · ${result.model}`;
          toast('Koneksi model berhasil', 'ok');
        } catch (error) {
          output.textContent = `Gagal · ${error.message}`;
          toast(error.message, 'err', 5200);
        } finally {
          button.disabled = false;
        }
      });

      body.querySelector('#setExport').addEventListener('click', () => {
        const blob = new Blob([exportState()], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = Object.assign(document.createElement('a'), { href: url, download: `nebula-${slugify(new Date().toISOString().slice(0, 10))}.json` });
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 3000);
        toast('Ekspor siap diunduh', 'ok');
      });

      const file = body.querySelector('#setFile');
      body.querySelector('#setImport').addEventListener('click', () => file.click());
      file.addEventListener('change', async () => {
        const chosen = file.files?.[0];
        if (!chosen) return;
        try {
          importState(await chosen.text());
          renderModelSelect();
          renderStorage();
          document.dispatchEvent(new CustomEvent('nebula:data-imported'));
          toast('Data berhasil diimpor', 'ok');
          closeModal();
        } catch (error) {
          toast(`Impor gagal: ${error.message}`, 'err', 5000);
        }
      });

      body.querySelector('#setReset').addEventListener('click', async () => {
        const ok = await confirmDialog({
          title: 'Hapus semua percakapan?',
          message: 'Semua riwayat percakapan dan galeri di peramban ini akan dihapus permanen.',
          confirmLabel: 'Hapus semua',
        });
        if (!ok) return;
        state.conversations = [];
        state.activeId = null;
        state.gallery = [];
        save();
        document.dispatchEvent(new CustomEvent('nebula:data-imported'));
        toast('Semua data dihapus', 'ok');
        closeModal();
      });

      return () => {};
    },
  });
}

/* ---------------- shortcuts ---------------- */

export function openShortcuts() {
  openModal({
    title: 'Pintasan keyboard',
    html: '<div class="shortcut-list">' +
      SHORTCUTS.map((row) =>
        `<div class="shortcut-row"><span>${esc(row.label)}</span><span class="keys">` +
          row.keys.map((key) => `<kbd>${esc(keyLabel(key))}</kbd>`).join('') +
        '</span></div>').join('') +
      '</div>',
  });
}

/* ---------------- lightbox ---------------- */

export function openLightbox(item) {
  const isVideo = item.type === 'video';
  const media = isVideo
    ? `<video class="lightbox-media" src="${item.url}" poster="${esc(item.poster || '')}" controls autoplay loop playsinline></video>`
    : `<img class="lightbox-media" src="${esc(item.url)}" alt="${esc(item.prompt || '')}" />`;

  openModal({
    title: 'Pratinjau',
    kind: 'lightbox',
    hideHead: true,
    html:
      `<div>${media}` +
        '<div class="lightbox-bar">' +
          `<button class="btn small" type="button" data-lb="download">${icon('download', 14)} Unduh</button>` +
          (item.prompt ? `<button class="btn small" type="button" data-lb="prompt">${icon('copy', 14)} Salin prompt</button>` : '') +
          '<button class="btn small" type="button" data-lb="close">Tutup</button>' +
        '</div>' +
      '</div>',
    onMount(body) {
      body.querySelector('[data-lb="download"]').addEventListener('click', async () => {
        const ext = isVideo ? 'webm' : 'jpg';
        const name = `nebula-${slugify(item.prompt || 'karya')}.${ext}`;
        const ok = await downloadUrl(item.url, name);
        toast(ok ? 'Unduhan dimulai' : 'Membuka berkas di tab baru', ok ? 'ok' : 'info');
      });
      body.querySelector('[data-lb="prompt"]')?.addEventListener('click', async () => {
        await navigator.clipboard.writeText(item.prompt).catch(() => {});
        toast('Prompt disalin', 'ok');
      });
      body.querySelector('[data-lb="close"]').addEventListener('click', closeModal);
      return () => {};
    },
  });
}

/* ---------------- skill import ---------------- */

const SKILL_SAMPLE = JSON.stringify({
  name: 'Penulis Santai',
  icon: 'chat',
  mode: 'chat',
  summary: 'Nada santai, akrab, tanpa jargon.',
  instructions: 'Tulis dengan bahasa santai seperti mengobrol dengan teman. Kalimat pendek, tanpa jargon, boleh sedikit humor. Maksimal 3 paragraf.',
}, null, 2);

export function openSkillImport() {
  const html =
    '<p class="hint" style="margin-bottom:14px">Skill ber-mode <b>ngobrol</b> menambah system prompt; ' +
      'ber-mode <b>gambar</b> atau <b>video</b> menambah arahan gaya ke prompt.</p>' +
    '<div class="field"><label for="skillUrl">Muat dari URL (opsional)</label>' +
      '<input id="skillUrl" type="url" placeholder="https://contoh.com/skill.json" />' +
      '<span class="hint">Server tujuan harus mengizinkan CORS.</span></div>' +
    '<div class="field"><label for="skillJson">JSON skill</label>' +
      '<textarea id="skillJson" rows="9" spellcheck="false" placeholder="Tempel JSON skill di sini…"></textarea>' +
      '<span class="hint">Satu objek, array objek, atau { "skills": [...] }. Wajib: <b>name</b> + <b>instructions</b>. ' +
        'Opsional: summary, icon, mode (chat / image / video / any).</span></div>' +
    '<div class="btn-row">' +
      '<button class="btn small" type="button" data-skill-sample>Isi contoh</button>' +
      '<span style="flex:1"></span>' +
      '<button class="btn primary" type="button" data-skill-submit>Pasang skill</button>' +
    '</div>';

  openModal({
    title: 'Impor skill',
    kind: 'settings',
    html,
    onMount(body) {
      const urlField = body.querySelector('#skillUrl');
      const jsonField = body.querySelector('#skillJson');
      const submit = body.querySelector('[data-skill-submit]');

      body.querySelector('[data-skill-sample]').addEventListener('click', () => {
        jsonField.value = SKILL_SAMPLE;
        urlField.value = '';
        jsonField.focus();
      });

      submit.addEventListener('click', async () => {
        const url = urlField.value.trim();
        if (!url && !jsonField.value.trim()) {
          toast('Tempel JSON atau isi URL dulu', 'err', 3200);
          return;
        }
        submit.disabled = true;
        const label = submit.textContent;
        submit.textContent = 'Memasang…';
        try {
          const list = url ? await fetchSkillJson(url) : parseSkillJson(jsonField.value);
          const { added, skipped } = installSkills(list, url ? 'url' : 'impor');
          renderSkills();
          if (added.length) toast(`${added.length} skill terpasang`, 'ok');
          if (skipped.length) {
            toast(`${skipped.length} dilewati — ${skipped.map((item) => item.reason).join(', ')}`, 'info', 4600);
          }
          if (added.length) closeModal();
        } catch (error) {
          toast(error.message, 'err', 5200);
        } finally {
          submit.disabled = false;
          submit.textContent = label;
        }
      });
    },
  });
}
