// Renders upcoming Impact Elite events (Tactic Hours, The Lab, events featuring Danell) into any
// <ul class="ev-list" data-kinds="..." data-limit="N">. Times shown in Arizona time.
(function(){
  var lists=document.querySelectorAll('.ev-list:not([data-static])'); if(!lists.length) return;
  var esc=function(s){return String(s).replace(/[<>&"]/g,function(c){return {'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;'}[c];});};
  var tz={timeZone:'America/Phoenix'};
  var fm=new Intl.DateTimeFormat('en-US',Object.assign({month:'short'},tz));
  var fdy=new Intl.DateTimeFormat('en-US',Object.assign({day:'numeric'},tz));
  var fwd=new Intl.DateTimeFormat('en-US',Object.assign({weekday:'long',month:'long',day:'numeric'},tz));
  var ft=new Intl.DateTimeFormat('en-US',Object.assign({hour:'numeric',minute:'2-digit'},tz));
  function empty(ul){if(ul.hasAttribute('data-hide-empty')){ul.innerHTML='';return;}ul.innerHTML='<li class="ev-empty">New dates are posted soon. <a href="https://www.impactelitecoaching.com/events" target="_blank" rel="noopener">See the Impact Elite events calendar</a>.</li>';}
  function row(e){
    var s=new Date(e.start), en=new Date(e.end);
    var when=e.allDay?(fwd.format(s)+' to '+fwd.format(en).replace(/^\w+, /,'')+(e.venue?' · '+esc(e.venue):'')):(fwd.format(s)+' · '+ft.format(s)+' AZ time');
    return '<li><div class="ev-date"><span>'+fm.format(s)+'</span><strong>'+fdy.format(s)+'</strong></div>'+
      '<div class="ev-body"><p class="ev-kind">'+esc(e.kind)+'</p><h3>'+esc(e.title)+'</h3><p class="ev-when">'+when+'</p></div>'+
      '<a class="btn btn-forest small" href="'+encodeURI(e.url)+'" target="_blank" rel="noopener">Details</a></li>';
  }
  fetch('/.netlify/functions/impact-events').then(function(r){return r.json();}).then(function(d){
    lists.forEach(function(ul){
      var kinds=(ul.getAttribute('data-kinds')||'').split('|').filter(Boolean);
      var lim=+(ul.getAttribute('data-limit')||12);
      var ev=(d.events||[]).filter(function(e){return !kinds.length||kinds.indexOf(e.kind)>-1;}).slice(0,lim);
      if(!ev.length){empty(ul);return;}
      ul.innerHTML=ev.map(row).join('');
    });
  }).catch(function(){lists.forEach(empty);});
  // Hide Danell's own listed events once they're over
  document.querySelectorAll('[data-ends]').forEach(function(el){if(Date.parse(el.getAttribute('data-ends'))<Date.now())el.remove();});
  var mine=document.getElementById('myEvents'); if(mine&&!mine.querySelector('li')){var n=document.getElementById('myEventsEmpty'); if(n) n.hidden=false;}
})();
