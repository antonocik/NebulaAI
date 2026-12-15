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
