import {reference} from './reference.js';

const byId = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const status = byId('status');
let photo, points = [], proposals = [], editable = false, loading = false;
let imageRequest = 0;

function controls() {
  byId('run').disabled = loading || !photo || points.length < 2 || !byId('key').value.trim();
  byId('undo').disabled = !editable || !points.length;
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
  proposals = []; status.textContent = ''; byId('notes').replaceChildren(); controls(); paint();
}
async function load(url, example) {
  const request = ++imageRequest;
  loading = true; photo = null; points = []; ctx.clearRect(0,0,canvas.width,canvas.height); resetResult();
  try {
    const img = new Image(); img.src = url; await img.decode();
    if (request !== imageRequest) return;
    const scale = Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
    canvas.width = Math.round(img.naturalWidth*scale); canvas.height = Math.round(img.naturalHeight*scale);
    photo = img; editable = !example; points = example ? reference.map(([x,y])=>[x*scale,y*scale]) : [];
    byId('guide').textContent = example ? 'Grün zeigt die vorbereitete Referenzkante der Beispieltasse.' :
      'Tippe die zu prüfende Kante von oben nach unten an. Markiere auch die Unebenheit und beide angrenzenden Abschnitte.';
    paint();
  } catch { if(request === imageRequest) status.textContent = 'Das Foto ließ sich nicht öffnen.'; }
  finally { if(request === imageRequest) { loading = false; controls(); } }
}
byId('example').onclick = () => { byId('upload').value=''; load('tasse.jpg', true); };
byId('upload').onchange = async event => {
  const file = event.target.files[0]; if (!file) return;
  const url = URL.createObjectURL(file);
  try { await load(url,false); } finally { URL.revokeObjectURL(url); }
};
canvas.onclick = e => {
  if (!editable || loading || !photo || byId('controls').disabled) return;
  const box = canvas.getBoundingClientRect();
  const x = Math.round((e.clientX-box.left)*canvas.width/box.width);
  const y = Math.round((e.clientY-box.top)*canvas.height/box.height);
  if (points.length && y <= points.at(-1)[1]) { status.textContent='Setze den nächsten Punkt weiter unten.'; return; }
  points.push([x,y]); resetResult();
};
byId('undo').onclick = () => { points.pop(); resetResult(); };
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
load('tasse.jpg',true);
