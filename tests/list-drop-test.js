const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files');const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1400,height:1000},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,160))});p.on('dialog',d=>d.accept());
await p.goto('file:///home/user/marcom-crm/Konex.html');await sleep(600);await p.click('[data-lk-role=admin]');await p.fill('#lkPw','adminpass1');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass1');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(4000);
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(12000);
await p.evaluate(()=>{setLS('me-name','Test');goView('lists')});await sleep(900);
// glisser-déposer d'un Excel sur la page
const f=fs.readdirSync(DIR).filter(x=>/xlsx$/.test(x))[0];
const b64=fs.readFileSync(path.join(DIR,f)).toString('base64');
await p.evaluate(async([n,b64])=>{const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));const file=new File([bin],n);
  const dt=new DataTransfer();dt.items.add(file);
  document.querySelector('#lgStart').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));},[f,b64]);
await sleep(2500);
console.log('fenêtre ouverte :',await p.locator('#kxModal').isVisible(),'| onglet actif :',await p.locator('#kxModal [data-kp].on').innerText());
console.log('résumé :',(await p.locator('#kpSum').innerText()).replace(/\n/g,' | ').slice(0,180));
console.log('sélection :',(await p.locator('.kp-chips b').innerText().catch(()=>'-')));
await p.click('#kxModal [type=submit]');await sleep(1200);
console.log('liste après dépôt :',await p.locator('.lg2-cnt').innerText(),'| lignes:',await p.locator('.lb-t tbody tr').count());
await p.screenshot({path:path.join(__dirname,'test-data/lg2_drop.png'),fullPage:true});
// enregistrer puis recharger
await p.evaluate(()=>{LUI.saveOpen=true;render()});await sleep(300);
await p.fill('#lbName','Liste collée');await p.evaluate(()=>lbSave());await sleep(600);
await p.evaluate(()=>{LQ=defaultLQ();LUI.add=[];render()});await sleep(400);
console.log('après remise à zéro :',await p.locator('.lg2-none').count()?'vide':'non vide');
await p.evaluate(()=>lbLoad(LISTS[LISTS.length-1].id));await sleep(700);
console.log('liste rechargée :',await p.locator('.lg2-cnt').innerText(),'| lignes:',await p.locator('.lb-t tbody tr').count());
console.log('ERR',[...new Set(errs)].slice(0,6));await b.close()})();
