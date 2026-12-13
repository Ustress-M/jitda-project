import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import assert from 'node:assert/strict';

const appPort=38201,dataDir=`/tmp/codecheck-server-test-${process.pid}`,runnerKey=`temporary-runner-${process.pid}`;
const appUrl=`http://127.0.0.1:${appPort}`;
let cookie='',runnerCalls=0,runnerCode='',runnerCells=[];
const fakeRunner=http.createServer(async(req,res)=>{
  const auth=req.headers.authorization||'';if(auth!==`Bearer ${runnerKey}`){res.writeHead(401);res.end('{}');return}
  let body='';for await(const chunk of req)body+=chunk;const parsed=JSON.parse(body);runnerCalls++;runnerCode=parsed.code;runnerCells=parsed.cells||[];
  const cells=runnerCells.map((cell,index)=>({id:cell.id,stdout:index===runnerCells.length-1?'12\n':'',stderr:'',error:'',status:'ok'}));
  res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({status:'완료',output:'12\n',cells,error:'',exitCode:0,savedAt:new Date().toISOString()}));
});
let appProcess;
async function api(path,{method='GET',body,token,auth=true}={}){const headers={'content-type':'application/json'};if(cookie&&auth)headers.cookie=cookie;if(token)headers.authorization=`Bearer ${token}`;const response=await fetch(`${appUrl}${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});return{status:response.status,data:await response.json().catch(()=>({})),headers:response.headers}}
async function wait(url,child){for(let i=0;i<80;i++){if(child?.exitCode!==null&&child?.exitCode!==undefined)throw new Error('child process exited');try{if((await fetch(url)).ok)return}catch{}await new Promise(resolve=>setTimeout(resolve,100))}throw new Error(`timeout waiting for ${url}`)}
async function stop(child){if(child&&child.exitCode===null){child.kill('SIGTERM');await once(child,'exit')}}
try{
  fakeRunner.listen(0,'127.0.0.1');await once(fakeRunner,'listening');const runnerPort=fakeRunner.address().port;
  appProcess=spawn(process.execPath,['server.js'],{cwd:process.cwd(),env:{...process.env,PORT:String(appPort),DATA_DIR:dataDir,TEACHER_ACCESS_CODE:'temporary-teacher-test',DATA_ENCRYPTION_KEY:`temporary-encryption-${process.pid}`,RUNNER_URL:`http://127.0.0.1:${runnerPort}/execute`,RUNNER_SHARED_KEY:runnerKey,UPSTAGE_API_KEY:''},stdio:'ignore'});await wait(`${appUrl}/api/health`,appProcess);
  assert.equal((await api('/api/teacher/assessments',{auth:false})).status,401);
  const login=await api('/api/auth/login',{method:'POST',auth:false,body:{code:'temporary-teacher-test'}});assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
  const start=Date.now();assert.equal((await api('/api/teacher/assessments',{method:'POST',body:{title:'과거 시작 시각',targetClass:'3학년 2반',startsAt:new Date(start-60_000).toISOString(),endsAt:new Date(start+15*60_000).toISOString(),prompt:'시간 검증'}})).status,400,'new evaluation cannot start in the past');const create=await api('/api/teacher/assessments',{method:'POST',body:{title:'실제 흐름 점검',targetClass:'3학년 2반',startsAt:new Date(start+2500).toISOString(),endsAt:new Date(start+15*60_000).toISOString(),prompt:'정수 n을 입력받아 합계를 출력하세요.',pasteSetting:'허용'}});assert.equal(create.status,201);const assessment=create.data.assessment;
  const editableCreate=await api('/api/teacher/assessments',{method:'POST',body:{title:'기준 무효화 점검',targetClass:'3학년 3반',startsAt:new Date(start+60_000).toISOString(),endsAt:new Date(start+20*60_000).toISOString(),prompt:'처음 문제'}}),editableId=editableCreate.data.assessment.id;const approvedRubric={totalPoints:10,version:'1.0',approved:true,criteria:[{id:'square',name:'계산',points:10,type:'정량 평가',description:'요구한 계산',partial:''}],tests:[]};assert.equal((await api(`/api/teacher/assessments/${editableId}/rubric`,{method:'PUT',body:{rubric:approvedRubric}})).status,200);const changedProblem=await api(`/api/teacher/assessments/${editableId}`,{method:'PUT',body:{title:'기준 무효화 점검',targetClass:'3학년 3반',startsAt:new Date(start+61_000).toISOString(),endsAt:new Date(start+21*60_000).toISOString(),prompt:'수정된 문제 설명'}});assert.equal(changedProblem.data.rubricInvalidated,true);const invalidated=await api(`/api/teacher/assessments/${editableId}/rubric`);assert.equal(invalidated.data.rubric.approved,false);assert.equal(invalidated.data.rubric.versionHistory.length,1);
  assert.equal((await api('/api/student/join',{method:'POST',auth:false,body:{code:assessment.code,studentNo:'30301',name:'가상 학생',noticeConfirmed:true,accessPin:'000000'}})).status,403);
  const roster=await api(`/api/teacher/assessments/${assessment.id}/roster`,{method:'PUT',body:{students:[{studentNo:'30301',name:'가상 학생'}]}});assert.equal(roster.status,200);await new Promise(resolve=>setTimeout(resolve,Math.max(0,start+2700-Date.now())));
  const pin=roster.data.roster[0].accessPin,join=await api('/api/student/join',{method:'POST',auth:false,body:{code:assessment.code,studentNo:'30301',name:'가상 학생',noticeConfirmed:true,accessPin:pin}});assert.equal(join.status,200);assert.equal(Object.hasOwn(join.data.assessment,'prompt'),false,'offline problem statement is never sent to student session');assert.equal(Object.hasOwn(join.data,'rubric'),false,'private grading criteria are never sent to student session');const token=join.data.token;
  const notebook=[{id:'cell-a',code:'number = int(input())'},{id:'cell-b',code:'print(number * 2)'}],run=await api('/api/student/run',{method:'POST',auth:false,token,body:{cells:notebook,cellIndex:1,input:'6'}});assert.equal(run.status,200);assert.equal(runnerCalls,1);assert.equal(runnerCells.length,2);assert.deepEqual(run.data.cells.map(cell=>cell.id),['cell-a','cell-b']);assert.equal(run.data.cells[1].stdout,'12\n');
  const current=await api('/api/student/current',{token,auth:false});assert.equal(Object.hasOwn(current.data.assessment,'prompt'),false,'resumed student session must not expose the offline problem');
  assert.equal((await api('/api/student/submit',{method:'POST',auth:false,token,body:{cells:notebook}})).status,200);
  assert.equal((await api(`/api/teacher/assessments/${assessment.id}`,{method:'PUT',body:{title:'입장 후 변경 시도',targetClass:'3학년 2반',startsAt:new Date(start+30*60_000).toISOString(),endsAt:new Date(start+90*60_000).toISOString(),prompt:'잠금되어야 한다.'}})).status,409,'students have joined, so editing is locked');
  const submitted=(await api(`/api/teacher/assessments/${assessment.id}/submissions`)).data.submissions[0];assert.equal(submitted.status,'제출 완료');assert.deepEqual(submitted.notebook,notebook);assert.equal(submitted.input,'6');assert.equal(submitted.recentExecutions.length,1);assert.equal(submitted.recentExecutions[0].cells[1].stdout,'12\n');
  assert.equal((await api('/api/teacher/storage')).data.encrypted,true);
  const stored=await readFile(`${dataDir}/store.json`,'utf8');assert.ok(stored.startsWith('CCDB1:'));assert.equal(stored.includes('가상 학생'),false);
  process.stdout.write('서버 통합 점검 통과: 교사 로그인, 평가 수정·참여 잠금, PIN 명단, Runner, 제출 잠금, 암호화 저장\n');
}finally{await stop(appProcess);await new Promise(resolve=>fakeRunner.close(resolve));await rm(dataDir,{recursive:true,force:true})}
