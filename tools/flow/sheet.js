/* node tools/flow/sheet.js [folder] : writes the drawing there (default: the temporary folder); then web.js makes the website's pictures.
 * SLS-100 flow diagram. Blue: modelled. Red: a real plant has it, the simulator does not.
 * Facts read from lane words13t (76f6a6db9): engines/pwr2/*, Manuals/ch8_reference.md, Manuals/12_SIM_PHYSICS.md section 12 and 13.
 * draft.js is a copy of the Savannah session's drawing library (lane/nss-board). */
const fs=require('fs'),path=require('path'),OUT=process.argv[2]||require('os').tmpdir();globalThis.RD={nss:{}};require('./draft.js');
const W=3200,H=1400,D=RD.nss.flowDraft;
const RED=new Set('CWCOOL CWP SWP CDP POLISH LPH HPH IONX LDC RECOMB SUMPLINE MSR BATT INV KEY-RED'.split(' '));
const S0=D.sheet(W,H,id=>RED.has(id)),Q=[];let OX=0,OY=0;/* lines wait until every part stands */
const later=f=>(...a)=>{const x=OX,y=OY;Q.push(()=>{S0.at(x,y);f(...a);});},S={at:(x,y)=>{OX=x;OY=y;S0.at(x,y);},raw:S0.raw,mark:S0.mark,build:o=>{Q.forEach(f=>f());S0.at(0,0);return S0.build(o);}},P=S0.part,T=S0.text,L=later(S0.pipe),g=later(S0.gauge);
/* ---- own stencils ---- */
function steel(p){const l=p.x0,r=p.x1,t=p.y0,b=p.y1,c=180,o=k=>`M${l+c} ${t-k}H${r-c}A${c+k} ${(b-t)/2+k} 0 0 1 ${r-c} ${b+k}H${l+c}A${c+k} ${(b-t)/2+k} 0 0 1 ${l+c} ${t-k}z`;return['',o(0),o(5)];}
function vessel(p){const x=p.x,l=p.x0,r=p.x1,t=p.y0,b=p.y1;let f='';for(let i=-4;i<=4;i++)f+=`M${x+i*6} ${t+56}V${b-44}`;f+=`M${l+9} ${t+50}H${r-9}V${b-38}H${l+9}z`;const d=`M${l} ${t+22}Q${l} ${t} ${x} ${t}T${r} ${t+22}V${b-28}Q${r} ${b} ${x} ${b}T${l} ${b-28}z`;return[d,d+`M${l-4} ${t+22}H${r+4}V${t+28}H${l-4}z`,f];}
function drives(p){let f='',d='';for(let i=-3;i<=3;i++){f+=`M${p.x+i*7} ${p.y0+4}V${p.y1}`;d+=`M${p.x+i*7-2} ${p.y0+18+Math.abs(i)*3}h4v20h-4z`;}const b=`M${p.x0} ${p.y1}V${p.y0+12}Q${p.x0} ${p.y0} ${p.x} ${p.y0}T${p.x1} ${p.y0+12}V${p.y1}z`;return[b,b,f+d];}
function sg(p){const x=p.x,l=p.x0,r=p.x1,t=p.y0,b=p.y1,m=t+92,n=l+12,q=r-12;let f='';
  const d=`M${l} ${t+26}Q${l} ${t} ${x} ${t}T${r} ${t+26}V${m-14}L${q} ${m}V${b-26}Q${q} ${b} ${x} ${b}T${n} ${b-26}V${m}L${l} ${m-14}z`;
  for(let i=0;i<5;i++){const w=6+i*5;f+=`M${x-w} ${b-32}V${m+26-i*3}Q${x-w} ${m+14-i*6} ${x} ${m+14-i*6}T${x+w} ${m+26-i*3}V${b-32}`;}
  f+=`M${n} ${b-32}H${q}M${x} ${b-32}V${b}M${l+4} ${t+56}q9 -3 18 0t18 0t18 0t18 0t10 0M${l+18} ${t+40}h${p.w-36}M${l+18} ${t+34}h${p.w-36}`;return[d,d,f];}
function pzr(p){const s=`M${p.x0} ${p.y0+16}Q${p.x0} ${p.y0} ${p.x} ${p.y0}T${p.x1} ${p.y0+16}V${p.y1-16}Q${p.x1} ${p.y1} ${p.x} ${p.y1}T${p.x0} ${p.y1-16}z`;return[s,s,`M${p.x+12} ${p.y0+3}V${p.y0+14}M${p.x+5} ${p.y0+23}L${p.x+12} ${p.y0+14}L${p.x+19} ${p.y0+23}M${p.x0} ${p.y-8}q6 -2 12 0t12 0t12 0t14 0`];}
const rule=p=>['',`M${p.x0} ${p.y1}H${p.x1}`];

