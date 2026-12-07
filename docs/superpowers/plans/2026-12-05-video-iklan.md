# Video Iklan Website + Chatbot Klinik — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Satu perintah (`node video/rekam.mjs`) menghasilkan `video/out/iklan.mp4`, video 9:16 sekitar 35 detik yang menawarkan jasa website + chatbot, dengan demo VenDe asli yang sudah disamarkan jadi "Aurora".

**Architecture:** Playwright membuka panggung `video/iklan.html` di origin `localhost:8101` lewat `context.route()`. Route yang sama menyamarkan `index.html` dan jawaban chatbot dengan `rebrand()`, serta mengganti `img/*.jpg` dengan SVG lokal. Panggung berisi 5 adegan CSS dan iframe demo, direkam sekali jalan ke WebM, lalu ffmpeg mengubahnya ke MP4.

**Tech Stack:** Node (ESM, `node:test`), Playwright (sudah dipakai `tests/e2e.mjs`), ffmpeg (winget `Gyan.FFmpeg`).

**Spec:** `docs/superpowers/specs/2026-12-05-video-iklan-design.md`

## Global Constraints
- `site/` dan `knowledge/` tidak boleh diubah. Semua file baru ada di `video/`.
- Output: MP4 H.264, `yuv420p`, 1080×1920, 30fps, durasi 30–45 detik.
- Klinik fiktif **Aurora** (case dipertahankan: `VenDe`/`Vende`→`Aurora`, `vende`→`aurora`, `VENDE`→`AURORA`), dokter **dr. Sinta**.
- Penutup: **Nur Paujiana**, WA **0857-2240-1191** (`6285722401191`).
- Kota: Bireuen→Bandung, Banda Aceh/bandaaceh→Jakarta, Takengon→Bogor, Langsa→Depok, Aceh Tengah→Jawa Barat, Aceh→Jawa Barat, Surabaya tetap.
- Hanya teks di layar, tanpa audio.
- **Tanpa commit:** `vende-demo` ada di dalam repo git folder home (`C:\Users\USER`), bukan repo sendiri.
- Playwright di-load seperti e2e: `createRequire(process.cwd() + '/')('playwright')`, dijalankan dari folder `vende-demo`.

## Review Focus
1. Jawaban AI menyebut alamat atau nama asli yang tidak ada di tabel → `leaks()` pada jawaban membuat rekaman batal sebelum dimulai (Task 3).
2. Server 8101 mati atau jawabannya `kind` selain `ai`/`faq` → keluar dengan pesan jelas, tidak merekam video rusak (Task 3).
3. Modal pilih cabang muncul di tengah rekaman → ditekan dengan `sessionStorage['aurora-modal']='1'` lewat init script (Task 3, terlihat di preview).
4. Rekaman diawali frame putih atau kosong → dipotong `-ss <tStart>` di ffmpeg (Task 4, dicek di still frame pertama).
5. `ffmpeg` belum ada di PATH tepat setelah winget → bisa memakai env `FFMPEG` berisi path lengkap, dan error menyebut cara itu (Task 4).

---

### Task 1: `rebrand()` dan `leaks()`

**Files:**
- Create: `video/rebrand.mjs`
- Test: `video/rebrand.test.mjs`

**Interfaces:**
- Produces: `rebrand(s: string): string`, `leaks(s: string): string[]`, `export const WA = '6285722401191'`, `WA_TEXT = '0857-2240-1191'`.

- [ ] **Step 1: Tulis tes gagal** di `video/rebrand.test.mjs` (`node:test` + `node:assert/strict`):

```js
test('merek, case dipertahankan', () =>
  assert.equal(rebrand('<b>VenDe</b> vende-branch VENDE Vende'), '<b>Aurora</b> aurora-branch AURORA Aurora'));
test('dokter', () => assert.equal(rebrand('dr. Vera W., M.Biomed'), 'dr. Sinta, M.Biomed'));
test('baris cabang: kota, alamat, WA', () => assert.equal(
  rebrand("{id:'langsa', n:'Langsa', tag:'Aceh', a:'Jl. Jenderal Ahmad Yani, Kota Langsa 22451', wa:'6282294516652'}"),
  "{id:'depok', n:'Depok', tag:'Jawa Barat', a:'Jl. Melati Raya No. 12, Depok', wa:'6285722401191'}"));
test('nomor lokal di teks', () => assert.equal(rebrand('hubungi 0852-6253-7876 ya'), 'hubungi 0857-2240-1191 ya'));
test('leaks bersih', () => assert.deepEqual(leaks('Aurora di Depok, WA 0857-2240-1191 / 6285722401191'), []));
test('leaks kotor', () => assert.deepEqual(leaks('Klinik VenDe Langsa 0852-6253-7876'), ['vende', 'langsa', '0852-6253-7876']));
test('index.html asli bersih setelah rebrand', () =>
  assert.deepEqual(leaks(rebrand(readFileSync('site/index.html', 'utf8'))), []));
```

