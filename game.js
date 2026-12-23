const $=id=>document.getElementById(id), panels=[...document.querySelectorAll('aside')],inputs=[...document.querySelectorAll('#setup input')]
for(const [i,name] of ['Kapadokya','Lionel Messi','Kaplan','Baklava'].entries()){
 const img=new Image()
 img.src='media-v1/menu'+i+'.webp'
 img.alt=name
 $('pictures').append(img)
}
$('count').textContent=new Set(cards.map(c=>c.category)).size+' kategori  •  '+cards.length+' görsel'
$('help').onclick=()=>document.querySelector('dialog').showModal()
const displayMode=$('displayMode')
function updateDisplay(){
 const w=window.innerWidth,h=window.innerHeight
 const phone=w<=800 || (h<=570 && w<=1024)
 const automatic=w>=1920 && h>=900 && w>h?'tv':'desktop'
 document.documentElement.dataset.display=phone?'phone':displayMode.value==='auto'?automatic:displayMode.value
 fitPhoto()
}
function photoWidth(native,available,profile,vector,screenWidth,pixelRatio=1){
 if(vector)return Math.floor(available)
 const tv=profile==='tv',phone=profile==='phone'
 const floor=tv?.55:phone?.78:.65
 const scale=tv?1.3*Math.max(1,screenWidth/2560):phone?1.4:1.22
 const limit=Math.max(native*scale/pixelRatio,available*floor)
 return Math.floor(Math.min(available,limit))
}
function fitPhoto(){
 const img=$('photo')
 if(!img.naturalWidth||!img.naturalHeight||$('game').hidden)return
 const stage=img.parentElement
 const profile=document.documentElement.dataset.display
 const phone=profile==='phone'
 const available=Math.min(stage.clientWidth*(phone ? .90:.98),stage.clientHeight*(phone ? .86:.98)*img.naturalWidth/img.naturalHeight)
 img.style.width=photoWidth(img.naturalWidth,available,profile,img.src.endsWith('.svg'),window.innerWidth,window.devicePixelRatio||1)+'px'
}
if(typeof window!=='undefined'){
 try{
  const saved=localStorage.getItem('gorbil.display')
  if(['desktop','tv'].includes(saved))displayMode.value=saved
 }catch{}
 displayMode.onchange=()=>{
  try{localStorage.setItem('gorbil.display',displayMode.value)}catch{}
  updateDisplay()
 }
 window.addEventListener('resize',updateDisplay)
 if(window.ResizeObserver)new ResizeObserver(fitPhoto).observe($('photo').parentElement)
 updateDisplay()
}
function screen(id){
 for(const section of document.querySelectorAll('section'))section.hidden=section.id!==id
 $('help').hidden=id==='game'
}
const mode=$('mode')
const categories=new Map()
for(const card of cards){
 if(!categories.has(card.category))categories.set(card.category,[])
 categories.get(card.category).push(card)
}
const selected=new Set(), choices=new Map()
function updateChoices(){
 const names=[...selected]
 const count=names.reduce((sum,name)=>sum+categories.get(name).length,0)
 mode.textContent=!names.length?'Rastgele · Tüm kategoriler':
  names.length<=2?names.join(' + '):names.length+' kategori · '+count+' görsel'
 $('pickCount').textContent=(names.length||categories.size)+' kategori · '+(count||cards.length)+' görsel'
 $('allCategories').ariaPressed=String(!names.length)
 for(const [name,button] of choices)button.ariaPressed=String(selected.has(name))
}
for(const name of [...categories.keys()].sort((a,b)=>a.localeCompare(b,'tr'))){
 const option=document.createElement('button')
 option.textContent=name
 const total=document.createElement('span')
 total.textContent=categories.get(name).length
 option.append(total)
 option.onclick=()=>{
  if(!selected.delete(name))selected.add(name)
  updateChoices()
 }
 choices.set(name,option)
 $('options').append(option)
}
$('allCategories').onclick=()=>{selected.clear();updateChoices()}
mode.onclick=()=>$('picker').showModal()
$('done').onclick=()=>$('picker').close()
updateChoices()
let room=null
let pool,players,active,deck,log,last,running=false,starter=0
function shuffle(list){
 for(let i=list.length-1;i>0;i--){
 const j=Math.floor(Math.random()*(i+1))
 ;[list[i],list[j]]=[list[j],list[i]]
 }
 return list
}
// Limit background traffic while keeping the next ten images in browser memory.
if(typeof navigator!=='undefined'&&'serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='127.0.0.1')){
 navigator.serviceWorker.register('./sw.js').catch(()=>{})
}
const warmImages=new Map()
let queue=[],inFlight=0,questionId=0
function prefetch(files){
 const wanted=new Set(files.slice(0,10))
 for(const file of warmImages.keys())if(!wanted.has(file))warmImages.delete(file)
 queue=[...wanted].filter(file=>!warmImages.has(file))
 pumpImages()
}
function pumpImages(){
 while(inFlight<2&&queue.length){
  const file=queue.shift()
  const img=new Image()
  img.fetchPriority='low'
  inFlight++
  warmImages.set(file,img)
  img.onload=img.onerror=()=>{
   img.onload=img.onerror=null
   if(!img.naturalWidth&&warmImages.get(file)===img)warmImages.delete(file)
   inFlight--
   pumpImages()
  }
  img.src=file
 }
}
function upcoming(){return deck.slice(-10).reverse().map(c=>c.file)}
// Open audio from a local gesture, including when the referee starts the match.
let countdownAudio
const sounded=[0,0]
function enableCountdown(){
 if(typeof window==='undefined')return
 try{
  const Audio=window.AudioContext||window.webkitAudioContext
  if(!Audio)return
  if(!countdownAudio)countdownAudio=new Audio()
  if(countdownAudio.state==='suspended')countdownAudio.resume().catch(()=>{})
 }catch{}
}
function countdownTone(second){
 const ctx=countdownAudio
 if(!ctx||ctx.state!=='running')return
 const t=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain()
 osc.frequency.value=second===1?1040:780
 gain.gain.setValueAtTime(0,t)
 gain.gain.linearRampToValueAtTime(.13,t+.012)
 gain.gain.exponentialRampToValueAtTime(.0001,t+.16)
 osc.connect(gain)
 gain.connect(ctx.destination)
 osc.start(t)
 osc.stop(t+.17)
}
// Shuffle before grouping so mixed categories have an equal chance for a shared answer.
function answerKey(name){
 return name.toLowerCase().normalize('NFD').replace(/ı/g,'i').replace(/[^a-z0-9]/g,'')
}
function matchPool(source){
 const chosen=new Map()
 for(const card of shuffle([...source])){
  const key=answerKey(card.answer)
  if(!chosen.has(key))chosen.set(key,card)
 }
 return [...chosen.values()]
}
function start(){
 sounded.fill(0)
 room?.begin()
 players=inputs.map(input=>({name:input.value.trim(),ms:30000,points:0}))
 active=starter
 pool=matchPool(selected.size?[...selected].flatMap(name=>categories.get(name)):cards)
 deck=shuffle([...pool])
 log=[]
 panels.forEach((el,i)=>{
 el.innerHTML='<b>'+(i+1)+'</b><h3></h3><div>Kalan süre</div><output></output><div class="track"><div></div></div><div>Doğru sayısı</div><strong>0</strong>'
 el.querySelector('h3').textContent=players[i].name
 })
 screen('game')
 showCard()
}
function showCard(){
 running=false
 if(!deck.length&&pool.length){
  deck=shuffle([...pool])
  if(deck.length>1&&deck.at(-1)===log.at(-1))deck.unshift(deck.pop())
 }
 const recent=new Set(log.slice(-12).map(c=>c.answer))
 if(deck.length&&recent.has(deck.at(-1).answer)){
  let i=deck.findIndex(c=>!recent.has(c.answer))
  if(i<0)i=deck.findIndex(c=>c.answer!==log.at(-1).answer)
  if(i>=0)deck.push(...deck.splice(i,1))
 }
 const card=deck.pop()
 if(!card)return finish()
 log.push(card)
 room?.loading()
 panels.forEach((el,i)=>{
 el.classList.toggle('active',i===active)
 el.querySelector('strong').textContent=players[i].points
 })
 $('turn').textContent='Sıra sende, '+players[active].name+'!'
 $('category').textContent=card.dish?'Dünya mutfakları · Hangi ülke?':card.category
 draw()
 const img=$('photo')
 const id=++questionId
 const first=log.length===1
 const prepareUntil=Date.now()+2200
 $('loadingCard').textContent=first?'Görseller hazırlanıyor…':'Görsel yükleniyor…'
 $('loadingCard').hidden=!first
 if(!first)setTimeout(()=>{if(id===questionId&&img.style.visibility==='hidden')$('loadingCard').hidden=false},180)
 $('pause').disabled=true
 img.fetchPriority='high'
 img.onload=()=>{
  if(typeof window!=='undefined'&&first)waitForBuffer()
  else reveal()
 }
 function waitForBuffer(){
  if(id!==questionId)return
  const next=deck.slice(-2)
  if(Date.now()<prepareUntil&&next.some(c=>!warmImages.get(c.file)?.naturalWidth)){
   setTimeout(waitForBuffer,70)
   return
  }
  reveal()
 }
 function reveal(){
  if(id!==questionId)return
  $('loadingCard').hidden=true
  fitPhoto()
  img.style.visibility='visible'
  $('pause').disabled=false
  last=performance.now()
  running=true
  draw()
  room?.ready()
 }
 img.onerror=()=>{log.pop();pool=pool.filter(c=>c!==card);showCard()}
 concealAnswer(img,card)
 img.style.visibility='hidden'
 img.src=card.file
 prefetch(upcoming())
}
function draw(){
 const remaining=Math.ceil(players[active].ms/1000)
 if(running&&remaining!==sounded[active]){
  sounded[active]=remaining
  if(remaining>0&&remaining<=5)countdownTone(remaining)
 }
 panels.forEach((el,i)=>{
 const ms=players[i].ms
 el.classList.toggle('urgent',i===active&&ms>0&&ms<=5000)
 el.querySelector('output').textContent=(Math.ceil(ms/100)/10).toFixed(1).replace('.',',')+' sn'
 el.querySelector('.track div').style.width=ms/300+'%'
 })
}
function advance(pass){
 if(!players[active].ms)return finish()
 if(!pass)active=1-active
 showCard()
}
function tick(){
 if(!running)return false
 const now=performance.now(),p=players[active]
 p.ms=Math.max(0,p.ms-(now-last))
 last=now
 if(!p.ms){finish();return false}
 return true
}
setInterval(()=>{if(tick())draw()},40)
$('actions').onclick=e=>{
 const action=e.target.closest('button')?.dataset.action
 if(room?.hosting||!['yes','pass'].includes(action)||!tick())return
 const p=players[active]
 if(action==='yes')p.points++
 else p.ms=Math.max(0,p.ms-1000)
 advance(action==='pass')
}
function finish(){
 questionId++;prefetch([])
 room?.end()
 running=false
 screen('end')
 const [a,b]=players
 const timedOut=players[active].ms===0
 $('winner').textContent=timedOut?players[1-active].name+' kazandı!':'Görsel yüklenemedi'
 $('reason').textContent=timedOut?players[active].name+' için süre doldu.':'Görsel dosyalarını kontrol edin.'
 $('scores').textContent=a.name+'  '+a.points+'  –  '+b.points+'  '+b.name
 $('historyList').replaceChildren()
 for(const card of log){
 const row=document.createElement('a')
 row.href=card.source
 row.target='_blank'
 row.rel='noopener'
 row.textContent=card.answer
 const image=new Image()
 image.src=card.file
 row.prepend(image)
 $('historyList').append(row)
 }
 document.querySelector('details').open=false
}
inputs.forEach(input=>input.oninput=()=>inputs.forEach(i=>i.setCustomValidity('')))
$('setup').onsubmit=e=>{
 e.preventDefault()
 const [a,b]=inputs
 for(const i of inputs)if(!i.value.trim()){i.setCustomValidity('Takma ad girin.');return i.reportValidity()}
 if(a.value.trim().toLocaleLowerCase('tr')===b.value.trim().toLocaleLowerCase('tr')){
 b.setCustomValidity('Farklı bir takma ad girin.');return b.reportValidity()
 }
 enableCountdown()
 starter=0
 if(room?.hostSelected)room.create()
 else start()
}
$('again').onclick=()=>{starter=1-starter;start()}
$('edit').onclick=()=>{room?.leave();screen('home')}