/* ================= REACTOR SIDE ================= */
P('CONTAINMENT',steel,1600,500,1040,740,'',{frame:1,pen:3.6});T(1880,160,'CONTAINMENT',9,{of:'CONTAINMENT'});
P('RX',vessel,1690,560,80,200,'REACTOR, 300 MW/21 FUEL ASSEMBLIES',{at:'b',dx:8,z:6.2});P('DRIVES',drives,1690,412,60,72,'CONTROL AND/SHUTDOWN/BANKS',{z:6,at:'r',dy:-16});L(2.4,'DRIVES.b RX.t');
P('SG',sg,1330,385,92,240,'STEAM/GENERATOR',{z:7,at:'l',dy:58});P('RCP','pump',1480,610,44,44,'REACTOR/COOLANT/PUMP',{z:6.2,at:'b',dx:26,dy:1});
L(4,'RX.l-25 x1584 i:T^:T-HOT x1400 > x1352 SG.b+22 >');L(4,'SG.b-22 y690 "16 IN" x1430 > y610 RCP.l >');L(4,'RCP.r x1530 i:F^:FLOW x1552 i:T^:T-COLD RX.l+50 >');
/* pressurizer and its relief */
P('PZR',pzr,1530,360,52,150,'PRESSURIZER/148 CU. FT.',{z:6.6,at:'l',dy:34,dx:-22});L(2.2,'PZR.b y535 "SURGE"');
g('P','PRIMARY PRESSURE','PZR.l-44');g('L','PZR LEVEL','PZR.l-10');
[['HTR-1','SMALL'],['HTR-2','LARGE']].forEach((q,i)=>{P(q[0],'box',1578,388+i*16,16,10,'',{});L(.8,`PZR.r+${28+i*16} ${q[0]}.l`);});T(1578,418,'HEATERS',6);
L(1.6,'1618,610 y330 m:SPRAY_VALVE! y250 =spr x1542 PZR.t+12 >');
L(1.6,'PZR.t-12 y205 =rv y180 x1625 m:BLOCK_VALVE x1690 d:RELIEF_VALVE x1800 y205 =dis y262 i:T<:TAILPIPE y320 PRT.l >');L(1.6,'$rv x1690 r:SAFETY_VALVES $dis');
P('PRT','tank',1895,320,110,50,'RELIEF TANK',{level:.75,z:6.4,at:'in',dy:8});g('P','PRT P','PRT.t-26');g('T','PRT T','PRT.t-6');
L(1.1,'PRT.t+36 y282 u:DISC y262 >>"TO/CONTAINMENT"');
L(1.1,'2012,320 @7 x1984 d: PRT.r >');L(1.1,'PRT.b v24 >>"TO DRAIN TANK"',{id:'DRAINLINE'});
/* accumulator, injection */
P('ACC','tank',1970,490,52,84,'ACCUMU-/LATOR/650 PSIG',{level:.67,z:6});L(2.2,'ACC.b y585 m:ACCUMULATOR_VALVE y640 c: y700 =inj >');
L(2.2,'$inj x1604 "INJECTION" > y610 >');
/* building */
P('FAN','fan',1172,440,28,28,'FAN COOLERS 1-4',{at:'t',z:6});P('COIL','cooler',1172,508,20,48,'',{});L(1.1,'FAN.b COIL.t >');L(1.1,'COIL.b y552 x1206 >>"AIR"');L(.8,'COIL.l-10 h-18 @3',{id:'CWP'});L(.8,'COIL.l+10 h-18 @4',{id:'CWP'});
P('RECOMB','box',1190,606,66,26,'HYDROGEN/RECOMBINERS',{z:6,at:'b'});
P('SUMP','open',1330,800,92,24,'SUMP',{z:6.4,level:.8,at:'in',dy:3});
L(1.6,'2160,200 x1940 >');[0,1,2].forEach(i=>L(.8,`${1950+i*14},200 v13 >`));
g('P','BUILDING PRESSURE','CONTAINMENT.t-130',0,'v');g('H','HYDROGEN','CONTAINMENT.t-106',0,'v');
/* nuclear instruments */
[['SR',-42],['IR',-14],['PR',14]].forEach(q=>g(q[0],q[0],`RX.r${q[1]<0?q[1]:'+'+q[1]}`,18));
/* charging, letdown, seal water */
P('REGEN','cooler',1850,745,70,48,'REGENERATIVE/HEAT EXCHANGER',{z:6.2,at:'t',dx:58,dy:2});
L(1.6,'REGEN.l-15 x1572 "CHARGING" > y610 >');L(1.6,'1636,610 y760 x1672 i:Bv:BORON x1690 REGEN.l+15 "LETDOWN" >');
L(1.1,'1785,730 y250 x1700 h:AUX._SPRAY $spr',{says:{'AUX. SPRAY':'SPRAY FROM/CHARGING'}});
L(1.1,'2180,730 y792 x1700 "SEAL WATER, 5 GPM" > x1480 RCP.b >');
L(2.2,'1390,535 y832 x1700 "SHUTDOWN COOLING SUCTION" > x2230 m:SUCTION_VALVE x2500 y520');L(2.2,'2500,520 y460');