- [ ] **Step 2: Jalankan dan pastikan gagal**
Run: `node --test video/rebrand.test.mjs` (dari `vende-demo`). Expected: FAIL, modul tidak ditemukan.

- [ ] **Step 3: Implementasi `video/rebrand.mjs`**
Urutan `rebrand`: (1) `/Vera W(ahyuningtias|\.)?/g`→`Sinta`, lalu `/\bVera\b/g`→`Sinta`; (2) `/vende/gi` dan tiap kota di Global Constraints (pola panjang dulu: `banda ?aceh`, `aceh tengah`, baru `aceh`) diganti dengan helper case-preserving; (3) alamat `/(n:'([^']+)'[^\n]*?a:)'[^']*'/g` → `$1'Jl. Melati Raya No. 12, $2'`; (4) `/\b62\d{8,12}\b/g`→`WA`; (5) nomor lokal `/\b0\d{2,3}[- ]?\d{3,4}[- ]?\d{3,4}\b/g`→`WA_TEXT`; (6) `/NA\d{11}/g`→`NA00000000000`.
`leaks`: kata terlarang (case-insensitive, hasil huruf kecil, urut sesuai daftar, unik) `['vende','vera'(\b),'wahyuningtias','bireuen','takengon','langsa','aceh'(\b),'sungkono','mohd hasan','juang']`, lalu nomor telepon (`/(?:\+?62|0)8[\d -]{8,13}\d/g`, bentuk asli) yang digitnya tidak berakhiran `85722401191`.

- [ ] **Step 4: Jalankan dan pastikan lulus**
Run: `node --test video/rebrand.test.mjs`. Expected: 7 pass, 0 fail. Kalau tes `index.html` gagal, tambahkan pola dari isi array yang dilaporkan, lalu ulangi.

---

### Task 2: Gambar pengganti + mode `--preview`

**Files:**
- Create: `video/img/{hero,face,booster,skincare,cat-facial,cat-laser,cat-injeksi,cat-antiaging}.svg`
- Create: `video/rekam.mjs` (bagian bersama + `--preview`)

**Interfaces:**
- Consumes: `rebrand`, `leaks` (Task 1).
- Produces di `rekam.mjs`: `async function setup(browser, {record}: {record: boolean}) -> {context, page, t0: number}` yang memasang semua route dan init script. Task 3 memakainya.

- [ ] **Step 1: Buat 8 SVG.** Palet situs: `#EFEBE7 #F8F6F3 #1E1A18 #6E6560 #DCD4CD #9C6B5E`. Isinya gradasi lembut plus bentuk sederhana (botol, tetes, garis), tanpa foto dan tanpa teks. `face.svg` harus `viewBox="0 0 1100 1651"`: ilustrasi garis wajah tampak depan supaya titik `CONCERNS` (x/y dalam %, `site/index.html:557-565`) jatuh di dahi, pipi, hidung, dan dagu yang masuk akal. `hero.svg` lanskap sekitar 1600×1000.

- [ ] **Step 2: Implementasi `setup()`** dengan `BASE='http://localhost:8101'`, viewport `540×960`, `deviceScaleFactor: 2`, `recordVideo: {dir:'video/out/raw', size:{width:1080,height:1920}}` hanya kalau `record`. Route-nya:
  - `${BASE}/` dan `${BASE}/index.html`: ambil dengan `route.fetch()`, lalu `rebrand(body)`, lalu sisipkan `<style>.demo-bar{display:none}</style>` sebelum `</head>`.
  - `**/img/*.jpg`: kirim `video/img/<nama>.svg` dengan `contentType: 'image/svg+xml'`.
  - `${BASE}/__iklan/**`: kirim file dari `video/` (dipakai Task 3).
  - Init script: `sessionStorage.setItem('aurora-modal','1')`.

- [ ] **Step 3: Mode `--preview`:** buka `${BASE}/`, simpan screenshot full-page ke `video/out/preview-site.png`, lalu `leaks(document.body.innerText)`. Kalau tidak kosong, cetak dan `process.exit(1)`.

- [ ] **Step 4: Verifikasi.**
Run: `node video/rekam.mjs --preview` (server 8101 harus jalan). Expected: exit 0, cetak `preview ok`. Buka PNG-nya dan pastikan tidak ada foto asli, tidak ada modal, dan nama klinik "Aurora". Titik di ilustrasi wajah harus jatuh di area yang benar.

---

### Task 3: Panggung iklan + rekaman

**Files:**
- Create: `video/iklan.html`
- Modify: `video/rekam.mjs` (mode default: rekam)

**Interfaces:**
- Consumes: `setup()` (Task 2), `rebrand`, `leaks` (Task 1).
- Produces: `window.show(name: 'hook'|'masalah'|'demo'|'tawaran'|'cta'): void` di `iklan.html`; file `video/out/raw/*.webm`; `tStart` (detik) yang diteruskan ke Task 4.

