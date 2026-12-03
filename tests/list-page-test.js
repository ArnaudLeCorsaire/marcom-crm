const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files');const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1400,height:1000},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,160))});p.on('dialog',d=>d.accept());
await p.goto('file:///home/user/marcom-crm/Konex.html');await sleep(600);await p.click('[data-lk-role=admin]');await p.fill('#lkPw','adminpass1');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass1');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(4000);
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(12000);
await p.evaluate(()=>{try{delete window.showSaveFilePicker}catch(_){}setLS('me-name','Test');goView('lists')});await sleep(900);
console.log('1. départ vide :',(await p.locator('.lg2-none').innerText()).replace(/\n/g,' | '),'| base:',await p.locator('.lg2-base').innerText());
// filtre
await p.click('[data-x="lg2-filter"]');await sleep(400);
console.log('2. feuille de filtres :',await p.locator('.lg2-sheet .lg-q').count(),'critères');
await p.locator('.lg2-sheet .lg-q[data-k="kind"] .lg-qh').click();await sleep(400);
await p.locator('.lg2-sheet [data-x="lg-kind"][data-v="ext"]').click().catch(async()=>{await p.locator('.lg2-sheet .lg-qb button').first().click()});await sleep(500);
console.log('3. après critère :',await p.locator('.lg2-chip').allTextContents(),'| compte:',await p.locator('.lg2-cnt').innerText(),'| lignes:',await p.locator('.lb-t tbody tr').count());
console.log('4. colonnes :',await p.locator('.lb-t thead th').allTextContents());
await p.keyboard.press('Escape');await sleep(400);
console.log('5. feuille fermée :',await p.locator('.lg2-sheet').count());
const acts=await p.locator('.lb-acts > *').count();
console.log('6. actions visibles :',(await p.locator('.lb-acts > button').allTextContents()).map(x=>x.trim()),'| menu:',await p.locator('.lg2-menu').count());
await p.click('[data-x="lg2-menu"]');await sleep(300);
console.log('   menu :',(await p.locator('.lg2-mitems button').allTextContents()).map(x=>x.trim()));
// retirer le critère
await p.click('.lg2-chip');await sleep(500);
console.log('7. critère retiré → vide :',await p.locator('.lg2-none').count());
// ajout manuel
await p.click('[data-x="lb-addc"]');await sleep(400);
await p.fill('#kpQ',await p.evaluate(()=>PEOPLE.find(x=>!x.internal).nom));await sleep(400);
await p.locator('.kp-row').first().click();await p.click('#kxModal [type=submit]');await sleep(800);
console.log('   1ère ligne :',(await p.locator('.lb-t tbody tr').first().innerText()).replace(/\n/g,' | '));console.log('8. après ajout :',await p.locator('.lg2-cnt').innerText(),'| lignes:',await p.locator('.lb-t tbody tr').count(),'| bandeau haut:',(await p.locator('.lg2-start').innerText()).replace(/\n/g,' '));
await p.screenshot({path:path.join(__dirname,'test-data/lg2_filled.png'),fullPage:true});
console.log('hauteur',await p.evaluate(()=>document.body.scrollHeight));
console.log('ERR',[...new Set(errs)].slice(0,6));await b.close()})();
