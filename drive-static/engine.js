export function createNightDrive(root,opts){'use strict';
const $=s=>root.querySelector('[data-nd="'+s.slice(1)+'"]'), cv=$('#v'), g=cv.getContext('2d',{alpha:false});
const RM=opts.reducedMotion??matchMedia('(prefers-reduced-motion: reduce)').matches;
const FAST=!!opts.fast, NOW=()=>opts.now?opts.now():Date.now();
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, ss=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const Q=new URLSearchParams(opts.query||'');
let store={v:0,mi:0};try{store=Object.assign(store,JSON.parse(localStorage.getItem('nd1')||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem('nd1',JSON.stringify(store))}catch(e){}};
let seed=(+Q.get('seed')||opts.seed||(Date.now()/864e5|0))*7+(opts.seed?0:store.v*131)+11;
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const R=rng(seed);
const h1=n=>{n=Math.imul(n^(n>>>16),0x45d9f3b);n=Math.imul(n^(n>>>16),0x45d9f3b);return((n^(n>>>16))>>>0)/4294967296};

/* ---------- colour: few levels, ordered dither, like a 256 colour screen ---------- */
const LV=[0,9,20,34,52,76,106,142,188,255], BAY=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5], LUT=new Uint8Array(16*256);
for(let b=0;b<16;b++)for(let v=0;v<256;v++){let i=0;while(i<LV.length-2&&v>=LV[i+1])i++;const t=(v-LV[i])/(LV[i+1]-LV[i]);LUT[b*256+v]=t>(b+.5)/16?LV[i+1]:LV[i]}
const NO=new Float32Array(65536);{const r=rng(5);for(let i=0;i<65536;i++)NO[i]=r();const c=new Float32Array(65536);for(let y=0;y<256;y++)for(let x=0;x<256;x++){let s=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)s+=NO[((y+j)&255)*256+((x+i)&255)];c[y*256+x]=s/9*.65+NO[y*256+x]*.35}NO.set(c)}
const GA=new Float32Array(400);for(let i=0;i<400;i++){const u=i/96;GA[i]=Math.exp(-u*u*1.25)}
function vn(x){const i=Math.floor(x),f=x-i,u=f*f*(3-2*f);return lerp(h1(i+9001),h1(i+9002),u)}
const fbm=x=>vn(x)*.55+vn(x*2.1+40)*.27+vn(x*4.7+90)*.18;

let W,H,S,f,HY,DT,C,img,b32,PM,PW,HS,skyN,skyD,milky,stars,ridgeA,ridgeB,foot,moonA,moonE,moonR,portrait;
const camH=1.3;

function moonPhase(){const d=(Date.now()-Date.UTC(2000,0,6,18,14))/864e5;const p=(d/29.530588853)%1;return p}
const MP=moonPhase(), ILL=(1-Math.cos(MP*2*Math.PI))/2;

function size(){
  const vw=root.clientWidth||innerWidth,vh=root.clientHeight||innerHeight;portrait=vh>vw*1.05;
  S=portrait?Math.max(2,Math.round(vw/195)):Math.max(2,Math.round(vh/285));
  W=Math.ceil(vw/S);H=Math.ceil(vh/S);cv.width=W;cv.height=H;
  f=portrait?W*1.02:Math.max(W*.6,H*.9);N0=portrait?.9:2.2;N1=portrait?4.4:6.5;
  const dash=$('#dash').offsetHeight/S;DT=Math.round(H-dash);
  HY=Math.round(DT*(portrait?.56:.55));
  C=new Int16Array(W*H*3);img=g.createImageData(W,H);b32=new Uint32Array(img.data.buffer);
  PM=Math.ceil(f*.75);PW=W+2*PM;HS=HY+14;
  const r=rng(77);
  skyN=new Uint8Array(PW*HS*3);skyD=new Uint8Array(PW*HS*3);milky=new Uint8Array(PW*HS);
  for(let y=0;y<HS;y++){const e=clamp(1-y/HY,0,1);
    for(let x=0;x<PW;x++){const a=(x-PW/2)/f,i=(y*PW+x)*3;
      const town=Math.exp(-Math.pow((a+.34)/.3,2))*Math.exp(-e*9)*26, hz=Math.exp(-e*5);
      skyN[i]=4+hz*9+town;skyN[i+1]=6+hz*13+town*.62;skyN[i+2]=16+hz*24+town*.25+e*3;
      const su=Math.exp(-Math.pow(a/.55,2)), k=Math.exp(-e*3.1), k2=Math.exp(-e*7);
      skyD[i]=clamp(28+k*150*(.55+.45*su)+k2*110*su,0,255);skyD[i+1]=clamp(36+k*62+k2*110*su,0,255);skyD[i+2]=clamp(78+k*52-k2*62*su,0,255);
      const bx=a*Math.cos(.62)+e*.9*Math.sin(.62)-.18, along=-a*Math.sin(.62)+e*.9*Math.cos(.62);
      const n=fbm(along*9+3)*.7+fbm(along*21+bx*30+7)*.5, core=Math.exp(-Math.pow(bx/(.11+.03*n),2)), rift=Math.exp(-Math.pow((bx-.012-.03*(fbm(along*7)-.5))/.026,2));
      milky[y*PW+x]=clamp(core*(30+86*n)*(1-rift*.72)*ss(0,.22,e),0,170)}}
  stars=[];const ns=Math.round(PW*HS/(portrait?115:130));
  for(let i=0;i<ns;i++){const m=Math.pow(r(),5);stars.push([r()*PW|0,(r()*HS*.98)|0,40+m*215,r()*6.28,r()<.2?1:r()<.3?2:0,m>.55?1:0,r()])}
  ridgeA=new Float32Array(PW);ridgeB=new Float32Array(PW);foot=new Float32Array(PW);const u=H/270*(portrait?.8:1);
  for(let x=0;x<PW;x++){const a=(x-PW/2)/f;ridgeA[x]=(7+fbm(a*4.5+20)*34)*u;ridgeB[x]=(2+fbm(a*8+70)*16)*u;foot[x]=(2+Math.pow(Math.abs(a),1.2)*56+fbm(a*13+5)*5*Math.min(1,Math.abs(a)*3+.25))*u}
  moonA=portrait?.24:.47;moonE=HY*(portrait?.50:.62);moonR=portrait?11:12;
}
/* ---------- sprites ---------- */
function mk(w,h,fn){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=false;fn(x,w,h);const d=x.getImageData(0,0,w,h).data;return{w,h,d}}
function joshua(sd){const r=rng(sd);return mk(72,92,(x,w,h)=>{x.lineCap='round';
  const tuft=(px,py,a)=>{for(let i=0;i<26;i++){const b=a+(r()-.5)*3.3,l=6+r()*6;x.strokeStyle=`rgb(${120+r()*70|0},${140+r()*70|0},${88+r()*50|0})`;x.lineWidth=1;x.beginPath();x.moveTo(px,py);x.lineTo(px+Math.cos(b)*l,py+Math.sin(b)*l);x.stroke()}};
  const br=(px,py,a,l,t,n)=>{const ex=px+Math.cos(a)*l,ey=py+Math.sin(a)*l;x.strokeStyle='rgb(132,108,82)';x.lineWidth=t;x.beginPath();x.moveTo(px,py);x.lineTo(ex,ey);x.stroke();
    if(n<=0){tuft(ex,ey,a);return}const k=n>1&&r()<.45?3:2;for(let i=0;i<k;i++)br(ex,ey,clamp(a+(i-(k-1)/2)*(.75+r()*.5)+(r()-.5)*.3,-3,-.14),l*(.55+r()*.28),Math.max(2,t*.74),n-1)};
  br(w/2,h,-1.57+(r()-.5)*.16,h*.3,6,r()<.5?2:3)})}
