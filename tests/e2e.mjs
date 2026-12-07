// E2E chatbot VenDe: fake LLM + ai-service asli (uvicorn) + halaman site/, diuji lewat Playwright.
//   node tests/e2e.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const { chromium } = createRequire(process.cwd() + '/')('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PY = path.join(ROOT, '.venv', 'Scripts', 'python.exe');
const AI = 'C:/Users/USER/Documents/project-pribadi/cs-buatinweb (1)/cs-buatinweb/ai-service';
const BASE = 'http://127.0.0.1:8199';
const WA_CONSULT = 'wa.me/6285262537876', WA_LANGSA = 'wa.me/6282294516652';

const env = {
  ...process.env,
  LLM_CHAIN: 'fake|http://127.0.0.1:9911/v1|m|FAKE_KEY', FAKE_KEY: 'x',
  KNOWLEDGE_DIR: path.join(ROOT, 'knowledge'), DEMO_KNOWLEDGE_DIR: path.join(ROOT, 'knowledge'),
  DEMO_STATIC_DIR: path.join(ROOT, 'site'),
  DEMO_MAX_PER_SESSION: '1000000', DEMO_MAX_PER_IP_DAILY: '1000000', DEMO_MAX_LLM_DAILY: '1000000', DEMO_MAX_CHARS: '400',
};
const procs = [];
const start = args => { const p = spawn(PY, args, { env, stdio: 'ignore' }); procs.push(p); return p; };

const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['PASS', name]); }
  catch (e) { results.push(['FAIL', name + ' — ' + e.message.replace(/\s+/g, ' ').slice(0, 300)]); }
}

