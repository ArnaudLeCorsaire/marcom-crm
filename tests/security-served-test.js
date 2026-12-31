// Konex servi par konex_server.py : la page démarre sous la politique stricte, enregistre, importe, exporte ; rien n'est bloqué à tort. Données fictives.
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),os=require('os'),{spawn}=require('child_process');const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const res=[],errs=[];const ok=(n,v,x)=>{res.push(!!v);console.log(v?'ok ':'KO ',n,v||x===undefined?'':JSON.stringify(x).slice(0,500))};
(async()=>{const D=fs.mkdtempSync(path.join(os.tmpdir(),'kx-srv-')),PORT=8931;
const srv=spawn('python3',[path.join(__dirname,'..','konex_server.py')],{env:{...process.env,KONEX_DATA_DIR:D,KONEX_PORT:String(PORT)},stdio:'ignore'});await sleep(900);
const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:1366,height:768},acceptDownloads:true});const p=await ctx.newPage();
p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/status of 404/.test(m.text()))errs.push(m.text().slice(0,250))});p.on('dialog',d=>d.accept());const nf=[];p.on('response',r=>{if(r.status()===404&&!/^\/api\/kv\//.test(new URL(r.url()).pathname))nf.push(new URL(r.url()).pathname+new URL(r.url()).search)});
const until=async(f,a,n=80)=>{for(let i=0;i<n;i++){if(await p.evaluate(f,a).catch(()=>false))return true;await sleep(250)}return false};
const login=async()=>{await p.goto(`http://127.0.0.1:${PORT}/`);await until(()=>!!document.querySelector('[data-lk-role]'));await p.click('[data-lk-role=admin]');await sleep(500);await p.fill('#lkPw','adminpass2026');if(await p.locator('#lkPw2').count())await p.fill('#lkPw2','adminpass2026');await p.click('#lockBtn');await p.waitForSelector('#lock',{state:'hidden',timeout:60000});await sleep(1200)};
try{
const r=await ctx.request.get(`http://127.0.0.1:${PORT}/`),csp=r.headers()['content-security-policy']||'',ss=(csp.match(/script-src [^;]*/)||[''])[0];
ok('en-tête : scripts limités à des empreintes',/sha256-/.test(ss)&&!/unsafe-inline/.test(ss),ss);
await login();ok('la page démarre en mode serveur',await p.evaluate(()=>!!window.KONEX_SERVER&&!!KXD));
await p.evaluate(()=>goView('builder'));await until(()=>!!document.getElementById('bFrame'));await sleep(1500);
const FA=()=>p.frames().find(x=>x!==p.mainFrame());ok('le module d’import démarre',await FA().evaluate(()=>typeof readAnySheets==='function').catch(()=>false));
const x=await p.evaluate(async()=>{const s=xlsxBook([{name:'F',rows:[['Prénom','Nom','E-mail','Société','Présence'],['Ana','Testard','ana@acme.example','Acme','Présent'],['Luc','Fictif','luc@beta.example','Beta','Absent']]}]),u=new Uint8Array(s instanceof Blob?await s.arrayBuffer():s);let o='';u.forEach(c=>o+=String.fromCharCode(c));return btoa(o)});
await FA().locator('#fileIn').setInputFiles([{name:'Soiree test - 2025-05-20.xlsx',mimeType:'application/octet-stream',buffer:Buffer.from(x,'base64')}]);
await until(()=>document.getElementById('bFrame').contentWindow.document.body.innerText.length>50);for(let i=0;i<12;i++){await sleep(300);if(await FA().locator('#modal:not([hidden]) #mOk').count())await FA().click('#modal #mOk')}await FA().evaluate(()=>{const q=S.files.filter(f=>f.adm==='q');q.forEach(f=>f.adm='low');if(q.length)changed()});
ok('un classeur importé arrive dans Konex',await until(()=>PEOPLE.some(x=>x.nom==='Testard')),await p.evaluate(()=>PEOPLE.length));
const dl=p.waitForEvent('download',{timeout:20000}).catch(()=>null);await p.evaluate(()=>download('a;b','essai.csv'));const f=await dl;ok('export : téléchargé',!!f&&/essai\.csv/.test(f.suggestedFilename()));await sleep(700);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
ok('export : copie rangée dans le dossier de la personne',walk(D).some(x=>/exports\/[^/]+\/.*essai.*\.csv$/.test(x)),walk(D).map(x=>x.slice(D.length)));
await p.evaluate(()=>saveVault(true));await sleep(1200);ok('sur le disque du serveur : aucun nom en clair dans les espaces',walk(D).filter(x=>/espaces/.test(x)).length>0&&!walk(D).filter(x=>/espaces/.test(x)).some(x=>/Testard|acme\.example/.test(fs.readFileSync(x,'latin1'))));
await login();ok('rechargée : les données reviennent',await until(()=>PEOPLE.some(x=>x.nom==='Testard')));
ok('aucune erreur, rien de bloqué à tort',!errs.length&&!nf.length,[...new Set(errs),...nf].slice(0,8));
}catch(e){ok('arrêt : '+e.message.slice(0,300),false)}
console.log(`\n${res.filter(Boolean).length} ok, ${res.filter(x=>!x).length} KO`);await b.close();srv.kill();fs.rmSync(D,{recursive:true,force:true});process.exit(res.every(Boolean)?0:1)})();