const bush=sd=>{const r=rng(sd);return mk(34,20,(x,w,h)=>{for(let i=0;i<110;i++){const a=-Math.PI*r(),l=5+r()*12;x.strokeStyle=`rgb(${120+r()*80|0},${120+r()*70|0},${90+r()*50|0})`;x.beginPath();x.moveTo(w/2+(r()-.5)*9,h);x.lineTo(w/2+Math.cos(a)*l*1.25,h+Math.sin(a)*l*.98);x.stroke()}})};
const JT=[1,2,3,8].map(joshua),BU=[4,5,6].map(bush);
const MAN=mk(26,54,(x)=>{const b=(c,a,y,w,h)=>{x.fillStyle=c;x.fillRect(a,y,w,h)};b('#6d5a49',9,1,9,2);b('#6d5a49',6,3,15,2);b('#1b1712',10,5,7,6);b('#8c7d66',8,11,11,20);b('#7a6c57',7,12,3,17);b('#8c7d66',17,12,6,3);b('#8c7d66',21,9,3,5);b('#c79f7f',21,6,2,3);b('#40424e',9,31,4,20);b('#40424e',14,31,4,20);b('#201a16',8,51,5,3);b('#201a16',14,51,5,3);b('#5b4a37',2,40,6,12)});
const BOOTH=mk(30,62,(x)=>{x.fillStyle='#2c3440';x.fillRect(1,2,28,60);x.fillStyle='#fff6cf';x.fillRect(3,3,24,6);x.fillStyle='#c9e6e2';x.fillRect(4,11,10,20);x.fillRect(16,11,10,20);x.fillStyle='#7fa9a8';x.fillRect(4,33,10,26);x.fillRect(16,33,10,26);x.fillStyle='#1a2027';x.fillRect(17,17,7,11);x.fillStyle='#e8e8e8';x.fillRect(18,19,2,7);x.fillStyle='#333';x.fillRect(5,4,20,1);x.font='bold 6px monospace';x.fillStyle='#b3261e';x.fillText('PHONE',5,8.4)});
const CABIN=mk(60,34,(x)=>{x.fillStyle='#4a4038';x.fillRect(6,13,48,21);x.fillStyle='#312a26';x.beginPath();x.moveTo(1,14);x.lineTo(30,1);x.lineTo(59,14);x.fill();x.fillStyle='#211c1a';x.fillRect(37,18,9,16);x.fillStyle='#ffcf7a';x.fillRect(13,18,14,9);x.fillStyle='#4a4038';x.fillRect(19.5,18,1,9);x.fillRect(13,22,14,1)});
function sign(lines,o={}){const w=o.w||104,pad=6,lh=o.lh||13,h=lines.length*lh+pad*2-1,bg=o.bg||'#17663c',fg=o.fg||'#f4f7ee';
  return mk(w,h+34,(x)=>{x.fillStyle='#8b8f92';x.fillRect(w*.2|0,h,3,34);x.fillRect(w*.8|0,h,3,34);x.fillStyle=bg;x.beginPath();x.roundRect(0,0,w,h,5);x.fill();x.strokeStyle=fg;x.lineWidth=1;x.beginPath();x.roundRect(2.5,2.5,w-5,h-5,4);x.stroke();
    x.fillStyle=fg;x.textAlign='center';lines.forEach((l,i)=>{x.font=(o.big&&i==0?'32px':'16px')+' VT';x.fillText(l,w/2+.5,pad+(o.big&&i==0?20:9+(o.big?10:0))+i*lh)});
    const r=rng(w+lines.length);x.fillStyle='#0c0c0c';for(let i=0;i<3;i++)x.fillRect(6+r()*(w-12)|0,5+r()*(h-10)|0,2,2)})}
let SG={},TITLE;
function signs(){const Y={bg:'#d8a118',fg:'#141008'};
  const N=LIT;TITLE=mk(176,92,(x,w)=>{const bh=72;x.fillStyle='#85898c';x.fillRect(34,bh,4,20);x.fillRect(138,bh,4,20);x.fillStyle='#14603a';x.beginPath();x.roundRect(0,0,w,bh,6);x.fill();x.strokeStyle='#f2f6ec';x.beginPath();x.roundRect(2.5,2.5,w-5,bh-5,5);x.stroke();x.fillStyle='#f6f9f0';x.textAlign='center';x.font='38px VT';x.fillText(store.v?'STILL DARK':'NIGHT DRIVE',w/2,31);x.font='16px VT';x.fillText('EVERY LIGHT OUT THERE',w/2,46);x.fillText('IS SOMEBODY LISTENING',w/2,59);x.fillStyle='#0a0a0a';[[14,12],[161,41],[23,60]].forEach(p=>x.fillRect(p[0],p[1],2,2))});
  SG={noserv:sign(['NO SERVICES','NEXT 114 MI']),dip:sign(['DIP'],{...Y,w:44}),above:sign(['SPEED CHECKED','FROM ABOVE'],{bg:'#f1f2ec',fg:'#111'}),slow:sign(['SLOW FOR','WHATEVER THAT IS'],{...Y,w:122}),gas:sign(['LAST GAS','WE MEANT IT']),pop:sign(['POPULATION',String(N)],{w:92}),town:sign(['YOU PASSED','THIS ALREADY'],{w:108}),dawn:sign(['MORNING','12 MI'],{w:84})}}

/* ---------- the people ---------- */
let LIT=Math.max(0,Math.round(+Q.get('n')||opts.lights||0));
const WARM=[255,196,112],COL=[WARM,[255,214,150],[255,170,84],[190,226,255],[126,255,170],WARM,[255,196,112]];
let porch=[];
function mkPorch(i,first){const near=i%4==0, side=R()<.5?-1:1;return{i,s:pos+(first?90+Math.pow((i+.5)/LIT,1.1)*1900:2100+R()*500),lat:side*(near?24+R()*24:80+Math.pow(R(),.75)*760),near,c:COL[R()*COL.length|0],xmas:near&&R()<.75||R()<.12,on:first?0:1,want:1,fl:0,tw:R()*9,ph:R()}}
const elev=l=>near(l)?1.2:Math.pow(Math.abs(l)/100,1.2)*9.5+1;const near=l=>Math.abs(l)<60;
const LONER=5;

/* ---------- state ---------- */
let pos=0,v=0,carLat=5.6,look=0,lookT=0,T=0,mode='park',mt=0,hi=0,dawn=0,amb=0,green=0,bounce=0,bv=0,starUp=0,engine=0,lamp=1,ev=null,evI=0,nextEv=9,flashes=0,tailOn=false,tailGone=false,signsOut=[],nextSign=150,signI=0,clockM=0,seen=[],caps=[],manAt=[],boothAt=null,eyesAt=null,meteors=[];
const NIGHT=RM?170:150, V=RM?9:27;
const rx=s=>22*Math.sin(s/310)+9*Math.sin(s/131+1), rdx=s=>22/310*Math.cos(s/310)+9/131*Math.cos(s/131+1);
let RX0=0,RD0=0;const c=z=>rx(pos+z)-RX0-RD0*z;
let CX=0,N0=2.5,N1=7;
const pX=(X,z)=>CX+X*f/z, pY=(h,z)=>HY+bo+(camH-h)*f/z;let bo=0;

function lit(X,z){if(z<2.5)return 0;const aX=Math.abs(X);const lo=ss(N0,N1,z)*Math.exp(-Math.pow(z/25,1.35))*1.55*Math.exp(-Math.pow(aX/(1.9+z*.27),2)*1.25);const h=ss(3,10,z)*Math.exp(-z/70)*2.1*Math.exp(-Math.pow(aX/(2.2+z*.24),2)*1.25);return lamp*(lo+h*hi)}
function put(x,y,r,gg,b){x|=0;y|=0;if(x<0||y<0||x>=W||y>=DT)return;const i=(y*W+x)*3;C[i]=r;C[i+1]=gg;C[i+2]=b}
function add(x,y,r,gg,b){x|=0;y|=0;if(x<0||y<0||x>=W||y>=DT)return;const i=(y*W+x)*3;C[i]+=r;C[i+1]+=gg;C[i+2]+=b}
function glow(x,y,rad,col,k){const x0=Math.floor(x-rad),x1=Math.ceil(x+rad),y0=Math.floor(y-rad),y1=Math.ceil(y+rad);for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){const d=Math.hypot(i-x,j-y)/rad;if(d>=1)continue;const a=(1-d)*(1-d)*k;add(i,j,col[0]*a,col[1]*a,col[2]*a)}}
function spr(sp,X,z,hm,o={}){const sc=hm*f/z/sp.h,w=sp.w*sc,h=sp.h*sc;if(h<1.2)return;const L=(o.k||1)*lit(X,z),x0=pX(X,z)-w/2,y1=pY(o.lift||0,z),y0=y1-h;if(x0>W||x0+w<0)return;
  const ar=amb*(o.a||1),lr=L*1.02+ar*.55+dawn*.5,lg=L*.9+ar*.66+green*.9+dawn*.4,lb=L*.68+ar+dawn*.52+.02,em=o.em||0,d=sp.d,iX=1/sc;
  for(let y=Math.max(0,Math.round(y0));y<Math.min(DT,y1);y++){const sy=((y+.5-y0)*iX)|0;if(sy<0||sy>=sp.h)continue;for(let x=Math.max(0,Math.round(x0));x<Math.min(W,x0+w);x++){const sx=((x+.5-x0)*iX)|0;if(sx<0||sx>=sp.w)continue;const k=(sy*sp.w+sx)*4;if(d[k+3]<120)continue;const i=(y*W+x)*3;C[i]=Math.min(255,d[k]*(lr+em));C[i+1]=Math.min(255,d[k+1]*(lg+em));C[i+2]=Math.min(255,d[k+2]*(lb+em))}}}

