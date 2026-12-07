# Desain: Chatbot AI VenDe (memakai ulang CS BuatinWeb)

> Status: disetujui (tanpa kuota) · 3 Desember 2026 · Ukuran: perubahan kecil

## Tujuan & alasan
Chatbot di demo VenDe saat ini skrip kata kunci. Pertanyaan bebas ("skin booster sakit nggak?", "bedanya HIFU sama thread lift?") harus dijawab AI lewat 9router (`https://9router.npaujiana.tech/v1`), dan provider AI harus bisa diganti tanpa mengubah kode.

**Goals**
- Pertanyaan bebas dijawab AI berdasarkan data VenDe (treatment, harga, cabang, dokter, skincare).
- Ganti provider atau model cukup lewat `.env`, dengan failover otomatis kalau 9router mati.
- Semua pertanyaan dijawab backend, tanpa jawaban skrip di browser (keputusan pemilik). Kalau backend tidak tersedia: pesan "tidak tersedia" + tombol WA admin.

**Non-goals**
- Inbox admin (Chatwoot) dan integrasi WhatsApp Business API.
- Multi-klien dalam satu service (baru dikerjakan saat ada klien ke-3).

**Anti-goals** (gagal walau "jalan")
- API key 9router terlihat di browser.
- AI mengarang harga, promo, atau jadwal, atau mendiagnosis kulit.

## Approaches
| | Pendekatan | Trade-off |
|---|---|---|
| **A ✅ dipilih** | Pakai ulang `ai-service` CS BuatinWeb: container baru + folder knowledge VenDe | Hampir tanpa kode backend baru. Kuota, failover, cek halusinasi, penyamaran nomor HP, dan FAQ sudah ada dan sudah dites. |
| B | Proxy tipis baru (Worker/Node) langsung ke 9router | Lebih sederhana di awal, tapi semua pengaman di atas harus ditulis ulang. |
| C | CS BuatinWeb dibuat multi-klien | Terlalu dini. |
| ✗ | Browser memanggil 9router langsung | Ditolak: API key bocor. |

## Arsitektur
```
vende.npaujiana.tech ──► container ai-vende (ai-service CS BuatinWeb, port 127.0.0.1:8101)
                           ├─ /            → halaman VenDe (index.html + img/)
                           └─ /demo/chat   → pipeline: samarkan nomor HP → routing → FAQ lokal
                                              → LLM_CHAIN (9router → Groq → Gemini) → cek → balas/handoff
```
Halaman dan API berada di satu origin, jadi tidak perlu pengaturan CORS.

## Bagian yang dibangun
1. **`vende-demo/knowledge/`** (format sama dengan `knowledge-demo/` Seruni):
   - `prompt.txt`: persona asisten VenDe; jawab hanya dari INFORMASI; harga selalu "mulai dari"; tanpa diagnosis, arahkan ke konsultasi dokter gratis; untuk booking, minta ketik "booking".
   - `treatment.md`, `cabang.md`, `dokter.md`, `skincare.md`: diambil dari `riset-vende.md`.
   - `faq.yaml`: pertanyaan umum yang dijawab tanpa LLM (jam buka, konsultasi gratis, daftar cabang, cara booking).
   - `routing.yaml`: keluhan setelah treatment (iritasi, bengkak, alergi, dan sejenisnya) masuk handoff. **Tanpa** kata "dokter", karena pasien VenDe sering bertanya soal dokter.
2. **`vende-demo/docker-compose.yml`**: service `ai-vende`, build dari `${AI_SERVICE_PATH:-../cs-buatinweb/ai-service}`, dengan mount `knowledge/` dan halaman, 1 worker, `mem_limit 300m`.
3. **`vende-demo/.env.example`**:
   ```
   LLM_CHAIN=9router|https://9router.npaujiana.tech/v1|<MODEL>|ROUTER_API_KEY;groq|https://api.groq.com/openai/v1|llama-3.3-70b-versatile|GROQ_API_KEY;gemini|https://generativelanguage.googleapis.com/v1beta/openai|gemini-2.5-flash|GEMINI_API_KEY|{"reasoning_effort":"none"}
   ```
   Ganti provider = ubah baris ini lalu restart container. Provider dengan key kosong otomatis dilewati.
4. **`index.html`, bagian chatbot**:
   - Tombol (booking, cabang, komplain, skincare) dan kata kunci aksi ("booking", "komplain", nama cabang) tetap skrip lokal, karena hasilnya harus link WA yang pasti benar.
   - Ketikan lain dikirim ke `POST /demo/chat` dengan `session_id` dan 6 riwayat terakhir. Penanganan `kind`-nya meniru demo Seruni:
     - `faq`/`ai`: tampilkan jawaban plus opsi [Booking] [Menu utama].
     - `hand`, atau `offer_handoff`: ganti teks Chatwoot ("admin akan membalas di chat ini") dengan tombol WA admin cabang pilihan. Kalau belum memilih cabang, pakai admin konsultasi.
     - `limit`: tampilkan pesan batas demo.
     - `quota`, error jaringan, atau halaman dibuka lewat `file://`: pakai `route()` skrip yang sekarang.
   - Indikator kecil "dijawab AI" agar jelas saat demo.

## Keputusan saya (bisa dikoreksi)
- Halaman VenDe disajikan oleh container yang sama (pola `DEMO_STATIC_DIR` Seruni).
- **Tanpa kuota** (keputusan pemilik): `DEMO_MAX_PER_SESSION`, `DEMO_MAX_PER_IP_DAILY`, dan `DEMO_MAX_LLM_DAILY` diisi 1000000 di `.env`, tanpa perubahan kode. Risiko yang diterima: pemegang link bisa memakai 9router tanpa batas. Kuota bisa dinyalakan lagi lewat `.env`.
- Batas panjang pesan `DEMO_MAX_CHARS=400` tetap dipakai (pengaman token per pesan, bukan kuota).
- Konten knowledge disalin dari `riset-vende.md`, jadi data di `index.html` dan `knowledge/` terduplikasi. Ini diterima untuk demo. Kalau dipakai sungguhan, buat satu sumber data.
- Subdomain `vende.npaujiana.tech` di VPS, lewat nginx/caddy seperti demo Seruni.

## Diserahkan ke builder
- Nama model di 9router (`<MODEL>`) dan `ROUTER_API_KEY`: diisi pemilik di `.env` VPS.
- Isi lengkap `faq.yaml` dan teks prompt.

## Verifikasi
- Tes pytest `ai-service` yang ada tetap lulus.
- Tes Playwright: pertanyaan bebas mendapat jawaban `kind=ai` atau `faq` dari server lokal dengan LLM tiruan; komplain atau keluhan iritasi menghasilkan tombol WA; server mati memicu fallback skrip; alur booking tetap menghasilkan link WA yang benar.
- `curl /health` menampilkan `llm_providers` berisi `9router`.
