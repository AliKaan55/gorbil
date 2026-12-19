const $=id=>document.getElementById(id), panels=[...document.querySelectorAll('aside')],inputs=[...document.querySelectorAll('#setup input')]
for(const name of ['Kapadokya','Lionel Messi','Kaplan','Baklava']){
 const img=new Image()
 img.src=cards.find(c=>c.answer===name).file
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
function fitPhoto(){
 const img=$('photo')
 if(!img.naturalWidth||!img.naturalHeight||$('game').hidden)return
 const stage=img.parentElement
 const profile=document.documentElement.dataset.display
 const phone=profile==='phone'
 const available=Math.min(stage.clientWidth*(phone ? .90:.98),stage.clientHeight*(phone ? .86:.98)*img.naturalWidth/img.naturalHeight)
 const limit=profile==='desktop'&&!img.src.endsWith('.svg')?Math.max(img.naturalWidth*1.22,available*.65):available
 img.style.width=Math.floor(Math.min(available,limit))+'px'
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
function start(){
 room?.begin()
 players=inputs.map(input=>({name:input.value.trim(),ms:30000,points:0}))
 active=starter
 pool=selected.size?[...selected].flatMap(name=>categories.get(name)):cards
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
 $('pause').disabled=true
 img.onload=()=>{
  fitPhoto()
  img.style.visibility='visible'
  $('pause').disabled=false
  last=performance.now()
  running=true
  room?.ready()
 }
 img.onerror=()=>{log.pop();pool=pool.filter(c=>c!==card);showCard()}
 concealAnswer(img,card)
 img.style.visibility='hidden'
 img.src=card.file
 if(deck.length)new Image().src=deck.at(-1).file
}
function draw(){
 panels.forEach((el,i)=>{
 const ms=players[i].ms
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
