const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files');const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1400,height:950},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))});p.on('dialog',d=>d.accept());
await p.goto('file:///home/user/marcom-crm/Konex.html');await sleep(600);await p.click('[data-lk-role=admin]');await sleep(400);await p.fill('#lkPw','adminpass2026');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass2026');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(4000);
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(12000);
await p.evaluate(()=>{try{delete window.showSaveFilePicker}catch(_){}setLS('me-name','Test Admin')});
// événement à venir + liste d'invités
await p.evaluate(()=>{const P=plNew({name:'Forum Test 2027',date:'2027-06-10',lieu:'Bruxelles',type:'Conférence'},[]);saveVault();rebuild();openFiche('event',plEvId(P))});await sleep(900);
const P=await p.evaluate(()=>Object.values(PLANS)[0].meta.id);
await p.evaluate(id=>plAddModal(PLANS[id]),P);await sleep(900);
console.log('sources',await p.locator('#kxModal [data-src]').allTextContents());
// recherche rapide (liste déroulante remplie à la frappe)
const t0=Date.now();const typed=await p.evaluate(async()=>{const i=document.querySelector('#kxGs');i.value=PEOPLE.find(x=>!x.internal).nom;i.dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,300));const d=document.querySelector('#kxGsL');return d?d.children.length:-1});
console.log('options après frappe',typed,'en',Date.now()-t0-300,'ms','find',await p.evaluate(()=>kxFind(PEOPLE.find(x=>!x.internal).nom,12).length),'wired',await p.evaluate(()=>{const i=document.querySelector('#kxGs');return i?i.getAttribute('list')+'|'+!!document.querySelector('#kxGsL'):'no input'}));
// collage de NOMS (pas seulement des e-mails)
await p.click('#kxModal [data-src="p"]');await sleep(200);
const names=await p.evaluate(()=>PEOPLE.filter(x=>!x.internal&&x.email).slice(0,4).map(x=>x.full));
await p.fill('#kxGp',names.join('\n')+'\ninconnu.test@exemple.be');
await p.click('#kxModal [data-kxa="p"]');await sleep(1200);
console.log('invités après collage',await p.evaluate(id=>plGuests(PLANS[id]).length,P));
// export des participants d'un événement passé → 9 colonnes
await p.click('#kxModal [data-kx-x]').catch(()=>{});await sleep(300);await p.evaluate(()=>{closeDrawer();const s=EVSTATS.filter(x=>x.ins>5)[0];openFiche('event',s.e.id)});await sleep(700);
const tabs=await p.locator('#drawer .ev-tabs button, #drawer [role=tab]').count();if(tabs>1)await p.locator('#drawer .ev-tabs button, #drawer [role=tab]').nth(1).click();await sleep(400);
await p.click('[data-cfb-exp]');await sleep(600);
console.log('colonnes de base', (await p.locator('.xc-base span').allTextContents()).join(' | '));
console.log('extras événement', (await p.locator('.xc-more label').allTextContents()).filter(x=>/vénement|Statut|Date/.test(x)).join(' | '));
await p.locator('.xc-more input[value="status"]').check();
const [dl]=await Promise.all([p.waitForEvent('download',{timeout:20000}).catch(()=>null),p.click('#kxModal [type=submit]')]);
if(dl){const f=path.join(__dirname,'test-data/exp_parts.xlsx');await dl.saveAs(f);console.log('export',dl.suggestedFilename(),fs.statSync(f).size)}else console.log('PAS DE TELECHARGEMENT');
console.log('ERR',[...new Set(errs)].slice(0,8));await b.close()})();