/* ---- outside, right: water tanks, injection, shutdown cooling ---- */
T(2370,118,'SAFETY INJECTION AND SHUTDOWN COOLING',9);
P('RWST','open',2610,215,104,84,'REFUELING/WATER TANK/2500 PPM/NEVER EMPTIES',{level:.93,z:6.4,dy:4});
L(1.6,'RWST.l-15 x2420 SPRAYP.r'.replace('SPRAYP.r','=sp'));P('SPRAYP','pump',2400,200,26,26,'SPRAY/PUMP',{at:'b',z:6});L(1.6,'$sp SPRAYP.r >');L(1.6,'SPRAYP.l x2330 c: x2260 m:CONTAINMENT_SPRAY x2160');
L(2.2,'RWST.b-40 y330 =h1 y390 =h2 y460 =h3 y520 =h4');
[['HP-1',330,1,'HIGH-PRESSURE/PUMP 1'],['HP-2',390,2,'HIGH-PRESSURE/PUMP 2']].forEach(q=>{P(q[0],'pump',2420,q[1],26,26,q[3],{at:'b',z:6,dy:-1,dx:30});L(1.6,`$h${q[2]} ${q[0]}.r >`);L(1.6,`${q[0]}.l x2380 c: x2340`);});
L(1.6,'2340,390 y330 x2290 i:F^:SI FLOW x2180 "118 GPM" > y700 x1970 >'.replace('SI FLOW','SIFLOW'));
[['RHR-1',460,3,'SHUTDOWN COOLING/PUMP 1'],['RHR-2',520,4,'SHUTDOWN COOLING/PUMP 2']].forEach((q,i)=>{P(q[0],'pump',2420,q[1],26,26,q[3],{at:'b',z:6,dy:-1,dx:26});L(1.6,`$h${q[2]} x2534 m: x2500 ${q[0]}.r >`);P('HX-'+(i+1),'cooler',2290,q[1],60,24,'COOLER '+(i+1),{z:6,at:i?'b':'t',dx:i?-26:32});L(1.6,`${q[0]}.l x2382 c: x2350 HX-${i+1}.r >`);L(1.6,`HX-${i+1}.l x2180 >`);});
L(1.1,'2350,460 y490 x2290 m:HX_SPLIT! x2210 y460',{says:{'HX SPLIT':'HX SPLIT'}});L(1.1,'2350,490 y520');
L(1.1,'2215,520 y640 d:COLD_LETDOWN y760',{says:{'COLD LETDOWN':'LETDOWN WHEN/THE PLANT IS COLD'}});
[['HX-1.t-20 v-14 @1'],['HX-1.t-2 v-14 @2'],['HX-2.b+22 v14 @5'],['HX-2.b+4 v14 @6']].forEach(q=>L(.8,q[0],{id:'CWP'}));
L(1.1,'SUMP.b y852 x2520 "RECIRCULATION FROM THE SUMP" y520',{id:'SUMPLINE'});L(1.1,'2520,520 y460',{id:'SUMPLINE'});

