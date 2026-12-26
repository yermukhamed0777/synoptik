// Run against a disposable browser profile and a loopback-only static server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {DICTS} from '../src/i18n/index.js';

const requests=[], violations=[], exceptions=[], backend=[];
const server=http.createServer(async (req,res)=>{
  if(req.url==='/contract'){
    let body=''; for await(const chunk of req) body+=chunk;
    backend.push(JSON.parse(body));
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({status:'answer',answer:'Audited excerpt',citations:[{doc:'Audit.pdf',location:'p. 4',excerpt:'Audited excerpt'}]}));
    return;
  }
  const file=path.resolve('dist','.'+new URL(req.url,'http://localhost').pathname);
  if(!file.startsWith(path.resolve('dist')+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  res.setHeader('content-type',({'.js':'application/javascript','.mjs':'application/javascript','.html':'text/html','.css':'text/css'})[path.extname(file)]||'application/octet-stream');
  res.end(fs.readFileSync(file));
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'synoptik-ui-'));
const exe=process.env.CHROME_BIN || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':'google-chrome');
const browser=spawn(exe,['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
let socket;
try {
  const portFile=path.join(profile,'DevToolsActivePort');
  for(let i=0;i<150&&!fs.existsSync(portFile);i++) await delay(100);
  const port=fs.readFileSync(portFile,'utf8').split(/\s/)[0];
  console.log('Browser debugging port',port);
  const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await once(socket,'open',{signal:AbortSignal.timeout(8000)});
  console.log('Browser connected');
  let id=0;
  const pending=new Map();
  socket.onmessage=({data})=>{
    const m=JSON.parse(data);
    if(m.id){const cb=pending.get(m.id);if(!cb)return;pending.delete(m.id);return m.error?cb.reject(Error(m.error.message)):cb.resolve(m.result);}
    if(m.method==='Network.requestWillBeSent') requests.push(m.params.request.url);
    if(m.method==='Runtime.exceptionThrown') exceptions.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
    if(m.method==='Log.entryAdded'&&m.params.entry.source==='security') violations.push(m.params.entry.text);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('CDP timed out: '+method)),process.argv.includes('--ocr') ? 90000 : 10000);pending.set(++id,{resolve:r=>{clearTimeout(timer);resolve(r);},reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const wait=async expr=>{for(let i=0;i<100;i++){if(await evaluate(expr))return;await delay(80);}throw Error('Timed out: '+expr);};
  for(const domain of ['Page','Runtime','Network','Log'])await send(domain+'.enable');
  await send('Page.navigate',{url:origin+'/app.html'});
  await wait("!!document.querySelector('#onboard-next')");
  await evaluate("document.querySelector('[data-act=onboard-skip]').click()");
  await evaluate("import('./assets/app/state.js').then(m=>{m.state.settings.scripted=false;m.save()})");
  await evaluate("document.querySelector('[data-qa=q-price-x5]').click()");
  await wait("!!document.querySelector('.answer-direct')");
  assert.match(await evaluate("document.querySelector('.answer-direct').textContent"),/42[ ,]800/);
  const bullets=await evaluate("[...document.querySelectorAll('.answer-details li')].map(el=>el.textContent.trim())");
  assert.ok(bullets.length && bullets.every(Boolean));assert.equal(new Set(bullets).size,bullets.length);
  fs.mkdirSync('artifacts',{recursive:true});
  const shot=async name=>fs.writeFileSync('artifacts/'+name+'.png',Buffer.from((await send('Page.captureScreenshot')).data,'base64'));
  await shot('live-answer');
  await evaluate("document.querySelector('[data-act=source]').click()");
  assert.equal(await evaluate("document.querySelector('#app').inert"),true);
  const key=async (k,modifiers=0)=>{for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:k,modifiers,windowsVirtualKeyCode:k==='Tab'?9:27});};
  await key('Tab');await key('Escape');
  assert.equal(await evaluate("document.activeElement.dataset.act"),'source');
  await evaluate("document.querySelector('[data-act=clear-thread]').click();document.querySelector('[data-qa=q-diff]').click()");
  await wait("!!document.querySelector('.answer.refused')");
  await shot('live-refusal');
  for(const i of [1,2,0]){
    await evaluate("document.querySelectorAll('.lang-switch button')["+i+"].click()")
    assert.equal(await evaluate('document.documentElement.lang'),['en','ru','kk'][i]);
  }
  /* P0-7: same rendered token pair in both themes, with screenshots. */
  const mutedContrast = () => evaluate(`(() => {
    const root = getComputedStyle(document.documentElement);
    const rgb = value => { let v = value.trim().slice(1); if (v.length === 3) v = v.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16)); };
    const lum = value => { const c = rgb(value).map(v => v / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const a = lum(root.getPropertyValue('--muted')), b = lum(root.getPropertyValue('--paper'));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  })()`);
  assert.ok(await mutedContrast() >= 4.5, 'light muted text must pass AA');
  await evaluate("document.documentElement.dataset.theme='dark'");
  assert.ok(await mutedContrast() >= 4.5, 'dark muted text must pass AA');
  await shot('live-answer-dark');
  await evaluate("document.documentElement.dataset.theme='light'");
  /* P0-8: re-entry guard and the 3-minute auto-end. */
  await evaluate("document.querySelector('[data-act=tour]').click()");
  await wait("!!document.querySelector('.coach')");
  const started = () => evaluate("import('./assets/ui/view-state.js').then(m=>m.view.tourStarted)");
  const startedAt = await started();
  await delay(1200);
  await evaluate("document.querySelector('[data-act=tour]').click()");
  assert.equal(await started(), startedAt, 'a second tour click must not restart the timer');
  assert.ok(await evaluate("!!document.querySelector('.coach')"), 'a second tour click must not close the tour');
  await evaluate("import('./assets/ui/view-state.js').then(m=>{m.view.tourStarted=Date.now()-180000})");
  await wait("!document.querySelector('.coach')");
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true);
  await evaluate("document.querySelector('.menu-btn').click()");await key('Escape');
  assert.equal(await evaluate("document.querySelector('.menu-btn').getAttribute('aria-expanded')"),'false');
  for(const file of ['thermal.pdf','scan.pdf']){
    const data=fs.readFileSync('eval/independent/'+file).toString('base64');
    const result=await evaluate("(async()=>{const p=await import('./assets/app/parsers.js');try{return (await p.parseFile(new File([Uint8Array.from(atob('"+data+"'),c=>c.charCodeAt(0))],'document.pdf'),'pdf')).chunks}catch(e){return e.message}})()");
    if(file==='scan.pdf')assert.equal(result,'pdf-text');else assert.equal(result[0].loc.page,1);
  }
  assert.deepEqual(requests.filter(u=>/^https?:/.test(u)&&!u.startsWith(origin+'/')),[]);
  assert.equal(backend.length,0);
  const remote=await evaluate("(async()=>{const m=await import('./assets/app/state.js');m.state.settings.endpoint=location.origin+'/contract';const a=await import('./assets/app/ask.js');const r=await a.remoteAsk('contract test');return m.citeStr(r.evidence[0].chunk)})()");
  assert.match(remote,/Audit.pdf.*p. 4/);
  assert.deepEqual(Object.keys(backend[0]).sort(),['language','question','threshold']);

  /* P0-9: rendered-UI localization audit in RU and KK. Only app-owned chrome
     is scanned: brand names, filenames, user input, uploads and source
     excerpts are deliberately outside this assertion. */
  const textOf = selector => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(el => [el.textContent, el.getAttribute('aria-label'), el.getAttribute('title'), el.getAttribute('placeholder')].filter(Boolean).join(' ')).join(' ')`);
  const expectText = async (selector, needle, what) => {
    const actual = await textOf(selector);
    assert.ok(actual.includes(needle), `${what}: expected ${JSON.stringify(needle)}, got ${JSON.stringify(actual)}`);
  };
  const ENGLISH_ONLY = [
    'Actions', 'Open the workspace', 'Evidence-first', 'Quick search',
    'Nothing found', 'Blind spots', 'Coverage', 'Settings', 'Library',
    'Language', 'Search', 'Document', 'Status', 'Type', 'Remove', 'Retry', 'Close',
    'Not enough evidence', 'Running OCR', 'The file is empty.',
  ];
  const KEY_LEAK = /\b(?:abst|ans|app|ask|common|cov|doc|err|lang|lib|lp|nav|qs|set|spots|src|stage|st|theme|toast|tour)\.[a-z][a-z0-9.]*/;
  const assertNoEnglish = async (selector, what) => {
    const text = await textOf(selector);
    for (const literal of ENGLISH_ONLY) assert.ok(!text.includes(literal), `${what}: English literal ${JSON.stringify(literal)} still rendered`);
    assert.ok(!KEY_LEAK.test(text), `${what}: raw dictionary key rendered (${text.match(KEY_LEAK)?.[0]})`);
  };
  const LANDING_CHROME = '.site-header, .hero h1, .hero .eyebrow, .hero .lead, .hero-actions, .hero-note, .receipt-head, .receipt-question, .receipt-note, .receipt-foot, .site-footer, .section-head, .feature, [aria-label]';
  const APP_CHROME = '#app .topbar, #app .rail, #app .page-head, #app .page .eyebrow, #app .page .sr, #app .page label, #app .page .badge, #app .page .empty, #app .page .stats, #app .page .table th, #app .page .segmented, #app .page .tabs, #app .page .panel-head, #app kbd, #app [aria-label], #app [title], #toasts .toast span';
  const OVERLAY_CHROME = '#overlays [aria-label], #overlays [title], #overlays kbd, #overlays h2, #overlays h3, #overlays .quick-empty, #overlays .modal-foot button, #overlays .coach .eyebrow, #overlays .coach-actions button';
  const goRoute = async (route, title) => {
    await evaluate(`location.hash=${JSON.stringify('#' + route)}`);
    await wait(`document.querySelector('.topbar-title')?.textContent.includes(${JSON.stringify(title)})`);
  };
  const locales = [['ru', 1, DICTS[1]], ['kk', 2, DICTS[2]]];

  await send('Page.navigate', {url: origin + '/index.html'});
  await wait("!!document.querySelector('.receipt')");
  for (const [code, index, dict] of locales) {
    await evaluate(`document.querySelector('.lang-btn[data-lang="${index}"]').click()`);
    assert.equal(await evaluate('document.documentElement.lang'), code, `${code} landing html lang`);
    await expectText('.hero h1', dict['lp.h1a'], `${code} landing headline`);
    await expectText('.hero h1', dict['lp.h1b'], `${code} landing headline tail`);
    await expectText('.receipt', dict['lp.receipt.title'], `${code} receipt label`);
    await expectText('.receipt-head', dict['ans.evidence'], `${code} receipt index`);
    await expectText('.site-nav a[href="#how"]', dict['lp.nav.how'], `${code} landing nav`);
    await expectText('.header-actions a.btn.accent', dict['lp.cta'], `${code} landing CTA`);
    await expectText('.lang-switch', dict['lang.label'], `${code} landing language label`);
    await assertNoEnglish(LANDING_CHROME, `${code} landing chrome`);
  }

  await send('Page.navigate', {url: origin + '/app.html'});
  await wait("!!document.querySelector('.lang-switch button')");
  await evaluate("document.querySelector('[data-act=onboard-skip]')?.click()");
  for (const [code, index, dict] of locales) {
    await evaluate(`document.querySelector('.lang-switch button[data-i="${index}"]').click()`);
    assert.equal(await evaluate('document.documentElement.lang'), code, `${code} workspace html lang`);
    await expectText('#workspace-nav', dict['nav.main'], `${code} rail label`);
    await expectText('.menu-btn', dict['nav.menu'], `${code} menu label`);
    await expectText('.search-btn', dict['common.search'], `${code} search label`);
    await expectText('.search-btn kbd', dict['shortcut.search.win'], `${code} search shortcut`);
    await expectText('.lang-switch', dict['lang.label'], `${code} language label`);
    for (const [route, navKey, pageKey] of [
      ['/ask', 'nav.ask', 'ask.title'],
      ['/library', 'nav.library', 'lib.title'],
      ['/spots', 'nav.spots', 'spots.title'],
      ['/coverage', 'nav.coverage', 'cov.title'],
      ['/settings', 'nav.settings', 'set.title'],
    ]) {
      await goRoute(route, dict[navKey]);
      await expectText('.topbar-title', dict[navKey], `${code} ${route} title`);
      await expectText(`.rail-link[href="#${route}"]`, dict[navKey], `${code} ${route} rail`);
      await expectText('.page h1', dict[pageKey], `${code} ${route} heading`);
      await assertNoEnglish(APP_CHROME, `${code} ${route} chrome`);
      if (route === '/library') {
        await expectText('#dropzone', dict['lib.drop'], `${code} library dropzone label`);
        await expectText('label[for="library-search"]', dict['lib.search'], `${code} library search label`);
        await expectText('.page .segmented[role="group"]', dict['lib.type'], `${code} library type group`);
      }
      if (route === '/spots') await expectText('.tabs', dict['spots.title'], `${code} spots tabs label`);
      if (route === '/coverage') await expectText('svg.chart', dict['cov.chart'], `${code} coverage chart label`);
      if (route === '/settings') {
        await expectText('.panel .segmented[role="group"]', dict['set.lang'], `${code} settings language group`);
        await expectText('button[data-act="lang"][data-i="0"]', dict['lang.name.en'], `${code} language endonym`);
      }
    }

    await evaluate("document.querySelector('.search-btn').click()");
    await wait("!!document.querySelector('#quick-input')");
    await expectText('.modal.quick', dict['qs.btn'], `${code} quick dialog label`);
    await expectText('#quick-input', dict['qs.ph'], `${code} quick input placeholder`);
    await expectText('#quick-results', dict['qs.btn'], `${code} quick listbox label`);
    await expectText('.modal.quick kbd', dict['shortcut.escape'], `${code} quick escape hint`);
    await evaluate("document.querySelector('#quick-input').value='zzz-no-such-term';document.querySelector('#quick-input').dispatchEvent(new Event('input',{bubbles:true}))");
    await wait("!!document.querySelector('.quick-item')");
    await expectText('.quick-group', dict['qs.ask'], `${code} quick ask group`);
    await assertNoEnglish(OVERLAY_CHROME, `${code} quick dialog chrome`);
    await key('Escape');
    await wait("!document.querySelector('#quick-input')");

    await evaluate("document.querySelector('[data-act=reset]').click()");
    await wait("!!document.querySelector('[role=alertdialog]')");
    await expectText('#confirm-title', dict['reset.title'], `${code} reset dialog`);
    await expectText('[role=alertdialog] [data-act=close-confirm]', dict['common.cancel'], `${code} reset cancel`);
    await assertNoEnglish(OVERLAY_CHROME, `${code} reset dialog chrome`);
    await evaluate("document.querySelector('[role=alertdialog] [data-act=close-confirm]').click()");
    await wait("!document.querySelector('[role=alertdialog]')");

    await evaluate("document.querySelector('[data-act=tour]').click()");
    await wait("!!document.querySelector('.coach')");
    await expectText('.coach', dict['tour.clock'], `${code} tour label`);
    await expectText('#tour-next', dict['common.next'], `${code} tour next`);
    await assertNoEnglish(OVERLAY_CHROME, `${code} tour chrome`);
    await evaluate("document.querySelector('[data-act=tour-end]').click()");
    await wait("!document.querySelector('.coach')");

    await goRoute('/ask', dict['nav.ask']);
    await evaluate("document.querySelector('[data-act=clear-thread]')?.click();document.querySelector('[data-qa=q-diff]').click()");
    await wait("!!document.querySelector('.answer.refused')");
    await expectText('.answer.refused .badge.warn', dict['abst.badge'], `${code} refusal badge`);
    await expectText('.answer.refused .answer-direct', dict['abst.title'], `${code} refusal title`);
    await evaluate("document.querySelector('[data-act=clear-thread]')?.click();document.querySelector('[data-qa=q-price-x5]').click()");
    await wait("!!document.querySelector('.cite')");
    await evaluate("document.querySelector('.cite').click()");
    await wait("!!document.querySelector('aside.drawer')");
    await expectText('aside.drawer', dict['src.title'], `${code} source drawer label`);
    await expectText('aside.drawer [aria-label]', dict['common.close'], `${code} drawer close label`);
    await assertNoEnglish(OVERLAY_CHROME, `${code} source drawer chrome`);
    await key('Escape');
    await wait("!document.querySelector('aside.drawer')");

    await evaluate(`(async()=>{const m=await import('./assets/app/state.js');m.state.settings.useDemo=false;m.state.uploads=[];m.state.history=[];m.state.gaps=[];m.state.storageWarning=false;m.save();m.hooks.refresh()})()`);
    await goRoute('/ask', dict['nav.ask']);
    await expectText('.empty h3', dict['ask.empty.title'], `${code} ask empty`);
    await expectText('.empty p', dict['ask.empty.sub'], `${code} ask empty sub`);
    await goRoute('/library', dict['nav.library']);
    await expectText('#library-body .empty h3', dict['lib.empty'], `${code} library empty`);
    await expectText('#library-body .empty p', dict['lib.empty.sub'], `${code} library empty sub`);
    await goRoute('/spots', dict['nav.spots']);
    await expectText('#spots-panel .empty h3', dict['spots.empty'], `${code} spots empty`);
    await goRoute('/coverage', dict['nav.coverage']);
    await expectText('.panel.flush .empty h3', dict['cov.empty'], `${code} coverage empty`);
    await assertNoEnglish(APP_CHROME, `${code} empty states`);

    await evaluate(`(async()=>{const m=await import('./assets/app/state.js');m.state.uploads=[{id:'seed-failed',name:'seed.txt',type:'txt',size:0,ts:Date.now(),status:'failed',error:'interrupted',chunks:[]}];m.save();m.hooks.refresh()})()`);
    await goRoute('/library', dict['nav.library']);
    await expectText('#library-body .error-text', dict['err.interrupted'], `${code} upload error`);
    await expectText('button[data-act=retry]', dict['common.retry'], `${code} retry label`);
    await assertNoEnglish(APP_CHROME, `${code} error state`);

    await evaluate(`(async()=>{const m=await import('./assets/app/state.js');m.state.storageWarning=true;m.save();m.hooks.refresh()})()`);
    await expectText('.storage-warning', dict['toast.storage'], `${code} storage warning`);
    await assertNoEnglish(APP_CHROME, `${code} storage warning chrome`);

    await evaluate(`(async()=>{const m=await import('./assets/app/state.js');m.state.settings.useDemo=true;m.state.settings.endpoint='';m.state.uploads=[];m.state.history=[];m.state.gaps=[];m.state.storageWarning=false;m.state.lang=0;m.save();location.hash='#/ask';m.hooks.refresh()})()`);
  }
  assert.equal(await evaluate('document.documentElement.lang'), 'en', 'locale audit restores EN');

  if (process.argv.includes('--ocr')) {
    const data=fs.readFileSync('eval/independent/scan.pdf').toString('base64');
    const result=await evaluate("(async()=>{const m=await import('./assets/ai/local.js');return m.AI.ocrPDF(Uint8Array.from(atob('"+data+"'),c=>c.charCodeAt(0)).buffer)})()");
    assert.match(result.texts.join(' '),/density/i);
  }
  assert.deepEqual(exceptions,[]);assert.deepEqual(violations,[]);
  console.log('Browser passed: live answer, refusal, PDF, citations, contrast, tour, focus, mobile, network contract, RU/KK rendered localization (landing, all screens, dialogs, empty and error states).');
} catch(error){console.error(error);throw error;} finally {socket?.close();browser.kill();server.closeAllConnections();server.close();try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200});}catch{}}
