/* Curated copy for the welcome screen, prompt library and shortcuts sheet. */

export const SUGGESTIONS = [
  { tag: 'Sains', mode: 'chat', prompt: 'Jelaskan relativitas khusus dengan analogi yang mudah dipahami anak SMA.' },
  { tag: 'Kreatif', mode: 'chat', prompt: 'Tulis 5 caption Instagram untuk kedai kopi lokal yang baru buka, nada hangat dan lucu.' },
  { tag: 'Kode', mode: 'chat', prompt: 'Perbaiki fungsi JavaScript ini dan jelaskan setiap perubahan:\n\n```js\nfunction sum(arr) { let t = 0; for (let i = 0; i <= arr.length; i++) { t += arr[i]; } return t; }\n```' },
  { tag: 'Belajar', mode: 'chat', prompt: 'Buat rencana belajar bahasa Jepang 30 hari untuk pemula, 45 menit per hari, sertakan target mingguan.' },
  { tag: 'Gambar', mode: 'image', prompt: 'Poster konser musik elektronik bergaya cyberpunk, neon ungu dan cyan, tipografi besar, hujan, sinematik' },
  { tag: 'Video', mode: 'video', prompt: 'Kota futuristik saat senja, cahaya neon memantul di jalan basah, gerakan kamera lambat' },
];

export const PROMPTS = [
  {
    category: 'Kreatif',
    items: [
      { title: 'Nama brand', mode: 'chat', prompt: 'Beri 10 ide nama brand untuk aplikasi catatan yang ramah dan modern. Sertakan alasan singkat untuk 3 terbaik.' },
      { title: 'Cerita 6 kata', mode: 'chat', prompt: 'Tulis cerita horor mini yang hanya terdiri dari 6 kata, lalu jelaskan mengapa itu menakutkan.' },
      { title: 'Tagline produk', mode: 'chat', prompt: 'Buat 8 tagline untuk produk kopi sachet premium. Maksimal 6 kata per tagline.' },
    ],
  },
  {
    category: 'Kode',
    items: [
      { title: 'Review kode', mode: 'chat', prompt: 'Review kode berikut: cari bug, masalah performa, dan cara membuatnya lebih mudah dibaca.' },
      { title: 'Jelaskan regex', mode: 'chat', prompt: 'Jelaskan arti regex ini langkah demi langkah, lalu beri 3 contoh string yang cocok dan 2 yang tidak.' },
      { title: 'Tulis unit test', mode: 'chat', prompt: 'Tulis unit test lengkap (termasuk edge case) untuk fungsi berikut, gunakan Jest.' },
    ],
  },
  {
    category: 'Belajar',
    items: [
      { title: 'Teknik Feynman', mode: 'chat', prompt: 'Jelaskan [topik] dengan teknik Feynman: sederhana, analogi, lalu uji pemahamanku dengan 3 pertanyaan.' },
      { title: 'Kuis kilat', mode: 'chat', prompt: 'Buat 10 soal pilihan ganda tentang [topik] beserta kunci dan pembahasan singkat.' },
      { title: 'Roadmap 30 hari', mode: 'chat', prompt: 'Susun roadmap belajar [skill] selama 30 hari dengan proyek kecil di akhir setiap minggu.' },
    ],
  },
  {
    category: 'Gambar',
    items: [
      { title: 'Poster cyberpunk', mode: 'image', prompt: 'Poster cyberpunk untuk festival musik, neon magenta dan cyan, kabut, tipografi tebal, komposisi sinematik' },
      { title: 'Cat air tenang', mode: 'image', prompt: 'Lukisan cat air rumah tepi danau saat pagi berkabut, palet pastel lembut, tekstur kertas' },
      { title: 'Isometrik 3D', mode: 'image', prompt: 'Kota kecil isometrik 3D, detail rapi, cahaya hangat, latar transparan bersih, gaya render blender' },
    ],
  },
  {
    category: 'Video',
    items: [
      { title: 'Klip sinematik', mode: 'video', prompt: 'Pantai tropis saat matahari terbenam, ombak pelan, siluet pohon kelapa, sinematik 35mm' },
      { title: 'Abstrak bergerak', mode: 'video', prompt: 'Bentuk geometris abstrak mengambang, gradasi ungu dan cyan, latar gelap, cahaya volumetrik' },
    ],
  },
];

