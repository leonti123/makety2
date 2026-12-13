'use strict';
const $=s=>document.querySelector(s);
const $$=s=>Array.from(document.querySelectorAll(s));
const price=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,' ')+' ₽';
const weight=n=>+n===1000?'1 кг':n+' г';
const byId=id=>products.find(p=>p.id===Number(id));
const cart=$('#cart'), item=$('#item'), form=$('#request'), fields=form.elements;
const basket=new Map();
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow'}).format(new Date());
fields.date.min=today();

function menu(open){
  $('#burger').setAttribute('aria-expanded',String(open));
  $('#menu').classList.toggle('open',open);
}
document.addEventListener('click',e=>menu(!!e.target.closest('#burger')&&!$('#menu').classList.contains('open')));
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
for(const el of [cart,item]){
  el.querySelector('.close').onclick=()=>el.close();
  el.onclick=e=>{
    if(e.target!==el||busy)return;
    const r=el.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.close();
  };
}

let featured=byId(3), portion=700;
const formats=$$('[data-size]');
function selectFormat(size){
  portion=size;
  featured=byId(size===100?0:3);
  formats.forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.size===size)));
  const photo=$('#featured');
  photo.classList.toggle('single',size===100);
  photo.src=size===100?featured.src:'img/strawberry.webp';
  photo.alt=size===100?'Пирожное Клубника в сливках с шоколадной глазурью':'Наталья разрезает чизкейк с клубникой и черешней';
  $('#buy').textContent='В заказ за '+price(featured.prices[size]);
  $('#extra').textContent=size===100?'Цена за одно пирожное · Заказ за 5–7 дней':'Ягодное оформление оплачивается отдельно';
}
formats.forEach(b=>b.onclick=()=>selectFormat(+b.dataset.size));
selectFormat(700);
$('#buy').onclick=()=>add(featured,portion);