function draw(){
  const head=Math.atan(RD0)+look, off=Math.round(PM+head*f), by=Math.round(bo);
  CX=W/2-look*f;
  /* sky */
  const sd=dawn,sn=1-dawn, mw=starUp*sn, gA=green*46;
  for(let y=0;y<HY+by+1&&y<DT;y++){const sy=clamp(y-by,0,HS-1);let p=(sy*PW+clamp(off,0,PW-W)),q=p*3,i=y*W*3;for(let x=0;x<W;x++,p++,q+=3,i+=3){const m=milky[p]*mw;C[i]=skyN[q]*sn+skyD[q]*sd+m*.92;C[i+1]=skyN[q+1]*sn+skyD[q+1]*sd+m*.9+gA;C[i+2]=skyN[q+2]*sn+skyD[q+2]*sd+m*1.12+gA*.3}}
  const sf=(.62+.38*starUp)*Math.pow(1-dawn,3);
  if(sf>.02)for(const s of stars){if(s[6]>.42+starUp*.58)continue;const x=s[0]-off;if(x<0||x>=W)continue;const y=s[1]+by,t=RM?1:.72+.28*Math.sin(T*3+s[3]*7),b=s[2]*sf*t;const cr=s[4]==1?1:s[4]==2?.8:.92,cb=s[4]==1?.75:1;add(x,y,b*cr,b*.92,b*cb);if(s[5]){const k=b*.3;add(x-1,y,k,k,k);add(x+1,y,k,k,k);add(x,y-1,k,k,k);add(x,y+1,k,k,k)}}
  /* tonight's real moon */
  const mx=PW/2+moonA*f-off, my=HY-moonE+by+dawn*18;
  if(mx>-60&&mx<W+60){const mf=(1-dawn*.62);glow(mx,my,moonR*4.6,[70,84,120],.5*ILL*mf);glow(mx,my,moonR*2.1,[120,130,160],.45*ILL*mf);const ph=MP*2*Math.PI,lx=Math.sin(ph),lz=-Math.cos(ph);
    for(let j=-moonR;j<=moonR;j++)for(let i=-moonR;i<=moonR;i++){const a=i/moonR,b=j/moonR,d=a*a+b*b;if(d>1)continue;const nz=Math.sqrt(1-d),l=clamp((a*lx+nz*lz)*1.6,0,1);const mar=NO[(((j*3+90)&255)*256)+((i*3+40)&255)]*.3+(Math.hypot(a+.3,b+.25)<.36?.2:0)+(Math.hypot(a-.3,b+.02)<.27?.16:0)+(Math.hypot(a+.12,b-.42)<.2?.12:0);const e=(235*(1.12-mar)*l)*mf+(d<.98?6:0);if(l>.03)put(mx+i,my+j,Math.min(255,e+8),Math.min(255,e+3),Math.min(255,e*.93))}
    moonX=mx;moonY=my}
  for(const m of meteors){const a=m.t/m.d;if(a>1)continue;for(let k=0;k<m.n;k++){const u=a-k*.012;if(u<0)break;const x=(m.x+m.dx*u)*W,y=(m.y+m.dy*u)*HY,b=(1-k/m.n)*230*(1-a*.4)*(1-dawn);add(x,y,b*(m.g?.5:1),b,b*(m.g?.6:1))}}
  if(ev&&ev.sky)ev.sky(ev.t);
  /* ridges */
  for(let x=0;x<W;x++){const p=clamp(x+off,0,PW-1),hA=ridgeA[p],hB=ridgeB[p],hF=foot[p];const yA=HY+by-hA|0,yB=HY+by-hB|0,yF=HY+by-hF|0;const top=Math.min(yA,yB,yF);
    for(let y=Math.max(0,top);y<=HY+by&&y<DT;y++){let r,gg,b;const e=(HY+by-y)/40;if(y>=yF){r=3+dawn*26;gg=4+dawn*22+green*30;b=7+dawn*36}else if(y>=yB){r=6+dawn*58;gg=8+dawn*42+green*34;b=15+dawn*66}else{const rim=y<yA+2?1:0;r=9+rim*7*ILL+dawn*96;gg=12+rim*9*ILL+dawn*62+green*40;b=24+rim*13*ILL+dawn*84}put(x,y,r,gg,b)}}
  /* red tower lights */
  {const k=(Math.sin(T*2.1)>.2?1:.12)*(1-dawn*.8);for(let i=0;i<3;i++){const x=PW/2-.27*f-off,y=HY+by-ridgeA[clamp((PW/2-.27*f)|0,0,PW-1)]-3-i*4;add(x,y,190*k,20*k,14*k);glow(x,y,3,[150,16,10],.6*k)}}
  /* ground */
  const aR=amb*46+dawn*92,aG=amb*58+dawn*66+green*120,aB=amb*92+dawn*82+green*30;
  const y0=Math.max(0,HY+by+1);
  for(let y=y0;y<DT;y++){const z=camH*f/(y-HY-by);const Xr=c(z)-carLat,nzr=(((pos+z)*3.1)|0)&255,nzb=(((pos+z)*.55)|0)&255;const fade=z>70?Math.exp(-(z-70)/150):1, far=ss(120,420,z);
    const zl=lamp*ss(N0,N1,z)*Math.exp(-Math.pow(z/25,1.35))*1.55, zh=lamp*hi*ss(3,10,z)*Math.exp(-z/70)*2.1, wl=96/(1.9+z*.27),wh=96/(2.2+z*.24), dash=((pos+z)%12)<3.6, dx=z/f;let X=(0-CX)*dx,i=y*W*3;
    const tar=NO[nzb*256+7]>.62;
    for(let x=0;x<W;x++,X+=dx,i+=3){const la=X-Xr,al=la<0?-la:la;const ax=X<0?-X:X;let gi=ax*wl|0,L=gi<400?zl*GA[gi]:0;if(zh>.003){gi=ax*wh|0;if(gi<400)L+=zh*GA[gi]}
      const n=z<90?NO[nzr*256+(((la*7)|0)&255)]:.5, n2=NO[nzb*256+(((la*.9)|0)&255)];let r,gg,b;
      if(al<3.75){let k=(.24+n*.24)*(tar&&n2>.55?.72:1);if(al>1.0&&al<1.35||al>2.5&&al<2.85)k*=.86;r=k;gg=k*.99;b=k*1.02;if(al<.09+dx*.45&&dash){r=1;gg=.72;b=.16}else if(al>3.45-dx*.2&&al<3.58+dx*.3){r=gg=b=.86*(.7+n*.5)}}
      else if(al<5.4){const k=.26+n*.5;r=k;gg=k*.88;b=k*.72}
      else{const k=(.17+n*.32+n2*.26)*(n2>.63?.62:1);r=k;gg=k*.86;b=k*.66}
      const F=fade;let cr=r*(L*262*F+aR),cg=gg*(L*232*F+aG),cb=b*(L*176*F+aB);if(far>0){const k=1-far;cr=cr*k+far*(4+dawn*60);cg=cg*k+far*(6+dawn*44+green*30);cb=cb*k+far*(11+dawn*62)}
      C[i]=cr;C[i+1]=cg;C[i+2]=cb}}
  /* far porch lights */
  for(const p of porch){const z=p.s-pos;if(z<4)continue;const X=p.lat+c(z)-carLat,h=elev(p.lat)+2.2,x=pX(X,z);if(x<-30||x>W+30)continue;const y=pY(h,z);if(p.near&&z<170)continue;light(p,x,y,z)}
  /* roadside, far to near */
  const q=[];
  for(let k=Math.floor((pos+230)/13);k*13>pos+3;k--){const r1=h1(k*3+1),z=k*13+r1*9-pos;if(z<3)continue;const sd=h1(k*3+2)<.5?-1:1,la=sd*(8.5+Math.pow(h1(k*3+3),1.6)*46);q.push([z,()=>spr(JT[(r1*97|0)&3],la+c(z)-carLat,z,3.4+h1(k+55)*3.2)])}
  for(let k=Math.floor((pos+95)/4.2);k*4.2>pos+2.5;k--){const z=k*4.2+h1(k*5+1)*3-pos;if(z<2.6)continue;const sd=h1(k*5+2)<.5?-1:1,la=sd*(5.9+Math.pow(h1(k*5+3),1.5)*24);q.push([z,()=>spr(BU[(h1(k)*3)|0],la+c(z)-carLat,z,.55+h1(k+9)*.75)])}
  for(let k=Math.floor((pos+260)/40);k*40>pos+2;k--){const z=k*40-pos;if(z<2.5)continue;q.push([z,()=>{for(const s of[-1,1]){const X=s*4.55+c(z)-carLat,L=Math.min(1,lit(X,z)*1.4+lamp*(.1+.9*hi)*Math.exp(-z/110)*Math.exp(-Math.pow(X/(3+z*.3),2))),x=pX(X,z),y=pY(.85,z),y1=pY(0,z);for(let j=y;j<y1;j++){put(x,j,150*L+6,150*L+7,146*L+10);if(z<14)put(x+1,j,150*L+6,150*L+7,146*L+10)}if(L>.06){glow(x,y,1.6+9/z,s<0?[255,190,70]:[255,250,235],L*1.1);}}}])}
  let prev=null;for(let k=Math.floor((pos+330)/58);k*58>pos-58;k--){const z=k*58-pos;const cur=z;const pz=prev;prev=z;q.push([Math.max(z,1),()=>{const lat=-12.5;if(z>2.5){const X=lat+c(z)-carLat,L=lit(X,z),x=pX(X,z),yt=pY(8.8,z),yb=pY(0,z),w=Math.max(1,.26*f/z);for(let j=Math.max(0,yt);j<Math.min(DT,yb);j++)for(let i=0;i<w;i++)put(x+i-w/2,j,5+L*120+dawn*22,6+L*96+dawn*18,9+L*70+dawn*26);const aw=1.1*f/z,y=pY(8.2,z);for(let i=-aw;i<=aw;i++)put(x+i,y,6+L*90+dawn*20,7+L*76+dawn*16,10+L*56+dawn*24)}
      }]);if(pz)q.push([pz,()=>{{const lat=-12.5,zA=Math.max(z,3),zB=pz;for(const o of[-.95,.95]){let lx=null,ly;const n=z<20?70:26;for(let i=0;i<=n;i++){const t=i/n,zz=lerp(z,zB,t);if(zz<(mode==='park'?16:3))continue;const X=lat+o+c(zz)-carLat,x=pX(X,zz),y=pY(8.2-Math.sin(t*Math.PI)*1.1,zz);if(lx!==null&&y>-40){const m=Math.min(60,Math.max(Math.abs(x-lx),Math.abs(y-ly))|0);for(let j=0;j<=m;j++){const u=m?j/m:0;put(lerp(lx,x,u),lerp(ly,y,u),5+dawn*26,6+dawn*22,11+dawn*34)}}lx=x;ly=y}}}}])}
  for(const s of signsOut){const z=s.s-pos;if(z>2.5&&z<240)q.push([z,()=>spr(s.sp,s.lat+c(z)-carLat,z,s.h,{k:2.3})])}
  for(const p of porch){const z=p.s-pos;if(p.near&&z<170&&z>4)q.push([z,()=>{const X=p.lat+c(z)-carLat;spr(CABIN,X,z,5,{em:.0,a:1.2});const w=5*f/z/34,x=pX(X,z),yb=pY(0,z);
      const lx=x+11*w,ly=yb-19*w;light(p,lx,ly,z);if(p.on>.1&&dawn<.8){const k=p.on*(1-dawn);for(let j=0;j<9*w;j++)for(let i=0;i<14*w;i++)add(x-17*w+i,yb-16*w+j,170*k,120*k,48*k);if(p.xmas)for(let i=0;i<=16;i++){const t=i/16,xx=x+(t-.5)*56*w,yy=yb-(20+(1-Math.abs(t-.5)*2)*13)*w+Math.sin(t*50)*.3*w,cc=[[255,50,40],[60,230,90],[90,130,255],[255,190,40]][(i+((T*1.6)|0))&3];add(xx,yy,cc[0]*k,cc[1]*k,cc[2]*k);if(w>.5)glow(xx,yy,1.8+w,cc,.5*k)}}}])}
  for(const m of manAt){const z=m-pos;if(z>2.5&&z<150)q.push([z,()=>spr(MAN,5.1+c(z)-carLat,z,1.86,{k:1.1})])}
  if(boothAt!==null){const z=boothAt-pos;if(z>2.5&&z<700)q.push([z,()=>{const X=9+c(z)-carLat;glow(pX(X,z),pY(1.4,z),Math.min(60,6+5*f/z),[150,200,190],.34);spr(BOOTH,X,z,2.6,{em:.78+.1*Math.sin(T*31)*(Math.sin(T*3)>.6?1:0)})}])}
  if(eyesAt!==null){const z=eyesAt.s-pos;if(z>4&&z<170&&eyesAt.on)q.push([z,()=>{const X=-6.4+c(z)-carLat,L=lamp*Math.exp(-z/120)*1.4;for(const s of[-.13,.13]){const x=pX(X+s,z),y=pY(2.75,z);glow(x,y,1.6+14/z,[150,255,170],L);put(x,y,220*L,255*L,215*L)}}])}
  if(TITLE&&titleS-pos>1.2)q.push([titleS-pos,()=>spr(TITLE,titleLat+c(titleS-pos)-carLat,titleS-pos,titleH,{k:titleK})]);
  for(const fh of farLights){const z=fh.z;q.push([z,()=>{const age=T-fh.t0,on=age>0&&age<1.7&&((age/.22)|0)%2==0;if(!on)return;const X=-1.9+c(z)-carLat;for(const s of[-.42,.42]){const x=pX(X+s,z),y=pY(.75,z);glow(x,y,2.4+40/z,[255,240,210],.95);put(x,y,255,250,236)}}])}farLights=farLights.filter(fh=>T-fh.t0<1.9);
  q.sort((a,b)=>b[0]-a[0]);for(const o of q)o[1]();
  hood();mirror();
  /* out */
  let i=0,k=0;for(let y=0;y<H;y++){const br=(y&3)*4;if(y>=DT){b32.fill(0xff0a0808,k,k+W);k+=W;continue}for(let x=0;x<W;x++,k++,i+=3){const b=BAY[br+(x&3)]<<8;let r=C[i],gg=C[i+1],bb=C[i+2];r=r>255?255:r<0?0:r;gg=gg>255?255:gg<0?0:gg;bb=bb>255?255:bb<0?0:bb;b32[k]=0xff000000|LUT[b+bb]<<16|LUT[b+gg]<<8|LUT[b+r]}}
  g.putImageData(img,0,0)}
