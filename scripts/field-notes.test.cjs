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
test('six complete illustrated editions with rotating captions and consistent Friday reprints',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const titles=new Set();
 for(const [key,section] of Object.entries(notes.sections)){
  const file=fs.readFileSync(path.join(__dirname,'../assets/field-notes',key+'.webp'));
  assert.equal(file.toString('ascii',8,12),'WEBP');
  assert.ok(file.length<600000);
  section[4].forEach(([title],index)=>{
   titles.add(title);
   const html=notes.strip(key,index);
   assert.equal((html.match(/data-comic-sheet/g)||[]).length,3);
   assert.ok(html.includes('/'+key+'.webp'));
  });
 }
 assert.equal(titles.size,18);
 for(const key of ['cash','closing','handover','tba','workbase']){
  const issues=new Set();
  for(let i=0;i<6;i++){
   const dateKey=new Date(Date.UTC(2026,11,18+i*7)).toISOString().slice(0,10);
   const m={dateKey,aiEnabled:true,deskBrief:{key,label:'',basis:'',title:'',action:''}};
   const html=notes.render(m);
   assert.equal(html,notes.render(m));
   issues.add(html.match(/№ (\d+)/)[1]);
  }
  assert.equal(issues.size,3);
 }
});