$('pause').onclick=()=>{
 if(!tick())return
 running=false
 draw()
 $('paused').showModal()
 room?.paused()
}
$('resume').onclick=()=>{
 if(room?.hosting&&!room.connected)return
 room?.resume()
 $('paused').close()
 last=performance.now()
 running=true
}
$('paused').oncancel=e=>{
 e.preventDefault()
 $('resume').click()
}
$('menu').onclick=()=>{
 questionId++;prefetch([])
 room?.leave()
 $('paused').close()
 screen('home')
}

// Apply only to the live question. Coordinates are percentages of the image.
function concealAnswer(img, card) {
 const {cover, mask, crop} = card
 img.style.maskImage = ''
 img.style.clipPath = ''
 img.style.transform = ''
 if (cover?.radius) {
  img.style.clipPath = 'ellipse('+cover.radius+'% '+cover.radius+'% at center)'
 } else if (cover?.boxes) {
  const cuts = cover.boxes.map(([x,y,w,h]) =>
   '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="black"/>'
  ).join('')
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><mask id="hide"><rect width="100" height="100" fill="white"/>'+cuts+'</mask><rect width="100" height="100" mask="url(#hide)"/></svg>'
  img.style.maskImage = 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'")'
 } else if (crop) {
  img.style.clipPath = 'inset(0 '+crop+'% 0 0)'
  img.style.transform = 'translateX('+crop/2+'%)'
 } else if (mask) {
  img.style.clipPath = 'inset(0 0 '+mask+'% 0)'
  img.style.transform = 'translateY('+mask/2+'%)'
 }
}

