import { assessProfile } from "./shape-profile";

type XY = number[];
type Pixel = [number, number, number];
type Section = {estimated?:boolean; from:number; to:number; ambiguous:boolean; bend:number; arc:number};

function colour(image:ImageData,x:number,y:number):Pixel {
  const col=Math.max(0, Math.min(image.width-1,Math.round(x)));
  const row=Math.max(0, Math.min(image.height-1,Math.round(y)));
  const i=4*(row*image.width+col);
  return [image.data[i],image.data[i+1],image.data[i+2]];
}
const difference=(a:Pixel,b:Pixel)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

function clipSections(sections:Section[], y:number, keepAbove:boolean) {
  return sections.flatMap(s=>{
    const from=keepAbove?s.from:Math.max(s.from,y);
    const to=keepAbove?Math.min(s.to,y):s.to;
    if(to<=from) return [];
    const scale=((to-from)/(s.to-s.from))**2;
    return [{...s,from,to,bend:s.bend*scale,arc:s.arc*scale}];
  });
}

// Keep the confirmed wall below the first locally supported join. A quadratic
// can meet its tangent without introducing an oscillation near the rim.
function connectStart(image:ImageData, points:XY[], sections:Section[], target:XY, outward:number) {
  const height=points[points.length-1][1]-points[0][1];
  const depth=Math.max(3,Math.min(24,height*.035));
  const top=Math.max(target[1],points[0][1]);
  const first=points.findIndex(p=>p[1]>=top+depth);
  let join=first<0?points.length-1:first;
  for(let i=join;i+2<points.length && points[i][1]<=top+2*depth;i++){
    const supported=points.slice(i,i+3).every(([x,y])=>{
      const outside=colour(image,x+3*outward,y);
      return difference(colour(image,x-3*outward,y),outside)>
        8+difference(outside,colour(image,x+7*outward,y));
    });
    if(supported){join=i;break;}
  }
  const [x,y]=points[join], span=y-target[1];
  const neighbor=points[join+1] ?? points[join-1];
  const slope=(neighbor[0]-x)/(neighbor[1]-y || 1);
  const chord=x-target[0];
  const bend=(chord-slope*span)/4;
  const count=Math.ceil(span);
  const patch=Array.from({length:count},(_,i)=>{
    const t=i/count;
    return [Math.max(0,Math.min(image.width-1,target[0]+chord*t+4*bend*t*(1-t))),target[1]+span*t];
  });
  const part={from:target[1],to:y,bend,arc:bend,estimated:true,ambiguous:false};
  return {points:patch.concat(points.slice(join)),sections:[part,...clipSections(sections,y,false)]};
}

/** Follow the outside boundary from a locally supported point to the selected
 * tip. A strong decorative stripe has ceramic on its far side and incurs a
 * background mismatch even when its immediate contrast is high. */
