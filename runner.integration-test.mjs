import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const root=`/tmp/codecheck-runner-integration-${process.pid}`;
const socketPath=`${root}/docker.sock`;
const runnerPort=38178;
const runnerUrl=`http://127.0.0.1:${runnerPort}`;
const sharedKey=`runner-fake-${process.pid}`;
const calls=[];
let submittedCode='',submittedNotebook=null,hanging=false,killed=false;
await mkdir(root,{recursive:true});
function tarEntry(archive,wanted){let offset=0;while(offset+512<=archive.length){const header=archive.subarray(offset,offset+512);if(header.every(byte=>byte===0))return null;const name=header.subarray(0,100).toString('utf8').replace(/\0.*$/s,''),size=parseInt(header.subarray(124,136).toString('ascii').replace(/\0.*$/s,'').trim(),8)||0,start=offset+512;if(name===wanted)return archive.subarray(start,start+size);offset=start+Math.ceil(size/512)*512}return null}

const docker=http.createServer(async(req,res)=>{
  const chunks=[];for await(const chunk of req)chunks.push(chunk);const body=Buffer.concat(chunks);calls.push({method:req.method,url:req.url,headers:req.headers,body});
  res.setHeader('content-type','application/json');
  if(req.url.startsWith('/v1.43/version')){res.end(JSON.stringify({ApiVersion:'1.43'}));return}
  if(req.url.includes('/images/')&&req.url.endsWith('/json')){res.end(JSON.stringify({Id:'sha256:fake'}));return}
  if(req.method==='POST'&&req.url.endsWith('/containers/create')){res.writeHead(201);res.end(JSON.stringify({Id:'fake-container'}));return}
  if(req.method==='PUT'&&req.url.includes('/archive')){submittedCode=body.toString();const entry=tarEntry(body,'submission.json');submittedNotebook=entry?JSON.parse(entry.toString('utf8')):null;res.end(JSON.stringify({Path:'/tmp'}));return}
  if(req.method==='POST'&&req.url.endsWith('/start')){hanging=submittedNotebook?.cells?.some(cell=>cell.code.includes('while True'))||false;killed=false;res.writeHead(204);res.end();return}
  if(req.method==='GET'&&req.url.endsWith('/json')&&req.url.includes('/containers/')){res.end(JSON.stringify({State:{Running:hanging&&!killed,ExitCode:killed?137:0}}));return}
  if(req.method==='POST'&&req.url.includes('/kill?')){killed=true;res.writeHead(204);res.end();return}
  if(req.method==='GET'&&req.url.includes('/logs?')){const payload=`__CODECHECK_NOTEBOOK_RESULT__:${Buffer.from(JSON.stringify({cells:(submittedNotebook?.cells||[]).map((cell,index)=>({id:cell.id,stdout:index===0?'':index===1?'12\n':'',stderr:'',error:'',status:'ok'}))})).toString('base64url')}`,text=Buffer.from(hanging?'':payload),frame=Buffer.alloc(8+text.length);frame[0]=1;frame.writeUInt32BE(text.length,4);text.copy(frame,8);res.setHeader('content-type','application/vnd.docker.raw-stream');res.end(frame);return}
  if(req.method==='DELETE'&&req.url.includes('/containers/')){res.writeHead(204);res.end();return}
  res.writeHead(404);res.end(JSON.stringify({message:`unexpected fake docker route ${req.method} ${req.url}`}));
});

let runner;
try{
  docker.listen(socketPath);
  await once(docker,'listening');
  runner=spawn(process.execPath,['runner.js'],{cwd:process.cwd(),env:{...process.env,RUNNER_HOST:'127.0.0.1',RUNNER_PORT:String(runnerPort),RUNNER_SHARED_KEY:sharedKey,DOCKER_SOCKET_PATH:socketPath},stdio:'ignore'});
  let ready=false;for(let index=0;index<80;index++){if(runner.exitCode!==null)throw new Error('Runner exited before readiness');try{if((await fetch(`${runnerUrl}/health`)).ok){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,100))}assert.equal(ready,true,'runner health');
  const health=await(await fetch(`${runnerUrl}/health`)).json();assert.equal(health.ok,true);assert.equal(health.sandbox,'docker-no-network');
  const unauthorized=await fetch(`${runnerUrl}/execute`,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer wrong-key'},body:JSON.stringify({code:'print(1)'})});assert.equal(unauthorized.status,401);
  const response=await fetch(`${runnerUrl}/execute`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${sharedKey}`},body:JSON.stringify({cells:[{id:'cell-a',code:'n = int(input())'},{id:'cell-b',code:'print(n * 2)'}],input:'6'})});assert.equal(response.status,200);const result=await response.json();assert.equal(result.status,'ok');assert.equal(result.cells?.length,2,JSON.stringify(result));assert.equal(result.cells[1].stdout,'12\n');assert.equal(submittedNotebook.cells.length,2,'sequential notebook cells are bundled together');
  const create=JSON.parse(calls.find(call=>call.method==='POST'&&call.url.endsWith('/containers/create')).body.toString());assert.equal(create.User,'65534:65534');assert.equal(create.HostConfig.NetworkMode,'none');assert.equal(create.HostConfig.ReadonlyRootfs,true);assert.equal(create.HostConfig.Memory,134217728);assert.equal(create.HostConfig.PidsLimit,32);assert.ok(create.HostConfig.CapDrop.includes('ALL'));
  const archive=calls.find(call=>call.method==='PUT'&&call.url.includes('/archive'));assert.ok(archive);const notebookEntry=tarEntry(archive.body,'submission.json');assert.ok(notebookEntry);const savedNotebook=JSON.parse(notebookEntry.toString());assert.equal(savedNotebook.cells.length,2);assert.equal(savedNotebook.input,'6');
  assert.ok(calls.some(call=>call.method==='DELETE'&&call.url.includes('/containers/fake-container')),'container cleanup');
  const started=Date.now(),timeoutResponse=await fetch(`${runnerUrl}/execute`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${sharedKey}`},body:JSON.stringify({cells:[{id:'cell-loop',code:'while True:\n    pass'}],input:''})}),timeoutResult=await timeoutResponse.json();assert.equal(timeoutResult.status,'timeout');assert.ok(Date.now()-started>=4900);assert.ok(calls.some(call=>call.method==='POST'&&call.url.includes('/kill?signal=KILL')),'timeout kills the container');
  process.stdout.write('Runner 가짜 Docker 통합 검증 통과: HMAC, 격리 설정, 순차 Notebook 셀·출력, 5초 강제 중지, 컨테이너 삭제\n');
}finally{
  if(runner?.exitCode===null){runner.kill('SIGTERM');await once(runner,'exit')}
  await new Promise(resolve=>docker.close(resolve));await rm(root,{recursive:true,force:true});
}