let moonX=0,moonY=0,titleS=0,titleLat=5.6,titleH=2.4,titleK=1.5;
function light(p,x,y,z){let k=p.on*(1-dawn*.55)*(p.play?1.12:.7);if(k<.01)return;k*=.82+.18*Math.sin(T*1.7+p.tw);const fl=p.fl,c0=p.c,s=clamp(240/z,.0,1);const rad=3.6+s*9+fl*(9+s*12);glow(x,y,rad,c0,k*(.95+fl*1.3));put(x,y,Math.min(255,c0[0]*k*1.1+fl*60),Math.min(255,c0[1]*k*1.1+fl*60),Math.min(255,c0[2]*k+fl*80));if(1){add(x+1,y,c0[0]*k*.7,c0[1]*k*.7,c0[2]*k*.7);add(x,y+1,c0[0]*k*.5,c0[1]*k*.5,c0[2]*k*.5)}if(fl>.25){for(let j=2;j<13*fl+2;j++){const b=fl*(1-j/16)*230;add(x-j,y,b,b*.9,b*.7);add(x+j,y,b,b*.9,b*.7);if(j<8){add(x,y-j,b*.8,b*.72,b*.56);add(x,y+j,b*.8,b*.72,b*.56)}}}
  if(p.xmas&&!p.near)for(let j=0;j<3;j++){const cc=[[255,50,40],[60,230,90],[90,130,255]][(j+((T*1.4)|0))%3];add(x+2+j*2,y+1,cc[0]*k*.8,cc[1]*k*.8,cc[2]*k*.8)}}
