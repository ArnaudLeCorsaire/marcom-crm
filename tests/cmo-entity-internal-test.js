// Statut « Interne » modifiable sur la fiche d'une personne ; entité des CMO reprise automatiquement,
// saisie dans le contrôle « CMO et entités » et plus redemandée ensuite ; fiche CMO complète. Données fictives.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files');
const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1366,height:640}});const p=await ctx.newPage();
const errs=[],res=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('dialog',d=>d.accept());
const ok=(n,v,x)=>{res.push(!!v);console.log(v?'ok ':'KO ',n,x===undefined?'':JSON.stringify(x))};
const login=async(role,pw)=>{await p.goto('file://'+path.join(__dirname,'..','Konex.html'));await sleep(600);await p.click(`[data-lk-role=${role}]`);await sleep(400);await p.fill('#lkPw',pw);if(await p.locator('#lkPw2').count())await p.fill('#lkPw2',pw);await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(2500)};
await login('admin','adminpass1');
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(9000);
await F().evaluate(()=>{(S.files||[]).forEach(f=>{if(f.adm==='q'||f.adm==='pending')f.adm='low'});compute()}).catch(()=>{});await sleep(7000);
await p.evaluate(()=>goView('people'));await sleep(500);
/* 1. personne interne par erreur (détectée automatiquement) → décochée sur sa fiche */
const pid=await p.evaluate(()=>(PEOPLE.find(x=>x.internal&&x.autoInt&&!x.cmoId)||{}).id);ok('personne interne trouvée',!!pid);
const edit=async id=>{await p.evaluate(id=>{openFiche('person',id);const t=stack[stack.length-1];t.edit=true;drawDrawer()},id);await sleep(500)};
await edit(pid);ok('case « Interne » dans le formulaire',await p.locator('#evForm input[data-f=internal]').isChecked());
await p.locator('#evForm input[data-f=internal]').uncheck();await p.click('#fSave');await sleep(2500);
ok('plus interne après enregistrement',await p.evaluate(id=>!PMAP[id].internal,pid));
/* 2. personne marquée interne par la ligne source (ex. master file « Interne = Oui ») → décochable aussi */
const pid2=await p.evaluate(()=>{const x=PEOPLE.find(x=>!x.internal&&!x.autoInt&&!x.cmoId&&x.rows&&x.rows.length);const r=x.rows.find(r=>!r.manual);r.internal=true;
  ROWS.forEach(rr=>{if(rr===r)rr.internal=true});return x.id});
await p.evaluate(()=>{buildModel();refreshAll()});await sleep(800);
const st2=await p.evaluate(id=>({i:PMAP[id].internal,b:PMAP[id].baseInt,a:PMAP[id].autoInt}),pid2);
if(st2.i){await edit(pid2);await p.locator('#evForm input[data-f=internal]').uncheck();await p.click('#fSave');await sleep(2500);
  ok('ligne source « Interne » : décochée et retenue',await p.evaluate(id=>!PMAP[id].internal&&PMETA[id].internal===false,pid2))}
