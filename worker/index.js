// This Worker is designed for an owner-only ChatGPT Site.
// The verified identity header must be inserted by the hosting gateway, never trusted from a public client.
const secure = {
  'Cache-Control':'private, no-store',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
};
const dateFields = ['confirmed_date','suggested_date'];
const json=(data,status=200)=>Response.json(data,{status,headers:secure});
function calendarDate(value) {
  if (value===null) return true;
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed=new Date(value+'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===value;
}
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    const path=url.pathname;
    const signedIn=Boolean(request.headers.get('oai-authenticated-user-id'));
    try {
      if(path==='/mcp' && request.method==='POST') return await cloudMcp(request,env,signedIn);
      if(!signedIn) return json({error:'sign_in_required'},401);
      if(path==='/api/tasks' && request.method==='POST'){
        if(request.headers.get('Origin')!==url.origin || request.headers.get('Content-Type')?.split(';')[0]!=='application/json'){
          return json({error:'invalid_origin_or_content_type'},403);
        }
        const input=await cloudRequestBody(request,32768);
        return json(await cloudRecord(env,input?.entries));
      }
      if(request.method!=='GET') return json({error:'method_not_allowed'},405);
      if(path==='/api/tasks'){
        const primary=await readPrimary(env);
        if(!primary) return json({items:[],ready:false,coordinates_ready:false});
        return json({items:primary.entries.filter(item=>item.kind==='task'&&liveStatuses.includes(item.status)),ready:true,coordinates_ready:true});
      }
      if(path==='/board.js') return new Response(boardJs,{headers:{...secure,'Content-Type':'text/javascript; charset=utf-8'}});
      if(path==='/') return new Response(boardHtml,{headers:{...secure,'Content-Type':'text/html; charset=utf-8'}});
      return json({error:'not_found'},404);
    } catch(error) {
      if(error instanceof TaskboxError) return json({error:error.message},error.status);
      console.error('Taskbox request failed',path,error?.name||'Unknown');
      return json({error:'unavailable'},503);
    }
  }
};
