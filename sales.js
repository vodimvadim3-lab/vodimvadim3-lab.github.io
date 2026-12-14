const $=id=>document.getElementById(id)
const backend=location.port==='5051'
const money=n=>(n/100).toLocaleString('ru-RU',{maximumFractionDigits:2})
const pct=(n,total)=>total?(100*n/total).toFixed(1)+'%':'—'
let data=[], report=[]
$('mode').textContent=backend?'Обработка CSV · локальный Python':'CSV обрабатывается в браузере'
function splitCSV(text){
  const records=[]
  let row=[],value='',quoted=false,closed=false
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(quoted){
      if(c!=='"')value+=c
      else if(text[i+1]==='"'){value+='"';i++}
      else{quoted=false;closed=true}
    }else if(c===';'||c==='\n'||c==='\r'){
      row.push(value.trim())
      value='';closed=false
      if(c!==';'){
        if(row.length>1||row[0])records.push(row)
        row=[]
      }
    }else if(c==='"'&&!value&&!closed)quoted=true
    else if(closed||c==='"')throw Error('Проверьте кавычки в CSV')
    else value+=c
  }
  if(quoted)throw Error('Незакрытые кавычки')
  if(value||row.length)records.push([...row,value.trim()])
  return records
}
function parse(text){
  const records=splitCSV(text.replace(/^\uFEFF/,''))
  if(records.shift()?.join(';')!=='date;product;channel;qty;price;cost')throw Error('Заголовок не совпадает с шаблоном')
  if(!records.length||records.length>5000)throw Error('Требуется от 1 до 5000 строк')
  return records.map((row,i)=>{
    const [day,p,c,q,price,cost]=row
    const validDate=/^\d{4}-\d{2}-\d{2}$/.test(day)&&!day.startsWith('0000')&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day
    if(row.length!==6||!validDate||!p||!c||!(/^[1-9]\d{0,3}$/).test(q)||
       ![price,cost].every(v=>/^\d{1,6}([.,]\d{1,2})?$/.test(v)))throw Error('Ошибка в записи '+(i+2))
    const cents=v=>Math.round(Number(v.replace(',','.'))*100)
    return [day,p,c,+q,cents(price),cents(cost)]
  })
}
function reset(){
  $('channel').value=''
  $('from').value=data[0][0]
  $('to').value=data.at(-1)[0]
  render()
}
function render(){
  const products=new Map(),days=new Map(),channels=new Map()
  const add=(map,key,value)=>map.set(key,(map.get(key)||0)+value)
  let revenue=0,profit=0
  for(const [day,p,c,q,price,cost] of data){
    if(day<$('from').value||day>($('to').value||'9999-12-31')||($('channel').value&&c!==$('channel').value))continue
    const sale=q*price,delta=q*(price-cost)
    revenue+=sale;profit+=delta
    add(days,day,sale);add(channels,c,sale)
    const product=products.get(p)||{name:p,qty:0,revenue:0,profit:0}
    product.qty+=q;product.revenue+=sale;product.profit+=delta
    products.set(p,product)
  }
  $('revenue').textContent=money(revenue)
  $('profit').textContent=money(profit)
  $('profit').classList.toggle('neg',profit<0)
  $('margin').textContent=pct(profit,revenue)
  $('plot').replaceChildren()
  $('point').textContent=''
  if(!days.size)$('plot').textContent='Нет продаж за выбранный период'
  const max=Math.max(1,...days.values())
  for(const [d,n] of days){
    const bar=document.createElement('button')
    const fill=document.createElement('i')
    fill.style.height=(84*n/max)+'%'
    bar.append(fill,d.slice(-2))
    bar.title=d.split('-').reverse().join('.')+' · '+money(n)+' BYN'
    bar.setAttribute('aria-label',bar.title)
    bar.onfocus=bar.onmouseenter=bar.onclick=()=>$('point').textContent=bar.title
    $('plot').append(bar)
  }
  $('shares').replaceChildren()
  for(const [name,n] of [...channels].sort((a,b)=>b[1]-a[1])){
    const box=document.createElement('div')
    box.className='wrap'
    const progress=document.createElement('progress')
    progress.max=revenue||1;progress.value=n
    box.append(name+' · '+money(n)+' BYN · '+pct(n,revenue),progress)
    $('shares').append(box)
  }
  const key=$('sort').value
  report=[...products.values()].sort((a,b)=>b[key]-a[key])
  $('results').replaceChildren()
  for(const item of report){
    const tr=$('results').insertRow()
    for(const val of [item.name,item.qty,money(item.revenue),money(item.profit),pct(item.profit,item.revenue)])
      tr.insertCell().textContent=val
    if(item.profit<0)tr.className='neg'
  }
  $('download').disabled=!report.length
}
let revision=0
async function load(file){
  const id=++revision
  try{
    if(file?.size>2000000)throw Error('Файл больше 2 МБ')
    const text=file?new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()):example
    let rows
    if(backend){
      const response=await fetch('/api/sales',{method:'POST',body:text})
      rows=await response.json()
      if(!response.ok)throw Error(rows.error)
    }else rows=parse(text)
    if(id!==revision)return
    data=rows.sort((a,b)=>a[0].localeCompare(b[0]))
    $('channel').replaceChildren(new Option('Все каналы',''),...[...new Set(data.map(row=>row[2]))].map(c=>new Option(c,c)))
    $('status').textContent=(file?file.name:'Демо · Кофейный магазин')+' · '+rows.length+' записей'
    reset()
  }catch(e){if(id===revision)$('status').textContent='Загрузка не удалась. '+e.message+'. Предыдущие данные сохранены.'}
}
$('download').onclick=()=>{
  const escape=v=>'"'+String(v).replace(/^(?=[=+@-])/,"'").replaceAll('"','""')+'"'
  const rows=report.map(r=>[escape(r.name),r.qty,(r.revenue/100).toFixed(2),(r.profit/100).toFixed(2),pct(r.profit,r.revenue)].join(';'))
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\uFEFFТовар;Шт;Выручка;Прибыль;Маржа\r\n'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  a.download='report.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
$('upload').onclick=()=>$('file').click()
$('file').onchange=e=>{if(e.target.files.length)load(e.target.files[0]);e.target.value=''}
$('sample').onclick=()=>load()
$('print').onclick=()=>window.print()
$('reset').onclick=reset
for(const key of ['channel','from','to','sort'])$(key).onchange=render
// Embedded so the demo also works from file://.
const example="date;product;channel;qty;price;cost\r\n2026-11-01;Кофе Бразилия;Магазин;5;32;18\r\n2026-11-01;Дрип-пакеты;Маркетплейс;3;19;10\r\n2026-11-01;Кружка Stone;Сайт;3;47;26\r\n2026-11-01;Воронка V60;Магазин;4;54;38\r\n2026-11-01;Фильтры;Маркетплейс;1;14;8\r\n2026-11-02;Кофе Бразилия;Маркетплейс;9;32;18\r\n2026-11-02;Дрип-пакеты;Сайт;6;19;10\r\n2026-11-02;Кружка Stone;Магазин;3;47;26\r\n2026-11-02;Воронка V60;Маркетплейс;4;54;38\r\n2026-11-02;Фильтры;Сайт;1;14;8\r\n2026-11-03;Кофе Бразилия;Сайт;6;32;18\r\n2026-11-03;Дрип-пакеты;Магазин;6;19;10\r\n2026-11-03;Кружка Stone;Маркетплейс;4;47;26\r\n2026-11-03;Воронка V60;Сайт;2;54;38\r\n2026-11-03;Фильтры;Магазин;1;14;8\r\n2026-11-04;Кофе Бразилия;Магазин;12;32;18\r\n2026-11-04;Дрип-пакеты;Маркетплейс;6;19;10\r\n2026-11-04;Кружка Stone;Сайт;4;47;26\r\n2026-11-04;Воронка V60;Магазин;3;54;38\r\n2026-11-04;Фильтры;Маркетплейс;2;14;8\r\n2026-11-05;Кофе Бразилия;Маркетплейс;10;32;18\r\n2026-11-05;Дрип-пакеты;Сайт;6;19;10\r\n2026-11-05;Кружка Stone;Магазин;5;47;26\r\n2026-11-05;Воронка V60;Маркетплейс;5;54;38\r\n2026-11-05;Фильтры;Сайт;2;14;8\r\n2026-11-06;Кофе Бразилия;Сайт;19;32;18\r\n2026-11-06;Дрип-пакеты;Магазин;11;19;10\r\n2026-11-06;Кружка Stone;Маркетплейс;6;47;26\r\n2026-11-06;Воронка V60;Сайт;6;54;38\r\n2026-11-06;Фильтры;Магазин;3;14;8\r\n2026-11-07;Кофе Бразилия;Магазин;14;32;18\r\n2026-11-07;Дрип-пакеты;Маркетплейс;10;19;10\r\n2026-11-07;Кружка Stone;Сайт;6;47;26\r\n2026-11-07;Воронка V60;Магазин;4;54;38\r\n2026-11-07;Фильтры;Маркетплейс;2;14;8\r\n2026-11-08;Кофе Бразилия;Маркетплейс;9;32;18\r\n2026-11-08;Дрип-пакеты;Сайт;4;19;10\r\n2026-11-08;Кружка Stone;Магазин;3;47;26\r\n2026-11-08;Воронка V60;Маркетплейс;2;54;38\r\n2026-11-08;Фильтры;Сайт;1;14;8\r\n2026-11-09;Кофе Бразилия;Сайт;15;32;18\r\n2026-11-09;Дрип-пакеты;Магазин;8;19;10\r\n2026-11-09;Кружка Stone;Маркетплейс;7;47;26\r\n2026-11-09;Воронка V60;Сайт;6;54;38\r\n2026-11-09;Фильтры;Магазин;3;14;8\r\n2026-11-10;Кофе Бразилия;Магазин;12;32;18\r\n2026-11-10;Дрип-пакеты;Маркетплейс;8;19;10\r\n2026-11-10;Кружка Stone;Сайт;4;47;26\r\n2026-11-10;Воронка V60;Магазин;5;54;38\r\n2026-11-10;Фильтры;Маркетплейс;2;14;8\r\n2026-11-11;Кофе Бразилия;Маркетплейс;17;32;18\r\n2026-11-11;Дрип-пакеты;Сайт;11;19;10\r\n2026-11-11;Кружка Stone;Магазин;7;47;26\r\n2026-11-11;Воронка V60;Маркетплейс;5;54;38\r\n2026-11-11;Фильтры;Сайт;3;14;8\r\n2026-11-12;Кофе Бразилия;Сайт;14;32;18\r\n2026-11-12;Дрип-пакеты;Магазин;7;19;10\r\n2026-11-12;Кружка Stone;Маркетплейс;4;47;26\r\n2026-11-12;Воронка V60;Сайт;3;54;38\r\n2026-11-12;Фильтры;Магазин;2;14;8\r\n2026-11-13;Кофе Бразилия;Магазин;21;32;18\r\n2026-11-13;Дрип-пакеты;Маркетплейс;11;19;10\r\n2026-11-13;Кружка Stone;Сайт;9;47;26\r\n2026-11-13;Воронка V60;Магазин;8;54;38\r\n2026-11-13;Фильтры;Маркетплейс;4;14;8\r\n2026-11-14;Кофе Бразилия;Маркетплейс;24;32;18\r\n2026-11-14;Дрип-пакеты;Сайт;14;19;10\r\n2026-11-14;Кружка Stone;Магазин;8;47;26\r\n2026-11-14;Воронка V60;Маркетплейс;8;54;38\r\n2026-11-14;Фильтры;Сайт;4;14;8"
load()