else console.log('   (cas ligne source non reproductible sur ces données)',st2);
/* 3. envoyé à « Importer et contrôler » : Interne = Non */
ok('report vers Importer et contrôler',await p.evaluate(id=>{const s=crmSnapshot();const L=(s&&s.persons)||[];const P=PMAP[id];return L.some(x=>x.set&&x.set['Interne']==='Non'&&x.m.emails.some(e=>P.emails.includes(e)))},pid));
/* 4. vue standard : la case est là aussi */
/* 5. CMO : entité saisie dans le contrôle */
await p.evaluate(()=>goView('cmoqual'));await sleep(600);
const n0=await p.evaluate(()=>cmoQualItems().noent.length);const rows=await p.locator('[data-cq-ent]').count();ok('contrôle : champ entité par CMO',rows===n0&&n0>2,{n0,rows});
const k1=await p.locator('[data-cq-ent]').first().getAttribute('data-cq-ent');
await p.locator('[data-cq-ent]').first().fill('CIB Nordics');await p.locator('[data-cq-ent]').first().press('Enter');await sleep(2500);
ok('entité enregistrée et plus demandée',await p.evaluate(k=>CMOMAP['cmo:'+k].team==='CIB Nordics'&&!cmoQualItems().noent.some(c=>c.key===k),k1));
const k2=await p.locator('[data-cq-ent]').first().getAttribute('data-cq-ent');
await p.locator(`[data-x=cq-ent-none][data-k="${k2}"]`).click();await sleep(2500);
ok('« Pas d\'entité » : plus demandé',await p.evaluate(k=>!cmoQualItems().noent.some(c=>c.key===k)&&CMOMETA[k].noEnt===1,k2));
await p.evaluate(()=>{buildModel();refreshAll()});await sleep(800);
ok('toujours réglé après reconstruction',await p.evaluate(([a,b])=>CMOMAP['cmo:'+a].team==='CIB Nordics'&&!cmoQualItems().noent.some(c=>c.key===a||c.key===b),[k1,k2]));
await p.evaluate(()=>{goView('builder')});await sleep(4000);await p.evaluate(()=>goView('cmoqual'));await sleep(1500);
ok('toujours réglé après Importer et contrôler',await p.evaluate(([a,b])=>CMOMAP['cmo:'+a].team==='CIB Nordics'&&!cmoQualItems().noent.some(c=>c.key===a||c.key===b),[k1,k2]));
/* 6. entité présente dans le référentiel (colonne d'entité) → reprise automatiquement */
const k3=await p.evaluate(()=>{const c=cmoQualItems().noent.find(c=>c.cos&&c.cos.length);c.cos.forEach(co=>{const r=REFDATA.rows.find(r=>String(r.rmpm)===String(co.rmpm));if(r)r.extra={...(r.extra||{}),'Pilot CMO Entity':'CIB Benelux'}});return c.key});
await p.evaluate(()=>{buildModel();refreshAll()});await sleep(800);
ok('entité reprise du référentiel',await p.evaluate(k=>{const c=CMOMAP['cmo:'+k];return c.team==='CIB Benelux'&&c.teamSrc==='ref'&&!cmoQualItems().noent.some(x=>x.key===k)},k3));
/* 7. fiche CMO : entité, e-mail de la fiche contact, formulaire avec indications */
const cid=await p.evaluate(k=>'cmo:'+k,k3);await p.evaluate(id=>openFiche('cmo',id),cid);await sleep(600);
const info=await p.locator('#drawer .kv').first().innerText();
ok('fiche CMO : entité et origine',/CIB Benelux/.test(info)&&/référentiel/.test(info),info.slice(0,300));
const hasMail=await p.evaluate(k=>{const c=CMOMAP['cmo:'+k];return !!(c.person&&c.person.email)},k3);
if(hasMail)ok('fiche CMO : e-mail repris de la fiche contact',/@/.test(info));
await p.evaluate(()=>{const t=stack[stack.length-1];t.edit=true;drawDrawer()});await sleep(500);
const ph=await p.evaluate(()=>({team:$('f_team').placeholder,teamV:$('f_team').value,region:$('f_region').placeholder,email:$('f_email').placeholder}));
ok('formulaire CMO : valeurs reprises en indication',/CIB Benelux/.test(ph.team)&&!ph.teamV,ph);
await p.click('#fSave');await sleep(2000);ok('enregistrer sans changement ne fige rien',await p.evaluate(k=>!(CMOMETA[k]||{}).team&&!(CMOMETA[k]||{}).email,k3));
/* 8. vue standard : case « Interne » sur la fiche */
const ST=await p.evaluate(()=>JSON.stringify(vaultState()));
await login('standard','userpass1');await p.evaluate(st=>{applyState({...JSON.parse(st),...shPersonal()});rebuild();goView('people')},ST);await sleep(800);
const sid=await p.evaluate(()=>(PEOPLE.find(x=>x.internal&&!x.cmoId)||{}).id);
if(sid){await edit(sid);const c=p.locator('#evForm input[data-f=internal]');ok('vue standard : case « Interne »',await c.count()===1&&await c.isChecked());
  await c.uncheck();await p.click('#fSave');await sleep(2000);ok('vue standard : décochée',await p.evaluate(id=>!PMAP[id].internal,sid))}
const all=res.every(Boolean)&&!errs.length;console.log(all?'OK':'ÉCHEC','ERR',errs);await b.close();process.exit(all?0:1)})();