/* ---- charging, letdown, boron ---- */
T(2860,640,'CHARGING, LETDOWN AND BORON',9);
L(1.6,'REGEN.r+15 x2100 b: x2140 m:LETDOWN_VALVE! LDC.l >',{id:'LD',says:{'LETDOWN VALVE':'LETDOWN'}});
P('LDC','cooler',2310,760,54,20,'LETDOWN/COOLER',{z:6,at:'b'});P('IONX','bed',2396,760,26,40,'ION/EXCHANGER',{z:6,at:'b'});
L(1.6,'LDC.r IONX.l >',{id:'LD'});L(1.6,'IONX.r x2690 VCT.t-10 >',{id:'LD'});
P('VCT','tank',2700,850,70,90,'VOLUME/CONTROL/TANK/220 GAL.',{level:.5,z:6});
P('CHG','pump',2600,730,28,28,'CHARGING/PUMP',{at:'t',z:6.4});L(1.6,'VCT.b y912 x2800 y870 =mix y730 CHG.r >');
L(1.6,'CHG.l x2560 c: x2440 i:F^:CHARGING x2380 x2180 "0 TO 26 GPM" REGEN.r-15 >');
P('BAT','open',2900,800,70,50,'BORIC ACID/TANK/2500 PPM',{level:.94,z:6});P('MUT','open',3020,800,70,50,'PURE/WATER/TANK',{level:.94,z:6});
L(1.1,'BAT.b y846 d:BORATE_VALVE y870 $mix >',{says:{'BORATE VALVE':'BORATE'}});L(1.1,'MUT.b y845 d:DILUTE_VALVE y882 x2960 y752 x2720 VCT.t+20 >',{says:{'DILUTE VALVE':'DILUTE'}});
L(1.1,'MUT.t v-14 @7');

