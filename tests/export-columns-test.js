// Contrôle des colonnes de TOUS les exports Excel / CSV de Konex et de « Importer et contrôler ». Données fictives.
// Pour chaque fichier : en-têtes présents et uniques, aucune cellule hors des colonnes, aucune valeur parasite
// (undefined, null, NaN, [object…], __none…), aucune formule ; dans un CSV, aucune cellule qu'Excel prendrait pour une formule.
// Pour les exports de contacts : chaque colonne est comparée à la fiche (nom, entreprise, Pilot CMO, RCMS, code RMPM, pays,
// région du CMO, statut à l'événement…) et le nombre de lignes au nombre de personnes attendu.
const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const os=require('os');const cp=require('child_process');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const DIR=path.join(__dirname,'test-data/files'),OUT=fs.mkdtempSync(path.join(os.tmpdir(),'konex-cols-'));
const buf=x=>({name:path.basename(x),mimeType:'application/octet-stream',buffer:fs.readFileSync(x)});
const PY=`import openpyxl,json,sys,math,datetime
wb=openpyxl.load_workbook(sys.argv[1])
out=[]
for ws in wb.worksheets:
  rows=[]
  for r in ws.iter_rows():
    row=[]
    for c in r:
      v=c.value
      if c.data_type=='f':v='FORMULE:'+str(v)
      elif isinstance(v,float) and not math.isfinite(v):v='NONFINI:'+str(v)
      elif isinstance(v,(datetime.datetime,datetime.date)):v=v.isoformat()
      row.append(v)
    rows.append(row)
  out.append({'name':ws.title,'rows':rows})
print(json.dumps(out))`;
const readX=f=>JSON.parse(cp.execFileSync('python3',['-W','ignore','-c',PY,f],{maxBuffer:1<<28}).toString());
const parseCsv=txt=>{txt=txt.replace(/^\uFEFF/,'');const sep=txt.split(/\r?\n/).slice(0,6).some(l=>l.includes(';'))?';':',';const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<txt.length;i++){const ch=txt[i];if(q){if(ch==='"'){if(txt[i+1]==='"'){cell+='"';i++}else q=false}else cell+=ch}
    else if(ch==='"')q=true;else if(ch===sep){row.push(cell);cell=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&txt[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell=''}else cell+=ch}
  if(cell||row.length){row.push(cell);rows.push(row)}return rows};
