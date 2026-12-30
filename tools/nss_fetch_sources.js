/* nss_fetch_sources.js: downloads list A of Blueprint/NSS_DOWNLOADS.md and keeps MANIFEST.json up to date.
 * Run:  node tools/nss_fetch_sources.js [--list] [--max-mb N] [--only TEXT[,TEXT]] [--to FOLDER]
 * Skips files already there. A PDF, JPG or PNG is kept only if it is one; a web page sent in place of a file is thrown away. Needs curl. */
'use strict';
const fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto'),{spawnSync}=require('child_process');
{const A=process.argv.slice(2);for(let i=0;i<A.length;i++){if(A[i]==='--list')continue;if(!['--max-mb','--only','--to'].includes(A[i])||!A[i+1]||A[i+1].startsWith('--')){console.error('Not understood: '+A[i]+'. Nothing downloaded. Use [--list] [--max-mb N] [--only TEXT[,TEXT]] [--to FOLDER]');process.exit(2)}i++}}
const arg=k=>{const i=process.argv.indexOf(k);return i<0?null:process.argv[i+1]};
const LIST=process.argv.includes('--list'),MAX=arg('--max-mb')===null?Infinity:Number(arg('--max-mb'));
if(Number.isNaN(MAX)){console.error('--max-mb needs a number');process.exit(2)}
const ONLY=(arg('--only')||'').split(',');
const DIR=path.resolve(arg('--to')||path.join(os.homedir(),'dev/Reactor_Dynamics/inbox/sources/savannah'));
const md=fs.readFileSync(path.join(__dirname,'../Blueprint/NSS_DOWNLOADS.md'),'utf8');
const rows=md.split('## List A')[1].split('\n## ')[0].split('\n').filter(l=>/^\| .*(https?:|archive:|commons:)/.test(l)).filter(l=>ONLY.some(t=>l.split('|')[1].includes(t))).map(l=>{const c=l.split('|').map(s=>s.trim());return{name:c[1],mb:Number(c[2]),src:c[3],what:c[4]}});
const curl=a=>spawnSync('curl',['-sS','-f','-L','-A','source-list-fetch/1.0',...a],{encoding:'utf8',maxBuffer:1<<26});
const json=u=>{const r=curl(['-m','60',u]);if(r.status)throw new Error(r.stderr.trim());return JSON.parse(r.stdout)};
const safe=s=>s.replace(/[^\w.,()& -]/g,'_').replace(/^\.+/,'_');
function expand(r){ // one row to a list of files
  if(r.src.startsWith('archive:')){const id=r.src.slice(8);return json('https://archive.org/metadata/'+id).files.filter(f=>f.source==='original'&&/^\d\d - .*\.jpg$/.test(f.name)).map(f=>({rel:path.join(r.name,safe(f.name)),url:'https://archive.org/download/'+id+'/'+encodeURIComponent(f.name),bytes:Number(f.size),what:r.what}))}
  if(r.src.startsWith('commons:')){const q=new URLSearchParams({action:'query',generator:'categorymembers',gcmtitle:'Category:'+r.src.slice(8),gcmtype:'file',gcmlimit:'100',prop:'imageinfo',iiprop:'url|size|extmetadata',format:'json'});
    return Object.values(json('https://commons.wikimedia.org/w/api.php?'+q).query.pages).map(p=>{const i=p.imageinfo[0],m=i.extmetadata||{};return{rel:path.join(r.name,safe(p.title.replace(/^File:/,''))),url:i.url,bytes:i.size,what:r.what,page:i.descriptionurl,license:(m.LicenseShortName||{}).value,author:((m.Artist||{}).value||'').replace(/<[^>]*>/g,'').trim()}})}
  return[{rel:safe(r.name),url:r.src,bytes:null,what:r.what}]}
