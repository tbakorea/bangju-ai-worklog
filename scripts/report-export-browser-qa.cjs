const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const server = spawn('/usr/bin/python3', ['-m','http.server','8823'], {cwd:require('node:path').resolve(__dirname,'..'),stdio:'ignore'});
(async()=>{let browser;try {
 await new Promise(r=>setTimeout(r,600));
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 for(const width of [390,820,1440]) {
  const page=await browser.newPage({viewport:{width,height:1000}});
  await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8823/')?r.continue():r.abort());
  await page.goto('http://127.0.0.1:8823/');
  await page.evaluate(()=>window.eval(`
    authState.user={id:'qa',email:'l9900820@naver.com'};
    state.profile={...defaultProfile,email:authState.user.email,name:'추소영',org:'비욘드컴퍼니',workplace:'비욘드컴퍼니',approvalStatus:'approved'};
    normalizeState();state.selectedEmployeeId='beyond-shared-manager';state.selectedDateKey='2026-12-15';
    // A failed optional service must not block file export.
    loadRevenueFeedback=loadFitnessReportIssues=async()=>{throw new Error('offline');};
    isIOSLikeDevice=()=>true;
    window.shares=[];window.shareMode='ok';
    Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
    Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{
      if(!navigator.userActivation.isActive) throw new DOMException('activation expired','NotAllowedError');
      if(window.shareMode!=='ok')throw new DOMException('simulated',window.shareMode);
      window.shares.push({name:data.files[0].name,size:data.files[0].size,type:data.files[0].type});
    }});
  `));
  await page.route("**/api/operations-insight?bridge=workbase",r=>r.fulfill({json:{
    date:new Date(Date.now()+32400000).toISOString().slice(0,10),time:"10:00",total:20,occupied:15,renew:2,expired:0,conflicts:0,unmatched:0
  }}));
  await page.evaluate(()=>window.eval(`(async()=>{
    const prior=state.selectedDateKey;
    state.selectedDateKey=new Date(Date.now()+32400000).toISOString().slice(0,10);
    authState.session={access_token:"qa"};
    renderWorklogTaskBoard(getSelectedLog());
    const key=workbaseViewKey(getSelectedEmployee(),getActiveDateKey());
    if(!key)throw Error("missing live key");
    await workbaseLive.load(key,"qa");
    const model=buildWorklogDailyReportModel();
    if(!document.getElementById("worklogTaskBoard").textContent.includes("75.0%")||
       !renderWorklogDailyReportTemplate(model).includes("75.0%"))throw Error("missing live metrics");
    if(JSON.stringify(model.aiContext).includes("75.0%"))throw Error("AI disclosure");
    if(workbaseViewKey({org:"방주",name:"김경희"},getActiveDateKey()))throw Error("scope");
    authState.session=null;
    if(renderWorklogDailyReportTemplate(buildWorklogDailyReportModel()).includes("75.0%"))throw Error("logout");
    state.selectedDateKey=prior;
    workbaseLive.clear();
  })()`));
  const files=await page.evaluate(()=>window.eval(`(async()=>{
    for(const id of ['fitnessReportMenuButton','worklogReportMenuButton']){
      const style=getComputedStyle(document.getElementById(id));
      if(!style.backgroundImage.includes('gradient')||style.color!=='rgb(255, 255, 255)')throw Error(id+' missing contrast');
    }
    const day='2099-01-02';
    const personal=buildWorklogDailyReportModel({dateKey:day,log:{tasks:[{text:'좌석 배정'}]}});
    if(personal.deskBrief?.id!=='seat'||!renderWorklogDailyReportTemplate(personal).includes('워크베이스 운영 점검'))throw Error('own workbase brief '+personal.deskBrief?.key);
    const author={id:'bangju-finance-kimkyunghee',org:'방주',name:'김경희'};
    const second='bangju-finance-assistant';
    const diary={tasks:[{text:'비공개 전표',status:'보류'}]};
    authState.visibleWorklogEmployeeRecords.set(day,{employeeIds:new Set([author.id,second]),syncedLogIds:new Set([author.id,second]),checkedAt:Date.now()});
    state.employeeLogs[day]={[second]:diary,[author.id]:diary};
    const oldRead=canReadEmployeeWorklog,oldViewer=getProfileMappedEmployeeId;
    try {
      for(const viewer of ['qa-rep',author.id]){
        getProfileMappedEmployeeId=()=>viewer;
        for(const allowed of [false,true]){
          canReadEmployeeWorklog=id=>allowed&&id===second;
          const draft=buildWorklogDailyReportModel({employee:author,dateKey:day,log:{tasks:[{text:'정산'}]}});
          const brief=draft.deskBrief;
          if(brief?.key!=='closing'||!brief.title.includes('보류·연기 '+Number(allowed)+'건')||!brief.basis.includes('기록 '+(allowed?2:1)+'명')||JSON.stringify(draft).includes('비공개 전표'))throw Error('desk scope '+JSON.stringify(brief));
        }
      }
    } finally {
      canReadEmployeeWorklog=oldRead;getProfileMappedEmployeeId=oldViewer;
      authState.visibleWorklogEmployeeRecords.delete(day);delete state.employeeLogs[day];
    }
    const noteModel={...buildWorklogDailyReportModel(),deskBrief:null,employee:{org:'(주)방주',workplace:'재무'},dateKey:'2026-12-15',aiEnabled:true};
    const noteLayout={};
    const noteHeight=await measureWorklogReportExportHeight(noteModel,noteLayout);
    if(!noteLayout.markup.includes('data-field-note="finance"')||!noteLayout.markup.includes('<svg'))throw Error('missing finance comic');
    const proof=document.createElement('div');
    proof.style.cssText='position:fixed;top:0;left:-3000px;width:1240px;visibility:hidden';
    const shadow=proof.attachShadow({mode:'open'});
    shadow.innerHTML='<style>'+getWorklogReportExportCss(noteHeight)+'</style>'+noteLayout.markup;
    document.body.append(proof);
    const panels=Array.from(shadow.querySelectorAll('[data-comic-sheet]'),node=>node.getBoundingClientRect());
    const story=shadow.querySelector('[data-field-note]').getBoundingClientRect();
    proof.remove();
    if(panels.length!==3||story.top<1754||noteHeight%1754!==0||Math.floor(story.top/1754)!==Math.floor((story.bottom-1)/1754)) throw Error('split comic');
    const noteCanvas=await renderReportMarkupCanvas(noteLayout.markup,getWorklogReportExportCss(noteHeight),1240,noteHeight);
    for(const rect of panels){
      const pixels=noteCanvas.getContext('2d').getImageData(rect.x+3000+10,rect.y+10,rect.width-20,rect.height-20).data;
      let dark=0;
      for(let i=0;i<pixels.length;i+=4) if(pixels[i]<120) dark++;
      if(dark<pixels.length/100)throw Error('missing comic artwork in canvas');
    }
    if(!(await canvasToBlob(noteCanvas,'image/png')).size)throw Error('field notes export');
    if(renderWorklogDailyReportTemplate({...noteModel,aiEnabled:false}).includes('data-field-note'))throw Error('historical report changed');
    const basic=buildFitnessReportModel();
    const rows=getFitnessReportScheduleRows([{time:'09:30',text:'분 단위'},{time:'09:30',text:'동시 일정'},{time:'23:00',text:'마감 완료'}]);
    if(!rows.some(r=>r.text==='분 단위 · 동시 일정')||!rows.some(r=>r.text==='마감 완료'))throw Error('schedule entries missing');
    for(const sample of [basic,buildFitnessReportModel({isCenter:true}),{...basic,topTasks:Array.from({length:18},(_,i)=>'주요업무'+i+'건')},{...basic,schedule:Array.from({length:45},(_,i)=>({time:String(Math.floor(i/3)+6).padStart(2,'0')+':'+['00','20','40'][i%3],text:'기록번호'+i+'번'}))}]){
      const preview=document.getElementById('fitnessReportPreview');
      const sheet=document.getElementById('fitnessReportSheet');
      sheet.hidden=false;sheet.classList.add('is-open');
      preview.innerHTML=renderFitnessReportTemplate(sample);
      fitFitnessReportPreview();
      const frames=[...preview.querySelectorAll('.fitness-sheet-frame')];
      const c=await composeFitnessPages(sample);
      const count=splitReportCanvasIntoA4Pages(c).length;
      if(count!==frames.length||count<2||count>3||!frames[1].querySelector('.center-playbook')||frames[0].querySelector('.fitness-paper-command,.revenue-report-summary,.coaching'))throw Error('page order '+count+'/'+frames.length+' center='+sample.isCenter);
      for(const frame of frames){
        const box=frame.getBoundingClientRect(),paper=frame.querySelector('article').getBoundingClientRect();
        if(Math.abs(box.height-box.width*297/210)>2||paper.bottom>box.bottom+2||paper.right>box.right+2)throw Error('preview overflow '+JSON.stringify([box,paper]));
      }
      if(sample.topTasks.length===18 && (count!==3 || sample.topTasks.some(t=>!preview.textContent.includes(t))))throw Error('task continuation missing');
      if(sample.schedule.length===45 && (count!==3 ||
        !frames[0].querySelector(".fitness-paper-kpi") || !frames[0].querySelector(".fitness-paper-tasks") ||
        !frames[2].querySelector(".fitness-paper-schedule") || preview.querySelectorAll(".fitness-paper-schedule").length!==1 ||
        sample.schedule.some(r=>!preview.textContent.includes(r.text))))throw Error('overflow records missing');
      sheet.hidden=true;sheet.classList.remove('is-open');
    }
    const out=[];
    for(const render of [renderWorklogReportCanvas,renderFitnessReportCanvas]) {
      const c=await render();
      if(render===renderFitnessReportCanvas && (c.height!==3508 || splitReportCanvasIntoA4Pages(c).length!==2)) throw Error('fitness A4 pagination');
      for(const type of ['image/jpeg','image/png']){const b=await canvasToBlob(c,type);out.push({type:b.type,size:b.size});}
      const pdf=createPdfBlobFromCanvas(c);out.push({type:pdf.type,size:pdf.size,header:(await pdf.text()).slice(0,8)});
    }
    // Void elements, entities, and ampersands are valid after serialization.
    const special=await renderReportMarkupCanvas('<p>매출 &amp; 환불<br>확인&nbsp;완료</p>','p{color:black}',400,200);
    out.push({size:(await canvasToBlob(special)).size});
    await saveWorklogReportImage();return out;
  })()`));
  assert.ok(files.every(f=>f.size>1000));assert.equal(files[2].header,'%PDF-1.4');assert.equal(files[5].header,'%PDF-1.4');
  assert.equal(await page.evaluate(()=>window.shares.length),0,'preparation must not call native share');
  await page.getByRole('button',{name:'JPG 저장·공유',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.shares.length),1);
  await page.evaluate(()=>window.shareMode='NotAllowedError');
  await page.getByRole('button',{name:'JPG 저장·공유',exact:true}).click();
  assert.match(await page.locator('#reportFileDelivery [role=status]').innerText(),/파일 열기/);
  assert.equal(await page.locator('#reportFileDelivery a').count(),2);
  await page.evaluate(()=>window.shareMode='AbortError');
  await page.getByRole('button',{name:'JPG 저장·공유',exact:true}).click();
  assert.match(await page.locator('#reportFileDelivery [role=status]').innerText(),/취소/);
  const bounds=await page.locator('#reportFileDelivery').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width);
  await page.screenshot({path:`/tmp/report-export-${width}.png`});
  await page.locator('#reportFileDelivery').getByRole('button',{name:'닫기',exact:true}).click();
  await page.evaluate(()=>window.eval('saveWorklogReportPdf()'));
  assert.equal(await page.getByRole('button',{name:'PDF 저장·공유',exact:true}).count(),1);
  await page.locator('#reportFileDelivery').getByRole('button',{name:'닫기',exact:true}).click();
  await page.evaluate(()=>window.eval('shareWorklogDailyReport()'));
  assert.equal(await page.locator('#reportFileDelivery a[download]').count(),2);
  await page.locator('#reportFileDelivery').getByRole('button',{name:'닫기',exact:true}).click();
  const guard=await page.evaluate(()=>window.eval(`(async()=>{
    const button=document.createElement('button');button.textContent='JPEG 저장';let calls=0;
    const action=async()=>{calls++;await new Promise(r=>setTimeout(r,40));};
    await Promise.all([runReportExportAction(button,action),runReportExportAction(button,action)]);
    return {calls,disabled:button.disabled,label:button.textContent};
  })()`));
  assert.deepEqual(guard,{calls:1,disabled:false,label:'JPEG 저장'});
  await page.evaluate(()=>window.eval('isIOSLikeDevice=()=>false'));
  const download=page.waitForEvent('download');await page.evaluate(()=>window.eval('saveWorklogReportPng()'));
  assert.ok((await download).suggestedFilename().endsWith('.png'));
  await page.evaluate(()=>window.eval(`
    isIOSLikeDevice=()=>true;
    document.getElementById('worklogReportSheet').hidden=false;
    document.getElementById('worklogReportSheet').classList.add('is-open');
  `));
  assert.equal(await page.locator('#worklogReportImageButton').isVisible(),false);
  await page.locator('#worklogReportSheet [data-file-options]').click();
  await page.locator('#worklogFormats [data-shortcut]').click();
  assert.ok(await page.locator('#shortcutDialog').isVisible());
  await page.locator('#shortcutClose').click();
  assert.ok(await page.locator('#worklogReportSheet').isVisible());
  await page.locator('#worklogReportImageButton').click();
  await page.locator('#reportFileDelivery').waitFor({state:'visible'});
  assert.equal(await page.locator('#worklogReportImageButton').isDisabled(),false);
  await page.locator('#reportFileDelivery').getByRole('button',{name:'닫기',exact:true}).click();
  await page.evaluate(()=>Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false}));
  await page.locator('#worklogReportShareButton').click();
  await page.locator('#reportFileDelivery').waitFor({state:'visible'});
  assert.equal(await page.locator('#reportFileDelivery a[download]').count(),2);
  assert.equal(await page.locator('#reportFileDelivery button').count(),1,'unsupported file sharing retains real file links');
  console.log('PASS',width,'general/fitness JPEG PNG PDF; fresh-tap share; denied/cancel fallback; offline; duplicate lock; desktop download');
  await page.close();
 }
} finally {await browser?.close();server.kill();}})().catch(e=>{console.error(e);process.exitCode=1;});