const BAD=/\bundefined\b|\bnull\b|\bNaN\b|\bInfinity\b|\[object |Invalid Date|__none|__arch|^FORMULE:|^NONFINI:|=>|function\s*\(/;
const problems=[];const bad=(f,m)=>{problems.push(`${f} : ${m}`)};
const str=v=>v==null?'':String(v);
// contrôle générique d'une feuille « tableau » (en-têtes en ligne 1)
function checkTable(file,sheet,rows,opt={}){
  const tag=`${file} [${sheet}]`;if(!rows.length){bad(tag,'feuille vide');return}
  const H=rows[opt.headRow||0].map(str);let w=H.length;while(w&&!H[w-1])w--;
  const hh=H.slice(0,w);if(hh.some(h=>!h.trim()))bad(tag,'en-tête vide en colonne '+(hh.findIndex(h=>!h.trim())+1));
  const dup=hh.filter((h,i)=>hh.indexOf(h)!==i);if(dup.length)bad(tag,'en-têtes en double : '+[...new Set(dup)].join(', '));
  rows.forEach((r,i)=>{if(i<(opt.headRow||0))return;r.forEach((v,j)=>{const s=str(v);if(!s)return;
    if(j>=w&&!opt.free)bad(tag,`ligne ${i+1} : valeur hors des colonnes (« ${s.slice(0,40)} »)`);
    if(BAD.test(s))bad(tag,`ligne ${i+1}, colonne « ${hh[j]||j+1} » : valeur parasite « ${s.slice(0,60)} »`);
    if(/\bdate\b/i.test(hh[j]||'')&&i>(opt.headRow||0)&&s!=='N/A'&&!/^\d{2}\/\d{2}\/\d{4}( – \d{2}\/\d{2}\/\d{4}| \d{2}:\d{2}(:\d{2})?)?$|^\d{4}-\d{2}-\d{2}(T00:00:00)?$/.test(s))bad(tag,`ligne ${i+1}, colonne « ${hh[j]} » : date mal formée « ${s.slice(0,30)} »`);
    if(opt.csv&&/^[=+\-@\t\r]/.test(s)&&!/^-?\d+([.,]\d+)?( ?%)?$/.test(s))bad(tag,`ligne ${i+1}, colonne « ${hh[j]||j+1} » : Excel lira « ${s.slice(0,30)} » comme une formule`)})});
  return hh;
}
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1400,height:900},acceptDownloads:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push('PAGE '+e.message));p.on('dialog',d=>d.accept());
await p.goto('file://'+path.join(__dirname,'..','Konex.html'));await sleep(600);await p.click('[data-lk-role=admin]');await sleep(400);await p.fill('#lkPw','adminpass2026');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass2026');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:90000});await sleep(2500);
// import des fichiers fictifs dans « Importer et contrôler »
const F=()=>p.frames().find(x=>x!==p.mainFrame());await p.evaluate(()=>goView('builder'));await sleep(1500);
await F().locator('#fileIn').setInputFiles(fs.readdirSync(DIR).map(x=>buf(path.join(DIR,x))));
{const f=F();let last=-1,stable=0;for(let i=0;i<400;i++){await sleep(500);const nf=await f.evaluate(()=>S.files.length+(S.ref?1:0));if(nf===last&&!(await f.locator('.busy:not([hidden]), #busy:not([hidden])').count()))stable++;else stable=0;last=nf;if(stable>=6)break;if(await f.locator('#modal:not([hidden]) #mOk').count())await f.click('#modal #mOk')}}
await sleep(1500);await F().evaluate(()=>{const q=S.files.filter(f=>f.adm==='q');q.forEach(f=>f.adm='low');changed()}).catch(()=>{});
for(let i=0;i<60;i++){await sleep(1000);if(await p.evaluate(()=>EVSTATS.length>=31))break}await sleep(2000);
console.log('base :',await p.evaluate(()=>`${PEOPLE.length} contacts, ${EVSTATS.length} événements, ${CMOS.length} CMO, ${COMPANIES.length} entreprises`));
// un peu de matière pour les colonnes facultatives : notes, VIP, presse, téléphone, un invité d'événement à venir, My Konex
const setup=await p.evaluate(()=>{const ppl=PEOPLE.filter(p=>!p.internal&&p.email&&p.coId&&p.pilotCmoId).slice(0,6);
  ppl.slice(0,3).forEach((x,i)=>{NOTES[x.id]=[{date:'2026-0'+(i+1)+'-15',text:'Note fictive '+(i+1)+' ; avec point-virgule',by:'Test'}]});
  PMETA[ppl[0].id]={...(PMETA[ppl[0].id]||{}),vip:true,phone:'+32 2 555 01 01'};PMETA[ppl[1].id]={...(PMETA[ppl[1].id]||{}),pp:'press',phone:'-'};
  saveVault();rebuild();
  const P=plNew({name:'Forum Test 2027',date:'2027-06-10',lieu:'Bruxelles',type:'Conférence'},[]);plAddGuests(P,PEOPLE.filter(x=>x.email&&!x.internal).slice(0,25).map(personGuest),'test',true);
  // un CMO renommé dans Konex : l'export doit reprendre le nom de la fiche
  const cm0=CMOMAP[ppl[0].pilotCmoId],raw=cm0.rawName;CMOMETA[cm0.key]={...(CMOMETA[cm0.key]||{}),name:raw+' (renommé)'};
  saveVault();rebuild();
  const cm=CMOMAP[ppl[0].pilotCmoId];MYK={...MYK,who:{type:'cmo',id:cm.id,name:cm.name},v:MYK.v+1};saveVault();rebuild();
  return{pids:ppl.map(x=>x.id),plan:P.meta.id,cmo:cm.name,renamed:cm.name}});
