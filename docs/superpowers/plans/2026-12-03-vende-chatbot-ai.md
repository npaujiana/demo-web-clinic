# VenDe Chatbot AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pertanyaan bebas di chatbot demo VenDe dijawab AI lewat 9router, dengan provider yang bisa diganti lewat `.env`.

**Architecture:** Memakai ulang `ai-service` CS BuatinWeb tanpa perubahan kode. VenDe hanya menambah folder knowledge, compose, dan `.env`. Container yang sama menyajikan halaman (`site/`) dan `POST /demo/chat`. Di `index.html`, tombol dan kata aksi tetap skrip lokal, sedangkan ketikan lain dikirim ke `/demo/chat`, dengan fallback ke skrip bila server tidak tersedia.

**Tech Stack:** FastAPI ai-service (Python 3.13, sudah ada), Docker Compose, vanilla JS, Playwright (sudah terpasang via npx) untuk e2e.

**Spec:** `docs/chatbot-ai-design.md`

## Global Constraints
- **Jangan mengubah file apa pun di `project-pribadi/cs-buatinweb (1)/`.** Semua perubahan ada di `C:\Users\USER\Documents\vende-demo\`.
- Path ai-service lokal: `C:/Users/USER/Documents/project-pribadi/cs-buatinweb (1)/cs-buatinweb/ai-service`.
- Tanpa kuota: `DEMO_MAX_PER_SESSION=1000000`, `DEMO_MAX_PER_IP_DAILY=1000000`, `DEMO_MAX_LLM_DAILY=1000000`. `DEMO_MAX_CHARS=400` tetap dipakai.
- `LLM_CHAIN` urutannya 9router → groq → gemini, dengan nilai persis seperti di spec bagian 3.
- API key tidak pernah muncul di file yang disajikan ke browser. Yang disajikan hanya isi `site/`.
- Semua teks UI dan knowledge dalam Bahasa Indonesia, dan harga selalu "mulai dari".
- Tanpa commit git: `vende-demo` berada di dalam repo home-dir pengguna. Langkah "Commit" diganti dengan verifikasi.

## Review Focus
1. **Halaman dibuka lewat `file://` atau server mati:** ketikan bebas tetap dijawab skrip lokal, tanpa error di console. Dites di Task 3, `e2e: server down → scripted fallback`.
2. **Sedang mengisi langkah booking (nama/keluhan):** ketikan tidak boleh dikirim ke AI. Dites di Task 3, `e2e: booking name step makes no /demo/chat request`.
3. **Balasan AI berisi HTML:** harus tampil sebagai teks literal, tidak dieksekusi. Dites di Task 3, `e2e: AI reply is escaped`.
4. **Handoff saat belum memilih cabang vs sudah memilih:** tombol WA mengarah ke admin konsultasi `6285262537876` atau ke WA cabang. Dites di Task 3, dua kasus.
5. **Pesan lebih dari 400 karakter:** pesan batas dari server ditampilkan, bukan fallback diam-diam. Dites di Task 3, `e2e: long message shows limit reply`.

---

## File Structure
```
vende-demo/
  site/index.html, site/img/*        ← dipindah dari root (yang disajikan hanya folder ini)
  knowledge/prompt.txt, faq.yaml, routing.yaml, treatment.md, cabang.md, dokter.md, skincare.md
  docker-compose.yml, .env.example, README.md
  tests/test_knowledge.py            ← pytest, memakai Pipeline asli + LLM tiruan
  tests/fake_llm.py                  ← server OpenAI-compatible tiruan untuk e2e
  tests/e2e.mjs                      ← Playwright: menjalankan fake_llm + uvicorn, lalu menguji halaman
  .venv/                             ← venv lokal untuk dependensi ai-service
```

---

### Task 1: Knowledge VenDe + struktur deploy

**Files:**
- Move: `index.html` → `site/index.html`, `img/` → `site/img/`
- Create: `knowledge/{prompt.txt,faq.yaml,routing.yaml,treatment.md,cabang.md,dokter.md,skincare.md}`, `docker-compose.yml`, `.env.example`, `README.md`
- Test: `tests/test_knowledge.py`

