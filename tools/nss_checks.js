/* nss_checks.js: runs the numbers in Blueprint/NSS_ENGINE_SPEC.md (draft 3). NOT the engine and NOT a gate.
 * Run:  node tools/nss_checks.js [path to the reactor-dynamics repo; default: this one]
 * Needs engines/pwr2/pwr2_water.js, pwr2_vtable.js and pwr2_core.js. US units inside, because every source is US.
 * The dynamic part is one combined boiler and loop, a lumped two-pass core, steel in two lumps. */
'use strict';
const path=require('path');const repo=path.resolve(process.argv[2]||path.join(__dirname,'..'));

const lib=function(repo){require(path.resolve(repo,'engines/pwr2/pwr2_water.js'));const W=globalThis.RD.pwr2.water;const f2c=f=>(f-32)/1.8,c2f=c=>c*1.8+32,psi=6.894757e-3,BTU=1/2.326;
return{W,Psat:T=>W.P_sat(f2c(T))/psi,Tsat:p=>c2f(W.T_sat(p*psi)),hl:(T,p)=>W.h_l(f2c(T),p*psi)*BTU,rho:(T,p)=>W.rho_l(f2c(T),p*psi)*.062428,hg:p=>W.h_g(p*psi)*BTU,rhog:p=>W.rho_v_sat(p*psi)*.062428,MW:3.412142e6}};

const C=lib(repo);

console.log('\n\n=================== STATIC');
(function(){




const W=globalThis.RD.pwr2.water;
const f2c=f=>(f-32)/1.8,c2f=c=>c*1.8+32,psi=6.894757e-3;
const Psat=T=>W.P_sat?W.P_sat(f2c(T))/psi:bis(p=>c2f(W.T_sat(p*psi))-T,20,2500);
const Tsat=p=>c2f(W.T_sat(p*psi));
function bis(f,a,b){for(let i=0;i<80;i++){const m=(a+b)/2;(f(a)*f(m)<=0)?b=m:a=m}return (a+b)/2}
const BTU=1/2.326;
const hl=(T,p)=>W.h_l(f2c(T),p*psi)*BTU, rho=(T,p)=>W.rho_l(f2c(T),p*psi)*0.0624280;
const hg=p=>W.h_g(p*psi)*BTU;
const cent0=7.509e-5,MW=3.412142e6; const f1=x=>x.toFixed(1),f2=x=>x.toFixed(2),f3=x=>x.toFixed(3);

const P=1750;
console.log('\n1 HEAT BALANCE  m=9.38e6, 495.7/520.3 F ->',f2(9.38e6*(hl(520.3,P)-hl(495.7,P))/MW),'MW;  497.4/518.6 ->',f2(9.38e6*(hl(518.6,P)-hl(497.4,P))/MW),'MW');
console.log('  no-load steam pressure at 508 F:',f1(Psat(508)),'psia;  pressurizer Tsat(1750 psia)=',f1(Tsat(1750)),'F');
console.log('  steam carries: 307400 lb/hr, 460 psia, 345 F feed ->',f1(307400*(hg(460)-hl(345,600))/MW),'MW');
console.log('\n2 BOILER UA FROM TESTS (LMTD, both boilers)');
const tests=[['RST 76 MW 4 pumps',76,508,494,1],['RST 55 MW 3 pumps',55,508,556,.80],['RST 40 MW 2p 2 loops',40,507.5,571,.60],['trial 69.5 MW stbd drum',69.5,508,525,1],['trial 75.7 MW stbd drum',75.7,508,497,1],['1260 list 69 MW',69,508,460,1]];
for(const [n,q,ta,ps,fl] of tests){const cp=1.18,dt=q*MW/(9.38e6*fl*cp),th=ta+dt/2,tc=ta-dt/2,ts=Tsat(ps);const lm=dt/Math.log((th-ts)/(tc-ts));console.log('  ',n.padEnd(26),'Tsat',f1(ts),'LMTD',f1(lm),'UA',(q*MW/lm/1e6).toFixed(2),'e6 Btu/hr-F  q/A',Math.round(q*MW/7972))}
console.log('\n3 VOLUMES FROM TRANSIT TIMES (1260 table, 4 pumps, 8.63e6 lb/hr)');
const seg=[['pump leg and inlet  ',1.36,496],['pass 1 (shields) ',4.15,496],['pass 2',.62*7.05/8.63,500],['turn, lower plenum',3.38*7.6/8.63,503],['pass 3',.77*6.30/8.63,512],['upper plenum',7.32,520],['hot legs, inlet head',1.66,520],['boiler tubes',1.78,508],['boiler outlet head',1.56,496]];
let V=0,M=0;for(const [n,t,T] of seg){const m=8.63e6/3600*t,v=m/rho(T,P);V+=v;M+=m;console.log('  ',n.padEnd(26),f1(v),'ft3',Math.round(m),'lb')}
console.log('   total',f1(V),'ft3',Math.round(M),'lb; UFSAR 1290 to 1375 less 62 pressurizer water. boiler tubes by geometry (812 x 25 ft x 0.606 in, two):',f1(2*812*25*Math.PI/4*(.606/12)**2));
/* 3b: drum from SA1 Figure 23 (scans 161 to 164): 55.7 in outside, 144 in straight, 2:1 ends. Level zero is 2.8 in below center (midpoint of the nozzle pairs).
 * Wall 1.85 in is scaled from HAER sheet 15.
 * 227 ft3 operating and 355 full leave 128 ft3 of steam space, which fixes the gauge level that 227 belongs to. */
{const rf=p=>W.rho_l_sat(f2c(Tsat(p)))*.062428,r8=rf(490),r2=rf(655);console.log('\n3b BOILER DRUM and contents at constant mass: 490 psia and +2.0 in at 80 %, 655 psia and -9.5 in at 20 %');
for(const wall of [1.5,1.85,2.5]){const D=(55.7-2*wall)/12,R=D/2,Lc=12;
 const V=h=>Lc*(R*R*Math.acos(1-h/R)-(R-h)*Math.sqrt(Math.max(0,h*(D-h))))+Math.PI*h*h*(1.5*D-h)/6,A=h=>Lc*2*Math.sqrt(h*(D-h))+Math.PI*h*(D-h)/2,at=g=>R+(g-2.8)/12;
 const h0=bis(h=>V(D)-V(h)-128,.01,D-.01),steam=(g,m,r)=>f1(227+V(at(g))-V(h0)-m/r);
 console.log('   wall',wall,'in: drum',Math.round(V(D)),'ft3; 227 ft3 is at gauge',f1((h0-R)*12+2.8),'in; surface',Math.round(A(at(2))),'to',Math.round(A(at(-9.5))),'ft2, mean',f1((V(at(2))-V(at(-9.5)))/11.5*12)+'; feed lost at 80 MW, +2 to -11.5 in takes',Math.round((V(at(2))-V(at(-11.5)))*r8/(153700/3600)),'s');
 for(const m of [8500,9700])console.log('     ',m,'lb: steam',steam(-9.5,m,r2),'ft3 at 20 %,',steam(2,m,r8),'at 80 %')}
 console.log('   open surface only 40 ft2: feed lost takes',Math.round(13.5*40/12*r8/(153700/3600)),'s')}
/* 3c: hand balance of loop natural circulation. Boiler center 1.0 ft above core center (HAER 15, 16); losses are the pump network's; x2.4 adds the four stopped pumps at their running resistance. */
{const b=(rho(500,P)-rho(516,P))/16/rho(508,P),lb=60/7.4805*rho(508,P);console.log('\n3c NATURAL CIRCULATION through both loops, pumps off (thousand gpm law, 100 % = 9.38e6 lb/hr)');
for(const [dz,k] of [[1,1],[1,2.4],[.5,2.4],[1.5,2.4]])console.log('   height',dz,'ft, loss x'+k+':',[.8,2,4].map(Q=>{const dT=q=>Q*MW/(q*1000*lb*1.18),q=bis(q=>dz*b*dT(q)-k*(.661*q*q/4+.097*q*q),1e-3,5);return Q+' MW '+f1(q*1000*lb/9.38e4)+' %, rise '+Math.round(dT(q))+' F'}).join(' | '))}
console.log('\n4 KINETICS, inhour, 1260 beginning of life');
const lam=[3.0890,1.1566,.3057,.1134,.0306,.0125],bet=[.000354,.001,.002958,.001431,.001543,.000223],B=bet.reduce((a,b)=>a+b),L=2.7e-5;
for(const [c,d] of [[8,.21],[16,.55],[24,1.05]]){const w=bis(w=>L*w+bet.reduce((s,b,i)=>s+b*w/(w+lam[i]),0)-c/100*B,1e-6,.5);console.log('  ',c,'cents ->',f2(w*60/Math.LN10),'dpm  (ship',d+')')}
console.log('\n5 TEMPERATURE DEFECT, integral of measured isothermal coefficient');
const tc=[[96,.28],[182,.74],[256,1],[271,1.2],[323,1.3],[348,1.4],[423,1.9],[475,2.5],[491,2.5],[506,2.7]];let D=0;for(let i=1;i<tc.length;i++)D+=(tc[i][0]-tc[i-1][0])*(tc[i][1]+tc[i-1][1])/2;console.log('   96 to 506 F:',Math.round(D),'cents (ship measured 563, design 460). Of this Doppler is',Math.round(1.14e-5*410/cent0));
console.log('\n6 LOAD LINE from sea trial, base load 12.5 MW');for(const [s,q] of [[20236,69.5],[22318,75.7]])console.log('  ',s,'shp',q,'MW ->',f2((q-12.5)*1000/s),'kW thermal per shp above base');
const prop=[[0,0],[29,342],[71,4782],[89.4,9781],[95.2,12296],[109.5,20352],[112.05,21954]];
for(const r of [20,40,60]){const s=342*(r/29)**3;const s2=r<=29?s:Math.exp(bis(x=>x,0,0)+Math.log(342)+(Math.log(r/29)/Math.log(71/29))*Math.log(4782/342));console.log('  ',r,'rpm ->',Math.round(s2),'shp, reactor about',f1(12.5+2.83e-3*s2),'MW')}

})();