const categories={'Все':()=>true,'Чизкейки':p=>p.type==='Чизкейк','Пирожные':p=>p.type.includes('ирожное'),'Торты':p=>['Торт','Фрешкейк'].includes(p.type),'Тарты':p=>p.type==='Тарт'};
let category='Все', expanded=false;
function render(){
  $$('#filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===category)));
  const list=products.filter(categories[category]);
  const limit=expanded?list.length:8;
  $('#grid').innerHTML=list.slice(0,limit).map(p=>{
    const sizes=Object.keys(p.prices);
    return `<button class="card" data-id="${p.id}" aria-haspopup="dialog">
    <span class="thumb"><img src="${p.src}" alt=""></span>
    <small>${p.type} · ${sizes.length>1?'от ':''}${weight(sizes[0])}</small>
    <strong>${p.title}</strong><span class="amount">${sizes.length>1?'от ':''}${price(p.prices[sizes[0]])}<i aria-hidden="true">+</i></span></button>`;
  }).join('');
  $('#more').hidden=list.length<=limit;
  $('#more').textContent='Показать ещё '+(list.length-limit);
  $$('.card').forEach(b=>b.onclick=()=>showProduct(byId(b.dataset.id)));
}
for(const name of Object.keys(categories)){
  const b=document.createElement('button');
  b.textContent=name;
  b.onclick=()=>{category=name;expanded=false;render()};
  $('#filters').append(b);
}
$('#more').onclick=()=>{expanded=true;render();$$('.card')[8].focus({preventScroll:true})};
render();

function showProduct(p){
  const sizes=Object.keys(p.prices);
  let size=sizes[0];
  $('#product').innerHTML=`<img src="${p.src}" alt="${p.type} ${p.title}">
    <div class="desc"><span>${p.type} · Заказ за 5–7 дней</span><h2 id="productTitle">${p.title}</h2>
    <p><b>Состав. </b>${p.ingredients}</p>
    ${p.berries?'<small>Ягодное оформление оплачивается отдельно.</small>':''}
    <div class="choices" role="group" aria-label="Вес">${sizes.map(s=>sizes.length===1?'<b>'+weight(s)+'</b>':'<button data-grams="'+s+'">'+weight(s)+'</button>').join('')}</div>
    <button class="primary" id="add" aria-live="polite"></button></div>`;
  function update(s){
    size=s;
    $$('[data-grams]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.grams===s)));
    $('#add').textContent='В заказ за '+price(p.prices[s]);
  }
  $$('[data-grams]').forEach(b=>b.onclick=()=>update(b.dataset.grams));
  update(size);
  $('#add').onclick=()=>{item.close();add(p,size)};
  item.showModal();item.scrollTop=0;
}

const rows=()=>[...basket.values()];
const subtotal=r=>r.count*r.p.prices[r.size];
const total=()=>rows().reduce((s,r)=>s+subtotal(r),0);
function add(p,size){
  const key=p.id+'-'+size;
  if(!basket.has(key))basket.set(key,{key,p,size,count:0});
  basket.get(key).count++;
  openCart();
}
function drawCart(){
  $('#count').textContent=rows().reduce((s,r)=>s+r.count,0);
  form.hidden=!basket.size;
  $(".basket").setAttribute("aria-label","Мой заказ, товаров "+$("#count").textContent);
  $('.back').textContent=basket.size?'Выбрать ещё':'К десертам';
  $('#summary').innerHTML=basket.size?rows().map(({key,p,size,count})=>`
    <div class="line"><img src="${p.src}" alt="">
    <span><b>${p.title}</b><small>${p.type} · ${weight(size)}</small></span>
    <div class="qty"><button data-key="${key}" data-step="-1" aria-label="${count===1?'Удалить':'Уменьшить количество'} · ${p.title} ${weight(size)}">−</button>${count}<button data-key="${key}" data-step="1" aria-label="Увеличить количество · ${p.title} ${weight(size)}">+</button></div>
    <b>${price(count*p.prices[size])}</b></div>`).join('')+
    '<div class="total" aria-live="polite">Итого <b>'+price(total())+'</b></div><small>Без учёта доставки и дополнительного декора</small>':'<p>Вы пока не выбрали десерт.</p>';
  $$('[data-step]').forEach(b=>b.onclick=()=>{
    const r=basket.get(b.dataset.key);
    r.count+=Number(b.dataset.step);
    if(!r.count)basket.delete(r.key);
    drawCart();
    ($('[data-key="'+r.key+'"][data-step="'+b.dataset.step+'"]')||$('.back')).focus({preventScroll:true});
  });
}
function openCart(){
  cart.append($('#success'));
  $('#success').hidden=true;
  drawCart();
  cart.showModal();cart.scrollTop=0;
}
$('[data-cart]').onclick=openCart;
$('.back').onclick=()=>{cart.close();location.hash='catalog';$('#catalog').scrollIntoView()};
const clean=s=>s.trim().replace(/\s+/gu,' ');
function error(text,input){
  const alert=$('#alert');
  if(input)input.after(alert);
  else $('#fallback').before(alert);
  alert.textContent=text;
  if(input){input.setAttribute('aria-invalid','true');input.setAttribute('aria-describedby','alert');input.focus()}
}
cart.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
let busy=false;
form.onsubmit=async e=>{
  e.preventDefault();
  if(busy||!basket.size||fields.website.value)return;
  $('#fallback').hidden=true;
  $$('[aria-invalid]').forEach(i=>{i.removeAttribute('aria-invalid');i.removeAttribute('aria-describedby')});
  error('');
  const name=clean(fields.name.value),phone=clean(fields.phone.value);
  if(!/^[\p{L}][\p{L} ’'-]*$/u.test(name)||name.replace(/[^\p{L}]/gu,'').length<2)return error('Укажите имя буквами.',fields.name);
  if(!/^\+?[\d ()-]+$/.test(phone)||!/^(?:7|8)?[349]\d{9}$/.test(phone.replace(/\D/g,'')))return error('Проверьте номер телефона. Например, +7 (900) 123-45-67.',fields.phone);
  if(!fields.date.value||fields.date.value<today()||!fields.date.validity.valid)return error('Выберите дату, которая ещё не прошла.',fields.date);
  const details=['Макет clubnatacake',...rows().map(({p,size,count})=>p.type+' «'+p.title+'» '+weight(size)+' × '+count+' шт.'),'Итого '+price(total()),fields.date.value.split('-').reverse().join('.'),fields.method.value].join(', ');
  const payload={site:location.hostname,name,phone,details,comment:clean(fields.comment.value),website:''};
  const submit=$('button[type=submit]');
  busy=true;
  submit.textContent='Отправляю…';
  $$('#cart button, #cart input, #cart textarea, #cart select').forEach(el=>el.disabled=true);
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),25000);
  try{
    const res=await fetch('https://script.google.com/macros/s/AKfycby3_mdaCfx-Kv0MWD1RiwXnmTO47GtAS9zrH0WZsPcyeEGYHIRrXQjAU_EtMCfIypOW/exec',{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(payload),signal:controller.signal});
    if(!res.ok||!(await res.json()).ok)throw Error('delivery');
    basket.clear();form.reset();drawCart();
    $('#summary').append($('#success'));
    $('#success').hidden=false;
    cart.scrollTop=0;
  }catch{
    error('Не удалось подтвердить отправку. Попробуйте позже или свяжитесь с Натальей.');
    $('#fallback').hidden=false;
    $('#fallback').scrollIntoView({block:'center'});
  }finally{
    clearTimeout(timer);
    busy=false;
    submit.textContent='Отправить тестовую заявку';
    $$('#cart button, #cart input, #cart textarea, #cart select').forEach(el=>el.disabled=false);
  }
};
