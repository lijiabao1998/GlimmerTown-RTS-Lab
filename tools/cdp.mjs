// 無頭 Chrome 骨架（零依賴；Node 22+ 內建 WebSocket）：靜態伺服 dist/ → 開 Chrome → CDP。
// WebGL 走 SwiftShader 軟體渲染，所以雲端（GitHub Actions，沒有 GPU）也能跑。
// 照搬 GlimmerTown3D-lab@bece722 tools/cdp.mjs（它沿用 2D 實驗線 harness.js）；改動：就緒條件換成 window.__rts、多找 Playwright 的 Chromium、加觸控輔助（R037 加帶時間戳的 touchSeq）。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/opt/pw-browsers/chromium-1194/chrome-linux/chrome',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

// overlay＝{ 路徑: 內容 }：只在記憶體裡的檔案，蓋過同名檔（D004 抽取用：實驗線副本插一行出口，原檔不動、也不寫進任何目錄）
function serve(dir, port, overlay = {}) {
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent((req.url || '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
      if (rel in overlay) { res.writeHead(200, { 'Content-Type': MIME[path.extname(rel)] || 'application/octet-stream' }).end(overlay[rel]); return; }
      const file = path.join(dir, rel);
      if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404).end(); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' }).end(buf);
      });
    });
    srv.on('error', reject);
    srv.listen(port, '127.0.0.1', () => resolve(srv));
  });
}

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map(), errors = [], requests = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); return; }
    if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
    if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 300));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('console.error: ' + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
    if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !/favicon/.test(m.params.entry.url || '')) errors.push('log: ' + m.params.entry.text.slice(0, 300));
  };
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('evaluate: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  return { send, evaluate, errors, requests, close: () => ws.close() };
}