console.log('\n\n=================== RODS AND PUMPS');
(function(){

/* Rod worth from the SOP 1104 pull table: every listed or uniform step counted as 8 cents. */
function curve(low,uni,uniEnd,high){const p=[[0,0]];let c=0;for(const x of low){c+=8;p.push([x,c])}let x=low[low.length-1];while(x<uniEnd-1e-9){x+=uni;c+=8;p.push([x,c])}for(const y of high){c+=8;p.push([y,c])}return p}
const E=curve([2,4,5.5,7,8,9],1,27,[28.5,30,31.5,33,35,37,40,43,48,58]),D=curve([4,6,7.5,9,10,11],1,30,[31.5,33,34.5,36,38,40,42,45,50,58]),Cc=curve([2,4,5.5,7,8,9,9.5,10],.5,34,[35.5,37,38.5,40,43,46,50,58]),Apull=curve([2.5,5,6,7,8,9,9.5,10],.5,25.5,[]);
/* A: the ship's calibration, scaled to her 435 cents; below 8 in the pull table's shape. The pull table is an upper limit ("about 8 cents or less"). */
const A0=[[0,0],[2.5,9],[5,18],[6,27],[7,36],[8,45],[18,203],[27,293],[36,376],[46,427],[50,435],[58,435]];
const at=(p,x)=>{for(let i=1;i<p.length;i++)if(x<=p[i][0])return p[i-1][1]+(p[i][1]-p[i-1][1])*(x-p[i-1][0])/(p[i][0]-p[i-1][0]);return p[p.length-1][1]};
console.log('full worth by table, cents: E',at(E,58),'D',at(D,58),'C',at(Cc,58),' A to 25.5:',at(A0,25.5).toFixed(0),'(pull table, upper limit',at(Apull,25.5)+')');{const t=272+280+512+400+435+260;console.log('all rods, B at its design 400:',t,'cents =',(t*.007509).toFixed(1),'% dk (sources 14 to 16)')}
const iso=[[60,.1],[96,.28],[182,.74],[256,1],[271,1.2],[323,1.3],[348,1.4],[423,1.9],[475,2.5],[491,2.5],[506,2.7]];
const I=T=>{let s=0;for(let i=1;i<iso.length;i++){const a=iso[i-1],b=iso[i];const hi=Math.min(T,b[0]);if(hi<=a[0])break;const yb=a[1]+(b[1]-a[1])*(hi-a[0])/(b[0]-a[0]);s+=(hi-a[0])*(a[1]+yb)/2}return s};
console.log('\nCRITICAL POSITIONS (A, B, X in). Rods out must rise by the temperature defect');
const crit=[[85,58,16.5,0],[178,58,20.75,0],[346,58,40.25,0],[423,58,58,13.5],[505,58,58,28]];let base=null;
for(const [T,e,d,c] of crit){const w=at(E,e)+at(D,d)+at(Cc,c);if(base===null)base=w-I(T);console.log('  ',T,'F  rods',w.toFixed(0),'cents; needed',(base+I(T)).toFixed(0),' difference',(w-base-I(T)).toFixed(0))}
{const w=at(A0,30.5)+at(E,58)+at(D,58)+at(Cc,9.9);console.log('   508 F, A 30.5, C 9.9, D and E 58 (RST Table III-D1, PDF p 148; not fitted): rods',w.toFixed(0),'cents; needed',(base+I(508)).toFixed(0),' difference',(w-base-I(508)).toFixed(0))}
console.log('  so all rods in: cold subcritical by',(at(E,58)+at(D,16.5)).toFixed(0),'cents =',((at(E,58)+at(D,16.5))*.007509).toFixed(2),'% dk (ORNL: something over 2 %)');
console.log('\nA GROUP from its calibration (E out): what C and D gave back');const Ac=[[0,30,58],[8,27,58],[18,16.6,58],[27,10.7,58],[36,0,46.7],[46,0,32.5],[50,0,31]];const ref=at(Cc,30)+at(D,58);
for(const [a,c,d] of Ac)console.log('   A',a,'in ->',(ref-at(Cc,c)-at(D,d)).toFixed(0),'cents   pull table',a<=25.5?at(Apull,a).toFixed(0):'-','  used',at(A0,a).toFixed(0));console.log('   ship measured A total 435');
const X=[[0,9.9,58],[9,6.2,58],[18,0,31.7],[27,0,17.9],[36,0,12.2],[47,0,10.3]];const rx=at(Cc,9.9)+at(D,58);for(const [a,c,d] of X)console.log('   X',a,'in ->',(rx-at(Cc,c)-at(D,d)).toFixed(0));console.log('   ship measured X total 260');
console.log('\nSTARTUP LINEUP, 508 F: cents needed =',(base+I(506)+5).toFixed(0),'; A 25.5 + E 50 + D 58 =',(at(A0,25.5)+at(E,50)+at(D,58)).toFixed(0));{const need=base+I(506)+5-at(A0,25.5)-at(E,50)-at(D,58);let x=0;while(at(Cc,x)<need)x+=.1;console.log('   so C goes to about',x.toFixed(1),'in')}
/* pumps: H = H0 - a q^2 ; H = KL Ql^2 + KV Qv^2.  gpm in thousands, ft */
console.log('\nPUMP NETWORK (thousand gpm at 496 F, 4 pumps = 9.38e6 lb/hr)');
const f=9.38/7.6*1e6/(49.7*8.0208)/1000; const F={4:7.6,3:6.2,'1+1':4.6,'2+0':4.05,'1+0':2.35};
function solve(n1,n2,p){const [H0,a,KL,KV]=p;// loops with n pumps each; find Qv
 let lo=0,hi=40;for(let i=0;i<80;i++){const Q=(lo+hi)/2;const h=H0-KV*Q*Q;const ql=n=>n&&h>0?Math.sqrt(h/(a/(n*n)+KL)):0;(ql(n1)+ql(n2)>Q)?lo=Q:hi=Q}const Q=(lo+hi)/2,h=H0-KV*Q*Q;const ql=n=>n?Math.sqrt(Math.max(h,0)/(a/(n*n)+KL)):0;return [ql(n1),ql(n2),Q]}
const cases=[[2,2,'4'],[2,1,'3'],[1,1,'1+1'],[2,0,'2+0'],[1,0,'1+0']];
const err=p=>{if(p.some(x=>x<0))return 1e9;let e=0;for(const [a,b,k] of cases){const Q=solve(a,b,p)[2]/f;e+=((Q-F[k])/F[k])**2}e+=((p[0]-p[1]*25-202)/202)**2;return e};
let p=[260,2.3,.3,.15],st=[60,1,.2,.1],best=err(p);for(let k=0;k<400;k++){let im=false;for(let i=0;i<4;i++)for(const s of [1,-1]){const q=p.slice();q[i]+=s*st[i];const e=err(q);if(e<best){best=e;p=q;im=true}}if(!im)st=st.map(x=>x*.7)}
console.log('   H0 %s ft, a %s, K_loop %s, K_vessel %s (ft per (1000 gpm)^2), rms %s %%',p[0].toFixed(1),p[1].toFixed(3),p[2].toFixed(3),p[3].toFixed(3),(100*Math.sqrt(best/6)).toFixed(1));
for(const [a,b,k] of cases){const r=solve(a,b,p);console.log('  ',k.padEnd(4),'total',(r[2]/f).toFixed(2),'against',F[k],'million lb/hr core;  loop split',(100*r[0]/r[2]).toFixed(0)+'/'+(100*r[1]/r[2]).toFixed(0),' gpm per pump',Math.round(1000*r[0]/a),b?Math.round(1000*r[1]/b):'')}
{const [H0,a,KL,KV]=p,q=(h0,Q)=>{const h=h0-KV*Q*Q;return h>0?Math.sqrt(h/(a+KL)):0};let lo=0,hi=40;for(let i=0;i<80;i++){const Q=(lo+hi)/2;(q(H0,Q)+q(H0/4,Q)>Q)?lo=Q:hi=Q}console.log('   NOT FITTED: 1 full + 1 half in the other loop ->',Math.round(1000*q(H0,lo)),'gpm on the full one (ship: watch 7,000 to 7,250 there)')}
{const r3=solve(2,1,p),r4=solve(2,2,p),fr=[r3[0]/r4[0],r3[1]/r4[1]],cp=1.18,ua=x=>3.2e6/(.643+.357*Math.pow(x,-.8)),g=fr.map(x=>x*(1-Math.exp(-ua(x)/(4.69e6*x*cp))));console.log('   three pumps, both boilers on one header: power split',(100*g[0]/(g[0]+g[1])).toFixed(1)+'/'+(100*g[1]/(g[0]+g[1])).toFixed(1),' (test steam split 113/93 = 54.9/45.1)')}
{const d=[[.5,57],[1,35],[2,20],[3,13],[5,7],[9,3]];let b=[99];for(let T=.3;T<1.5;T+=.005){const m=Math.max(...d.map(([t,q])=>Math.abs(100/(1+t/T)-q)));if(m<b[0])b=[m,T]}console.log('   COASTDOWN by inertia and flow loss alone, 1/(1+t/T): best T',b[1].toFixed(2),'s, worst miss',b[0].toFixed(1),'points')}
/* The ship's recorded coastdown (RST Fig. 9) against the design curve read through a lagged differential pressure gauge */
{const d=[[0,100],[.5,57],[1,35],[2,20],[3,13],[4,9.5],[5,7]],s=[[.5,97],[1,86],[1.5,72],[2,63],[3,50],[4,39],[5,30]];
const run=T=>{let y=1,k=0;const o=[];for(let i=1;i<=1000;i++){const q=at(d,i*.005)/100;y+=.005*(q*q-y)/T;if(k<s.length&&i*.005>=s[k][0]-1e-9){o.push(100*Math.sqrt(y));k++}}return o};
let b=[99];for(let T=.5;T<4;T+=.05){const o=run(T),m=Math.max(...o.map((v,i)=>Math.abs(v-s[i][1])));if(m<b[0])b=[m,T,o]}
console.log('   COASTDOWN on the gauge: lag',b[1].toFixed(2),'s gives',b[2].map(v=>v.toFixed(0)).join(' '),'  ship',s.map(v=>v[1]).join(' '),'  worst',b[0].toFixed(1),'points')}
{const full=solve(2,2,p)[2],h=[p[0]/4,p[1],p[2],p[3]];console.log('   SHIP FLOWS, %: one per loop',(100*solve(1,1,p)[2]/full).toFixed(1),'(58.5)  four at half',(100*solve(2,2,h)[2]/full).toFixed(1),'(54.5)  one per loop at half',(100*solve(1,1,h)[2]/full).toFixed(1),'(30.8)')}

})();

