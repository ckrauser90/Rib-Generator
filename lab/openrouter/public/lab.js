import {detect} from './runtime/detect.js';

const byId = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const status = byId('status');
let photo, points = [], proposals = [], edges = null, side = "right", loading = false;
let imageRequest = 0;
let editing = false, accepted = false, bends = [];
let originals = [];
const sections = () => edges?.[side].sections ?? [];
function closeEditor() {
  editing=false; byId('editor').hidden=true;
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
  byId('guide').textContent = editing ? 'Blau markiert den gewählten Abschnitt.' :
    accepted ? 'Arbeitskante für diese Probe bestätigt.' :
    sections().some(s=>s.ambiguous) ? 'Im blau markierten Abschnitt passen Gerade und Bogen ähnlich gut.' :
    'Grün zeigt die vorgeschlagene Arbeitskante.';
}

function controls() {
  byId('expert').disabled = loading || !sections().length || editing || byId('controls').disabled;
  byId('accept').disabled = loading || !points.length || editing || accepted || byId('controls').disabled;
  byId('run').disabled = editing || loading || !photo || points.length < 2 || !byId('key').value.trim();
  byId('side').disabled = loading || !edges;
  byId('overlay').disabled = !proposals.length;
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

function paint(showSuggestions = true) {
  if (!photo) return;
  ctx.drawImage(photo,0,0,canvas.width,canvas.height);
  line(points,'#008875');
  if (showSuggestions && !accepted) {
    sections().forEach((part,i)=>{
      if (editing ? i===Number(byId('section').value) : part.ambiguous) {
        line(points.filter(p=>p[1]>=part.from && p[1]<=part.to),'#3765ad',!editing);
      }
    });
  }
  if (points.length === 1) {
    ctx.fillStyle = '#008875'; ctx.beginPath(); ctx.arc(...points[0],4,0,2*Math.PI); ctx.fill();
  }
  if (showSuggestions && byId('overlay').checked) {
    for (const {start,end} of proposals) line([points[start],points[end]],'#ffba32',true);
  }
}
function resetResult() {
  proposals = []; byId('cost').textContent=''; status.textContent = ''; byId('notes').replaceChildren(); controls(); paint();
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
  if (!photo || loading || editing || byId('controls').disabled) return;
  const box=canvas.getBoundingClientRect();
  recognize(++imageRequest,{x:(e.clientX-box.left)*canvas.width/box.width,y:(e.clientY-box.top)*canvas.height/box.height});
};
byId('side').onclick = () => { side = side==='left'?'right':'left'; selectSide(); };
byId('key').oninput = controls;
byId('overlay').onchange = () => paint();

byId('run').onclick = async () => {
  if (byId('run').disabled || byId('controls').disabled) return;
  byId('controls').disabled = true;
  resetResult(); byId('cost').textContent=''; status.textContent='Modell prüft die Kante …';
  paint(false);
  const image = canvas.toDataURL('image/jpeg',0.85);
  paint();
  try {
    const response = await fetch('/api/check', {
      method:'POST', credentials:'omit', redirect:'error', signal:AbortSignal.timeout(100000),
      headers:{'Authorization':'Bearer '+byId('key').value.trim(),'Content-Type':'application/json'},
      body:JSON.stringify({points,image})
    });
    const data = await response.json();
    if (Number.isFinite(data.cost)) {
      byId('cost').textContent = 'Dieser Aufruf: ' + new Intl.NumberFormat('de-DE', {
        style:'currency',currency:'USD',maximumSignificantDigits:5
      }).format(data.cost) + ' · ' + data.model;
    } else {
      byId('cost').textContent = 'Für diesen Aufruf liegt keine Kostenangabe vor.';
    }
    if (!response.ok) throw new Error(data.error || 'Der Testworker meldet HTTP '+response.status+'.');
    const answer = data.answer;
    let last = -1;
    proposals = answer.abschnitte.map(({start,ende,grund})=>{
      if(!Number.isInteger(start)||!Number.isInteger(ende)||start<0||start<last||ende>=points.length||ende-start<2||typeof grund!=='string')
        throw new Error('Das Modell hat ungültige Kantenpunkte vorgeschlagen.');
      last = ende; return {start,end:ende,grund};
    });
    status.textContent = answer.einschaetzung + (proposals.length ? ' Gelb gestrichelt zeigt die vorgeschlagene Gerade.' : ' Keine Änderung vorgeschlagen.');
    for(const {grund} of proposals){ const li=document.createElement('li'); li.textContent=grund; byId('notes').append(li); }
    byId('overlay').checked=true; paint();
  } catch(error) {
    status.textContent = error instanceof SyntaxError ? 'Die Modellantwort war kein lesbares JSON.' :
      error.name==='TimeoutError' ? 'OpenRouter hat innerhalb von 90 Sekunden nicht geantwortet.' : error.message;
  } finally { byId('controls').disabled = false; controls(); }
};
load('tasse.jpg');