/* ================= STEAM SIDE ================= */
T(700,40,'STEAM, TURBINE AND CONDENSER',9);
L(3.4,'SG.t y242 n: y218 i:F>:STEAM y186 i:P>:STEAM_P y90 =st x1296 x1186 x1100 x1024 m:MAIN_STEAM_VALVE! x1000 x720 "STEAM, 826 PSI" > x424');
[1290,1266,1242,1218].forEach((x,i)=>L(1.1,`${x},90 y66 r: y38 >>""`));T(1254,22,'SAFETY VALVES 1-4, TO AIR',6);
L(1.1,'1170,90 y74 g: y54 d:AIR_DUMP! y32 >>""',{says:{'AIR DUMP':'ATMOSPHERIC/DUMP VALVE'}});
g('L','SG LEVEL','SG.r+22~12');g('L','SG WIDE','SG.r-46');
/* turbine */
L(3.4,'424,90 y125 m:STOP_VALVE y160 d:GOVERNOR y206 > HP.t+14~9');
P('HP','turb',410,232,64,50,'HIGH/PRESS.',{at:'in',z:6,flip:1});P('MSR','tank',320,150,76,30,'SEPARATOR/AND REHEATER',{z:6,at:'t'});P('LP','turb',252,232,110,70,'LOW PRESSURE/TURBINE',{at:'in',z:6.4,flip:1});P('GEN','ring',120,232,52,52,'GENERATOR/100 MW, 1800 RPM',{letter:'G',lz:14,at:'b',z:6.4});
L(2.6,'HP.t-20~3 y150 MSR.r >',{id:'HP'});L(2.6,'MSR.l x236 LP.t-16~12 >',{id:'LP'});L(2.2,'HP.l LP.r');L(2.2,'LP.l i:N^:RPM GEN.r'.replace('i:N^:RPM ','x172 i:N^:RPM '));
L(2.2,'GEN.t y170 k:GENERATOR_BREAKER y120 i:MW<:MW y96 >>"TO THE GRID"');
/* condenser */
P('COND','cond',252,360,100,100,'CONDENSER',{at:'r',z:7,dy:-44,dx:-6});L(3.6,'LP.b~7 COND.t >');P('HOTWELL','open',252,428,84,24,'HOTWELL',{z:6.2,level:.85,at:'in',dy:3});g('V','VACUUM','COND.r+14~2');g('L','HOTWELL L','HOTWELL.r');
L(2.6,'620,90 y140 d:STEAM_DUMP y200 i:Z>:DUMP_Z y356 "28 % OF FULL STEAM" > COND.r-4 >',{says:{'STEAM DUMP':'STEAM DUMP/VALVES'}});
P('AEJ','eject',396,392,32,16,'AIR/EJECTOR',{z:6,at:'b'});L(1.1,'COND.r+32~12 AEJ.l >',{id:'AEJ'});
P('CW-1','pump',130,360,28,28,'CIRC. WATER/PUMP 1',{z:6,at:'t'});P('CW-2','pump',130,420,28,28,'CIRC. WATER/PUMP 2',{z:6,at:'b'});P('RIVER','sea',52,470,28,24,'INTAKE',{z:6.2,at:'b',dy:5});
L(2.6,'RIVER.t y420 i:T<:WATER_T! CW-2.l >'.replace('_T!','_T'));L(2.6,'52,420 y360 CW-1.l >');L(2.6,'CW-1.r COND.l >');L(2.6,'CW-2.r x176 y360');L(2.6,'COND.l-28~8 x186 y318 x40 >>""');T(40,300,'OUTLET',6);
/* condensate and feed */
L(2.2,'HOTWELL.b+14 y490 CDP.l >',{id:'FW'});P('CDP','pump',350,490,26,26,'CONDENSATE/PUMP',{z:6,at:'b'});P('POLISH','filter',432,490,26,34,'POLISHER',{z:6,at:'b'});P('LPH','cooler',520,490,58,24,'LOW-PRESSURE/HEATERS',{z:6,at:'b'});
L(2.2,'CDP.r x392 =rej POLISH.l >',{id:'FW'});L(2.2,'POLISH.r LPH.l >',{id:'FW'});L(2.2,'LPH.r x580 =fs y460 x604 MFP-A.l >',{id:'FW'});L(2.2,'$fs y530 MFP-B.l >',{id:'FW'});
P('MFP-A','pump',640,460,30,30,'MAIN FEED/PUMP A',{z:6.2,at:'t'});P('MFP-B','pump',640,530,30,30,'MAIN FEED/PUMP B',{z:6.2,at:'b'});
L(2.2,'MFP-A.r x676 c: x700 y490');L(2.2,'MFP-B.r x676 c: x700 y490 HPH.l >',{id:'FW'});P('HPH','cooler',760,490,58,24,'HIGH-PRESSURE/HEATERS',{z:6,at:'b'});
L(2.6,'HPH.r x830 d:FEED_VALVE x866 n: x884 i:F^:FEED x910 m:FEED_ISOLATION! x960 y420 "435 °F" > y350 x986 c: x1006 x1150 > SG.l-35 >',{id:'FW'});
/* auxiliary feed */
T(800,600,'AUXILIARY FEED',9);
P('CST','open',590,690,110,64,'CONDENSATE/STORAGE TANK/10,000 GAL.',{level:.88,z:6.2,dy:4});g('L','CST L','CST.b');T(590,772,'WHEN EMPTY, THE PUMPS/TAKE SERVICE WATER',6);
L(1.1,'CST.l x238 d:MAKE-UP_VALVE HOTWELL.b-14 >'.replace('x238 d:MAKE-UP_VALVE','x440 d:MAKE-UP_VALVE x238'),{says:{'MAKE-UP VALVE':'MAKE-UP'}});L(1.1,'$rej y600 d:REJECT_VALVE! y640 x560 CST.t-30 >',{says:{'REJECT VALVE':'REJECT'}});
L(1.6,'CST.r x690 =a1 y660 AFW-M.l >');L(1.6,'$a1 y740 AFW-T.l >');
P('AFW-M','pump',760,660,28,28,'MOTOR PUMP/29 GPM',{z:6,at:'t'});P('AFW-MM','ring',812,660,24,24,'',{letter:'M'});L(1.6,'AFW-M.r AFW-MM.l');P('AFW-T','pump',760,740,28,28,'TURBINE PUMP/57 GPM',{z:6,at:'t',dx:-4});P('AFW-TT','turb',818,740,36,26,'',{});L(1.6,'AFW-T.r AFW-TT.l');
L(1.6,'AFW-M.b y694 x850 c: x880 =aj x910 d:THROTTLE x940 i:F^:AUX_FEED x972 m:AUX_ISOLATION! x1006 y350 >',{says:{'AUX ISOLATION':'BLOCK'}});L(1.6,'AFW-T.b y776 x850 c: x880 $aj');
L(1.1,'1050,90 y808 x818 "STEAM" > AFW-TT.b~5 >');L(1.1,'AFW-TT.r h20 >>"AIR"',{z:6});

