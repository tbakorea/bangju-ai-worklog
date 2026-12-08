const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {chromium} = require('playwright');
const fs = require('node:fs');
const server=spawn('python3',['-m','http.server','8797'],{cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
(async()=>{let browser;try{
 await new Promise(r=>setTimeout(r,700));
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 for(const width of [390,820,1440]){
  const page=await browser.newPage({viewport:{width,height:1000}});
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8797/')?r.continue():r.abort());
  await page.goto('http://127.0.0.1:8797/index.html',{waitUntil:'domcontentloaded'});
  const html=await page.evaluate(()=>window.eval(`(()=>{
   const date=window.FitnessCustomerCare.koreaToday();
   memberOutreachState.loaded=true;memberOutreachState.canManage=true;
   memberOutreachState.members=[{id:'qa-member',name:'테스트 회원',status:'active',requiredUseConsent:true,marketingConsent:true,channelConsents:{sms:true},consentVerified:true,membershipExpiresOn:date,candidate:{days:0,label:'만료 D-0',priority:'urgent'},followups:[]}];
   renderMemberOutreachList();
   return document.getElementById('memberOutreachList').innerHTML;
  })()`));
  assert.ok(html.includes('담당자 확인 과제 생성'));assert.ok(html.includes('주 1회 전체 안내 준비'));
  await page.setContent(`<link rel="stylesheet" href="http://127.0.0.1:8797/styles.css"><main style="padding:12px;max-width:900px;margin:auto">${html}</main>`);
  await page.locator('.customer-care-plan details').evaluateAll(nodes=>nodes.forEach(n=>n.open=true));
  await page.locator('.customer-care-draft textarea').first().fill('관리자가 검토한 이번 주 안내입니다.');
  assert.equal(await page.locator('.customer-care-draft textarea').first().inputValue(),'관리자가 검토한 이번 주 안내입니다.');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.screenshot({path:`/tmp/customer-care-${width}.png`,fullPage:true});
  await page.close();
 }
 console.log('Customer care integration and phone/iPad/desktop QA passed');
}finally{await browser?.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