**Interfaces:**
- Consumes: `app.knowledge.KnowledgeBase(dir)` (`.faq`, `.docs`, `.system_prompt`, `.routing`, `.match_faq(text)`, `.context_for(text)`) dan `app.pipeline.Pipeline(kb, llm, decider=None, faq_threshold=82)` dengan `.handle(text, history) -> Outcome(reply, handoff, source, offer_handoff)`, dari ai-service.
- Produces: folder `knowledge/` dan `site/` yang dipakai Task 2–3. Pesan FAQ yang dipakai e2e: pertanyaan `"jam buka"` menghasilkan jawaban yang memuat `10.00–17.00`.

- [ ] **Step 1: Siapkan venv**
Run: `python -m venv .venv && .venv/Scripts/python -m pip install -r "C:/Users/USER/Documents/project-pribadi/cs-buatinweb (1)/cs-buatinweb/ai-service/requirements.txt"`
Expected: instalasi selesai tanpa error.

- [ ] **Step 2: Tulis test yang gagal** di `tests/test_knowledge.py`. Tambahkan path ai-service ke `sys.path`, `KB = KnowledgeBase("knowledge")`, dan `FakeLLM.complete(messages, skip)` yang mengembalikan `("Skin Booster DNA Salmon mulai Rp2.000.000.", "fake")` serta menyimpan `messages` terakhir.
```python
def test_prompt_has_context_slot(): assert "{context}" in KB.system_prompt
def test_faq_jam_buka(): hit = KB.match_faq("jam buka"); assert hit and hit.score >= 82 and "10.00–17.00" in hit.answer
def test_context_has_prices(): assert "Rp2.000.000" in KB.context_for("skin booster dna salmon")
def test_context_has_branch_wa(): assert "Mayjen Sungkono" in KB.context_for("cabang surabaya")
async def test_iritasi_is_handoff(): out = await pipe.handle("muka saya iritasi setelah peeling"); assert out.handoff
async def test_dokter_question_not_handoff(): out = await pipe.handle("konsultasi dokternya gratis kah?"); assert not out.handoff
async def test_free_question_uses_llm_with_vende_prompt():
    out = await pipe.handle("skin booster sakit nggak?"); assert out.source == "llm:fake"
    assert "VenDe" in fake.last[0]["content"]
```
(Pakai `asyncio.run` atau `pytest.mark.anyio`. Pilih yang jalan tanpa dependensi tambahan, yaitu `asyncio.run` di dalam fungsi sync.)

- [ ] **Step 3: Jalankan, pastikan gagal**
Run: `.venv/Scripts/python -m pytest tests/test_knowledge.py -q`
Expected: FAIL (folder `knowledge` belum ada).

- [ ] **Step 4: Tulis knowledge**
Isi dari `riset-vende.md` bagian 2–5 dan dari data `T`/`BR`/`SKIN` di `site/index.html`:
- `prompt.txt`: persona "asisten virtual VenDe Aesthetic & Anti-Aging Clinic", sapaan "Kak", maksimal 4 kalimat. Aturan Seruni (`knowledge-demo/prompt.txt`) dipakai ulang, ditambah: harga selalu "mulai dari" dan bisa berubah, konsultasi dokter gratis, untuk booking minta ketik "booking", dan untuk keluhan setelah treatment arahkan ke admin. Wajib ada `{context}`.
- `treatment.md`: semua treatment per kategori dengan harga, plus pemetaan masalah kulit ke treatment (sama dengan `CONCERNS`).
- `cabang.md`: 5 cabang, alamat, WA reservasi, jam buka.
- `dokter.md`: profil dr. Vera dan konferensi.
- `skincare.md`: produk, BPOM, marketplace, reseller.
- `faq.yaml`: jam buka, konsultasi gratis, daftar cabang, cara booking, apakah ada BPOM.
- `routing.yaml`: daftar `human` dari Seruni **tanpa `dokter`**, ditambah `sensitive` (sudah dp, sudah transfer, batalkan booking).

