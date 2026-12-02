const reference = [[281.9, 202], [217.4, 203], [201.1, 208], [198.2, 213], [197.0, 218], [194.9, 223], [194.0, 228], [194.0, 233], [193.4, 238], [193.1, 243], [193.5, 248], [193.1, 253], [193.1, 258], [193.1, 263], [193.1, 268], [193.1, 273], [193.1, 278], [193.1, 283], [193.1, 288], [193.1, 293], [193.1, 298], [193.1, 303], [193.1, 308], [193.1, 313], [193.1, 318], [193.1, 323], [193.1, 328], [193.1, 333], [193.1, 338], [193.1, 343], [193.1, 348], [193.1, 353], [193.1, 358], [193.1, 363], [193.1, 368], [193.1, 373], [192.8, 378], [192.5, 383], [191.9, 388], [191.9, 393], [191.9, 398], [191.9, 403], [191.9, 408], [191.9, 413], [192.8, 418], [193.0, 423], [193.1, 428], [193.1, 433], [193.1, 438], [193.1, 443], [193.1, 448], [193.1, 453], [193.1, 458], [193.1, 463], [193.1, 468], [193.1, 473], [193.1, 478], [193.4, 483], [194, 488], [194, 493], [194, 498], [194, 503], [194, 508], [194, 513], [194.1, 518], [194.9, 523], [194.9, 528], [195.7, 533], [196.3, 538], [196.5, 543], [196.6, 548], [197.3, 553], [197.3, 558], [198.9, 563], [199.5, 568], [199.7, 573], [201.8, 578], [203.2, 583], [204.5, 588], [206.3, 593], [209.8, 598], [212.7, 603], [216.0, 608], [218.8, 613], [222.2, 618], [223.6, 623], [229.3, 628], [233.8, 633], [239.5, 638], [248.9, 643], [256.8, 645]];
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const title = document.querySelector('h1');
const hint = document.querySelector('p');
const nav = document.querySelector('nav');
const photo = new Image();
photo.onload = paint;
photo.src = 'tasse.jpg';
let mode = 'review', saved = reference, draft = [], compare = false;
let gesture = null;
let scale, left, top;