console.log('\n\n=================== PRESSURIZER AND SHIP');
(function(){
const {W,Tsat,Psat,hl,rho,hg,rhog}=C;const psi=6.894757e-3,BTU=1/2.326;
const rg=(h,p)=>W.rho_from_h(h/BTU,p*psi)*.062428, hf=p=>W.h_f(p*psi)*BTU, rf=p=>W.rho_l_sat((Tsat(p)-32)/1.8)*.062428;
const cube=x=>x*x*x,LC=12*(154-Math.PI/6*4.5**3)/(Math.PI/4*4.5**2),MS=490/1728*(Math.PI/4*(61.25**2-54**2)*LC+Math.PI/6*(cube(59.75)-cube(54)));console.log('pressurizer: 154 ft3 at 54 in inside needs a',Math.round(LC+54),'in long inside, round heads. 18 ft 11 in (227 in) inside would hold',Math.round(Math.PI/6*4.5**3+Math.PI/4*4.5**2*(227-54)/12),'ft3, so it is an outside height\n  steel from its walls (3 5/8 in, heads 2 7/8 in):',Math.round(MS),'lb');
console.log('PRESSURIZER, 92 ft3 steam / 62 ft3 water, start 1750 psia');
for(const dV of [21,26]){let p=1750,h=hg(p),V=92;const m=V*rhog(p);const goal=92-dV;while(m/rg(h,p)>goal&&p<3000){h+=(144/778.17)/rg(h,p)*1;p+=1}console.log('  insurge',dV,'ft3, no condensation, no relief: would reach',Math.round(p),'psia')}
// equilibrium
{const M=92*rhog(1750)+62*rf(1750),U=92*rhog(1750)*hg(1750)+62*rf(1750)*hf(1750);for(const dV of [21]){const mi=dV*rho(521,1750),hi=hl(521,1750);let best=null;for(let p=1200;p<2400;p+=1){const vf=1/rf(p),vg=1/rhog(p),Mt=M+mi;const x=(154/Mt-vf)/(vg-vf);const H=Mt*(hf(p)+x*(hg(p)-hf(p)))-154*p*144/778.17;const H0=U+mi*hi-154*1750*144/778.17;if(best===null&&H>=H0)best=p}console.log('  insurge',dV,'ft3 at 521 F, fully mixed:',best,'psia. Real vessel lies between')}}
{const E=p=>{const V=[92,62];return 92*rhog(p)*hg(p)+62*rf(p)*hf(p)};
 // heater-off loss: constant volume mass approx
 const drop=(p1,p2,Vw)=>{const m1=(154-Vw)*rhog(p1)+Vw*rf(p1);const h=(p)=>{const vf=1/rf(p),vg=1/rhog(p),x=(154/m1-vf)/(vg-vf);return m1*(hf(p)+x*(hg(p)-hf(p)))-154*p*144/778.17};return h(p1)-h(p2)};
 const Q=drop(1720,1555,62),steel=MS*.12*(Tsat(1720)-Tsat(1555));console.log('  heaters off 1720 to 1555 psi in 4 h: fluid gives up',Math.round(Q),'Btu ->',(Q/4/3412).toFixed(1),'kW loss (steel, all following, adds',(steel/4/3412).toFixed(1),'kW)');
 const Qf=drop(1700,1535,62),QH=(222-Q/4/3412)*3412/12,Q2=Qf+QH;const dh=hf(1620)-hl(496,1750);console.log('  spray 1700 to 1535 in 5 min, ALL HEATERS ON (RST PDF p 24): fluid gives up',Math.round(Qf),'Btu, heaters less loss add',Math.round(QH));console.log('  spray needed: about',Math.round(Q2/dh),'lb of 496 F water ->',(Q2/dh/rho(496,1750)*7.4805/5).toFixed(1),'gpm average (steel ignored; ',((Q2+MS*.12*(Tsat(1700)-Tsat(1535)))/dh/rho(496,1750)*7.4805/5).toFixed(1),'if all of it follows)')}
{const r0=rho(508,1750);for(const T of [517.5,520,528])console.log('  primary 1070 ft3 from 508 to',T,'F: surge',(1070*(r0-rho(T,1750))/r0).toFixed(1),'ft3')}
{const A=Math.PI/4*4.5*4.5;console.log('  level: 1 in =',(A/12).toFixed(2),'ft3 in the 4.5 ft cylinder; 27 in to 43 in =',(A/12*16).toFixed(1),'ft3; 27 to 12 in =',(A/12*15).toFixed(1),'ft3')}
{const m=20/7.4805*62*60;console.log('  letdown, 20 gpm cooled 508 to 110 F, removes',(m*(hl(508,1750)-hl(110,100))/3.412142e6).toFixed(1),'MW')}
 console.log('\nSHIP: drag from speed table, stop from full ahead');
const kn=1.68781,W0=21850*2240/32.174*1.08; // slugs with 8 % added mass
// thrust at speed = EHP: assume quasi propulsive eta
for(const eta of [.70]){const v0=22.3*kn,R0=21954*550*eta/v0;const k=R0/v0/v0;for(const back of [0,.35,.5,.6,.7]){let v=v0,x=0,t=0;const dt=.1;let ts=0;while(v>0&&t<2000){const on=t<20?0:Math.min(1,(t-20)/75);const T=-back*R0*on;v+=dt*(T-k*v*v)/W0;x+=v*dt;t+=dt;if(back===0&&v<v0/2)break}
 console.log('  backing thrust',back,'of full ahead:',back?'stops':'half speed at',Math.round(t),'s,',Math.round(x),'ft   (ship: 242 s, 4,380 ft)')}
 console.log('  ship mass with 8 % added water:',(W0/1e6).toFixed(2),'e6 slug; full thrust',Math.round(R0),'lbf at eta',eta)}

})();

