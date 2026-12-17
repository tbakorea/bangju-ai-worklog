(function(root) {
  function brief(data) {
    const {date,time,occupied,total,renew,expired,conflicts,unmatched} = data;
    const basis = date+" "+time+" KST · 영업 지점 전체 · 14일 내 만료 "+renew+"건";
    const label = "워크베이스 운영 현황";
    const base = {key:"workbase",linked:true,label,basis};
    if(conflicts || unmatched || expired) return {...base,id:conflicts?"seat":expired?"status":"catalog",
      title:"중복 배정 "+conflicts+"건 · 대조 필요 "+unmatched+"건 · 기한 경과 "+expired+"건",
      action:"공실 안내 전에 좌석표와 계약 종료일을 대조하고, 확인된 자리만 상담 목록에 올리세요."};
    const vacant = total-occupied;
    return {...base,id:renew?"renew":vacant?"vacancy":undefined,linked:Boolean(renew||vacant),
      title:"사용 "+occupied+" / "+total+"석 · 가동률 "+(100*occupied/total).toFixed(1)+"% · 공실 "+vacant+"석",
      action:renew?"만료일이 가까운 계약부터 연장 의사를 확인하고 다음 연락일을 기록하세요.":vacant?
      "바로 안내 가능한 공실 한 곳을 골라 최근 문의 조건과 맞는지 확인하세요.":"현재 만석입니다. 다음 입주 문의에 대비해 대기 순서를 확인하세요."};
  }
  function create(read) {
    let entry;
    const peek = key => entry?.key===key && entry.until>Date.now() ? entry.value : null;
    function load(key,token) {
      if(entry?.key===key && (entry.pending || entry.until>Date.now())) return entry.promise;
      const current = entry = {key,pending:true};
      current.promise = Promise.resolve().then(()=>read(token)).then(data=>{
        if(entry!==current || data.date!==key.slice(0,10)) return null;
        current.value = brief(data);
        return current.value;
      }).catch(()=>null).finally(()=>{
        current.pending=false;
        current.until=Date.now()+(current.value?60000:15000);
      });
      return current.promise;
    }
    return {load,peek,clear(){entry=null;}};
  }
  root.WorkbaseLive = {brief,create};
})(typeof window==="undefined"?module.exports:window);
