import { expect,test } from "@playwright/test";
import { workshopPreview, workshopStroke } from "../../lib/workshop-profile";

test("all tools keep the edit local at three widths and twenty strengths",()=>{
  const edge=Array.from({length:241},(_,i)=>({x:29+3*Math.cos(i*Math.PI/34),y:i*.5}));
  for(const tool of ["smooth","straight","bow","tip"] as const){
    let lastWidth=0;
    for(const preset of ["Schmal","Mittel","Breit"] as const){
      const distinct=new Set<string>();
      for(let strength=1;strength<=20;strength++){
        const edit=workshopPreview(edge,tool==="bow"?17:34,tool,strength,preset,null,0);
        distinct.add(JSON.stringify(edit.profile));
        expect(edit.profile.every((p,i)=>p.y>edit.from && p.y<edit.to || p===edge[i])).toBe(true);
        if(strength===20){expect(edit.to-edit.from).toBeGreaterThan(lastWidth);lastWidth=edit.to-edit.from;}
      }
      expect(distinct.size).toBe(20);
    }
  }
});

test("photo strokes deepen the same rib hollow on either photo side",()=>{
  const edge=Array.from({length:101},(_,i)=>({x:20+2*Math.cos(i*Math.PI/25),y:i}));
  const next=workshopPreview(edge,25,"bow",20,"Breit",null,0).profile;
  for(const side of ["left","right"] as const){
    const sign=side==="left"?1:-1;
    const photo=edge.map(p=>({x:300+sign*p.x*4,y:50+p.y*4}));
    const stroke=workshopStroke(edge,next,photo,side,0)!;
    const tip=stroke.samples.find(p=>p.y===150)!;
    expect(tip.x).toBeCloseTo((next[25].x-edge[25].x)*4*sign);
    expect(stroke.samples[0].x).toBeCloseTo(0);
  }
});
