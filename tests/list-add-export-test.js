const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files');const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1400,height:950},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))});p.on('dialog',d=>d.accept());
await p.goto('file:///home/user/marcom-crm/Konex.html');await sleep(600);await p.click('[data-lk-role=admin]');await sleep(400);await p.fill('#lkPw','adminpass2026');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass2026');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(4000);
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(12000);
await p.evaluate(()=>{try{delete window.showSaveFilePicker}catch(_){}setLS('me-name','Test Admin');goView('lists')});await sleep(800);await p.click('#addBtn');await sleep(500);
console.log('people',await p.evaluate(()=>PEOPLE.length),'res',await p.evaluate(()=>listResults([]).length));
// 1. ajout manuel : recherche
await p.click('[data-x="lb-addc"]');await sleep(400);
const who=await p.evaluate(()=>PEOPLE.find(x=>!x.internal&&x.email).full);
await p.fill('#kpQ',who.split(' ')[0]);await sleep(400);
console.log('résultats recherche',await p.locator('.kp-row').count());
await p.locator('.kp-row').first().click();await sleep(200);
// 2. collage de noms + inconnus
await p.click('[data-kp="p"]');await sleep(200);
const names=await p.evaluate(()=>PEOPLE.filter(x=>!x.internal).slice(3,6).map(x=>x.full));
await p.fill('#kpT',names.join('\n')+'\nPersonne Inexistante\nnouveau.contact@exemple.be');
await p.click('#kpTb');await sleep(500);
console.log('résumé collage',(await p.locator('#kpSum').innerText()).replace(/\n/g,' | '));
console.log('sélection',(await p.locator('.kp-chips').innerText()).split('\n')[0]);
await p.click('#kpCr');await sleep(1500);
console.log('candidats',await p.locator('.kp-cand').count());if(await p.locator('.kp-cand').count())await p.locator('.kp-cand').first().click();await sleep(200);console.log('après création',(await p.locator('.kp-chips').innerText()).split('\n')[0]);
await p.click('#kxModal [type=submit]');await sleep(1200);
console.log('LQ.add',await p.evaluate(()=>(LQ.add||[]).length),'lignes marquées',await p.locator('tr.lb-manual').count(),'bandeau',(await p.locator('.lb-addbar').innerText().catch(()=>'-')).replace(/\n/g,' '));
// 3. la liste enregistrée garde les ajouts
console.log('dbg',await p.evaluate(()=>[view,!!document.querySelector('[data-lb-name]'),!!document.querySelector('#kxModal:not([hidden])'),grid.innerHTML.length]));await p.evaluate(()=>{LUI.name='Liste test'});await p.evaluate(()=>lbSave());await sleep(500);
await p.evaluate(()=>{LQ=defaultLQ();render()});await sleep(300);
await p.evaluate(()=>lbLoad(LISTS[LISTS.length-1].id));await sleep(600);
console.log('après rechargement LQ.add',await p.evaluate(()=>(LQ.add||[]).length),'dans les résultats',await p.evaluate(()=>listResults([]).filter(r=>r.manual).length));
// 4. export : fenêtre des colonnes
await p.click('[data-lb-export]');await sleep(500);
console.log('colonnes de base',await p.locator('.xc-base span').allTextContents());
console.log('à ajouter',(await p.locator('.xc-more label').allTextContents()).slice(0,8).join(' / '),'…',await p.locator('.xc-more label').count());
await p.locator('.xc-more input[value="status"]').count().then(async n=>{if(n)await p.locator('.xc-more input[value="status"]').check()});
await p.locator('.xc-more input[value="phone"]').check();
const [dl]=await Promise.all([p.waitForEvent('download',{timeout:20000}).catch(()=>null),p.click('#kxModal [type=submit]')]);
let f=null;if(dl){f=path.join(__dirname,'test-data/exp_list.xlsx');await dl.saveAs(f);console.log('export',dl.suggestedFilename(),fs.statSync(f).size)}else console.log('PAS DE TELECHARGEMENT');
console.log('ERR',[...new Set(errs)].slice(0,8));await b.close()})();
