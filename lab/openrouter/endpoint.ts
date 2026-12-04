import { assessProfile } from "./shape-profile";

type XY = number[];
type Pixel = [number, number, number];
type Section = {from:number; to:number; ambiguous:boolean; bend:number; arc:number};

function colour(image:ImageData,x:number,y:number):Pixel {
  const col=Math.max(0, Math.min(image.width-1,Math.round(x)));
  const row=Math.max(0, Math.min(image.height-1,Math.round(y)));
  const i=4*(row*image.width+col);
  return [image.data[i],image.data[i+1],image.data[i+2]];
}
const difference=(a:Pixel,b:Pixel)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);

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
  const radius=Math.min(48,Math.max(6,Math.round(height*.06)));
  const span=Math.min(height,Math.abs(target[1]-first[1]));
  const limit=direction*(target[1]-first[1]);
  let best=-Infinity, join=0;
  // Search the intact wall just before the terminal region; reward a real
  // inside/outside contrast and agreement with the background farther out.
  for(let i=0;i<ordered.length-1;i++){
    const [x,y]=ordered[i], progress=(y-first[1])*direction;
    const remaining=span-progress;
    if(remaining<span*.19 || remaining>span*.40 || limit-progress<3) continue;
    const inside=colour(image,x-4*outward,y), outside=colour(image,x+4*outward,y);
    const far=colour(image,x+radius*outward,y);
    const score=Math.min(1,difference(inside,outside)/65)-Math.min(1,difference(outside,far)/65)
      -Math.abs(remaining/span-.29);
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
  const path=[];
  for(let row=steps;row>=0;row--){
    path.push({x:xAt(row,col),y:anchor[1]+dy*row/steps});
    col=parents[row*band+col];
  }
  if(isEnd) path.reverse();
  const fit=assessProfile(path);
  const patch=fit.points.map(p=>[Math.max(0,Math.min(image.width-1,p.x)),p.y]);
  patch[isEnd?0:patch.length-1]=anchor;
  patch[isEnd?patch.length-1:0]=target;
  const keep=ordered.slice(0,join);
  const retained=sections.flatMap(s=>{
    const from=isEnd?s.from:Math.max(s.from,anchor[1]);
    const to=isEnd?Math.min(s.to,anchor[1]):s.to;
    if(to<=from) return [];
    const scale=((to-from)/(s.to-s.from))**2;
    return [{...s,from,to,bend:s.bend*scale,arc:s.arc*scale}];
  });
  return {points:isEnd?keep.concat(patch):patch.concat(keep.reverse()),
    sections:isEnd?retained.concat(fit.sections):fit.sections.concat(retained)};
}