function hood(){const hh=(portrait?.075:.085)*H,cx=W*(portrait?.5:.46);for(let x=0;x<W;x++){const u=(x-cx)/(W*(portrait?.72:.56)),e=1-u*u*u*u;if(e<=0)continue;const y=DT-hh*Math.pow(e,.5);for(let j=Math.max(0,y|0);j<DT;j++){const d=j-y,sh=d<1?1:d<2?.4:0,mo=Math.exp(-Math.pow((u-.35)/.13,2))*ILL*Math.exp(-d*.12);put(x,j,7+sh*(26+lamp*22)+mo*30+dawn*(26+sh*90),7+sh*(28+lamp*18)+mo*36+dawn*(18+sh*56)+green*30,11+sh*(38+lamp*8)+mo*52+dawn*(26+sh*50))}}}
function mirror(){const mw=(portrait?.40:.21)*W|0,mh=mw*.24|0,x0=(portrait?W*.5-mw*.5:W*.62)|0,y0=portrait?0:0,cx=x0+mw/2,hy=y0+mh*.46;
  for(let y=0;y<mh+3;y++)for(let x=-2;x<mw+2;x++){const X=x0+x,Y=y0+y;if((x<0||x>=mw||y>=mh+0)){const cor=(x<-1||x>mw)&&y>mh;if(!cor)put(X,Y,15,15,19);continue}
    let r=7+dawn*36,gg=9+dawn*40+green*50,b=17+dawn*62;if(Y>hy){const z=camH*mh*1.6/(Y-hy+.01),dx=(X-cx)/(mh*1.6)*z,al=Math.abs(dx+1.8);const red=engine*Math.exp(-z/9)*90;r=4+red;gg=4+red*.08;b=7+red*.05;if(al<.16&&((z-pos)%12+12)%12<4){r+=70;gg+=50;b+=20}if(Math.abs(al-3.5)<.2){r+=50;gg+=44;b+=40}r+=dawn*40;gg+=dawn*30;b+=dawn*34}put(X,Y,r,gg,b)}
  if(tailOn&&!tailGone){const k=.9+.1*Math.sin(T*9),sx=Math.sin(T*.3)*mw*.03,d=clamp((T-tailT)/60,0,1),g2=1.2+d*2.2;for(const s of[-1,1]){const x=cx-mw*.03+sx+s*(1.2+d*2.6),y=hy+1+d*1.5;glow(x,y,1.8+g2,[255,238,200],.8*k);put(x,y,255,246,220)}}
  if(manBack>0){const x=cx+mw*.2,y=hy+1;put(x,y,60,46,36);put(x,y+1,80,60,48);put(x,y+2,80,60,48);put(x,y+3,46,40,44);put(x,y+4,46,40,44)}}
let tailT=0,manBack=0;

/* ---------- sound, all made here ---------- */
let A=null,on=true,N={};
function audio(){if(A)return;if(opts.soundAllowed&&!opts.soundAllowed())return;const X=window.AudioContext||window.webkitAudioContext;if(!X)return;A=new X();const m=A.createGain();m.gain.value=on?.9:0;const cp=A.createDynamicsCompressor();m.connect(cp);cp.connect(A.destination);N.m=m;
  const nb=A.createBuffer(1,A.sampleRate*3,A.sampleRate),d=nb.getChannelData(0);let b=0;for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;const bb=A.createBuffer(1,A.sampleRate*3,A.sampleRate),e=bb.getChannelData(0);for(let i=0;i<e.length;i++){b=(b+.02*(Math.random()*2-1))/1.02;e[i]=b*3.4}
  const src=(buf,ty,fr,q,ga)=>{const s=A.createBufferSource();s.buffer=buf;s.loop=true;const fl=A.createBiquadFilter();fl.type=ty;fl.frequency.value=fr;fl.Q.value=q;const gn=A.createGain();gn.gain.value=ga;s.connect(fl);fl.connect(gn);gn.connect(m);s.start(0,Math.random()*2);return{f:fl,g:gn.gain}};
  N.road=src(bb,'lowpass',210,.4,0);N.wind=src(nb,'bandpass',420,.6,0);N.grav=src(nb,'bandpass',2300,.5,0);
  const o=A.createOscillator();o.type='sawtooth';o.frequency.value=41;const ol=A.createBiquadFilter();ol.type='lowpass';ol.frequency.value=130;N.eng=A.createGain();N.eng.gain.value=0;o.connect(ol);ol.connect(N.eng);N.eng.connect(m);o.start();N.eo=o;
  /* radio bus: a small speaker */
  const rb=A.createGain();rb.gain.value=0;const hp=A.createBiquadFilter();hp.type='highpass';hp.frequency.value=320;const lp=A.createBiquadFilter();lp.type='lowpass';lp.frequency.value=2500;rb.connect(hp);hp.connect(lp);lp.connect(m);N.rb=rb;
  const st=A.createBufferSource();st.buffer=nb;st.loop=true;const sf=A.createBiquadFilter();sf.type='bandpass';sf.frequency.value=1500;sf.Q.value=.5;N.st=A.createGain();N.st.gain.value=.12;st.connect(sf);sf.connect(N.st);N.st.connect(rb);st.start();
  N.v=[0,1,2,3].map(()=>{const g0=A.createGain();g0.gain.value=0;g0.connect(rb);return g0});
  const vo=A.createOscillator();vo.type='sawtooth';vo.frequency.value=98;N.vo=vo;N.ve=A.createGain();N.ve.gain.value=0;N.fm=[700,1200,2500].map((q,i)=>{const b0=A.createBiquadFilter();b0.type='bandpass';b0.frequency.value=q;b0.Q.value=[7,9,11][i];const g1=A.createGain();g1.gain.value=[1.5,1,.45][i];vo.connect(b0);b0.connect(g1);g1.connect(N.ve);return b0});N.ve.connect(N.v[0]);vo.start();
  const dl=A.createDelay(1);dl.delayTime.value=.38;const fb=A.createGain();fb.gain.value=.42;dl.connect(fb);fb.connect(dl);dl.connect(N.v[1]);N.dl=dl;
  const wt=A.createOscillator();wt.type='sine';wt.frequency.value=300;N.wt=A.createGain();N.wt.gain.value=0;const lf=A.createOscillator(),lg=A.createGain();lf.frequency.value=5.5;lg.gain.value=14;lf.connect(lg);lg.connect(wt.frequency);lf.start();wt.connect(N.wt);N.wt.connect(m);wt.start();N.wo=wt;
  N.t0=A.currentTime}
const to=(p,v,t=.2)=>{if(A&&p)p.setTargetAtTime(v,A.currentTime,t)};
function tone(fr,d,ga,{ty='sine',pan=0,dest,at=0,slide}={}){if(!A)return;const t=A.currentTime+at,o=A.createOscillator(),gn=A.createGain();o.type=ty;o.frequency.setValueAtTime(fr,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+d);gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(ga,t+.008);gn.gain.exponentialRampToValueAtTime(.0004,t+d);o.connect(gn);let e=gn;if(!dest&&A.createStereoPanner){const p=A.createStereoPanner();p.pan.value=clamp(pan,-1,1);gn.connect(p);e=p}e.connect(dest||N.m);o.start(t);o.stop(t+d+.05)}
const click=()=>{tone(1900,.02,.12,{ty:'square'});tone(320,.05,.16,{ty:'square',at:.004})};
const PEN=[261.6,293.7,329.6,392,440,523.3,587.3,659.3,784,880,1046.5];
const bell=(i,pan,ga=.11)=>{const q=PEN[i%PEN.length];tone(q,1.5,ga,{pan});tone(q*2.01,.7,ga*.35,{pan});tone(q*3.98,.25,ga*.16,{pan})};
const ST=[[620,'OPEN LINE'],[840,'STEEL'],[1110,'NUMBERS'],[1390,'LOOK UP']];let AM=620,sT=0,mT=0,nT=0,cT=0,sy=0;
const VW=[[730,1090],[300,2200],[530,1840],[660,1720],[320,870],[570,840],[490,1350]];
const MO='.-.. --- --- -.-   ..- .--.      ';let mo=0;
function radio(dt){let bd=1e9,bi=0;ST.forEach((s,i)=>{const d=Math.abs(AM-s[0]);if(d<bd){bd=d;bi=i}});const lock=Math.exp(-Math.pow(bd/17,2)),show=bi==0&&opts.showTitle?opts.showTitle():null,nm=lock>.45?(show||ST[bi][1]):'-  -  -';opts.onDial&&opts.onDial(bi==0?lock:0,show!=null);if($('#st').textContent!==nm)$('#st').textContent=nm;$('#kh').textContent=String(AM).padStart(4,' ').replace(/ /g,'!');
  if(!A)return;const iff=(ev&&ev.t<7?1:0);to(N.st.gain,.045+(1-lock)*.17+iff*.07,.08);ST.forEach((s,i)=>to(N.v[i].gain,i==bi?lock*(1-iff*.4)*[1,.8,.55,.5][i]:0,.05));const t=A.currentTime;
  if(bi==0&&show){to(N.ve.gain,0,.05)}else if(bi==0&&t>sT){if(sy<=0){sy=6+Math.random()*15|0;sT=t+.35+Math.random()*.7;to(N.ve.gain,0,.03);return}sy--;const q=VW[Math.random()*VW.length|0],d=.11+Math.random()*.13;N.fm[0].frequency.setTargetAtTime(q[0],t,.03);N.fm[1].frequency.setTargetAtTime(q[1],t,.035);N.vo.frequency.setTargetAtTime(86+sy*1.5+Math.random()*16,t,.04);N.ve.gain.setTargetAtTime(.55,t,.018);N.ve.gain.setTargetAtTime(.04,t+d*.66,.025);sT=t+d}
  if(bi==1&&t>mT){const q=[196,220,261.6,293.7,329.6,392][Math.random()*6|0],o=A.createOscillator(),gn=A.createGain();o.type='triangle';o.frequency.setValueAtTime(q*.944,t);o.frequency.exponentialRampToValueAtTime(q,t+.26);gn.gain.setValueAtTime(0,t);gn.gain.linearRampToValueAtTime(.3,t+.05);gn.gain.exponentialRampToValueAtTime(.001,t+2.6);o.connect(gn);gn.connect(N.v[1]);gn.connect(N.dl);o.start(t);o.stop(t+2.7);mT=t+[.6,1.2,1.2,1.9][Math.random()*4|0]}
  if(bi==2&&t>nT){tone([420,560,420,700,840][Math.random()*5|0],.22,.4,{ty:'triangle',dest:N.v[2]});nT=t+(Math.random()<.2?1.3:.34)}
  if(bi==3&&t>nT){const ch=MO[mo++%MO.length],u=.085;if(ch=='.'){tone(660,u,.4,{dest:N.v[3]});nT=t+u*2}else if(ch=='-'){tone(660,u*3,.4,{dest:N.v[3]});nT=t+u*4}else nT=t+u*2}}

