import {test, expect} from "@playwright/test";
import {recognizeProfile} from "../../lib/vessel-profile/shape-profile";

const profile = (fn:(y:number)=>number) => Array.from({length:257},(_,y)=>({y,x:fn(y)}));
test("a tilted wall rejects pixel noise and a single protruding pixel row",()=>{
  const wall = (y:number)=>60+.08*y;
  const detected=profile(y=>wall(y)+(y===128 ? 14 : Math.sin(y*1.3)*.65));
  const fitted=recognizeProfile(detected);
  expect(Math.max(...fitted.map(p=>Math.abs(p.x-wall(p.y))))).toBeLessThan(1);
  const slope=(fitted[256].x-fitted[0].x)/256;
  expect(Math.max(...fitted.map(p=>Math.abs(p.x-fitted[0].x-slope*p.y)))).toBeLessThan(0.001);
});
test("a curved foot and a V between rounded lobes survive fitting",()=>{
  const shape=(y:number)=> y<64 ? 40 : y<128 ? 40+16*(1-((y-96)/32)**2) :
    y<192 ? 40+16*(1-((y-160)/32)**2) : 40-20*((y-192)/64)**2;
  const fitted=recognizeProfile(profile(y=>shape(y)+.35*Math.sin(1.7*y)));
  for(const y of [16,64,96,128,160,192,224,256]) expect(Math.abs(fitted[y].x-shape(y))).toBeLessThan(2.5);
  expect(fitted[128].x).toBeLessThan(Math.min(fitted[120].x,fitted[136].x)-3);
});

test("uses the opposite wall to remove two finger steps on a tapered cup", () => {
  const wall = (y:number) => 64 + 0.08*y;
  const steps = (y:number) => (y >= 64 && y <= 74 ? 4 : y >= 100 && y <= 120 ? 5 : 0);
  for (const side of ["left","right"] as const) {
    const sign = side === "left" ? -1 : 1;
    const reference = (y:number) => side === "left" ? wall(y) : 256-wall(y);
    const edge = profile(y=>reference(y) + sign*steps(y));
    const opposite = profile(y=>256-reference(y));
    const fitted = recognizeProfile(edge,{points:opposite,side});
    expect(Math.max(...fitted.map(p=>Math.abs(p.x-reference(p.y))))).toBeLessThan(1);
    // A real circumferential ridge produces the same feature across the vessel.
    const ridge = recognizeProfile(edge,{points:profile(y=>256-reference(y)-sign*steps(y)),side});
    expect(Math.abs(ridge[110].x-reference(110))).toBeGreaterThan(3);
  }
});

test("only flags a materially different arc near the line / arc decision",async()=>{
  const {assessProfile}=await import("../../lib/vessel-profile/shape-profile");
  const arc=(bend:number)=>Array.from({length:8},(_,i)=>({y:i*5,x:30+bend*4*(i/7)*(1-i/7)}));
  for (const [bend,uncertain] of [[0,false],[1,true],[6,false]] as const) {
    const result=assessProfile(arc(bend));
    expect(result.sections.some(s=>s.ambiguous)).toBe(uncertain);
  }
});

test("a colour boundary supports removing a shallow glaze bead, preserving the lip",async()=>{
  const {correctGlaze}=await import("../../lib/vessel-profile/glaze");
  const width=150,height=257,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) data.fill(y<128?80:180,4*(width*y+x),4*(width*y+x)+3);
  const xs=Array.from({length:129},(_,i)=>85+Math.max(0,12-i*2)+Math.max(0,3-Math.abs(64-i)));
  const fitted=correctGlaze(xs,0,2,"right",{width,height,data} as ImageData);
  expect(fitted[64]).toBe(85);
  expect(fitted.slice(0,10)).toEqual(xs.slice(0,10));
  data.fill(180);
  expect(correctGlaze(xs,0,2,"right",{width,height,data} as ImageData)).toEqual(xs);
});

test("foot transition has matching tangents near the original corner",()=>{
  const wall=profile(y=>60+0.07*y - Math.max(0,y-192)*0.85);
  const fitted=recognizeProfile(wall);
  const slopeJump=Math.abs(fitted[193].x-2*fitted[192].x+fitted[191].x);
  expect(slopeJump).toBeLessThan(0.15);
  expect(fitted[160].x).toBeCloseTo(wall[160].x,2);
  expect(fitted[240].x).toBeCloseTo(wall[240].x,2);
});

test("a thin glaze layer ending on a curved wall has a continuous transition",async()=>{
  const {correctGlaze}=await import("../../lib/vessel-profile/glaze");
  const width=180,height=257,data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)
    data.fill(y<128?95:170,4*(width*y+x),4*(width*y+x)+3);
  const image={width,height,data} as ImageData;
  for(const sign of [-1,1]){
    const wall=(i:number)=>90+sign*(.10*i-.0008*(i-64)**2);
    const xs=Array.from({length:129},(_,i)=>wall(i)+(i<64?sign*2.7:0));
    const side=sign===1?"right":"left";
    const smooth=correctGlaze(xs,0,2,side,image);
    const jump=(v:number[])=>Math.max(...v.slice(53,76).map((_,k)=>Math.abs(v[k+54]-2*v[k+53]+v[k+52])));
    expect(jump(smooth)).toBeLessThan(.25);
    expect(smooth.slice(0,51)).toEqual(xs.slice(0,51));
    expect(smooth.slice(78)).toEqual(xs.slice(78));
    const ledge=xs.map((x,i)=>x+(i<64?sign*10:0));
    expect(correctGlaze(ledge,0,2,side,image)).toEqual(ledge);
  }
});
