import type { Point } from "./contour-base";
import { interpolateX } from "./edge-edit";

export type WorkshopTool = "smooth" | "straight" | "bow" | "tip";
export const workshopWidths = { Schmal: 10, Mittel: 18, Breit: 32 };

function extrema(points: Point[]) {
  const peaks = [0];
  for (let i=1;i<points.length-1;i++) {
    if (points[i].x >= points[i-1].x && points[i].x > points[i+1].x) peaks.push(i);
  }
  peaks.push(points.length-1);
  return peaks;
}

export function workshopPreview(points: Point[], y: number, tool: WorkshopTool,
  strength: number, preset: keyof typeof workshopWidths, customWidth: number | null, depth: number) {
  let middle = points.reduce((best,p,i)=>Math.abs(p.y-y)<Math.abs(points[best].y-y)?i:best,0);
  const peaks = extrema(points);
  let basin: {left:Point; bottom:Point; right:Point} | undefined;
  if (tool==="tip") {
    let distance=4;
    for (const i of peaks.slice(1,-1)) {
      const gap=Math.abs(points[i].y-y);
      if (gap<distance) { middle=i; distance=gap; }
    }
  } else if (tool==="bow") {
    let distance=Infinity;
    for(let j=1;j<peaks.length;j++){
      const left=points[peaks[j-1]], right=points[peaks[j]];
      let low=peaks[j-1];
      for(let i=low+1;i<peaks[j];i++) if(points[i].x<points[low].x) low=i;
      const bottom=points[low], gap=Math.abs(bottom.y-y);
      if(Math.min(left.x,right.x)-bottom.x>=.45 && gap<distance){
        basin={left,bottom,right}; middle=low; distance=gap;
      }
    }
  }
  const center=points[middle], width=customWidth??workshopWidths[preset];
  let from=Math.max(points[0].y,center.y-width/2);
  let to=Math.min(points[points.length-1].y,center.y+width/2);
  if(basin){
    const fraction=customWidth===null?{Schmal:.4,Mittel:.7,Breit:1}[preset]:
      Math.min(1,customWidth/(basin.right.y-basin.left.y));
    from=center.y-(center.y-basin.left.y)*fraction;
    to=center.y+(basin.right.y-center.y)*fraction;
  }
  const start=interpolateX(points,from), end=interpolateX(points,to), span=to-from;
  const before=Math.max(points[0].y,from-1), after=Math.min(points[points.length-1].y,to+1);
  const chord=(end-start)/(span||1);
  const m0=from>before?(start-interpolateX(points,before))/(from-before):chord;
  const m1=after>to?(interpolateX(points,after)-end)/(after-to):chord;
  const gain=strength/20;
  const profile=points.map(p=>{
    if(p.y<=from || p.y>=to)return p;
    const d=p.y-center.y, reach=d<0?center.y-from:to-center.y;
    const q=Math.abs(d)/(reach||1), weight=(1-q*q)**2;
    const t=(p.y-from)/span, u=1-t;
    let x=p.x;
    if(tool==="bow"){
      if(basin)x-=Math.min(5,Math.min(basin.left.x,basin.right.x)-center.x)*gain*weight;
    }else if(tool==="tip"){
      x=interpolateX(points,p.y+d*(1-q)**2*gain);
    }else{
      const target=tool==="straight"?u*start+t*end:
        u*u*(1+2*t)*start+t*t*(1+2*u)*end+span*t*u*(u*m0-t*m1);
      x+=(target-x)*gain;
    }
    return {x:x+depth*weight,y:p.y};
  });
  return {profile,center,from,to,hasBasin:Boolean(basin)};
}

// Both arrays describe the same sampled edge, once in mm and once in photo pixels.
// Project the edited line back to photo space so existing undo, side selection,
// tool validation and STL export all consume the same edit.
export function workshopStroke(original:Point[], preview:Point[], photo:Point[],
  side:"left"|"right", angle:number){
  const length=(pts:Point[])=>pts.reduce((sum,p,i)=>i?sum+Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y):0,0);
  const scale=length(photo)/length(original)*(side==="left"?1:-1);
  const radians=-angle*Math.PI/180;
  const moved=photo.map((p,i)=>{
    const dx=(preview[i].x-original[i].x)*scale;
    return {x:p.x+dx*Math.cos(radians),y:p.y+dx*Math.sin(radians)};
  });
  if(moved.some((p,i)=>i>0&&p.y<=moved[i-1].y) || photo.some((p,i)=>i>0&&p.y<=photo[i-1].y))return null;
  const delta=photo.map(p=>({x:interpolateX(moved,p.y)-p.x,y:p.y}));
  const first=delta.findIndex(p=>Math.abs(p.x)>.00001);
  if(first<0)return null;
  let last=delta.length-1;
  while(last>first&&Math.abs(delta[last].x)<=.00001)last--;
  return {samples:delta.slice(Math.max(0,first-1),last+2),feather:.001,pins:[]};
}
