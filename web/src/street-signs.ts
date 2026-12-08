/** Neutral sign pictograms. The municipal inventory supplies locations, not signal phases. */
export function streetSign(key:'feux'|'arrets'){
  const canvas=document.createElement('canvas');
  canvas.width=64;canvas.height=64;
  const g=canvas.getContext('2d')!;
  if(key==='arrets'){
    g.beginPath();
    for(let i=0;i<8;i++){
      const angle=(i+.5)*Math.PI/4,x=32+29*Math.cos(angle),y=32+29*Math.sin(angle);
      if(i===0)g.moveTo(x,y);else g.lineTo(x,y);
    }
    g.closePath();g.fillStyle='#a82e2a';g.fill();g.lineWidth=4;g.strokeStyle='#fff9e9';g.stroke();
    g.fillStyle='#fff9e9';g.font='bold 14px sans-serif';g.textAlign='center';g.fillText('ARRÊT',32,37);
  }else{
    g.beginPath();g.roundRect(17,3,30,58,8);g.fillStyle='#26383a';g.fill();
    g.strokeStyle='#fff9e9';g.lineWidth=3;g.stroke();
    for(const [i,color] of ['#f48b7b','#e7bf67','#9bcba9'].entries()){
      g.beginPath();g.arc(32,15+17*i,5.5,0,Math.PI*2);g.fillStyle=color;g.fill();
    }
  }
  return g.getImageData(0,0,64,64);
}
