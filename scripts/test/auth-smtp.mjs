import {createServer as createTcpServer} from 'node:net';
import {createServer as createHttpServer} from 'node:http';

/** Actual SMTP protocol sink. It never forwards mail and accepts only reserved test addresses. */
export async function startMailCapture({smtpPort=1025,httpPort=8025}={}) {
  const messages=[];let sequence=0,rejectData=false;
  const smtp=createTcpServer(socket=>{
    let buffer='',data=false,lines=[],recipients=[];
    socket.setEncoding('utf8');socket.write('220 localhost isolated test mail sink\r\n');
    socket.on('data',chunk=>{
      buffer+=chunk;
      while(buffer.includes('\r\n')) {
        const index=buffer.indexOf('\r\n'),line=buffer.slice(0,index);buffer=buffer.slice(index+2);
        if(data) {
          if(line==='.') {
            if(!rejectData)messages.push({id:++sequence,recipients:[...recipients],raw:lines.join('\r\n')});
            data=false;lines=[];socket.write(rejectData?'451 deliberately unavailable isolated test SMTP\r\n':'250 accepted into isolated memory\r\n');
          }
          else lines.push(line.startsWith('..')?line.slice(1):line);
          continue;
        }
        const command=line.split(' ',1)[0].toUpperCase();
        if(command==='EHLO'||command==='HELO') socket.write('250-localhost\r\n250 8BITMIME\r\n');
        else if(command==='MAIL') {recipients=[];socket.write('250 sender accepted\r\n');}
        else if(command==='RCPT') {
          const address=line.match(/<([^>]+)>/)?.[1]??'';
          if(!address.toLowerCase().endsWith('@example.test'))socket.write('550 only reserved example.test recipients are permitted\r\n');
          else {recipients.push(address);socket.write('250 recipient accepted\r\n');}
        } else if(command==='DATA'&&recipients.length) {data=true;socket.write('354 finish with a dot\r\n');}
        else if(command==='QUIT') {socket.end('221 closing\r\n');}
        else if(command==='RSET') {data=false;lines=[];recipients=[];socket.write('250 reset\r\n');}
        else if(command==='NOOP') socket.write('250 ok\r\n');
        else socket.write('502 unsupported\r\n');
      }
    });
    socket.on('error',()=>{});
  });
  const http=createHttpServer(async(req,res)=>{
    if(req.url==='/messages'&&req.method==='GET') {res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(messages));}
    else if(req.url==='/messages'&&req.method==='DELETE') {messages.length=0;res.writeHead(204);res.end();}
    else if(req.url==='/fault'&&req.method==='POST') {
      try {const chunks=[];for await(const chunk of req)chunks.push(chunk);const input=JSON.parse(Buffer.concat(chunks).toString());if(typeof input.rejectData!=='boolean')throw new Error('Invalid fault');rejectData=input.rejectData;res.writeHead(204);res.end();}
      catch{res.writeHead(400);res.end();}
    }
    else {res.writeHead(404);res.end();}
  });
  await new Promise((resolve,reject)=>{smtp.once('error',reject);smtp.listen(smtpPort,'127.0.0.1',resolve);});
  try {await new Promise((resolve,reject)=>{http.once('error',reject);http.listen(httpPort,'127.0.0.1',resolve);});}
  catch(error){await new Promise(resolve=>smtp.close(resolve));throw error;}
  return {messages,async stop(){await Promise.all([new Promise(resolve=>smtp.close(resolve)),new Promise(resolve=>http.close(resolve))]);}};
}