/* ---------- words ---------- */
const cap=$('#cap');let capT=0;
function say(s,d=4.2){cap.textContent=s;cap.classList.add('on');capT=d}
const later=[];const after=(t,fn)=>later.push([T+t,fn]);

/* ---------- things in the night ---------- */
const EV={
 hover:{d:9.5,log:'A light over the ridge. Then it was three.',sky(t){const b=PW/2-.15*f-(Math.round(PM+(Math.atan(RD0)+look)*f)),x=b+Math.sin(t*.8)*4,y=HY-HY*.30+Math.sin(t*1.3)*2,k=ss(0,1.2,t)*(1-ss(9,9.5,t));const c0=[255,226,160];if(t<4.3){glow(x,y,13,c0,.75*k);glow(x,y,4,[255,255,240],1.3*k)}else{const s=ss(4.3,5.4,t)*17,go=t>7.4?Math.pow((t-7.4)/1.1,3):0;[[0,-1],[-.9,.6],[.9,.6]].forEach((p,i)=>{for(let q=0;q<(go>0?9:1);q++){const gg=Math.max(0,go-q*.05*go);const X=x+p[0]*s+gg*W*.6*(1+i*.12),Y=y+p[1]*s*.7-gg*HY*.9;glow(X,Y,8-q*.6,c0,.85*k*(1-q/9));if(!q)glow(X,Y,3,[255,255,240],1.2*k)}})}}},
 man:{d:12,log:'The same man. Twice.',start(){manAt=[pos+95]},step(t){if(t>4.6&&manAt.length==1){manBack=1;after(1.4,()=>manBack=0);manAt.push(pos+118)}},show:5.6},
 fire:{d:7,log:'Green fire. Low. No sound at all.',start(){},sky(t){const a=clamp((t-.5)/2.3,0,1);if(a<=0||a>=1){green=Math.max(0,green-.03);return}green=Math.sin(a*Math.PI)*1.0;const x=(-.08+a*1.1)*W,y=(.16+a*a*.42)*HY;for(let q=0;q<46;q++){const u=q/46;add(x-q*W*.0075,y-q*HY*.0045*(1+a),120*(1-u)*(1-u),255*(1-u)*(1-u),150*(1-u)*(1-u))}glow(x,y,17,[90,255,150],1);glow(x,y,6,[255,255,240],1.7);for(let q=0;q<4;q++){const h=h1((t*14|0)*9+q);add(x-h*40,y-h*14+h1(q+(t*9|0))*8,160,255,150)}}},
 booth:{d:11,log:'A phone booth. Lit. It was ringing.',start(){boothAt=pos+235;ring=0},step(t){const z=boothAt-pos;if(z>-14&&T>ring){ring=T+3;const k=clamp(26/(Math.abs(z)+16),0,.5)*.5;for(let i=0;i<16;i++)tone(i&1?1180:940,.07,k,{ty:'square',at:i*.05,pan:clamp(10/Math.max(z,4),0,.8)})}},show:3},
 moon:{d:9,log:'Something crossed the moon. Red light on the front.',sky(t){const a=(t-1)/6.4;if(a<0||a>1)return;const x=moonX+(a-.5)*W*.62,y=moonY+(a-.5)*-9+Math.sin(a*16)*1.1;const b=(X,Y)=>{const d=Math.hypot(X-moonX,Y-moonY)<moonR;put(X,Y,d?14:3,d?13:3,d?18:6)};for(let i=0;i<4;i++){const X=x-4-i*4,Y=y+i*.35;b(X,Y);b(X+1,Y);b(X+2,Y);b(X+2,Y-1);b(X,Y+1);b(X+2,Y+1)}for(let i=0;i<6;i++){b(x-21-i,y+1);b(x-21-i,y+2)}b(x-24,y);b(x-25,y);b(x-26,y-1);b(x-26,y);const k=.75+.25*Math.sin(t*9);glow(x,y-1,4,[255,40,24],.9*k);put(x,y-1,255,70,50)}},
 eyes:{d:10,log:'Eyes on the shoulder. Too tall.',start(){eyesAt={s:pos+130,on:1}},step(t){if(eyesAt&&t>2.6&&t<3.2)eyesAt.on=0;if(eyesAt&&t>=3.2&&!eyesAt.m){eyesAt.m=1;eyesAt.s=pos+118;eyesAt.on=1}if(eyesAt&&t>5.4)eyesAt.on=(t*5|0)%7?1:0;if(t>7.0)eyesAt.on=0},end(){eyesAt=null}}
};
/* When each one is out of sight: I saw it stays 4 s past this, then fades (the lead, 2026-12-23). */
const VIS={hover:9.5,man:9,fire:2.8,booth:8.7,moon:7.4,eyes:7};
let ring=0;const base=['hover','man','fire','booth','moon','eyes'];
let ORD=base.slice(store.v%6).concat(base.slice(0,store.v%6));if(Q.get('ev'))ORD=Q.get('ev').split(',').concat(ORD);
const saw=$('#saw');
function begin(kk,key,t0){const k=kk||ORD[evI%ORD.length];evI++;ev=Object.assign(Object.create(EV[k]),{k,key:key||null,t:t0||0,shown:false,done:false});ev.start&&ev.start();if(A){N.wo.frequency.setTargetAtTime(['hover','moon'].includes(k)?520:250,A.currentTime,1.4);to(N.wt.gain,k=='booth'?0:.022,.8)}}
function ended(){ev.end&&ev.end();green=0;to(N.wt&&N.wt.gain,0,.4);if(!ev.done){saw.classList.remove('on','fade');saw.tabIndex=-1;say('Nobody will believe you anyway.',2.6)}ev=null;nextEv=T+(evI<2?11:9.5)}
function iSaw(){if(ev&&ev.gone&&!ev.done){ev.done=true;saw.classList.remove('on','fade');saw.tabIndex=-1;say('Too late. Nobody will believe you.',3);return}if(!ev||ev.done||!ev.shown)return;ev.done=true;const t=clk(),rec={t,s:ev.log,n:0},key=ev.key;seen.push(rec);saw.classList.remove('on');saw.tabIndex=-1;say(`${t}. ${ev.log}`,4.6);
  const tell=n=>{n=Math.max(0,n|0);rec.n=n;const who=porch.filter(p=>p.on>.5).sort(()=>R()-.5).slice(0,n);after(1.1,()=>{who.forEach((p,i)=>after(i*.12,()=>{p.fl=.9;bell(p.i,p.lat/500,.06)}))});after(4.7,()=>say(opts.sawLine(n),3.2))};
  if(key&&opts.onSaw)opts.onSaw(key).then(tell,()=>tell(0));else tell(0);dash()}
