// Gestion des listes : bibliothèque, import d'une liste de personnes et d'entreprises, mise à jour par comparaison,
// combinaison (ou / et / sauf), colonnes ajoutées comme filtres, export, persistance, vue standard. Données fictives.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const cp=require('child_process');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const os=require('os');const SP=fs.mkdtempSync(path.join(os.tmpdir(),'konex-lib-')),GEN=path.join(__dirname,'gen-list-data.py'),DIR=path.join(__dirname,'test-data/files');const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
const shot=async(p,n)=>{if(process.env.SHOTS)await p.screenshot({path:path.join(process.env.SHOTS,'lib_'+n+'.png')})};
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1400,height:950},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('console',m=>{if(m.type()==='error'||/listes importées/.test(m.text()))errs.push(m.text().slice(0,300))});p.on('dialog',d=>d.accept());
const login=async(role,pw)=>{await p.goto('file://'+path.join(__dirname,'..','Konex.html'));await sleep(600);await p.click(`[data-lk-role=${role}]`);await sleep(400);await p.fill('#lkPw',pw);if(await p.locator('#lkPw2').count())await p.fill('#lkPw2',pw);await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(3000)};
await login('admin','adminpass1');
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(9000);
await F().evaluate(()=>{(S.files||[]).forEach(f=>{if(f.adm==='q'||f.adm==='pending')f.adm='low'});compute()}).catch(e=>console.log('adm',e.message));await sleep(6000);
await p.evaluate(()=>{setLS('me-name','Test Admin');goView('lists')});await sleep(800);
const D=await p.evaluate(()=>({people:PEOPLE.filter(x=>!x.internal&&x.email&&!x.archived).slice(10,20).map(x=>({prenom:x.prenom,nom:x.nom,email:x.email,societe:x.societe})),companies:COMPANIES.filter(c=>(c.people||[]).length>=2).slice(0,8).map(c=>c.name)}));
fs.writeFileSync(SP+'/d.json',JSON.stringify(D));cp.execFileSync('python3',[GEN,SP+'/d.json',SP+'/libdata']);
console.log('people',await p.evaluate(()=>PEOPLE.length),'button',await p.locator('#addBtn').isVisible(),await p.locator('#addBtn').innerText());
console.log('sections',await p.locator('.lib-sec h3').allInnerTexts());await shot(p,'1_page');
// import liste de personnes
const imp=async(file,target)=>{if(target)await p.click(`[data-x=lib-upd][data-k="${target}"]`);else await p.click('[data-x=lib-imp]');await sleep(400);
  const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('#libXd')]);await fc.setFiles(SP+'/libdata/'+file);await sleep(900);
  console.log('  modal:',(await p.locator('#libSum').innerText()).replace(/\n+/g,' | '));return async()=>{await p.click('#kxModal [type=submit]');await sleep(1500)}};
