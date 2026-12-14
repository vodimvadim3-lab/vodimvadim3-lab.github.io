const {chromium}=require('playwright')
const assert=require('node:assert/strict')
const url=require('node:url').pathToFileURL(require('node:path').resolve('index.html')).href
;(async()=>{
 const b=await chromium.launch({channel:'msedge'})
 try{
 for(const width of [320,390,768,1440]){
 const p=await b.newPage({viewport:{width,height:900}})
 p.setDefaultTimeout(3000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto(url)
 assert.equal(await p.locator('.case img').evaluateAll(imgs=>imgs.filter(i=>i.naturalWidth>0).length),2)
 assert.match(await p.locator('.contact').getAttribute('href'),/^mailto:racccon1532@gmail[.]com/)
 const fits=async()=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await fits()
 for(const btn of await p.locator('button').all())await btn.click()
 assert.match(await p.locator('output').first().innerText(),/99.00/)
 assert.match(await p.locator('output').last().innerText(),/python — 2/)
 await p.locator('.feature a').click()
 await p.locator('[type=text]').fill('Проверка')
 await p.locator('button').click()
 await p.locator('article').filter({hasText:'Проверка'}).locator('select').selectOption('Готово')
 await p.reload()
 await p.locator('section:last-child article').filter({hasText:'Проверка'}).waitFor()
 await fits()
 assert.deepEqual(errors,[])
 console.log(width,'OK')
 await p.close()
 }
 }finally{await b.close()}
})()
