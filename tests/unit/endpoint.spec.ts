import { test, expect } from "@playwright/test";
import { relocateEndpoint } from "../../lab/openrouter/endpoint";

test("follow the light foot past a darker interior stripe on either side",()=>{
  for(const side of ["left","right"] as const){
    const width=150,height=190,data=new Uint8ClampedArray(width*height*4);
    const mirror=(x:number)=>side==="right"?x:width-1-x;
    const edge=(y:number)=>105-0.005*Math.max(0,y-105)**2;
    const stripe=(y:number)=>edge(y)-Math.max(0,(y-103)*0.45);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const local=mirror(x);
      const grey=local>edge(y)?145:Math.abs(local-stripe(y))<2?45:175;
      data.fill(grey,4*(width*y+x),4*(width*y+x)+3);
    }
    const input=Array.from({length:141},(_,i)=>[mirror(stripe(i+10)),i+10]);
    const target=[mirror(edge(166)),166];
    const out=relocateEndpoint({width,height,data} as ImageData,input,[],side,"end",target);
    expect(out.points.slice(0,75)).toEqual(input.slice(0,75));
    expect(out.points.at(-1)).toEqual(target);
    for(const [x,y] of out.points.filter(p=>p[1]>=128))
      expect(Math.abs(x-mirror(edge(y)))).toBeLessThan(4);
  }
});

test("free start preserves the lower wall and rejects crossing endpoints",()=>{
  const image={width:100,height:140,data:new Uint8ClampedArray(56000)} as ImageData;
  const input=Array.from({length:100},(_,i)=>[50,i+20]);
  const out=relocateEndpoint(image,input,[],"left","start",[43,12]);
  expect(out.points[0]).toEqual([43,12]);
  expect(out.points.slice(-50)).toEqual(input.slice(-50));
  expect(out.points.every((p,i)=>!i||out.points[i-1][1]<p[1])).toBe(true);
  expect(()=>relocateEndpoint(image,input,[],"left","start",[44,125])).toThrow();
});