function path(points, color, width, dashed = false) {
  if (!points.length) return;
  ctx.beginPath();
  points.forEach(([x,y],i) => {
    if (i) ctx.lineTo(left+x*scale,top+y*scale);
    else ctx.moveTo(left+x*scale,top+y*scale);
  });
  ctx.strokeStyle=color; ctx.lineWidth=width; ctx.setLineDash(dashed ? [6,5] : []);
  ctx.stroke(); ctx.setLineDash([]);
}
function paint() {
  const w=canvas.clientWidth, h=canvas.clientHeight, ratio=devicePixelRatio;
  canvas.width=Math.round(w*ratio); canvas.height=Math.round(h*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  // Keep the entire photograph and space below the foot for the thumb.
  scale=Math.min(w/1040,Math.max(1,h-84)/840);
  left=(w-1040*scale)/2; top=(h-84-840*scale)/2;
  if(photo.naturalWidth) ctx.drawImage(photo,left,top,1040*scale,840*scale);
  const editing=mode==='draw'||mode==='points';
  const line=editing ? draft : saved;
  if(editing && (compare || !draft.length)) path(reference,'#403323',3,true);
  path(line,'#16453e',5); path(line,'#67ffdf',2.5);
  if(mode==='points') for(const [x,y] of draft){
    ctx.beginPath();ctx.arc(left+x*scale,top+y*scale,7,0,2*Math.PI);
    ctx.fillStyle='white';ctx.fill();ctx.strokeStyle='#174536';ctx.lineWidth=2;ctx.stroke();
  }
  if(gesture && mode==='draw'){
    const {x,y,offset}=gesture;
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+offset);
    ctx.setLineDash([3,5]);ctx.strokeStyle='#fff';ctx.stroke();ctx.setLineDash([]);
    ctx.beginPath();ctx.moveTo(x-12,y);ctx.lineTo(x+12,y);ctx.moveTo(x,y-12);ctx.lineTo(x,y+12);
    ctx.strokeStyle='#182820';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle='#ffde62';ctx.lineWidth=2;ctx.stroke();
  }
}
function enter(next){
  mode=next;gesture=null;compare=false;
  if(next==='draw'||next==='points')draft=[];
  update();paint();
}
function update(){
  nav.replaceChildren();
  function button(label,fn,primary=false,disabled=false){
    const b=document.createElement('button');b.textContent=label;b.onclick=fn;
    b.className=primary?'primary':'';b.disabled=disabled;nav.append(b);
  }
  const editing=mode==='draw'||mode==='points';
  title.textContent=({review:'Kontur prüfen',choose:'Kante korrigieren',draw:'Frei zeichnen',points:'Punkte setzen',done:'Kontur übernommen'})[mode];
  hint.textContent=({review:'Passt die markierte linke Kante vom Rand bis zum Fuß?',choose:'Für eine Gerade reichen zwei Punkte. Eine Wölbung kannst du nachziehen.',draw:'Setze den Daumen unterhalb des Randes auf. Ziehe das gelbe Kreuz bis zum Fuß.',points:'Tippe zuerst an den Rand, dann entlang der Kante bis zum Fuß.',done:'Deine gewählte Arbeitskante ist oben zu sehen.'})[mode];
  if(mode==='review'){button('Passt, weiter',()=>enter('done'),true);button('Kante korrigieren',()=>enter('choose'));}
  if(mode==='choose'){button('Frei zeichnen',()=>enter('draw'),true);button('Punkte setzen',()=>enter('points'));button('Zurück',()=>enter('review'));}
  if(editing){
    button('Übernehmen',()=>{saved=draft.slice();enter('review');},true,draft.length<2);
    button(compare?'Vergleich aus':'Vergleichen',()=>{compare=!compare;update();paint();},false,draft.length<2);
    if(mode==='points')button('Punkt zurück',()=>{draft.pop();update();paint();},false,!draft.length);
    button('Abbrechen',()=>enter('choose'));
  }
  if(mode==='done')button('Noch einmal prüfen',()=>enter('review'),true);
}
function position(e,offset){
  const r=canvas.getBoundingClientRect();
  return {x:e.clientX-r.left,y:e.clientY-r.top-offset};
}
function sample(e){
  Object.assign(gesture,position(e,gesture.offset));
  const x=(gesture.x-left)/scale,y=(gesture.y-top)/scale;
  if(x>=0&&x<=1040&&y>=0&&y<=840){
    const last=draft.at(-1);
    if(!last||Math.hypot(last[0]-x,last[1]-y)*scale>=1.5) draft.push([x,y]);
  }
  paint();
}
canvas.onpointerdown=e=>{
  if(gesture||!e.isPrimary||e.button!==0)return;
  if(mode==='points'){
    const {x,y}=position(e,0);
    if(x>=left&&x<=left+1040*scale&&y>=top&&y<=top+840*scale)
      draft.push([(x-left)/scale,(y-top)/scale]);
    update();paint();return;
  }
  if(mode!=='draw')return;
  gesture={id:e.pointerId,offset:e.pointerType==='touch'?84:0,previous:draft};
  draft=[];canvas.setPointerCapture(e.pointerId);sample(e);update();
};
canvas.onpointermove=e=>{if(gesture?.id===e.pointerId)sample(e);};
canvas.onpointerup=e=>{
  if(gesture?.id!==e.pointerId)return;
  sample(e);if(draft.length<2)draft=gesture.previous;
  gesture=null;update();paint();
};
canvas.onpointercancel=e=>{
  if(gesture?.id!==e.pointerId)return;
  draft=gesture.previous;gesture=null;update();paint();
};
new ResizeObserver(paint).observe(canvas);
enter('review');
