"use strict";
const $ = s => document.querySelector(s);
const sky = (() => {
  const canvas = $("#sky"), ctx = canvas.getContext("2d",{alpha:false});
  const tau = 2*Math.PI, clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  function randomFor(key) {
    let seed=2166136261;
    for(const char of key) seed=Math.imul(seed^char.charCodeAt(0),16777619);
    return () => {
      seed=(seed+0x6D2B79F5)|0;
      let t=Math.imul(seed^(seed>>>15),1|seed);
      t^=t+Math.imul(t^(t>>>7),61|t);
      return ((t^(t>>>14))>>>0)/4294967296;
    };
  }
  const rnd=randomFor("Stellar dust");
  // Unequal spiral arms with short branches. A stable sample per memory keeps
  // the positions independent of search results, arrival time and list order.
  const arms=[
    // bearing, sweep, reach, spread, phase of the denser knots
    [.04,5.94,1.065,.034,.8],
    [1.56,6.04,.965,.042,2.9],
    [3.05,5.85,1.04,.036,4.8],
    [4.78,6.16,.998,.039,6.2]
  ];
  function point(rand,grain=false) {
    const bell=()=>rand()+rand()+rand()+rand()-2;
    const [bearing,sweep,reach,spread,phase]=arms[rand()*arms.length|0];
    const family=rand(),t=rand()**.74;
    const knot=phase+t*(26+phase)+1.15*Math.sin(13*t+phase);
    // A few open gaps between associations and a softly frayed outer edge.
    let r=.049+t*(reach-.049)+.0075*Math.sin(knot)+.0024*Math.sin(2.31*knot);
    const a0=bearing+sweep*(1.17*r-.17*r*r);
    let a=a0+.046*Math.sin(17*r+phase);
    let width=spread*(1.18+.22*Math.cos(knot));
    let height=.071;
    if(family<(grain?.61:.56)){
      if(grain){width*=.67;height=.036}
    }else if(family<(grain?.79:.77)){
      r+=.09*Math.sin(phase+4*t)+.052;
      width*=1.32;height=.084;
    }else{
      a=rand()*tau;
      r=.025+.99*rand()**.61+.114*bell();
      height=grain?.12:.18;
    }
    const radius=Math.abs(r+width*bell()+.082*bell()*t**8);
    a+=bell()*.035;
    // Fan a small subset of real memories into the spaces between arms.
    // Keep the original phase, brightness and coordinates of all other stars.
    const elevation=height*bell();
    const shimmer=rand()*tau;
    if(!grain && family<.117){
      const side=rand()<.5?-1:1;
      a+=side*(.18+.795*rand()+.112*bell());
    }
    const y=elevation+.044*radius*Math.sin(a*2+phase*.35);
    return {x:radius*Math.cos(a),y,z:radius*Math.sin(a),phase:shimmer,radius};
  }
  function sprite(rgb,star) {
    const img=document.createElement("canvas"); img.width=img.height=96;
    const c=img.getContext("2d"),g=c.createRadialGradient(48,48,0,48,48,48);
    for(const [stop,a] of (star?[[0,1],[.085,1],[.14,.62],[.24,.24],[.52,.065],[1,0]]:
      [[0,.95],[.26,.55],[.58,.16],[1,0]])) {
      g.addColorStop(stop,"rgba("+(star&&stop<.1?"255,251,249":rgb)+","+a+")");
    }
    c.fillStyle=g;c.fillRect(0,0,96,96);return img;
  }
  const colors=["159,183,255","201,168,235","255,198,125","255,227,184","248,160,190"];
  const lights=colors.map(c=>sprite(c,true)), clouds=colors.map(c=>sprite(c,false));
  const dust=Array.from({length:1050},()=>({...point(rnd,true),size:.06+.23*rnd(),tone:rnd()<.56?1:0}));
  // Background stars live on a celestial sphere. They share the camera
  // axes of the disk, so looking around never exposes a flat screen edge.
  const backgroundSeed=randomFor("Eternal:sky sphere");
  const heavens=Array.from({length:13700},()=>{
    const y=backgroundSeed()*2-1,r=Math.sqrt(1-y*y),a=backgroundSeed()*tau;
    return {x:r*Math.cos(a),y,z:r*Math.sin(a),s:backgroundSeed()**5,
      brightness:.105+.42*backgroundSeed(),tone:backgroundSeed()<.37?0:1};
  });
  function skyfield(cs,ss,cp,sp,cr,sr,far){
    const focal=Math.max(w,h)*(.66+.086*Math.log(zoom));
    const cx=w*(.5+.085*Math.tanh(offsetX/w)),cy=h*(.5+.085*Math.tanh(offsetY/h));
    const size=clamp(Math.min(w,h)/850,.67,1.3);
    ctx.fillStyle="#dddafa";
    for(const p of heavens){
      const z=p.x*ss+p.z*cs,depth=p.y*sp-z*cp;
      if(depth<.31)continue;
      const x=p.x*cs-p.z*ss,y=p.y*cp+z*sp;
      const px=cx+focal*(x*cr-y*sr)/depth,py=cy+focal*(x*sr+y*cr)/depth;
      if(px<-12||px>w+12||py<-12||py>h+12)continue;
      const d=size*(.5+p.s*1.45);
      ctx.globalAlpha=p.brightness*(.78+.21*far);
      ctx.fillRect(px,py,d,d);
      if(p.s>.84)glow(lights[p.tone],px,py,d*4.2,p.brightness);
    }
    ctx.globalAlpha=1;
  }
  const mist=document.createElement("canvas"),mc=mist.getContext("2d",{alpha:false});
  let image, resolution;
  const grain=randomFor("eternal:stardust");

  // A continuous, tilted disk and clustered arms, projected with the memory stars.
  const particles=new Float32Array(67000*5);
  for(let i=0;i<particles.length;i+=5){
    const p=point(grain,true),core=grain()<.143;
    const s=core?.02+.251*grain()**1.1:1;
    particles[i]=p.x*s;
    particles[i+1]=p.y*(core?.175+1.24*s:.51);
    particles[i+2]=p.z*s;
    particles[i+3]=(8+grain()**4*145)*(Math.max(.1,1-.54*p.radius*s))*(core?.66:1);
    particles[i+4]=grain();
  }
  function paintDust(cx,cy,unit,cs,ss,cp,sp,cr,sr,far){
    const data=image.data,W=image.width,H=image.height;
    new Uint32Array(data.buffer).fill(0xff000000);
    const k=unit*resolution,x0=cx*resolution,y0=cy*resolution;
    const brightness=clamp(k/535,.23,1.65)*(1+.12*far)*clamp(unit/460+.17,.62,1);
    for(let i=0;i<particles.length;i+=5){
      const a=particles[i],b=particles[i+1],c=particles[i+2];
      const x=a*cs-c*ss,z=a*ss+c*cs,y=b*cp+z*sp;
      const d=5.8/(5.8-z*cp+b*sp);
      const px=x0+k*d*(x*cr-y*sr),py=y0+k*d*(x*sr+y*cr);
      if(px<0||px>=W-1||py<0||py>=H-1)continue;
      const u=px|0,v=py|0,fx=px-u,fy=py-v;
      const e=particles[i+3]*brightness*d*d, t=particles[i+4];
      const red=e*(.79+.34*t), green=e*.88, blue=e*(1.18-.24*t);
      for(let j=0;j<4;j++){
        const q=((v+(j>>1))*W+u+(j&1))*4;
        const f=(j&1?fx:1-fx)*(j&2?fy:1-fy);
        data[q]+=red*f;data[q+1]+=green*f;data[q+2]+=blue*f;
      }
    }
    mc.putImageData(image,0,0);
    ctx.globalAlpha=.92;ctx.drawImage(mist,0,0,w,h);
  }
  const bg=document.createElement("canvas");
  let w,h,scale,ratio,stars=[],selected,hover,zoom=1,goal=1,offsetX=0,offsetY=0;
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  let reduced=motion.matches,paused=reduced;
  const reducedOverride="eternal-galaxy.allow-rotation";
  try{if(reduced&&localStorage.getItem(reducedOverride)==="yes")paused=false}catch{}
  let pitch=0,spin=-.8,follow,flight,home;
  // The disk turns independently of camera flights. Never interpolate its phase back to zero.
  let orbit=0,rate=0,hoverUntil=0,firstView=true,lightTime=0,rush=0;
  const approach=(x,to,dt,ms)=>to+(x-to)*Math.exp(-dt/ms);
  function advanceOrbit(now,dt){
    if(hover&&!paused&&now>=hoverUntil)clearHover();
    if(paused||touches.size||coasting||follow||hover){rate=0;return}
    const speed=(.000032+.000035*distanceMix(zoom))/Math.max(1,zoom)**.86;
    rate=approach(rate,speed,dt,340);
    orbit+=dt*rate;
  }
  let aimX=0,aimY=0;
  const position=()=>({zoom,spin,pitch,offsetX,offsetY});
  // Share the projection with zoom so the cursor stays anchored during easing.
  function distanceMix(z){
    const f=clamp((.88-z)/.54,0,1);
    return f*f*(3-2*f);
  }
  const unitFor=z=>scale*z**.72*(1.001+.111*distanceMix(z));
  const centerY=z=>h*((h>w*1.26?.562:.496)-(h>w*1.26?.062:.002)*distanceMix(z));
  let pointer=null,vx=0,vy=0,coasting=false;
  function stopMotion(){vx=vy=0;coasting=false}
  function clearHover(){
    pointer=null;
    if(hover){hover=null;sky.onHover(null);dirty=true}
    canvas.style.cursor=touches.size?"grabbing":"grab";
  }
  function rotate(dx,dy){
    const base=.822-.39*distanceMix(zoom);
    spin+=dx;
    pitch=clamp(pitch+dy,-1.55-base,1.55-base);
  }
  function glide(dt){
    const decay=Math.exp(-dt/130);
    rotate(vx*130*(1-decay),vy*130*(1-decay));
    vx*=decay;vy*=decay;
    if(Math.abs(vx)+Math.abs(vy)<.000025)stopMotion();
  }
  function travel(to,duration){
    stopMotion();clearHover();
    lastAction=performance.now();
    flight={from:position(),to,start:lastAction,elapsed:0,duration:reduced?0:duration};
    goal=to.zoom;aimX=to.offsetX;aimY=to.offsetY;dirty=true;
  }
  function interrupt(){
    flight=follow=null;aimX=offsetX;aimY=offsetY;goal=zoom;
  }
  function updateCamera(dt){
    if(!flight){
      if(coasting)glide(dt);
      if(zoom!==goal||offsetX!==aimX||offsetY!==aimY){
        const prev=zoom, mix=reduced?1:1-Math.exp(-dt/95);
        zoom=Math.abs(goal-prev)<.0001?goal:prev+(goal-prev)*mix;
        const span=unitFor(goal)-unitFor(prev);
        const k=Math.abs(span)<1e-8?mix:(unitFor(zoom)-unitFor(prev))/span;
        offsetX+=(aimX-offsetX)*k;
        offsetY+=(centerY(goal)+aimY-centerY(prev)-offsetY)*k+centerY(prev)-centerY(zoom);
        if(zoom===goal){offsetX=aimX;offsetY=aimY}
        else dirty=true;
      }
      return 1;
    }
    const {from,to,duration}=flight;
    // Count only visible frames; a background tab must not skip the entire flight.
    flight.elapsed+=dt;
    const t=duration?clamp(flight.elapsed/duration,0,1):1;
    if(t===1){
      ({zoom,spin,pitch,offsetX,offsetY}=to);
      flight=null;
      return 1;
    }
    const k=t*t*t*(10+t*(-15+6*t));
    const blend=(a,b)=>a+(b-a)*k;
    zoom=Math.exp(blend(Math.log(from.zoom),Math.log(to.zoom)));
    spin=blend(from.spin,to.spin);pitch=blend(from.pitch,to.pitch);
    offsetX=blend(from.offsetX,to.offsetX);offsetY=blend(from.offsetY,to.offsetY);
    dirty=true;
    return k;
  }
  let last=0,dirty=true,drag=false,lastAction=0;
  const touches=new Map();
  const density=$("#density"), pref="eternal-galaxy.spread-v2";
  density.value="full";
  try{
    const setting=localStorage.getItem(pref);
    if(["airy","normal","full"].includes(setting))density.value=setting;
  }catch{}
  density.onchange=()=>{
    dirty=true;
    try{localStorage.setItem(pref,density.value)}catch{}
  };
  // Screen-space separation preserves the original 3D coordinates and search results.
  const cells=new Map();
  function separate(now,dt){
    const sparse=density.value==="airy";
    const gap=density.value==="full"?0:(sparse?46:22)*clamp(scale/590,.49,1.2)
      *clamp(1.4-.4*zoom,.25,1);
    cells.clear();
    const step=reduced?1:Math.min(1,dt/245);
    for(const p of stars){
      const x=p.sx,y=p.sy;
      if(x< -60||y< -60||x>w+60||y>h+60){p.opacity=0;continue}
      let show=true;
      if(gap){
        const gx=Math.floor(x/gap),gy=Math.floor(y/gap);
        const priority=p.id===selected||p===hover||p.arrival&&now-p.arrival<3400;
        if(!priority){
          const limit=gap*(p.opacity>.5?.94:1);
          for(let i=gx-1;i<=gx+1&&show;i++)for(let j=gy-1;j<=gy+1;j++){
            const neighbors=cells.get(i+j*65536);
            if(neighbors?.some(q=>(x-q.sx)**2+(y-q.sy)**2<limit**2)){
              show=false;break;
            }
          }
        }
        if(show){
          const index=gx+gy*65536;
          if(!cells.has(index))cells.set(index,[]);
          cells.get(index).push(p);
        }
      }
      const target=show?1:0;
      p.opacity=p.opacity==null?target:p.opacity+clamp(target-p.opacity,-step,step);
      if(p.opacity!==target)dirty=true;
    }
  }
  function resize() {
    // The AstrBot iframe can start at zero size before its tab becomes visible.
    if(!innerWidth||!innerHeight){w=h=0;return}
    w=innerWidth;h=innerHeight;ratio=Math.min(devicePixelRatio||1,2);
    canvas.width=w*ratio;canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);
    scale=Math.min(w*.419,h*.623);
    if(h>w*1.26)scale=Math.min(w*.545,h*.312);
    else if(h<560)scale=Math.min(w*.397,h*.648);
    resolution=Math.min(1.25,Math.sqrt(1800000/(w*h)));
    mist.width=Math.ceil(w*resolution);mist.height=Math.ceil(h*resolution);
    image=mc.createImageData(mist.width,mist.height);
    bg.width=w*ratio;bg.height=h*ratio;
    const c=bg.getContext("2d");c.scale(ratio,ratio);c.fillStyle="#030309";c.fillRect(0,0,w,h);
    for(const [x,y,r,color] of [[.21,.65,.53,"#181e405e"],[.77,.32,.51,"#31172b52"],[.52,.54,.43,"#2b254873"]]){
      const g=c.createRadialGradient(x*w,y*h,0,x*w,y*h,w*r);
      g.addColorStop(0,color);g.addColorStop(1,"#04071400");c.fillStyle=g;c.fillRect(0,0,w,h);
    }
    dirty=true;
  }
  function glow(img,x,y,r,opacity) {
    ctx.globalAlpha=clamp(opacity,0,1);ctx.drawImage(img,x-r,y-r,2*r,2*r);
  }
  function ring(x,y,r,alpha) {
    ctx.globalAlpha=alpha;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.strokeStyle="#ffdfae";ctx.stroke();
  }
  // A separate, seeded background for the wide view. No memories, hit targets
  // or network assets here. Bake the expensive gas filaments once, in small jobs.
  const deepSpace=(()=>{
    const rand=randomFor("eternal:deep-sky/v1");
    const plane=(W,H)=>{
      const c=document.createElement("canvas");
      c.width=W;c.height=H;return c;
    };
    const lut=Float32Array.from({length:65536},()=>rand()*2-1);
    function noise(x,y){
      const i=Math.floor(x),j=Math.floor(y),ix=i&255,nx=(i+1)&255;
      const a=(j&255)<<8,b=((j+1)&255)<<8;
      let u=x-i,v=y-j;
      u*=u*(3-2*u);v*=v*(3-2*v);
      return (1-v)*(lut[a+ix]*(1-u)+lut[a+nx]*u)+v*(lut[b+ix]*(1-u)+lut[b+nx]*u);
    }
    function turbulence(x,y,n){
      let value=0,amp=.62;
      for(let i=0;i<n;i++){
        value+=amp*noise(x,y);
        const next=1.64*x+1.27*y;
        y=1.64*y-1.27*x+47;x=next+13;amp*=.57;
      }
      return value;
    }
    const W=1056,H=704,veil=plane(W,H),vc=veil.getContext("2d");
    let pixels=vc.createImageData(W,H);
    const scatter=randomFor("cloud:filaments");
    const gauss=t=>Math.exp(-t*t);
    function gasRow(row){
      const y=row/H,buf=pixels.data;
      for(let col=0;col<W;col++){
        const x=col/W,k=4*(row*W+col);
        const u=x*5.9,v=y*3.8;
        const bend=turbulence(u+17,v+11,4);
        const ripple=turbulence(u*1.65+1.4*bend,v*1.65+7,5);
        const grain=turbulence(u*3.1+ripple,v*3.1+1.2*bend,6);
        const fleck=turbulence(16*u+2.3*grain,16*v+2.1*ripple,4);
        const d=y-.8+.615*x+.055*Math.sin(x*7.8-.78)+.16*bend+.055*ripple+.021*grain+.009*fleck;
        const gap=1-.92*gauss((x-.5)/.178);
        const gas=gap*(.28*gauss(d/.245)+.67*gauss(d/.089)+.41*gauss((d+.08)/.028));
        const speckle=.9+.17*scatter()+.43*fleck;
        const light=gas*Math.max(.04,.64+.54*grain+.59*ripple+.14*fleck)*speckle
          *(1-.68*gauss((d+.024+.045*grain)/.028));
        const amber=gauss((x-.826)/.155)*(.63+.42*grain);
        const blue=gauss((x-.17)/.152);
        const edge=(gauss((d-.012*grain+.043)/.012)+.65*gauss((d+.021*grain-.055)/.009))
          *gas*speckle*(.61+.38*ripple);
        const sky=gauss((y-.25-.47*x+.14*ripple)/.226)*(.5+.5*bend);
        // Fainter cool and amber strands outside the central dust lane.
        const drift=d+.12*grain+.047*fleck;
        const rays=gap*speckle*(.52*gauss((drift+.19)/.067)+.33*gauss((drift-.16)/.049));
        buf[k]=rays*(19+28*amber)+light*(44+51*amber-12*blue)+edge*(25+42*amber)+9*sky;
        buf[k+1]=rays*(18+18*blue)+light*(27+23*amber+19*blue)+edge*(20+9*amber+20*blue)+6*sky;
        buf[k+2]=rays*(38+14*blue)+light*(68-26*amber+14*blue)+edge*31+17*sky;
        buf[k+3]=255;
      }
    }
    const fleece=plane(1800,1200);
    // Fine background stars are denser in the faint gas lanes.
    function tintStars(){
      const c=fleece.getContext("2d"),r=randomFor("eternal:background grains");
      for(let i=0;i<39000;i++){
        const x=r(),y=r(),k=4*((y*H|0)*W+(x*W|0));
        const brightness=pixels.data[k]+pixels.data[k+2];
        if(r()>.078+brightness*.009)continue;
        const size=.44+1.37*r()**5;
        c.fillStyle=r()<.19?"#ffddb8":r()<.53?"#bdccff":"#f6e4ff";
        c.globalAlpha=Math.min(.95,(.09+.59*r()**3)*(.78+brightness*.005));
        c.fillRect(1800*x,1200*y,size,size);
      }
    }
    let line=0,ready=null;
    function bake(){
      const stop=performance.now()+6;
      do{gasRow(line++)}while(line<H&&performance.now()<stop);
      if(line<H){setTimeout(bake,8);return}
      vc.putImageData(pixels,0,0);tintStars();pixels=null;
      ready=performance.now();dirty=true;
    }
    setTimeout(bake,90);
    // Distant galaxies have much smaller angular size than the memory disk.
    function distantGalaxy(tone,angle,flatten){
      const disk=plane(360,360),c=disk.getContext("2d");
      c.translate(180,180);c.rotate(angle);c.scale(1,flatten);
      c.globalCompositeOperation="lighter";
      for(const [size,color,opacity] of [[173,tone,.36],[106,tone,.37],[62,3,.38],[24,3,.78]]){
        c.globalAlpha=opacity;c.drawImage(clouds[color],-size,-size,2*size,2*size);
      }
      for(let i=0;i<4800;i++){
        const r=154*rand()**1.29,bell=rand()+rand()+rand()-1.5;
        const a=rand()<.42?rand()*tau:(i%2)*Math.PI+.9+Math.log(1+r/25)*2.9+.53*bell;
        const x=Math.cos(a)*r,y=Math.sin(a)*r+12*bell;
        c.fillStyle=rand()<.4?"#ffd4be":"#d4d9ff";
        c.globalAlpha=(1-r/165)*(.085+.41*rand()**3);
        c.fillRect(x,y,1.5,1.5/flatten);
      }
      c.scale(1,1/flatten);c.globalAlpha=.87;c.drawImage(lights[3],-24,-24,48,48);
      return disk;
    }
    const neighbors=[distantGalaxy(0,-.56,.37),distantGalaxy(2,.24,.57)];
    // Distant stellar associations. Bake the tiny stars and reflection haze
    // together so the extra depth costs just one draw per cluster.
    function association(key,tone){
      const cloud=plane(440,440),c=cloud.getContext("2d");
      const random=randomFor("reflection:"+key);
      const bell=()=>random()+random()+random()+random()-2;
      c.globalCompositeOperation="lighter";
      const knots=Array.from({length:7},()=>[220+bell()*72,220+bell()*54,18+53*random()]);
      for(const [x,y,r] of knots){
        c.globalAlpha=.086;c.drawImage(clouds[tone],x-1.35*r,y-1.35*r,2.7*r,2.7*r);
      }
      for(let i=0;i<690;i++){
        const [x,y,r]=knots[random()*knots.length|0];
        const u=x+r*bell(),v=y+r*bell(),size=.42+1.55*random()**4;
        const falloff=clamp((212-Math.hypot(u-220,v-220))/60,0,1);
        c.fillStyle=random()<.3?"#ffdbb4":"#cddcff";
        c.globalAlpha=falloff*(.09+.67*random()**2);
        c.fillRect(u,v,size,size);
        if(i<12){
          const radius=5+random()**2*13;
          c.globalAlpha=.87*falloff;c.drawImage(lights[tone],u-radius,v-radius,2*radius,2*radius);
        }
      }
      return cloud;
    }
    const clusters=[
      [association(0,0),.166,.49,.244,.66],
      [association(1,1),.855,.283,.213,.48],
      [association(2,3),.748,.772,.123,.37],
      [association(3,0),.37,.128,.128,.34]
    ];
    function paintClusters(far,dx,dy,base){
      const approach=1+.156*(1-far)+.075*Math.log(Math.max(1,zoom));
      for(const [layer,x,y,r,depth] of clusters){
        const s=base*r*approach;
        const u=w*(.5+(x-.5)*approach+dx*depth);
        const v=h*(.5+(y-.5)*approach+dy*depth);
        ctx.globalAlpha=(.36+.56*far)/Math.max(1,zoom**.65);
        ctx.drawImage(layer,u-s/2,v-s/2,s,s);
      }
    }
    const glints=Array.from({length:144},()=>({
      x:rand(),y:rand(),size:2.7+rand()**3*9,tone:[0,0,1,3,4][rand()*5|0],
      phase:rand()*tau,depth:.52+rand()*.68
    }));
    for(const [x,y,size,tone] of [[.165,.385,25,0],[.347,.76,15,3],[.69,.167,16,1],[.82,.41,20,3],[.879,.778,14,0]]){
      glints.push({x,y,size,tone,phase:rand()*tau,depth:1.28});
    }
    // One fleeting trail, always well outside the bright nucleus.
    let elapsed=0,lastFrame=0;
    function shootingStar(far,time){
      if(paused||reduced||far<.96){lastFrame=0;return}
      if(lastFrame)elapsed+=Math.min(80,time-lastFrame);
      lastFrame=time;
      const cycle=Math.floor((elapsed+12300)/17400);
      const t=((elapsed+12300)%17400)/1360;
      if(t>=1)return;
      const path=[[.827,.092,-.24,.196],[.346,.132,-.232,.11],[.38,.63,-.245,.167]][cycle%3];
      const [x,y,u,v]=path;
      const dx=u*w,dy=v*h,len=Math.hypot(dx,dy);
      const travel=t*(1.21-.21*t);
      const end=Math.min(len*travel,len*.38);
      if(end<1)return;
      const alpha=Math.sin(Math.PI*t)**1.5;
      ctx.save();
      ctx.translate(x*w+dx*travel,y*h+dy*travel);
      ctx.rotate(Math.atan2(dy,dx));
      const tail=ctx.createLinearGradient(-end,0,0,0);
      tail.addColorStop(0,"#7f9cff00");tail.addColorStop(.68,"#b5bbff60");tail.addColorStop(1,"#fff3dfef");
      ctx.globalAlpha=alpha*.87;ctx.fillStyle=tail;
      ctx.beginPath();ctx.moveTo(-end,0);ctx.lineTo(0,-.85);ctx.lineTo(0,.85);ctx.fill();
      glow(lights[0],0,0,11,alpha);glow(clouds[1],0,0,22,alpha*.16);
      ctx.restore();
    }
    function paint(far,time){
      if(far<=.001)lastFrame=elapsed=0;
      const portrait=h>w*1.26;
      const dx=.091*Math.sin(spin+.8+orbit*.18)+.042*Math.tanh(offsetX/w);
      const dy=-.103*Math.sin(pitch)+.048*Math.tanh(offsetY/h);
      const t=lightTime/1000;
      // All layers are overscanned so panning never exposes a texture edge.
      const gasAlpha=far+.415*(1-far)/Math.max(zoom,1);
      if(ready!==null){
        const alpha=reduced?1:clamp((time-ready)/420,0,1);
        if(alpha<1)dirty=true;
        const scale=1.16+.061*(1-far)+.05*Math.log(Math.max(1,zoom));
        // Swap the axes on portrait displays to preserve the fine cloud texture.
        const width=Math.max(w,h),height=Math.min(w,h);
        const x=h>w?-dy:dx,y=h>w?-dx:dy;
        ctx.save();
        if(h>w)ctx.transform(0,-1,-1,0,w,h);
        ctx.globalAlpha=alpha*gasAlpha;
        ctx.drawImage(veil,width*((1-scale)*.5+x*.38),height*((1-scale)*.5+y*.32),width*scale,height*scale);
        ctx.globalAlpha=alpha*gasAlpha*.91;
        ctx.drawImage(fleece,width*((1-scale)*.5+x*.55),height*((1-scale)*.5+y*.46),width*scale,height*scale);
        ctx.restore();
      }
      const base=portrait?Math.min(w*1.39,h*.76):Math.min(w,h*1.42);
      paintClusters(far,dx,dy,base);
      if(far<=.001)return;
      for(let i=0;i<neighbors.length;i++){
        const x=i?(portrait?.83:.842):(portrait?.224:.284),y=i?(portrait?.705:.655):(portrait?.239:.225);
        const k=1+.19*(1-far),size=base*(i?.084:.093)*k;
        ctx.globalAlpha=far*(i?.54:.69);
        ctx.drawImage(neighbors[i],w*(.5+(x-.5)*k+dx*.7)-size/2,
          h*(.5+(y-.5)*k+dy*.62)-size/2,size,size);
      }
      const factor=clamp(base/1180,.61,1.2);
      for(const p of glints){
        const k=1+.46*(1-far)*p.depth;
        const x=w*(.5+(p.x-.5)*k+dx*p.depth),y=h*(.5+(p.y-.5)*k+dy*p.depth);
        const size=p.size*factor,alpha=far*(.77+.17*Math.sin(t*.92+p.phase));
        glow(lights[p.tone],x,y,size,alpha);
        if(p.size<13)continue;
        glow(clouds[p.tone],x,y,size*2.35,.18*alpha);
        ctx.globalAlpha=alpha*.65;
        ctx.drawImage(lights[p.tone],x-size*1.65,y-1.35,size*3.3,2.7);
        ctx.drawImage(lights[p.tone],x-1.4,y-size*1.41,2.8,size*2.82);
      }
      shootingStar(far,time);
    }
    return {paint};
  })();
  function paint(now) {
    requestAnimationFrame(paint);
    if(document.hidden||!w||!h)return;
    const moving=flight||coasting||touches.size||zoom!==goal||aimX!==offsetX||aimY!==offsetY;
    if(!moving&&!pointer&&!dirty&&(paused||now-last<24))return;
    const dt=last?clamp(now-last,0,85):16;last=now;dirty=false;
    const prevZoom=zoom;
    const progress=updateCamera(dt);
    advanceOrbit(now,dt);
    if(!paused&&!reduced)lightTime+=dt;
    // A short halo follows actual zoom velocity, including a reversed or interrupted flight.
    const speed=clamp(Math.abs(Math.log(zoom/prevZoom))*800/Math.max(1,dt),0,1);
    rush=paused||reduced?0:approach(rush,speed,dt,speed>rush?120:260);
    const label=zoom.toFixed(1)+"×";
    if($("output").textContent!==label)$("output").textContent=label;
    const far=distanceMix(zoom);
    if(zoom<.59||zoom>.65)document.body.classList.toggle("distant",zoom<.62);
    const roll=(h>w*1.26?-1.18:h<560?-.121:-.114)*(1-far)+.445*far;
    const tilt=clamp(pitch+.822-.39*far,-1.55,1.55);
    const cs=Math.cos(spin+orbit),ss=Math.sin(spin+orbit),cp=Math.cos(tilt),sp=Math.sin(tilt);
    const cr=Math.cos(roll),sr=Math.sin(roll),unit=unitFor(zoom);
    let cx=w*.5+offsetX,cy=centerY(zoom)+offsetY;
    function project(p) {
      const x=p.x*cs-p.z*ss,z=p.x*ss+p.z*cs;
      const y=p.y*cp+z*sp,depth=5.8/(5.8-z*cp+p.y*sp);
      p.sx=cx+(x*cr-y*sr)*unit*depth;p.sy=cy+(x*sr+y*cr)*unit*depth;
      p.depth=depth;
    }
    if(follow){
      project(follow);
      const rect=$("aside").getBoundingClientRect();
      const side=rect.left>w*.3,bottom=rect.top>h*.25&&!side;
      const dx=(side?rect.left*.5:w*.5)-follow.sx;
      const dy=(bottom?rect.top*.54:h*.51)-follow.sy;
      offsetX+=dx*progress;offsetY+=dy*progress;
      cx+=dx*progress;cy+=dy*progress;
      aimX=offsetX;aimY=offsetY;
    }
    ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";ctx.drawImage(bg,0,0,w,h);
    ctx.globalCompositeOperation="lighter";
    deepSpace.paint(far,now);
    const skyAngle=spin+orbit*.18;
    skyfield(Math.cos(skyAngle),Math.sin(skyAngle),cp,sp,cr,sr,far);
    if(stars.length){
      const aura=Math.min(unit,scale*1.35),falloff=clamp(1.9-zoom*.9,0,1);
      // Orient the diffuse light along the projected disk, even edge-on.
      ctx.save();ctx.translate(cx,cy);ctx.rotate(roll);
      ctx.scale(1,.125+.81*Math.abs(sp));
      glow(clouds[1],0,0,aura*1.55,.087+.122*far);
      glow(clouds[0],-aura*.21,0,aura*1.02,.051+.085*far);
      glow(clouds[4],aura*.17,0,aura*.8,.049+.097*far);
      glow(clouds[3],0,0,aura*(.22+.245*far),.119+.38*far);
      glow(clouds[4],0,0,aura*.255,far*.14);
      ctx.restore();
      for(const p of dust){
        project(p);
        const r=p.size*aura*p.depth;
        if(p.sx<-r||p.sx>w+r||p.sy<-r||p.sy>h+r)continue;
        const tone=p.radius<.21?4:p.phase>5?3:p.tone;
        glow(clouds[tone],p.sx,p.sy,r,(p.radius<.29?.003:.006)/(1+zoom*.35));
      }
      paintDust(cx,cy,unit,cs,ss,cp,sp,cr,sr,far);
      if(rush>.005){
        glow(clouds[1],cx,cy,aura*.78,.115*rush*falloff);
        glow(clouds[3],cx,cy,aura*.28,.18*rush*falloff);
      }
      glow(clouds[3],cx,cy,aura*.067,.55*falloff);
      glow(clouds[1],cx,cy,aura*.245,.204*falloff+.25*far);
      glow(clouds[3],cx,cy,aura*.107,.44*far);
    }
    for(const p of stars)project(p);
    separate(now,dt);
    if(pointer&&!moving)updateHover();

    for(const p of stars) {
      if(!p.opacity)continue;
      const x=p.sx,y=p.sy;
      if(x< -60||y< -60||x>w+60||y>h+60)continue;
      const high=p.weight>=.8,active=p.state==="active",focus=p.id===selected||hover===p;
      const twinkle=reduced?1:.91+.09*Math.sin(lightTime*.0014+p.phase);
      const sparkle=(.5+.5*Math.cos(p.phase*3.0))**6;
      const k=Math.pow(p.weight,3),size=(4.84+4.23*k+3.22*sparkle)*p.depth*Math.pow(zoom,.31)*(focus?1.48:1)*clamp(scale/540,.455,1);
      const alpha=p.opacity*(focus?1:twinkle*(active?.38+.54*p.weight:.33)*(1-.66*far)*((high?.592:.421)+.4*sparkle+.065*Math.sin(p.phase)));
      const tone=high?(p.phase>2.15?2:3):p.phase<2.42?4:p.phase<4.64?1:0;
      glow(lights[tone],x,y,size,alpha);
      if(high&&active)glow(clouds[tone],x,y,size*1.47,alpha*.186);
      if(stars.length<=24&&!focus){
        glow(lights[tone],x,y,Math.max(12,size*1.6),p.opacity*.83);
        ring(x,y,10,p.opacity*.45);
      }
      if(p.weight>=.88&&active&&sparkle>.992){
        ctx.globalAlpha=alpha*.63;ctx.fillStyle="#ffe0b9";
        ctx.fillRect(x-.38,y-size*.48,.76,size*.96);ctx.fillRect(x-size*.35,y-.38,size*.70,.76);
      }
      if(focus){
        const settling=follow===p?1-progress:0;
        const r=Math.max(13,size*.9)+(p.id===selected?5:0)+settling*9;
        if(settling>0)glow(clouds[tone],x,y,r*4,.16*Math.sin(progress*Math.PI));
        glow(clouds[tone],x,y,r*2.4,.19);ring(x,y,r,.72);ring(x,y,r+5,.21);
        ctx.fillStyle="#ffe4bb";ctx.globalAlpha=.9;
        for(const s of [-1,1]){ctx.fillRect(x+s*(r+2)-3,y-.5,6,1);ctx.fillRect(x-.5,y+s*(r+2)-3,1,6)}
      }
      if(p.arrival && now-p.arrival<3400){
        const t=(now-p.arrival)/3400;
        ring(x,y,7+38*t,1-t);glow(clouds[3],x,y,42,1-t);dirty=true;
      }
    }
    ctx.globalAlpha=1;
  }
  function hit(x,y){
    let best=null,d=13*13;
    for(const p of stars){
      if(!(p.opacity>.5))continue;
      const distance=(x-p.sx)**2+(y-p.sy)**2;
      if(distance<d){best=p;d=distance}
    }
    return best;
  }
  const atCore=(x,y)=>document.body.classList.contains("distant")&&Math.hypot(x-w*.5-offsetX,y-centerY(zoom)-offsetY)<scale*.37;
  function updateHover(){
    const {x,y}=pointer;
    pointer=null;
    if(document.body.classList.contains("zen")){clearHover();return}
    const enter=atCore(x,y);
    hover=enter?null:hit(x,y);
    if(hover)hoverUntil=performance.now()+1650;
    canvas.style.cursor=enter||hover?"pointer":"grab";
    sky.onHover(hover,x,y);
  }
  function magnify(factor,x=w/2,y=h/2){
    stopMotion();clearHover();
    if(flight)interrupt();
    const next=clamp(goal*factor,.34,14);
    if(follow&&next<1.1)interrupt();
    if(!follow){
      const ratio=unitFor(next)/unitFor(goal);
      aimX=x-w*.5-(x-w*.5-aimX)*ratio;
      aimY=y-centerY(next)-(y-centerY(goal)-aimY)*ratio;
      // Return to the overview without compounding the pull on fine trackpads.
      if(next<goal&&next<.8){
        const pull=(next-.34)/(Math.min(.8,goal)-.34);
        aimX*=pull;aimY*=pull;
      }
    }
    goal=next;dirty=true;lastAction=performance.now();
  }
  function reset(target=1,restoreAngle=false){
    home=follow=selected=null;sky.onSelect(null);
    const angle=restoreAngle?-.8+tau*Math.round((spin+.8)/tau):spin;
    travel({zoom:target,spin:angle,pitch:0,offsetX:0,offsetY:0},
           target===.34||zoom<.62?1550:950);
  }
  canvas.onwheel=$("#enter").onwheel=$("#overview").onwheel=e=>{
    e.preventDefault();
    if(touches.size||!e.deltaY)return;
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?h:1);
    const factor=Math.exp(-clamp(pixels,-220,220)*.0018);
    if(e.currentTarget===canvas)magnify(factor,e.clientX,e.clientY);
    else magnify(factor);
  };
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(e.button!==0&&e.button!==2)return;
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY,time:e.timeStamp});
    drag=touches.size>1;
    stopMotion();clearHover();lastAction=performance.now();
  };
  canvas.onpointermove=e=>{
    const x=e.clientX,y=e.clientY,prev=touches.get(e.pointerId);
    if(!prev){
      if(!touches.size&&!flight&&e.pointerType!=="touch")pointer={x,y};
      return;
    }
    const dx=x-prev.x,dy=y-prev.y;
    if(!drag&&dx*dx+dy*dy<16)return;
    if(!drag||flight||follow)interrupt();
    drag=true;dirty=true;lastAction=performance.now();
    if(touches.size===2){
      const b=[...touches.values()].find(v=>v!==prev);
      const distance=Math.max(1,Math.hypot(prev.x-b.x,prev.y-b.y));
      magnify(Math.hypot(x-b.x,y-b.y)/distance,(prev.x+b.x)/2,(prev.y+b.y)/2);
      aimX+=dx/2;aimY+=dy/2;
    }else if(e.buttons===2||e.shiftKey){
      stopMotion();aimX=offsetX+=dx;aimY=offsetY+=dy;
    }else if(touches.size===1){
      const speed=clamp(2.15/scale,.0032,.007)/Math.max(1,zoom)**.65;
      rotate(dx*speed,dy*speed);
      // Smooth the release velocity independently of the mouse polling rate.
      const dt=Math.max(1,e.timeStamp-prev.time),k=1-Math.exp(-dt/42);
      vx+=(dx*speed/dt-vx)*k;vy+=(dy*speed/dt-vy)*k;
    }
    touches.set(e.pointerId,{x,y,time:e.timeStamp});
  };
  canvas.onpointerup=e=>{
    const prev=touches.get(e.pointerId);
    if(!prev)return;
    touches.delete(e.pointerId);
    if(touches.size){stopMotion();return}
    canvas.style.cursor="grab";lastAction=performance.now();
    if(drag){
      const speed=Math.hypot(vx,vy);
      if(speed>.00012&&!paused&&!reduced&&e.timeStamp-prev.time<90){
        const limit=Math.min(1,.0026/speed)*Math.exp(-Math.max(0,e.timeStamp-prev.time-16)/38);
        vx*=limit;vy*=limit;coasting=true;
      }else stopMotion();
    }else if(e.button===0&&!(flight&&follow&&performance.now()-flight.start<300)){
      if(atCore(e.clientX,e.clientY))reset();
      else sky.onSelect(hit(e.clientX,e.clientY));
    }
  };
  function cancelGesture(e){
    if(e.pointerId!=null&&!touches.has(e.pointerId))return;
    touches.clear();drag=false;stopMotion();clearHover();
  }
  canvas.onpointercancel=canvas.onlostpointercapture=cancelGesture;
  canvas.onpointerleave=clearHover;
  window.addEventListener("blur",cancelGesture);
  canvas.ondblclick=()=>{
    if(follow)travel({...position(),zoom:Math.min(14,goal*1.4)},710);
  };
  $("#plus").onclick=()=>magnify(1.4);$("#minus").onclick=()=>magnify(1/1.4);
  $("#reset").onclick=()=>reset(1,true);
  $("#enter").onclick=()=>reset();
  $("#overview").onclick=()=>reset(.34);
  function setPause(val) {
    stopMotion();clearHover();rate=0;paused=val;dirty=true;$("#rotate").classList.toggle("paused",paused);
    $("#rotate").setAttribute("aria-label",paused?"恢复自转":"暂停自转");
    $("#rotate").title=paused?"恢复自转":"暂停自转";
  }
  $("#rotate").onclick=()=>{
    setPause(!paused);
    try{
      if(reduced&&!paused)localStorage.setItem(reducedOverride,"yes");
      else localStorage.removeItem(reducedOverride);
    }catch{}
  };
  motion.addEventListener("change",e=>{
    reduced=e.matches;
    if(reduced)setPause(true);
    try{localStorage.removeItem(reducedOverride)}catch{}
    dirty=true;
  });
  function resume(){
    last=0;dirty=true;
    if(w!==innerWidth||h!==innerHeight)resize();
  }
  window.addEventListener("pageshow",resume);
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){cancelGesture({});last=0}
    else resume();
  });
  setPause(paused);window.addEventListener("resize",resize);resize();requestAnimationFrame(paint);
  return {
    get reduced(){return reduced},onSelect(){},onHover(){},
    select(id){
      selected=id;
      if(!id){
        follow=null;
        if(home){travel(home,880);home=null}
      }
      dirty=true;
    },
    focus(p){
      const next=stars.find(s=>s.id===p.id);
      if(!next)return;
      if(!home)home=flight?{...flight.to}:position();
      selected=p.id;follow=next;
      travel({...position(),zoom:Math.max(2.65,zoom)},zoom<.62?1400:930);
    },
    set(rows,newIds){
      const old=new Map(stars.map(p=>[p.id,p]));
      stars=rows.map(row=>{
        const previous=old.get(row.id);
        if(previous&&previous.weight===row.weight&&previous.state===row.state)return Object.assign(previous,row);
        return {...row,...point(randomFor(row.id)),opacity:previous?.opacity??(old.size?0:undefined),
          rank:row.weight*.62+randomFor("rank:"+row.id)()*.64+(row.state==="active"?.08:0),
          arrival:!reduced&&newIds?.has(row.id)?performance.now():0};
      }).sort((a,b)=>b.rank-a.rank);
      if(follow)follow=stars.find(s=>s.id===follow.id);
      clearHover();dirty=true;
      if(firstView&&stars.length){
        firstView=false;
        if(!lastAction&&!paused&&!reduced&&!flight&&!touches.size){
          const end=position();
          zoom=.70;pitch=-.085;spin-=.095;
          travel(end,1450);
        }
      }
    }
  };
})();
