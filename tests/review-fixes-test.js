// Défauts trouvés à la revue complète : feuille de présence sans e-mail ni société (personne comptée deux fois), réponses « Non »,
// tous les fichiers retirés, nom de champ piégé dans « Créer une liste », fiche fermée hors du parcours clavier. Données fictives.
const {chromium}=require('playwright');const path=require('path');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1366,height:768}})).newPage();
const errs=[],res=[];p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());
const ok=(n,v,x)=>{res.push(!!v);console.log(v?'ok ':'KO ',n,x===undefined?'':JSON.stringify(x))};
const until=async(f,a,n=60)=>{for(let i=0;i<n;i++){if(await p.evaluate(f,a))return true;await sleep(250)}return false};
await p.goto('file://'+path.join(__dirname,'..','Konex.html'));await sleep(600);await p.click('[data-lk-role=admin]');await sleep(400);await p.fill('#lkPw','adminpass2026');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass2026');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(1500);
const F=()=>p.frames().find(x=>x!==p.mainFrame());
/* classeurs fabriqués par Konex lui-même */
const book=async(name,sheets)=>({name,mimeType:'application/octet-stream',buffer:Buffer.from(await p.evaluate(async s=>{const x=xlsxBook(s),u=new Uint8Array(x instanceof Blob?await x.arrayBuffer():x);let o='';u.forEach(c=>o+=String.fromCharCode(c));return btoa(o)},sheets),'base64')});
const files=[await book('Soiree test - 2025-05-20.xlsx',[
 {name:'Inscriptions',rows:[['Prénom','Nom','E-mail','Société','Statut'],['Jean','Dupont','jean.dupont@acme.example','Acme','Inscrit'],['Marie','Claes','marie.claes@acme.example','Acme','Invité'],['Luc','Peeters','luc.peeters@beta.example','Beta','Inscrit'],['Anna','Maes','anna.maes@beta.example','Beta','Inscrit'],['Paul','Simon','paul.simon@acme.example','Acme','Inscrit'],['Paul','Simon','paul.simon@gamma.example','Gamma','Inscrit']]},
 {name:'Présences jour J',rows:[['Nom','Prénom','Présent'],['DUPONT','Jean','Oui'],['CLAES','Marie','Oui'],['Luc','PEETERS','Oui'],['MAES','Anna','Non'],['SIMON','Paul','Oui'],['NOUVEAU','Venu','Oui']]}]),
 await book('Diner reponses - 2025-06-20.xlsx',[{name:'Feuil1',rows:[['Nom','Prénom','Société','E-mail','Statut'],['Test','Alain','Acme','alain@acme.example','Oui'],['Test','Brice','Acme','brice@acme.example','Non'],['Test','Carl','Acme','carl@acme.example','Peut-être'],['Test','Dora','Acme','dora@acme.example','']]}])];
