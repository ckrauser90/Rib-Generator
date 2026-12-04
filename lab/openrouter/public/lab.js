import {detect,relocateEndpoint} from './runtime/detect.js';

const byId = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const status = byId('status');
let photo, points = [], edges = null, side = "right", loading = false;
let imageRequest = 0;
let placing = null;
let editing = false, accepted = false, bends = [];
let originals = [];
const sections = () => edges?.[side].sections ?? [];
function closeEditor() {
  placing=null; editing=false; byId('editor').hidden=true;
}
function redrawProfile() {
  let index=0;
  points=edges[side].points.map(([x,y])=>{
    const parts=sections();
    if (!parts.length) return [x,y];
    while(index+1<parts.length && y>parts[index].to) index++;
    const part=parts[index];
    const t=Math.max(0,Math.min(1,(y-part.from)/(part.to-part.from)));
    return [Math.max(0,Math.min(canvas.width,x+4*t*(1-t)*(bends[index]-part.bend))),y];
  });
}
function guide() {
  byId('guide').textContent = placing ? (placing==='start'?'Tippe im Foto auf den gewünschten Start am Gefäßrand.':'Tippe im Foto auf das gewünschte Ende am Fuß.') : editing ? 'Blau markiert den gewählten Abschnitt.' :
    accepted ? 'Arbeitskante für diese Probe bestätigt.' :
    sections().some(s=>s.estimated) ? 'Blau gestrichelt zeigt den ergänzten Verlauf zum gesetzten Punkt.' :
    sections().some(s=>s.ambiguous) ? 'Im blau markierten Abschnitt passen Gerade und Bogen ähnlich gut.' :
    'Grün zeigt die vorgeschlagene Arbeitskante.';
}

function controls() {
  for(const name of ['start','end']){
    byId(name).disabled=loading || editing || points.length<3;
    byId(name).setAttribute('aria-pressed',String(placing===name));
  }
  byId('undoTip').hidden=!edges?.[side].prior || editing || loading || !!placing;
  byId('expert').disabled = loading || !sections().length || editing || !!placing;
  byId('accept').disabled = loading || !points.length || editing || accepted || !!placing;
  byId('side').disabled = loading || !edges;
}

