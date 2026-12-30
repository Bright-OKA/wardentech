import {PrismaClient} from '@prisma/client';
import {hashPassword} from '../dist/src/auth.js';
import {settings} from '../dist/src/runtime.js';

export async function provision(db,env){
  const users=[];
  for(const role of ['ADMIN','WARDEN']){
    const password=env['TRIAL_'+role];
    if(!password||password.length<(role==='WARDEN'?4:12)||password.length>128||env.TRIAL_ADMIN===env.TRIAL_WARDEN)
      throw Error('Use distinct random trial passwords');
    users.push({role,user:{create:{login:'trial-'+role.toLowerCase(),credentialHash:await hashPassword(password)}}});
  }
  await db.$transaction(async tx=>{
    if(await tx.assembly.count()||await tx.user.count())throw Error('Trial requires empty tables');
    const a=await tx.assembly.create({data:{code:'TRIAL-A',name:'Synthetic trial',
      memberships:{create:users},zones:{create:{name:'Test zone'}},devices:{create:{serial:'TRIAL-POS-01'}},
      offenceVersions:{create:{code:'TEST-01',title:'Synthetic offence',penaltyMinor:5000,version:1}}},
      include:{memberships:true,zones:true,devices:true}});
    await tx.assignment.create({data:{assemblyId:a.id,membershipId:a.memberships.find(m=>m.role==='WARDEN').id,
      zoneId:a.zones[0].id,deviceId:a.devices[0].id}});
  });
}

if(import.meta.main){
  const db=new PrismaClient();
  try{
    const url=new URL(process.env.DATABASE_URL);
    settings({NODE_ENV:'production',APP_ORIGIN:'https://trial.onrender.com',DATABASE_URL:url.href});
    if(url.pathname!=='/wardentech_trial'||!url.hostname.endsWith('.render.com')||
      url.username==='warden_runtime'||process.env.RENDER||[...url.searchParams].length!==2)throw Error();
    await provision(db,process.env);
    console.log('Trial accounts created');
  }catch{
    console.error('Trial setup failed. Check the empty trial database, local owner session and passwords.');
    process.exitCode=1;
  }finally{await db.$disconnect();}
}