/* ================= cooling water, red ================= */
T(2960,420,'COOLING WATER',9);
P('SWP','pump',2780,500,26,26,'SERVICE/WATER PUMP',{z:6,at:'b'});P('CWCOOL','cooler',2920,500,60,26,'COMPONENT WATER/COOLER',{z:6,at:'b'});P('CWP','pump',3040,500,26,26,'COMPONENT/WATER PUMP',{z:6,at:'b'});
L(1.6,'2740,500 <<"INTAKE" SWP.l >',{id:'SWP'});L(1.6,'SWP.r CWCOOL.l >',{id:'SWP'});L(1.6,'CWCOOL.r CWP.l >',{id:'CWP'});L(1.1,'CWP.r x3090 @1',{id:'CWP'});L(1.1,'3068,500 y466 @5',{id:'CWP'});L(1.1,'2986,466 @2 x2940 CWCOOL.t+20 >',{id:'CWP'});L(1.1,'2986,446 @6 x2940 y466',{id:'CWP'});L(1.1,'2830,500 y466 @3',{id:'CWP'});L(1.1,'CWCOOL.t-20 y452 >>"OUT"',{id:'CWP'});L(1.1,'2760,452 @4 x2792 >>"OUT"',{id:'CWP'});
T(2950,566,'IN THE SIMULATOR ONLY ITS TEMPERATURE COUNTS: 95 °F AT THE SHUTDOWN COOLERS',6);

/* ================= ELECTRIC POWER ================= */
(function(){S.at(40,930);T(560,8,'ELECTRIC POWER',9);
 P('GRID','ring',90,50,34,34,'THE GRID',{letter:'V',at:'l',z:6.4});P('DG','ring',610,50,34,34,'EMERGENCY DIESEL/GENERATORS',{letter:'G',at:'r',z:6.4});
 L(3,'20,110 x450',{id:'BUS-N'});L(3,'500,110 x1180',{id:'BUS-V'});T(330,94,'GRID POWER ONLY',6.6);T(900,94,'GRID OR DIESEL POWER',6.6);
 L(1.6,'GRID.b y88 k: y110');L(1.6,'DG.b y88 o: y110');L(1.6,'GRID.r x540 y90 k: y110');
 const A=['REACTOR COOLANT PUMP','MAIN FEED PUMP A','MAIN FEED PUMP B','CIRC. WATER PUMP 1','CIRC. WATER PUMP 2'],B=['CHARGING PUMP','HIGH-PRESSURE PUMP 1','HIGH-PRESSURE PUMP 2','SHUTDOWN COOLING 1','SHUTDOWN COOLING 2','AUX. FEED MOTOR PUMP','CONTAINMENT SPRAY PUMP','FAN COOLER 1','FAN COOLER 2','FAN COOLER 3','FAN COOLER 4','SMALL HEATERS','LARGE HEATERS'];
 const fix=(n,x)=>{const h=/HEATERS/.test(n),id='E'+x;P(id,h?'box':'ring',x,160,18,18,'',{letter:h?'H':'M'});L(1.1,`${x},110 y134 ${/HIGH-PRESSURE|SHUTDOWN|AUX|SPRAY|LARGE/.test(n)?'o':'k'}: ${id}.t`);T(x,174,n,6,{turn:1,a:'top'});};
 A.forEach((n,i)=>fix(n,60+i*80));B.forEach((n,i)=>fix(n,530+i*49));
 P('BATT','battery',130,360,40,22,'BATTERY',{z:6.2,at:'b'});P('INV','box',230,360,50,24,'INVERTER',{z:6,at:'in'});P('BOARD','box',350,360,86,28,'GAUGES, CONTROL/AND PROTECTION',{z:6,at:'in'});L(1.6,'BATT.r INV.l >',{id:'BATT'});L(1.6,'INV.r BOARD.l >',{id:'INV'});T(430,346,'NEVER LOSES POWER/IN THE SIMULATOR',6,{a:'l'});
 P('MG','ring',640,360,30,30,'ROD DRIVE/MOTOR-GENERATORS',{letter:'MG',z:6.2,at:'b'});L(1.6,'MG.r x730 k:TRIP_BREAKERS x800 >>"RODS: NO POWER, THEY DROP"',{says:{'TRIP BREAKERS':'REACTOR TRIP/BREAKERS'}});
})();