console.log('CMO renommé :',setup.renamed);
// téléchargements : chaque action doit produire un fichier
const files=[];
const grab=async(label,fn,modal)=>{const w=p.waitForEvent('download',{timeout:20000}).catch(()=>null);await fn();
  if(modal){const ok=await p.waitForSelector('#kxModal [type=submit]',{state:'visible',timeout:6000}).catch(()=>null);if(!ok){bad(label,'liste vide : aucune fenêtre d’export');return null}
    await sleep(300);await p.evaluate(()=>document.querySelectorAll('#kxModal [data-xc]').forEach(c=>{c.checked=true}));await p.click('#kxModal [type=submit]')}
  const dl=await w;if(!dl){bad(label,'aucun fichier téléchargé');return null}const f=path.join(OUT,files.length+'-'+dl.suggestedFilename());await dl.saveAs(f);files.push({label,f});return f};
const E=await p.evaluate(()=>{const S=EVSTATS.filter(s=>s.regs.length>20).sort((a,b)=>b.regs.length-a.regs.length);return{a:S[0].e.id,b:S[1].e.id,co:COMPANIES.filter(c=>c.ref&&c.people.length>3).sort((x,y)=>y.people.length-x.people.length)[0].id}});
const run=async(js,arg)=>p.evaluate(js,arg);
// --- Konex : exports de contacts (format unique) ---
await run(()=>goView('lists'));await sleep(500);
await grab('Liste par critères (toutes les colonnes)',()=>run(e=>{LQ={...defaultLQ(),ev:[e.a],evStatus:'present'};LIB.mode='build';render();lbExport()},E),true);
await grab('Liste de deux événements',()=>run(e=>{libNewList({inc:['E:'+e.a,'E:'+e.b],exc:[],op:'or'});lbExport()},E),true);
await grab('Télécharger un événement (un clic)',()=>run(e=>{LIB.mode='lib';render();libDownload('E:'+e.a)},E));
await grab('Fiche entreprise : contacts',()=>run(e=>{openFiche('company',e.co);cfbExport('contacts')},E),true);
await grab('Fiche entreprise : inscriptions',()=>run(e=>{openFiche('company',e.co);cfbExport('regs')},E),true);
await grab('Fiche événement : participants',()=>run(e=>{openFiche('event',e.a);cfbExport('regs')},E),true);
await grab('Presse et partenaires',()=>run(()=>{goView('pp');cfbExport('pp')}),true);
await grab('My Konex',()=>run(()=>{goView('lists');mkExport()}),true);
// --- Konex : autres exports ---
await grab('Invités d’un événement à venir',()=>run(id=>{const P=PLANS[id];return plExportXlsx(find.event(plEvId(P)),P)},setup.plan));
await grab('Statistiques (Excel)',()=>run(()=>{goView('stats');return stxXlsx()}));
await grab('Statistiques (CSV)',()=>run(()=>exportStats()));
// --- « Importer et contrôler » ---
await run(()=>goView('builder'));await sleep(1200);
for(const [l,js] of [['Master file (Excel)',"doExport('xlsx')"],['Master file (CSV)',"doExport('csv')"],['Participations (CSV)',"doExport('long')"],['Liste des CMO (Excel)',"exportCmo('list','xlsx')"],['Clients par CMO (Excel)',"exportCmo('clients','xlsx')"],['Liste des CMO (CSV)',"exportCmo('list','csv')"]])
  await grab(l,()=>F().evaluate(js));
