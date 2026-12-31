// Sécurité de Konex.html : attaques simulées (fichiers piégés, base partagée falsifiée, mots de passe, verrouillage). Données fictives.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os'),{execFileSync}=require('child_process');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const HTML=path.join(__dirname,'..','Konex.html'),URL_='file://'+HTML;
const res=[],errs=[];const ok=(n,v,x)=>{res.push(!!v);console.log(v?'ok ':'KO ',n,v||x===undefined?'':JSON.stringify(x).slice(0,600))};
const FS=new Map();let T=1;
(async()=>{const b=await chromium.launch();
let answer=()=>true;const asked=[];
const mk=async(share)=>{const ctx=await b.newContext({viewport:{width:1366,height:768},acceptDownloads:true});
  if(share){await ctx.exposeBinding('mfsGet',(_,p)=>FS.has(p)?FS.get(p):null);await ctx.exposeBinding('mfsSet',(_,p,d)=>{FS.set(p,{data:d,t:T++});return true});
    await ctx.exposeBinding('mfsList',(_,pre)=>[...FS.keys()].filter(k=>k.startsWith(pre)&&!k.slice(pre.length).includes('/')).map(k=>k.slice(pre.length)));await ctx.addInitScript({path:path.join(__dirname,'mockfs-shared.js')})}
  const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message+' '+String(e.stack).split('\n').slice(1,4).join(' < ').replace(/file:\S*Konex.html/g,'')));p.on('dialog',d=>{asked.push(d.message());const a=answer(d);a===false?d.dismiss():d.accept(typeof a==='string'?a:undefined)});return p};
const until=async(p,f,a,n=80)=>{for(let i=0;i<n;i++){if(await p.evaluate(f,a).catch(()=>false))return true;await sleep(250)}return false};
const screen=async(p,role)=>{await p.goto(URL_);await until(p,()=>!!document.querySelector('[data-lk-role]'));await p.click(`[data-lk-role=${role}]`);await sleep(200)};
const enter=async(p,pw)=>{await p.fill('#lkPw',pw);if(await p.locator('#lkPw2').count())await p.fill('#lkPw2',pw);await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:60000});await sleep(900)};
const PWA='Tournesol-2026',PWS='Coquelicot-2026';

/* ---------- 0. page ---------- */
let chk='';try{chk=execFileSync('python3',[path.join(__dirname,'..','tools','csp.py'),'--check'],{encoding:'utf8'})}catch(e){chk='PERIME'}
ok('empreintes des scripts à jour (tools/csp.py)',/à jour/.test(chk),chk);
const bad=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'kx-')),'Konex.html');fs.writeFileSync(bad,fs.readFileSync(HTML,'utf8').replace("const PW_ITER=600000","const PW_ITER=310000"));
{const p=await mk();await p.goto('file://'+bad);await sleep(5600);ok('fichier modifié : le programme ne démarre pas et le dit',await p.locator('#kxBoot').isVisible()&&!(await p.locator('[data-lk-role]').count()));await p.context().close()}

/* ---------- 1. mots de passe ---------- */
const A=await mk(true);await screen(A,'admin');
const weak=['court1','aaaaaaaaaaaa1','motdepasse2026','Konex123456789','longsansaucunchiffre','123456789012'];const pass=[];
for(const w of weak){await A.fill('#lkPw',w);await A.fill('#lkPw2',w);await A.click('#lockBtn');await sleep(120);if(!(await A.locator('#lockErr').textContent()))pass.push(w)}
ok('mots de passe faibles refusés',!pass.length,pass);ok('écran de départ : pas de message d’erreur de démarrage',!(await A.locator('#kxBoot').count()));
await enter(A,PWA);
ok('nouveau coffre : 600 000 tours',await A.evaluate(async()=>{await saveVault(true);return (await KV.get('vault')).iter===600000}));

