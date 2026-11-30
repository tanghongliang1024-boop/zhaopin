// Architectural illustration for the recruitment board.
(() => {
  const canvas = document.getElementById("skyline");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const poly = (points, fill, stroke, weight = 1) => {
    ctx.beginPath(); points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y)); ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill()} if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.stroke()}
  };
  const line = (points, color, width=1) => {
    ctx.beginPath(); points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  };
  const block=(x,y,w,d,h,facade,side,roof,glass=false)=>{
    const rise=w*.26, back=d*.50;
    poly([[x,y],[x+w,y+rise],[x+w,y+rise-h],[x,y-h]],facade,"#9dc5ff88",.7);
    poly([[x+w,y+rise],[x+w+d,y+rise-back],[x+w+d,y+rise-back-h],[x+w,y+rise-h]],side,"#96bdff8c",.7);
    poly([[x,y-h],[x+d,y-h-back],[x+w+d,y+rise-h-back],[x+w,y+rise-h]],roof,"#b0d4ff99",.7);
    if(glass){
      for(let j=5;j<h-2;j+=7) {
        line([[x+2,y-j],[x+w-1,y+rise-j-0.3]],"#a4d4ff9a",1.2);
        line([[x+w+1,y+rise-j],[x+w+d-2,y+rise-back-j+1]],"#8cbeff73",1);
      }
      for(let i=4;i<w;i+=6)line([[x+i,y+i*.26-1],[x+i,y+i*.26-h+1]],"#214ca5aa",1.7);
      for(let i=5;i<d;i+=6)line([[x+w+i,y+rise-i*.5-1],[x+w+i,y+rise-i*.5-h+1]],"#1b449c99",1.5);
    }
  };
  function turbine(x,y,h,r,a){
    poly([[x-1.9,y],[x+1.9,y],[x+.6,y-h],[x-.6,y-h]],"#a6c6f9");
    for(let k=0;k<3;k++){
      ctx.save();ctx.translate(x,y-h);ctx.rotate(a+k*Math.PI*2/3);
      poly([[0,1],[-1,-r*.21],[0,-r],[2.5,-r*.32],[1,1]],"#c8e2ff");ctx.restore();
    }
  }
  const train=()=>{
    ctx.save();ctx.translate(120,222);ctx.transform(1,-.165,0,1,0,0);
    const g=ctx.createLinearGradient(0,-42,0,5);g.addColorStop(0,"#e9f5ff");g.addColorStop(.42,"#bddbfd");g.addColorStop(1,"#729edc");
    ctx.beginPath();ctx.moveTo(0,2);ctx.bezierCurveTo(1,-5,24,-17,49,-30);ctx.bezierCurveTo(65,-39,75,-42,102,-42);ctx.lineTo(660,-42);ctx.lineTo(660,-2);ctx.lineTo(52,9);ctx.bezierCurveTo(30,10,1,9,0,2);ctx.fillStyle=g;ctx.fill();ctx.strokeStyle="#e1f2ff";ctx.stroke();
    poly([[8,4],[64,1],[88,-3],[660,-13],[660,-9],[73,5],[24,8]],"#ff9865");
    poly([[25,-11],[53,-29],[71,-33],[98,-34],[79,-22],[48,-16]],"#203f7a");
    line([[49,-17],[65,-27],[78,-31]],"#8fdcff",1.4);
    for(let car=0;car<4;car++){
      const x=97+car*145;
      for(let i=0;i<7;i++)poly([[x+i*16,-32],[x+12+i*16,-32],[x+12+i*16,-21],[x+i*16,-21]],"#305b96","#aecdf4",.6);
      if(car<3)line([[x+128,-40],[x+129,-4]],"#6188c2",2);
    }
    line([[88,-38],[655,-38]],"#ffffff",1.8);line([[5,2],[19,0]],"#fff9c8",3);
    ctx.restore();
  };
  function draw(){
    const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(window.devicePixelRatio||1,2);
    canvas.width=w*ratio;canvas.height=h*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
    const s=Math.min(w/680,h/230);ctx.translate(w-680*s,h-230*s);ctx.scale(s,s);
    ctx.save();ctx.setLineDash([2,5]);
    for(let i=-260;i<850;i+=38)line([[i,250],[i+480,90]],"#8db9fd32",.8);
    for(let i=-160;i<850;i+=44)line([[i,115],[i+370,240]],"#8db9fd29",.8);
    ctx.restore();
    // Distant towers, wind farm, and a multi-level rail viaduct.
    for(let i=0;i<17;i++){const x=205+i*32,y=156+(i%3)*4;block(x,y,12+(i%4)*4,8,15+(i*17)%55,"#4073c7","#3865b4","#628cdc")}
    turbine(116,164,56,25,.35);turbine(180,150,68,29,-.2);turbine(232,139,43,20,.42);
    block(309,157,42,22,76,"#4d87d4","#3768b4","#a3cafa",true);
    block(349,154,38,23,121,"#6397df","#4177c9","#b6d9ff",true);
    block(354,35,26,16,5,"#699edf","#4274bd","#b8d7f5");
    block(404,152,50,23,70,"#75a6e6","#4279c8","#b8daff",true);
    block(435,145,36,24,91,"#508cd6","#376bbe","#a4c7f4",true);
    block(478,150,38,21,40,"#619ade","#3b70bb","#9dc7f7",true);
    // Cable-stayed bridge towers and deck.
    for(const [x,y,hgt] of [[544,128,71],[620,117,57]]){
      for(const step of [13,26,39,51]){
        line([[x,y-hgt+3],[x-step,y+step*.15]],"#d3e6ffaf",.85);
        line([[x+1,y-hgt+2],[x+step,y-step*.15]],"#d3e6ffaf",.85);
      }
      poly([[x-3,y+10],[x+2,y+10],[x+2,y-hgt],[x-1,y-hgt]],"#bbd8ff");
    }
    line([[486,138],[696,104]],"#b6d5ff",4);
    for(let x=40;x<730;x+=100){const y=238-(x-120)*.165;poly([[x,y],[x+17,y-3],[x+13,y+40],[x+3,y+44]],"#476eb0","#84abdf",.9)}
    poly([[-20,258],[687,141],[687,154],[-20,271]],"#507caf","#a7caef");
    poly([[-20,253],[687,136],[687,142],[-20,259]],"#abc8ec");
    train();
  }
  new ResizeObserver(draw).observe(canvas);
})();
