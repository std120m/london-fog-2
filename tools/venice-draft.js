// поле «Венецианский карнавал» для опытов с балансом (tools/sim-venice.js); в игре — VENICE в public/engine.js, держать одинаковыми
const fs=require('fs');const src=fs.readFileSync(require('path').join(__dirname,'../public/engine.js'),'utf8');
const a=src.indexOf('function makeBoard(d)'),b=src.indexOf('// «Туманный Лондон»: картинка');
const makeBoard=new Function(src.slice(a,b)+';return makeBoard')();
const D={id:'venice',name:'Венецианский карнавал',w:1536,h:1024,image:'img/board-venice.webp',
zones:{cann:{name:'Каннареджо',color:'#5cb85a'},rialto:{name:'Риальто',color:'#e8b53a'},isle:{name:'Сан-Микеле',color:'#9a72d6'},arsenal:{name:'Арсенал',color:'#e2733a'},marco:{name:'Сан-Марко',color:'#e0587f'},polo:{name:'Сан-Поло',color:'#4fa3d8'},dorso:{name:'Дорсодуро',color:'#3fb0a6'}},
named:{
A0:[95,95,['cann']],A1:[255,70,['cann']],A2:[105,250,['cann']],A3:[345,185,['cann']],A4:[455,105,['cann','rialto']],
R0:[665,85,['rialto']],R1:[600,215,['rialto']],R2:[825,120,['rialto']],R3:[800,305,['rialto','marco']],RB:[632,400,['rialto','polo']],
I0:[1010,130,['isle']],I1:[1190,65,['isle']],I2:[1430,115,['isle']],I3:[1330,250,['isle']],I4:[1120,235,['isle']],
M0:[990,332,['marco']],M1:[855,455,['marco']],M2:[975,455,['marco']],M3:[890,625,['marco']],M4:[1180,380,['marco','arsenal']],M5:[1085,660,['marco','arsenal']],
S0:[1375,372,['arsenal']],S1:[1295,480,['arsenal']],S2:[1440,570,['arsenal']],S3:[1260,610,['arsenal']],S4:[1410,860,['arsenal']],S5:[1205,845,['arsenal']],
P0:[55,420,['polo']],P1:[330,395,['polo']],P2:[480,475,['polo']],P3:[175,600,['polo']],P4:[590,585,['polo']],P5:[385,645,['polo','dorso']],
D0:[130,725,['dorso']],D1:[300,905,['dorso']],D2:[465,830,['dorso']],D3:[660,775,['dorso']],D4:[605,930,['dorso']],DB:[862,800,['dorso','marco']]},
edges:'A0-A1 A0-A2 A1-A3 A2-A3 A1-A4 A3-A4 A4-R0 A4-R1 R0-R2 R0-R1 R1-R3 R2-R3 R1-RB RB-P2 RB-P4 R3-M0 R3-M1 R2-I0 I0-I1 I1-I2 I2-I3 I3-I4 I4-I0 M0-M4 M0-M2 M1-M2 M1-M3 M3-M5 M4-S1 M4-S0 S0-S1 S0-S2 S1-S3 S2-S3 S2-S4 S4-S5 S3-S5 M5-S3 M5-S5 P0-P1 P1-P2 P0-P3 P1-P3 P3-P5 P2-P5 P4-P5 P3-D0 D0-D1 D1-D2 P5-D2 D3-P4 D1-D4 D3-D4 D4-DB DB-M3 DB-D3',
links:[{a:'A2',b:'P0',kind:'gondola',name:'Гондола'},{a:'I3',b:'S0',kind:'gondola',name:'Гондола'},{a:'P4',b:'M1',kind:'gondola',name:'Гондола'}],
bridges:[['R1','RB'],['RB','P2'],['D4','DB'],['DB','M3'],['R2','I0']],
fogPath:['cann','rialto','isle','arsenal','marco','dorso','polo'],fogStart:['cann'],fogStartMany:['cann','marco'], // толпа: одна в дуэли, две при 3–4 игроках
// 0–1 дуэль, 2–4 втроём, 5–8 вчетвером (по очереди хода), 9–12 «2 на 2»
starts:[['I4','I0','I3','R2'],['A0','A1','A2','A3'],
['M4','M0','S0','S1'],['A1','A0','A3','A4'],['D3','P4','D4','DB'],
['S4','S2','S0','S5'],['P5','P2','P4','RB'],['I2','I1','I3','I0'],['R0','R1','R2','A4'],
['A0','A1','A2','A3'],['S4','S2','S5','S3'],['I2','I1','I3','I0'],['D1','D0','D2','D4']],
seatSlots:{2:[0,1],3:[2,3,4],4:[5,6,7,8]},newSlots:{3:[2,3,4],4:[5,6,7,8]},teamSlots:[9,10,11,12]};
module.exports={D,make:(p={})=>{const d=JSON.parse(JSON.stringify(D));if(p.add)d.edges+=' '+p.add;if(p.del)for(const e of p.del.split(' '))d.edges=(' '+d.edges+' ').replace(' '+e+' ',' ').trim();for(const k of ['links','fogPath','fogStart','starts','seatSlots','newSlots','teamSlots','edges'])if(p[k])d[k]=p[k];if(p.nodes)Object.assign(d.named,p.nodes);const B=makeBoard(d);B.fogStartMany=p.fogStart||d.fogStartMany;if(B.D.some(r=>r.some(x=>x>50)))throw Error('несвязно');return B}};
if(require.main===module){const E=require(require('path').join(__dirname,'../public/engine.js'));E.BOARDS.venice=module.exports.make();for(const k in E.BOARDS){const B=E.BOARDS[k],n=B.nodes.length;const deg=B.adj.map(x=>x.length),all=B.D.flat();const z={};B.nodes.forEach(q=>q.zones.forEach(c=>z[c]=(z[c]||0)+1));
console.log(k,'клеток',n,'связей',B.edges.length,'ср.степень',(deg.reduce((a,b)=>a+b)/n).toFixed(2),'тупиков',deg.filter(d=>d<2).length,'ср.расст',(all.reduce((a,b)=>a+b)/(n*n-n)).toFixed(2),'диаметр',Math.max(...all),JSON.stringify(z));
// пересечения линий и близкие клетки
const cr=[],P=B.nodes,o=(a,b,c)=>Math.sign((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x));B.edges.forEach(([a,b],i)=>B.edges.slice(i+1).forEach(([c,d])=>{if(new Set([a,b,c,d]).size<4)return;const [A,Q,C,F]=[a,b,c,d].map(i=>P[i]);if(o(A,Q,C)*o(A,Q,F)<0&&o(C,F,A)*o(C,F,Q)<0)cr.push([a,b,c,d].map(i=>P[i].key).join('-'))}));
const near=[];P.forEach((p,i)=>P.slice(i+1).forEach(q=>{const d=Math.hypot(p.x-q.x,p.y-q.y);if(d<125)near.push(p.key+'-'+q.key+' '+d.toFixed(0))}));
const thru=[];B.edges.forEach(([a,b])=>P.forEach((p,i)=>{if(i===a||i===b)return;const A=P[a],Q=P[b],L=(Q.x-A.x)**2+(Q.y-A.y)**2,t=((p.x-A.x)*(Q.x-A.x)+(p.y-A.y)*(Q.y-A.y))/L;if(t<0||t>1)return;const d=Math.hypot(A.x+t*(Q.x-A.x)-p.x,A.y+t*(Q.y-A.y)-p.y);if(d<55)thru.push(A.key+'-'+Q.key+'×'+p.key+' '+d.toFixed(0))}));
console.log('  пересечения',cr.join(' ')||'нет','| тесно',near.join(' ')||'нет','| линия мимо чужой клетки',thru.join(' ')||'нет')}}
