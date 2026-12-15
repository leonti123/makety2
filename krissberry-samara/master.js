'use strict'
const MASTER_URL = 'https://script.google.com/macros/s/AKfycbxPcf16Qa6v11cBsC_lRATx8UmaRsO-Z7LIIMrqvxpz1SqBQL396NzP8208PqkHwN5u/exec'

;(() => {
  const key = 'krissberry-samara-master-v1' + (MASTER_URL ? '' : '-demo')
  const sessionKey = key + '-session'
  let token, db, base, files = {}, busy = false, writingFailed = false
  let pending = Promise.resolve(), messageTimer
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')

  function el(tag, text, cls) {
    const node = document.createElement(tag)
    if (text != null) node.textContent = text
    if (cls) node.className = cls
    return node
  }
  function button(label, fn, cls) {
    const b = el('button',label,cls)
    b.type = 'button'
    b.onclick = fn
    return b
  }
  const ui = el('div',null,'master-ui')
  const sheet = el('section',null,'master-sheet')
  sheet.setAttribute('role','dialog')
  sheet.setAttribute('aria-labelledby','master-title')
  const bar = el('div',null,'master-bar')
  const counter = el('span')
  const publish = button('Опубликовать на сайте',save,'master-primary')
  const status = el('div',null,'master-status')
  status.setAttribute('role','status')
  const tools = el('div',null,'master-tools')
  tools.append(button('Меню',menuPage),button('Справка',help),button('Выйти',exit))
  bar.append(tools,counter,publish)
  sheet.hidden = bar.hidden = true
  ui.append(sheet,status,bar)
  document.body.append(ui)

  // При открытой экранной клавиатуре панель остаётся над ней.
  function fitViewport() {
    const view = window.visualViewport
    if (!view || view.scale!==1) return
    ui.style.setProperty('--master-height',view.height+'px')
    ui.style.bottom = Math.max(0,innerHeight-view.height-view.offsetTop)+'px'
  }
  window.visualViewport?.addEventListener('resize',fitViewport)
  window.visualViewport?.addEventListener('scroll',fitViewport)
  fitViewport()

  function message(text,keep=false) {
    clearTimeout(messageTimer)
    status.textContent = text
    if (!keep) messageTimer = setTimeout(()=>status.textContent='',6000)
  }
  function lockPage(locked) {
    for (const child of document.body.children) if (child !== ui) child.inert = locked
    document.documentElement.classList.toggle('master-locked',locked)
  }
  function close() {
    if (busy) return
    sheet.hidden = true
    sheet.replaceChildren()
    lockPage(false)
    if (!editor && location.hash==='#master') history.replaceState(null,'',location.pathname+location.search)
  }
  function page(title,back) {
    const top = el('div',null,'master-top')
    const heading = el('h2',title)
    heading.id = 'master-title'
    heading.tabIndex = -1
    if (back) top.append(button('Назад',back))
    top.append(heading,button('Закрыть',close))
    const body = el('div',null,'master-body')
    sheet.replaceChildren(top,body)
    sheet.hidden = false
    lockPage(true)
    heading.focus({preventScroll:true})
    fitViewport()
    return body
  }
  ui.onclick = e=>{if(e.target===ui)close()}
  document.addEventListener('keydown',e=>{if(e.key==='Escape' && !sheet.hidden)close()})

  // Храним фото отдельно, чтобы при вводе каждой буквы не переписывать мегабайты.
  function openDB() {
    return new Promise((resolve,reject)=>{
      const req = indexedDB.open(key,1)
      req.onupgradeneeded = ()=>req.result.createObjectStore('editor')
      req.onerror = ()=>reject(req.error)
      req.onsuccess = ()=>resolve(req.result)
    })
  }
  function readDraft() {
    return new Promise((resolve,reject)=>{
      const tx = db.transaction('editor'), store = tx.objectStore('editor')
      const meta = store.get('meta'), photos = store.get('photos')
      tx.oncomplete = ()=>resolve({...meta.result,files:photos.result || {}})
      tx.onabort = ()=>reject(tx.error)
    })
  }
  function storeDraft(withPhotos=false) {
    pending = new Promise((resolve,reject)=>{
      const tx = db.transaction('editor','readwrite'), store = tx.objectStore('editor')
      store.put({site,base},'meta')
      if (withPhotos || writingFailed) store.put(files,'photos')
      tx.oncomplete = resolve
      tx.onabort = ()=>reject(tx.error)
    }).then(()=>{writingFailed=false}).catch(()=>{
      writingFailed = true
      message('Мало места или недоступна память браузера. Не закрывайте страницу, правки остались только на экране.',true)
    })
  }
  function referenced(data=site) {
    return new Set([...Object.values(data.photos),...data.gifts.map(g=>g.img),...data.slides.map(s=>s.img)])
  }
  function changes() {
    let count = 0
    for (const k of ['texts','contacts','photos']) {
      for (const name in site[k]) if (site[k][name] !== base[k][name]) count++
    }
    for (const k of ['categories','gifts','reviews']) {
      const was = new Map(base[k].map(row=>[row.id,row]))
      for (const row of site[k]) {
        if (JSON.stringify(row)!==JSON.stringify(was.get(row.id))) count++
        was.delete(row.id)
      }
      count += was.size
      const ids = site[k].map(row=>row.id)
      if (!was.size && ids.length===base[k].length && ids.some((id,i)=>id!==base[k][i].id)) count++
    }
    return count + site.slides.filter((row,i)=>JSON.stringify(row)!==JSON.stringify(base.slides[i])).length
  }
  function updateCount() {
    counter.textContent = 'Не опубликовано · '+changes()
  }
  function changed(withPhotos=false) {
    const paths = referenced()
    for (const path in files) if (!paths.has(path)) {
      delete files[path]
      withPhotos = true
    }
    updateCount()
    storeDraft(withPhotos)
  }
  async function api(data) {
    const res = await fetch(MASTER_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify(data),signal:AbortSignal.timeout(120000)})
    if (!res.ok) throw Error()
    return res.json()
  }
  async function enter() {
    db = await openDB()
    const draft = await readDraft()
    // После публикации Pages ещё может отдавать предыдущую версию.
    const restore = draft.site && (draft.site.rev>original.rev ||
      JSON.stringify(draft.site)!==JSON.stringify(draft.base))
    site = restore ? draft.site : structuredClone(original)
    base = restore ? draft.base : original
    files = restore ? draft.files : {}
    if (site.rev===original.rev) {
      for (const path of referenced(original)) delete files[path]
    }
    sessionStorage.setItem(sessionKey,token)
    photoURL = path=>files[path] ? 'data:image/jpeg;base64,'+files[path] : path
    editor = {gift:row=>edit('gifts',row), review:row=>edit('reviews',row), photo, slider}
    menu.setAttribute('aria-label','Меню сайта')
    document.body.classList.add('master-active')
    renderSite()
    inlineEditing()
    addTools()
    updateCount()
    bar.hidden = false
    close()
    window.scrollTo(0,0)
    if (site.rev<original.rev) message('Сайт уже обновили. В меню можно сбросить старый черновик.',true)
  }
  function login() {
    const body = page('Вход для мастера')
    const form = el('form'), label = el('label','Пароль мастера'), input = el('input')
    input.type = 'password'
    input.required = !!MASTER_URL
    input.autocomplete = 'current-password'
    const submit = el('button','Войти','master-primary')
    if (!MASTER_URL) body.append(el('p','Это демо. Нажмите «Войти» без пароля. Правки видны только на этом устройстве.'))
    label.append(input)
    form.append(label,submit)
    body.append(form)
    form.onsubmit = async e=>{
      e.preventDefault()
      submit.disabled = true
      try {
        const res = MASTER_URL ? await api({a:'login',pw:input.value}) : {ok:true,token:'demo'}
        if (!form.isConnected) return
        if (!res.ok) return message(res.err==='locked'?'Повторите через 15 минут.':res.err==='not_configured'?'Вход ещё не настроен.':'Проверьте пароль.')
        input.value = ''
        token = res.token
        await enter()
      } catch { message(token?'Разрешите хранение данных в браузере.':'Не удалось войти. Проверьте соединение.') }
      finally { submit.disabled = false }
    }
  }
  async function start() {
    if (editor) return menuPage()
    try {
      token = sessionStorage.getItem(sessionKey)
      if (token && (!MASTER_URL || (await api({a:'check',token})).ok)) return await enter()
    } catch {}
    token = null
    login()
  }
  async function exit() {
    if (busy) return
    await pending
    if (writingFailed && !confirm('Черновик не сохранился. Выйти и потерять правки?')) return
    sessionStorage.removeItem(sessionKey)
    history.replaceState(null,'',location.pathname+location.search)
    location.reload()
  }
  function inlineEditing() {
    for (const node of $$('[data-t],[data-contact]')) {
      const contact = node.dataset.contact
      const obj = contact ? site.contacts : site.texts
      const name = contact || node.dataset.t
      node.setAttribute('contenteditable','plaintext-only')
      if (node.contentEditable!=='plaintext-only') {
        node.contentEditable = 'true'
        node.onpaste = e=>{
          e.preventDefault()
          document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))
        }
      }
      node.ondrop = e=>e.preventDefault()
      node.onkeydown = e=>{
        if(e.key==='Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault();node.blur() }
      }
      node.oninput = ()=>{
        obj[name] = node.innerText.replace(/\r/g,'')
        if (contact) renderContacts()
        changed()
      }
      node.onblur = ()=>{node.textContent = obj[name]}
    }
    for (const a of $$('header a,main a,footer a')) a.onclick = e=>{
      e.preventDefault()
      if (e.target.closest('[contenteditable],img')) return
      if (a.matches('.tel')) contacts()
      else if (a.matches('#master-open')) menuPage()
      else a.querySelector('[data-t]')?.focus()
    }
    $('.brand img').onclick = ()=>photo(site.photos,'logo')
    $('.offer img').onclick = ()=>photo(site.photos,'business')
    $('#cover').onclick = ()=>site.slides.length ? photo(site.slides[slide],'img') : list('gifts')
  }
  function addTools() {
    const catalog = el('div',null,'master-inline')
    catalog.append(button('Добавить подарок',()=>add('gifts')),button('Категории',()=>list('categories')),button('Все подарки',()=>list('gifts')))
    $('.filters').before(catalog)
    const reviews = el('div',null,'master-inline')
    reviews.append(button('Добавить отзыв',()=>add('reviews')),button('Все отзывы и ссылка',()=>list('reviews')))
    $('.quotes').before(reviews)
    $('.show').append(button('Настроить слайды',slider,'master-slides'))
  }

  function setBusy(value) {
    busy = value
    sheet.inert = bar.inert = value
    if (sheet.hidden) lockPage(value)
  }
  async function compress(file) {
    const source = new Image()
    const src = URL.createObjectURL(file)
    try {
      source.src = src
      await source.decode()
      const ratio = Math.min(1,1600/Math.max(source.naturalWidth,source.naturalHeight))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1,Math.round(source.naturalWidth*ratio))
      canvas.height = Math.max(1,Math.round(source.naturalHeight*ratio))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(source,0,0,canvas.width,canvas.height)
      for (const q of [.86,.76,.62]) {
        const b64 = canvas.toDataURL('image/jpeg',q).split(',')[1]
        if (b64 && b64.length<=3000000) return b64
      }
      throw Error()
    } finally { URL.revokeObjectURL(src) }
  }
  function photo(row,name,preview) {
    const input = el('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = async ()=>{
      if (!input.files.length || busy) return
      setBusy(true)
      message('Готовим фото…',true)
      try {
        const path = 'img/u/'+uid()+'.jpg'
        files[path] = await compress(input.files[0])
        row[name] = path
        changed(true)
        renderSite()
        if (preview) { preview.hidden = false;preview.src = photoURL(path) }
        message('Фото заменено')
      } catch { message('Не удалось открыть фото. Попробуйте JPG, PNG или WebP.') }
      finally { setBusy(false) }
    }
    input.click()
  }
  function photoButton(body,row,name,label,fallback) {
    const img = el('img')
    img.alt = ''
    img.hidden = !row[name] && !fallback
    if (!img.hidden) img.src = photoURL(row[name] || fallback)
    const b = button(label,()=>photo(row,name,img),'master-row')
    b.prepend(img)
    body.append(b)
    return img
  }
  function field(body,label,row,name,refresh,type='text') {
    const wrap = el('label',label)
    const options = Array.isArray(type)
    const input = el(options?'select':type==='long'?'textarea':'input')
    if (options) for (const item of type) input.add(new Option(item.name,item.id))
    else if (type==='price') {
      input.inputMode = 'numeric'
      input.placeholder = 'Например, 2500'
      input.maxLength = 12
    } else if (type==='long') input.rows = 3
    else input.type = type
    input.setAttribute('aria-label',label)
    input.value = row[name]
    input[options?'onchange':'oninput'] = ()=>{
      if (type==='price') input.value = input.value.replace(/\D/g,'').slice(0,9)
      row[name] = input.value
      refresh?.()
      changed()
    }
    wrap.append(input)
    body.append(wrap)
    return input
  }
  const names = {gifts:'Подарки',categories:'Категории',reviews:'Отзывы'}
  const singular = {gifts:'подарок',categories:'категорию',reviews:'отзыв'}
  function menuPage() {
    const body = page('Режим мастера')
    const grid = el('div',null,'master-options')
    for (const k in names) grid.append(button(names[k],()=>list(k)))
    grid.append(button('Главные слайды',slider),button('Контакты и ссылки',contacts),button('Тексты и заголовок вкладки',texts))
    body.append(grid,button('Как редактировать сайт',help))
    photoButton(body,site.photos,'logo','Заменить логотип')
    photoButton(body,site.photos,'business','Фото корпоративного блока')
    if (changes()) body.append(button('Сбросить все правки',async()=>{
      if (!confirm('Отменить все неопубликованные изменения на этом устройстве?')) return
      const latest = base.rev>original.rev ? base : original
      site = structuredClone(latest)
      base = latest
      changed(true)
      await pending
      if (!writingFailed) location.reload()
    },'master-delete'))
  }
  function help() {
    const body = page('Как редактировать сайт',menuPage)
    for (const [label,tip] of [
      ['Текст','Закройте это окно. Коснитесь текста на странице и напишите свой. Перенос строки на компьютере — Shift + Enter.'],
      ['Фото','Нажмите на фото, откройте галерею телефона и выберите снимок. Он сразу появится на сайте. Размер уменьшится автоматически.'],
      ['Слайды','Нажмите «Настроить слайды» на главном фото. Выберите подарок и впишите подпись. Оставьте подпись пустой, чтобы взять название из каталога.'],
      ['Подарки и отзывы','Нажмите на название подарка или отзыв. В меню можно добавить, переставить и удалить записи.'],
      ['Публикация','Правки сохраняются на этом устройстве сами. Чтобы показать их всем, нажмите «Опубликовать на сайте».']
    ]) body.append(el('strong',label),el('p',tip))
    if (!MASTER_URL) body.append(el('p','В демо публикация отключена.'))
  }
  function contacts() {
    const body = page('Контакты и ссылки',menuPage)
    for (const [k,label] of Object.entries({phone:'Телефон',address:'Адрес самовывоза',vk:'Страница ВКонтакте',message:'Написать в ВК',reviews:'Ссылка на отзывы'})) {
      field(body,label,site.contacts,k,renderContacts,k==='phone'?'tel':k==='address'?'text':'url')
    }
  }
  function texts() {
    const body = page('Тексты страницы',menuPage)
    const labels = {title:'Заголовок вкладки браузера',all:'Кнопка всех подарков'}
    for (const k in defaults.texts) {
      field(body,labels[k] || defaults.texts[k],site.texts,k,renderSite,
        defaults.texts[k].length>55 || defaults.texts[k].includes('\n')?'long':'text')
    }
  }
  function slider() {
    const body = page('Главные слайды',menuPage)
    if (!site.gifts.length) return body.append(button('Добавить подарок',()=>add('gifts')))
    body.append(el('p','Каждое фото ведёт к заявке на выбранный подарок.'))
    site.slides.forEach((s,i)=>{
      const item = site.gifts.find(g=>g.id===s.id)
      const block = el('div',null,'master-slide')
      body.append(block)
      const select = field(block,'Подарок '+(i+1),s,'id',()=>{
        s.caption = s.img = ''
        slide = i
        rotate(0)
        slider()
        sheet.querySelectorAll('select')[i].focus()
      },site.gifts)
      select.onfocus = ()=>{slide=i;rotate(0)}
      field(block,'Подпись',s,'caption',()=>{slide=i;rotate(0)}).placeholder = item.name
      const img = photoButton(block,s,'img','Заменить фото слайда',item.img)
      block.append(button('Взять фото из каталога',()=>{
        s.img = ''
        img.src = photoURL(item.img || defaults.photos.logo)
        slide = i
        rotate(0)
        changed()
      }))
    })
  }
  function list(k) {
    const body = page(names[k],menuPage)
    body.append(button('Добавить '+singular[k],()=>add(k),'master-primary'))
    if (k==='categories') body.append(el('p','Категории без подарков видны только вам.'))
    if (k==='reviews') {
      field(body,'Строка с оценкой',site.texts,'rating',renderSite)
      field(body,'Ссылка на отзывы',site.contacts,'reviews',renderContacts,'url')
    }
    for (const row of site[k]) {
      const title = k==='reviews' ? [row.name,row.text.slice(0,55)].filter(Boolean).join(' · ') : row.name
      const b = button(title || 'Без названия',()=>edit(k,row),'master-row')
      if (row.img) {
        const img = el('img')
        img.src = photoURL(row.img)
        img.alt = ''
        b.prepend(img)
      }
      body.append(b)
    }
  }
  function add(k) {
    const row = {id:uid(),name:''}
    if (k==='gifts') {
      if (!site.categories.length) return message('Сначала добавьте категорию в меню.')
      Object.assign(row,{category:filter || site.categories[0].id,description:'',price:'',img:''})
    }
    if (k==='reviews') Object.assign(row,{text:'',date:''})
    site[k].push(row)
    if (k==='gifts') { syncSlides();renderCatalog();rotate(0) }
    if (k==='reviews') renderReviews()
    changed()
    edit(k,row)
  }
  function syncSlides() {
    site.slides = site.slides.filter(s=>site.gifts.some(g=>g.id===s.id))
    while (site.slides.length<3 && site.gifts.length) {
      const next = site.gifts.find(g=>!site.slides.some(s=>s.id===g.id)) || site.gifts[0]
      site.slides.push({id:next.id,img:'',caption:''})
    }
  }
  function edit(k,row) {
    const rows = site[k], index = rows.indexOf(row)
    const body = page(names[k],()=>list(k))
    const redraw = ()=>{
      if (k==='reviews') renderReviews()
      else { renderCatalog();rotate(0) }
    }
    if (k==='gifts') {
      photoButton(body,row,'img','Выбрать фото')
      field(body,'Название',row,'name',redraw)
      field(body,'Категория',row,'category',redraw,site.categories)
      field(body,'Описание',row,'description',null,'long')
      field(body,'Цена от, ₽ (необязательно)',row,'price',redraw,'price')
    } else if (k==='categories') field(body,'Название категории',row,'name',redraw)
    else {
      field(body,'Имя',row,'name',redraw)
      field(body,'Дата',row,'date',redraw)
      field(body,'Текст отзыва',row,'text',redraw,'long')
    }
    const actions = el('div',null,'master-options')
    for (const [label,step] of [['Выше',-1],['Ниже',1]]) {
      const to = index+step
      const b = button(label,()=>{
        ;[rows[index],rows[to]] = [rows[to],rows[index]]
        changed()
        redraw()
        list(k)
      })
      b.disabled = !rows[to]
      actions.append(b)
    }
    body.append(actions,button('Удалить '+singular[k],()=>{
      if (k==='categories' && site.gifts.some(g=>g.category===row.id)) {
        return message('Сначала перенесите подарки из этой категории в другую.')
      }
      if (!confirm('Удалить '+singular[k]+'?')) return
      rows.splice(index,1)
      if (k==='gifts') syncSlides()
      changed()
      redraw()
      list(k)
    },'master-delete'))
  }
  function valid() {
    for (const k in names) {
      for (const row of site[k]) {
        if (!row.name.trim() || (k==='gifts' && !row.img) || (k==='reviews' && !row.text.trim())) {
          edit(k,row)
          message('Укажите '+(k==='gifts'?'название и фото подарка.':k==='reviews'?'имя и текст отзыва.':'название категории.'))
          return false
        }
      }
    }
    const c = site.contacts
    if (!/^[78]?\d{10}$/.test(c.phone.replace(/\D/g,'')) || !/^\+?[\d\s()-]+$/.test(c.phone) ||
        !c.address.trim() || [c.vk,c.message,c.reviews].some(v=>!/^https:\/\/[^/\s]+(?:\/\S*)?$/i.test(v))) {
      contacts()
      message('Проверьте телефон, адрес и ссылки. Ссылки должны начинаться с https://')
      return false
    }
    return true
  }
  async function save() {
    if (busy) return
    if (!MASTER_URL) return message('Публикация будет подключена при запуске')
    if (!changes()) return message('Все правки уже опубликованы.')
    if (!valid()) return
    setBusy(true)
    message('Публикуем, оставьте страницу открытой…',true)
    try {
      const published = referenced(base)
      const result = await api({a:'save',base:site.rev,token,data:site,
        files:Object.entries(files).filter(([path])=>!published.has(path)).map(([path,b64])=>({path,b64}))})
      if (!result.ok) {
        const errors = {
          auth:'Вход истёк. Выйдите и войдите снова.',
          conflict:'Сайт уже обновили. Черновик остался на устройстве. Проверьте свежую версию перед сбросом правок.',
          too_big:'Слишком много данных для одной публикации.',
          too_many_files:'Слишком много новых фото за раз.',
          bad_file:'Проверьте новые фотографии.',
          no_gh_token:'Публикация ещё не подключена.'
        }
        return message(errors[result.err] || 'Не удалось опубликовать. Проверьте данные.',true)
      }
      site.rev = result.rev
      base = structuredClone(site)
      updateCount()
      // Держим локальные фото для предпросмотра, пока Pages обновляется.
      storeDraft()
      message('Опубликовано, через 1–2 минуты увидят все')
    } catch { message('Нет подтверждения публикации. Проверьте соединение и обновите страницу.',true) }
    finally { setBusy(false) }
  }
  $('#master-open').onclick = e=>{
    e.preventDefault()
    if (location.hash!=='#master') history.replaceState(null,'','#master')
    start()
  }
  addEventListener('hashchange',()=>{if(location.hash==='#master') start()})
  if (location.hash==='#master') start()
})()
