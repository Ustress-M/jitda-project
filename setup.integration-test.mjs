import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import assert from 'node:assert/strict';

const port=38211,dataDir=`/tmp/codecheck-setup-test-${process.pid}`,base=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['server.js'],{cwd:process.cwd(),env:{PATH:process.env.PATH,PORT:String(port),HOST:'127.0.0.1',DATA_DIR:dataDir},stdio:'ignore'});
async function wait(){for(let i=0;i<80;i++){if(child.exitCode!==null)throw new Error('setup-mode server exited');try{const response=await fetch(`${base}/api/health`);if(response.ok)return}catch{}await new Promise(resolve=>setTimeout(resolve,100))}throw new Error('setup-mode server did not start')}
try{
  await wait();
  const page=await fetch(base);assert.equal(page.status,200);assert.match(await page.text(),/서버 최초 설정 점검/,'setup checklist is available without configuration');
  const health=await(await fetch(`${base}/api/health`)).json();assert.equal(health.setupRequired,true);assert.equal(Object.hasOwn(health,'teacherAccessCode'),false,'health never exposes credential values');
  const status=await(await fetch(`${base}/api/setup/status`)).json();assert.equal(status.ready,false);assert.equal(status.teacherAccessCode.configured,false);assert.equal(status.encryptionKey.configured,false);assert.equal(typeof status.storage.writable,'boolean');assert.equal(JSON.stringify(status).includes('DATA_ENCRYPTION_KEY='),false);
  const login=await fetch(`${base}/api/auth/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({code:'not-a-secret'})});assert.equal(login.status,503,'teacher login is safely blocked until setup is complete');
  const student=await fetch(`${base}/api/student/join`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({})});assert.equal(student.status,503,'student APIs remain closed until setup is complete');
  process.stdout.write('최초 설정 통합 점검 통과: 필수 설정 누락 안내, 비밀값 비노출, 기능 API 차단, 웹 설정 화면 유지\n');
}finally{if(child.exitCode===null){child.kill('SIGTERM');await once(child,'exit')}await rm(dataDir,{recursive:true,force:true})}
