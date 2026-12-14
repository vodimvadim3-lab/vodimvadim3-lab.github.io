const $ = id => document.getElementById(id)
const backend = location.port === '5051'
const store = 'studio-demo-v1'
const rooms = {Light:[75,'Дневной свет · 65 м²'], Loft:[95,'Кирпич · 90 м²'], Paper:[55,'Цветные фоны · 40 м²']}
const iso = date => [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
const shift = (day,n) => {
  const d = new Date(day+'T12:00:00')
  d.setDate(d.getDate()+n)
  return iso(d)
}
const format = (day,opts) => new Date(day+'T12:00:00').toLocaleDateString('ru-RU',opts)
const clock = h => String(h).padStart(2,'0')+':00'
const today = iso(new Date())
let day = shift(today,1), first=day, room='Light', start=10, rows=[], busy=false
const duration = () => Number($('hours').value)
const total = () => rooms[room][0]*duration()+($('gear').checked?30:0)
$('mode').textContent = backend?'Локальный сервер · SQLite':'Демо · Данные в этом браузере'
$('date').min=today
$('date').max=shift(today,365)
function button(text,active,action){
  const b=document.createElement('button')
  b.textContent=text
  if(active!==null)b.setAttribute('aria-pressed',active)
  b.onclick=action
  return b
}
function free(hour,items=rows){
  return hour+duration()<=21 && !(day===today && hour<=new Date().getHours()) &&
    !items.some(x=>x.day===day && x.room===room && x.start<hour+duration() && x.start+x.hours>hour)
}
function render(){
  $('rooms').replaceChildren(...Object.entries(rooms).map(([key,[price,label]])=>{
    const b=button('',key===room,()=>{room=key;render()})
    b.innerHTML='<strong>'+key+'</strong><span>'+label+'</span><br>'+price+' BYN/ч'
    return b
  }))
  $('date').value=first
  $('month').textContent=format(day,{month:'long',year:'numeric'})
  $('days').replaceChildren(...Array.from({length:7},(_,i)=>{
    const d=shift(first,i)
    const b=button(format(d,{weekday:'short'}),day===d,()=>{day=d;render()})
    const num=document.createElement('b')
    num.textContent=d.slice(-2)
    b.append(num)
    b.title=format(d)
    return b
  }))
  const times=Array.from({length:13-duration()},(_,i)=>9+i)
  if(!times.includes(start)||!free(start))start=times.find(t=>free(t))
  $('slots').replaceChildren(...times.map(t=>{
    const b=button(clock(t),t===start,()=>{start=t;render()})
    b.disabled=!free(t)
    return b
  }))
  $('room').textContent='Зал '+room
  $('summary').textContent=start?format(day)+' · '+clock(start)+' — '+clock(start+duration()):'Нет мест. Выберите другой день или зал.'
  $('total').textContent=total()+' BYN'
  $('submit').disabled=!start||busy
  $('list').replaceChildren()
  if(!rows.length)$('list').textContent='Здесь появится ваша первая бронь.'
  for(const item of [...rows].sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start)){
    const row=document.createElement('div')
    row.className='row between line wrap'
    const title=document.createElement('strong')
    title.textContent=item.room+' · '+format(item.day)+' · '+clock(item.start)+'–'+clock(item.start+item.hours)
    const details=document.createElement('span')
    details.textContent=item.name+' · '+item.total+' BYN'+(item.gear?' · свет':'')
    const cancel=button('Отменить',null,()=>{
      if(confirm('Отменить бронь '+title.textContent+'?'))save(null,item.id)
    })
    cancel.disabled=busy
    row.append(title,details,cancel)
    $('list').append(row)
  }
}
async function api(path='',options={}){
  const response=await fetch('/api/bookings'+path,options)
  if(!response.ok)throw Error(response.status===409?'Время уже занято. Выберите другой интервал.':'Не удалось обновить бронь')
  return response.status===204?null:response.json()
}
const read=()=>backend?api():JSON.parse(localStorage.getItem(store)||'[]')
async function load(){
  try{rows=await read();render()}catch{$('status').textContent='Не удалось прочитать данные. Проверьте доступ к хранилищу.'}
}
async function save(item,id){
  if(busy)return
  busy=true
  render()
  try{
    if(backend){
      if(item)await api('',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(item)})
      else await api('/'+id,{method:'DELETE'})
    }else{
      const latest=read()
      if(item&&!free(item.start,latest))throw Error('Это время уже занято.')
      localStorage.setItem(store,JSON.stringify(item?[...latest,item]:latest.filter(x=>x.id!==id)))
    }
    $('status').textContent=item?'Бронь создана · '+item.room+' · '+format(item.day)+' в '+clock(item.start)+' · '+item.total+' BYN':'Бронь отменена. Время снова доступно.'
  }catch(error){$('status').textContent=error.message}
  finally{busy=false;await load()}
}
$('order').onsubmit=e=>{
  e.preventDefault()
  if(start)save({id:Date.now(),day,room,start,hours:duration(),name:$('client').value.trim(),gear:$('gear').checked,total:total()})
}
$('date').onchange=e=>{
  if(e.target.value&&e.target.validity.valid)first=day=e.target.value
  render()
}
$('gear').onchange=$('hours').onchange=render
window.addEventListener('storage',load)
load()
