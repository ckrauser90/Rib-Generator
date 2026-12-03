const reply = (data,status=200) => Response.json(data,{
  status, headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});

export default {
  async fetch(request,env) {
    if (new URL(request.url).pathname !== '/api/check') return env.ASSETS.fetch(request);
    if (request.method !== 'POST') return reply({error:'POST erforderlich.'},405);
    if (!env.TEST_PASSWORD || !env.OPENROUTER_API_KEY) return reply({error:'Dem Testworker fehlen die Secrets.'},503);
    if (request.headers.get('Authorization') !== 'Bearer '+env.TEST_PASSWORD) return reply({error:'Testpasswort ungültig.'},401);
    if (Number(request.headers.get('Content-Length'))>3000000) return reply({error:'Foto zu groß.'},413);
    let input;
    try { input = await request.json(); } catch { return reply({error:'Ungültige Eingabe.'},400); }
    const {points,image}=input || {};
    if (typeof image!=='string' || image.length>2900000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(image) ||
      !Array.isArray(points) || points.length<2 || points.length>1500 ||
      !points.every((p,i)=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1200)&&(!i||p[1]>points[i-1][1]))) {
      return reply({error:'Foto oder Kantenpunkte ungültig.'},400);
    }
const prompt = 'Prüfe die grüne Arbeitskante einer Töpferschablone anhand der sichtbaren Gefäßsilhouette. Die Punkte [x,y] in Bildpixeln sind von oben nach unten mit Index ab 0 nummeriert. Empfiehl eine Gerade zwischen zwei vorhandenen Punkten nur für klar störende kleine Ausschläge an einer sonst geraden Wand. Erhalte Lippen, Füße, Rillen und gewollte Wölbungen. Bei unklarer Form erkläre die Unsicherheit und lasse den Abschnitt unverändert. Antworte nur als JSON: {"einschaetzung":"kurz auf Deutsch","abschnitte":[{"start":2,"ende":6,"grund":"Begründung"}]}. Höchstens drei getrennte, aufsteigend sortierte Abschnitte, bei guter Kante eine leere Liste. Punkte: '+JSON.stringify(points);
    let usage;
    try {
      const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
        headers:{Authorization:'Bearer '+env.OPENROUTER_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({model:env.MODEL,max_tokens:700,messages:[{role:'user',content:[
          {type:'text',text:prompt},{type:'image_url',image_url:{url:image}}
        ]}]})
      });
      if (!upstream.ok) return reply({error:'OpenRouter meldet HTTP '+upstream.status+'. Bitte Modell, Guthaben und API-Key im Testworker prüfen.'},502);
      const data = await upstream.json();
      usage = {cost:Number.isFinite(data.usage?.cost)?data.usage.cost:null,model:data.model || env.MODEL};
      const raw = data.choices?.[0]?.message?.content;
      if(typeof raw!=='string') throw new Error();
      const answer = JSON.parse(raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,''));
      if(typeof answer.einschaetzung!=='string'||!Array.isArray(answer.abschnitte)||answer.abschnitte.length>3) throw new Error();
      let last = -1;
      for(const entry of answer.abschnitte) {
        const {start,ende,grund}=entry;
        if(!Number.isInteger(start)||!Number.isInteger(ende)||start<0||start<last||ende>=points.length||ende-start<2||typeof grund!=='string') throw new Error();
        last=ende;
      }
      return reply({answer,...usage});
    } catch {
      return reply({error:'Der Modellaufruf lieferte keinen auswertbaren Vorschlag.',...usage},502);
    }
  }
};
