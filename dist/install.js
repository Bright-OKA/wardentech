// Classic script for the original Z92 Chrome 64 browser.
(function(){
  'use strict';
  function el(id){return document.getElementById(id);}
  var timer,serial=0,expires=0;
  function display(active,message){
    el('notice').textContent=message||'';
    el('access').hidden=el('help').hidden=active;
    el('files').hidden=!active;
    el('submit').disabled=el('close').disabled=false;
    if(!active){clearInterval(timer);expires=0;}
  }
  function request(path,data,done){
    var id=++serial,x=new XMLHttpRequest();
    x.open(data?'POST':'GET','/api/v1/install/'+path,true);
    x.timeout=90000;
    if(data)x.setRequestHeader('Content-Type','application/json');
    x.onloadend=function(){if(id===serial)done(x.status,x.responseText);};
    x.send(data?JSON.stringify(data):null);
  }
  function tick(){
    var left=Math.ceil((expires-Date.now())/1000);
    if(left<=0){display(false,'Access expired. Create a new code on your computer.');return;}
    el('expiry').textContent='Download access remaining: '+Math.floor(left/60)+':'+('0'+left%60).slice(-2);
  }
  function check(){
    request('status',null,function(status,body){
      var time=0;
      try{time=JSON.parse(body).remaining;}catch(e){}
      if(status===200&&time>0){
        expires=Date.now()+time;clearInterval(timer);timer=setInterval(tick,1000);
        display(true,'');tick();
      }else display(false,status===401?'':'Could not check access. Connect to the internet and reload.');
    });
  }
  el('access').onsubmit=function(event){
    event.preventDefault();
    var code=el('code').value.replace(/[ -]/g,'');
    if(!/^[a-f0-9]{12}$/i.test(code)){display(false,'Enter all 12 characters.');return;}
    el('submit').disabled=true;el('notice').textContent='Checking code…';
    request('redeem',{code:code},function(status){
      if(status===204){el('code').value='';check();return;}
      display(false,status===429?'Too many attempts. Wait a minute.':status===401?'Code expired, already used or incorrect. Create a new code.':'Could not confirm access. Reload and try again.');
    });
  };
  el('close').onclick=function(){
    el('close').disabled=true;
    request('close',{},function(status){
      if(status===204||status===401)display(false,'Download access ended.');
      else display(true,'Could not end access. Reconnect and try again.');
    });
  };
  window.addEventListener('pageshow',function(e){if(e.persisted)check();});
  document.addEventListener('visibilitychange',function(){if(!document.hidden&&expires)tick();});
  check();
}());
