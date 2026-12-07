# Demo VenDe Aesthetic & Anti-Aging Clinic

Landing page + chatbot AI untuk pitching ke VenDe. Bukan situs resmi.

```
site/         halaman yang disajikan (index.html + img/) — hanya folder ini yang publik
knowledge/    isi pengetahuan chatbot (prompt, FAQ, treatment, cabang, dokter, skincare)
tests/        tes knowledge (pytest) dan e2e (Playwright)
docs/         desain & rencana
riset-vende.md  catatan riset — JANGAN ditaruh di site/
```

Chatbot memakai `ai-service` dari CS BuatinWeb tanpa perubahan kode. Semua pertanyaan (ketikan dan
tombol menu) dijawab backend lewat `POST /demo/chat` (FAQ lalu AI); tidak ada jawaban skrip di browser.
Yang tetap di browser hanya form booking dan komplain (hasilnya link WhatsApp). Kalau backend tidak
tersedia (atau `site/index.html` dibuka langsung dari file), chatbot menampilkan "tidak tersedia" + tombol WA admin.

## Jalankan di komputer ini (paling simpel)

1. Dobel-klik `jalankan.bat`. Pertama kali, file `.env` dibuat dan dibuka di Notepad.
2. Isi `ROUTER_API_KEY`, lalu simpan. Model bawaan `cerebras/gpt-oss-120b`; ganti di `LLM_CHAIN` kalau perlu
   (cek dulu modelnya benar-benar jalan di 9router). Akhiran `|{"stream":false}` wajib untuk 9router.
3. Dobel-klik `jalankan.bat` lagi. Browser terbuka di http://localhost:8101.
   Tutup jendela hitamnya untuk berhenti.

Tanpa Docker. Ganti provider: edit `LLM_CHAIN` di `.env`, tutup jendela, jalankan lagi.

## Deploy di VPS (opsional, kalau mau dibagikan lewat link)

1. Salin folder ini ke VPS, sejajar dengan folder `cs-buatinweb` (atau atur `AI_SERVICE_PATH`).
2. `cp .env.example .env`, lalu isi `<MODEL>` (nama model di 9router) dan `ROUTER_API_KEY`.
   Groq/Gemini opsional sebagai cadangan.
3. `docker compose up -d --build`
4. `curl localhost:8101/health` → `llm_providers` harus berisi `9router`.
5. Pasang subdomain. Caddy:
   ```
   vende.npaujiana.tech {
       reverse_proxy 127.0.0.1:8101
   }
   ```
   Nginx: `proxy_pass http://127.0.0.1:8101;` + header `Host`, `X-Forwarded-For`, lalu `certbot --nginx -d vende.npaujiana.tech`.

## Ganti provider AI

Edit `LLM_CHAIN` di `.env` (format `nama|base_url|model|NAMA_ENV_KEY`, dipisah `;`, dicoba berurutan),
lalu `docker compose up -d`. Semua provider OpenAI-compatible bisa dipakai: 9router, OpenRouter, Groq,
Gemini, Ollama, dll.

## Ubah isi chatbot

Edit file di `knowledge/`, lalu muat ulang tanpa restart:
`curl -X POST "http://localhost:8101/demo/reload?token=<WEBHOOK_SECRET>"`

Catatan: data harga & cabang juga ada di `site/index.html` (dobel). Ubah keduanya.

## Tanpa kuota

`DEMO_MAX_*` diisi 1000000 (praktis tanpa batas). Siapa pun yang punya link bisa memakai 9router.
Turunkan angkanya di `.env` untuk menyalakan kuota lagi.

## Tes

```
python -m venv .venv && .venv/Scripts/python -m pip install -r <cs-buatinweb>/ai-service/requirements.txt
.venv/Scripts/python -m pytest tests/test_knowledge.py -q
node tests/e2e.mjs
```

Evaluasi model AI sungguhan dengan Promptfoo (pastikan server lokal berjalan di `http://127.0.0.1:8101`):

```
npm run eval
npm run eval:view
```
