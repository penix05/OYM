#!/usr/bin/env node
/*
  教育機関向けサービス案内PDF（資料ダウンロードで配布）を書き出す。

    node tools/service-guide/build-pdf.js

  service-guide.html（1枚 960×540px）を Chromium で印刷し、
  docs/OYM_service-guide.pdf を上書きする。
  あわせて、各ページで文字がはみ出していないかを点検し、
  はみ出しがあれば書き出さずに終了コード1で止める。
*/
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { console.error('playwright が見つかりません。npm i -D playwright などで用意してください。'); process.exit(1); }

const SRC = path.join(__dirname, 'service-guide.html');
const OUT = path.join(__dirname, '..', '..', 'docs', 'OYM_service-guide.pdf');

(async () => {
  const opts = {};
  if (process.env.CHROMIUM_PATH) opts.executablePath = process.env.CHROMIUM_PATH;
  const browser = await chromium.launch(opts);
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  await page.goto('file://' + SRC, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  // はみ出しの点検：各スライドの本文枠（.body / .c）の中身が枠を超えていないか
  const problems = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.slide').forEach((s, i) => {
      const sr = s.getBoundingClientRect();
      s.querySelectorAll('.body, .c').forEach(b => {
        if (b.scrollHeight > b.clientHeight + 1) out.push(`p${i + 1}: 本文が ${b.scrollHeight - b.clientHeight}px はみ出しています`);
      });
      s.querySelectorAll('*').forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || getComputedStyle(el).position === 'absolute' && el.classList.contains('mv')) return;
        if (r.right > sr.right + 1 || r.bottom > sr.bottom + 1) out.push(`p${i + 1}: ${el.tagName.toLowerCase()}.${el.className} がページの外に出ています`);
      });
    });
    return [...new Set(out)];
  });
  const fonts = await page.evaluate(() => ['700 12px "Zen Maru Gothic"', '400 12px "Zen Kaku Gothic New"',
    '600 12px "Barlow Semi Condensed"', '600 12px "Caveat"'].filter(f => !document.fonts.check(f, 'あA')));
  if (fonts.length) problems.push('フォントが読み込めていません: ' + fonts.join(', '));
  if (problems.length) { console.error(problems.join('\n')); await browser.close(); process.exit(1); }

  await page.pdf({ path: OUT, width: '960px', height: '540px', printBackground: true, preferCSSPageSize: true });
  const n = await page.locator('.slide').count();
  console.log(`✓ ${path.relative(process.cwd(), OUT)} を書き出しました（${n}ページ）`);
  await browser.close();
})();