const mpBefore=await p.evaluate(()=>MANROWS.length);
let go=await imp('Coder 2027.xlsx');await shot(p,'2_import');await go();
console.log('MANROWS +',await p.evaluate(()=>MANROWS.length)-mpBefore,'IMPL',await p.evaluate(()=>IMPL.map(x=>[x.name,x.kind,x.rows.length,(IMPL_IDS.get(x.id)||new Set()).size])));
go=await imp('Top Corporate 2027.xlsx');await go();
console.log('IMPL',await p.evaluate(()=>IMPL.map(x=>[x.name,x.kind,x.rows.length,(IMPL_IDS.get(x.id)||new Set()).size])));
await shot(p,'3_lib');
// mise à jour
const cid=await p.evaluate(()=>IMPL.find(x=>x.name==='Coder 2027').id);
go=await imp('Coder 2027 v2.xlsx',cid);await go();
console.log('after update',await p.evaluate(()=>{const x=IMPL.find(x=>x.name==='Coder 2027');return [x.rows.length,IMPL_IDS.get(x.id).size,JSON.stringify(x.hist.slice(-1)[0]),x.keep]}));
console.log('card meta',await p.locator('.lib-card[data-fam=imp] .lib-meta').allInnerTexts());
// fiche : chip + enrichissement
const pid=await p.evaluate(()=>[...IMPL_IDS.get(IMPL.find(x=>x.name==='Coder 2027').id)][0]);
console.log('ext',await p.evaluate(id=>JSON.stringify(PMAP[id].ext),pid));
await p.evaluate(id=>openFiche('person',id),pid);await sleep(700);console.log('chip',await p.locator('.kx-lists').innerText().catch(()=>'NONE'));await shot(p,'4_fiche');
await p.keyboard.press('Escape');await sleep(400);await p.evaluate(()=>{if(typeof closeDrawer==='function')closeDrawer()});await sleep(300);
// sélection + combinaison
await p.evaluate(()=>{LIB.mode='lib';render()});await sleep(300);
const keys=await p.evaluate(()=>IMPL.map(x=>'I:'+x.id));
for(const k of keys)await p.locator(`[data-lib-sel="${k}"]`).check();await sleep(400);await shot(p,'5_sel');
const sets=await p.evaluate(ks=>ks.map(k=>kxLib.members(k)),keys);const or=new Set([...sets[0],...sets[1]]).size,and=sets[0].filter(x=>sets[1].includes(x)).length;
await p.click('[data-x=lib-fromsel]');await sleep(800);
const n1=await p.evaluate(()=>listResults([]).length);await p.click('[data-x=lib-op][data-v=and]');await sleep(500);const n2=await p.evaluate(()=>listResults([]).length);
console.log('or',or,n1,'and',and,n2,'summary',await p.evaluate(()=>lbSummary()));await shot(p,'6_build');
// sauf
await p.click('[data-x=lib-op][data-v=or]');await sleep(300);await p.click(`[data-x=lib-rm][data-w=inc][data-k="${keys[1]}"]`);await sleep(400);await p.selectOption('[data-lib-add=exc]',keys[1]);await sleep(500);
await shot(p,'6b_exc');console.log('or except co',await p.evaluate(()=>listResults([]).length),'expected',sets[0].filter(x=>!sets[1].includes(x)).length);
console.log('cf keys',await p.evaluate(()=>cfKeysL()),'Segment=Tier 1',await p.evaluate(()=>{const k=LQ;LQ={...defaultLQ(),cfk:'Segment',cfvs:['Tier 1']};const n=listResults([]).length;LQ=k;return n}),'Sector=Finance',await p.evaluate(()=>{const k=LQ;LQ={...defaultLQ(),cfk:'Sector',cfvs:['Finance']};const n=listResults([]).length;LQ=k;return n}));
// enregistrer comme liste et retour
await p.evaluate(()=>{LUI.name='Coder sans Top';lbSave()});await sleep(500);
await p.click('[data-x=lib-back]');await sleep(500);console.log('mine cards',await p.locator('.lib-card[data-fam=mine] .lib-name').allInnerTexts(),await p.locator('.lib-card[data-fam=mine] .lib-n').allInnerTexts());
console.log('ev cards',await p.locator('.lib-card[data-fam=ev]').count(),'first',(await p.locator('.lib-card[data-fam=ev]').first().innerText()).replace(/\n/g,' | '));
// recherche
await p.fill('#libQ','top');await sleep(500);console.log('search top',await p.locator('.lib-card .lib-name').allInnerTexts());await p.fill('#libQ','');await sleep(400);
// export
await p.evaluate(()=>{try{delete window.showSaveFilePicker}catch(_){}});await p.click(`.lib-card[data-fam=imp] [data-x=lib-exp]`);await sleep(600);console.log('export modal',await p.locator('.xc-base').isVisible());
{const [d2]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#kxModal [type=submit]')]);console.log('export',d2&&d2.suggestedFilename());if(d2){await d2.saveAs(path.join(SP,'export.xlsx'))}}
// bouton vert
await p.click('#addBtn');await sleep(500);console.log('green btn → mode',await p.evaluate(()=>LIB.mode),'crit',await p.locator('.lg2-q,.lg-card').count());
await p.evaluate(()=>saveVault&&saveVault());await sleep(2500);
const ST=await p.evaluate(()=>JSON.stringify(vaultState()));
await login('admin','adminpass1');await p.evaluate(()=>goView('lists'));await sleep(800);
console.log('ADMIN reopen',await p.evaluate(()=>IMPL.map(x=>[x.name,IMPL_IDS.get(x.id).size])),'cards',await p.locator('.lib-card').count());
await login('standard','userpass1');await p.evaluate(st=>{applyState({...JSON.parse(st),...shPersonal()});rebuild();goView('lists');render()},ST);await sleep(800);
console.log('STD sections',await p.locator('.lib-sec h3').allInnerTexts(),'impl',await p.evaluate(()=>IMPL.map(x=>[x.name,IMPL_IDS.get(x.id).size])),'btn',await p.locator('#addBtn').isVisible());
await shot(p,'7_std');await p.setViewportSize({width:390,height:844});await sleep(600);await shot(p,'8_mobile');
console.log('ERR',[...new Set(errs)].slice(0,10));await b.close()})();
