/** Use a colour boundary inside the vessel only as supporting evidence for a
 * shallow outward bump. Extrapolate the wall independently from both flanks. */
export function correctGlaze(xs: number[], top: number, step: number, side: 'left'|'right', image: ImageData) {
  const result = xs.slice();
  const outward = side === 'right' ? 1 : -1;
  const height = (xs.length-1)*step;
  const radius = Math.max(3,Math.round(xs.length*0.04));
  const tolerance = Math.max(0.6,height*0.0025);
  function colour(row: number) {
    const y = Math.max(0,Math.min(image.height-1,Math.round(top+row*step)));
    const rgb = [0,0,0];
    for (const inset of [0.012,0.022,0.032]) {
      const x = Math.max(0,Math.min(image.width-1,Math.round(xs[row]-outward*height*inset)));
      const pixel = 4*(y*image.width+x);
      for(let channel=0;channel<3;channel++) rgb[channel]+=image.data[pixel+channel]/3;
    }
    return rgb;
  }
  for(let i=2*radius;i<xs.length-2*radius;i++) {
    const a=i-radius,b=i+radius;
    const leftSlope=(xs[a]-xs[a-radius])/radius;
    const rightSlope=(xs[b+radius]-xs[b])/radius;
    const left=xs[a]+leftSlope*radius, right=xs[b]-rightSlope*radius;
    const baseline=(left+right)/2;
    const excess=(xs[i]-baseline)*outward;
    if (excess<tolerance || excess>height*0.018 || Math.abs(left-right)>2*tolerance) continue;
    const above=colour(a), below=colour(b);
    if(Math.hypot(...above.map((v,k)=>v-below[k]))<35) continue;
    result[i]=baseline;
  }
  // A coating can end in a single shallow step: the two flanks then have
  // similar directions but their extrapolations miss by the coating thickness.
  for (let i=2*radius; i<xs.length-2*radius; i++) {
    const a=i-radius, b=i+radius;
    const before=(xs[a]-xs[a-radius])/radius;
    const after=(xs[b+radius]-xs[b])/radius;
    const offset=xs[b]-after*radius-(xs[a]+before*radius);
    if (Math.abs(offset)<1.5*tolerance || Math.abs(offset)>height*.018) continue;
    if (Math.abs(before-after)*radius>Math.abs(offset)*.65) continue;
    // Require one local step in the same direction. Ridges and grooves
    // return towards the same baseline on the other side.
    const local=xs[i+1]-xs[i-1]-(before+after);
    if (local/offset<.65 || local/offset>1.35) continue;
    const above=colour(a), below=colour(b);
    if (Math.hypot(...above.map((v,k)=>v-below[k]))<35) continue;
    const span=b-a;
    for (let j=a+1; j<b; j++) {
      const t=(j-a)/span, u=1-t;
      result[j]=u*u*(1+2*t)*xs[a]+t*t*(3-2*t)*xs[b]
        +span*t*u*(u*before-t*after);
    }
    i=b;
  }
  return result;
}
