function prices(text) {
  const best = new Map()
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return
    const split = line.lastIndexOf(';')
    const name = line.slice(0, split).trim()
    const price = line.slice(split + 1).trim().replace(',', '.')
    if (split < 1 || !name || !/^\d{1,9}(\.\d{1,2})?$/.test(price))
      throw Error('Строка ' + (i + 1) + ' — ожидается название; цена')
    const key = name.toLowerCase()
    const previous = best.get(key)
    best.set(key, [previous?.[0] ?? name, Math.min(previous?.[1] ?? Infinity, Number(price))])
  })
  return Array.from(best.values(), ([name, price]) => name + ' — ' + price.toFixed(2))
}

function frequency(text) {
  const counts = new Map()
  for (const word of text.toLowerCase().match(/[a-zа-яё0-9]+/g) || [])
    counts.set(word, (counts.get(word) || 0) + 1)
  return [...counts].sort((a,b) => b[1]-a[1]).slice(0,10).map(pair => pair.join(' — '))
}

document.querySelectorAll('article').forEach((card, i) => {
  const input = card.querySelector('textarea')
  const result = card.querySelector('output')
  input.oninput = () => result.textContent = ''
  card.querySelector('button').onclick = () => {
    try {
      result.textContent = [prices, frequency][i](input.value).join('\n') || 'Введите данные'
    } catch (error) {
      result.textContent = error.message
    }
  }
})
