const {test}=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
process.env.SUPABASE_ANON_KEY='test';process.env.SUPABASE_SERVICE_ROLE_KEY='test';process.env.MEMBER_CONTACT_ENCRYPTION_KEY='test';
const handler=require('../api/member-outreach.js');
function encrypt(value){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',crypto.createHash('sha256').update('test').digest(),iv);const bytes=Buffer.concat([cipher.update(value),cipher.final()]);return [iv,cipher.getAuthTag(),bytes].map(b=>b.toString('base64')).join('.');}
test('API separates membership expiry and active PT total, requires consent evidence, exact assignment',async()=>{
 const saved=global.fetch;
 global.fetch=async url=>{
  const u=new URL(url),table=u.pathname.split('/').pop();
  let data=[];
  if(table==='user')data={id:'user1',email:'trainer@example.com'};
  if(table==='profiles')data=[{name:'김',email:'trainer@example.com',role:'트레이너',workplace:'피트니스',approval_status:'approved'}];
  if(table==='fitness_members')data=[{id:'m1',name_ciphertext:encrypt('회원'),phone_ciphertext:'',assigned_employee_id:'user1',status:'active'},{id:'m2',name_ciphertext:encrypt('타인'),phone_ciphertext:'',assigned_employee_id:'김다른직원',status:'active'}];
  if(table==='member_consents')data=[{member_id:'m1',required_use_consent:true,marketing_consent:true,sms_consent:true,consent_version:'v1',consented_at:'2026-12-01'}];
  if(table==='member_contracts')data=[{member_id:'m1',contract_type:'pt',expires_on:'2099-01-01',status:'active',pt_remaining_count:2},{member_id:'m1',contract_type:'pt',expires_on:'2098-01-01',status:'active',pt_remaining_count:3},{member_id:'m1',contract_type:'membership',expires_on:'2090-01-01',status:'active',pt_remaining_count:0},{member_id:'m1',contract_type:'membership',expires_on:'2099-01-01',status:'refunded'}];
  return {ok:true,json:async()=>data,text:async()=>JSON.stringify(data)};
 };
 try{const res={setHeader(){},status(n){this.code=n;return this},json(x){this.body=x;return this}};
 await handler({method:'GET',headers:{authorization:'Bearer test'}},res);
 assert.equal(res.code,200);assert.equal(res.body.members.length,1);
 assert.equal(res.body.members[0].membershipExpiresOn,'2090-01-01');assert.equal(res.body.members[0].ptRemainingCount,5);assert.equal(res.body.members[0].consentVerified,false);
 }finally{global.fetch=saved;}
});
