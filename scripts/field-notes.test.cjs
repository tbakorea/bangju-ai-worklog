const {test}=require('node:test');
const assert=require('node:assert/strict');
const notes=require('../lib/field-notes.js');
const model=(org,workplace)=>({employee:{org,workplace},dateKey:'2026-12-15',aiEnabled:true});
test('fictional scenarios stay with their desk, daily reports only',()=>{
 for (const [org,desk,key] of [['방주','재무','finance'],['방주','홍보관','lease'],['비욘드컴퍼니','공유오피스','office'],['비욘드컴퍼니','워크박스','storage'],['비욘드컴퍼니','TBA 쇼룸','studio'],['비욘드컴퍼니','인월시스템','project']]){
   const m=model(org,desk);
   assert.equal(notes.select(m.employee,m.dateKey).key,key);
   assert.equal(notes.render({...m,aiEnabled:false}),'');
   assert.equal((notes.render(m).match(/<svg/g)||[]).length,3);
   assert.ok(!notes.render({...m,dateKey:'2026-12-16'}).includes('<svg'));
 }
 for(const m of [model('비욘드컴퍼니','피트니스'),model('외부','공유오피스'),model('비욘드컴퍼니','')]) assert.equal(notes.render(m),'');
});
test('combined operations receive both desks and all episodes have an action and dialogue',()=>{
 const keys=new Set(Array.from({length:7},(_,n)=>notes.select({org:'비욘드컴퍼니 / 공유사업부'},'2026-12-'+(10+n)).key));
 assert.deepEqual([...keys].sort(),['office','storage']);
 for(const section of Object.values(notes.sections)) for(const entry of section[4]){
   assert.equal(entry.length,8);
   assert.ok(entry.every(Boolean));
 }
});