await p.evaluate(()=>goView('builder'));await sleep(1200);
await F().locator('#fileIn').setInputFiles(files);
for(let i=0;i<14;i++){await sleep(300);if(await F().locator('#modal:not([hidden]) #mOk').count())await F().click('#modal #mOk')}
await F().evaluate(()=>{S.files.forEach(f=>f.adm='low');changed()});
ok('les deux événements arrivent dans Konex',await until(()=>EVSTATS.length===2&&EVSTATS.every(s=>s.regs.length)));
ok('aucune note ni complément de la démonstration ne reste dans la vraie base',await p.evaluate(()=>!/exemple\.be|lambert capital/.test(JSON.stringify([NOTES,PMETA,CMETA]))&&!Object.keys(EVMETA).some(k=>k in demoEvMeta())));
const ev=await p.evaluate(()=>Object.fromEntries(EVSTATS.map(s=>[s.e.date.slice(0,10),{ins:s.ins,pres:s.pres,r:s.regs.map(r=>[r.p.prenom+' '+r.p.nom,r.p.email||'',r.cat,r.sub])}])));
const A=ev['2025-05-20'].r,D=ev['2025-06-20'].r,one=(L,n)=>L.filter(r=>r[0]===n);
for(const [n,c] of [['Jean Dupont','present'],['Marie Claes','present'],['Luc Peeters','present'],['Anna Maes','absent']])ok(n+' : une seule ligne, avec son e-mail, '+c,one(A,n).length===1&&one(A,n)[0][1]&&one(A,n)[0][2]===c,one(A,n));
ok('homonymes (Paul Simon ×2) : rien n’est deviné, la ligne reste à vérifier',one(A,'Paul Simon').length===3&&one(A,'Paul Simon').filter(r=>r[2]==='present').every(r=>!r[1]));
ok('personne venue sans être inscrite : gardée',one(A,'Venu Nouveau').length===1&&one(A,'Venu Nouveau')[0][2]==='present');
ok('5 présents sur 8 lignes',ev['2025-05-20'].pres===5&&ev['2025-05-20'].ins===8,[ev['2025-05-20'].pres,ev['2025-05-20'].ins]);
ok('« Non » n’est pas compté comme inscrit',one(D,'Brice Test')[0][2]==='absent'&&one(D,'Brice Test')[0][3]==='refus',D);
ok('« Peut-être » n’est pas compté comme inscrit',one(D,'Carl Test')[0][2]==='absent');
ok('« Oui » reste inscrit',one(D,'Alain Test')[0][2]==='registered');
/* une décision déjà prise garde la main */
await F().evaluate(()=>{logAdd({t:'distinct',keys:['n:jean|dupont|','e:jean.dupont@acme.example'],label:'test'});changed()});
ok('« Personnes différentes » décidé : la ligne n’est plus rattachée',await until(()=>EVSTATS.some(s=>s.regs.filter(r=>r.p.nom==='Dupont').length===2)));
/* nom de champ piégé */
const h=await (async()=>{await p.evaluate(()=>{const k='Champ"><img src=x onerror="window.PWN=1"><b class=pwn>z</b>';PEOPLE.slice(0,3).forEach(o=>{PMETA[o.id]=Object.assign({},PMETA[o.id],{extra:{[k]:'v'}})});rebuild();goView('lists');LQ={...defaultLQ(),kind:'ext'};LIB.mode='build';render()});await sleep(600);
 return p.evaluate(()=>({col:/Champ/.test((document.querySelector('[data-lb-sort^="x:"]')||{}).textContent||''),pwn:document.querySelectorAll('.pwn').length}))})();
ok('la colonne du champ piégé est bien affichée',h.col,h);
ok('nom de champ piégé : aucun code exécuté',!h.pwn&&!await p.evaluate(()=>window.PWN),h);
/* fiche fermée */
await p.evaluate(()=>{goView('people');openFiche('person',PEOPLE[0].id)});await sleep(500);ok('fiche ouverte : bouton atteignable',await p.evaluate(()=>{$('dClose').focus();return document.activeElement===$('dClose')}));
await p.evaluate(()=>closeDrawer());await sleep(600);ok('fiche fermée : plus de bouton invisible au clavier',await p.evaluate(()=>{document.activeElement.blur();const x=$('drawer').querySelector('button');if(x)x.focus();return !$('drawer').contains(document.activeElement)}));
/* tous les fichiers retirés */
await p.evaluate(()=>goView('builder'));await sleep(600);F().evaluate(()=>ACT.removeAll()).catch(()=>{});await sleep(400);await F().click('#modal #mOk');
ok('tous les fichiers retirés : Konex ne garde aucun événement, ni les exemples',await until(()=>EVSTATS.length===0),await p.evaluate(()=>EVSTATS.map(s=>s.e.name)));
for(const v of ['events','people','companies','cmos','stats','lists','dups'])await p.evaluate(v=>goView(v),v);
ok('aucune erreur',!errs.length,errs.slice(0,3));
console.log(res.filter(x=>x).length+' ok, '+res.filter(x=>!x).length+' KO');await b.close();process.exit(res.every(x=>x)?0:1)})();
