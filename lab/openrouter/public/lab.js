import {detect} from './runtime/detect.js';

const byId = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const status = byId('status');
let photo, points = [], proposals = [], edges = null, side = "right", loading = false;
let imageRequest = 0;

function controls() {
  byId('run').disabled = loading || !photo || points.length < 2 || !byId('key').value.trim();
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
  loading = true; edges = null; photo = null; points = []; ctx.clearRect(0,0,canvas.width,canvas.height); resetResult();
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
  points = edges[side];
  byId('guide').textContent = 'Grün zeigt die erkannte Arbeitskante. Tippe ins Gefäß, um die Erkennung dort neu zu starten.';
  resetResult();
}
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
    if(found[found.side].length < 3) throw new Error('Keine durchgehende Gefäßkante gefunden.');
    edges = found; side = found.side; selectSide();
  } catch(error) {
    if(request === imageRequest) {
      byId('guide').textContent = 'Tippe mitten ins Gefäß, um die Erkennung erneut zu starten.';
      status.textContent = 'Konturerkennung: '+error.message;
    }
  } finally { if(request === imageRequest) { loading=false; controls(); } }
}
canvas.onclick = e => {
  if (!photo || loading || byId('controls').disabled) return;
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
  const image = canvas.toDataURL('image/jpeg',0.85);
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