// valeurs attendues, lues sur les fiches
const EXP=await p.evaluate(e=>{const o={};const na=v=>{v=String(v==null?'':v).trim();return v||'N/A'};
  PEOPLE.forEach(x=>{const cm=(x._cmoK||[]).map(k=>CMOMAP['cmo:'+k]).filter(Boolean),pil=x.pilotCmoId&&CMOMAP[x.pilotCmoId];
    const v={'Prénom':na(x.prenom),'Nom':na(x.nom),'Fonction':na(x.poste),'Entreprise':na(x.societe),'E-mail':na(x.email),'Téléphone':na(x.phone),
      'Pilot CMO':na(cm.map(c=>c.name).join(' / ')),'Regional Cash Mgt Sales':na(x.cref&&x.cref.rcmSales),'Code RMPM':na(pRm24(x)),
      'Coverage Pilot Country':na(x.cref&&x.cref.covCountry),'Région du CMO':na(pil&&pil.region),'VIP':x.vip?'Oui':'Non','Interne':x.internal?'Oui':'Non',
      'Statut A':stAt(x,e.a).txt,'Statut B':stAt(x,e.b).txt};
    o[(x.email||'').toLowerCase()||('§'+x.prenom+'|'+x.nom+'|'+x.societe)]=v});
  const nm=id=>evName(EMAP[id].e);
  const cmos={};CMOS.forEach(c=>{const v={region:c.region||'',cos:c._rm?c._rm.size:(c.cos||[]).length,people:c.people.length,raw:c.rawName};cmos[c.name]=v;if(c.rawName)cmos[c.rawName]=cmos[c.rawName]||v});
  return{P:o,na:nm(e.a),nb:nm(e.b),nA:libMembers('E:'+e.a).size,nAB:new Set([...libMembers('E:'+e.a),...libMembers('E:'+e.b)]).size,
    nPres:EMAP[e.a].regs.filter(r=>r.present).length,coN:CMAP[e.co].people.length,cmos,nPersons:null}},E);
EXP.nPersons=await F().evaluate(()=>exportPersons().length);
// colonne « Région du CMO » quand le référentiel ne donne aucun pays au CMO : vide (N/A), jamais une valeur technique
{const v=await p.evaluate(()=>{const x=PEOPLE.find(q=>q.pilotCmoId&&CMOMAP[q.pilotCmoId]),c=CMOMAP[x.pilotCmoId],keep=c.region;c.region='';
  try{return kxCell(kxExtraCols(false).find(k=>k[0]==='cmoreg')[1]({p:x}))}finally{c.region=keep}});
 console.log('Région du CMO sans pays dans le référentiel :',v);if(v!=='N/A')bad('Région du CMO',`« ${v} » au lieu de N/A quand le CMO n’a pas de pays`)}
