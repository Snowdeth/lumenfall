# Kerja: ganti isi game/ dengan "Lumenfall"

Tulis sebuah game voxel (balok 3D) yang jalan di Chrome desktop dari `game/index.html`, memakai kanvas/WebGL,
tanpa pustaka luar, tanpa permintaan jaringan. Jangan sentuh `main.ts`, `vendor/`, `screenshots/`, `shots.json`.

## Nama
**Lumenfall** — cahaya yang jatuh ke atas.

## Twist
Gravitasi terbalik: pemain **jatuh ke atas** dan berdiri di **langit-langit**, bukan di lantai. Dunia adalah
rongga bawah tanah; permukaan yang bisa dipijak ada di atas kepala. Membangun ke bawah berarti menggantung,
dan balok yang ditambahkan bisa menutup jalan pulang.

## Wajib ada
1. **Layar judul** dengan nama game, satu tombol mulai, satu tombol "cara main".
2. **Dunia yang lahir sendiri** dari seed: rongga gelap dengan langit-langit berbahan batu, kolom gantung,
   dan beberapa ruang samping. Tidak ada lantai; kalau pemain jatuh ke bawah ia mati.
3. **Tambang dan bangun**: klik kiri menghancurkan balok, klik kanan menaruh. 4 jenis balok (batu, kayu,
   kristal, lampu) dengan warna berbeda; persediaan balok terbatas dan bertambah saat pemain menambang.
4. **Alasan menjelajah**: sebar 12 **biji cahaya** di ruang terdalam. Ambil semuanya untuk menang.
5. **HUD**: jumlah biji yang sudah diambil dari 12, persediaan balok, dan jumlah jatuh (3 nyawa).
6. **Gagal dan ulang**: jatuh ke bawah tiga kali = kalah; dari layar kalah bisa mulai ulang dengan dunia baru.
7. **Grafis jelas**: langit-langit bergaris, balok bertepi, cahaya lampu berwarna, latar berkabut gelap.
   Bayangan/tepi tiap balok harus terbaca supaya bentuk dunia jelas di tangkapan layar.
8. **Suara**: buat dengan WebAudio (osilator), tanpa berkas audio — petik saat ambil biji, bunyi saat menambang.

## Kawalan
WASD jalan, spasi lompat (ke bawah, karena gravitasi terbalik), mouse melihat, klik kiri/kanan sebagai di atas,
Esc ke menu. Kunci pointer saat bermain.

## Batasan teknis
- ES module biasa, pecah jadi beberapa berkas di `game/src/`.
- Node 22 aman: hanya JavaScript yang lolos parse ES module.
- Maksimal total 48 MiB dan 993 berkas.
- Tidak boleh memuat apa pun dari jaringan.
- Kamera orang pertama, sudut pandang 16:9, dan dunia harus langsung terbaca dalam satu potret layar.

## Ukuran
Sasaran 12–18 menit bermain. Utamakan yang rapi dan habis, bukan yang luas.