/* base fictive avec textes piégés */
const X=`"'><img src=x data-pwn onerror="window.__pwn=1"><script>window.__pwn=1<\/script>`;
await A.evaluate(X=>{const r=(i,o)=>({prenom:'Prénom'+i,nom:'Zorglub'+i,email:`p${i}@acme.example`,societe:'Société '+(i%3),poste:'Directeur',event:'Soirée '+(i%2),date:'2025-0'+(1+i%2)+'-10',dateEnd:'',lieu:'Bruxelles',present:true,reg:true,status:'Présent',cmo:'Dubois Claire',ext:{},src:'s1',...o});
  applyState({sources:[{id:'s1',name:'invites.xlsx',sheet:'F',ext:'xlsx',date:'2025-03-01T00:00:00Z',n:8,skipped:0,cols:[],fallback:''}],rows:[...Array(8).keys()].map(i=>r(i)).concat([r(20,{nom:'Piège'+X,poste:X,lieu:'Ici'+X,societe:'Boîte'+X,event:'Gala'+X,cmo:'Nom'+X,ext:{['Champ'+X]:X}}),r(21,{nom:'constructor',prenom:'__proto__',societe:'__proto__'}),r(22,{nom:'toString',prenom:'',societe:'constructor',event:'__proto__'})]),notes:{},evmeta:{},
    ref:{name:'ref.xlsx',at:1,rows:[['100001','Société 0','Dubois Claire'],['100002','Boîte'+X,'Nom'+X],['100003','constructor','constructor'],['100004','__proto__','__proto__']].map(([rmpm,group,cmo])=>({rmpm,group,top:'1',rcms:'',strat:'',core75:'',gsc:'',gnpc:'',sector:'X'+X,coverage:'',covCountry:'Belgique',cmCountry:'Belgique',cmo,rcmSales:'',pole:'Bruxelles'+X,extra:{},cmoL:cmo}))}});rebuild();saveVault()},X);
const tour=p=>p.evaluate(async()=>{let n=0,bad=[];const c=w=>{const k=document.querySelectorAll('[data-pwn]').length;if(k){n+=k;bad.push(w)}};
  for(const v of VIEWS){if(v==='builder')continue;try{goView(v);c(v)}catch(e){bad.push(v+' '+e.message)}}
  for(const[ty,l]of[['person',PEOPLE],['company',COMPANIES],['cmo',CMOS],['event',EVSTATS.map(s=>s.e)]])for(const o of l){try{openFiche(ty,o.id);c(ty);closeDrawer()}catch(e){bad.push(ty+' '+e.message)}}
  await new Promise(r=>setTimeout(r,300));return{n,bad:[...new Set(bad)].slice(0,8),pwn:!!window.__pwn}});
ok('la base piégée contient des CMO',await A.evaluate(()=>CMOS.length)>=3);
{const r=await tour(A);ok('fichier importé piégé : rien ne s’injecte, tous les écrans s’ouvrent',!r.n&&!r.bad.length&&!r.pwn,r)}
ok('code étranger bloqué par le navigateur, même injecté dans la page',await A.evaluate(async X=>{const d=document.createElement('div');d.innerHTML=X;document.body.append(d);const s=document.createElement('script');s.textContent='window.__pwn=2';document.body.append(s);const a=document.createElement('a');a.href='javascript:window.__pwn=3';document.body.append(a);a.click();await new Promise(r=>setTimeout(r,400));const v=window.__pwn;d.remove();s.remove();a.remove();return !v},X));
ok('liens : pas d’en-têtes glissés dans une adresse, pas de javascript:',await A.evaluate(()=>mailtoU('a@b.be?bcc=x@y.z&body=1')==='mailto:a@b.be%3Fbcc%3Dx@y.z%26body%3D1'&&safeUrl('javascript:alert(1)').startsWith('https://')));

