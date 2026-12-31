// Arno guidé : questions à trous, pastilles modifiables, suggestions pendant la frappe, questions proches, rebonds.
// Vérifie aussi que « de » n'est plus pris pour le code pays « DE ». Données fictives (tests/gen-test-data.py).
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files');
const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1366,height:768}});const p=await ctx.newPage();
const errs=[],res=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('dialog',d=>d.accept());
const ok=(n,v,x)=>{res.push(!!v);console.log(v?'ok ':'KO ',n,x===undefined?'':JSON.stringify(x))};
await p.goto('file://'+path.join(__dirname,'..','Konex.html'));await sleep(600);await p.click('[data-lk-role=admin]');await sleep(400);await p.fill('#lkPw','adminpass2026');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass2026');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(2500);
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(9000);
await F().evaluate(()=>{(S.files||[]).forEach(f=>{if(f.adm==='q'||f.adm==='pending')f.adm='low'});compute()}).catch(()=>{});await sleep(7000);
/* une entité pour deux CMO, pour la question « taux de présence d'une entité » */
await p.evaluate(()=>{const L=CMOS.filter(c=>c.regs.length).slice(0,2);L.forEach(c=>{CMOMETA[c.key]={...(CMOMETA[c.key]||{}),team:'CIB Benelux'}});saveVault();rebuild();goView('people')});await sleep(800);
await p.evaluate(()=>{ARNO.fast=true;arnoShow(true);arnoToggle(true)});await sleep(800);
const bubbles=()=>p.evaluate(()=>[...document.querySelectorAll('#arBody .ar-row.bot .ar-msg')].map(x=>x.innerText));
const lastAns=async()=>{await sleep(500);return p.evaluate(()=>{const m=[...document.querySelectorAll('#arBody .ar-row.bot')];const a=m.reverse().find(r=>r.querySelector('.ag-pills'));return a?{txt:a.innerText,pills:[...a.querySelectorAll('.ag-pill')].map(x=>x.innerText)}:null})};
/* 1. accueil : les 6 questions à compléter */
const chips=await p.evaluate(()=>[...document.querySelectorAll('#arBody .ar-chip')].map(x=>x.textContent));
ok('accueil : 6 questions à compléter',chips.filter(c=>/\[/.test(c)).length===6,chips);
/* 2. « Qui de [entreprise] était présent à [événement] ? » au clavier */
const pick=await p.evaluate(()=>{const s=TOPS.filter(s=>s.pres>5).sort((a,b)=>(b.e.date||'').localeCompare(a.e.date||''))[0];const r=s.regs.find(r=>r.present&&r.p.coId&&!r.p.internal);const c=CMAP[r.p.coId];
  return{ev:agEvLabel(s),evId:s.e.id,co:c.name,coId:c.id,n:s.regs.filter(x=>x.present&&x.p.coId===c.id&&!x.p.archived).length}});
await p.locator('#arBody .ar-chip').nth(0).click();await sleep(400);
await p.keyboard.type(pick.co.slice(0,6));await sleep(300);
const o1=await p.evaluate(()=>[...document.querySelectorAll('.ag-opts .ag-o b')].map(x=>x.textContent));ok('liste filtrée en tapant',o1.includes(pick.co),o1.slice(0,4));
const i1=o1.indexOf(pick.co);for(let i=0;i<i1;i++)await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await sleep(300);
await p.keyboard.type(pick.ev.slice(0,8));await sleep(300);
const o2=await p.evaluate(()=>[...document.querySelectorAll('.ag-opts .ag-o b')].map(x=>x.textContent));const i2=o2.indexOf(pick.ev);
await p.locator('.ag-opts .ag-o').nth(Math.max(0,i2)).click();await sleep(200);await p.locator('[data-ara^="aggo:"]').last().click();
let A=await lastAns();ok('réponse avec pastilles',A&&A.pills.length===2&&A.pills.some(x=>x.includes(pick.co)),A&&A.pills);
const n1=+((A.txt.match(/(\d+) personnes?/)||[])[1]||(/1 personne/.test(A.txt)?1:0));ok('bon nombre de présents',n1===pick.n,{arno:n1,attendu:pick.n,txt:A.txt.slice(0,160)});
/* 3. pastille : changer l'événement en un clic */
const other=await p.evaluate(id=>{const s=TOPS.filter(s=>s.e.id!==id&&s.pres>0).sort((a,b)=>(b.e.date||'').localeCompare(a.e.date||''))[0];return agEvLabel(s)},pick.evId);
await p.locator('#arBody .ag-pill button[data-ara*=":ev"]').last().click();await sleep(400);
const o3=await p.evaluate(()=>[...document.querySelectorAll('.ag-opts .ag-o b')].map(x=>x.textContent));
await p.locator('.ag-opts .ag-o').nth(Math.max(0,o3.indexOf(other))).click();A=await lastAns();
ok('pastille modifiée : nouvelle réponse',A&&A.pills.some(x=>x.includes(other)),A&&A.pills);
/* 4. rebond « Voir les absents » */
await p.locator('#arBody .ar-chip',{hasText:/absents/}).last().click();A=await lastAns();ok('rebond : absents',A&&/pas venue|absent/i.test(A.txt),A&&A.txt.slice(0,120));
/* aide : remplir une question guidée directement (comme un clic) */
const ask=async(tid,v,st)=>{await p.evaluate(([tid,v,st])=>{const key=agNew(tid,v,st);agGo(key)},[tid,v,st]);return lastAns()};
/* 5. Combien d'invités */
A=await ask('count',{ev:{id:pick.evId,label:pick.ev}});const inv=await p.evaluate(id=>EMAP[id].regs.length,pick.evId);
ok('combien d’invités',A&&new RegExp('\\b'+inv+'\\b').test(A.txt.replace(/\s/g,' ')),{inv,txt:A&&A.txt.slice(0,140)});
/* 6. Taux de présence : entreprise, entité, pays */
const rates=await p.evaluate(()=>{const y=yearOf(TOPS.filter(s=>s.pres).sort((a,b)=>(b.e.date||'').localeCompare(a.e.date||''))[0].e);
  const ent=ENTS.find(e=>e.name==='CIB Benelux'),cty=agCountries()[0];
  const regs=TOPS.filter(s=>yearOf(s.e)===y).flatMap(s=>s.regs).filter(r=>!r.p.archived);
  const R=f=>{const L=regs.filter(f);return L.length?Math.round(L.filter(r=>r.present).length/L.length*100):0};
  return{y,ent:ent&&ent.name,cty,re:R(r=>agRegEnts(r).includes('CIB Benelux')),rc:R(r=>r.p.cref&&(r.p.cref.covCountry===cty||r.p.cref.cmCountry===cty))}});
A=await ask('rate',{scope:{id:'ent:CIB Benelux',label:'CIB Benelux',kind:'ent'},year:{id:rates.y,label:rates.y}});ok('taux : entité',A&&A.txt.includes(rates.re+' %'),{att:rates.re,txt:A&&A.txt.slice(0,120)});
A=await ask('rate',{scope:{id:'ctry:'+rates.cty,label:rates.cty,kind:'ctry'},year:{id:rates.y,label:rates.y}});ok('taux : pays',A&&A.txt.includes(rates.rc+' %'),{att:rates.rc,txt:A&&A.txt.slice(0,120)});
await p.locator('#arBody .ag-rm').last().click();A=await lastAns();ok('pastille retirée : toutes les années',A&&A.pills.some(x=>/toutes les années/.test(x)),A&&A.pills);
/* 7. Historique */
const pe=await p.evaluate(()=>{const x=PEOPLE.filter(p=>p.pres>2)[0];return{id:x.id,label:x.full}});A=await ask('hist',{pe});ok('historique',A&&A.txt.includes(pe.label)&&/présent|Présent/.test(A.txt),A&&A.txt.slice(0,120));
/* 8. Clients d'un CMO jamais invités à un événement */
const nv=await p.evaluate(id=>{const c=CMOS.filter(c=>c.people.length>5)[0],s=EMAP[id];const n=c.people.filter(p=>!p.archived&&!s.regs.some(r=>r.p===p)).length;return{id:c.id,label:c.name,n}},pick.evId);
A=await ask('never',{cm:{id:nv.id,label:nv.label},ev:{id:pick.evId,label:pick.ev}});const n8=+((A.txt.match(/(\d+) personnes?/)||[])[1]||0);
ok('clients du CMO jamais invités',n8===nv.n,{arno:n8,attendu:nv.n});
/* 9. Nationalité / région des participants */
A=await ask('geo',{geo:{id:'ctry',label:'nationalité'},ev:{id:pick.evId,label:pick.ev}});
const g=await p.evaluate(()=>{const m=[...document.querySelectorAll('#arBody .ag-bars')].pop();return[...m.querySelectorAll('li b')].reduce((a,x)=>a+ +x.textContent,0)});
const pres=await p.evaluate(id=>EMAP[id].regs.filter(r=>r.present).length,pick.evId);ok('nationalité des participants : total = présents',g===pres,{g,pres});
A=await ask('geo',{geo:{id:'reg',label:'région'},ev:{id:pick.evId,label:pick.ev}});ok('région des participants',A&&/Région/.test(A.txt),A&&A.txt.slice(0,100));
/* 10. Suggestions pendant la frappe */
await p.fill('#arIn','');await p.locator('#arIn').pressSequentially('taux de presence '+pick.co,{delay:5});await sleep(500);
const sg=await p.evaluate(()=>[...document.querySelectorAll('#agSug .ag-sug-i')].map(x=>x.textContent));ok('suggestions pendant la frappe',sg.some(x=>x.includes('Taux de présence de '+pick.co)),sg);
await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter');await sleep(700);
const hasForm=await p.evaluate(()=>!!document.querySelector('#arBody .ag-form'));A=await lastAns();ok('suggestion choisie au clavier',hasForm||(A&&/Taux|%/.test(A.txt)));
await p.evaluate(()=>{document.querySelectorAll('[data-ara^="agx:"]').forEach(b=>b.click())});
await p.fill('#arIn','');await p.locator('#arIn').pressSequentially('nationalit',{delay:5});await sleep(400);
const sg2=await p.evaluate(()=>[...document.querySelectorAll('#agSug .ag-sug-i')].map(x=>x.textContent));ok('mot partiel → question nationalité',sg2.some(x=>/nationalité/.test(x)),sg2);
await p.fill('#arIn','');await sleep(200);
/* 11. Question incomprise : les 3 questions les plus proches */
const r11=await p.evaluate(()=>{ARNO.last=null;const o=arnoBrain('zorglub quantique bidule');return o.map(m=>String(m.html)+(m.chips?' ['+m.chips.map(c=>c[0]).join('|')+']':'')).join(' ¦ ')});
ok('incompris → questions proches',/plus proches/.test(r11)&&(r11.match(/\|/g)||[]).length>=3,r11.slice(0,200));
/* 12. « de » n'est plus le code pays DE */
const r12=await p.evaluate(ev=>{REFDATA.rows[0].cmCountry='DE';REFDATA.rows[1].covCountry='ES';rebuild();const a=askParse('Combien de participants à « '+ev+' » ?').ctry,b=askParse('Qui es venu de chez nous ?').ctry,c=askParse('Clients en DE').ctry,d=askParse('clients en Allemagne').ctry;return{a,b,c,d}},pick.ev);
ok('« de » / « es » ignorés, « DE » et « Allemagne » compris',!r12.a&&!r12.b&&r12.c==='DE'&&r12.d==='DE',r12);
const all=res.every(Boolean)&&!errs.length;console.log(all?'OK':'ÉCHEC','ERR',errs);await b.close();process.exit(all?0:1)})();
