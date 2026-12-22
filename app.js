(()=>{
  const canvas=document.getElementById('arena');
  const ctx=canvas.getContext('2d');
  const scoreEl=document.getElementById('score');
  const levelEl=document.getElementById('level');
  const bestEl=document.getElementById('best');
  const livesEl=document.getElementById('lives');
  const hint=document.getElementById('hint');
  const feedback=document.getElementById('feedback');
  const playBtn=document.getElementById('play');
  const shareBtn=document.getElementById('share');
  const sharePanel=document.getElementById('share-panel');
  const toast=document.getElementById('toast');
  const arena=canvas.parentElement;
  const homePlay=document.getElementById('home-play');
  const W=640,H=180;
  let state='ready',score=0,level=1,lives=3,best=0,pos=12,dir=1,last=0,raf=0,toastTimer=0;
  let target={x:270,w:100};
  try{best=Number(localStorage.getItem('pixelrush-best')||0)||0}catch(e){}
  bestEl.textContent=best;

  function zone(){
    target.w=Math.max(22,100-(level-1)*5.5);
    target.x=55+Math.random()*(W-110-target.w);
  }
  function draw(){
    ctx.clearRect(0,0,W,H);
    ctx.fillStyle='#fff9ef';ctx.fillRect(0,0,W,H);
    ctx.strokeStyle='#e7dfd2';ctx.lineWidth=1;
    for(let x=0;x<=W;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}
    ctx.fillStyle='#b9ed6570';ctx.fillRect(target.x,35,target.w,110);
    ctx.fillStyle='#75b943';ctx.fillRect(target.x,35,2,110);ctx.fillRect(target.x+target.w-2,35,2,110);
    ctx.fillStyle='#e9e2d7';ctx.fillRect(0,87,W,6);
    ctx.fillStyle='#c8ff42';ctx.shadowColor='#75b943';ctx.shadowBlur=18;ctx.fillRect(pos-3,58,6,64);ctx.shadowBlur=0;
    ctx.beginPath();ctx.arc(pos,90,7,0,Math.PI*2);ctx.fillStyle='#ff8c83';ctx.fill();
    ctx.fillStyle='#777b91';ctx.font='10px monospace';ctx.fillText('STOP',target.x+target.w/2-13,25);
  }
  function updateLives(){
    livesEl.replaceChildren();
    for(let i=0;i<3;i++){const dot=document.createElement('i');if(i>=lives)dot.className='off';livesEl.appendChild(dot)}
    livesEl.setAttribute('aria-label',lives+' vie'+(lives>1?'s':'')+' restante'+(lives>1?'s':''));
  }
  function reset(){
    cancelAnimationFrame(raf);state='ready';score=0;level=1;lives=3;pos=12;dir=1;
    scoreEl.textContent='0';levelEl.textContent='1';updateLives();zone();draw();
    sharePanel.hidden=true;hint.textContent='APPUIE POUR COMMENCER';
    feedback.textContent='Prêt à relever le défi ?';playBtn.hidden=false;
    playBtn.innerHTML='JOUER <span>↗</span>';
  }
  function start(){
    if(state==='running')return;
    score=0;level=1;lives=3;pos=12;dir=1;
    scoreEl.textContent='0';levelEl.textContent='1';updateLives();zone();
    sharePanel.hidden=true;state='running';hint.textContent='TAPE AU BON MOMENT';
    feedback.textContent='Concentre-toi…';playBtn.hidden=true;
    last=performance.now();cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
  }
  function loop(now){
    if(state!=='running')return;
    const dt=Math.min(32,now-last);last=now;
    const speed=150+level*22;pos+=dir*speed*dt/1000;
    if(pos>W-12){pos=W-12;dir=-1}else if(pos<12){pos=12;dir=1}
    draw();raf=requestAnimationFrame(loop);
  }
  function finish(){
    state='over';cancelAnimationFrame(raf);hint.textContent='PARTIE TERMINÉE';
    feedback.textContent='Score : '+score+' · '+(score>best?'NOUVEAU RECORD !':'Tu peux faire mieux !');
    if(score>best){best=score;bestEl.textContent=String(best);try{localStorage.setItem('pixelrush-best',String(best))}catch(e){}}
    sharePanel.hidden=false;playBtn.hidden=false;playBtn.innerHTML='REJOUER <span>↻</span>';
    sharePanel.scrollIntoView({behavior:'smooth',block:'nearest'});
  }
  function tap(){
    if(state==='ready'||state==='over'){start();return}
    if(state!=='running')return;
    const center=target.x+target.w/2,dist=Math.abs(pos-center);
    if(pos>=target.x&&pos<=target.x+target.w){
      score+=Math.max(1,Math.round(100-dist/2));level++;
      scoreEl.textContent=String(score);levelEl.textContent=String(level);
      feedback.textContent=['INCROYABLE !','BIEN JOUÉ !','TU GÈRES !','ENCORE !'][Math.floor(Math.random()*4)];
      zone();
    }else{
      lives--;updateLives();
      arena.classList.remove('hit-flash');void arena.offsetWidth;arena.classList.add('hit-flash');
      feedback.textContent='RATÉ ! Encore '+lives+' vie'+(lives>1?'s':'')+'.';
      if(lives<=0){finish();return}
      zone();
    }
    draw();
  }
  function showToast(message){
    toast.textContent=message;toast.classList.add('show');clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>toast.classList.remove('show'),2300);
  }
  homePlay.addEventListener('click',()=>{
    document.body.classList.add('game-active');
    window.setTimeout(()=>document.querySelector('.game-screen').scrollIntoView({behavior:'smooth',block:'start'}),80);
  });
  document.querySelectorAll('.extra-button').forEach(button=>button.addEventListener('click',()=>showToast('Une surprise arrive bientôt !')));
  playBtn.addEventListener('click',start);
  arena.addEventListener('pointerdown',event=>{event.preventDefault();tap()});
  shareBtn.addEventListener('click',async()=>{
    const message='J’ai fait '+score+' points sur PIXEL RUSH ⚡ Tu peux faire mieux ? '+location.href;
    if(navigator.share){try{await navigator.share({title:'PIXEL RUSH',text:message})}catch(error){if(error.name!=='AbortError')showToast('Partage indisponible pour le moment.')}}
    else if(navigator.clipboard&&window.isSecureContext){
      try{await navigator.clipboard.writeText(message);showToast('Défi copié ! Envoie-le à tes amis.')}
      catch(error){showToast('Impossible de copier le partage.')}
    }else showToast(message);
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&state==='running'){state='paused';cancelAnimationFrame(raf);feedback.textContent='Partie en pause';hint.textContent='RETOURNE DANS LE JEU POUR REPRENDRE'}
    else if(!document.hidden&&state==='paused'){state='running';hint.textContent='TAPE AU BON MOMENT';last=performance.now();raf=requestAnimationFrame(loop)}
  });
  reset();
})();