console.log('\n\n=================== XENON');
(function(){
const lI=2.93e-5,lX=2.11e-5,gI=.064,gX=.0025;
function peak(r){let I=gI/lI,X=(gI+gX)/(lX*(1+r)),X0=X,m=0,tm=0;for(let t=0;t<40*3600;t+=30){X+=30*(lI*I-lX*X);I-=30*lI*I;if(X/X0>m){m=X/X0;tm=t/3600}}return[m,tm]}
for(const r of [.3,.4,.5,.6,.7,.8,1,1.5]){const [m,t]=peak(r);console.log('burnup/decay',r,'peak/equilibrium',m.toFixed(3),'at',t.toFixed(1),'h')}

})();

console.log('\n\n=================== ISOLATED LOOP');
(function(){
require(path.resolve(repo,'engines/pwr2/pwr2_vtable.js'));require(path.resolve(repo,'engines/pwr2/pwr2_core.js'));
const K=globalThis.RD.pwr2.core,Wt=globalThis.RD.pwr2.water,psi=6.894757e-3,c=f=>(f-32)/1.8,F=x=>x*1.8+32;
const V=124*0.0283168,P0=1750*psi;
function zone(TF){return K.createSystem({nodes:[{id:'loop',V:V,h:Wt.h_l(c(TF),P0)}],P:P0})}
for(const kW of [50,-50]){const s=zone(500);const out=[];for(let t=0;t<=600;t+=1){if([0,60,120,300,600].includes(t))out.push(t+' s '+F(Wt.T_from_h(s.nodes[0].h,s.P)).toFixed(1)+' F '+(s.P/psi).toFixed(0)+' psia');K.step(s,1,{heats:{loop:kW}})}console.log('  sealed loop, 124 ft3 at 500 F, '+kW+' kW:  '+out.join(' | '))}
const r=T=>Wt.rho_l(c(T),P0);
console.log('  stiffness near 500 F: 1 F of warming, sealed, adds about',(()=>{const s=zone(500),m=V*r(500);const dT=1/1.8;const h1=s.nodes[0].h;let t=0;while(F(Wt.T_from_h(s.nodes[0].h,s.P))<501){K.step(s,.1,{heats:{loop:200}});t++}return (s.P/psi-1750).toFixed(0)})(),'psi');
for(const T of [480,450,433]){const dm=V*(r(T)-r(508));const ft3=dm/r(508)*35.3147;console.log('  loop cooled 508 to',T,'F: refill takes',ft3.toFixed(1),'ft3 of hot primary water, or',(ft3*48.7/41/1.33).toFixed(0),'in of pressurizer level if it all comes from there')}
})();

