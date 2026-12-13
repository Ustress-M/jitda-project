import { spawn } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { once } from 'node:events';
import assert from 'node:assert/strict';
const port=38179,dataDir=`/tmp/codecheck-local-start-${process.pid}`,url=`http://127.0.0.1:${port}`;
const processHandle=spawn(process.execPath,['--env-file-if-exists=.env','start-local.js'],{cwd:process.cwd(),env:{...process.env,HOST:'',PORT:String(port),DATA_DIR:dataDir,TEACHER_ACCESS_CODE:'local-start-test',DATA_ENCRYPTION_KEY:'local-start-encryption-key-longer-than-32'},stdio:'ignore'});
try{let ready=false;for(let attempt=0;attempt<80;attempt++){if(processHandle.exitCode!==null)throw new Error('local start process exited');try{ready=(await fetch(`${url}/api/health`)).ok}catch{}if(ready)break;await new Promise(resolve=>setTimeout(resolve,100))}assert.equal(ready,true,'local start binds to loopback');const result=await(await fetch(`${url}/api/health`)).json();assert.equal(result.encryptedStorageConfigured,true);assert.equal((await fetch(`${url}/`)).status,200);process.stdout.write('로컬 시작 점검 통과: npm run start:local이 localhost에서 앱과 health를 제공합니다.\n')}finally{if(processHandle.exitCode===null){processHandle.kill('SIGTERM');await once(processHandle,'exit')}await rm(dataDir,{recursive:true,force:true})}