function line(path, color, dashed = false) {
  if (!path.length) return;
  ctx.beginPath();
  path.forEach(([x,y], i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2,canvas.width / 280);
  ctx.setLineDash(dashed ? [8,5] : []);
  ctx.stroke(); ctx.setLineDash([]);
}

function paint() {
  if (!photo) return;
  ctx.drawImage(photo,0,0,canvas.width,canvas.height);
  line(points,'#008875');
  if (!accepted) {
    sections().forEach((part,i)=>{
      if (editing ? i===Number(byId('section').value) : (part.ambiguous || part.estimated)) {
        line(points.filter(p=>p[1]>=part.from && p[1]<=part.to),'#3765ad',!editing);
      }
    });
  }
  if(points.length>=2){
    for(const [name,p] of [['start',points[0]],['end',points.at(-1)]]){
      const size=canvas.width/Math.max(1,canvas.clientWidth);
      ctx.beginPath();ctx.arc(p[0],p[1],5*size,0,2*Math.PI);
      ctx.fillStyle=placing===name?'#ffbf45':'#008875';ctx.fill();
      ctx.strokeStyle='white';ctx.lineWidth=2*size;ctx.stroke();
      ctx.font='bold '+(13*size)+'px system-ui';ctx.textAlign=p[0]>canvas.width/2?'right':'left';
      const x=p[0]+(p[0]>canvas.width/2?-9:9)*size;
      const y=Math.min(canvas.height-2*size,Math.max(14*size,p[1]+4*size));
      const label=name==='start'?'Start':'Ende';
      ctx.strokeText(label,x,y);ctx.fillStyle='#15382b';ctx.fillText(label,x,y);
    }
  }
}
function resetResult() {
  status.textContent = ''; controls(); paint();
}
async function load(url) {
  const request = ++imageRequest;
  closeEditor(); accepted=false; loading = true; edges = null; photo = null; points = []; ctx.clearRect(0,0,canvas.width,canvas.height); resetResult();
  try {
    const img = new Image(); img.src = url; await img.decode();
    if (request !== imageRequest) return;
    const scale = Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
    canvas.width = Math.round(img.naturalWidth*scale); canvas.height = Math.round(img.naturalHeight*scale);
    photo = img;
    await recognize(request);
  } catch { if(request === imageRequest) status.textContent = 'Das Foto ließ sich nicht öffnen.'; }
  finally { if(request === imageRequest) { loading = false; controls(); } }
}
byId('example').onclick = () => { byId('upload').value=''; load('tasse.jpg'); };
byId('upload').onchange = async event => {
  const file = event.target.files[0]; if (!file) return;
  const url = URL.createObjectURL(file);
  try { await load(url); } finally { URL.revokeObjectURL(url); }
};
function selectSide() {
  closeEditor(); accepted=false;
  bends = edges[side].edits?.slice() ?? sections().map(part=>part.bend);
  redrawProfile(); guide(); resetResult();
}
function selectSection() {
  const index=Number(byId('section').value);
  const part=sections()[index];
  const extent=Math.max(4,(part.to-part.from)*0.4,Math.abs(part.arc),Math.abs(bends[index]));
  const slider=byId('bend');
  slider.min=-extent; slider.max=extent; slider.value=bends[index]; paint();
}
byId('expert').onclick=()=>{
  editing=true; accepted=false; originals=bends.slice();
  const select=byId('section'); select.replaceChildren();
  sections().forEach((s,i)=>select.add(new Option('Abschnitt '+(i+1)+' · '+(s.bend?'Bogen':'Gerade'),String(i))));
  select.selectedIndex=Math.max(0,sections().findIndex(s=>s.ambiguous));
  byId('editor').hidden=false; selectSection(); guide(); resetResult();
};
byId('section').onchange=selectSection;
function setBend(value) {
  bends[Number(byId('section').value)]=value;
  byId('bend').value=value; redrawProfile(); paint();
}
byId('bend').oninput=e=>setBend(Number(e.target.value));
byId('straight').onclick=()=>setBend(0);
byId('auto').onclick=()=>setBend(sections()[Number(byId('section').value)].bend);
byId('cancel').onclick=()=>{bends=originals; redrawProfile(); closeEditor(); guide(); resetResult();};
byId('apply').onclick=()=>{edges[side].edits=bends.slice(); closeEditor(); guide(); resetResult();};
byId('accept').onclick=()=>{accepted=true; guide(); controls(); paint();};
async function recognize(request, seed) {
  loading = true; points = []; edges = null; resetResult();
  byId('guide').textContent = 'Gefäßkontur wird erkannt …';
  // Snapshot before inference so a newly selected photo cannot change this input.
  const raster = document.createElement('canvas');
  raster.width = canvas.width; raster.height = canvas.height;
  raster.getContext('2d').drawImage(photo,0,0,raster.width,raster.height);
  try {
    const found = await detect(raster,seed);
    if(request !== imageRequest) return;
    if(found[found.side].points.length < 3) throw new Error('Keine durchgehende Gefäßkante gefunden.');
    edges = found; side = found.side; selectSide();
  } catch(error) {
    if(request === imageRequest) {
      byId('guide').textContent = 'Tippe mitten ins Gefäß, um die Erkennung erneut zu starten.';
      status.textContent = 'Konturerkennung: '+error.message;
    }
  } finally { if(request === imageRequest) { loading=false; controls(); } }
}
canvas.onclick = e => {
  if (!photo || loading || editing) return;
  const box=canvas.getBoundingClientRect();
  const x=Math.max(0,Math.min(canvas.width-1,(e.clientX-box.left)*canvas.width/box.width));
  const y=Math.max(0,Math.min(canvas.height-1,(e.clientY-box.top)*canvas.height/box.height));
  if(placing){
    ctx.drawImage(photo,0,0,canvas.width,canvas.height);
    try {
      const current=edges[side];
      const parts=sections().map((part,i)=>({...part,bend:bends[i]}));
      const next=relocateEndpoint(ctx.getImageData(0,0,canvas.width,canvas.height),points,parts,side,placing,[x,y]);
      const {prior,...snapshot}=current;
      edges[side]={...next,prior:snapshot};
      selectSide();
    } catch(error){status.textContent=error.message;paint();}
    return;
  }
  recognize(++imageRequest,{x,y});
};
byId('side').onclick = () => { side = side==='left'?'right':'left'; selectSide(); };
load('tasse.jpg');

for(const name of ['start','end']) byId(name).onclick=()=>{
  placing=placing===name?null:name; guide();resetResult();
};
byId('undoTip').onclick=()=>{edges[side]=edges[side].prior;selectSide();};