- [ ] **Step 5: Jalankan, pastikan lulus**
Run: `.venv/Scripts/python -m pytest tests/test_knowledge.py -q`
Expected: 7 passed.

- [ ] **Step 6: Deploy files**
- `docker-compose.yml`: service `ai-vende`, `build: ${AI_SERVICE_PATH:-../cs-buatinweb/ai-service}`, `env_file: .env`, env `KNOWLEDGE_DIR=/app/knowledge`, `DEMO_KNOWLEDGE_DIR=/app/knowledge`, `DEMO_STATIC_DIR=/app/site`, mount `./knowledge` dan `./site` read-only, command uvicorn `--workers 1 --proxy-headers`, port `127.0.0.1:8101:8000`, `mem_limit: 300m`.
- `.env.example`: `AI_SERVICE_PATH`, `LLM_CHAIN` (nilai spec), `ROUTER_API_KEY=`, `GROQ_API_KEY=`, `GEMINI_API_KEY=`, `WEBHOOK_SECRET=`, `FAQ_MATCH_THRESHOLD=82`, tiga `DEMO_MAX_*=1000000`, `DEMO_MAX_CHARS=400`.
- `README.md`: jalankan lokal, deploy (salin folder ke VPS, `cp .env.example .env`, `docker compose up -d --build`, `curl localhost:8101/health`, blok Caddy dan nginx untuk `vende.npaujiana.tech` → `127.0.0.1:8101`), ganti provider (edit `LLM_CHAIN`, `docker compose up -d`), dan muat ulang knowledge (`curl -X POST "localhost:8101/demo/reload?token=..."`).

- [ ] **Step 7: Verifikasi**
Run: `docker compose config -q` (lewati bila Docker tidak ada, dan sebutkan di laporan). Pastikan juga `site/` tidak memuat `.env`, `knowledge`, `riset-vende.md`, maupun `docs`.

---

### Task 2: Server tiruan untuk e2e

**Files:**
- Create: `tests/fake_llm.py`

**Interfaces:**
- Produces: `python tests/fake_llm.py <port>` menjalankan `POST /v1/chat/completions` (stdlib `http.server`) yang membalas `{"choices":[{"message":{"content": X}}]}`, dengan X ditentukan dari pesan user terakhir:
  - mengandung `xss` → `<img src=x onerror="window.__xss=1">`
  - mengandung `rahasia` → `Untuk itu saya belum punya informasinya, Kak. Mau saya sambungkan ke admin?`
  - selain itu → `Skin Booster DNA Salmon mulai Rp2.000.000, Kak.`

- [ ] **Step 1: Tulis server** sesuai Interfaces.
- [ ] **Step 2: Verifikasi**
Run: jalankan di port 9911, lalu `curl -s localhost:9911/v1/chat/completions -d '{"messages":[{"role":"user","content":"halo"}]}'`
Expected: JSON berisi `Rp2.000.000`.

---

### Task 3: Sambungkan chatbot `site/index.html` ke `/demo/chat`

**Files:**
- Modify: `site/index.html` (blok `<script>`: `route()`, form submit, dan helper baru)
- Test: `tests/e2e.mjs`