export function relocateEndpoint(image:ImageData, points:XY[], sections:Section[],
  side:"left"|"right", end:"start"|"end", target:XY) {
  const isEnd=end==="end", direction=isEnd?1:-1, outward=side==="right"?1:-1;
  const ordered=isEnd?points:points.slice().reverse();
  const first=ordered[0], last=ordered[ordered.length-1];
  const height=Math.abs(last[1]-first[1]);
  if ((target[1]-first[1])*direction < 4) throw new Error("Start muss oberhalb von Ende liegen. Bitte den Punkt erneut setzen.");
  // Within touch tolerance, trim the confirmed curve exactly at the chosen height.
  const next=points.findIndex(p=>p[1]>=target[1]);
  if(next>=0 && target[1]>=points[0][1]){
    const b=points[next],a=points[Math.max(0,next-1)];
    const fraction=(target[1]-a[1])/(b[1]-a[1] || 1);
    const x=a[0]+fraction*(b[0]-a[0]);
    if(Math.abs(x-target[0])<=Math.max(2,Math.min(10,height*.014))){
      const tip=[x,target[1]];
      const kept=points.filter(p=>isEnd?p[1]<tip[1]:p[1]>tip[1]);
      return {points:isEnd?[...kept,tip]:[tip,...kept],sections:clipSections(sections,tip[1],isEnd)};
    }
  }
  if(!isEnd) return connectStart(image,points,sections,target,outward);
  const radius=Math.min(48,Math.max(6,Math.round(height*.06)));
  const span=Math.min(height,Math.abs(target[1]-first[1]));
  const limit=direction*(target[1]-first[1]);
  let best=-Infinity, join=0;
  // Search the intact wall just before the terminal region; reward a real
  // inside/outside contrast and agreement with the background farther out.
  for(let i=0;i<ordered.length-1;i++){
    const [x,y]=ordered[i], progress=(y-first[1])*direction;
    const remaining=span-progress;
    if(remaining<span*.12 || remaining>span*.40 || limit-progress<3) continue;
    const inside=colour(image,x-4*outward,y), outside=colour(image,x+4*outward,y);
    const far=colour(image,x+radius*outward,y);
    const score=Math.min(1,difference(inside,outside)/65)-Math.min(1,difference(outside,far)/65)
      -2*Math.abs(remaining/span-.21);
    if(score>best){best=score;join=i;}
  }
  const anchor=ordered[join], dy=target[1]-anchor[1];
  const steps=Math.ceil(Math.abs(dy)), band=2*radius+1;
  const parents=new Int16Array((steps+1)*band);
  const xAt=(r:number,c:number)=>anchor[0]+(target[0]-anchor[0])*r/steps+c-radius;
  let costs=new Float64Array(band).fill(Infinity);
  costs[radius]=0;
  for(let row=1;row<=steps;row++){
    const t=row/steps,y=anchor[1]+dy*t;
    const far=colour(image,xAt(row,radius)+outward*(radius+5),y);
    const next=new Float64Array(band).fill(Infinity);
    for(let c=0;c<band;c++){
      const x=xAt(row,c);
      if(x<0 || x>image.width-1 || (row===steps && c!==radius)) continue;
      const inner=colour(image,x-3*outward,y),outer=colour(image,x+3*outward,y);
      const edgeCost=Math.min(2,difference(outer,far)/45)-Math.min(1,difference(inner,outer)/55)
        +0.45*((c-radius)/radius)**2;
      for(let prev=Math.max(0,c-3);prev<=Math.min(band-1,c+3);prev++){
        const total=costs[prev]+edgeCost+.16*Math.abs(c-prev);
        if(total<next[c]) {next[c]=total;parents[row*band+c]=prev;}
      }
    }
    costs=next;
  }
  let col=radius;
  const path: {x:number;y:number}[]=[];
  for(let row=steps;row>=0;row--){
    path.push({x:xAt(row,col),y:anchor[1]+dy*row/steps});
    col=parents[row*band+col];
  }
  // Compare image evidence with a single smooth continuation of the intact wall.
  const tangentPoint=ordered.slice(0,join).reverse().find(p=>Math.abs(p[1]-anchor[1])>=Math.max(2,height*.018));
  const chord=(target[0]-anchor[0])/dy;
  const slope=tangentPoint?(anchor[0]-tangentPoint[0])/(anchor[1]-tangentPoint[1]):chord;
  const bend=Math.max(-radius,Math.min(radius,(slope-chord)*dy/4));
  function support(x:number,y:number,far:Pixel){
    const inner=colour(image,x-3*outward,y),outer=colour(image,x+3*outward,y);
    return Math.min(1,difference(inner,outer)/55)-Math.min(1,difference(outer,far)/55);
  }
  path.reverse(); // anchor to target on either side of the photo
  const baseline=path.map((p,i)=>{
    const t=i/steps;
    return {x:xAt(i,radius)+4*t*(1-t)*bend,y:p.y};
  });
  const tolerance=Math.max(1.5,height*.005);
  let estimated=false;
  // Each excursion must earn its two flanks independently. A bright glaze edge
  // on just one flank cannot justify introducing a notch near the foot.
  for(let i=1;i<steps;){
    const delta=path[i].x-baseline[i].x;
    if(Math.abs(delta)<tolerance){i++;continue;}
    const start=i;
    let peak=i;
    while(i<steps && (path[i].x-baseline[i].x)*Math.sign(delta)>=tolerance){
      if(Math.abs(path[i].x-baseline[i].x)>Math.abs(path[peak].x-baseline[peak].x)) peak=i;
      i++;
    }
    const flankSupported=(lo:number,hi:number)=>{
      let votes=0;
      for(let j=lo;j<=hi;j++){
        const p=path[j],far=colour(image,xAt(j,radius)+outward*(radius+5),p.y);
        const evidence=support(p.x,p.y,far);
        if(evidence>.18 && evidence>support(baseline[j].x,p.y,far)+.08) votes++;
      }
      return hi-lo>=1 && votes/(hi-lo+1)>=.6;
    };
    if(!flankSupported(start,peak)||!flankSupported(peak,i-1)){
      for(let j=start;j<i;j++) path[j]=baseline[j];
      estimated=true;
    }
  }
  let backed=0;
  path.forEach((p,i)=>{
    if(support(p.x,p.y,colour(image,xAt(i,radius)+outward*(radius+5),p.y))>.18) backed++;
  });
  const weak=backed/path.length<.35;
  const selected=weak?baseline:path;
  const fit=assessProfile(selected);
  const patch=fit.points.map(p=>[Math.max(0,Math.min(image.width-1,p.x)),p.y]);
  patch[0]=anchor;
  patch[patch.length-1]=target;

  // Match the incoming wall for the first sample, then blend into the fitted
  // foot with zero change in slope at the far end of this short window.
  const previous=ordered[join-1];
  if(previous && anchor[1]>previous[1] && patch.length>=4){
    const incoming=(anchor[0]-previous[0])/(anchor[1]-previous[1]);
    const stop=Math.min(fit.sections[0]?.to ?? target[1],target[1],anchor[1]+Math.min(18,height*.045));
    const firstY=patch[1][1];
    if(stop>firstY){
      for(let i=1;i<patch.length && patch[i][1]<stop;i++){
        const [x,y]=patch[i];
        const t=(y-firstY)/(stop-firstY);
        const weight=t*t*(3-2*t);
        const tangent=anchor[0]+incoming*(y-anchor[1]);
        patch[i][0]=Math.max(0,Math.min(image.width-1,tangent+(x-tangent)*weight));
      }
    }
  }
  const retained=clipSections(sections,anchor[1],true);
  const parts:Section[]=fit.sections.map(s=>({...s,estimated:estimated||weak}));
  return {points:ordered.slice(0,join).concat(patch),sections:retained.concat(parts)};
}
