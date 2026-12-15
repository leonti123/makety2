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
const defaults = {
  v:1, rev:0,
  texts:{title:document.title, all:'Все', ...Object.fromEntries($$('[data-t]').map(el=>[el.dataset.t,el.textContent]))},
  contacts:{
    phone:$('[data-contact=phone]').textContent, address:$('[data-contact=address]').textContent,
    vk:$('footer .line').href, message:$('.fallback a:last-child').href, reviews:$('#reviews .line').href
  },
  photos:{logo:'img/logo.webp', business:'img/box.webp'},
  categories:categories.map((name,i)=>({id:'c'+i,name})),
  gifts:gifts.map(([id,name,category,description])=>({
    id,name,category:'c'+categories.indexOf(category),description,price:'',img:'img/'+id+'.webp'
  })),
  slides:['mix','fir','blue'].map(id=>({id,caption:'',img:''})),
  reviews:$$('.quotes figure').map((el,i)=>{
    const [name,date] = el.querySelector('figcaption').textContent.split(', ')
    return {id:'r'+i,name,date,text:el.querySelector('blockquote').textContent}
  })
}
const original = window.SITE_DATA || defaults
let site = original
let photoURL = path => path
let editor = null
let filter = ''
const menu = $('#menu')
function toggleMenu(show) {
  menu.setAttribute('aria-expanded', String(show))
  $('#nav').classList.toggle('open', show)
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') === 'false')
document.addEventListener('click', e => { if (!menu.contains(e.target) && !(editor && e.target.closest('nav'))) toggleMenu(false) })
document.addEventListener('keydown', e => {if (e.key === 'Escape' && $('#nav').classList.contains('open')) {toggleMenu(false);menu.focus()}})
const arrow = '<svg aria-hidden="true"><use href="#arrow"/></svg>'
let slide = 0
function featuredGift() {
  return site.gifts.find(g=>g.id === site.slides[slide]?.id)
}
function rotate(step) {
  slide = (slide + step + site.slides.length) % site.slides.length || 0
  const item = featuredGift(), selected = site.slides[slide]
  $('.controls').hidden = !item
  $('#cover').src = photoURL(selected?.img || item?.img || defaults.gifts[0].img)
  $('#cover').alt = selected?.caption || item?.name || ''
  $('#choose span').textContent = $('#cover').alt
}
$('.prev').onclick = () => rotate(-1)
$('.next').onclick = () => rotate(1)
$('#choose').onclick = () => editor ? editor.slider() : order(featuredGift())

function price(item) {
  return item.price ? 'от '+Number(item.price).toLocaleString('ru-RU')+' ₽' : ''
}
function order(item) {
  openGift([photoURL(item.img),item.name,item.category,[price(item),item.description].filter(Boolean).join(' · ')])
}
function renderCatalog() {
  const active = site.categories.filter(c=>site.gifts.some(g=>g.category===c.id))
  if (!active.some(c=>c.id===filter)) filter = ''
  $('.filters').replaceChildren()
  $('.filters').hidden = !site.gifts.length
  // Сохраняем исходную строку фильтров, новые длинные названия переносим.
  $('.filters').classList.toggle('multiline', active.length>3 ||
    site.texts.all!==defaults.texts.all || active.some(c=>!categories.includes(c.name)))
  for (const {id,name} of [{id:'',name:site.texts.all},...active]) {
    const button = document.createElement('button')
    button.textContent = name
    button.setAttribute('aria-pressed',String(filter === id))
    button.onclick = () => {
      filter = id
      $$('.filters button').forEach(el => el.setAttribute('aria-pressed',String(el === button)))
      $$('.card').forEach(el => el.hidden = !!filter && filter !== el.dataset.category)
    }
    $('.filters').append(button)
  }
  $('.grid').replaceChildren()
  for (const item of site.gifts) {
    const button = document.createElement('button')
    button.className = 'card'
    button.dataset.category = item.category
    button.hidden = !!filter && filter !== item.category
    button.innerHTML = '<div><img alt=""></div><span>'+arrow+'</span>'
    button.querySelector('img').src = photoURL(item.img || defaults.photos.logo)
    button.querySelector('span').prepend(item.name)
    if (item.price) {
      const amount = document.createElement('small')
      amount.textContent = price(item)
      button.append(amount)
    }
    button.onclick = e => {
      if (!editor) return order(item)
      if (e.target.matches('img')) editor.photo(item,'img')
      else editor.gift(item)
    }
    $('.grid').append(button)
  }
}
function renderReviews() {
  $('.quotes').replaceChildren()
  for (const review of site.reviews) {
    const figure = document.createElement('figure')
    const quote = document.createElement('blockquote')
    const caption = document.createElement('figcaption')
    quote.textContent = review.text
    caption.textContent = [review.name,review.date].filter(Boolean).join(', ')
    figure.append(quote,caption)
    if (editor) figure.onclick = () => editor.review(review)
    $('.quotes').append(figure)
  }
}
function renderContacts() {
  const c = site.contacts
  for (const el of $$('[data-contact]')) {
    if (el !== document.activeElement) el.textContent = c[el.dataset.contact]
  }
  const digits = c.phone.replace(/\D/g,'').replace(/^8(?=\d{10}$)/,'7')
  $$('a[href^="tel:"]').forEach(el=>el.href='tel:+'+(digits.length===10?'7':'')+digits)
  $('.bar .tel').setAttribute('aria-label','Позвонить '+c.phone)
  for (const [selector,key] of [['footer .line','vk'],['#reviews .line','reviews'],['.fallback a:last-child','message']]) {
    $(selector).href = /^https:\/\//i.test(c[key]) ? c[key] : defaults.contacts[key]
  }
}
function renderSite() {
  document.title = site.texts.title
  for (const el of $$('[data-t]')) el.textContent = site.texts[el.dataset.t]
  $('.brand img').src = $('link[rel=icon]').href = photoURL(site.photos.logo)
  $('.offer img').src = photoURL(site.photos.business)
  renderContacts()
  rotate(0)
  renderCatalog()
  renderReviews()
}
renderSite()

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
  $('.product').src = item[0]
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
