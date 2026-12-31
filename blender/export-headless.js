/* Runs explore.html?export without a screen: starts serve.js, opens the page in headless Chromium and waits for
   blender/villa.glb and villa-extras.json. Needs `playwright` (npm i --no-save playwright && npx playwright install chromium). */
const {chromium} = require('playwright'), {spawn} = require('child_process'), path = require('path');
(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '..', 'serve.js')], {stdio:'inherit'}); await new Promise(r => setTimeout(r, 800));
  const b = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  try { const p = await b.newPage({viewport:{width:640, height:400}}); p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('PAGE ERROR', e.message));
    await p.goto('http://localhost:4817/explore.html?export'); await p.waitForFunction(() => window.HX_EXPORTED, null, {timeout:280000}); const r = await p.evaluate(() => window.HX_EXPORTED);
    if(r.glb !== 200 || r.extras !== 200) throw new Error('not saved: ' + JSON.stringify(r)); console.log('exported', JSON.stringify(r)); }
  finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
