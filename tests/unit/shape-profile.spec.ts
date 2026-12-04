import {test, expect} from "@playwright/test";
import {recognizeProfile} from "../../lab/openrouter/shape-profile";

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
  const {assessProfile}=await import("../../lab/openrouter/shape-profile");
  const arc=(bend:number)=>Array.from({length:8},(_,i)=>({y:i*5,x:30+bend*4*(i/7)*(1-i/7)}));
  for (const [bend,uncertain] of [[0,false],[1,true],[6,false]] as const) {
    const result=assessProfile(arc(bend));
    expect(result.sections.some(s=>s.ambiguous)).toBe(uncertain);
  }
});
