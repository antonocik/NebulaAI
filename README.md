# Nebula AI · Studio Kreatif

Satu kanvas untuk mengobrol, membuat gambar, dan merangkai klip video — tanpa akun, tanpa backend, tanpa build step.

[![Demo](https://img.shields.io/badge/demo-live-7c6cff?style=flat-square)](https://antonocik.github.io/NebulaAI/)
[![Lisensi](https://img.shields.io/badge/lisensi-MIT-2ee6a8?style=flat-square)](LICENSE)
[![Vanilla JS](https://img.shields.io/badge/vanilla-JS%20ES%20modules-f7df1e?style=flat-square)](#)
[![Tanpa build](https://img.shields.io/badge/build-tanpa%20bundler-ff6b9a?style=flat-square)](#)

**[Buka aplikasi →](https://antonocik.github.io/NebulaAI/)**

![Tampilan Nebula AI tema gelap](assets/img/preview-dark.webp)

<details>
<summary>Tampilan tema terang</summary>

![Tampilan Nebula AI tema terang](assets/img/preview-light.webp)

</details>

## Kenapa berbeda

Kebanyakan klon chat AI berhenti di kotak pesan dan satu tombol kirim. Nebula AI memperlakukan chat, gambar, dan video sebagai satu alur kerja: prompt yang sama bisa langsung jadi jawaban, ilustrasi, atau klip pendek.

| Kemampuan | Detail |
| --- | --- |
| **Ngobrol** | Streaming token demi token, markdown penuh (judul, daftar, tabel, blok kode dengan tombol salin, kutipan), badge model, tombol Salin / Ulangi / Bacakan (TTS) |
| **Gambar** | 4 rasio (1:1, 16:9, 9:16, 4:3), kartu progres hidup, "Buat variasi", unduh, lightbox dengan salin prompt |
| **Klip video** | 3 keyframe dirangkai jadi gerak kamera lambat + cross-fade, direkam ke WebM lewat `MediaRecorder`; otomatis jatuh ke keyframe statis bila peramban tidak mendukung |
| **Galeri** | Semua karya terkumpul, filter Gambar/Video, lightbox, unduh, bersihkan |
| **Pustaka prompt** | Puluhan prompt siap pakai dengan kategori dan pencarian; sekali klik langsung mengisi composer dan mengganti mode |
| **Skill** | Pasang dari katalog atau impor JSON/URL; skill aktif otomatis memperkuat system prompt (mode `ngobrol`) atau menambahkan arahan gaya ke prompt gambar/video |
| **Riwayat** | Pencarian, pin, ganti nama, hapus, mode tersimpan per percakapan |
| **Tampilan** | Tema Auto/Terang/Gelap, 6 aksen, opsi kurangi animasi, latar aurora + starfield |
| **Kontrol** | Command palette, modal pintasan, input suara, ekspor/impor JSON, meter penyimpanan |
| **Privasi** | Seluruh state di `localStorage` peramban; tidak ada server aplikasi yang menyimpan apa pun |

## Skill

Skill adalah paket instruksi kecil yang mengubah cara Nebula AI menjawab atau menggambar. Tab **Skill** di panel studio punya dua bagian: skill yang sudah terpasang (dengan sakelar on/off) dan katalog siap pasang.

Cara memasang:

1. Klik **Pasang** pada salah satu skill katalog, atau **Impor skill** untuk membuka dialog impor.
2. Tempel JSON, atau isi URL ke berkas `.json` (server harus mengizinkan CORS).
3. Skill langsung aktif. Matikan sakelar bila ingin menyimpannya tanpa dipakai.

Format JSON — satu objek, array objek, atau `{"skills": [...]}`:

```json
{
  "name": "Editor Bahasa",
  "icon": "pen",
  "mode": "chat",
  "summary": "Rapikan ejaan tanpa mengubah makna.",
  "instructions": "Perbaiki ejaan, tanda baca, dan kalimat. Pertahankan makna asli."
}
```

`name` dan `instructions` wajib. `mode` boleh `chat`, `image`, `video`, atau `any` — skill `chat` masuk ke system prompt, skill `image`/`video` menambah arahan gaya ke prompt yang dikirim. Semua skill tersimpan di `localStorage` bersama state lain.

## Pintasan keyboard

| Tombol | Aksi |
| --- | --- |
| `Ctrl/⌘ K` | Buka command palette |
| `Ctrl/⌘ Shift O` | Percakapan baru |
| `Ctrl/⌘ B` | Tampilkan / sembunyikan riwayat |
| `Ctrl/⌘ J` | Tampilkan / sembunyikan panel studio |
| `Ctrl/⌘ Shift L` | Ganti tema terang / gelap |
| `Enter` | Kirim pesan |
| `Shift Enter` | Baris baru |
| `Esc` | Hentikan jawaban / tutup panel |

## Menjalankan sendiri

Tidak ada `npm install`. Cukup sajikan folder ini sebagai berkas statis:

```bash
git clone https://github.com/antonocik/NebulaAI.git
cd NebulaAI
python3 -m http.server 8000
# buka http://localhost:8000
```

Harus lewat HTTP (bukan `file://`) karena memakai ES modules dan `fetch`.

### Deploy

Repo ini sudah otomatis terbit lewat **GitHub Pages** dari branch `main` (root). Untuk repo lain: Settings → Pages → Branch `main` / `(root)`. Hosting statis apa pun (Netlify, Vercel, Cloudflare Pages) juga bekerja tanpa konfigurasi tambahan.

## Cara kerjanya

```
index.html            kerangka: rail ikon, sidebar, kolom chat, panel studio, host modal
assets/css/app.css    token desain (terang/gelap + aksen), tata letak, komponen
assets/js/main.js     orkestrasi: kirim pesan, streaming, job gambar & video, pintasan
assets/js/providers.js  provider teks & gambar, parsing SSE, retry, perekaman klip
assets/js/markdown.js   renderer markdown minimal yang aman (escape dulu, baru format)
assets/js/store.js      persistensi localStorage, ekspor/impor, kuota
assets/js/ui.js         fungsi render: sidebar, pesan, kartu media, galeri, prompt
assets/js/modals.js     pengaturan, command palette, pintasan, lightbox
assets/js/util.js       helper DOM, format, unduh, clipboard
assets/js/content.js    kartu saran, pustaka prompt, daftar pintasan
```

**Provider bawaan**

- **Teks** — `https://api.free.ai/v1/chat/completions`, kompatibel OpenAI dengan streaming SSE. Tiga preset model: `auto` (cepat), `auto-coding`, `auto-reasoning`.
- **Gambar** — `https://image.pollinations.ai/prompt/<prompt>` dengan `model=sana`.
- **Video** — dibuat lokal di peramban: tiga keyframe di-cross-fade di atas `<canvas>` sambil di-zoom perlahan, lalu direkam dengan `MediaRecorder`.

**Endpoint sendiri** — buka Pengaturan → *Pakai endpoint sendiri*, isi Base URL, API key, dan nama model (OpenAI, Groq, Together, Ollama, LM Studio, dan sejenisnya). Tombol **Uji koneksi** menampilkan latensi dan model yang benar-benar menjawab. Kunci disimpan hanya di `localStorage` peramban Anda dan dikirim langsung ke endpoint tersebut — tidak pernah lewat server perantara.

## Catatan teknis

- **Tanpa dependensi runtime.** Tidak ada framework, bundler, atau CDN wajib.
- **Aman terhadap output model.** `renderMarkdown` meng-escape HTML lebih dulu, jadi tag dari model tidak pernah dieksekusi.
- **Media sesi.** Klip video memakai object URL yang tidak bisa bertahan setelah reload, jadi entri `transient` sengaja tidak disimpan; setelah muat ulang yang tampil adalah poster keyframe.
- **Kuota.** Bila `localStorage` penuh, aplikasi memangkas percakapan terlama dan memberi tahu lewat toast, bukan gagal diam-diam.

## Lisensi

MIT — lihat [LICENSE](LICENSE).