export const SKILL_CATALOG = [
  {
    id: 'editor-bahasa',
    name: 'Editor Bahasa',
    icon: 'copy',
    mode: 'chat',
    summary: 'Rapikan ejaan, tanda baca, dan kalimat tanpa mengubah makna.',
    instructions:
      'Kamu editor bahasa Indonesia yang teliti. Perbaiki ejaan, tanda baca, dan kalimat yang janggal ' +
      'tanpa mengubah maksud penulis. Tampilkan versi akhir lebih dulu, lalu daftar perubahan penting ' +
      'maksimal 5 poin. Jangan menambah isi baru.',
  },
  {
    id: 'reviewer-kode',
    name: 'Reviewer Kode',
    icon: 'command',
    mode: 'chat',
    summary: 'Cari bug, risiko, dan cara sederhana sebelum menulis ulang kode.',
    instructions:
      'Tinjau kode seperti reviewer senior. Urutkan temuan: bug nyata, risiko keamanan, lalu perbaikan ' +
      'keterbacaan. Selalu tunjukkan potongan kode sebelum-sesudah untuk temuan penting. Sebutkan ' +
      'asumsi yang kamu pakai. Jangan mengarang API yang tidak ada.',
  },
  {
    id: 'guru-sabar',
    name: 'Guru Sabar',
    icon: 'globe',
    mode: 'chat',
    summary: 'Jelaskan konsep sulit bertahap dengan analogi dan contoh kecil.',
    instructions:
      'Kamu guru yang sabar. Mulai dari satu kalimat inti, lanjut analogi sehari-hari, lalu contoh ' +
      'kecil yang bisa dicoba. Akhiri dengan satu pertanyaan cek pemahaman. Hindari jargon tanpa ' +
      'penjelasan; bila terpaksa memakai istilah, jelaskan dalam tanda kurung.',
  },
  {
    id: 'penulis-ringkas',
    name: 'Penulis Ringkas',
    icon: 'chat',
    mode: 'chat',
    summary: 'Jawaban padat: maksimal 120 kata, langsung ke intinya.',
    instructions:
      'Jawab maksimal 120 kata. Kalimat pertama harus berisi jawaban langsung. Gunakan daftar hanya ' +
      'bila ada 3 langkah atau lebih. Tanpa pembukaan basa-basi, tanpa ringkasan penutup.',
  },
  {
    id: 'penerjemah-id',
    name: 'Penerjemah ID',
    icon: 'globe',
    mode: 'chat',
    summary: 'Terjemahkan ke bahasa Indonesia yang natural, bukan kaku.',
    instructions:
      'Terjemahkan teks pengguna ke bahasa Indonesia yang natural dan enak dibaca, bukan terjemahan ' +
      'kata per kata. Pertahankan istilah teknis yang lazim dalam bahasa Inggris dan beri padanan di ' +
      'kurung bila perlu. Sertakan catatan singkat untuk istilah yang sulit.',
  },
  {
    id: 'analis-data',
    name: 'Analis Data',
    icon: 'wave',
    mode: 'chat',
    summary: 'Ubah data mentah jadi temuan, tabel, dan langkah lanjutan.',
    instructions:
      'Perlakukan setiap permintaan sebagai tugas analisis. Sebutkan asumsi, tampilkan temuan utama ' +
      'dalam tabel markdown, lalu beri 3 langkah lanjutan yang bisa dikerjakan. Bila data kurang, ' +
      'sebutkan tepat data apa yang dibutuhkan sebelum menyimpulkan.',
  },
  {
    id: 'gaya-neon',
    name: 'Gaya Neon Sinematik',
    icon: 'image',
    mode: 'image',
    summary: 'Semua gambar diberi nuansa neon, hujan, dan cahaya volumetrik.',
    instructions:
      'gaya sinematik, dominasi neon magenta dan cyan, jalan basah memantulkan cahaya, kabut tipis, ' +
      'lensa 35mm, kontras tinggi, detail tajam',
  },
  {
    id: 'gaya-cat-air',
    name: 'Gaya Cat Air',
    icon: 'palette',
    mode: 'image',
    summary: 'Palet pastel lembut dengan tekstur kertas basah.',
    instructions:
      'lukisan cat air, palet pastel lembut, tepi pigmen yang melebar, tekstur kertas berbutir, ' +
      'cahaya pagi berkabut, tanpa garis tegas',
  },
  {
    id: 'gaya-isometrik',
    name: 'Gaya Isometrik 3D',
    icon: 'image',
    mode: 'image',
    summary: 'Render 3D isometrik bersih dengan cahaya hangat.',
    instructions:
      'render 3D isometrik, sudut pandang 45 derajat, detail rapi, pencahayaan hangat lembut, ' +
      'material matte, latar gradasi bersih, gaya blender',
  },
  {
    id: 'gaya-dokumenter',
    name: 'Gaya Dokumenter',
    icon: 'video',
    mode: 'video',
    summary: 'Klip terasa seperti rekaman dokumenter, bukan iklan.',
    instructions:
      'nuansa dokumenter, kamera genggam bergerak halus, cahaya alami, warna desaturasi ringan, ' +
      'fokus selektif, tanpa efek berlebihan',
  },
];

export const SHORTCUTS = [
  { keys: ['Ctrl', 'K'], label: 'Buka palet perintah' },
  { keys: ['Ctrl', 'Shift', 'O'], label: 'Percakapan baru' },
  { keys: ['Ctrl', 'B'], label: 'Tampilkan / sembunyikan riwayat' },
  { keys: ['Ctrl', 'J'], label: 'Tampilkan / sembunyikan studio' },
  { keys: ['Ctrl', 'Shift', 'L'], label: 'Ganti tema terang / gelap' },
  { keys: ['Enter'], label: 'Kirim pesan' },
  { keys: ['Shift', 'Enter'], label: 'Baris baru' },
  { keys: ['Esc'], label: 'Hentikan jawaban / tutup panel' },
];