function clk(){if(!FAST)return opts.clockLabel();const m=(clockM|0)%1440,h=(m/60|0)%12||12;return h+':'+String(m%60).padStart(2,'0')+' AM'}
function dash(){$('#ck').textContent=((clockM/60|0)%12||12).toString().padStart(2,'!')+':'+String((clockM|0)%60).padStart(2,'0');$('#mi').textContent=String(MILES()|0).padStart(3,'0');$('#lg').textContent=seen.length}

let busy=false;
function brights(){if(mode!=='drive'&&mode!=='stop'||busy)return;busy=true;flashes++;const n=flashes;lastFlash=T;opts.onFlash&&opts.onFlash();const seq=RM?[[0,.8],[.9,0]]:[[0,1],[.16,0],[.36,1],[1.0,0]];seq.forEach(s=>after(s[0],()=>{hiT=s[1];click()}));
  if(tailOn&&!tailGone&&n>1){after(1.5,()=>{tailGone=true;say('The car behind you turned its lights off.',4.4)})}
  const up=porch.filter(p=>p.on>.5&&p.s-pos>0),loner=porch.find(p=>p.i==LONER%LIT);let k=0;const base=1.15;up.sort((a,b)=>a.s-b.s).forEach(p=>{if(p===loner&&n!==3)return;const z=p.s-pos,d=base+z/1500+R()*.35;if(p===loner)return;k++;for(const q of[0,.24])after(d+q,()=>{p.fl=1;if(!q)bell(p.i,clamp(p.lat/420,-1,1))})});
  const cnt=k,hush=tailOn&&!tailGone&&n>1;
  if(!hush)after(3.2,()=>say(cnt==0?'Nobody on a porch tonight.':n==2?`${cnt} again.`:cnt==1?'One porch blinked back.':`${cnt} porches blinked back.`,2.6));
  if(n==1&&!drivers)after(9.8,()=>{if(!heard)say('No other headlights out tonight. Just the porches.',3.6)});
  if(n==1)after(6,()=>say('One didn\u2019t. It never does.',3.6));
  if(n==3&&loner){after(6.4,()=>{[0,.7,1.4].forEach(q=>after(q,()=>{loner.fl=1.25;bell(3,clamp(loner.lat/420,-1,1),.15)}))});after(8.6,()=>say('The last one answered. Three times.',4.4))}
  after(2.2,()=>busy=false)}
let hiT=0;

/* ---------- flow ---------- */
function start(){if(mode!=='park')return;audio();if(A&&A.state=='suspended')A.resume();store.v++;save();root.classList.add('go');mode='key';mt=0;tone(70,.5,.25,{ty:'sawtooth',slide:95});tone(70,.5,.25,{ty:'sawtooth',at:.34,slide:120});after(.7,()=>{engine=1;lamp=1});opts.onStart&&opts.onStart();after(2.2,()=>say(opts.startLine?opts.startLine(LIT):LIT<=1?'One porch light on tonight. It\u2019s yours.':`${LIT} porch lights on tonight. Every one is somebody listening.`,4.6));after(7.2,()=>{if(!flashes)say('Flash your brights at them.',5)});$('#go').blur()}
function pull(){if(mode!=='drive')return;mode='pull';mt=0;$('#pull').textContent='Keep driving';if(ev){ended();cap.classList.remove('on')}}
function keep(){if(mode!=='stop')return;closeCard();if(dawn>.6){restart();return}mode='drive';lamp=1;engine=1;$('#pull').textContent='Pull over';say('Back on the road.',2.4)}
function restart(){store.v++;save();opts.onRestart&&opts.onRestart()}
let raf=0,last=0;
function step(dt){T+=dt;mt+=dt;for(let i=0;i<later.length;i++)if(later[i][0]<=T){const fn=later[i][1];later.splice(i,1);i--;fn()}
  if(capT>0){capT-=dt;if(capT<=0)cap.classList.remove('on')}
  hi+=(hiT-hi)*Math.min(1,dt*22);look+=(lookT-look)*Math.min(1,dt*3.5);
  let want=0,lt=5.6;if(mode==='key'&&mt>1.1){want=V;lt=mt>1.6?1.8:5.6;if(mt>4.5)mode='drive'}else if(mode==='drive'){want=V;lt=1.8}else if(mode==='pull'){want=mt<.8?V*.7:0;lt=6.1;if(v<.25&&mt>2.5){mode='stop';mt=0;v=0;after(.6,()=>{engine=0;click()});after(1.5,()=>{lampT=0;click()});after(3.2,()=>say(dawn>.6?'Morning. The porch lights go off one by one.':`${LIT} porch lights, still on.`,4));after(dawn>.6?4.2:5.6,card)}}
  v+=(want-v)*Math.min(1,dt*(want>v?.55:1.25));pos+=v*dt;carLat+=(lt-carLat)*Math.min(1,dt*(mode==='key'?1.15:.95))*(v>1?1:.0);
  if(lamp!==lampT)lamp+=(lampT-lamp)*Math.min(1,dt*5);if(engine)lampT=1;
  RX0=rx(pos);RD0=rdx(pos);
  if(FAST){if(mode==='drive'||mode==='pull')clockM=Math.min(358,clockM+dt*358/NIGHT)}else{clockM=opts.nyeMinutes();if(mode==='drive'){store.mi=(store.mi||0)+dt/60;if(((T/10)|0)!==(((T-dt)/10)|0))save()}}
  const dn=FAST?ss(286,358,clockM):opts.daylight();dawnPrev=dawn;dawn=dn;const dark=mode==='stop'&&!engine?1:0;starUp+=((dark?1:.0)-starUp)*Math.min(1,dt*.5);amb=.16+ILL*.5+starUp*.35;
  if(!RM){bounce+=bv*dt;bv+=(-bounce*70-bv*7)*dt+(Math.random()-.5)*v*.16*dt*8;}bo=bounce+(RM?0:Math.sin(pos*.9)*v*.006);
  /* people */
  for(const p of porch){if(T>.35+p.ph*3.6&&p.on<p.want)p.on=Math.min(p.want,p.on+dt*2.2);if(p.on>p.want)p.on=Math.max(p.want,p.on-dt*1.6);p.fl=Math.max(0,p.fl-dt*4.2);if(p.s<pos+3){const q=mkPorch(p.i,false);Object.assign(p,q,{gone:p.gone,play:p.play,want:p.gone?0:p.want,on:p.gone?0:q.on})}if(dawn>.45&&p.want&&dawn>.45+p.ph*.55)p.want=0}
  if(mode==='drive'){if(FAST){if(!ev&&T>nextEv&&dawn<.35&&!busy){begin()}}else realEvents();
    if(pos>nextSign&&(!ev||ev.k!=='man'&&ev.k!=='booth')){const o=['pop','noserv','dip','above','slow','gas','town'],k=dawn>.05&&!signsOut.dawn?(signsOut.dawn=1,'dawn'):o[signI++%o.length],sp=SG[k];signsOut.push({s:pos+230,lat:6.9,sp,h:sp.h/34*1.05,k});if(signsOut.length>3)signsOut.shift();nextSign=pos+430;if(k=='dip')after(230/V+.1,()=>{bv+=RM?0:H*.42;tone(48,.4,.4)})}
    if((FAST?clockM>96:T>420)&&!tailOn){tailOn=true;tailT=T}
    if(FAST?clockM>=357.5:(dawn>.95&&dawnPrev<=.95&&T>30)){pull()}}
  if(porch.some(p=>p.gone&&p.on<=.002))porch=porch.filter(p=>!(p.gone&&p.on<=.002));
  if(ev){ev.t+=dt;ev.step&&ev.step(ev.t);if(!ev.shown&&ev.t>(ev.show||2.2)){ev.shown=true;saw.classList.remove('fade');saw.classList.add('on');saw.tabIndex=0}if(ev.shown&&!ev.gone&&!ev.done&&ev.t>(VIS[ev.k]??ev.d)+4){ev.gone=1;saw.classList.add('fade');after(1.2,()=>{if(ev&&ev.gone){saw.classList.remove('on','fade');saw.tabIndex=-1}})}if(ev.t>ev.d)ended()}
  if(!RM&&Math.random()<dt*(starUp>.5?.35:.05)&&dawn<.2)meteors.push({x:Math.random(),y:Math.random()*.4,dx:(Math.random()-.5)*.5,dy:.12+Math.random()*.2,d:.5+Math.random()*.5,t:0,n:24});for(const m of meteors)m.t+=dt;meteors=meteors.filter(m=>m.t<m.d);
  if(A){const k=v/V;to(N.road.g,.5*k,.2);to(N.wind.g,.035*k+(mode==='stop'?.02:0),.3);to(N.grav.g,(carLat>4&&v>1?.16*Math.min(1,k*1.4):0),.08);to(N.eng.gain,engine*(.2+.16*k),.15);N.eo.frequency.setTargetAtTime(34+k*30,A.currentTime,.2);to(N.rb.gain,(engine||mode==='key'?.62:0),.25);if(mode==='stop'&&!engine&&dawn<.6&&T>cT){cT=T+.62+Math.random()*.3;const p=Math.random()*1.6-.8;for(let i=0;i<4;i++)tone(4300+Math.random()*60,.035,.022,{at:i*.055,pan:p})}}
  radio(dt)}
