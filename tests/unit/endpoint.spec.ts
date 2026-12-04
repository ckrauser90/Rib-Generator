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

test("near-wall taps trim the original, including fractional start and end rows",()=>{
  const image={width:110,height:180,data:new Uint8ClampedArray(79200)} as ImageData;
  const points=Array.from({length:130},(_,i)=>[60+.07*i,10+i]);
  for(const end of ["start","end"] as const){
    const y=end==="start"?30.5:114.5, x=60+.07*(y-10);
    const result=relocateEndpoint(image,points,[], "right",end,[x+1,y]).points;
    expect(end==="start"?result.slice(1):result.slice(0,-1)).toEqual(points.filter(p=>end==="start"?p[1]>y:p[1]<y));
    expect(end==="start"?result[0]:result.at(-1)).toEqual([x,y]);
  }
});

test("an unsupported foot is marked as estimated and follows a single smooth turn",()=>{
  const width=140,height=190;
  const image={width,height,data:new Uint8ClampedArray(width*height*4)} as ImageData;
  const points=Array.from({length:130},(_,i)=>[90,10+i]);
  const result=relocateEndpoint(image,points,[],"right","end",[68,155]);
  expect(result.sections.some(s=>s.estimated)).toBe(true);
  expect(result.points.at(-1)).toEqual([68,155]);
  expect(result.points.every((p,i)=>!i || p[0]<=result.points[i-1][0]+0.01)).toBe(true);
});