// --- contrôles ---
const keyOf=(H,r)=>{const g=h=>str(r[H.indexOf(h)]);const em=g('E-mail');return em&&em!=='N/A'?em.toLowerCase():'§'+g('Prénom').replace(/^N\/A$/,'')+'|'+g('Nom').replace(/^N\/A$/,'')+'|'+g('Entreprise').replace(/^N\/A$/,'')};
const CMP=['Prénom','Nom','Fonction','Entreprise','E-mail','Téléphone','Pilot CMO','Regional Cash Mgt Sales','Code RMPM','Coverage Pilot Country','Région du CMO','VIP','Interne'];
let checked=0;
for(const {label,f} of files){
  const csv=/\.csv$/i.test(f);const sheets=csv?[{name:'csv',rows:parseCsv(fs.readFileSync(f,'utf8'))}]:readX(f);
  const free=/Statistiques/.test(label);
  sheets.forEach(sh=>{const headRow=/^Master file \(Excel/.test(label)&&sh.name==='Master file'?1:0;const H=checkTable(label,sh.name,sh.rows,{csv,free,headRow});if(!H)return;const rows=sh.rows.slice(headRow+1);checked+=rows.length;
    console.log(`· ${label} [${sh.name}] : ${rows.length} lignes, ${H.length} colonnes`);
    if(!H.includes('Pilot CMO')||!H.includes('E-mail'))return;
    // export de contacts : chaque valeur = la fiche
    const miss=[];const diff={};
    rows.forEach(r=>{const x=EXP.P[keyOf(H,r)];if(!x){miss.push(str(r[H.indexOf('E-mail')])||str(r[H.indexOf('Nom')]));return}
      CMP.forEach(h=>{const j=H.indexOf(h);if(j<0)return;const got=str(r[j]);if(got!==x[h])(diff[h]=diff[h]||[]).push(`${got} ≠ ${x[h]}`)});
      const js=H.indexOf('Statut à l’événement'),je=H.indexOf('Événement');
      if(js>=0&&je>=0&&!str(r[je]).includes(' | ')){const want=str(r[je])===EXP.na?x['Statut A']:str(r[je])===EXP.nb?x['Statut B']:null;if(want!=null&&str(r[js])!==want)(diff['Statut à l’événement']=diff['Statut à l’événement']||[]).push(`${str(r[js])} ≠ ${want}`)}});
    if(miss.length)bad(label,`${miss.length} ligne(s) sans fiche correspondante, ex. ${miss.slice(0,3).join(', ')}`);
    Object.entries(diff).forEach(([h,l])=>bad(label,`colonne « ${h} » différente de la fiche sur ${l.length} ligne(s), ex. ${l.slice(0,3).join(' ; ')}`));
    const n=rows.length,want={'Télécharger un événement (un clic)':EXP.nA,'Liste de deux événements':EXP.nAB,'Liste par critères (toutes les colonnes)':EXP.nPres,'Fiche entreprise : contacts':EXP.coN}[label];
    if(want!=null&&n!==want)bad(label,`${n} lignes au lieu de ${want}`);
  });
  // « Importer et contrôler » : nombre de clients, régions et entreprises pilotées des CMO identiques à Konex
  if(/^Master file/.test(label)){const n=sheets[0].rows.length-(csv?1:2);if(n!==EXP.nPersons)bad(label,`${n} clients au lieu de ${EXP.nPersons}`)}
  if(label==='Statistiques (Excel)'){const sh=sheets.find(x=>x.rows[0]&&x.rows[0].map(str).includes('Entreprises pilotées'));if(!sh)bad(label,'feuille des CMO absente');else{const H=sh.rows[0].map(str),iP=H.indexOf('Entreprises pilotées');
    sh.rows.slice(1).forEach(r=>{const k=EXP.cmos[str(r[0])];if(k&&Number(r[iP])!==k.cos)bad(label,`entreprises pilotées de ${str(r[0])} : ${r[iP]} ≠ ${k.cos} groupes RMPM`)})}}
  if(label==='Liste des CMO (Excel)'){const R=sheets[0].rows,H=R[0].map(str),iN=H.indexOf('CMO'),iR=H.indexOf('Région'),iC=H.indexOf('Entreprises pilotées (référentiel)');
    R.slice(1).forEach(r=>{const k=EXP.cmos[str(r[iN])];if(!k){bad(label,`CMO « ${str(r[iN])} » inconnu de Konex`);return}
      if(str(r[iR])!==k.region)bad(label,`région de ${str(r[iN])} : « ${str(r[iR])} » ≠ Konex « ${k.region} »`);
      if(Number(r[iC])!==k.cos)bad(label,`entreprises pilotées de ${str(r[iN])} : ${r[iC]} ≠ Konex ${k.cos}`)});
    if(R.length-1!==new Set(Object.values(EXP.cmos)).size)bad(label,`${R.length-1} CMO au lieu de ${Object.keys(EXP.cmos).length} dans Konex`)}
}
{const f=files.find(x=>x.label==='Liste de deux événements');const R=f?readX(f.f)[0].rows:[[]],H=R[0].map(str),iP=H.indexOf('Pilot CMO'),iR=H.indexOf('Région du CMO');
  const nRen=R.filter(r=>str(r[iP]).split(' / ').includes(setup.renamed)).length,nOld=R.filter(r=>str(r[iP]).split(' / ').includes(setup.renamed.replace(' (renommé)',''))).length;
  console.log(`CMO renommé dans l'export : ${nRen} ligne(s), ancien nom : ${nOld}`);
  if(!nRen||nOld)bad('Pilot CMO','le nom harmonisé du CMO n’est pas repris dans l’export')}
console.log(`\n${files.length} fichiers, ${checked} lignes contrôlées`);
problems.forEach(x=>console.log('✗ '+x));
const ok=!problems.length&&!errs.length&&files.length>=17;
console.log(ok?'OK':'ÉCHEC','ERR',errs);await b.close();process.exit(ok?0:1)})();
