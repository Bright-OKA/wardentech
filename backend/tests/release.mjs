import assert from 'node:assert/strict';
import {once} from 'node:events';
import {resolve} from 'node:path';
import {settings,mountWeb} from '../dist/src/runtime.js';
import {createApp} from '../dist/src/app.js';
import {authRouter,wardenMinimum,loginMinimum} from '../dist/src/auth.js';
import {smsEnabled} from '../dist/src/sms.js';
import {sandbox} from '../dist/src/payments.js';

const env={NODE_ENV:'production',APP_ORIGIN:'https://warden.example',DATABASE_URL:'postgresql://app@127.0.0.1/warden'};
const {renderStage}=await import('../dist/src/runtime.js');
const trial={NODE_ENV:'production',RENDER:'true',RENDER_STAGE:'1',PORT:'10000',
  APP_ORIGIN:'https://trial.onrender.com',RENDER_EXTERNAL_URL:'https://trial.onrender.com',
  DATABASE_URL:'postgresql://warden_runtime:fixture-long-secret@db.oregon-postgres.render.com/wardentech_trial?sslmode=require&sslaccept=strict'};
const trialOrigin='https://wardentech-trial.onrender.com';
assert.equal(wardenMinimum(trialOrigin,trial),4);
assert.equal(wardenMinimum(trialOrigin,env),12);
assert.equal(wardenMinimum(env.APP_ORIGIN,trial),12);
assert.equal(loginMinimum('WARDEN',trialOrigin,trial),4);
assert.equal(loginMinimum('ADMIN',trialOrigin,trial),12);
assert.equal(loginMinimum('ADMIN',trialOrigin,env),12);
assert.equal(loginMinimum('WARDEN',trialOrigin,env),12);
assert.throws(()=>renderStage({...trial,DATABASE_URL:trial.DATABASE_URL.replace('fixture-long-secret','short')}));
assert.equal(renderStage(env),false);
assert.equal(renderStage(trial),true);
for(const change of [{RENDER:''},{NODE_ENV:'development'},{FIELD_TEST:'1'},{APP_ORIGIN:'https://other.onrender.com'},
  {DATABASE_URL:trial.DATABASE_URL.replace('warden_runtime','owner')},
  {DATABASE_URL:trial.DATABASE_URL.replace('strict','accept_invalid_certs')},
  {DATABASE_URL:trial.DATABASE_URL.replace('wardentech_trial','wardentech_dev')}]){
  assert.throws(()=>renderStage({...trial,...change}));
}
assert(settings(env).production);
for(const overrides of [{APP_ORIGIN:'http://localhost:3000'},{SMS_MODE:'simulator'},{PAYMENT_MODE:'sandbox'},
  {DATABASE_URL:'postgresql://pilot@localhost/wardentech_dev'},{DATABASE_URL:'postgresql://app@db.example/live'},
  {EVIDENCE_RETENTION_DAYS:'-1'},{APP_ORIGIN:'https://example.com/path'}]){
  assert.throws(()=>settings({...env,...overrides}));
}
process.env.NODE_ENV='production';
process.env.SMS_MODE='simulator';
process.env.PAYMENT_MODE='sandbox';
assert(!smsEnabled()&&!sandbox());
const app=createApp(async()=>true);
const membership={role:'WARDEN',active:true,user:{active:true},assembly:{code:'TEST'},assignments:[]};
app.use('/api/v1',authRouter({auditEvent:{findFirst:async()=>null},session:{findUnique:async()=>({membership,expiresAt:new Date(Date.now()+60000)})}},env.APP_ORIGIN));
mountWeb(app,resolve('../dist'));
const server=app.listen(0,'127.0.0.1');
try{
  await once(server,'listening');
  const get=(path,options)=>fetch('http://127.0.0.1:'+server.address().port+path,options);
  for(const route of ['warden-trial','biometric-trial','reader']){
  membership.role='WARDEN';
  const download='/api/v1/downloads/'+route+'.apk';
  const signed={headers:{cookie:'__Host-warden='+'a'.repeat(64)}};
  assert.equal((await get(download)).status,401);
  assert.equal((await get(download,signed)).status,403);
  membership.role='ADMIN';
  assert.equal((await get(download,signed)).status,404);
  assert.equal((await get('/api/v1/downloads/status'+(route==='warden-trial'?'':'/'+route),signed)).status,200);
  }
  assert.equal((await get('/android/WardenTech-Trial.apk')).status,404);
  console.log('Private installer access checks passed.');
  const install=await get('/install');
  assert.equal(install.status,200);
  assert.match(install.headers.get('cache-control'),/no-store/);
  assert.match(await install.text(),/script defer src="\/install.js"/);
  assert.equal((await get('/install.js')).status,200);
  assert.equal((await get('/api/v1/install/reader.apk')).status,401);
  assert.equal((await get('/api/v1/install/biometric-trial.apk')).status,401);
  const index=await get('/');
  assert.equal(index.status,200);
  assert.match(index.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal(index.headers.get('x-content-type-options'),'nosniff');
  assert.equal(index.headers.get('strict-transport-security'),'max-age=31536000');
  const html=await index.text();
  assert(html.includes('/terminal.webmanifest'));
  const manifest=await (await get('/terminal.webmanifest')).json();
  assert.equal(manifest.start_url,'/?warden');
  assert.equal(manifest.display,'standalone');
  assert.equal((await get(manifest.icons[0].src)).status,200);
  assert(!html.includes('fonts.googleapis.com'));
  const entry=html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  const script=await (await get(entry)).text();
  assert(script.includes('Sign in'));
  for(const marker of ['warden_tech_state_v1','National Consolidated Enforcement Revenue Account','pinCode'])
    assert(!script.includes(marker));
  assert.equal((await get('/patrol-sw.js')).status,200);
  assert.equal((await get('/ocr/worker.min.js')).status,200);
  const profile=await get('/api/v1/me');
  assert.equal(profile.status,401);
  assert.equal(profile.headers.get('cache-control'),'no-store');
  console.log('Production settings, static assets, headers, demo exclusions and API authentication passed.');
}finally{server.close();}