- [ ] **Step 1: `video/iklan.html`.** Ukurannya 540×960 CSS px, font Cormorant Garamond (judul) dan Jost (teks) dari Google Fonts, dengan palet yang sama. Ada lima `<section data-scene>`. `show()` memberi kelas `.on` pada satu adegan (fade dan naik 24px, 500ms), dan baris bertanda `.stagger` muncul bergantian setiap 600ms. Teks persisnya:
  - hook: **"Klinik kamu masih andalkan DM & banyak nomor WA?"**
  - masalah: "Pasien bingung harus chat ke nomor mana" / "Harga & treatment tidak ada di satu tempat" / "Admin kewalahan balas pertanyaan yang sama"
  - demo: judul kecil "Website klinik + chatbot AI", dengan bingkai ponsel berisi `<iframe src="/">` sekitar 440×800, sudut membulat.
  - tawaran: tiga kartu, yaitu **"Website GRATIS dibuat"**, **"Chatbot AI GRATIS 1 bulan"**, **"Konsultasi GRATIS sekarang"**.
  - cta: "Konsultasi gratis sekarang" / **"Nur Paujiana"** / **"WA 0857-2240-1191"**.

- [ ] **Step 2: Siapkan jawaban sebelum merekam.** `QUESTION = 'skin booster sakit nggak?'`. Kirim POST `${BASE}/demo/chat` `{session_id:'iklan-'+Date.now(), message: QUESTION, history: []}`. Kalau fetch gagal, atau `kind` bukan `ai`/`faq`, keluar dengan pesan `server 8101 tidak siap: <detail>` (exit 1). Setelah itu `reply = rebrand(r.reply)`, dan kalau `leaks(reply)` tidak kosong, cetak lalu exit 1. Route `${BASE}/demo/chat` saat merekam menunggu 1500ms, lalu mengirim `{...r, reply}`. Jawabannya tetap jawaban AI asli, jadi durasinya bisa ditebak.

- [ ] **Step 3: Timeline rekaman** (`setup({record:true})`, `t0` dicatat saat context dibuat):
  1. Buka `${BASE}/__iklan/iklan.html`, tunggu iframe `load` dan `document.fonts.ready`. `tStart = (Date.now()-t0)/1000`.
  2. `show('hook')` 4s, lalu `show('masalah')` 8s.
  3. `show('demo')`. Di iframe: `scrollTo({top: <posisi #harga>, behavior:'smooth'})`, tunggu 2.5s, kembali ke atas, lalu klik `.fab`, tunggu bubble sapaan. Ketik `#chat-input` dengan `pressSequentially(QUESTION, {delay: 60})`, Enter, tunggu `.msg.bot` terakhir memuat 20 karakter pertama `reply` (yang sudah di-strip tag), lalu tahan 3s.
  4. `leaks()` atas `innerText` halaman dan iframe. Kalau tidak kosong, exit 1 (sebelum konversi).
  5. `show('tawaran')` 7s, `show('cta')` 4s, lalu `context.close()` dan ambil path WebM dari `page.video().path()`.

- [ ] **Step 4: Verifikasi.**
Run: `node video/rekam.mjs --no-mp4`. Expected: mencetak path WebM dan `tStart`. File tidak kosong, durasi sekitar 35–40 detik.

---

### Task 4: Konversi ke MP4 + cek hasil

**Files:**
- Modify: `video/rekam.mjs` (langkah terakhir, kecuali `--no-mp4`)
- Create: `video/README.md` (3 baris: syarat server 8101, perintah, letak output)

**Interfaces:**
- Consumes: path WebM dan `tStart` (Task 3).
- Produces: `video/out/iklan.mp4`.

- [ ] **Step 1: Pasang ffmpeg.**
Run: `winget install --id Gyan.FFmpeg -e`. Expected: perintah `ffmpeg -version` jalan di shell baru. Kalau PATH belum terbarui, isi env `FFMPEG` dengan path lengkap `ffmpeg.exe`.

- [ ] **Step 2: Konversi** dengan `spawnSync(process.env.FFMPEG || 'ffmpeg', ['-y','-ss',tStart,'-i',webm,'-vf','fps=30,scale=1080:1920:flags=lanczos','-c:v','libx264','-pix_fmt','yuv420p','-crf','18','-movflags','+faststart','video/out/iklan.mp4'])`. Kalau ENOENT, pesan errornya `ffmpeg tidak ditemukan — pasang lewat winget atau set FFMPEG=<path ffmpeg.exe>`.

- [ ] **Step 3: Verifikasi end-to-end.**
Run: `node video/rekam.mjs`, lalu `ffprobe -v error -show_entries stream=codec_name,width,height,pix_fmt -show_entries format=duration -of compact video/out/iklan.mp4`.
Expected: `h264|1080|1920|yuv420p`, duration 30–45.
Lalu ekstrak still frame di detik 1, 8, 18, 27, dan 33 (`ffmpeg -ss N -i video/out/iklan.mp4 -frames:v 1 video/out/still-N.png`) dan periksa masing-masing: frame 1 sudah hook (bukan putih), frame 18 memperlihatkan chat Aurora, frame 33 memperlihatkan nama dan nomor WA.
