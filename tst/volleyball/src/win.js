// 상대 에이스를 막고 득점하기 (10인 3-3-4, 9인제 룰). 시간 0 = 상대 에이스가 스파이크를 때리는 순간
export default function(E){const{V,P,flip,shift,walk,PI,dig,still,setK,pt,onPlat,onHand,us,op,spike,mk,lab,RED,GRN,YEL,INK,FORM}=E;
const SC={},BLU='#3f8cff';
const setback=mk({p:[0,.85,0],pr:[-8,0,0],sp:[-14,0,0],LF:[.18,.1,0,8,2],LH:[.11,1.74,-.04],LE:[1,-.3,.4],LD:[-.1,.85,-.5],LP:[-.3,.8,-.3],cur:[.2,.2],spr:[.9,.9]});
// 블로킹: 제자리에서 곧게 떴다가 네트에서 떨어져 두 발로 착지
const bland=mk({p:[0,.74,-.13],pr:[14,0,0],sp:[4,0,0],LF:[.16,.02,0,4,8],LH:[.27,1.32,.06],LE:[.6,-1,-.1],LD:[0,1,.05],LP:[-.2,0,1]});
const crouch=mk({p:[0,.7,-.13],pr:[14,0,0],sp:[4,0,0],LF:[.16,.02,0,4,8],LH:[.27,1.3,.05],LE:[.6,-1,-.1],LD:[0,1,.05],LP:[-.2,0,1]});
const btake=mk({p:[0,1.02,-.05],pr:[2,0,0],LF:[.14,-.02,.03,4,55],LH:[.2,1.85,.12],LE:[1,-.2,0],LD:[0,1,.1],LP:[0,0,1]});
const block=(t0=0)=>[[-2,P.net],[-.5,P.net],[-.28,crouch],[-.12,btake],[.02,P.block],[.14,P.block],[.42,bland],[1,P.net]].map(([t,a])=>[t+t0,a]);
const cheer=mk({p:[0,.92,0],sp:[-6,0,0],su:[1,1],LF:[.2,.05,0,10,4],LH:[.34,1.98,.1],LE:[1,-.1,.1],LD:[.15,1,0],LP:[0,0,1],cur:[.9,.9]});
/* 수비 위치: 에이스가 우리 오른쪽(-x)에 있을 때 */
const ACE=[-3.3,1.05],DEF=[[4.0,-2.2],[-2.95,-.45],[-3.55,-.45],[2.6,-4.0],[-.1,-4.3],[-3.0,-3.2],[4.3,-6.4],[2.2,-7.4],[-.5,-9.1],[-4.0,-8.4]];
const SW=[2,1,0,5,4,3,9,8,7,6],MIR=DEF.map((_,i)=>[-DEF[SW[i]][0],DEF[SW[i]][1]]);
const SHADE=(m=1)=>[[-3.78*m,-.45],[-2.7*m,-.45],[.76*m,-10.5],[-5.25*m,-10.5],[-5.25*m,-4.2]];
/* 이어 붙이기: 우리 편 로컬 좌표. from→to 걷기, 앞 동작 끝에 연결 */
const cut=(K,a,b=99)=>K.filter(k=>k[0]>a&&k[0]<b);
const go=(pose,[x0,z0],[x1,z1],t0,t1)=>Math.hypot(x1-x0,z1-z0)<.08?[[t0,shift(pose,x0,z0)],[t1,shift(pose,x1,z1)]]:walk(pose,x0,z0,x1,z1,t0,t1,.75);
const rel=(b,p)=>[p[0]-b[0],p[1]-b[1]],mv=(K,o)=>K.map(([t,a])=>[t,shift(a,...o)]);
const party=(K,t)=>t?[...cut(K,-99,t),[t+.3,shift(cheer,...K.at(-1)[1].slice(0,1),K.at(-1)[1][2])],[t+.55,shift(cheer,K.at(-1)[1][0],K.at(-1)[1][2],.0)],[99,shift(cheer,K.at(-1)[1][0],K.at(-1)[1][2])]]:K;
const setBK=ts=>[[ts-.4,P.set],[ts-.03,P.set],[ts+.14,setback],[ts+.6,setback],[ts+1.1,P.net]];

/* 상대 팀. o.blk: {번호:[x,점프 시각]} , 에이스는 op 2 */
const oppo=(o={})=>{const A=[],home=FORM.map((p,i)=>[p[0],i<3?1.3:-p[1]]);Object.assign(home,o.home||{});
 for(let i=0;i<10;i++){const h=home[i],lz=(x,z)=>[-(x-h[0]),-(z-h[1])]; // 상대 로컬(180도 회전)
  if(i==2){let K=spike(0);const b=o.blk?.[2],H=ACE;const l=(x,z)=>[-(x-H[0]),-(z-H[1])];
   if(o.aceOff)K=[...cut(K,-9,.5),[.7,P.watch],...go(P.watch,[0,.35],l(...o.aceOff),1.5,o.aceT||3.6)];
   if(b)K=[...cut(K,-9,.5),[.8,shift(P.net,0,.4)],[b[1]-1,shift(P.net,...l(b[0],.5))],...mv(block(b[1]),l(b[0],.5)).filter(k=>k[0]>b[1]-.5)];
   A.push(op(2,...H,K,{id:'hit',noreact:1}));continue}
  if(i==1&&!o.noset){const b=o.blk?.[1],S=[.05,.95],l=(x,z)=>[-(x-S[0]),-(z-S[1])];let K=setK(-1.25);K=cut(K,-99,-.6);
   if(b)K.push([-.5,P.net],...go(P.net,[0,0],l(b[0],.5),Math.max(.2,b[1]-1.6),b[1]-.55),...mv(block(b[1]),l(b[0],.5)).filter(k=>k[0]>b[1]-.5));else K.push([-.3,P.net],[99,P.net]);
   A.push(op(1,...S,K,{id:'oset',noreact:1,yk:[[-.75,-PI/2-.25],[-.2,-PI]]}));continue}
  if(i==7&&!o.noset){A.push(op(7,1.3,7.8,dig(.3).map(([t,a])=>[t-2.95,a]),{id:'orec'}));continue}
  const b=o.blk?.[i];if(b){const q=lz(b[0],.5);A.push(op(i,...h,[[-9,P.net],...go(P.net,[0,0],q,b[1]-1.6,b[1]-.6),...mv(block(b[1]),q).filter(k=>k[0]>b[1]-.5)],{noreact:1}));continue}
  if(o.dive?.[i]!=null){const t=o.dive[i];A.push(op(i,...h,[[-9,P.ready],[t-.45,P.ready],[t-.15,P.step1],[t+.1,P.lunge],[t+.9,P.lungeabs],[t+1.8,shift(P.watch,0,.8)]]));continue}
  A.push(op(i,...h,still(i<3?P.watch:P.ready)))}
 return A};
const OB=[[-2.65,onPlat('orec',-2.65),1.7,'dig'],[-1.25,onHand('oset',-1.25,'R',1),1.5,'set'],[0,onHand('hit',0),.26,'hit']];

/* 한 랠리: 에이스 스파이크(0) → 디그(TC) → 토스(TS) → 우리 공격(TH) → 득점 */
const TC=.47,TS=2.45,TH=3.5;
function rally(o={}){const who=o.who??4,back=who==4,meN=o.me??who,fl=o.flight||.55,tgt=o.target||(back?[.3,6.3]:[-4.3,5.7]),win=o.cheer===false?0:TH+fl+.35;
 const id=n=>n==meN?'me':n==7?'rec':n==1?'set':n,A=[];
 const spk=(n,H,t,start,first,yaw)=>{const b=H;return us(n,...H,party([...first(p=>rel(b,p)),...go(P.relax,rel(b,start[0]),[0,-3],start[1],t-1.5),...cut(spike(t),t-1.5)],win),{id:id(n),noreact:1,yk:[[t-1.3,0],[t-.5,yaw]]})};
 A.push(spk(0,[3.75,-.85],back?TH-.3:TH-.2,[DEF[0],TC+.35],r=>[[-9,shift(P.ready,...r(DEF[0]))],[TC+.2,shift(P.ready,...r(DEF[0]))]],-.3));
 A.push(spk(2,[-3.75,-.85],back?TH-.3:TH,[[-3.55,-.45],.75],r=>mv(cut(block(0),-9,.5),r(DEF[2])),.3));
 A.push(spk(4,[0,-2.3],back?TH:TH-.35,[DEF[4],TC+.35],r=>[[-9,shift(P.ready,...r(DEF[4]))],[TC+.2,shift(P.ready,...r(DEF[4]))]],0));
 const S=[.3,-.85],q=rel(S,DEF[1]);
 A.push(us(1,...S,party([...mv(cut(block(0),-9,.5),q),[.62,shift(P.net,...q)],...go(P.net,q,[0,0],.65,TS-.85),...(back?setK(TS).filter(k=>k[0]>TS-.5):setBK(TS))],win),{id:id(1),noreact:1,yk:[[1.6,0],[2.0,1.25]]}));
 A.push(us(7,...DEF[7],party([...cut(dig(TC),-9,TC+1.5),[TC+1.6,P.watch],[TH+.4,P.watch]],win),{id:id(7),yaw:-.45,off:win||null}));
 for(const n of[3,5,6,8,9])A.push(us(n,...DEF[n],party([[-9,P.ready],[1.6,P.ready],...go(P.ready,[0,0],[(n==5?.6:n==3?-.4:0),n>5?1.6:.9],1.7,TH-.4),[TH+.4,shift(P.ready,(n==5?.6:n==3?-.4:0),n>5?1.6:.9)]],win),{off:win||null}));
 A.push(...oppo(back?{blk:{0:[3.5,TH-.28],1:[-2.75,TH-.28],2:[-3.4,TH-.24]},dive:{8:TH+fl}}:{blk:{0:[3.0,TH+.35],1:[-2.3,TH+.18]},aceOff:[-2.5,2.3],aceT:4.2,home:{5:[-1.7,4.7],9:[-2.9,8.4]}}));
 const B=[...OB,[TC,onPlat(id(7),TC),2.5,'dig'],[TS,onHand(id(1),TS,'R',1),back?1.35:1.55,'set'],[TH,onHand(id(who),TH),back?.8:.34,'hit'],[TH+fl,pt([tgt[0],.11,tgt[1]]),.5,'dig'],[TH+fl+.8,pt([tgt[0]*1.25,.12,tgt[1]+3.4]),0]];
 return{act:A,B,tgt}}
/* 에이스 스파이크만: 블로커 위치를 바꿔 비교 */
function hitAt(bx,ball,o={}){const A=[];for(let n=0;n<10;n++){if(n==1||n==2){A.push(us(n,bx[n-1],-.45,block(o.bt||0),{id:n==1?'set':'rb',noreact:1}));continue}
  if(n==7&&o.dig!==false){A.push(us(7,...DEF[7],dig(TC),{id:'rec',yaw:-.45}));continue}A.push(us(n,...DEF[n],still(P.ready)))}
 return{act:[...A,...oppo({aceOff:[-3.2,1.6]})],B:[...OB.slice(0,2),...ball]}}
const cam=(p,t,fov,p1,t1,fov1)=>({c0:{p,t,fov},c1:{p:p1||p,t:t1||t,fov:fov1||fov}});
const TOP=(z=-5.4)=>cam([0,15.2,-20.4],[0,0,z],38,[0,14.8,-19.8],[0,0,z],38);
const BACKV=cam([2.6,4.4,-14.6],[-.7,1.0,-1.6],36,[2.2,4.2,-13.9],[-.7,1.05,-1.4],36);
const NETV=cam([1.2,3.3,-6.6],[-2.9,1.75,.2],36,[.9,3.2,-6.2],[-2.95,1.85,.2],35);
const aceTag=(from=.3,to=99,dy)=>({k:'tag',a:'hit',t:'에이스',c:RED,fg:'#fff',from,to,dy});
const aceZone=(from=.3,to=99)=>({k:'zone',ids:['hit'],col:RED,from,to});

SC.intro=(L,E)=>{const p=rally({});return{act:p.act,B:p.B,shots:[
  {to:E(0)+.2,a:[[0,-1.2],[2.2,-.1],[3,0],[E(0)+.2,.05]],...cam([-6.4,1.3,-2.6],[-2.7,2.0,1.1],38,[-5.7,1.2,-2.2],[-2.9,2.05,1],36),tag:'슬로모션',all:1},
  {to:99,a:[[0,TH-.75],[2.4,TH],[3.4,TH+.55],[5,TH+1.6]],...cam([-4.4,3.0,-8.4],[.2,1.8,-.6],37,[-3.6,2.9,-7.6],[.3,1.7,.2],37),tag:'슬로모션',all:1}],
  cues:[{k:'big',from:E(0)+.35,to:99},aceTag(.4,E(0))]}};

SC.plan=(L,E)=>{const l=E(1)-L(1),q=[.24,.42,.66,.86].map(f=>L(1)+l*f);q[0]=L(1)+1.7;
 return{act:[...FORM.map((p,i)=>us(i,...p,still(i<3?P.net:P.ready))),...FORM.map((p,i)=>op(i,p[0],i<3?1.3:-p[1],still(P.watch),i==2?{id:'hit'}:{}))],B:[],
  shots:[{to:99,a:[[0,0],[99,99]],...TOP(-2.6)}],
  cues:[aceZone(.8),aceTag(.8,99,-80),{k:'arrows',list:[[[-3,.8],[-3.9,-7]],[[-3,.8],[.2,-8]],[[-3,.8],[3.8,-6]]],c:RED,from:1.9,to:L(1)},{k:'list',items:['서브로 흔들기','블로킹으로 좁히기','받아 올리기','세 갈래 공격'],at:q,from:L(1)+.3,to:99}]}};

SC.serve=(L,E)=>{const T=1.4,K=spike(0,1),tg=[-3.2,3.2],A=[];
 for(let n=0;n<10;n++)A.push(n==9?us(9,-1.4,-11.15,[...cut(K,-9,.3),[.36,P.sland],[.9,P.watch],...go(P.watch,[0,.0],[-1.4,2.8],1,3)],{id:'me',yaw:0}):us(n,...FORM[n],still(n<3?P.net:P.ready),{noreact:1}));
 const O=FORM.map((p,i)=>i==2?op(2,-3.2,5.1,dig(T,{form:P.lunge,abs:P.lungeabs,pre2:P.step1,lead:.3,land:P.ready,end:shift(P.watch,0,.85)}),{id:'hit'}):op(i,i==5?-1.6:p[0],i<3?1.5:-p[1]+(i==5?.8:0),still(i<3?P.watch:P.ready)));
 const s0=L(1)+.2;
 return{act:[...A,...O],B:[[-1.0,pt([-1.2,1.5,-13.3]),1.35],[0,onHand('me',0),2.2,'hit'],[T,onPlat('hit',T),1.5,'dig'],[T+1.5,pt([-6.2,.3,2.4]),0]],shots:[
  {to:L(1)-.1,a:[[0,-1.7],[2.2,-.45]],...cam([2.6,2.5,-15.2],[-1.3,1.6,-9],38,[2.3,2.4,-14.8],[-1.3,1.7,-8.6],38),all:1},
  {to:L(2)-.15,a:[[0,-.75],[.75,0],[.75+T,T],[3.4,2.4],[3.5,-.75],[4.25,0],[4.25+T,T],[7,2.4]],...cam([2.4,4.6,-16.6],[-1.2,1.2,-3],38,[1.8,4.5,-16],[-1.4,1.2,-2],37),tag:'실제 속도',all:1},
  {to:99,a:[[0,.55],[3.0,T],[4.2,T+.35],[7,T+1.4]],...cam([1.6,2.9,-2.4],[-3,.9,3.4],38,[1.0,2.8,-1.8],[-3.2,.9,3.6],36),tag:'슬로모션',all:1}],
  cues:[{k:'chip',txt:'첫 서브: 과감하게',from:L(1)+1.9,to:L(1)+3.9,c:RED},{k:'chip',txt:'두 번째 서브: 안전하게',from:L(1)+4.05,to:L(2)-.2,c:GRN},{k:'goal',at:tg,t:'서브 목표',from:L(1)+.2,to:L(2)+2.2},aceTag(L(2)+.2,99),{k:'chip',txt:'직접 받게 만들면, 공격 준비가 늦다',from:L(2)+2.6,to:99}]}};

SC.block=(L,E)=>{const p=hitAt([-2.95,-3.55],[[0,onHand('hit',0),0,'hit'],[.075,pt([-3.28,2.56,-.13]),.0,'dig'],[.52,pt([-3.75,.11,2.3]),.5],[1.3,pt([-4.3,.11,5.2]),0]],{dig:false});
 return{act:p.act,B:p.B,shots:[
  {to:L(1)-.1,a:[[0,-1.5],[2.6,.9]],...BACKV,tag:'실제 속도',all:1},
  {to:L(2)-.15,a:[[0,-.6],[2.2,-.12],[3.4,.05],[4.6,.12],[6,.4]],...cam([-1.7,2.5,-5.4],[-3.15,1.75,.4],37,[-1.9,2.5,-5],[-3.15,1.85,.4],36),tag:'슬로모션',all:1},
  {to:99,a:[[0,-.45],[2.0,-.12],[3.0,.05],[5.4,.1],[7.5,.6]],...cam([-8.6,2.7,-.5],[-3,1.75,-.05],30,[-8.3,2.75,-.4],[-3,1.85,-.05],29),tag:'슬로모션',all:1}],
  cues:[aceTag(.3,L(1)-.2),{k:'tag',a:'rb',t:'라이트: 직선',dy:40,from:L(1)+.3,to:L(2)-.3},{k:'tag',a:'set',t:'세터: 옆에 붙기',dy:110,from:L(1)+2.2,to:L(2)-.3},{k:'chip',txt:'어깨가 닿을 만큼 붙는다',from:L(1)+2.4,to:L(2)-.3},
   {k:'chip',txt:'에이스가 뜬 다음, 반 박자 늦게',from:L(2)+.2,to:L(2)+2.5},{k:'netplane',from:L(2)+2.4,to:99},{k:'chip',txt:'손은 우리 코트 쪽에서 멈춘다',c:GRN,from:L(2)+2.7,to:99}]}};

SC.gap=(L,E)=>{const good=hitAt([-2.95,-3.55],[[0,onHand('hit',0),.26,'hit'],[TC,onPlat('rec',TC),2.5,'dig'],[2.2,pt([.3,2.1,-.8]),0]]),bad=hitAt([-2.1,-3.75],[[0,onHand('hit',0),.12,'hit'],[.42,pt([-2.55,.11,-6.6]),.6,'dig'],[1.1,pt([-2.2,.2,-10.5]),0]],{dig:false});
 const c=cam([.9,3.9,-9.2],[-2.2,1.3,-1.2],38,[.6,3.8,-8.8],[-2.2,1.35,-1.2],38);
 return{act:good.act,B:good.B,alt:{act:bad.act,B:bad.B},shots:[
  {to:L(1)-.15,alt:1,a:[[0,-.5],[1.7,-.05],[2.2,.03],[4.2,.42],[5.2,.8]],...c,tag:'슬로모션',arc:1,af:0,mark:0,all:1},
  {to:99,a:[[0,-.5],[1.6,-.05],[2.0,.02],[3.8,TC],[5.2,1.1]],...c,tag:'슬로모션',arc:1,af:0,mark:1,all:1}],
  cues:[{k:'chip',txt:'벌어진 틈',from:.8,to:L(1)-.3,c:RED},{k:'chip',txt:'틈 없이 → 대각선으로 몰기',from:L(1)+.5,to:99,c:GRN}]}};

const formWalk=(to,t0,t1,from=FORM)=>FORM.map((_,i)=>{const b=to[i],f=rel(b,from[i]),a=i<3&&to[i][1]>-1?P.net:P.ready,m=a==P.ready&&from[i][1]>-1.2?P.watch:a;const K=[[0,shift(i<3?P.net:P.ready,...f)],[t0,shift(i<3?P.net:P.ready,...f)],...go(m,f,[0,0],t0+.03,t1),[99,a]];return[i,b,K]});
SC.form=(L,E)=>{const w0=.9,w1=2.9,bt=w1+.6;
 const act=[...formWalk(DEF,w0,w1).map(([i,b,K])=>us(i,...b,i==1||i==2?[...K.slice(0,-1),[bt,crouch],[bt+.3,P.block],[99,P.block]]:K,{id:i==1?'set':i})),...FORM.map((p,i)=>i==2?op(2,...ACE,[[0,P.relax],[99,P.relax]],{id:'hit'}):op(i,p[0],i<3?1.3:-p[1],still(P.watch)))];
 const f=[L(1)+3.9,L(1)+4.5,L(1)+5.4];
 return{act,B:[],shots:[{to:99,a:[[0,0],[99,99]],...TOP()}],
  cues:[aceTag(.2,99,-80),aceZone(.2),{k:'shade',poly:SHADE(),at:[-2.6,-5.9],from:L(1)+.3,to:99},{k:'zone',ids:[6,7,8,9],from:L(1)+3.2,to:L(2)-.15,c:YEL},
   {k:'arrows',list:[[[-3.1,.6],[3.4,-5.6]],[[-3.1,.6],[1.7,-6.7]]],c:RED,from:f[1],to:L(2)-.15},
   {k:'tag',a:9,t:'직선 깊은 공',from:f[0],to:L(2)-.15},{k:'tag',a:7,t:'대각선',from:f[1],to:L(2)-.15},{k:'tag',a:6,t:'짧은 대각선',from:f[1]+.2,to:L(2)-.15},{k:'tag',a:8,t:'블로커 넘는 깊은 공',from:f[2],to:L(2)-.15},
   {k:'zone',ids:[0,3,4,5],from:L(2)+.1,to:99,col:BLU},{k:'chip',txt:'연타 + 블로킹에 맞고 튄 공',from:L(2)+.4,to:99,c:BLU},{k:'arrows',list:[[[-3.1,.6],[-3,-2.4]],[[-3.1,.6],[-.5,-3.6]],[[-3.1,.6],[3.2,-1.9]]],c:YEL,from:L(2)+2.2,to:99}]}};

SC.dig=(L,E)=>{const p=rally({me:7,cheer:false});return{act:p.act,B:p.B,shots:[
  {to:L(1)-.1,a:[[0,-1.3],[1.3,-.2],[2.6,0],[4.2,.12]],...cam([4.9,2.3,-12.2],[-.6,1.05,-3],38,[4.6,2.2,-11.8],[-.6,1.05,-3],37),tag:'슬로모션',all:1},
  {to:L(2)-.15,a:[[0,.05],[1.7,TC-.02],[2.3,TC],[3.4,TC+.12],[4.6,TC+.35]],...cam([5.4,1.5,-5.1],[2.1,.85,-7.1],36,[5.1,1.45,-4.9],[2.1,.95,-7.1],35),tag:'슬로모션',sk:.7},
  {to:99,a:[[0,TC-.05],[4.4,TS],[6,TS+.35]],...cam([5.4,3.2,-12.4],[1.0,2.1,-3.4],42,[4.9,3.0,-11.6],[.9,2.2,-3],41),tag:'슬로모션',arc:1,af:TC,all:1}],
  cues:[{k:'chip',txt:'때리는 순간, 모두 멈춘다',from:1.2,to:E(0)+.3},lab(1,.7,'plat','면만 대기',1420,560,{e:1}),lab(1,1.5,'hipL','엉덩이는 낮게',480,640,{e:1}),{k:'chip',txt:'목표: 코트 가운데로 높게',c:GRN,from:L(2)+.3,to:99},{k:'tag',a:'set',t:'세터가 따라간다',from:L(2)+2,to:99}]}};

/* 블로킹에 맞은 공: 블로킹 1 → 연결 2 → 공격 3 */
SC.touch=(L,E)=>{const T2=1.25,T3=2.5,Q=[-.2,-5.6],A=[];
 for(let n=0;n<10;n++){if(n==1||n==2){A.push(us(n,...DEF[n],[...cut(block(0),-9,.9),[1,P.net]],{id:n==1?'set':'rb',noreact:1}));continue}
  if(n==4){const f=rel(Q,DEF[4]);A.push(us(4,...Q,[[-9,shift(P.ready,...f)],[.15,shift(P.ready,...f)],...go(P.watch,f,[0,0],.2,T2-.4),...setK(T2).filter(k=>k[0]>T2-.45&&k[0]<T2+.9),[T2+1,P.watch]],{id:'rec',noreact:1,yk:[[.4,0],[T2-.3,.72]]}));continue}
  if(n==0){const H=[3.75,-.85];A.push(us(0,...H,[[-9,shift(P.ready,...rel(H,DEF[0]))],[.3,shift(P.ready,...rel(H,DEF[0]))],...go(P.relax,rel(H,DEF[0]),[0,-3],.35,T3-1.5),...cut(spike(T3),T3-1.5)],{id:'me',yk:[[T3-1.3,0],[T3-.5,-.35]]}));continue}
  A.push(us(n,...DEF[n],still(P.ready)))}
 const p={act:[...A,...oppo({aceOff:[-3.2,1.8],blk:{0:[3.2,T3+.12]}})],B:[...OB.slice(0,2),[0,onHand('hit',0),0,'hit'],[.075,pt([-3.1,2.62,-.2]),1.7,'dig'],[T2,onHand('rec',T2,'R',1),2.1,'set'],[T3,onHand('me',T3),.3,'hit'],[T3+.5,pt([-.2,.11,6.4]),.5,'dig'],[T3+1.3,pt([-1.5,.11,9.8]),0]]};
 const s=L(1)-.1,m=2.3;
 return{act:p.act,B:p.B,shots:[
  {to:s,a:[[0,-.7],[1.9,-.02],[2.9,.1],[s,.85]],...cam([1.6,3.4,-8.8],[-2.5,1.8,-1],38,[1.4,3.4,-8.6],[-2.2,2.1,-1.5],40),tag:'슬로모션',all:1},
  {to:99,a:[[0,.75],[1.6,T2],[4.1,T3],[4.8,T3+.5],[6,T3+1.1]],...cam([-4.6,4.6,-13.6],[.9,1.5,-2],40,[-4.1,4.3,-12.8],[1.1,1.5,-1.6],39),tag:'슬로모션',arc:1,af:0,all:1}],
  cues:[{k:'count',items:['블로킹','높이 올리기','공격'],at:[2.1,s+1.6,s+4.1],from:.6,to:99}]}};

SC.flip=(L,E)=>{const w0=.8,w1=3.2,bl=L(1)+.9;
 return{act:[...formWalk(MIR,w0+.3,w1,DEF).map(([i,b,K])=>us(i,...b,i<2?[...K.slice(0,-1),[bl,crouch],[bl+.3,P.block],[99,P.block]]:K,{id:i==1?'set':i,noreact:1})),
   ...FORM.map((p,i)=>i==2?op(2,3.3,1.05,[[0,shift(P.relax,6.6,0)],[w0,shift(P.relax,6.6,0)],...walk(P.relax,6.6,0,0,0,w0+.05,w1-.3,.8),[99,P.relax]],{id:'hit'}):i==0?op(0,-3,1.6,[[0,shift(P.watch,-6,-.9)],[w0,shift(P.watch,-6,-.9)],...walk(P.watch,-6,-.9,0,0,w0+.05,w1-.3,.8),[99,P.watch]]):op(i,p[0],i<3?1.6:-p[1],still(P.watch)))],B:[],
  shots:[{to:99,a:[[0,0],[99,99]],...TOP()}],
  cues:[aceTag(.1,99,-80),aceZone(.1),{k:'shade',poly:SHADE(),at:[-2.6,-5.9],from:.05,to:w0+.4},{k:'shade',poly:SHADE(-1),at:[2.6,-5.9],from:w1+.2,to:99},{k:'chip',txt:'에이스를 따라 대형도 반대로',from:w0+.2,to:E(0)+.3},
   {k:'tag',a:0,t:'레프트',dx:-90,from:L(1)+.3,to:99},{k:'tag',a:'set',t:'세터',dx:70,from:L(1)+.8,to:99},{k:'zone',ids:[0,'set'],from:L(1)+.2,to:99,c:YEL}]}};

SC.trans=(L,E)=>{const T=[[3.9,-4.0],[.3,-.85],[-3.9,-4.0],[2.4,-4.9],[0,-5.6],[-2.4,-4.4],[4.0,-7.6],[2.0,-7.4],[-.8,-8.8],[-3.8,-7.8]],w0=L(1)+.1,w1=w0+2.6,r=L(2)+.7,G=[[3.6,-1.3],,[-3.6,-1.3],,[0,-2.8]];
 const act=formWalk(T,w0,w1,DEF).map(([i,b,K])=>{const g=G[i];return us(i,...b,g?[...K.slice(0,-1),[r,P.relax],...go(P.relax,[0,0],rel(b,g),r+.03,r+1.5),[99,shift(P.relax,...rel(b,g))]]:K,{id:i==1?'set':i,noreact:1})});
 return{act:[...act,...FORM.map((p,i)=>op(i,p[0],i<3?1.3:-p[1],still(P.watch),i==2?{id:'hit'}:{}))],B:[],shots:[{to:99,a:[[0,0],[99,99]],...TOP()}],
  cues:[aceTag(.2,99,-80),{k:'arrows',list:[[DEF[1],T[1]]],from:w0,to:w0+2.4},{k:'tag',a:'set',t:'세터',from:w0,to:99},{k:'arrows',list:[[DEF[0],T[0]],[[-3.55,-.6],T[2]]],from:L(1)+2.3,to:L(1)+4.8},{k:'tag',a:0,t:'레프트',from:L(1)+2.4,to:99},{k:'tag',a:2,t:'라이트',from:L(1)+2.6,to:99},
   {k:'tag',a:4,t:'중위 센터',from:L(2)+.1,to:99},{k:'zone',ids:[0,2,4],from:L(2)+.1,to:99,c:YEL},{k:'arrows',list:[[[3.6,-1],[2.4,5]],[[0,-2.5],[0,5.6]],[[-3.6,-1],[-4,5]]],from:r+1.2,to:99},{k:'chip',txt:'세 갈래 공격',c:GRN,from:L(2)+.4,to:99}]}};

SC.side=(L,E)=>{const p=rally({who:2,cheer:false}),d=L(1)-.1,d2=L(2)-.2;return{act:p.act,B:p.B,shots:[
  {to:d,a:[[0,TC-.1],[d,TC-.1+d]],...BACKV,tag:'실제 속도',all:1},
  {to:d2,a:[[0,.1],[2.4,1.6],[4.4,2.6]],...cam([-7.6,3.6,-4.8],[-2.6,1.1,1.6],38,[-7.2,3.5,-4.4],[-2.6,1.1,1.9],37),tag:'슬로모션',all:1},
  {to:99,a:[[0,TH-.5],[1.4,TH-.02],[1.8,TH+.03],[3.0,TH+.55],[4,TH+1.1]],...cam([-1.6,4.4,-8.4],[-3.5,1.1,1.8],40,[-1.8,4.2,-8],[-3.6,1,2],39),tag:'슬로모션',arc:1,af:TS,all:1}],
  cues:[aceTag(.2,d2),{k:'chip',txt:'착지 → 복귀가 늦다',c:RED,from:L(1)+.8,to:d2},{k:'goal',at:p.tgt,t:'에이스 뒤 빈자리',dy:64,from:L(1)+2,to:99}]}};

SC.back=(L,E)=>{const p=rally({cheer:false}),d=L(1)-.1,d2=L(2)-.2;return{act:p.act,B:p.B,shots:[
  {to:d,a:[[0,TS-.6],[d,TS-.6+d*.75]],...BACKV,tag:'슬로모션',all:1},
  {to:d2,a:[[0,TS-.35],[2,TS+.35],[4,TH-.28],[5,TH-.24]],...cam([.2,5.6,-10.6],[0,1.4,.4],42,[.1,5.4,-10],[0,1.5,.6],41),tag:'슬로모션',all:1},
  {to:99,a:[[0,TS],[2.2,TH-.12],[3.0,TH],[4.2,TH+.45],[6.5,TH+1.2]],...cam([-4.2,3.4,-9.4],[.1,1.8,-.8],38,[-3.6,3.2,-8.6],[.2,1.7,0],38),tag:'슬로모션',arc:1,af:TS,all:1}],
  cues:[{k:'tag',a:0,t:'미끼',from:L(1)+.5,to:d2},{k:'tag',a:2,t:'미끼',from:L(1)+.7,to:d2},{k:'chip',txt:'양쪽이 먼저 뛰어 블로커를 벌린다',from:L(1)+.4,to:d2},{k:'tag',a:'me',t:'후위공격',c:YEL,fg:INK,from:.5,to:d},{k:'chip',txt:'가운데가 비었다!',c:GRN,from:L(2)+.4,to:99},{k:'goal',at:p.tgt,t:'빈 곳',dy:58,from:L(2)+.6,to:99}]}};

SC.rally=(L,E)=>{const p=rally({}),s1=L(1)-.2,s2=L(2)-.1,s3=L(3)-.1,z=t=>s3+t;return{act:p.act,B:p.B,shots:[
  {to:s1,a:[[0,-2.5],[1.4,-2.5],[1.4+7.4,4.9]],...cam([3.0,5.0,-15.4],[-.4,1.1,-1],38,[1.6,4.7,-14.4],[-.2,1.1,.2],38),tag:'실제 속도',all:1},
  {to:s2,a:[[0,-.6],[2.2,-.03],[3.1,.08],[4.2,.16]],...cam([-.9,2.7,-6.4],[-2.9,1.7,.2],38,[-1.2,2.7,-6],[-2.8,1.75,.2],37),tag:'슬로모션',all:1},
  {to:s3,a:[[0,.08],[1.2,TC],[1.6,TC+.04],[3.6,1.5]],...cam([5.6,2.4,-11.6],[1.2,1.3,-5],40,[5.3,2.5,-11.2],[1.1,1.9,-4.6],41),tag:'슬로모션',arc:1,af:0,all:1},
  {to:99,a:[[0,TS-.1],[2.4,TH-.1],[3.2,TH],[4.4,TH+.5],[5.4,TH+1.0],[7.4,TH+3]],...cam([-4.8,3.4,-9.6],[.2,1.7,-.6],39,[-3.8,3.3,-8.6],[.2,1.5,.6],41),tag:'슬로모션',arc:1,af:TS,all:1}],
  cues:[aceTag(.3,3.7),...[['① 블로킹',-.25,.3],['② 받아 올리기',.4,1.6],['③ 세터 토스',TS-.3,TS+.6],['④ 후위공격',TH-.3,TH+.4]].map(([t,a,b])=>({k:'chip',txt:t,from:3.9+a,to:3.9+b+.25})),{k:'pop',t:'득점!',from:3.9+TH+.55,to:s1},
   {k:'chip',txt:'① 블로킹: 직선 막기',from:s1+.4,to:s2-.1},{k:'chip',txt:'② 낮게 받아 높이 띄우기',from:s2+.3,to:s3-.1},{k:'chip',txt:'③ 양쪽은 미끼, 가운데로 토스',from:z(.3),to:z(2.6)},{k:'chip',txt:'④ 후위공격',c:GRN,from:z(2.7),to:z(4.4)},{k:'pop',t:'득점!',from:z(4.5),to:99}]}};

SC.outro=(L,E)=>{const p=rally({who:2}),l=E(0)-L(0),q=[.13,.36,.56,.8].map(f=>L(0)+l*f),n=L(1);
 return{act:p.act,B:p.B,shots:[{to:n-.1,a:[[0,-1.6],[n,.4]],...cam([2.6,4.6,-14.8],[1.2,1.0,-1.6],37,[2.4,4.5,-14.4],[1.2,1,-1.6],37),tag:'슬로모션',all:1},{to:99,a:[[0,.2],[3.4,TH+.4],[6,TH+2.6],[9,TH+5]],...cam([3.0,4.6,-14.6],[-.6,1.1,-1.4],37,[2.2,4.1,-13.2],[-.6,1.1,-1.4],37),all:1}],
  cues:[{k:'list',items:['서브로 흔들기','둘이 붙어 막기','낮게 받아 높이','세 갈래 공격'],at:q,from:L(0),to:n-.1},{k:'chip',txt:'하나만 받아 올려도, 우리 득점 기회',c:GRN,from:n+2.6,to:99}]}};

const HEAD={intro:.4,plan:.3,rally:.4},TAIL={intro:1.1,plan:1.1,serve:.9,block:1.2,gap:1.0,form:1.4,dig:.9,touch:1.2,flip:1.2,trans:1.3,side:1.9,back:1.4,rally:2.6,outro:2.4};
const TITLE={plan:['작전','에이스 한 명을 기준으로'],serve:['1단계','서브로 흔들기'],block:['2단계','두 명 블로킹'],gap:['2단계','블로킹 틈'],form:['3단계','수비 위치'],dig:['3단계','받아 올리기'],touch:['9인제','블로킹에 맞은 공'],flip:['응용','에이스가 옮기면'],trans:['4단계','공격으로 바꾸기'],side:['득점 길 1','양쪽 공격'],back:['득점 길 2','후위공격'],rally:['실전','한 번에 이어 보기'],outro:['정리','에이스를 이기는 네 단계']};
const init=pool=>{pool.op[2].c.j.set('#5b2a9d')}; // 에이스는 보라색 유니폼
return{SC,TITLE,HEAD,TAIL,init,file:'win.json',big:['10인 3-3-4 · 9인제 룰 승리 작전','에이스를 막고','득점하는 법']}}
