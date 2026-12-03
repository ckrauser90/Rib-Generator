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
    const stride = Math.max(1, Math.ceil(points.length / 120));
    const landmarks = points.flatMap(([x,y],index) =>
      index % stride === 0 || index === points.length-1 ? [[index,Math.round(x),Math.round(y)]] : []);
    const prompt = 'Prüfe die grüne Arbeitskante einer Töpferschablone anhand der sichtbaren Gefäßsilhouette. Die Tabelle enthält [Punktnummer,x,y] in Bildpixeln. Empfiehl eine Gerade zwischen zwei angegebenen Punktnummern nur für störende Ausschläge an einer sonst geraden Wand. Erhalte Lippen, Füße, Rillen und gewollte Wölbungen. Antworte kurz auf Deutsch. Gib maximal drei getrennte, aufsteigend sortierte Abschnitte an. Bei guter oder unklarer Kante lasse abschnitte leer. Punkte: '+JSON.stringify(landmarks);
    const schema = {
      type:'object',additionalProperties:false,required:['einschaetzung','abschnitte'],
      properties:{
        einschaetzung:{type:'string'},
        abschnitte:{type:'array',items:{type:'object',additionalProperties:false,
          required:['start','ende','grund'],properties:{start:{type:'integer'},ende:{type:'integer'},grund:{type:'string'}}}}
      }
    };
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),90000);
    let response, data;
    try {
      response = await fetch('https://openrouter.ai/api/v1/chat/completions',{
        method:'POST',redirect:'manual',signal:controller.signal,
        headers:{Authorization:'Bearer '+env.OPENROUTER_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({model:env.MODEL,modalities:['text'],max_tokens:700,provider:{require_parameters:true},
          response_format:{type:'json_schema',json_schema:{name:'konturpruefung',strict:true,schema}},
          messages:[{role:'user',content:[{type:'text',text:prompt},{type:'image_url',image_url:{url:image}}]}]})
      });
      data = await response.json().catch(()=>null);
    } catch {
      return reply({error:controller.signal.aborted ? 'Zeitlimit beim Warten auf OpenRouter erreicht.' : 'Der Worker konnte OpenRouter nicht erreichen.'},502);
    } finally { clearTimeout(timer); }

    const usage = {cost:Number.isFinite(data?.usage?.cost)?data.usage.cost:null,model:data?.model || env.MODEL};
    const providerError = data?.error || data?.choices?.[0]?.error;
    if (!response.ok || providerError) {
      const code = providerError?.code ?? response.status;
      const hint = ({401:'OpenRouter-API-Key prüfen.',402:'Guthaben oder Key-Limit prüfen.',
        403:'Zugriffsrechte des OpenRouter-Keys prüfen.',429:'Anfragelimit erreicht.'})[code]
        ?? 'Modellverfügbarkeit und Anbieterstatus bei OpenRouter prüfen.';
      return reply({error:'OpenRouter meldet '+code+'. '+hint,...usage},502);
    }
    const choice = data?.choices?.[0];
    if (choice?.finish_reason==='length') return reply({error:'Die Modellantwort erreichte das Ausgabelimit.',...usage},502);
    if (choice?.message?.refusal || choice?.finish_reason==='content_filter') return reply({error:'Der Modellanbieter hat die Bildprüfung abgelehnt.',...usage},502);
    let answer;
    try { answer=JSON.parse(choice?.message?.content); }
    catch { return reply({error:'OpenRouter lieferte keine lesbare JSON-Antwort.',...usage},502); }
    if(typeof answer?.einschaetzung!=='string'||!Array.isArray(answer.abschnitte)||answer.abschnitte.length>3)
      return reply({error:'Das Modell lieferte ein unerwartetes Antwortformat.',...usage},502);
    let last = -1;
    for(const entry of answer.abschnitte) {
      const {start,ende,grund}=entry || {};
      if(!Number.isInteger(start)||!Number.isInteger(ende)||start<0||start<last||ende>=points.length||ende-start<2||typeof grund!=='string')
        return reply({error:'Das Modell hat ungültige Kantenpunkte vorgeschlagen.',...usage},502);
      last=ende;
    }
    return reply({answer,...usage});
  }
};