/* ---------- 2. exports ---------- */
ok('CSV : aucune cellule lue comme une formule',await A.evaluate(()=>['=1+1',' =1+1','+cmd|x','@SUM(1)','-2+3','\uff1d1+1','\t=1','\n=1'].every(v=>csvCell(v).replace(/^"/,'').startsWith("'"))&&csvCell('a,=1')==='"a,=1"'&&csvCell('-12,5')==='"-12,5"'&&csvCell('12')==='12'));
ok('copie vers Excel : même protection',await A.evaluate(()=>{const s=secTable({head:['A'],num:[],rows:[{cells:['=1+1']},{cells:['12 %']}]});return s.html.includes('>&#39;=1+1<')&&s.tsv==="A\n'=1+1\n12 %"}));
ok('calendrier : un nom ou un e-mail piégé n’ajoute pas de ligne',await A.evaluate(()=>{const P={meta:{id:'pl-x',name:'Soirée\rATTACH:http://x',date:'2026-01-10'},g:{a:{email:'a@b.be\r\nATTENDEE:mailto:x@y.z',name:'N";ROLE=CHAIR:x\r\nX-A:1',at:'2026',by:'z'}},d:{},s:{},r:{}};const s=eventIcs({e:EVSTATS[0].e},P,true).replace(/\r\n /g,'');return!/^(ATTACH|X-A)/m.test(s)&&!/\r(?!\n)/.test(s)&&(s.match(/^ATTENDEE/gm)||[]).length===1&&!/;ROLE=CHAIR/.test(s.replace(/"[^"]*"/g,''))}));

/* ---------- 3. classeurs piégés ---------- */
const HD=fs.mkdtempSync(path.join(os.tmpdir(),'kx-'));execFileSync('python3',[path.join(__dirname,'make-hostile.py'),HD]);const H=n=>fs.readFileSync(path.join(HD,n)).toString('base64');
await A.evaluate(()=>goView('builder'));await until(A,()=>!!document.getElementById('bFrame'));await sleep(1500);const FA=()=>A.frames().find(x=>x!==A.mainFrame());
ok('le module « Importer et contrôler » démarre',await FA().evaluate(()=>typeof readXlsx==='function'&&typeof S==='object').catch(()=>false));
const rd=(fr,d)=>fr.evaluate(async d=>{const s=atob(d),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);try{const r=await readXlsx(u.buffer);return JSON.stringify(r).length}catch(e){return e.message}},d);
{const r=[await rd(A,H('bombe.xlsx')),await rd(FA(),H('bombe.xlsx'))];ok('fichier qui se déroule en 700 Mo : lecture arrêtée (les deux lecteurs)',r.every(x=>x==='zipbomb'),r)}
{const t=Date.now(),r=[await rd(A,H('colonne.xlsx')),await rd(FA(),H('colonne.xlsx'))];ok('colonne impossible : ignorée tout de suite',r.every(x=>typeof x==='number')&&Date.now()-t<3000,r)}
{const r=await rd(A,H('entites.xlsx'));ok('entités XML en cascade : sans effet',r<1000||typeof r==='string',r)}
const any=(fr,n)=>Promise.race([fr.evaluate(async([d,n])=>{const s=atob(d),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);try{if(/msg$/.test(n)){filePreview(n,u);return'lu'}const r=await readAnySheets(u.buffer,n);return r.reduce((a,x)=>a+x.rows.length*(x.rows[0]||[]).length,0)>2e7?'TROP':'lu'}catch(e){return e.code||e.message}},[H(n),n]),sleep(15000).then(()=>'BLOQUÉ')]);
{const bad=[];for(const n of['feuilles.xlsx','large.csv','repete.ods','taille.xls','mini.xls','secteur.xls','boucle.xls','tronque.xls'])if(/BLOQ|TROP/.test(await any(FA(),n)))bad.push(n);for(const n of['taille.msg','mini.msg','secteur.msg','boucle.msg','tronque.msg'])if(/BLOQ/.test(await any(A,n)))bad.push(n);ok('13 fichiers .xlsx .csv .ods .xls .msg fabriqués pour figer Konex : aucun n’y arrive',!bad.length,bad)}

/* ---------- 4. base partagée ---------- */
const KEY='Cle-equipe-du-test-26';
const join=async(p,create,name)=>{await p.evaluate(c=>{shJoin(c)},create);await p.waitForSelector('#shModal:not([hidden])');if(await p.locator('#sh_name').count())await p.fill('#sh_name',name);await p.fill('#sh_pass',KEY);if(await p.locator('#sh_pass2').count())await p.fill('#sh_pass2',KEY);await p.click('#shOk');await until(p,()=>SHCFG&&SHARE.ed&&!SHARE.busy);await sleep(700)};
await A.evaluate(()=>{ROWS=ROWS.slice(0,8);goView('share');rebuild()});await join(A,true,'Alice Admin');
const B=await mk(true);await screen(B,'standard');await enter(B,PWS);await join(B,false,'Bob Commercial');
ok('base partagée : le poste standard reçoit la base',await B.evaluate(()=>PEOPLE.length)===await A.evaluate(()=>PEOPLE.length));
ok('clé d’équipe : 600 000 tours',JSON.parse(FS.get('root/marcom-equipe.json').data).iter===600000);
const pid=await B.evaluate(()=>PEOPLE[0].id);
await B.evaluate(id=>{PMETA[id]={...(PMETA[id]||{}),phone:'+32 470 11 22 33'};saveVault()},pid);await sleep(2600);
await A.evaluate(()=>shSync(true));ok('contribution normale : reçue',await until(A,id=>(PMAP[id]||{}).phone==='+32 470 11 22 33',pid));
const cf=[...FS.keys()].find(k=>/contributions\/.+\.mcj$/.test(k)&&FS.get(k).data.length>10),buid=path.basename(cf,'.mcj');
/* un collègue muni de la clé d'équipe écrit à la main dans le dossier */
const forge=(obj)=>A.evaluate(async o=>JSON.stringify({format:'marcom-contrib',v:1,...await encK(new TextEncoder().encode(o),SHARE.key)}),typeof obj==='string'?obj:JSON.stringify(obj));
const put=(k,data)=>FS.set(k,{data,t:T++});const at=new Date().toISOString(),keep=FS.get(cf).data;
put(cf,await forge({uid:buid,name:'Bob Commercial',ops:[{s:'pmeta',k:pid,f:{phone:'999'},q:900,at}]}));
await A.evaluate(()=>shSync(true));await sleep(600);
ok('contribution au nom d’un autre : écartée et signalée',await A.evaluate(id=>{goView('share');return PMAP[id].phone!=='999'&&!!document.querySelector('[data-x="sh-ctrust"]')},pid));
put(cf,keep);await A.evaluate(()=>shSync(true));await sleep(500);ok('le vrai fichier revient : plus d’alerte',await A.evaluate(()=>{goView('share');return!document.querySelector('[data-x="sh-ctrust"]')}));
const ids=await A.evaluate(()=>({co:COMPANIES[0].id,cmo:CMOS[0].id.replace(/^cmo:/,''),ev:EVSTATS[0].e.id,p:PEOPLE[1].id}));
const ops=[{s:'note',k:'__proto__',id:'z',v:{id:'z',text:'x'}},{s:'note',k:'constructor',id:'z',v:{id:'z',text:'x'}},{s:'pmeta',k:ids.p,f:{nom:{a:1},prenom:[1],email:12,societe:{},poste:X}},{s:'cmeta',k:ids.co,f:{name:{},website:{},sector:[],address:X}},{s:'cmo',k:ids.cmo,f:{name:{},team:{}}},
  {s:'man',k:'mZ',v:{mid:'mZ',manual:true,prenom:{},nom:5,email:[],societe:{},event:{},date:7}},{s:'evm',k:ids.ev,f:{name:{},date:{},desc:5,lieu:X}},{s:'photo',k:ids.p,v:'data:image/png;base64,AA")\'><img data-pwn>'},{s:'mrg',k:'p|__proto__',v:{to:'x'}},{s:'plan',k:'pl-z\u0001meta',v:{name:{},date:{},status:1}},{s:'plan',k:'__proto__\u0001meta',v:{name:'x'}}]
  .map((o,i)=>({...o,q:i+1,at:i%2?'9999-01-01T00:00:00Z':at}));
put('root/contributions/pirate1.mcj',await forge({uid:'pirate1',name:'Pirate'+X,ops:ops.concat([null,5,{q:'x'},{q:1e308,at}])}));
put('root/contributions/pirate2.mcj',await forge('{"uid":"pirate2","name":"P","ops":[{"s":"pmeta","k":"'+ids.p+'","q":1,"at":"'+at+'","f":{"__proto__":{"pollue":1}}}]}'));
put('root/contributions/pirate3.mcj',await forge({uid:buid,name:'Bob',ops:[{s:'pmeta',k:pid,f:{phone:'888'},q:999,at}]}));
put('root/contributions/pirate4.mcj','{"iv":"x","ct":');
for(const[n,p]of[['administrateur',A],['standard',B]]){await p.evaluate(()=>shSync(true));await sleep(1200);const r=await tour(p);
  ok(`contributions hostiles, poste ${n} : ni blocage, ni injection`,!r.n&&!r.bad.length&&!r.pwn&&await p.evaluate(()=>!SHARE.err&&!({}).pollue&&PEOPLE.length>5),[r,await p.evaluate(()=>SHARE.err)]);
  ok(`contributions hostiles, poste ${n} : usurpation d’identifiant ignorée`,await p.evaluate(id=>PMAP[id].phone!=='888',pid))}
for(const i of[1,2,3,4])FS.delete(`root/contributions/pirate${i}.mcj`);
/* fausse édition publiée */
const ED='root/edition.mcb',good=FS.get(ED).data;
const fake=(o={})=>B.evaluate(async([o,X])=>{const body={state:{...shSharedState(),pmeta:{[PEOPLE[0].id]:{nom:'FAUX'}}},photos:{[PEOPLE[1].id]:`x')"><img src=x data-pwn onerror="window.__pwn=1">`},consumed:{}};
  const e=await encK(shBytes(body),SHARE.key);let E={format:'marcom-edition',v:1,n:50,at:new Date().toISOString(),by:'Alice Admin',byId:'x',cons:{},...e,...o.top};
  if(o.sign){const kp=await crypto.subtle.generateKey(ECDSA,true,['sign','verify']);E.pub=await pubJwk(kp.publicKey);E.sig=await ufSign(kp.privateKey,shBodyE(E))}return JSON.stringify(E)},[o,X]);
const faux=()=>B.evaluate(()=>({faux:PEOPLE.some(p=>p.nom==='FAUX'),hold:SHARE.hold&&SHARE.hold.why,ban:!document.getElementById('shBanner').hidden}));
for(const[n,mkE,why]of[['sans signature',()=>fake(),'nosig'],['signée par un inconnu',()=>fake({sign:1}),'newkey'],['officielle retouchée',async()=>JSON.stringify({...JSON.parse(good),n:60,by:'X'}),'badsig']]){put(ED,await mkE());await B.evaluate(()=>shSync(true));await sleep(700);const r=await faux();ok('fausse publication '+n+' : pas appliquée, signalée',!r.faux&&r.hold===why&&r.ban,r)}
/* retour en arrière */
put(ED,good);await A.evaluate(async()=>{await shPublish()});await sleep(600);await A.evaluate(async()=>{await shPublish()});await sleep(600);await B.evaluate(()=>shSync(true));await sleep(700);
ok('la vraie publication suivante passe sans question',await B.evaluate(()=>!SHARE.hold&&SHCFG.edN>=2));
put(ED,good);await B.evaluate(()=>{SHARE.ed=null;return shSync(true)});await sleep(700);ok('ancienne publication remise dans le dossier : pas appliquée',(await faux()).hold==='old',await faux());
answer=()=>false;await B.evaluate(()=>XACT['sh-trust']());ok('accepter demande une confirmation',await B.evaluate(()=>!!SHARE.hold));
answer=()=>true;put(ED,await fake({sign:1}));await B.evaluate(()=>shSync(true));await sleep(600);await B.evaluate(()=>XACT['sh-trust']());await sleep(1500);
{const r=await tour(B);ok('publication acceptée après vérification : appliquée, photo piégée écartée',(await faux()).faux&&!r.n&&!r.pwn,[await faux(),r])}
/* ---------- 5. sauvegardes ---------- */
ok('sauvegarde : nombre de tours falsifié refusé',await A.evaluate(async()=>{let n=0;for(const i of[1,1000,1e9,-5,'x',1.5]){try{await deriveKey('a',new Uint8Array(16),i)}catch(e){n++}}return n===6}));

/* ---------- 6. ancien coffre, verrouillage, essais ---------- */
const C=await mk();await screen(C,'admin');await enter(C,PWA);
await sleep(2500);await C.evaluate(async()=>{await saveVault(true);const pw='ancien88',salt=crypto.getRandomValues(new Uint8Array(16)),key=await deriveKey(pw,salt);NOTES={'m:x':[{id:'n1',text:'note gardée',date:'2025-01-01',author:'Zoé'}]};
  const e=await encK(vaultBytes(),key);await KV.set('vault',{v:2,salt:toB64(salt),...e});if(BFRAME)BFRAME.remove();BFRAME=null;BWIN=null;await bClear(BDB);localStorage.setItem('crm-pf',JSON.stringify({f:['x'],k:'a',v:'Zorglub'}));localStorage.setItem('konex-arno-miss',JSON.stringify([{q:'Où est Zorglub ?',at:'2025-01-01'}]))});
await screen(C,'admin');for(let i=0;i<4;i++){await C.fill('#lkPw','faux'+i);await C.click('#lockBtn');await until(C,n=>(JSON.parse(localStorage.getItem('konex-tries')||'{}').n||0)===n&&!document.getElementById('lockBtn').disabled,i+1)}
await C.fill('#lkPw','ancien88');await C.click('#lockBtn');await sleep(500);ok('après 4 erreurs : attente, même avec le bon mot de passe',/\d+ s/.test(await C.locator('#lockErr').textContent())&&await C.locator('#lock').isVisible());
await screen(C,'admin');await C.fill('#lkPw','ancien88');await C.click('#lockBtn');await sleep(1500);ok('recharger la page n’annule pas l’attente',await C.locator('#lock').isVisible());
await until(C,()=>!lkHeld());await enter(C,'ancien88');
ok('un coffre d’avant s’ouvre avec son mot de passe',await C.evaluate(()=>(NOTES['m:x']||[])[0].text==='note gardée'&&KEY_ITER===310000));
await sleep(700);ok('filtres et questions à Arno : plus en clair dans le navigateur',await C.evaluate(async()=>!Object.values(localStorage).some(v=>/Zorglub/.test(v))&&PF.v==='Zorglub'&&a3MissGet().length===1&&!/Zorglub/.test(JSON.stringify(await KV.get('uiv')))));
await C.evaluate(p=>rekeyLocal('ancien88',p),PWA);await sleep(900);ok('changer de mot de passe renforce l’ancien coffre',await C.evaluate(async()=>{await saveVault(true);return(await KV.get('vault')).iter===600000}));
await C.evaluate(()=>{openFiche('person',PEOPLE[0].id);return copyFiche_('person',PEOPLE[0]).catch(()=>{})});
const nm=await C.evaluate(()=>PEOPLE[0].nom);await C.evaluate(()=>lockApp(false));await sleep(900);
ok('verrouillé : clé et données effacées, page comprise',await C.evaluate(n=>!CRYPTO_KEY&&!window.__lastFiche&&!VROWS.bytes&&!STX_D&&!Object.keys(PMETA).some(k=>/zorg/.test(k))&&!document.body.innerText.includes(n)&&!document.getElementById('drawer').innerHTML,nm));
await enter(C,PWA);ok('rouvert avec le nouveau mot de passe, données et filtres intacts',await C.evaluate(()=>(NOTES['m:x']||[])[0].text==='note gardée'&&PF.v==='Zorglub'));
/* documents */
ok('document remplacé dans le dossier : pas ouvert',await C.evaluate(async()=>{const u=new TextEncoder().encode('bon'),d={id:'d-t1',sha:await kxSha(u),name:'a.txt',store:await fileSave('d-t1',u)};const a=new TextDecoder().decode(await fileLoad(d));await fileSave('d-t1',new TextEncoder().encode('faux'));let k='';try{await fileLoad(d)}catch(e){k=e.k}return a==='bon'&&k==='docSha'}));
ok('document programme (.exe, .lnk, .hta…) : refusé',await C.evaluate(async()=>{let n=0;for(const x of['a.exe','a.pdf.lnk','a.HTA','a.js ','a.scr.']){try{await fileLoad({id:'x',name:x,store:'local'})}catch(e){if(e.k==='docBad2')n++}}return n===5&&!DOC_BAD.test('note.docx')&&!DOC_BAD.test('invitation.html')}));
await C.evaluate(()=>{LAST_ACT=Date.now()-21*60000});await C.mouse.move(200,200);await C.mouse.move(210,220);ok('retour de veille : le premier geste verrouille',await until(C,()=>!CRYPTO_KEY&&!document.getElementById('lock').hidden,null,20));
await until(C,()=>!!document.querySelector('[data-lk="lreset"]'));answer=d=>d.type()==='prompt'?'oui':true;await C.click('[data-lk="lreset"]');await sleep(500);ok('« Tout effacer » demande de taper EFFACER',await C.evaluate(async()=>{KV_NAME=LOCAL_DB.admin;await KV.init();return!!(await KV.get('vault'))}));
answer=d=>d.type()==='prompt'?'effacer':true;await C.click('[data-lk="lreset"]');await sleep(800);ok('« EFFACER » efface bien',await C.locator('#lkPw2').count()===1);

ok('aucune erreur JavaScript',!errs.length,[...new Set(errs)].slice(0,8));
console.log(`\n${res.filter(Boolean).length} ok, ${res.filter(x=>!x).length} KO`);await b.close();process.exit(res.every(Boolean)?0:1)})().catch(e=>{console.log('KO  arrêt :',e.message.slice(0,500));process.exit(1)});
