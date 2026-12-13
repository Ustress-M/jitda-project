import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';

const port = Number(process.env.RUNNER_PORT || 3001);
const host = process.env.RUNNER_HOST || '127.0.0.1';
const dockerSocket = process.env.DOCKER_SOCKET_PATH || '/var/run/docker.sock';
const image = process.env.PYTHON_RUNNER_IMAGE || 'codecheck-python-runner:3.12';
const sharedKey = process.env.RUNNER_SHARED_KEY || '';
const MAX_CODE = 30_000;
const MAX_CELLS = 20;
const MAX_INPUT = 8_000;
const MAX_OUTPUT = 96_000;
const TIMEOUT_MS = 5_000;
const MAX_CONCURRENT_RUNS = 12;
let activeRuns=0;

function equalSecret(a, b) {
  return timingSafeEqual(createHash('sha256').update(String(a)).digest(), createHash('sha256').update(String(b)).digest());
}

function dockerRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const request = http.request({ socketPath: dockerSocket, path: `/v1.43${path}`, method, headers: body === undefined ? {} : { 'content-type': Buffer.isBuffer(body) ? 'application/x-tar' : 'application/json' } }, response => {
      const chunks = []; let size = 0;
      response.on('data', chunk => { size += chunk.length; if (size <= 2_000_000) chunks.push(chunk); else request.destroy(new Error('Docker response too large')); });
      response.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8'); let data = text;
        try { data = text ? JSON.parse(text) : {}; } catch {}
        if (response.statusCode < 200 || response.statusCode >= 300) return reject(Object.assign(new Error(data?.message || `Docker API ${response.statusCode}`), { status: response.statusCode }));
        resolve({ status: response.statusCode, data, raw: Buffer.concat(chunks) });
      });
    });
    request.setTimeout(3_000, () => request.destroy(new Error('Docker 요청 시간 초과')));
    request.on('error', reject);
    if (body !== undefined) request.write(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    request.end();
  });
}

function makeTar(files){
  const chunks=[];
  for(const [name,value] of Object.entries(files)){
    const content=Buffer.from(value),header=Buffer.alloc(512);
    header.write(name.slice(0,100),0,100,'utf8');
    header.write('0000444\0',100,8,'ascii');header.write('0000000\0',108,8,'ascii');header.write('0000000\0',116,8,'ascii');
    header.write(`${content.length.toString(8).padStart(11,'0')}\0`,124,12,'ascii');header.write(`${Math.floor(Date.now()/1000).toString(8).padStart(11,'0')}\0`,136,12,'ascii');
    header.fill(32,148,156);header[156]=48;header.write('ustar\0',257,6,'ascii');header.write('00',263,2,'ascii');
    let checksum=0;for(const byte of header)checksum+=byte;header.write(`${checksum.toString(8).padStart(6,'0')}\0 `,148,8,'ascii');
    chunks.push(header,content);const padding=(512-content.length%512)%512;if(padding)chunks.push(Buffer.alloc(padding));
  }
  chunks.push(Buffer.alloc(1024));return Buffer.concat(chunks);
}

function dockerLogs(buffer) {
  const out = [], err = [];
  let cursor = 0, multiplexed = false;
  while (cursor + 8 <= buffer.length) {
    const stream = buffer[cursor];
    if (![1, 2, 3].includes(stream)) break;
    multiplexed = true;
    const length = buffer.readUInt32BE(cursor + 4);
    if (length > buffer.length - cursor - 8) break;
    const text = buffer.subarray(cursor + 8, cursor + 8 + length);
    (stream === 2 ? err : out).push(text);
    cursor += 8 + length;
  }
  if (!multiplexed) out.push(buffer);
  return {
    stdout: Buffer.concat(out).toString('utf8').slice(0, MAX_OUTPUT),
    stderr: Buffer.concat(err).toString('utf8').slice(0, MAX_OUTPUT)
  };
}