const MAGIC={'.pdf':b=>b.includes('%PDF-'),'.jpg':b=>b[0]===0xff&&b[1]===0xd8,'.png':b=>b[0]===0x89};
const head=f=>{const h=fs.openSync(f,'r'),b=Buffer.alloc(1024),n=fs.readSync(h,b,0,1024,0);fs.closeSync(h);return b.subarray(0,n)};
const sha=f=>{const h=crypto.createHash('sha256'),d=fs.openSync(f,'r'),b=Buffer.alloc(1<<20);let n;while((n=fs.readSync(d,b,0,b.length,null))>0)h.update(b.subarray(0,n));fs.closeSync(d);return h.digest('hex')};
const MAN=path.join(DIR,'MANIFEST.json'),man=fs.existsSync(MAN)?JSON.parse(fs.readFileSync(MAN,'utf8')):{};
const save=()=>{fs.writeFileSync(MAN+'.tmp',JSON.stringify(man,null,1)+'\n');fs.renameSync(MAN+'.tmp',MAN)};
console.log((LIST?'PLAN ONLY. ':'')+rows.length+' rows, folder '+DIR);
let got=0,had=0,skip=0,bad=[];
for(const r of rows){
  if(LIST){const one=!/^(archive|commons):/.test(r.src),there=fs.existsSync(path.join(DIR,safe(r.name)));console.log((r.mb>MAX?'  too big ':there?(one?'  have    ':'  started '):'  get     ')+String(r.mb).padStart(4)+' MB  '+r.name);continue}
  if(r.mb>MAX){skip++;continue}
  let files;try{files=expand(r)}catch(e){bad.push(r.name+': '+e.message);continue}
  for(const f of files){const to=path.join(DIR,f.rel);if(fs.existsSync(to)){had++;continue}
    fs.mkdirSync(path.dirname(to),{recursive:true});const part=to+'.part';console.log('  getting '+f.rel);
    if(/wikimedia\.org/.test(f.url))spawnSync('sleep',['90']); // Wikimedia answers 429 when files are asked for back to back
    const get=()=>curl(['--retry','3','--connect-timeout','30','--speed-limit','1000','--speed-time','60','-C','-','-o',part,f.url]);
    let c=get();if(c.status===22&&fs.existsSync(part)){fs.unlinkSync(part);c=get()} // a finished .part cannot be resumed: start it over
    if(c.status){bad.push(f.rel+': '+(c.stderr.trim()||'curl '+c.status));continue} // the .part file stays, so the next run goes on from there
    const n=fs.statSync(part).size,ok=MAGIC[path.extname(to).toLowerCase()];
    if((f.bytes&&n!==f.bytes)||(ok&&!ok(head(part)))||/^\s*<(!doctype html|html)/i.test(head(part).toString('latin1'))){fs.unlinkSync(part);bad.push(f.rel+': not the expected file ('+n+' bytes)');continue}
    fs.renameSync(part,to);man[f.rel]={url:f.url,what:f.what,bytes:n,sha256:sha(to),got:new Date().toISOString().slice(0,10),...(f.license?{license:f.license,author:f.author,page:f.page}:{})};save();got++}}
if(!LIST){ // files saved by hand get a record too
  const walk=d=>fs.readdirSync(path.join(DIR,d),{withFileTypes:true}).flatMap(e=>e.name.startsWith('.')?[]:e.isDirectory()?walk(path.join(d,e.name)):e.isFile()?[path.join(d,e.name)]:[]);
  let add=0;for(const f of walk('').filter(f=>!/^(text\/|savannah\.db)/.test(f)))if((!man[f]||man[f].bytes!==fs.statSync(path.join(DIR,f)).size)&&!/(^MANIFEST\.json(\.tmp)?|\.part)$/.test(f)){const p=path.join(DIR,f);man[f]={url:null,what:'saved by hand or before the script',bytes:fs.statSync(p).size,sha256:sha(p),got:null};add++}
  save();console.log('\n'+got+' downloaded, '+had+' already there, '+skip+' rows over the size limit, '+add+' other files added to the manifest');
  if(bad.length){console.log('FAILED, run again or use a browser:\n  '+bad.join('\n  '));process.exitCode=1}}
