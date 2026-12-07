# Desain: Video Iklan Jasa Website + Chatbot Klinik

> Status: disetujui (pendekatan A) · 5 Desember 2026 · Ukuran: proyek kecil

## Tujuan & alasan
Video promosi pendek untuk menawarkan jasa pembuatan website dan chatbot AI ke klinik kecantikan, memakai demo VenDe sebagai bukti nyata, dengan identitas VenDe disamarkan supaya aman dipublikasikan.

**Penawaran di video** (diubah pemilik, 5 Des): pembuatan website mulai Rp300 ribu · bonus chatbot AI GRATIS 1 bulan untuk pemesanan saat ini · mau konsultasi? hubungi kami (WA).

**Goals**
- Video MP4 vertikal 9:16 (1080×1920), sekitar 35 detik, siap diunggah ke IG Reels, TikTok, dan status WA.
- Menampilkan website dan chatbot yang benar-benar berjalan (bukan mockup), dengan nama klinik fiktif.
- Bisa dirender ulang dengan satu perintah setelah teks diubah.

**Non-goals**
- Musik latar: ditambahkan sendiri dari pustaka musik IG/TikTok saat upload (berlisensi dan sedang tren).
- Versi lanskap 16:9 (dikerjakan kalau nanti dibutuhkan).

**Tambahan (5 Des, permintaan pemilik):** narasi suara AI perempuan `id-ID-GadisNeural` lewat edge-tts; nama di penutup dihapus, tinggal nomor WA.

**Anti-goals** (gagal walau videonya jadi)
- Nama VenDe, dr. Vera, alamat, nomor WA, atau foto asli VenDe muncul di video.
- `site/` atau `knowledge/` asli ikut berubah.

## Approaches
| | Pendekatan | Trade-off |
|---|---|---|
| **A ✅ pilihan saya** | Satu halaman HTML "panggung iklan" berisi adegan teks animasi CSS, dengan demo asli di dalam iframe. Playwright merekamnya sekali jalan, lalu hasilnya dikonversi ke MP4. | Gratis, semuanya berupa kode, render ulang cukup satu perintah. Gerakan sedikit kurang halus dibanding aplikasi edit profesional. |
| B | Playwright hanya merekam klip demo, lalu teks dan transisi diedit manual di CapCut. | Gaya bebas, tapi harus diedit ulang setiap kali ada perubahan. |
| ✗ | Generator video AI (berbayar) | Ditolak: berbayar dan tidak bisa menampilkan produk asli secara akurat. |

## Rancangan (A)
```
video/
  iklan.html     panggung 1080×1920: adegan 1-2, iframe demo (adegan 3), adegan 4-5
  img/           8 gambar pengganti (SVG/PNG gradasi + bentuk, palet situs)
  rekam.mjs      Playwright: buka iklan.html, ganti merek lewat route, jalankan chat, rekam
  out/iklan.mp4  hasil akhir
```
- **Samarkan merek tanpa menyalin situs:** `context.route()` mencegat `index.html` dan jawaban `/demo/chat` dari `localhost:8101`, lalu mengganti teks lewat satu tabel (VenDe → nama fiktif, dr. Vera → dokter fiktif, alamat/nomor WA → contoh), dan mengganti `img/*.jpg` dengan gambar di `video/img/`. Jawaban chatbot tetap berasal dari AI sungguhan, hanya namanya yang diganti.
- **Alur adegan:**
  1. 0–4 dtk, hook: "Klinik kamu masih andalkan DM & banyak nomor WA?"
  2. 4–12 dtk, masalah: pasien bingung harus menghubungi siapa · harga tidak jelas · admin kewalahan
  3. 12–24 dtk, solusi: halaman demo di-scroll, lalu chatbot ditanya "skin booster sakit nggak?", jawabannya muncul, lalu tombol WA cabang tampil
  4. 24–31 dtk, penawaran: tiga kartu GRATIS
  5. 31–35 dtk, CTA: "Konsultasi gratis sekarang", brand, dan nomor WA
- **Konversi:** Playwright merekam ke WebM, lalu `ffmpeg` (dipasang lewat `winget install Gyan.FFmpeg`) mengubahnya ke MP4 H.264 30fps.
- **Self-check:** `rekam.mjs` gagal kalau teks halaman yang direkam masih mengandung `vende` atau `vera` (tidak peka huruf besar/kecil).

## Keputusan saya (bisa dikoreksi)
- Nama klinik fiktif: **"Aurora Aesthetic Clinic"**, dokter: **"dr. Sinta"**.
- Penutup (keputusan pemilik): hanya WA **0857-2240-1191**, tanpa nama.
- Gambar pengganti dibuat lokal (ilustrasi/gradasi), tanpa foto wajah dan tanpa masalah hak cipta.
- Narasi edge-tts (layanan online Microsoft, pemakaian tidak resmi; lisensi komersial tidak jelas, disetujui pemilik).

## Diserahkan ke builder
- Kata per kata teks adegan, font, dan timing detail.
- Isi tabel penggantian (diambil dengan `grep` dari `site/index.html` dan `knowledge/`).
