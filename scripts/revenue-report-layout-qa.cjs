const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright');
const server=spawn('/usr/bin/python3',['-m','http.server','8811'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
(async()=>{let browser;try{
 await new Promise(r=>setTimeout(r,500));
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 for(const width of [390,820,1440]){
 const page=await browser.newPage({viewport:{width,height:1100}});
 await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8811/')?r.continue():r.abort());
 await page.goto('http://127.0.0.1:8811/');
 const result=await page.evaluate(()=>window.eval(`(()=>{
 authState.user={id:'qa',email:'pjhong0@naver.com'};
 state.profile={...defaultProfile,email:authState.user.email,name:'박주홍',org:'비욘드 피트니스',workplace:'비욘드 피트니스',role:'센터장',approvalStatus:'approved'};
 normalizeState();activeView='fitness-log';state.selectedDateKey='2026-12-11';state.selectedEmployeeId='beyond-fitness-manager';state.fitnessLogPageId='beyond-fitness-manager';
 const data={status:'ready',date:'2026-12-11',sourceDate:'2026-12-10',current:{startDate:'2026-12-01',total:6355500},previous:{month:'2026-11',total:18897100},composition:{public:4085500,pt:2270000,refund:0},signals:[],limits:['관측된 매출 차이는 원인 확정이 아닙니다. 상담·방문·등록 전환 자료로 확인합니다.']};
 revenueFeedbackCache.set(revenueFeedbackKey('2026-12-11'),{data});
 const model=buildFitnessReportModel();
 const html=renderFitnessReportTemplate(model);
 const host=document.createElement('main');host.id='qa-report';host.style='position:absolute;top:0;left:0;width:100%;z-index:999999;background:white';host.innerHTML=html;document.body.append(host);
 const summary=host.querySelector('.revenue-report-summary');
 const missing=revenueReportHtml({...model,dateKey:'2026-12-09'});
 data.comparison={startDate:'2026-11-01',endDate:'2026-11-10',total:7000000,change:-644500,changePct:-9.2};
 const compared=revenueReportHtml(model);
 return {found:!!summary,rows:summary.querySelectorAll('tbody tr').length,text:summary.textContent,overflow:summary.scrollWidth>summary.clientWidth+1,missing:missing.includes('미확인')&&!missing.includes('0원'),comparison:compared.includes('-644,500원')&&compared.includes('-9.2%')};
 })()`));
 assert.equal(result.found,true);assert.equal(result.rows,5);assert.equal(result.overflow,false);assert.equal(result.missing,true);assert.equal(result.comparison,true);assert.ok(result.text.includes('6,355,500원'));assert.ok(result.text.includes('증감 비교 보류'));
 await page.locator('.revenue-report-summary').last().screenshot({path:`/tmp/report-summary-${width}.png`});
 console.log('PASS',width,result);await page.close();
 }
 }finally{await browser?.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
