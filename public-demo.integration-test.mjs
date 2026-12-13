import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const port=38180,dataDir=`/tmp/codecheck-public-demo-${process.pid}`,base=`http://127.0.0.1:${port}`,env={...process.env,PORT:String(port),DATA_DIR:dataDir,TEACHER_ACCESS_CODE:'public-test-teacher',DATA_ENCRYPTION_KEY:'public-test-encryption-only-key-at-least-32-characters'};let child;
async function start(){child=spawn(process.execPath,['server.js'],{cwd:process.cwd(),env,stdio:'ignore'});for(let attempt=0;attempt<80;attempt++){if(child.exitCode!==null)throw new Error('temporary app process exited');try{if((await fetch(`${base}/api/health`)).ok)return}catch{}await new Promise(resolve=>setTimeout(resolve,100))}throw new Error('app health timeout')}
async function stop(){if(child?.exitCode===null){child.kill('SIGTERM');await once(child,'exit')}}
async function request(path,{method='GET',body,token}={}){const headers={'content-type':'application/json'};if(token)headers.authorization=`Bearer ${token}`;const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});return{status:response.status,data:await response.json().catch(()=>({}))}}
try{
 await start();const page=await fetch(`${base}/?test=1`);assert.equal(page.status,200);const html=await page.text();assert.ok(html.includes('가상 테스트 평가 바로 체험하기'));
 const info=await request('/api/demo/test-info');assert.equal(info.status,200);assert.equal(info.data.publicDemo,true);assert.equal(info.data.assessment.code,'PY26-TEST01');assert.equal(info.data.student.name,'가상학생');assert.match(info.data.student.accessPin,/^\d{6}$/);
 const missingPin=await request('/api/student/join',{method:'POST',body:{code:info.data.assessment.code,studentNo:info.data.student.studentNo,name:info.data.student.name,noticeConfirmed:true}});assert.equal(missingPin.status,403);
 const joined=await request('/api/student/join',{method:'POST',body:{code:info.data.assessment.code,studentNo:info.data.student.studentNo,name:info.data.student.name,accessPin:info.data.student.accessPin,noticeConfirmed:true}});assert.equal(joined.status,200);assert.equal(Object.hasOwn(joined.data.assessment,'prompt'),false);assert.equal(Object.hasOwn(joined.data,'rubric'),false);
 const rejoin=await request('/api/student/join',{method:'POST',body:{code:info.data.assessment.code,studentNo:info.data.student.studentNo,name:info.data.student.name,accessPin:info.data.student.accessPin,noticeConfirmed:true}});assert.equal(rejoin.status,200,'public demo account can re-enter for repeated testing');
 const attempts=await request(`/api/teacher/assessments/${info.data.assessment.id}/status`,{method:'PATCH',body:{status:'종료'}});assert.equal(attempts.status,401,'teacher operations remain protected');
 process.stdout.write('공개 테스트 평가 통과: URL, 가상 자격 정보, PIN 검증, 응시 세션 및 재테스트\n');
}finally{await stop();await rm(dataDir,{recursive:true,force:true})}