async function executePython(code, input, requestedCells = null) {
  try { await dockerRequest('GET', `/images/${encodeURIComponent(image)}/json`); }
  catch { throw Object.assign(new Error('Python 격리 이미지가 설치되어 있지 않습니다. 운영자가 RUNNER_IMAGE.md 절차를 먼저 수행해야 합니다.'), { status: 503 }); }
  const create = await dockerRequest('POST', '/containers/create', {
    Image: image,
    Cmd: ['python3', '-I', '-u', '/runner-entry.py'],
    User: '65534:65534',
    WorkingDir: '/tmp',
    Env: ['PYTHONDONTWRITEBYTECODE=1', 'PYTHONUNBUFFERED=1'],
    AttachStdout: true, AttachStderr: true,
    HostConfig: {
      NetworkMode: 'none', ReadonlyRootfs: true,
      Memory: 134217728, MemorySwap: 134217728, NanoCpus: 500000000,
      PidsLimit: 32, CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges:true'],
      Tmpfs: { '/tmp': 'rw,nosuid,nodev,noexec,size=16777216' },
      LogConfig: { Type: 'json-file', Config: { 'max-size': '1m', 'max-file': '1' } }
    }
  });
  const id = create.data.Id;
  if (!id) throw Object.assign(new Error('격리 컨테이너 ID를 받지 못했습니다.'), { status: 502 });
  let timedOut = false;
  try {
    const cells=(Array.isArray(requestedCells)?requestedCells:[{id:'cell-1',code}]).slice(0,20);
    const notebook={cells:cells.map((cell,index)=>({id:String(cell.id||`cell-${index+1}`).slice(0,64),code:String(cell.code||'').slice(0,MAX_CODE)})),input};
    const archive=makeTar({'submission.json':JSON.stringify(notebook),'input.txt':input});
    await dockerRequest('PUT', `/containers/${id}/archive?path=%2Ftmp`, archive);
    await dockerRequest('POST', `/containers/${id}/start`);
    const deadline = Date.now() + TIMEOUT_MS;
    let state;
    while (Date.now() < deadline) {
      const inspection = await dockerRequest('GET', `/containers/${id}/json`);
      state = inspection.data?.State;
      if (!state?.Running) break;
      await new Promise(resolve => setTimeout(resolve, 120));
    }
    if (state?.Running) {
      timedOut = true;
      await dockerRequest('POST', `/containers/${id}/kill?signal=KILL`).catch(() => {});
    }
    const logs = await dockerRequest('GET', `/containers/${id}/logs?stdout=1&stderr=1&timestamps=0`).catch(() => ({ raw: Buffer.alloc(0) }));
    const output = dockerLogs(logs.raw),marker='__CODECHECK_NOTEBOOK_RESULT__:',markerPosition=output.stdout.lastIndexOf(marker);let cellResults=null,stdout=output.stdout;
    if(markerPosition>=0){try{const parsed=JSON.parse(Buffer.from(stdout.slice(markerPosition+marker.length).trim(),'base64url').toString('utf8'));cellResults=Array.isArray(parsed)?parsed:Array.isArray(parsed.cells)?parsed.cells:null;stdout=stdout.slice(0,markerPosition)}catch{}}
    if (timedOut) return { status: 'timeout', output: stdout, cells:cellResults, error: '5초 실행 제한을 넘겨 안전하게 중단했습니다.' };
    if(!cellResults)return{status:'error',output:stdout.slice(0,MAX_OUTPUT),cells:[],error:'Python 실행 결과를 안전하게 확인하지 못했습니다. 이 실행 결과는 채점에 사용하지 마세요.',exitCode:state?.ExitCode??null};
    return { status: state?.ExitCode === 0 ? 'ok' : 'error', output: stdout.slice(0,MAX_OUTPUT), cells:cellResults, error: output.stderr.slice(0, MAX_OUTPUT), exitCode: state?.ExitCode ?? null };
  } finally {
    await dockerRequest('DELETE', `/containers/${id}?force=1&v=1`).catch(() => {});
  }
}

function respond(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(value));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && url.pathname === '/health') {
    let dockerReady=false,imageAvailable=false;
    try{await dockerRequest('GET','/version');dockerReady=true;try{await dockerRequest('GET',`/images/${encodeURIComponent(image)}/json`);imageAvailable=true}catch{}}
    catch{}
    const ok=Boolean(sharedKey&&dockerReady&&imageAvailable);return respond(res,ok?200:503,{ok,configured:Boolean(sharedKey),dockerReady,imageAvailable,sandbox:'docker-no-network'});
  }
  if (req.method !== 'POST' || url.pathname !== '/execute') return respond(res, 404, { error: 'Not found' });
  if (!sharedKey || !equalSecret((req.headers.authorization || '').replace(/^Bearer\s+/i, ''), sharedKey)) return respond(res, 401, { error: 'Unauthorized' });
  if(activeRuns>=MAX_CONCURRENT_RUNS)return respond(res,429,{error:'Runner concurrency limit reached'});
  activeRuns++;let counted=true;
  try {
    const chunks=[];let bytes=0;for await (const chunk of req){bytes+=chunk.length;if(bytes>160_000)return respond(res,413,{error:'Code or input is too large'});chunks.push(chunk)}const raw=Buffer.concat(chunks).toString('utf8');
    let body; try { body = JSON.parse(raw); } catch { return respond(res, 400, { error: 'Invalid JSON' }); }
    const cells=Array.isArray(body.cells)?body.cells:null,code=typeof body.code==='string'?body.code:'';
    if ((!cells&&(!code||code.length>MAX_CODE))||(cells&&(!cells.length||cells.length>MAX_CELLS||cells.some(cell=>typeof cell.code!=='string'||cell.code.length>MAX_CODE)))||typeof(body.input||'')!=='string'||(body.input||'').length>MAX_INPUT)return respond(res,400,{error:'Code, cells, or input exceeds its limit'});
    const codeTotal=cells?cells.reduce((sum,cell)=>sum+cell.code.length,0):code.length;if(codeTotal>MAX_CODE)return respond(res,400,{error:'Total notebook code exceeds its limit'});
    const result=await executePython(code,body.input||'',cells);activeRuns--;counted=false;
    return respond(res, result.status === 'timeout' ? 200 : 200, result);
  } catch (error) {
    console.error('격리 실행 실패:', error.message);
    return respond(res, error.status || 503, { error: error.status === 404 ? '지정된 Python 이미지가 없습니다.' : error.message || '격리 실행을 시작하지 못했습니다.' });
  } finally { if(counted)activeRuns--; }
});

server.listen(port, host, () => console.log(`Isolated Python runner listening on ${host}:${port}`));
