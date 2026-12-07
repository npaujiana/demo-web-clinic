@echo off
rem Jalankan demo VenDe di komputer ini (tanpa Docker): dobel-klik file ini.
rem Halaman + chatbot AI terbuka di http://localhost:8101. Tutup jendela ini untuk berhenti.
cd /d "%~dp0"
set "AI_SERVICE=C:\Users\USER\Documents\project-pribadi\cs-buatinweb (1)\cs-buatinweb\ai-service"

if not exist .env (
  copy .env.example .env >nul
  echo File .env dibuat. Isi ^<MODEL^> dan ROUTER_API_KEY di .env, lalu jalankan file ini lagi.
  notepad .env
  pause
  exit /b
)
if not exist .venv\Scripts\python.exe (
  echo Menyiapkan Python pertama kali...
  python -m venv .venv || goto :err
  .venv\Scripts\python -m pip install -q -r "%AI_SERVICE%\requirements.txt" || goto :err
)

start "" /b powershell -NoProfile -Command "Start-Sleep 3; Start-Process http://localhost:8101"
echo Demo VenDe berjalan di http://localhost:8101  (tutup jendela ini untuk berhenti)
.venv\Scripts\python -m uvicorn app.main:app --app-dir "%AI_SERVICE%" --env-file .env --host 127.0.0.1 --port 8101
goto :eof

:err
echo Gagal menyiapkan Python. Pastikan Python 3.11+ terpasang.
pause