**Interfaces:**
- Consumes: `/demo/chat` dari ai-service. Request `{session_id, message, history}`, response `{kind: "faq"|"ai"|"hand"|"limit"|"quota", reply, offer_handoff}`. Konstanta halaman yang sudah ada: `myBranch`, `WA_CONSULT`, `waBtn()`, `bot()`, `opts()`, `menu()`, `book()`.
- Produces:
  - `const SESSION = crypto.randomUUID()`
  - `let aiHistory = []` berisi `{role, content}`, 6 entri terakhir dikirim
  - `async function askAI(text) -> object|null`: `null` bila `location.protocol === 'file:'`, fetch gagal, status non-200, atau tidak ada balasan dalam 30 detik (AbortController)
  - `function adminButton() -> string`: `waBtn` ke `myBranch.wa` bila sudah dipilih, kalau belum ke `WA_CONSULT`
  - `route(text)`: cabang aksi (komplain, booking, branch, kata cabang/lokasi) tetap lokal. Selain itu panggil `askAI`. Bila hasilnya `null` atau `kind==='quota'`, pakai `localAnswer(text)`, yaitu sisa cabang `route()` yang sekarang dipindah apa adanya.
  - Render: `esc(reply)` dengan `\n` diubah jadi `<br>`, ditambah label kecil `Dijawab AI` (kind `ai`) atau `FAQ` (kind `faq`). Kind `hand`: teks "Pertanyaan ini lebih tepat dijawab admin kami." + `adminButton()`. `offer_handoff`: jawaban + `adminButton()`. Kind `limit`: tampilkan `reply` apa adanya. Setelah jawaban `faq`/`ai`, tampilkan `opts([['Booking treatment', () => book()], ['Menu utama', menu]])`.

- [ ] **Step 1: Tulis e2e yang gagal** `tests/e2e.mjs`.
  - Spawn `.venv/Scripts/python tests/fake_llm.py 9911` dan uvicorn ai-service (`--app-dir` ke path ai-service, port 8199). Env: `LLM_CHAIN=fake|http://127.0.0.1:9911/v1|m|FAKE_KEY`, `FAKE_KEY=x`, `KNOWLEDGE_DIR`/`DEMO_KNOWLEDGE_DIR` = `knowledge` absolut, `DEMO_STATIC_DIR` = `site` absolut, tiga `DEMO_MAX_*=1000000`, `DEMO_MAX_CHARS=400`.
  - Tunggu sampai `/health` merespons, lalu buka `http://127.0.0.1:8199/` dan tutup modal cabang (`#modal-x`).
  - Kumpulkan `pageerror` dan hitung request ke `/demo/chat`.

  Kasus (masing-masing `assert`):
  - `"skin booster sakit nggak?"` → bubble bot terakhir memuat `Rp2.000.000` dan `Dijawab AI`
  - `"jam buka"` → memuat `10.00–17.00` dan `FAQ`
  - `"xss"` → teks bubble memuat `<img` dan `window.__xss` tetap `undefined`
  - `"rahasia"` tanpa cabang → ada link `wa.me/6285262537876`. Setelah `setBranch` Langsa (klik di modal lewat tombol nav `[data-modal]`), `"rahasia"` → `wa.me/6282294516652`
  - `"muka saya iritasi setelah peeling"` → teks admin + tombol WA (kind `hand`)
  - `"a".repeat(450)` → bubble memuat `terlalu panjang`
  - booking: klik `[data-chat=book]`, isi nama `"harga botox"` → jumlah request `/demo/chat` tidak bertambah dan bot meminta tanggal
  - server down: hentikan uvicorn, `"skin booster sakit nggak?"` → bot tetap membalas (jawaban skrip `localAnswer`), tanpa `pageerror`
  - `file://`: buka `site/index.html` lewat `file:///`, `"flek hitam"` → jawaban skrip memuat `Injeksi Flek Eropa`
  - Akhir: `pageerror` kosong. Matikan semua child process di blok `finally`.

- [ ] **Step 2: Jalankan, pastikan gagal**
Run: `node tests/e2e.mjs`
Expected: FAIL di kasus pertama (label `Dijawab AI` belum ada).

- [ ] **Step 3: Implementasi** sesuai Interfaces di atas.

- [ ] **Step 4: Jalankan, pastikan lulus**
Run: `node tests/e2e.mjs`
Expected: semua kasus PASS, `pageerror: none`.

- [ ] **Step 5: Regresi**
Run: `.venv/Scripts/python -m pytest tests/test_knowledge.py -q` dan tes ai-service yang ada: `.venv/Scripts/python -m pytest "<path ai-service>/tests" -q`
Expected: semua lulus. Screenshot desktop chat dengan jawaban AI tersimpan di scratchpad untuk dicek visual.