console.log('\n\n=================== TRANSIENTS');
(function(){


const {Tsat,Psat,hg,hl,MW,rho}=C;
const lam=[3.0890,1.1566,.3057,.1134,.0306,.0125],bet=[.000354,.001,.002958,.001431,.001543,.000223],B=.007509,L=2.7e-5,cent=B/100;
const cp=1.18,FULL=9.38e6,FULL_LIST=8.63e6;
const seg0=[['in',1.36,1],['p1',4.15,6],['c2',.62,2],['turn',3.38,2],['c3',.77,2],['up',7.32,3],['hot',1.66,2],['sg',1.78,8],['out',1.56,2]];
/* TEMPERATURE. The ship's table is ISOTHERMAL, so it already holds Doppler: the moderator is the table less Doppler.
 * Riso(T) is a reactivity (dk) about 508 F, a state function. A banked adds 0.7 cents/F above 475 F. */
const tab=[[60,.1],[96,.28],[182,.74],[256,1],[271,1.2],[323,1.3],[348,1.4],[423,1.9],[475,2.5],[491,2.5],[506,2.7]];
const c0=T=>{if(T>=506)return 2.7+.013*(T-506);for(let i=1;i<tab.length;i++)if(T<=tab[i][0]){const a=tab[i-1],b=tab[i];return a[1]+(b[1]-a[1])*(T-a[0])/(b[0]-a[0])}};
const Riso=T=>{let S=0;const n=16;for(let i=0;i<n;i++)S+=c0(508+(T-508)*(i+.5)/n);return -cent*(S/n*(T-508)+.7*(Math.max(T,475)-508))};
function make(o){o=Object.assign({q0:69,am:null,ad:-1.5e-5,Kf:5.0,flow:1,UA:6.4e6,Ms:17000,Cfast:0,Cslow:0,tfast:15,tslow:120,byp:.12,hf:hl(345,600),scale:FULL/FULL_LIST},o);
 const w=FULL*o.flow,k=o.UA; const s={o,t:0,n:o.q0,fl:o.flow,rod:0};
 // steady temperatures at Tavg 508
 const dT=o.q0*MW/(w*cp),th=508+dT/2,tc=508-dT/2;
 const core=(1-o.byp);s.T={};const mk=(id,N,T)=>s.T[id]=Array(N).fill(T);
 const r=dT/core,ps2=.436,ps3=.564;mk('in',2,tc);mk('p1',6,tc);const t2=tc+r*ps2,t3=t2+r*ps3;
 s.T.c2=[tc+r*ps2/2,t2];mk('turn',2,t2);s.T.c3=[t2+r*ps3/2,t3];mk('up',3,th);mk('hot',2,th);mk('out',2,tc);
 const NS=8;s.ua=ua(s,1);const ntu=s.ua/(w*cp);const x=Math.exp(-ntu);s.Ts=(tc-th*x)/(1-x);const e=Math.exp(-ntu/NS);// matches discrete exact cells
 s.T.sg=[];let T=th;for(let i=0;i<NS;i++){T=s.Ts+(T-s.Ts)/(1+ntu/NS);s.T.sg.push(T)}
 // re-solve Ts for the discrete cells
 {const a=Math.pow(1/(1+ntu/NS),NS);s.Ts=(tc-th*a)/(1-a);T=th;s.T.sg=[];for(let i=0;i<NS;i++){T=s.Ts+(T-s.Ts)/(1+ntu/NS);s.T.sg.push(T)}}
 s.Tf2=o.Kf*o.q0*ps2*2;s.Tf3=o.Kf*o.q0*ps3*2*1.0;s.c=bet.map((b,i)=>b/(lam[i]*L)*o.q0);
 s.H=[.02,.02,.022].map(f=>f*o.q0);
 s.Mf=508;s.Ms1=th;s.ref={m2:(tc+t2)/2,m3:(t2+t3)/2,f2:s.Tf2+(tc+t2)/2,f3:s.Tf3+(t2+t3)/2};s.steam=o.q0*MW/(hg(Psat(s.Ts))-o.hf);s.Q=o.q0;return s}
const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
function ua(s){return 1e6/((1/(s.o.UA/1e6))*(1-.357+.357*Math.pow(Math.max(s.fl,.02),-.8)))}
function step(s,dt,steam){const o=s.o;const w=FULL*s.fl/3600; // lb/s
 const T=s.T;const m2=(T.p1[5]+T.c2[1])/2,m3=(T.turn[1]+T.c3[1])/2;/* pass mean = mean of inlet and outlet, whatever the cell count */const f=1;
 const Rm=T=>o.am!==null?o.am*(T-508):Riso(T)-o.ad*(T-508),ad2=o.ad*.29,ad3=o.ad*.71;
 const rho_=.442*(Rm(m2)-Rm(s.ref.m2))+.558*(Rm(m3)-Rm(s.ref.m3))+ad2*(s.Tf2+m2-s.ref.f2)+ad3*(s.Tf3+m3-s.ref.f3)+s.rod;s.rho=rho_;
 // prompt jump implicit
 let S=0;for(let i=0;i<6;i++){s.c[i]=(s.c[i]+dt*bet[i]/L*s.n)/(1+dt*lam[i]);S+=lam[i]*s.c[i]}
 s.n=(s.n+dt*S)/(1+dt*(B-rho_)/L);
 const dl=[.1,.01,.0005];let H=0;for(let j=0;j<3;j++){s.H[j]+=dt*dl[j]*([.02,.02,.022][j]*s.n-s.H[j]);H+=s.H[j]}
 const q=s.n*(1-.062)+H;s.Q=q;
 // fuel: rise above coolant relaxes with tau
 const tf=1080*o.Kf*3600/MW;s.Tf2+=dt/tf*(o.Kf*q*.436*2-s.Tf2);s.Tf3+=dt/tf*(o.Kf*q*.564*2-s.Tf3);
 const q2=s.Tf2/(o.Kf*2),q3=s.Tf3/(o.Kf*2); // MW to coolant
 const wc=w*(1-o.byp);const Tn={};let prev=T.out[1];
 const adv=(id,Tin,tau,Qmw,flw)=>{const N=T[id].length,mcell=tau*o.scaleMass*FULL_LIST/3600/N;const a=T[id].slice();let up=Tin;for(let i=0;i<N;i++){const h=(Qmw||0)*MW/3600/N;a[i]=T[id][i]+dt*(flw*(up-T[id][i])*cp+h)/(mcell*cp);up=T[id][i]}Tn[id]=a;return up};
 let x=adv('in',T.out[1],1.36,0,w);const xin=adv('p1',x,4.15,0,w);
 let y=adv('c2',xin,.62,q2,wc);y=adv('turn',y,3.38*.88,0,wc);y=adv('c3',y,.77,q3,wc);
 const mix=(wc*y+(w-wc)*xin)/w;x=adv('up',mix,7.32,0,w);x=adv('hot',x,1.66,0,w);
 // boiler
 const NS=8,k=ua(s)/3600/NS;let qs=0;const mcell=1.78*o.scaleMass*FULL_LIST/3600/NS,a=[];let up=x;for(let i=0;i<NS;i++){const g=k*(T.sg[i]-s.Ts);qs+=g;a.push(T.sg[i]+dt*(w*cp*(up-T.sg[i])-g)/(mcell*cp));up=T.sg[i]}Tn.sg=a;adv('out',up,1.56,0,w);
 if(o.Cfast){const t1=avg(Tn.p1);if(s.t<dt)s.Mf=t1;const g=o.Cfast*(t1-s.Mf)/o.tfast*dt;s.Mf+=g/o.Cfast;Tn.p1=Tn.p1.map(v=>v-g/(4.15*FULL_LIST/3600*cp))}
 if(o.Cslow){const t1=avg(Tn.up);if(s.t<dt)s.Ms1=t1;const g=o.Cslow*(t1-s.Ms1)/o.tslow*dt;s.Ms1+=g/o.Cslow;Tn.up=Tn.up.map(v=>v-g/(7.32*FULL_LIST/3600*cp))}
 s.T=Tn;const p=Psat(s.Ts);s.Ts+=dt*(qs-steam/3600*(hg(p)-o.hf))/(o.Ms*1.15);s.steam=steam;s.t+=dt;
 s.th=s.T.hot[1];s.tc=s.T.out[1];s.tav=(s.th+s.tc)/2;s.ps=p}
function run(o,T,fn,log){o.scaleMass=1;const s=make(o);s.o.scaleMass=1;const s0=s.steam;const dt=.02;let out=[],pk=0,mn=999,mx=0;let next=0;for(let i=0;i*dt<=T+1e-6;i++){const t=i*dt;if(log.some(z=>Math.abs(z-t)<dt/2)){out.push([t,s.n,s.Q,s.tav||508,Psat(s.Ts)-14.7,s.steam])}if(fn.pre)fn.pre(s,t);step(s,dt,fn.steam(t,s0,s));if(s.n>pk)pk=s.n;mn=Math.min(mn,s.tav);mx=Math.max(mx,s.tav)}return{out,pk,mn,mx,s}}
const show=(t,r)=>{console.log('\n'+t);console.log('    t s   power MW  Tavg F  steam psig');for(const z of r.out)console.log('  '+[z[0].toFixed(0).padStart(5),z[1].toFixed(1).padStart(9),z[3].toFixed(1).padStart(8),z[4].toFixed(0).padStart(9)].join(' '))};
const lerp=(a,b,x)=>a+(b-a)*Math.max(0,Math.min(1,x));

/* Kf, fuel rise in F per MW: 5.0, by hand from the 1260 pin data. With Doppler as printed that gives only -0.87 cents/MW. Doppler x1.41 brings it to -1.2 (was 1.46 until 2026-12-30, when an unsupported 0.87 on the pass 2 fuel rise came out), the 1260 model fitted to the ship
 * (its p 82 says that model's Doppler is the more powerful one); the ship's own test, NSS 110, gave -1.3. The other way, 7.3 with Doppler as printed, stores 46 % more heat in the fuel. */
const base={ad:-1.14e-5*1.41,Kf:5.0,Cfast:45000,Cslow:60000},f1=x=>x.toFixed(1);
{const c=MW/(FULL*cp),e=c/.88,m2=-c/2+e*.218,m3=-c/2+e*.718,d=1e-3,k=T=>(Riso(T+d)-Riso(T-d))/(2*d)/cent-base.ad/cent;
 const M=k(508)*(.442*m2+.558*m3),dop=(Kf,x)=>-1.14e-5*x/cent*(.29*(Kf*.872+m2)+.71*(Kf*1.128+m3)),D=dop(base.Kf,1.41);
 console.log('  other ways: fuel rise 5.0, Doppler as printed',(M+dop(5,1)).toFixed(2)+'; fuel rise 7.3, Doppler as printed',(M+dop(7.3,1)).toFixed(2),'; MODERATOR ALONE at 508 F',k(508).toFixed(2));
 console.log('POWER COEFFICIENT at constant Tavg: moderator',M.toFixed(2),'fuel',D.toFixed(2),'total',(M+D).toFixed(2),'cents/MW (ship: -1.0 to -1.5 in tests, -1.3 in NSS 110; 1260 fitted model -1.2, both 1260 p 82; RC-04 implies -0.74)');
 console.log('ISOTHERMAL at 508 F, A banked:',(k(508)+base.ad/cent).toFixed(2),'cents/F; fuel time constant',(1080*base.Kf*3600/MW).toFixed(1),'s')}
/* T1, Yorktown run 3D. Ship values read from BAW-1260 Figures 82 and 83 at 300 dpi. Input is the 1260 analog's: 175,000 to 50,000 lb/hr in 23 s.
 * Two temperature records: the ship's true average, from pressurizer level (the test), and (Th+Tc)/2 by thermometer (report only: p 81 could not explain it). */
const T1={t:[0,60,120,180,240,300,360],MW:[45,29.7,18.5,13.5,11.7,11.1,11.4],dT:[0,6.6,11.6,13,13,11.9,10.4],tg:[508,510,514.6,516.7,517.6,517.6,516.7],ps:[540,660,700,718,724,726,725],lim:{MW:[2,2,2,1,1,1,1],dT:[1,1,1,1,1,1,1],ps:[10,10,10,10,10,10,10]}};
const VOL=[['in',65.6],['p1',200.2],['c2',24.5],['turn',144.7],['c3',27.6],['up',363],['hot',82.3],['sg',87],['out',75.3]];
const mean=s=>VOL.reduce((a,v)=>a+v[1]*avg(s.T[v[0]]),0)/VOL.reduce((a,v)=>a+v[1],0);
{const c=bet.map((b,i)=>b/(lam[i]*L)*45),dt=.05,tt=[0,12,24,60,90,120,180,210,240,300,360,390],P=[45,44.6,43,29.7,23.3,18.5,13.5,12.4,11.7,11.1,11.4,11.9],D=[0,0,1.2,6.6,9.8,11.6,13,13.2,13,11.9,10.4,10.2];
 const lin=(y,t)=>{for(let i=1;i<tt.length;i++)if(t<=tt[i])return y[i-1]+(y[i]-y[i-1])*(t-tt[i-1])/(tt[i]-tt[i-1]);return y[y.length-1]},sm=(y,t)=>{let S=0;for(let d=-12;d<=12;d++)S+=lin(y,Math.max(0,t+d));return S/25};
 let a=0,b=0,o=[];for(let t=0;t<=375;t+=dt){const n=sm(P,t),n2=sm(P,t+dt);let S=0;for(let i=0;i<6;i++)S+=lam[i]*c[i];const rho=(B+L*((n2-n)/dt-S)/n)/cent;for(let i=0;i<6;i++)c[i]+=dt*(bet[i]/L*n-lam[i]*c[i]);
  const y=rho+3.43*sm(D,t);if(t>=60){a+=y*(45-n);b+=(45-n)**2}for(const z of [60,120,180,240,300,360])if(Math.abs(t-z)<dt/2)o.push((y/(45-n)).toFixed(2))}
 console.log('\nT1 BY THE SHIP\'S OWN NUMBERS, no plant model: her power and true average temperature, rods still, need a power coefficient of -'+(a/b).toFixed(2),'cents/MW (minutes 1 to 6:',o.join(' ')+')')}
{const hfe=1203-45*MW/175000;console.log('\nT1 Yorktown 3D, four pumps, rods still. Feed enthalpy so that 175,000 lb/hr is 45 MW:',Math.round(hfe),'Btu/lb; 50,000 lb/hr is then',(50000*(1200-hfe)/MW).toFixed(1),'MW');
 for(const [nm,x] of [['as specified',{}],['no steel',{Cfast:0,Cslow:0}],['Doppler as printed, power coefficient -0.87',{ad:-1.14e-5}],['fuel rise 7.3, Doppler as printed',{Kf:7.3,ad:-1.14e-5}],['feed at 270 F',{hf:hl(270,600)}],['two pumps, one per loop',{flow:4.6/7.62}]]){let ind=508,b0=null,q=[],mx=0;
 run(Object.assign({q0:45,hf:hfe},base,x),361,{pre:(s,t)=>{ind+=.02/20*((s.tav||508)-ind);const m=mean(s);if(b0===null)b0=m;mx=Math.max(mx,m-b0);for(const z of T1.t)if(Math.abs(t-z)<.01)q.push({MW:s.n,dT:m-b0,tg:ind,ps:Psat(s.Ts)-14.7})},steam:t=>lerp(175000,50000,t/23)},[]);
 console.log('  '+nm+' (highest true rise '+f1(mx)+' F); * misses its limit');
 for(const [k,l] of [['MW','power MW'],['dT','true average rise F'],['tg','(Th+Tc)/2 by gauge'],['ps','steam psig']])console.log('    '+l.padEnd(20),q.map((v,i)=>((k==='ps'?Math.round(v[k]):f1(v[k]))+'/'+T1[k][i]+(T1.lim[k]&&Math.abs(v[k]-T1[k][i])>T1.lim[k][i]?'*':'')).padStart(13)).join(''))}}
{const r=run(Object.assign({q0:5.5},base),1500,{steam:(t,s0)=>s0*(t<30?1:.625)},[0,120,240,480,600,720,900,1500]);show('T15 8 to 5 % of 69 MW, rods still (ship settled in about 8 min)',r)}
console.log('\nT3, T4 dump valve fails open at 69 MW');
for(const [am,lo,st] of [[-3.2e-4,496,413],[-1.6e-4,472,398]])for(const [nm,x,fl] of [['ship boiler, constant steam flow',{},0],['study boiler and fuel (UA 4.83, -1.5e-5), constant flow',{UA:4.83e6,ad:-1.5e-5,Kf:5},0],['ship boiler, flow falls with pressure',{},1]]){
 let p0;const r=run(Object.assign({q0:69},base,x,{am}),900,{steam:(t,s0,s)=>{const p=Psat(s.Ts);p0=p0||p;return s0*1.73*(fl?p/p0:1)}},[]);console.log('  ',am,nm.padEnd(56),'lowest',f1(r.mn),'steam',Math.round(r.s.Ts),'F  peak',Math.round(r.pk/69*100)+' %   (study '+lo+', '+st+', 168)')}
console.log('\nT5 pumps 4 to 2');for(const q0 of [27.6,32]){let mn=99,tm=0;run(Object.assign({q0},base),120,{pre:(s,t)=>{s.fl=lerp(1,.6,t/2);if(s.n<mn){mn=s.n;tm=t}},steam:(t,s0)=>s0},[]);console.log('  from',q0,'MW: lowest',f1(mn),'at',Math.round(tm),'s, dip',((q0-mn)/69*100).toFixed(1),'% of 69 MW (ship up to 6)')}
let top=0,r=run(Object.assign({q0:41.4},base),600,{pre:s=>{top=Math.max(top,Psat(s.Ts)-14.7)},steam:(t,s0)=>s0*(1-Math.min(1,t/3)*.7)},[0,30,60,120,300,600]);show('60 to 18 % load, rods still. Slammed throttle on the ship from 60 %: drum peaked at 710 psig',r);console.log('  highest drum pressure',Math.round(top),'psig');
r=run(Object.assign({q0:80},base),240,{steam:(t,s0)=>s0*lerp(1,.2,t/3)},[0,10,30,60,120,240]);show('T6 100 to 20 % steam in 3 s from 80 MW, rods still',r);console.log('  highest Tavg',f1(r.mx));
{let p0;r=run(Object.assign({q0:70},base),900,{pre:(s,t)=>{s.rod=t>5?17*cent:0},steam:(t,s0,s)=>{const p=Psat(s.Ts);p0=p0||p;return s0*p/p0}},[]);console.log('\nRODS OUT 17 cents, throttle fixed: Tavg 508 to',f1(r.s.tav),'F, power 70 to',f1(r.s.n),'MW')}
/* boiler heat transfer: by pump flow (spec 5.6) or by load */
{const P=[['76 MW 4 pumps',38,1,508,479.5],['55 MW 3 pumps',27.5,6.17/7.62,508,541.5],['40 MW 2 pumps',20,4.6/7.62,507.5,556.5],['trial 69.5',34.75,1,508,Psat(472.1)-14.7],['trial 75.7',37.85,1,508,Psat(466.4)-14.7],['run 3D 45 MW 4 pumps',22.5,1,508,540],['run 4D 42.5 MW 4 pumps',21.25,1,508,558],['38 MW one boiler 2 pumps',38,4.05/3.81,508.5,500]];
 console.log('BOILER UA per boiler, by flow or by load: drum psig');for(const [n,q,f,T,pg] of P){const w=4.69e6*f*cp,d=q*MW/w/2,ts=Tsat(pg+14.7),U=w*Math.log((T+d-ts)/(T-d-ts))/1e6,g=u=>{const x=Math.exp(-u*1e6/w);return Math.round(Psat((T-d-(T+d)*x)/(1-x))-14.7)};console.log('  ',n.padEnd(26),'ship',Math.round(pg),'(UA '+U.toFixed(2)+')','flow',g(3.2/(.643+.357*Math.pow(f,-.8))),'load',g(3.5*Math.sqrt(q/38)))}}
console.log('STEAM BREAK DELAY, boiler tubes to core at 9.38e6 lb/hr:',((1.56+1.36+4.15)*8.63/9.38).toFixed(1),'s (ship test value about 7.5)');
{{const fr=4.05/3.81,UA=3.2e6/(.643+.357*Math.pow(fr,-.8)),wc=FULL*4.05/7.62*1.18,dT=38*MW/wc,x=Math.exp(-UA/wc);console.log('T12 38 MW, two pumps in one loop: drum',Math.round(Psat((508.5-dT/2-(508.5+dT/2)*x)/(1-x))-14.7),'psig (ship 500)')}
 for(const [n,mw,pn,fr] of [['76 MW 4 pumps',76,[478,481],1],['55 MW 3 pumps',55,[538,545],6.17/7.62],['40 MW 2 pumps',40,[553,560],4.6/7.62]]){const UA=6.4e6/(.643+.357*Math.pow(fr,-.8)),wc=FULL*fr*cp,dT=mw*MW/wc,x=Math.exp(-UA/wc),ta=mw===40?507.5:508;const Ts=(ta-dT/2-(ta+dT/2)*x)/(1-x);console.log('S3',n,'drum',Math.round(Psat(Ts)-14.7),'psig (ship',pn.join(' / ')+')')}}

})();