/* ================= TABLES ================= */
function table(id,x,y,title,heads,cols,w,rows){S.at(x,y);T(w/2,8,title,9);heads.forEach((h,i)=>T(cols[i],26,h,6.2,{a:'l'}));rows.forEach((r,i)=>{P(id+i,rule,w/2,46+i*13.4,w,12.4,'',{pen:.45,bare:1});r.forEach((s,j)=>T(cols[j],42+i*13.4,s,6,{a:'l'}));});S.at(0,0);}
table('TR',2760,50,'WHAT SHUTS THE REACTOR DOWN',['READING','SET AT','NOTE'],[6,160,290],410,[
 ['POWER RANGE, HIGH','115 %','ALWAYS ON'],['POWER RANGE, LOW SETTING','35 %','FOR STARTUP'],['INTERMEDIATE RANGE','25 % POWER','FOR STARTUP'],['SOURCE RANGE','100,000 A SECOND','FOR STARTUP'],
 ['PRIMARY PRESSURE, HIGH','2350 PSI',''],['PRIMARY PRESSURE, LOW','1775 PSI',''],['SAFETY INJECTION SIGNAL','1715 PSI, AND OTHERS','SEE THE OTHER LIST'],['PRESSURIZER LEVEL, HIGH','87 %','ABOVE 8 % POWER'],
 ['STEAM GENERATOR LEVEL, LOW','17 %',''],['COOLANT FLOW, LOW','87 % OF NORMAL','ABOVE 8 % POWER'],['OVERTEMPERATURE','MARGIN 0 %','ALWAYS ON'],['OVERPOWER','MARGIN 0 %','ALWAYS ON']]);
table('AU',1240,930,'WHAT THE PLANT DOES BY ITSELF',['AT','WHAT HAPPENS'],[6,236],500,[
 ['PRESSURE 2335 PSI','RELIEF VALVE OPENS'],['PRESSURE 2500 PSI','PRESSURIZER SAFETY VALVES OPEN'],['425 PSI, BELOW 322 °F','RELIEF VALVE OPENS, COLD PLANT'],['PRESSURIZER LEVEL 17 %','LETDOWN SHUTS, HEATERS GO OFF'],
 ['PRESSURE 1715 PSI','SAFETY INJECTION STARTS'],['STEAM PRESSURE 328 PSI','SAFETY INJECTION STARTS'],['CONTAINMENT 3.5 PSIG','SAFETY INJECTION STARTS'],['CONTAINMENT 30 PSIG','ITS SPRAY STARTS, MAIN STEAM VALVE SHUTS'],
 ['STEAM FLOW 1.55 X FULL, INJECTION ON','MAIN STEAM VALVE SHUTS'],['INJECTION SIGNAL FOR 32 SECONDS','MAIN FEED SHUTS'],['PRESSURE BELOW 665 PSI','ACCUMULATOR EMPTIES INTO THE LOOP'],['STEAM GENERATOR LEVEL 17 %','AUXILIARY FEED STARTS'],['BOTH MAIN FEED PUMPS LOST','TURBINE TRIPS, AUXILIARY FEED STARTS'],['INJECTION STARTS OR GRID POWER LOST','AUXILIARY FEED STARTS, HEATERS GO OFF'],['REACTOR TRIPS','TURBINE TRIPS'],['MAIN STEAM VALVE SHUT','TURBINE TRIPS'],
 ['STEAM GENERATOR LEVEL 90 %','TURBINE TRIPS, MAIN FEED SHUTS'],['AFTER A TRIP, BELOW 554 °F','MAIN FEED SHUTS, AUXILIARY STARTS'],['VACUUM 20 INHG','TURBINE TRIPS'],['BOTH CIRC. WATER PUMPS STOPPED','TURBINE TRIPS'],['VACUUM BELOW 22.3 INHG','STEAM DUMP STAYS SHUT'],['STEAM PRESSURE 1055 PSI','ATMOSPHERIC DUMP OPENS'],
 ['STEAM PRESSURE 1099 PSI','FIRST STEAM SAFETY VALVE OPENS'],['SHUTDOWN COOLING ABOVE 600 PSI','ITS SUCTION VALVE SHUTS'],['RELIEF TANK 200 °F','TANK SPRAY, UNLESS INJECTION STARTED']]);
table('FA',1780,930,'WHAT YOU CAN BREAK',['FAILURE','WHERE'],[6,206],440,[
 ['PIPE BREAK, UP TO 3.1 SQ. IN.','COLD LEG'],['PUMP SEAL LEAK','REACTOR COOLANT PUMP'],['TUBE RUPTURE','STEAM GENERATOR'],['STEAM LINE BREAK','EITHER SIDE OF THE MAIN STEAM VALVE'],['RELIEF VALVE STUCK OPEN','PRESSURIZER'],['SPRAY STUCK OPEN','PRESSURIZER'],['HEATERS FAILED OR STUCK ON','PRESSURIZER'],
 ['PUMP TRIP','REACTOR COOLANT PUMP'],['LOSS OF MAIN FEED','MAIN FEED PUMPS'],['AUXILIARY FEED FAILURE','AUXILIARY FEED PUMPS'],['OVERFEED','STEAM GENERATOR'],['WEAK INJECTION','HIGH-PRESSURE PUMPS'],['COLD WATER INJECTION','COLD LEG'],['RODS DO NOT DROP','ROD DRIVES'],['RODS KEEP WITHDRAWING','CONTROL BANK'],
 ['TURBINE TRIP','TURBINE'],['LOSS OF COOLING WATER','CIRC. WATER PUMPS'],['AIR LEAK','CONDENSER'],['LOSS OF GRID POWER','GRID'],['BLACKOUT','GRID AND DIESELS'],['GAUGE STUCK, WRONG OR DRIFTING','MOST GAUGES']]);

