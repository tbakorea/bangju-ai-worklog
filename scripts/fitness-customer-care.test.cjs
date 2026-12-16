const {test}=require('node:test');
const assert=require('node:assert/strict');
const care=require('../lib/fitness-customer-care.js');
const base={id:'m1',name:'테스트',status:'active',requiredUseConsent:true,marketingConsent:true,channelConsents:{sms:true},consentVerified:true,membershipExpiresOn:'2026-12-15',followups:[]};
test('renewal windows, expired/invalid dates and cross-year weekly key',()=>{
 assert.match(care.recommendation(base,'2026-12-08').title,/7일/);
 assert.match(care.recommendation({...base,membershipExpiresOn:'2027-01-07'},'2026-12-08').title,/30일/);
 for(const expiry of ['2026-12-07','2027-01-08','2026-02-30',null]) assert.equal(care.recommendation({...base,membershipExpiresOn:expiry},'2026-12-08'),null);
 assert.equal(care.week('2027-01-01'),'2026-12-28');
});
test('consent, paused membership, duplicate and recent followups suppress suggestions',()=>{
 for(const patch of [{status:'paused'},{requiredUseConsent:false},{marketingConsent:false},{channelConsents:{sms:false}},{consentVerified:false},{followups:[{status:'pending'}]},{followups:[{status:'completed',updatedAt:'2026-12-07T01:00:00Z'}]}]) assert.equal(care.recommendation({...base,...patch},'2026-12-08'),null);
});
test('PT unknown and zero are not purchase opportunities; renewal takes precedence',()=>{
 for(const n of [null,undefined,0,6,'3']) assert.equal(care.recommendation({...base,membershipExpiresOn:null,ptRemainingCount:n},'2026-12-08'),null);
 assert.equal(care.recommendation({...base,membershipExpiresOn:null,ptRemainingCount:3},'2026-12-08').type,'pt-followup');
 assert.equal(care.recommendation({...base,ptRemainingCount:3},'2026-12-08').type,'renewal');
});
test('render escapes member content, no sending control, weekly only for managers',()=>{
 const html=care.render([{...base,name:'</textarea><script>alert(1)</script>'}],'2026-12-08',false);
 assert.ok(!html.includes('<script>')); assert.ok(!html.includes('주 1회 전체 안내 준비'));
 assert.match(html,/담당자 확인 과제 생성/); assert.match(html,/발송 기능은 연결 전/);
 assert.match(care.render([],'2026-12-08',true),/주 1회 전체 안내 준비/);
});
test('first week and win-back require consent and suppress repeat contacts',()=>{
 const lead={...base,membershipExpiresOn:null,addedOn:'2026-12-04'};
 assert.equal(care.recommendation(lead,'2026-12-08').type,'consultation');
 assert.equal(care.recommendation({...lead,marketingConsent:false},'2026-12-08'),null);
 assert.equal(care.recommendation(base,'2026-12-29').type,'recontact');
 assert.equal(care.recommendation({...base,followups:[{actionType:'recontact',status:'completed',updatedAt:'2026-12-19T01:00:00Z'}]},'2026-12-29'),null);
});
