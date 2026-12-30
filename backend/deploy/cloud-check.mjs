import assert from 'node:assert/strict';
import {settings} from '../dist/src/runtime.js';

function check(env){
  const {production,origin,port}=settings(env);
  if(!production||port!==4000)throw Error('Expected production on port 4000');
  if(env.FIELD_TEST||env.LOCAL_STAGE_TLS)throw Error('Remove local test listeners');
  const url=new URL(origin);
  const host=url.hostname;
  if(url.port||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)
    ||/\.(example|invalid|localhost|local|test)$/.test(host)
    ||/(^|\.)example\.(com|net|org)$/.test(host))
    throw Error('Set APP_ORIGIN to the dedicated HTTPS hostname');
  const db=new URL(env.DATABASE_URL);
  if(db.username!=='warden_runtime'||!db.password||!/^\/[a-zA-Z0-9_-]+$/.test(db.pathname)
    ||['/postgres','/wardentech_stage','/template0','/template1'].includes(db.pathname))
    throw Error('Use warden_runtime with a dedicated database and password');
  for(const key of db.searchParams.keys()){
    if(db.searchParams.getAll(key).length!==1)throw Error('Duplicate database option');
  }
  if(db.searchParams.has('schema')&&db.searchParams.get('schema')!=='public')
    throw Error('Runtime grants require the public schema');
}

if(process.argv[2]==='--test'){
  const env={NODE_ENV:'production',APP_ORIGIN:'https://pos.assembly.org.gh',
    DATABASE_URL:'postgresql://warden_runtime:fixture@localhost/warden_live'};
  check(env);
  check({...env,DATABASE_URL:env.DATABASE_URL.replace('localhost','db.example')+'?sslmode=require&sslaccept=strict'});
  for(const change of [{NODE_ENV:'development'},{PORT:'3000'},{FIELD_TEST:'1'},{LOCAL_STAGE_TLS:'1'},
    {APP_ORIGIN:'https://192.168.100.17'},{APP_ORIGIN:'https://pos.example.com'},
    {APP_ORIGIN:'http://pos.assembly.org.gh'},{SMS_MODE:'simulator'},
    {DATABASE_URL:env.DATABASE_URL.replace('warden_runtime','owner')},
    {DATABASE_URL:env.DATABASE_URL.replace('localhost','db.example')},
    {DATABASE_URL:env.DATABASE_URL+'?schema=other'},
    {DATABASE_URL:env.DATABASE_URL+'?sslmode=require&sslmode=disable'}]){
    assert.throws(()=>check({...env,...change}));
  }
  console.log('Cloud configuration tests passed');
}else{
  try{check(process.env);console.log('Cloud configuration passed');}
  catch(error){console.error(error instanceof TypeError?'Invalid configuration':error.message);process.exitCode=1;}
}