/* ================= KEY, TITLE ================= */
S.at(2270,930);T(210,8,'KEY',9);
[['g:','VALVE SET BY HAND'],['c:','CHECK VALVE'],['d:','CONTROL VALVE'],['m:','VALVE WITH MOTOR'],['r:','RELIEF VALVE'],['u:','RUPTURE DISC'],['n:','FLOW NOZZLE'],['b:','ORIFICE'],['k:','BREAKER, CLOSED'],['o:','BREAKER, OPEN']].forEach((q,i)=>{L(1.1,`10,${40+i*20} x28 ${q[0]} x46`,{key:1});T(54,37+i*20,q[1],6.2,{a:'l'});});
L(1.1,'200,40 x236',{key:1});L(1.1,'218,32 y48',{key:1});T(244,37,'LINES CROSS, NOT JOINED',6.2,{a:'l'});S.mark('KEY',218,62,6.5);T(244,59,'LINE GOES ON AT THE SAME NUMBER',6.2,{a:'l'});S.mark('P',218,86,6.5);
T(244,83,'GAUGE: P PRESSURE, T TEMPERATURE,/L LEVEL, F FLOW, V VACUUM OR VOLTS,/B BORON, H HYDROGEN, N SPEED,/Z VALVE POSITION, MW POWER,/SR, IR, PR SOURCE, INTERMEDIATE/AND POWER RANGE',6,{a:'l'});
T(200,160,'PRESSURES ARE ABSOLUTE, AS ON THE/BOARD. PSIG IS MEASURED FROM THE/PRESSURE OF THE AIR.//BREAKERS ARE DRAWN AS THEY STAND/AT FULL POWER.//NOT EVERY GAUGE IS DRAWN.',6,{a:'l'});
T(10,262,'BLUE: IN THIS SIMULATOR.',8.4,{a:'l'});T(10,280,'RED: ON A REAL PLANT, NOT IN THE SIMULATOR.',8.4,{a:'l',id:'KEY-RED'});
S.at(0,0);
S.raw(q=>{let d='';const s=q.seg,X=2760,Y=1200;[[X,Y,400,180]].forEach(([x,y,w,h])=>{d+=s(x-2,y,x+w+2,y)+s(x+w,y-2,x+w,y+h+2)+s(x-2,y+h,x+w+2,y+h)+s(x,y-2,x,y+h+2);});d+=s(X,Y+30,X+400,Y+30)+s(X,Y+112,X+400,Y+112)+s(X+260,Y+112,X+260,Y+180)+s(X+260,Y+146,X+400,Y+146);q.pen(.9,d);[[10,1.6],[16,.5]].forEach(k=>q.pen(k[1],q.rect(1600,700,3200-2*k[0],1400-2*k[0])));});
S.at(2760,1200);T(200,12,'DRAWN FROM THE SIMULATOR',6.2);T(200,44,'SLS-100',18);T(200,82,'FLOW DIAGRAM OF THE WHOLE PLANT',11);T(130,124,'REACTOR, STEAM, FEED, SAFETY SYSTEMS/AND ELECTRIC POWER/AS MODELED IN REACTOR DYNAMICS',7);T(330,124,'SHEET 1 OF 1',8);T(330,158,'NO SCALE',8);

const r=S.build({});r.web=r.svg.replace(/<g fill="none" pointer-events="all">[\s\S]*?<\/g>/,'').replace(/ data-(?:part|t|ring|ship|ink)="[^"]*"/g,'');fs.writeFileSync(path.join(OUT,'sls-100-web.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><title>SLS-100 flow diagram of the whole plant</title><rect width="${W}" height="${H}" fill="${D.PAPER}"/>${r.web}</svg>`);fs.writeFileSync(path.join(OUT,'SLS-100_flow_diagram.svg'),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="${D.PAPER}"/>${r.svg}</svg>`);
console.log(r.warn.length+' warnings');r.warn.forEach(w=>console.log('- '+w));
