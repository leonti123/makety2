'use strict'
const $ = selector => document.querySelector(selector)
const $$ = selector => [...document.querySelectorAll(selector)]
const leadUrl = 'https://script.google.com/macros/s/AKfycby3_mdaCfx-Kv0MWD1RiwXnmTO47GtAS9zrH0WZsPcyeEGYHIRrXQjAU_EtMCfIypOW/exec'
const gifts = [
  ['mix','Ягодное ассорти','Наборы из клубники','В одной коробке клубника с малиной, ореховой крошкой и золотистым декором. На фото белый и молочный шоколад.'],
  ['red','Букет с голубикой','Букеты из клубники','Клубника в шоколаде, красная ягодная крошка и свежая голубика в алой упаковке.'],
  ['heart','Мандариновое сердце','Фруктовые корзины','Свежая клубника и мини-мандарины в коробке в форме сердца. Количество ягод зависит от их размера.'],
  ['sweet','Сладкая жизнь','Наборы из клубники','Десять ягод в белом и молочном шоколаде. Для украшения используем миндаль, фисташки, клубничную и шоколадную стружку.'],
  ['blue','В шляпной коробке','Наборы из клубники','Свежая клубника с голубикой в розовой коробке с атласным бантом.'],
  ['banana','Клубника и бананы','Наборы из клубники','Восемь ягод клубники и четыре порции банана на палочках. На фото белый и молочный шоколад, арахис и сублимированная малина.'],
  ['fir','Букет с нобилисом','Букеты из клубники','Зимний букет с живой хвоей и ёлочными шарами. Из 21 ягоды семь оставляем без шоколада.'],
  ['ring','Ягодные пончики','Наборы из клубники','Два пончика из свежих ягод в одной коробке с клубникой и голубикой в шоколаде.']
]
const categories = ['Наборы из клубники','Букеты из клубники','Клубника с цветами','Мужские букеты','Мужские композиции','Фруктовые корзины','Цветы']
const menu = $('#menu')
function toggleMenu(show) {
  menu.setAttribute('aria-expanded', String(show))
  $('#nav').classList.toggle('open', show)
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') === 'false')
document.addEventListener('click', e => { if (!menu.contains(e.target)) toggleMenu(false) })
document.addEventListener('keydown', e => {if (e.key === 'Escape' && $('#nav').classList.contains('open')) {toggleMenu(false);menu.focus()}})
const arrow = '<svg aria-hidden="true"><use href="#arrow"/></svg>'
const featured = [gifts[0],gifts[6],gifts[4]]
let slide = 0
function rotate(step) {
  slide = (slide + step + 3) % 3
  const [id,title] = featured[slide]
  $('#cover').src = 'img/' + id + '.webp'
  $('#cover').alt = title
  $('#choose').innerHTML = title + arrow
}
$('.prev').onclick = () => rotate(-1)
$('.next').onclick = () => rotate(1)
$('#choose').onclick = () => openGift(featured[slide])
for (const gift of gifts) {
  const [id,title,category] = gift
  const button = document.createElement('button')
  button.className = 'card'
  button.dataset.category = category
  button.innerHTML = '<div><img src="img/'+id+'.webp" alt=""></div><span>'+title+arrow+'</span>'
  button.onclick = () => openGift(gift)
  $('.grid').append(button)
}
for (const type of ['Все',...categories.filter(c => gifts.some(g => g[2] === c))]) {
  const button = document.createElement('button')
  button.textContent = type
  button.setAttribute('aria-pressed',String(type==='Все'))
  button.onclick = () => {
    $$('.filters button').forEach(el => el.setAttribute('aria-pressed',String(el === button)))
    $$('.card').forEach(el => el.hidden = type !== 'Все' && type !== el.dataset.category)
  }
  $('.filters').append(button)
}

const dialog = $('dialog'), form = $('form'), field = form.elements
const submit = $('button[type=submit]')
let gift, sending = false
function clearError() {
  $('.error').textContent = ''
  $('.fallback').hidden = true
  $$('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'))
}
function fail(input, text) {
  input.setAttribute('aria-invalid','true')
  input.focus()
  $('.error').textContent = text
}
function resetScroll() {
  dialog.scrollTop = $('.content').scrollTop = 0
  $('#title').focus({preventScroll:true})
}
function openGift(item) {
  gift = item
  form.reset()
  form.hidden = false
  clearError()
  $('#success').hidden = true
  $('.product').src = 'img/'+item[0]+'.webp'
  $('.product').alt = item[1]
  $('#title').textContent = item[1]
  $('#desc').textContent = item[3]
  $('#desc').hidden = false
  submit.textContent = 'Отправить тестовую заявку'
  dialog.showModal()
  resetScroll()
}
function closeDialog() { if (!sending) dialog.close() }
dialog.addEventListener('cancel', e => { if (sending) e.preventDefault() })
dialog.onclick = e => { if(e.target === dialog) closeDialog() }
$('.close').onclick = $('.done').onclick = closeDialog
form.oninput = clearError
const clean = str => str.trim().replace(/\s*[\r\n\u2028\u2029]+\s*/g, ', ')
function samaraDate() {
  return new Date(Date.now()+4*3600000).toISOString().slice(0,10)
}
field.date.min = samaraDate()
form.onsubmit = async e => {
  e.preventDefault()
  if (sending || field.website.value) return
  clearError()
  const date = field.date.value
  if (field.date.validity.badInput || (date && date < samaraDate())) return fail(field.date,'Укажите сегодняшнюю или будущую дату.')
  if (!/\p{L}/u.test(field.name.value)) return fail(field.name,'Укажите ваше имя.')
  const phone = field.phone.value.trim()
  if (!/^\+?[0-9 ()-]+$/.test(phone) || !/^[78]?\d{10}$/.test(phone.replace(/\D/g,''))) return fail(field.phone,'Проверьте номер. Например, +7 999 000-00-00.')
  const details = [gift[1]]
  if (date) details.push('Дата: '+date.split('-').reverse().join('.'))
  const data = {site:location.hostname, name:clean(field.name.value), phone, details:clean('Макет krissberry-samara, '+details.join(', ')), comment:clean(field.comment.value), website:''}
  sending = true
  const disabled = [submit,$('.close'),...$$('#contacts input,textarea')]
  disabled.forEach(el => el.disabled = true)
  submit.textContent = 'Отправляем…'
  const controller = new AbortController()
  const timer = setTimeout(()=>controller.abort(),25000)
  try {
    const res = await fetch(leadUrl,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(data),signal:controller.signal})
    if (!res.ok || !(await res.json()).ok) throw Error()
    form.hidden = true
    $('#success').hidden = false
    $('#desc').hidden = true
    $('#title').textContent = 'Спасибо, заявка принята!'
    resetScroll()
  } catch {
    $('.error').textContent = 'Не удалось подтвердить отправку. Данные сохранены в форме. Для заказа свяжитесь со студией.'
    $('.fallback').hidden = false
  } finally {
    clearTimeout(timer)
    sending = false
    disabled.forEach(el => el.disabled = false)
    submit.textContent = 'Отправить тестовую заявку'
  }
}