let browser;
try {
  start([path.join(ROOT, 'tests', 'fake_llm.py'), '9911']);
  const server = start(['-m', 'uvicorn', 'app.main:app', '--app-dir', AI, '--host', '127.0.0.1', '--port', '8199']);
  for (let i = 0; ; i++) {
    try { if ((await fetch(BASE + '/health')).ok) break; } catch {}
    if (i > 60) throw new Error('ai-service tidak menyala');
    await new Promise(r => setTimeout(r, 250));
  }

  browser = await (async () => { try { return await chromium.launch(); } catch { return chromium.launch({ channel: 'chrome' }); } })();
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  const errors = [];
  let chatCalls = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (r.url().includes('/demo/chat')) chatCalls++; });

  // kirim pesan, tunggu balasan bot selesai (bubble baru tanpa indikator mengetik)
  const send = async (p, text) => {
    const before = await p.locator('.msg.bot').count();
    await p.fill('#chat-input', text); await p.press('#chat-input', 'Enter');
    await p.waitForFunction(n => document.querySelectorAll('.msg.bot').length > n && !document.querySelector('.msg.bot .typing'), before, { timeout: 40000 });
    await p.waitForTimeout(300);
    return p.locator('.msg.bot').last();
  };
  const lastWa = p => p.locator('.msg.bot').last().locator('a[href*="wa.me"]').getAttribute('href');
  // halaman baru + chat terbuka: setiap tes mulai tanpa sisa alur (pending/opsi) dari tes sebelumnya
  const fresh = async p => {
    await p.goto(BASE + '/'); await p.waitForTimeout(1200);
    if (await p.locator('#modal').isVisible()) await p.click('#modal-x');
    await p.click('.fab');
    await p.waitForFunction(() => document.querySelectorAll('.msg.bot').length >= 1 && !document.querySelector('.msg.bot .typing'));
  };

  await page.goto(BASE + '/');
  await page.waitForTimeout(1200);
  if (await page.locator('#modal').isVisible()) await page.click('#modal-x');
  await page.click('.fab');
  await page.waitForFunction(() => document.querySelectorAll('.msg.bot').length >= 1 && !document.querySelector('.msg.bot .typing'));

  await check('AI answer has no AI label', async () => {
    const t = await (await send(page, 'skin booster sakit nggak?')).innerText();
    assert.match(t, /Rp2\.000\.000/); assert.doesNotMatch(t, /Dijawab AI/i);
  });
  await check('jam buka goes to AI without FAQ/AI label', async () => {
    const n = chatCalls;
    const t = await (await send(page, 'jam buka')).innerText();
    assert.ok(chatCalls > n, 'no /demo/chat call');
    assert.match(t, /10\.00–17\.00/); assert.doesNotMatch(t, /FAQ|Dijawab AI/i);
  });
  await check('AI reply is escaped', async () => {
    const t = await (await send(page, 'xss')).innerText();
    assert.match(t, /<img/);
    assert.equal(await page.evaluate(() => window.__xss), undefined);
  });
  await check('offer_handoff without branch → admin konsultasi', async () => {
    await send(page, 'rahasia');
    assert.match(await lastWa(page), new RegExp(WA_CONSULT));
  });
  await check('offer_handoff with branch Langsa → WA Langsa', async () => {
    await page.click('[data-modal]'); await page.click('[data-pick=langsa]');
    await send(page, 'rahasia');
    assert.match(await lastWa(page), new RegExp(WA_LANGSA));
  });
  await check('hand (iritasi) → admin text + WA button', async () => {
    const t = await (await send(page, 'muka saya iritasi setelah peeling')).innerText();
    assert.match(t, /lebih tepat dijawab admin/);
    assert.match(await lastWa(page), /wa\.me\//);
  });
  await check('long message shows limit reply', async () => {
    assert.match(await (await send(page, 'a'.repeat(450))).innerText(), /terlalu panjang/);
  });
  await check('typing indicator while waiting for AI', async () => {
    await fresh(page);
    await page.fill('#chat-input', 'lambat'); await page.press('#chat-input', 'Enter');
    await page.waitForTimeout(700);
    assert.ok(await page.locator('.msg.bot .typing').count() >= 1, 'no typing bubble during AI call');
    assert.equal(await page.locator('#chat-sub').innerText(), 'sedang mengetik...');
    await page.waitForFunction(() => !document.querySelector('.msg.bot .typing'), null, { timeout: 40000 });
  });
  await check('long AI reply does not break next AI call', async () => {
    await fresh(page);
    await send(page, 'panjang');
    const t = await (await send(page, 'skin booster sakit nggak?')).innerText();
    assert.match(t, /Rp2\.000\.000/); assert.doesNotMatch(t, /Dijawab AI/i);
  });
  await check('cancel booking → admin, not a new booking', async () => {
    await fresh(page);
    const t = await (await send(page, 'saya mau batalkan booking')).innerText();
    assert.doesNotMatch(t, /Nama kamu/); assert.match(await lastWa(page), /wa\.me\//);
  });
  await check('"daftar harga" does not start booking', async () => {
    await fresh(page);
    assert.doesNotMatch(await (await send(page, 'daftar harga')).innerText(), /Nama kamu/);
  });
  await check('"harga botox di Langsa" is not the branch card', async () => {
    await fresh(page);
    assert.doesNotMatch(await (await send(page, 'harga botox di Langsa')).innerText(), /Jenderal Ahmad Yani/);
  });
  await check('"di mana beli sunscreen" is not the branch picker', async () => {
    await fresh(page);
    assert.doesNotMatch(await (await send(page, 'di mana beli sunscreen?')).innerText(), /Cabang mana yang paling dekat/);
  });
  await check('works without crypto.randomUUID (plain http origin)', async () => {
    const np = await browser.newPage();
    const errs = []; np.on('pageerror', e => errs.push(e.message));
    await np.addInitScript(() => { delete Crypto.prototype.randomUUID; });
    await fresh(np);
    assert.match(await (await send(np, 'jam buka')).innerText(), /10\.00–17\.00/);
    assert.deepEqual(errs, []); await np.close();
  });
  const clickOpt = async (p, label) => {
    const before = await p.locator('.msg.bot').count();
    await p.locator('.opts .opt', { hasText: label }).last().click();
    await p.waitForFunction(n => document.querySelectorAll('.msg.bot').length > n && !document.querySelector('.msg.bot .typing'), before, { timeout: 40000 });
    await p.waitForTimeout(300);
    return p.locator('.msg.bot').last();
  };
  await check('auto-links Google Maps URL and WA number in AI reply', async () => {
    await fresh(page);
    const botMsg = await send(page, 'lokasi langsa dan maps?');
    const mapsHref = await botMsg.locator('a[href*="google.com/maps"]').getAttribute('href');
    const waHref = await botMsg.locator('a[href*="wa.me/6282294516652"]').getAttribute('href');
    assert.match(mapsHref, /google\.com\/maps/);
    assert.equal(waHref, 'https://wa.me/6282294516652');
  });
  await check('no recommendation chips on open or after AI reply', async () => {
    await fresh(page);
    assert.equal(await page.locator('.opts').count(), 0);
    const n = chatCalls;
    const t = await (await send(page, 'Berapa harga treatment?')).innerText();
    assert.ok(chatCalls > n, 'no /demo/chat call'); assert.match(t, /Rp2.000.000/); assert.doesNotMatch(t, /Dijawab AI|FAQ/i);
    assert.equal(await page.locator('.opts').count(), 0);
  });
  await check('typed "booking" goes to backend', async () => {
    await fresh(page);
    const n = chatCalls; await send(page, 'booking');
    assert.ok(chatCalls > n, 'no /demo/chat call');
  });
  await check('consult button sends to backend', async () => {
    await fresh(page);
    const n = chatCalls;
    const before = await page.locator('.msg.bot').count();
    await page.click('#chat-close');
    await page.locator('#dokter [data-chat=consult]').click();
    await page.waitForFunction(n => document.querySelectorAll('.msg.bot').length > n && !document.querySelector('.msg.bot .typing'), before, { timeout: 40000 });
    assert.ok(chatCalls > n, 'no /demo/chat call');
  });
  await check('full booking form → WA link of chosen branch', async () => {
    await fresh(page);
    await page.click('.nav-r [data-chat=book]');
    await page.waitForFunction(() => !document.querySelector('.msg.bot .typing')); await page.waitForTimeout(800);
    await send(page, 'Siti');
    await clickOpt(page, 'Skin Booster');
    await clickOpt(page, 'Skin Booster Pink Glow');
    const d = page.locator('.msg input[type=date]').last(); await d.fill('2026-12-20'); await d.dispatchEvent('change');
    await page.waitForFunction(() => document.querySelector('.msg.bot:last-of-type a[href*="wa.me"]') || [...document.querySelectorAll('.msg.bot')].pop()?.querySelector('a[href*="wa.me"]'), null, { timeout: 20000 });
    const href = decodeURIComponent(await lastWa(page));
    assert.match(href, new RegExp(WA_LANGSA)); assert.match(href, /Pink Glow/); assert.match(href, /Siti/);
  });
  await check('booking name step makes no /demo/chat request', async () => {
    await fresh(page);
    await page.click('.nav-r [data-chat=book]');
    await page.waitForFunction(() => !document.querySelector('.msg.bot .typing'));
    await page.waitForTimeout(800);
    const n = chatCalls;
    const t = await (await send(page, 'harga botox')).innerText();
    assert.equal(chatCalls, n); assert.match(t, /Treatment kategori/);
  });
  await check('server down → unavailable + admin WA, no scripted answer', async () => {
    await fresh(page);
    server.kill(); await new Promise(r => setTimeout(r, 800));
    const t = await (await send(page, 'harga botox')).innerText();
    assert.match(t, /tidak tersedia/); assert.doesNotMatch(t, /Rp1\.500\.000/);
    assert.match(await lastWa(page), /wa\.me\//);
  });

  const fp = await browser.newPage();
  fp.on('pageerror', e => errors.push('file: ' + e.message));
  await check('file:// → unavailable message, no scripted answer', async () => {
    await fp.goto('file:///' + path.join(ROOT, 'site', 'index.html').replaceAll('\\', '/'));
    await fp.waitForTimeout(1200);
    if (await fp.locator('#modal').isVisible()) await fp.click('#modal-x');
    await fp.click('.fab');
    await fp.waitForFunction(() => document.querySelectorAll('.msg.bot').length >= 1 && !document.querySelector('.msg.bot .typing'));
    const t = await (await send(fp, 'flek hitam')).innerText();
    assert.match(t, /tidak tersedia/); assert.doesNotMatch(t, /Injeksi Flek Eropa/);
  });

  await check('no page errors', async () => assert.deepEqual(errors, []));
  await page.screenshot({ path: path.join(process.env.SHOT_DIR || ROOT, 'e2e-chat.png') });
} finally {
  await browser?.close();
  for (const p of procs) p.kill();
}

for (const [s, n] of results) console.log(s, n);
const failed = results.filter(r => r[0] === 'FAIL').length;
console.log(failed ? `${failed} FAILED` : `ALL ${results.length} PASSED`);
process.exit(failed ? 1 : 0);