// 開一個頁面工作階段：fn({ open, page })；open(query) 導航到 dist/index.html?query 並等 __gt.ready
// 選項：root＝要伺服的目錄（預設 dist/；D003 抽取工具拿來開 2D 實驗線）、entry＝入口檔、overlay＝只在記憶體的檔案、
//       preload＝頁面任何腳本之前先執行的 JS、ready＝等到它為真才算載入完、readyMs＝最多等多久。
// page.requests 記下所有網路請求的網址（D003「零外部素材」守衛）。
export async function withBrowser(opt, fn) {
  const port = opt.port || +(process.env.GT_PORT ?? 0) || 8411, w = opt.width || 1280, h = opt.height || 800;   // GT_PORT：同一台機器同時跑兩支工具時錯開埠
  const dist = opt.root ? path.resolve(opt.root) : path.join(ROOT, 'dist'), entry = opt.entry || 'index.html';
  const ready = opt.ready || '!!(window.__rts && window.__rts.ready)', readyMs = opt.readyMs || 30000;
  const overlay = opt.overlay || {};
  if (!(entry in overlay) && !fs.existsSync(path.join(dist, entry))) throw new Error(opt.root ? `找不到 ${path.join(dist, entry)}` : '找不到 dist/index.html，先跑 npm run build');
  const chromePath = CANDIDATES.find(p => fs.existsSync(p));
  if (!chromePath) throw new Error('找不到 Chrome，可設 CHROME_PATH');
  const srv = await serve(dist, port, overlay);
  // Chrome 冷啟動：D003 雲端首跑（run 36052184509）等了 15 秒還沒起來就放棄，同一台 runner 下一步拍樣張時 Chrome 起來花了二十多秒。
  // 做法沿用 2D 實驗線 T627（lijiabao1998/GlimmerTown-lab d23c18d，docs/T627-chrome-cold-start.md）：
  // 上限拉長（預設 60 秒）；Chrome 行程已經結束就立刻報錯、不空等；保留 stderr 尾巴；第一次起不來換新 profile 與埠重開一次。
  const waitMs = opt.chromeWaitMs ?? 60000;
  const launch = (devPort, profile) => {
    const chrome = spawn(chromePath, [
      '--headless=new', `--remote-debugging-port=${devPort}`, `--user-data-dir=${profile}`, `--window-size=${w},${h}`,
      // gl:false＝只用 CPU 畫 2D canvas（實驗線全是 2D canvas、大量 getImageData；走 SwiftShader 開機要 6 分鐘，CPU 約 20 秒）
      // GT_REAL_GPU=1（R079，只給本機用；CI 沒有顯示卡）：用這台機器的真顯示卡跑守衛，驗軟體繪圖走不到的那一半（例如多重取樣真的開了沒有）
      ...(opt.gl === false ? ['--disable-gpu'] : process.env.GT_REAL_GPU === '1' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']),
      '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio',
      // R090：Windows 本機不開真的音效裝置——這台筆電的 Intel SoundWire 驅動在一次開好幾個測試瀏覽器時會藍屏（2026-11-17 兩次、11-18 跑兩個 Chrome 的連線守衛時一次）；CI 是 Linux，不變
      ...(process.platform === 'win32' ? ['--disable-audio-output'] : []),
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
      'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    const st = { chrome, exit: null, tail: '' };
    chrome.stderr.on('data', d => { st.tail = (st.tail + d).slice(-2048); });   // 持續讀掉，管線不會塞住
    chrome.on('exit', code => { st.exit = code ?? 'signal'; });
    chrome.on('error', e => { st.exit = 'spawn-error: ' + e.message; });
    return st;
  };
  const attempt = async (n) => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'gtrts-chrome-')), devPort = port + 1000 + n, t0 = Date.now();
    const st = launch(devPort, profile);
    let wsUrl = null;
    while (!wsUrl && st.exit === null && Date.now() - t0 < waitMs) {
      await sleep(150);
      try { const list = await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json(); wsUrl = list.find(t => t.type === 'page')?.webSocketDebuggerUrl; } catch {}
    }
    const why = wsUrl ? null : st.exit !== null ? `Chrome 結束了（結束碼 ${st.exit}）` : `等了 ${waitMs / 1000} 秒 Chrome 還沒起來`;
    return { st, profile, wsUrl, ms: Date.now() - t0, why };
  };
  const cleanup = a => { try { a.st.chrome.kill(); } catch {} setTimeout(() => { try { fs.rmSync(a.profile, { recursive: true, force: true }); } catch {} }, 800); };
  let run = await attempt(0), tries = 1;
  if (!run.wsUrl) {
    const first = run;
    cleanup(first);
    run = await attempt(1); tries = 2;
    if (!run.wsUrl) {
      cleanup(run); srv.close();
      throw new Error(`Chrome 沒有起來（重開一次也失敗）：第 1 次 ${first.why}；第 2 次 ${run.why}` + (run.st.tail ? `\n  stderr 尾巴：${run.st.tail.trim().slice(-600)}` : ''));
    }
  }
  const { wsUrl } = run;
  let page = null;
  try {
    page = await connect(wsUrl);
    page.chrome = { ms: run.ms, tries };   // Chrome 可連線花了多久、第幾次成功（印在煙霧測試開頭，之後在 Actions 紀錄看得到冷啟動時間）
    await page.send('Runtime.enable'); await page.send('Log.enable'); await page.send('Page.enable'); await page.send('Network.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: !!opt.mobile });
    if (opt.mobile) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    if (opt.cpuThrottle) await page.send('Emulation.setCPUThrottlingRate', { rate: opt.cpuThrottle });
    if (opt.preload) await page.send('Page.addScriptToEvaluateOnNewDocument', { source: opt.preload });
    // R069：預設在網址加 noR069=1，既有守衛照舊測沒有開始選單的流程（它們寫的時候就是這個流程）；
    // 要測開始選單的守衛傳 open(query, { menu: true })。網址自己寫了 noR069 就照它的。
    // R047：每次開頁都當成第一次來——先清掉上一頁存在本機的重播紀錄（同一個設定檔裡前一頁打完的局不影響下一頁）；
    // 要測「存了之後再開頁還在」的守衛傳 open(query, { keep: true })。新手教學、喪屍最佳紀錄那些既有的鍵不清（原本的守衛靠它們跨頁）。
    // R076：預設在網址加 noR076=1，既有守衛照舊測兩顆開關、預設關的設定頁（它們寫的時候就是這樣）；
    // 要測「擬真／經典」一個選擇與新預設的守衛傳 open(query, { realism: true })。網址自己寫了 noR076 就照它的。
    const open = async (query, { menu = false, keep = false, realism = false } = {}) => {
      if (!keep) await page.evaluate("try { localStorage.removeItem('gtrts.v1.replays'); localStorage.removeItem('gtrts.v1.setup'); localStorage.removeItem('gtrts.v1.save'); const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k !== 'gtrts.v1.save') set.call(this, k, v); } } catch {}").catch(() => {});   // R073：上次的設定也清；R074：打到一半的存檔也清——遊戲在頁面離開時（pagehide、切到背景）會自己再存一次，所以清完順手讓這一頁之後寫不進那個鍵
      const q = menu || /(^|&)noR069=/.test(query) ? query : `${query ? query + '&' : ''}noR069=1`;
      const full = realism || /(^|&)noR076=/.test(q) ? q : `${q ? q + '&' : ''}noR076=1`;
      // R087：預設在網址加 noR087=1，既有守衛照舊測沒有「更多房屋」的局（房子的位置、數量、三角形預算寫的時候就是這樣）；
      // 要測 R087 的守衛在網址寫 noR087=0（網址自己寫了 noR087 就照它的）。
      // R091：預設在網址加 noR091=1，既有守衛照舊測沒有 sw 的局（end-rule-browser 把新開一局的 eco 指令整條比對）；要測 R091 的守衛寫 noR091=0。
      const full91 = /(^|&)noR091=/.test(full) ? full : `${full ? full + '&' : ''}noR091=1`;
      // R092：預設在網址加 noR092=1，既有守衛照舊測沒有 tp 的局；要測 R092 的守衛寫 noR092=0。
      const full92 = /(^|&)noR092=/.test(full91) ? full91 : `${full91 ? full91 + '&' : ''}noR092=1`;
      const full93 = /(^|&)noR093=/.test(full92) ? full92 : `${full92 ? full92 + '&' : ''}noR093=1`;   // R093：既有的瀏覽器守衛照舊測沒有 air 的局
      const full1002 = /(^|&)noR1002=/.test(full93) ? full93 : `${full93 ? full93 + '&' : ''}noR1002=1`;   // R1002：既有的瀏覽器守衛照舊測 sw＝1 的局（沒有工兵、火焰噴射器）；要測 R1002 的守衛寫 noR1002=0
      const full50 = /(^|&)noR050=/.test(full1002) ? full1002 : `${full1002 ? full1002 + '&' : ''}noR050=1`;   // R050：既有的瀏覽器守衛照舊測沒有 tech 的局；要測 R050 的守衛寫 noR050=0
      const full1005 = /(^|&)noR1005=/.test(full50) ? full50 : `${full50 ? full50 + '&' : ''}noR1005=1`;   // R1005：既有的瀏覽器守衛照舊測第三版的電腦；要測第四版的守衛寫 noR1005=0
      const full1011 = /(^|&)noR1011=/.test(full1005) ? full1005 : `${full1005 ? full1005 + '&' : ''}noR1011=1`;   // R1011：既有的瀏覽器守衛照舊測沒有 hq11 的局（tech50-browser 那些開 noR050=0 的也一樣）；要測 R1011 的守衛寫 noR1011=0
      const full1007 = /(^|&)noR1007=/.test(full1011) ? full1011 : `${full1011 ? full1011 + '&' : ''}noR1007=1`;   // R1007：既有的瀏覽器守衛照舊測沒有 bag 的局（「建造」三項、新局的 eco 沒有 bag）；要測 R1007 的守衛寫 noR1007=0
      const full1009 = /(^|&)noR1009=/.test(full1007) ? full1007 : `${full1007 ? full1007 + '&' : ''}noR1009=1`;   // R1009：既有的瀏覽器守衛照舊測沒有 mine 的局（end-rule-browser 比整條 eco 指令）；要測 R1009 的守衛寫 noR1009=0
      const full1010 = /(^|&)noR1010=/.test(full1009) ? full1009 : `${full1009 ? full1009 + '&' : ''}noR1010=1`;   // R1010：既有的瀏覽器守衛照舊測沒有 br 的局；要測 R1010 的守衛寫 noR1010=0
      const full1014 = /(^|&)noR1014=/.test(full1010) ? full1010 : `${full1010 ? full1010 + '&' : ''}noR1014=1`;   // R1014：既有的瀏覽器守衛照舊測第四版、單人不開據點；要測 R1014 的守衛寫 noR1014=0
      const full1015 = /(^|&)noR1015=/.test(full1014) ? full1014 : `${full1014 ? full1014 + '&' : ''}noR1015=1`;   // R1015：既有的瀏覽器守衛照舊看不到「海岸防守」（開始選單的模式、布陣的海岸鍵）；要測 R1015 的守衛寫 noR1015=0
      const full1016 = /(^|&)noR1016=/.test(full1015) ? full1015 : `${full1015 ? full1015 + '&' : ''}noR1016=1`;   // R1016：R1015 的守衛照舊看沒有空降的海岸防守；要測 R1016 的守衛寫 noR1016=0
      const full1017 = /(^|&)noR1017=/.test(full1016) ? full1016 : `${full1016 ? full1016 + '&' : ''}noR1017=1`;   // R1017：之前的守衛照舊看沒有本土防衛兵器的海岸防守；要測 R1017 的守衛寫 noR1017=0
      const full1018 = /(^|&)noR1018=/.test(full1017) ? full1017 : `${full1017 ? full1017 + '&' : ''}noR1018=1`;   // R1018：之前的守衛照舊看沒有戰役的海岸防守；要測 R1018 的守衛寫 noR1018=0
      const full1019 = /(^|&)noR1019=/.test(full1018) ? full1018 : `${full1018 ? full1018 + '&' : ''}noR1019=1`;   // R1019：之前的守衛照舊看不到「撤退」（開始選單的模式、布陣的撤退鍵）；要測 R1019 的守衛寫 noR1019=0
      const full1020 = /(^|&)noR1020=/.test(full1019) ? full1019 : `${full1019 ? full1019 + '&' : ''}noR1020=1`;   // R1020：之前的守衛照舊看「擬真」不帶 parts 的局（沒有部位損傷）；要測 R1020 的守衛寫 noR1020=0
      const full1021 = /(^|&)noR1021=/.test(full1020) ? full1020 : `${full1020 ? full1020 + '&' : ''}noR1021=1`;   // R1021：之前的守衛照舊看「擬真」不帶 he 的局（戰車照舊對什麼都打穿甲彈）；要測 R1021 的守衛寫 noR1021=0
      const full1022 = /(^|&)noR1022=/.test(full1021) ? full1021 : `${full1021 ? full1021 + '&' : ''}noR1022=1`;   // R1022：之前的守衛照舊看沒有「奪點」鍵的開始選單；要測 R1022 的守衛寫 noR1022=0
      const full1023 = /(^|&)noR1023=/.test(full1022) ? full1022 : `${full1022 ? full1022 + '&' : ''}noR1023=1`;   // R1023：之前的守衛照舊看戰報與說明底下露出三顆鍵的版面；要測 R1023 的守衛寫 noR1023=0
      const full1024 = /(^|&)noR1024=/.test(full1023) ? full1023 : `${full1023 ? full1023 + '&' : ''}noR1024=1`;   // R1024：之前的守衛照舊看沒有「護送」鍵的開始選單；要測 R1024 的守衛寫 noR1024=0
      const full1025 = /(^|&)noR1025=/.test(full1024) ? full1024 : `${full1024 ? full1024 + '&' : ''}noR1025=1`;   // R1025：之前的守衛照舊看沒有「兵種圖鑑」鍵的說明；要測 R1025 的守衛寫 noR1025=0
      const full1026 = /(^|&)noR1026=/.test(full1025) ? full1025 : `${full1025 ? full1025 + '&' : ''}noR1026=1`;   // R1026：之前的守衛照舊看沒有「時間」那一列的設定頁（白天）；要測 R1026 的守衛寫 noR1026=0
      const full1027 = /(^|&)noR1027=/.test(full1026) ? full1026 : `${full1026 ? full1026 + '&' : ''}noR1027=1`;   // R1027：之前的守衛照舊看只有白天／夜晚的「時間」；要測 R1027 的守衛寫 noR1027=0
      const full056 = /(^|&)noR056=/.test(full1027) ? full1027 : `${full1027 ? full1027 + '&' : ''}noR056=1`;   // R056：之前的守衛照舊看沒有「天候」那一列的設定頁（晴）；要測 R056 的守衛寫 noR056=0
      const full1028 = /(^|&)noR1028=/.test(full056) ? full056 : `${full056 ? full056 + '&' : ''}noR1028=1`;   // R1028：之前的守衛照舊看沒有「日夜」那一顆的設定頁；要測 R1028 的守衛寫 noR1028=0
      const full1029 = /(^|&)noR1029=/.test(full1028) ? full1028 : `${full1028 ? full1028 + '&' : ''}noR1029=1`;   // R1029：之前的守衛照舊看沒有「晨霧」「陣雨」的設定頁；要測 R1029 的守衛寫 noR1029=0
      const full1030 = /(^|&)noR1030=/.test(full1029) ? full1029 : `${full1029 ? full1029 + '&' : ''}noR1030=1`;   // R1030：之前的守衛照舊看沒有「攻堅」的開始選單；R1030 自己的瀏覽器守衛寫 noR1030=0
      const full1031 = /(^|&)noR1031=/.test(full1030) ? full1030 : `${full1030 ? full1030 + '&' : ''}noR1031=1`;   // R1031：之前的守衛照舊看沒有「堅守」的開始選單；R1031 自己的瀏覽器守衛寫 noR1031=0
      const full1032 = /(^|&)noR1032=/.test(full1031) ? full1031 : `${full1031 ? full1031 + '&' : ''}noR1032=1`;   // R1032：之前的守衛照舊看沒有「突襲」的開始選單；R1032 自己的瀏覽器守衛寫 noR1032=0
      const full1033 = /(^|&)noR1033=/.test(full1032) ? full1032 : `${full1032 ? full1032 + '&' : ''}noR1033=1`;   // R1033：之前的守衛照舊看不帶警報的突襲；R1033 自己的瀏覽器守衛寫 noR1033=0
      const full1034 = /(^|&)noR1034=/.test(full1033) ? full1033 : `${full1033 ? full1033 + '&' : ''}noR1034=1`;   // R1034：之前的守衛照舊沒有伏擊鍵；R1034 自己的瀏覽器守衛寫 noR1034=0
      const full1035 = /(^|&)noR1035=/.test(full1034) ? full1034 : `${full1034 ? full1034 + '&' : ''}noR1035=1`;   // R1035：之前的守衛照舊沒有「多變」；R1035 自己的瀏覽器守衛寫 noR1035=0
      const full1036 = /(^|&)noR1036=/.test(full1035) ? full1035 : `${full1035 ? full1035 + '&' : ''}noR1036=1`;   // R1036：之前的守衛照舊沒有「搶運」；R1036 自己的瀏覽器守衛寫 noR1036=0
      const url87 = /(^|&)noR087=/.test(full92) ? full1036 : `${full1036 ? full1036 + '&' : ''}noR087=1`;   // R093：照舊看 full92（transport92 的守衛錨著）；full93、full1002 從 full92 接出來，noR087 在不在一樣
      // R095：預設在網址加 noR095=1，既有守衛照舊測沒有步兵排的局（人口上限、生產列、隊形寫的時候就是這樣）；要測 R095 的守衛寫 noR095=0。
      const url = /(^|&)noR095=/.test(url87) ? url87 : `${url87}&noR095=1`;
      // R089：預設在網址加 noR089=1，既有守衛照舊測一班 6 個人的畫面（readable-browser 照 UNIT_KINDS.men 數趴下的人、smoke 的預算寫的時候就是這樣）；
      // 要測 R089 的守衛在網址寫 noR089=0（網址自己寫了 noR089 就照它的）。
      const url89 = /(^|&)noR089=/.test(url) ? url : `${url}&noR089=1`;
      await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/${entry}?${url89}` });
      for (let i = 0, t0 = Date.now(); Date.now() - t0 < readyMs; i++) { await sleep(150); if (await page.evaluate(ready).catch(() => false)) break; }
      await sleep(opt.settle ?? 900);   // 讓第一幀以上畫完（陰影貼圖、後製）
    };
    return await fn({ open, page });
  } finally {
    try { page?.close(); } catch {}
    cleanup(run);
    srv.close();
  }
}

// 真的觸控事件：在 (x,y) 點一下（touchStart → touchEnd）
export async function touchTap(page, x, y) {
  await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
  await sleep(60);
  await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
}

// R037：照時間表送觸控事件，每個事件帶明確的時間戳（CDP 的 timestamp）：手指的節奏固定，不跟著 CI 機器忙不忙變。
// seq＝[{ type: 'touchStart'|'touchMove'|'touchEnd', x, y, at }]，at＝離 base 幾毫秒；實際也照表等到那個時刻才送（送晚了就不等）。
// 同一個手勢分兩段送時傳同一個 base。回傳每個事件 Node 端送出、收到回應的時刻（離 base 幾毫秒，診斷用）。
export async function touchSeq(page, seq, base = Date.now()) {
  const sent = [];
  for (const s of seq) {
    const wait = base + s.at - Date.now();
    if (wait > 0) await sleep(wait);
    const t0 = Date.now();
    await page.send('Input.dispatchTouchEvent', { type: s.type, touchPoints: s.type === 'touchEnd' ? [] : [{ x: s.x, y: s.y, id: 1 }], timestamp: (base + s.at) / 1000 });
    sent.push({ type: s.type, at: s.at, send: t0 - base, ack: Date.now() - base });
  }
  return sent;
}

// 截圖存成 PNG 檔
export async function shot(page, file) {
  const r = await page.send('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  return file;
}