let lampT=1;
function frame(t){if(!alive||hidden){raf=0;return}raf=requestAnimationFrame(frame);let dt=(t-last)/1000;last=t;if(dt>.1)dt=.1;if(dt<=0)return;step(dt);draw();if(((t/250)|0)!==((t-dt*1000)/250|0))dash()}

/* ---------- the postcard ---------- */
function card(){if(mode!=='stop')return;const w=1080,h=1350,k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d');x.fillStyle='#f1ede2';x.fillRect(0,0,w,h);
  const keepHood=DT;draw();const iw=w-96,ih=790,sh=Math.min(DT-2,W*ih/iw),sw=sh*iw/ih,sx=clamp((portrait?W*.5:W*.55)-sw/2,0,W-sw);x.imageSmoothingEnabled=false;x.drawImage(cv,sx,clamp(HY-sh*.68,0,Math.max(0,DT-2-sh)),sw,sh,48,48,iw,ih);
  const mi=clockM|0;x.fillStyle='#fff';x.textAlign='left';x.font='150px VT';x.shadowColor='rgba(0,0,0,.55)';x.shadowOffsetX=6;x.shadowOffsetY=6;x.fillText(mi+' MILES',84,196);x.shadowColor='transparent';
  x.fillStyle='#24201a';x.font='58px VT';let y=922;x.fillText(`With ${LIT} people I will never meet.`,56,y);y+=66;x.fillStyle='#6b6252';x.font='44px VT';
  if(seen.length){x.font='38px VT';const u=[];for(const q of seen.slice().reverse())if(!u.some(k=>k.s===q.s))u.unshift(q);u.slice(-4).forEach(q=>{x.fillStyle='#a3321f';x.fillText(q.t,56,y);x.fillStyle='#24201a';x.fillText(q.s,206,y);y+=50})}else{x.fillText('Saw nothing. Which is what they all say.',56,y)}
  x.fillStyle='#24201a';x.font='52px VT';x.fillText('highdesert.space',56,h-56);
  x.textAlign='right';x.fillStyle='#6b6252';x.font='40px VT';x.fillText(opts.cardTag||'Every light is somebody listening.',w-56,h-56);
  opts.onCard&&opts.onCard(k,{miles:MILES()|0,lights:LIT,seen:seen.slice()})}
function closeCard(){opts.onCardClose&&opts.onCardClose()}

/* ---------- the road between drivers (High Desert) ---------- */
let dawnPrev=0,farLights=[],lastFlash=-99,drivers=0,heard=false,lastKey=null;
function MILES(){return FAST?clockM:(store.mi||0)}
function realEvents(){if(ev||busy||dawn>.6)return;const s=opts.sighting&&opts.sighting();if(!s||s.key===lastKey)return;lastKey=s.key;if(s.elapsed>8)return;begin(s.kind,s.key,s.elapsed);if(s.onAir)ev.log=`${ev.log} On the radio: ${s.onAir}.`}
function remoteFlash(){farLights.push({t0:T+.1,z:150+R()*120});if(T-lastFlash<8){heard=true;after(.9,()=>say('Somebody out there flashed back.',3.6))}else after(.6,()=>say('Headlights, way out. Somebody else is driving tonight.',3.6))}
function setPeople(n,playing){n=Math.max(0,Math.min(400,n|0));const live=porch.filter(p=>!p.gone);
  if(mode==='park'&&T<1.5){LIT=n;porch=Array.from({length:n},(_,i)=>mkPorch(i,true));}
  else{if(n>live.length){for(let i=live.length;i<n;i++){const q=mkPorch(i,false);q.on=0;q.s=pos+160+R()*900;porch.push(q)}if(mode==='drive'&&n===LIT+1)say(opts.lightOn(),3)}
    else if(n<live.length){live.slice(n).forEach(p=>{p.gone=true;p.want=0});if(mode==='drive'&&n===LIT-1)say(opts.lightOff(),3)}LIT=n}
  porch.filter(p=>!p.gone).forEach((p,i)=>p.play=i<playing)}

/* ---------- input ---------- */
const btn=(id,fn)=>{const e=$(id);if(e)e.addEventListener('click',ev=>{ev.stopPropagation();fn()})};
btn('#go',start);btn('#br',brights);btn('#saw',iSaw);btn('#pull',()=>mode==='stop'?keep():pull());
btn('#dn',()=>tune(-10));btn('#up',()=>tune(10));
function tune(d){AM=clamp(AM+d,530,1700);click()}
let drag=null;
cv.addEventListener('pointerdown',e=>{drag={x:e.clientX,am:AM,look:lookT}});
cv.addEventListener('pointermove',e=>{if(!drag)return;const dx=(e.clientX-drag.x)/Math.max(1,root.clientWidth);lookT=clamp(drag.look+dx*.5,-.3,.3)});
const up=()=>{drag=null;lookT=0};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
const dial=$('#kh');if(dial){dial.addEventListener('wheel',e=>{e.preventDefault();tune(e.deltaY>0?-10:10)},{passive:false})}
function key(e){if(e.target&&/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;const k=e.key;
  if(k===' '||k==='Enter'){if(mode==='park'){e.preventDefault();start()}else if(e.target===root||e.target===cv){e.preventDefault();brights()}}
  else if(k==='b'||k==='B')brights();else if(k==='s'||k==='S')iSaw();else if(k===','||k==='[')tune(-10);else if(k==='.'||k===']')tune(10);
  else if(k==='ArrowLeft')lookT=-.22;else if(k==='ArrowRight')lookT=.22}
function keyUp(e){if(e.key==='ArrowLeft'||e.key==='ArrowRight')lookT=0}
root.addEventListener('keydown',key);root.addEventListener('keyup',keyUp);

/* ---------- start ---------- */
let alive=true,hidden=false;
function vis(){hidden=document.visibilityState==='hidden';if(A){if(hidden)A.suspend();else if(engine)A.resume()}if(!hidden&&!raf&&alive&&!RM&&!Q.get('hold')){last=performance.now();raf=requestAnimationFrame(frame)}}
document.addEventListener('visibilitychange',vis);
const ro=new ResizeObserver(()=>{if(!alive)return;size();if(RM||Q.get('hold'))draw()});
function boot(){if(!alive)return;size();signs();porch=Array.from({length:LIT},(_,i)=>mkPorch(i,true));titleS=pos+24;dash();ro.observe(root);
  if(opts.autostart){mode='key';mt=0;root.classList.add('go');engine=1;lamp=1}
  if(RM||Q.get('hold')){step(1/60);draw()}else{last=performance.now();raf=requestAnimationFrame(frame)}}
const fontsReady=document.fonts&&document.fonts.load?Promise.all(['16px VT','16px DSEG14','16px DSEG7'].map(f=>document.fonts.load(f).catch(()=>null))):Promise.resolve();
fontsReady.then(boot,boot);
return{
  setPeople,remoteFlash,setDrivers(n){drivers=Math.max(0,n|0)},
  start,brights,iSaw,tune,pull:()=>mode==='stop'?keep():pull(),
  get mode(){return mode},get lights(){return LIT},get miles(){return MILES()},get seen(){return seen.slice()},
  step(dt){step(dt);draw()},
  destroy(){alive=false;cancelAnimationFrame(raf);ro.disconnect();document.removeEventListener('visibilitychange',vis);root.removeEventListener('keydown',key);root.removeEventListener('keyup',keyUp);save();if(A){try{A.close()}catch(e){}A=null}}
}}
