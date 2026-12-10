import './build.mjs';
import {createServer} from 'node:http';
import {openDemoDatabase} from './sqlite-adapter.mjs';
import {demoEntries} from './sample-data.mjs';
const {default:worker}=await import('../dist/server/index.js');
const {env,close}=openDemoDatabase();
const port=Number(process.env.PORT||8765);
if(!Number.isInteger(port)||port<1024||port>65535) throw new Error('PORT must be between 1024 and 65535');
const origin='http://127.0.0.1:'+port;
const identity={'oai-authenticated-user-id':'local-demo'};
const seed=await worker.fetch(new Request(origin+'/mcp',{method:'POST',headers:identity,body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'record',arguments:{entries:demoEntries()}}})}),env);
const seedPayload=await seed.json();
if(seedPayload.result?.isError||!seedPayload.result?.structuredContent?.entries) throw new Error('Failed to seed sample data');
const server=createServer(async(req,res)=>{
  try{
    if(req.headers.host!=='127.0.0.1:'+port || (req.headers.origin && req.headers.origin!==origin)){res.writeHead(403);res.end('Local demo only');return;}
    const chunks=[];let bytes=0;
    for await(const chunk of req){bytes+=chunk.length;if(bytes>65536){res.writeHead(413);res.end('Too large');return;}chunks.push(chunk);}
    const headers=new Headers();
    for(const [k,v] of Object.entries(req.headers)) if(v!==undefined) headers.set(k,Array.isArray(v)?v.join(','):v);
    // The local adapter supplies its own identity; never deploy this adapter publicly.
    headers.set('oai-authenticated-user-id','local-demo');
    const body=['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks);
    const url=new URL(req.url,origin);
    if(url.origin!==origin){res.writeHead(403);res.end();return;}
    const response=await worker.fetch(new Request(url,{method:req.method,headers,body}),env);
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500);res.end('Demo request failed');}
});
server.listen(port,'127.0.0.1',()=>console.log('Lotus Taskbox demo: '+origin+' (fictional data; reset on restart)'));
process.on('SIGINT',()=>server.close(()=>{close();process.exit(0);}));
