const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files');const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1400,height:1000},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,160))});p.on('dialog',d=>d.accept());
await p.goto('file:///home/user/marcom-crm/Konex.html');await sleep(600);await p.click('[data-lk-role=admin]');await sleep(400);await p.fill('#lkPw','adminpass2026');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass2026');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(4000);
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(12000);
await p.evaluate(()=>{try{delete window.showSaveFilePicker}catch(_){}setLS('me-name','Test');goView('lists')});await sleep(900);await p.click('#addBtn');await sleep(500);
console.log('1. encadré « Il manque quelqu’un ? » :',(await p.locator('.lg-start').innerText()).replace(/\n/g,' | '));
console.log('2. étape 2 (Votre liste) :',(await p.locator('.lg-none').innerText()).replace(/\n/g,' | '));
console.log('3. étapes :',await p.locator('.lg-s').count(),'| cartes critères :',await p.locator('.lg-q').count());
const nSteps=await p.locator('.lg-s').count(),noWho=await p.evaluate(()=>!document.querySelector('#lgPage [data-lb-mode]')&&!/Qui voulez-vous|Des CMO/.test(document.querySelector('#lgPage').innerText));
console.log('   question « contacts ou CMO » absente :',noWho);
// une ancienne liste enregistrée en mode « CMO » se rouvre comme une liste de contacts
const oldOk=await p.evaluate(async()=>{const keep=LQ;LQ={...defaultLQ(),mode:'cmos',kind:'ext'};render();await new Promise(r=>setTimeout(r,400));
  const ok=LQ.mode==='clients'&&document.querySelectorAll('.lb-t tbody tr[data-open="person"]').length>0&&!document.querySelector('.lb-t tbody tr[data-open="cmo"]');LQ=keep;render();return ok});
console.log('   ancienne liste « CMO » rouverte en contacts :',oldOk);
// ajout manuel
await p.click('[data-x="lb-addc"]');await sleep(400);
await p.fill('#kpQ',await p.evaluate(()=>PEOPLE.find(x=>!x.internal).nom));await sleep(400);
await p.locator('.kp-row').first().click();await p.click('#kxModal [type=submit]');await sleep(900);
console.log('4. après 1 ajout :',await p.locator('.lb-t tbody tr').count(),'ligne(s) |',await p.locator('#lbRes .lb-bar b').first().innerText());
// critère
await p.locator('.lg-q[data-k="kind"] .lg-qh').click();await sleep(600);
console.log('5. après critère :',await p.locator('.lb-t tbody tr').count(),'lignes |',await p.locator('#lbRes .lb-bar b').first().innerText());
// dépôt Excel
await p.evaluate(()=>{LQ=defaultLQ();LUI.add=[];render()});await sleep(400);
const f=fs.readdirSync(DIR).filter(x=>/xlsx$/.test(x))[0];
await p.evaluate(async([n,b64])=>{const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const dt=new DataTransfer();dt.items.add(new File([bin],n));
  document.querySelector('#lgStart').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}))},[f,fs.readFileSync(path.join(DIR,f)).toString('base64')]);
await sleep(2500);
console.log('6. dépôt Excel :',(await p.locator('#kpSum').innerText()).replace(/\n/g,' | ').slice(0,90));
await p.click('#kxModal [type=submit]');await sleep(1000);
console.log('   liste :',await p.locator('.lb-t tbody tr').count(),'lignes');
await p.screenshot({path:path.join(__dirname,'test-data/lg3.png'),fullPage:true});
console.log('hauteur',await p.evaluate(()=>document.body.scrollHeight),'| ERR',[...new Set(errs)].slice(0,5));const ok=nSteps===2&&noWho&&oldOk&&!errs.length;console.log(ok?'OK':'ÉCHEC');await b.close();process.exit(ok?0:1)})();
