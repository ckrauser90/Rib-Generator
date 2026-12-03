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
