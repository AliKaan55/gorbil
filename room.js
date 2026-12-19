room=(()=>{
 const prefix='gorbil-ak55-v1-'
 const number=n=>String(crypto.getRandomValues(new Uint32Array(1))[0]%10**n).padStart(n,'0')
 let peer,link,candidate,code,mode='local',hosting=false,phase='idle',version=0
 let seen=0,previous=null,remote=null,deadline,handshake,waiting=false
 const status=text=>$('roomStatus').textContent=text
 const send=data=>{if(link?.open)link.send(data)}
 function lobby(message){
  screen('lobby')
  $('code').textContent=code.slice(0,3)+' '+code.slice(3)
  $('qr').hidden=true
  $('launch').hidden=true
  $('confirmJudge').hidden=true
  status(message)
 }
 function choose(id){
  mode=id
  for(const name of ['local','host','judge'])$(name).setAttribute('aria-pressed',String(name===id))
  $('setup').hidden=id==='judge'
  $('join').hidden=id!=='judge'
  $('startGame').textContent=id==='host'?'Oda oluştur':'Oyuna başla'
  if(id==='judge')$('digits').focus()
 }
 for(const id of ['local','host','judge'])$(id).onclick=()=>choose(id)
 function clear(){
  questionId++;prefetch([])
  clearTimeout(deadline);clearTimeout(handshake)
  const old=peer
  peer=link=candidate=previous=remote=null
  hosting=waiting=false
  phase='idle'
  old?.destroy()
  $('game').classList.remove('hosted')
  $('resume').disabled=$('again').disabled=false
  $('pauseTitle').textContent='Oyun durdu'
  $('original').removeAttribute('src')
  $('answer').textContent=''
 }
 function leave(){
  clear()
  if($('paused').open)$('paused').close()
  screen('home')
  if(location.hash.startsWith('#hakem='))history.replaceState(null,'',location.pathname+location.search)
 }
 $('leave').onclick=$('disconnect').onclick=leave
 function fail(message){clear();lobby(message)}
 function openPeer(host){
  if(!window.Peer||!window.RTCPeerConnection)return fail('Bu tarayıcı oda bağlantısını desteklemiyor. Güncel bir tarayıcı deneyin.')
  const p=peer=new Peer(host?prefix+code:undefined,{secure:true})
  deadline=setTimeout(()=>{if(peer===p)fail('Bağlantı kurulamadı. Kodu kontrol edip aynı Wi-Fi ağında yeniden deneyin.')},25000)
  p.on('error',err=>{
   if(peer!==p||link?.open)return
   if(host&&phase!=='idle')return
   fail(err.type==='peer-unavailable'?'Oda bulunamadı. TV’deki kodu kontrol edin.':'Oda bağlantısı kurulamadı. Menüye dönüp tekrar deneyin.')
  })
  p.on('disconnected',()=>{
   if(peer===p&&!p.destroyed) setTimeout(()=>{if(peer===p&&p.disconnected&&!p.destroyed)p.reconnect()},1500)
  })
  p.on('connection',c=>{
   if(!host||peer!==p||link||candidate){c.close();return}
   candidate=c
   handshake=setTimeout(()=>{if(candidate===c)reject()},45000)
   c.on('open',()=>{
    if(candidate!==c)return c.close()
    const pin=number(4)
    c.send({kind:'pin',pin})
    status('Hakemde de '+pin+' yazıyorsa onayla.')
    $('confirmJudge').hidden=false
    $('qr').hidden=true
   })
   const cancel=()=>{if(candidate===c){candidate=null;invite()}}
   c.on('close',cancel);c.on('error',cancel)
  })
  p.on('open',()=>{
   if(p!==peer)return
   if(host){clearTimeout(deadline);invite();return}
   const c=p.connect(prefix+code,{reliable:true,serialization:'json'})
   link=c
   c.on('open',()=>{seen=Date.now();status('TV onayı bekleniyor…')})
   listen(c)
  })
 }
 function invite(){
  lobby('Hakem QR kodunu tarasın veya Hakem ol ekranına bu kodu girsin.')
  if(location.protocol.startsWith('http')&&window.RoomQR){
   const url=location.href.split('#')[0]+'#hakem='+code
   RoomQR.toCanvas($('qr'),url,{width:280,margin:3},err=>{if(!err&&hosting&&!candidate&&!link)$('qr').hidden=false})
  }
 }
 function create(){
  clear();hosting=true;$('launch').onclick=launch;$('again').disabled=false;code=number(6)
  $('game').classList.add('hosted')
  lobby('Oda açılıyor…');openPeer(true)
 }
 $('join').onsubmit=e=>{
  e.preventDefault()
  code=$('digits').value
  if(!/^\d{6}$/.test(code))return
  clear();lobby('TV’ye bağlanıyor…');openPeer(false)
 }
 function reject(){
  const c=candidate;candidate=null;c?.close();invite()
 }
 $('deny').onclick=reject
 $('accept').onclick=()=>{
  if(!candidate?.open)return
  $('again').disabled=false
  clearTimeout(handshake)
  link=candidate;candidate=null;seen=Date.now()
  listen(link)
  $('confirmJudge').hidden=true
  $('launch').hidden=false
  $('launch').textContent=phase==='paused'?'Maça devam et':phase==='end'?'Rövanş':'Maçı başlat'
  status('Hakem bağlandı. '+inputs.map(i=>i.value.trim()).join(' • '))
  sync()
 }
 function launch(){
  if(!link?.open)return
  if(phase==='paused'){screen('game');fitPhoto();$('resume').disabled=false;$('resume').click()}
  else if(phase==='end')$('again').click()
  else if(phase==='idle')start()
 }
 $('launch').onclick=launch
 function sync(){
  if(!hosting||!link?.open)return
  const current=phase==='idle'?null:log.at(-1)
  send({kind:'state',phase,version,active,players:phase==='idle'?null:players,
   next:current&&phase!=='end'?upcoming():[],file:current?.file,undo:!!previous,reason:phase==='end'?$('winner').textContent:''})
 }
 function change(next){phase=next;version++;sync()}
 function lost(c){
  if(c!==link)return
  link=null;c.close()
  if(!hosting)return fail('TV bağlantısı kesildi. Aynı kodla tekrar katılabilirsin.')
  if(phase==='play')tick()
  running=false
  if(phase==='play'||phase==='loading')phase='paused'
  if($('paused').open)$('paused').close()
  $('resume').disabled=true
  $('again').disabled=true
  invite()
  status('Hakem bağlantısı kesildi. '+(phase==='paused'?'Süre durdu. ':'')+'Tekrar bağlanmak için kodu kullan.')
 }
 function listen(c){
  const drop=()=>lost(c)
  c.on('close',drop);c.on('error',drop)
  c.on('data',msg=>{
   if(c!==link||!msg)return
   seen=Date.now()
   if(hosting){
    if(msg.kind==='hidden'&&phase==='play')decide('pause')
    if(msg.kind==='call'&&msg.version===version)decide(msg.action)
    return
   }
   if(msg.kind==='pin'){
    clearTimeout(deadline)
    status('Eşleşme numarası '+msg.pin+' • TV’den onay bekleniyor.')
   }
   if(msg.kind==='state'){clearTimeout(deadline);render(msg)}
  })
 }
 function decide(action){
  if(!link?.open)return
  if(action==='start'&&['idle','end'].includes(phase))return launch()
  if(action==='resume'&&phase==='paused')return $('resume').click()
  if(phase!=='play')return
  if(action==='pause')return $('pause').click()
  if(!tick())return
  if(action==='undo'&&previous){
   players=previous.players;active=previous.active
   deck=previous.deck;log=previous.log;previous=null
   showCard();return
  }
  if(!['yes','pass','wrong'].includes(action))return
  previous={players:players.map(p=>({...p})),active,deck:[...deck,log.at(-1)],log:log.slice(0,-1)}
  const p=players[active]
  if(action==='yes')p.points++
  else p.ms=Math.max(0,p.ms-(action==='pass'?1000:3000))
  advance(action!=='yes')
 }
 const byFile=new Map(cards.map(c=>[c.file,c]))
 function render(s){
  if(s.phase==='idle'){
   remote=s;waiting=false
   status('Bağlantı hazır. Maçı sen veya TV’deki oyuncular başlatabilir.')
   $('launch').hidden=false
   $('launch').textContent='Maçı başlat'
   $('launch').onclick=()=>call('start')
   return
  }
  if(document.hidden&&s.phase==='play')send({kind:'hidden'})
  if(!$('ref').hidden&&remote?.version===s.version){
   updateScores(s);return
  }
  screen('ref');remote=s;waiting=false
  updateScores(s)
  const card=byFile.get(s.file)
  $('refTurn').textContent=s.phase==='end'?s.reason:s.phase==='paused'?'Maç durdu':'Sıradaki oyuncu · '+s.players[s.active].name
  $('refCategory').textContent=card?.category||''
  $('answer').textContent=card?.answer||'Görsel hazırlanıyor…'
  if(card&&$('original').getAttribute('src')!==card.file){
   const img=$('original')
   img.style.visibility='hidden'
   img.onload=()=>{img.style.visibility='visible'}
   img.fetchPriority='high'
   img.src=card.file
  }
  if(Array.isArray(s.next))prefetch(s.next.slice(0,10).filter(file=>byFile.has(file)))
  $('hold').textContent=s.phase==='end'?'Rövanş':s.phase==='paused'?'Devam et':'Durdur'
  for(const b of $('decisions').children)b.disabled=s.phase!=='play'
  $('undo').disabled=!s.undo||s.phase!=='play'
  $('hold').disabled=s.phase==='loading'
 }
 function updateScores(s){
  s.players.forEach((p,i)=>{
   const b=$('refScores').children[i]
   b.classList.toggle('active',s.active===i&&s.phase!=='end')
   b.classList.toggle('urgent',s.active===i&&p.ms>0&&p.ms<=5000)
   b.classList.toggle('still',s.phase!=='play')
   b.textContent=p.name+' · '+p.points+' puan\n'+(Math.ceil(p.ms/100)/10).toFixed(1).replace('.',',')+' sn'
  })
 }
 function call(action){
  if(waiting||!remote||!link?.open)return
  waiting=true
  send({kind:'call',action,version:remote.version})
 }
 $('decisions').onclick=e=>{const action=e.target.closest('button')?.dataset.call;if(action)call(action)}
 $('undo').onclick=()=>call('undo')
 $('hold').onclick=()=>call(remote?.phase==='end'?'start':remote?.phase==='paused'?'resume':'pause')
 setInterval(()=>{
  if(!link?.open)return
  if(Date.now()-seen>4000)return lost(link)
  if(hosting)sync()
  else send({kind:'ping'})
 },400)
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden||!link?.open)return
  if(!hosting)send({kind:'hidden'})
  else if(phase==='play')decide('pause')
 })
 window.addEventListener('pagehide',()=>{if(link)lost(link)})
 const match=location.hash.match(/^#hakem=(\d{6})$/)
 if(match){choose('judge');$('digits').value=match[1];$('join').requestSubmit()}
 return {get hostSelected(){return mode==='host'},get hosting(){return hosting},get connected(){return !!link?.open},
 create,leave,begin(){if(hosting){previous=null;phase='loading'}},
 loading(){if(hosting)change('loading')},
 ready(){if(hosting){if(!link){running=false;phase='paused'}else {change('play');if(document.hidden)decide('pause')}}},
 end(){if(hosting){phase='end';version++;queueMicrotask(sync)}},
 paused(){if(hosting)change('paused')},resume(){if(hosting)change('play')}}
})()
