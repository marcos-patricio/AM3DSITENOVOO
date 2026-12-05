// Internal test routing only. No variable upstreams, CONNECT, host ports or logging of tokens.
import http from 'node:http';
const routes=[['/auth/v1/','auth',9999],['/rest/v1/','rest',3000],['/storage/v1/','storage',5000]];
http.createServer({maxHeaderSize:32768},(request,response)=>{
 const route=routes.find(([prefix])=>request.url.startsWith(prefix));
 if(!route||!['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'].includes(request.method))return response.writeHead(404).end();
 const[prefix,hostname,port]=route;
 const upstream=http.request({hostname,port,path:'/'+request.url.slice(prefix.length),method:request.method,headers:request.headers},result=>{
  response.writeHead(result.statusCode,result.headers);result.pipe(response);
 });
 upstream.on('error',()=>{if(!response.headersSent)response.writeHead(502);response.end();});
 upstream.setTimeout(25000,()=>upstream.destroy());
 request.on('aborted',()=>upstream.destroy());
 let size=0;
 request.on('data',chunk=>{size+=chunk.length;if(size>11*1024*1024){upstream.destroy();if(!response.headersSent)response.writeHead(413);response.end();}});
 request.pipe(upstream);
}).listen(8000,'0.0.0.0');
