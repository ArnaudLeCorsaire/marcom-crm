// Export d'une liste issue de deux événements : colonnes « Événement » et « Statut à l'événement ».
// Export en vue standard : téléchargement même quand la fenêtre « Enregistrer sous » est refusée. Données fictives.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const os=require('os');const cp=require('child_process');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files'),OUT=fs.mkdtempSync(path.join(os.tmpdir(),'konex-evcol-'));
const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
const readX=f=>JSON.parse(cp.execFileSync('python3',['-W','ignore','-c',"import openpyxl,json,sys;ws=openpyxl.load_workbook(sys.argv[1]).active;print(json.dumps([[('' if c is None else str(c)) for c in r] for r in ws.iter_rows(values_only=True)]))",f]).toString());
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1366,height:640},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('dialog',d=>d.accept());
const login=async(role,pw)=>{await p.goto('file://'+path.join(__dirname,'..','Konex.html'));await sleep(600);await p.click(`[data-lk-role=${role}]`);await sleep(400);await p.fill('#lkPw',pw);if(await p.locator('#lkPw2').count())await p.fill('#lkPw2',pw);await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(2500)};
const dlNow=async(sel,file)=>{await sleep(300);const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.locator(sel).first().click()]);if(!dl)return null;const f=path.join(OUT,file);await dl.saveAs(f);return readX(f)};
const exportNow=async(file)=>{await sleep(500);const [dl]=await Promise.all([p.waitForEvent('download',{timeout:15000}).catch(()=>null),p.click('#kxModal [type=submit]')]);if(!dl)return null;const f=path.join(OUT,file);await dl.saveAs(f);return readX(f)};
await login('admin','adminpass2026');
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));await sleep(9000);
await F().evaluate(()=>{(S.files||[]).forEach(f=>{if(f.adm==='q'||f.adm==='pending')f.adm='low'});compute()}).catch(()=>{});await sleep(7000);
await p.evaluate(()=>{window.showSaveFilePicker=undefined;goView('lists')});await sleep(600);
// deux événements qui partagent des participants
const pair=await p.evaluate(()=>{const S=EVSTATS.filter(s=>s.regs&&s.regs.length>10);let best=null;
  for(let i=0;i<S.length;i++)for(let j=i+1;j<S.length;j++){const a=kxLib.members('E:'+S[i].e.id),bb=new Set(kxLib.members('E:'+S[j].e.id)),both=a.filter(x=>bb.has(x)).length;if(both>2&&evName(S[i].e)!==evName(S[j].e)&&(!best||both>best.both))best={a:S[i].e.id,b:S[j].e.id,both,na:evName(S[i].e),nb:evName(S[j].e),ua:new Set([...a,...bb]).size}}return best});
console.log('événements',pair.na,'+',pair.nb,'en commun',pair.both,'total',pair.ua);
// liste sur mesure « dans ces deux événements » (critère « Dans des listes existantes » de « Créer une liste »)
await p.evaluate(([a,b])=>libNewList({inc:['E:'+a,'E:'+b],exc:[],op:'or'}),[pair.a,pair.b]);await sleep(800);
await p.click('[data-lb-export]');await sleep(500);
console.log('colonnes imposées',await p.locator('.xc-base span').allInnerTexts());
let X=await exportNow('deux-evenements.xlsx');const H=X[0],iE=H.indexOf('Événement'),iS=H.indexOf('Statut à l’événement');
const rows=X.slice(1),vals=rows.map(r=>r[iE]);
console.log('en-têtes',H.slice(0,8).join(' | '));
console.log('lignes',rows.length,'A seul',vals.filter(v=>v===pair.na).length,'B seul',vals.filter(v=>v===pair.nb).length,'A et B',vals.filter(v=>v.includes(' | ')).length,'vides',vals.filter(v=>!v||v==='N/A').length);
console.log('exemple A et B :',JSON.stringify(rows.find(r=>r[iE].includes(' | '))?.slice(0,2)),rows.find(r=>r[iE].includes(' | '))?.[iE],'→',rows.find(r=>r[iE].includes(' | '))?.[iS]);
const ok1=iE>=0&&rows.length===pair.ua&&vals.filter(v=>v.includes(' | ')).length===pair.both&&!vals.some(v=>!v||v==='N/A');
// critère « lié à un événement » avec plusieurs événements
await p.evaluate(([a,b])=>{LQ={...defaultLQ(),ev:[a,b],evStatus:'present'};LIB.mode='build';render()},[pair.a,pair.b]);await sleep(500);
await p.click('[data-lb-export]');X=await exportNow('critere.xlsx');const H2=X[0],iE2=H2.indexOf('Événement');
console.log('critère événement : lignes',X.length-1,'colonne',iE2>=0,'exemples',[...new Set(X.slice(1).map(r=>r[iE2]))].slice(0,3));
const ok2=iE2>=0&&X.slice(1).every(r=>r[iE2]&&r[iE2]!=='N/A');
// « Télécharger » d'un événement sur la page des listes : téléchargement direct, sans fenêtre
await p.evaluate(()=>{LIB.mode='lib';LIB.all.ev=true;render()});await sleep(300);X=await dlNow(`.lib-evr [data-x=lib-dl][data-k="E:${pair.a}"]`,'carte.xlsx');
const nA=await p.evaluate(k=>libMembers('E:'+k).size,pair.a);console.log('téléchargement direct : lignes',X&&X.length-1,'invités',nA,'fenêtre',await p.locator('#kxModal:not([hidden])').count());
const ok3=!!X&&X[0].includes('Événement')&&X.length-1===nA&&X.slice(1).every(r=>r[X[0].indexOf('Événement')]===pair.na);console.log('carte événement : colonne remplie',ok3);
// vue standard : fenêtre « Enregistrer sous » refusée → téléchargement classique
const ST=await p.evaluate(()=>JSON.stringify(vaultState()));
await login('standard','userpass2026');await p.evaluate(st=>{applyState({...JSON.parse(st),...shPersonal()});rebuild();
  window.showSaveFilePicker=async()=>{const e=new Error('Must be handling a user gesture to show a file picker.');e.name='SecurityError';throw e};goView('lists')},ST);await sleep(600);
await p.locator('.lib-evr [data-x=lib-open]').first().click();await sleep(600);await p.click('[data-lb-export]');
X=await exportNow('standard.xlsx');const ok4=!!X&&X.length>1;console.log('vue standard, fenêtre refusée : téléchargé',ok4,X?X.length-1+' lignes':'');
await p.evaluate(()=>{window.showSaveFilePicker=undefined});await p.evaluate(()=>{LIB.mode='lib';render()});await sleep(300);X=await dlNow('.lib-evr [data-x=lib-dl]','standard2.xlsx');const ok5=!!X&&X.length>1;console.log('vue standard, carte : téléchargé',ok5);
console.log(ok1&&ok2&&ok3&&ok4&&ok5&&!errs.length?'OK':'ÉCHEC','ERR',errs);await b.close();process.exit(ok1&&ok2&&ok3&&ok4&&ok5&&!errs.length?0:1)})();
