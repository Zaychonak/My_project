import React, {useState} from 'react';
import {useQuery, useQueryClient, useMutation} from '@tanstack/react-query';

const session=document.getElementById('profile-session');
const signed=session?.dataset.authenticated==='yes';
const role=session?.dataset.role;
const manager=role==='shopmanager'||role==='admin';
const clinician=role==='doctor'||role==='admin';
type Payload=Record<string,string|number|boolean>;
async function request<T>(path:string,method='GET',data?:Payload):Promise<T>{
  const response=await fetch(path,{method,headers:{Accept:'application/json','Content-Type':'application/json','X-CSRFToken':session?.querySelector('input')?.value||''},body:data?JSON.stringify(data):undefined});
  if(!response.ok){
    const errors=await response.json().catch(()=>null);
    const text=errors&&Object.values(errors).flat().filter(x=>typeof x==='string').join(' ');
    throw new Error(text||'Не удалось выполнить запрос. Попробуйте ещё раз.');
  }
  return response.status===204 ? null as T : response.json();
}
function Data<T>({url,children}:{url:string;children:(data:T)=>React.ReactNode}){
  const q=useQuery({queryKey:['service',url],queryFn:()=>request<T>(url),retry:false});
  if(q.isError)return <p role="alert">{q.error.message} <button onClick={()=>q.refetch()}>Повторить</button></p>;
  if(!q.isSuccess)return <p role="status">Загружаем…</p>;
  return <>{children(q.data)}</>;
}
function Login(){return <div className="empty"><p>Войдите в профиль, чтобы открыть этот раздел.</p><a className="primary" href={'/profile?next='+encodeURIComponent(location.pathname+location.search)}>Войти</a></div>;}
type Input={key:string;label:string;type?:string;options?:[number|string,string][];optional?:boolean;min?:number;max?:number;value?:string|number};
function Action({url,method='POST',data={},inputs=[],label,success='Сохранено',after}:{url:string;method?:string;data?:Payload;inputs?:Input[];label:string;success?:string;after?:()=>void}){
  const cache=useQueryClient();
  const operation=useMutation({mutationFn:async(payload:Payload)=>request(url,method,method==='DELETE'?undefined:payload),onSuccess:()=>{void cache.invalidateQueries({queryKey:['service']});after?.();}});
  return <form className={'action-form '+(!inputs.length?'compact':'')} onSubmit={e=>{
    e.preventDefault();const payload={...data};
    for(const [key,value] of new FormData(e.currentTarget))if(typeof value==='string'&&value!=='')payload[key]=key==='appointment_date'?new Date(value).toISOString():value;
    operation.mutate(payload);
  }}>{inputs.map(f=><label key={f.key}>{f.label}{f.options?<select name={f.key} defaultValue={f.value??''} required={!f.optional}><option value="">Выберите</option>{f.options.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>:<input name={f.key} type={f.type||'text'} defaultValue={f.value} required={!f.optional} min={f.min} max={f.max}/>}</label>)}
    <button className={inputs.length?'primary':'outline'} disabled={operation.isPending}>{label}</button>
    {operation.isError&&<small role="alert">{operation.error.message}</small>}{operation.isSuccess&&<small role="status">{success}</small>}
  </form>;
}
const tab=new URLSearchParams(location.search).get('tab');
function Tabs({items}:{items:[string,string][]}){
  return <nav className="chips" aria-label="Подразделы">{items.map(([key,title],i)=><a key={key} aria-current={(tab===key||(!tab&&i===0))?'page':undefined} href={'?tab='+key}>{title}</a>)}</nav>;
}
type Review={id:number;user_username:string;rating:number;comment:string};
function Reviews({url}:{url:string}){
  return <details><summary>Отзывы</summary><Data<Review[]> url={url}>{rows=>rows.length?rows.map(r=><p key={r.id}><b>{r.user_username} · {r.rating}/5</b> {r.comment}</p>):<p>Отзывов пока нет.</p>}</Data>
  {signed&&<Action url={url} label="Оставить отзыв" inputs={[{key:'rating',label:'Оценка',type:'number',min:1,max:5},{key:'comment',label:'Комментарий',optional:true}]}/>}</details>;
}
type Product={id:number;title:string;description:string;price:string;image?:string;category_name:string;is_favorite:boolean};
type Category={id:number;name:string};
type Cart={items:{id:number;product_title:string;quantity:number;subtotal:number}[];total_cart_price:number};
type Order={id:number;status:string;total_price:string;order_items:{id:number;product_title:string;quantity:number}[]};
const statuses:Record<string,string>={pending:'В обработке',paid:'Оплачен',shipped:'Отправлен',delivered:'Доставлен',cancelled:'Отменён'};
function Products(){
  const [search,setSearch]=useState('');const [category,setCategory]=useState('');
  return <Data<Category[]> url="/categories/">{categories=><><div className="filters"><label>Поиск<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Название товара"/></label><label>Категория<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Все категории</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
    <Data<Product[]> url={'/products/?category='+category}>{rows=>{
      const found=rows.filter(p=>p.title.toLowerCase().includes(search.trim().toLowerCase()));
      return found.length?<div className="service-grid">{found.map(p=><article key={p.id}>{p.image&&<img className="product-photo" src={p.image} alt={p.title}/>}<small>{p.category_name}</small><h2>{p.title}</h2><p>{p.description}</p><strong>{p.price}</strong>
        {signed?<div className="actions"><Action url="/cart/add/" data={{product:p.id}} label="В корзину" success="Добавлено"/><Action url={'/products/'+p.id+'/favorite/'} label={p.is_favorite?'Убрать из избранного':'В избранное'} success="Готово"/></div>:<a href="/profile?next=/shop">Войти для покупки</a>}<Reviews url={'/products/'+p.id+'/reviews/'}/></article>)}</div>:<p className="empty">Товары не найдены.</p>;
    }}</Data>
    {manager&&<details><summary>Управление каталогом</summary><Action url="/categories/" label="Добавить категорию" inputs={[{key:'name',label:'Название категории'}]}/><Action url="/products/" label="Добавить товар" inputs={[{key:'title',label:'Название товара'},{key:'price',label:'Цена'},{key:'category',label:'Категория',options:categories.map(c=>[c.id,c.name])},{key:'description',label:'Описание',optional:true}]}/></details>}</>}</Data>;
}
function Basket(){return <Data<Cart> url="/cart/">{cart=>cart.items.length?<><div className="list">{cart.items.map(item=><article key={item.id}><h3>{item.product_title}</h3><p>Сумма: {item.subtotal}</p><Action url={'/cart/update/'+item.id+'/'} method="PATCH" label="Обновить" inputs={[{key:'quantity',label:'Количество',type:'number',min:1,value:item.quantity}]}/><Action url={'/cart/remove/'+item.id+'/'} method="DELETE" label="Убрать"/></article>)}</div><h2>Итого: {cart.total_cart_price}</h2><Action url="/orders/" label="Оформить заказ" inputs={[{key:'phone',label:'Телефон',type:'tel'},{key:'address',label:'Адрес доставки'}]} after={()=>location.assign('?tab=orders')}/></>:<p className="empty">Корзина пуста. <a href="/shop">Перейти в каталог</a></p>}</Data>;}
export function Shop(){return <div className="service"><div className="service-title"><div><h1>Магазин</h1><p>Всё для кормления, игр и ухода за питомцем.</p></div><img src="/static/island/jack.webp" alt="Маленький терьер"/></div><Tabs items={[[ 'catalog','Каталог'],['favorites','Избранное'],['basket','Корзина'],['orders','Заказы']]}/>
  {!tab||tab==='catalog'?<Products/>:!signed?<Login/>:tab==='basket'?<Basket/>:tab==='favorites'?<Data<{id:number;product:number;product_title:string;product_price:string}[]> url="/favorites/">{rows=>rows.length?rows.map(p=><article className="panel" key={p.id}><h2>{p.product_title}</h2><p>{p.product_price}</p><Action url="/cart/add/" data={{product:p.product}} label="В корзину"/><Action url={'/products/'+p.product+'/favorite/'} label="Убрать из избранного"/></article>):<p className="empty">Здесь появятся ваши избранные товары.</p>}</Data>:<Data<Order[]> url="/orders/">{rows=>rows.length?rows.map(o=><article className="panel" key={o.id}><h2>Заказ №{o.id}</h2><p>{statuses[o.status]} · {o.total_price}</p>{o.order_items.map(i=><div key={i.id}>{i.product_title} · {i.quantity} шт.</div>)}{manager&&<Action method="PATCH" url={'/orders/'+o.id+'/status/'} label="Изменить статус" inputs={[{key:'status',label:'Статус',options:Object.entries(statuses)}]}/>}</article>):<p className="empty">У вас пока нет заказов.</p>}</Data>}</div>;}
type Doctor={id:number;user:number;doctor_username:string;specialization:string;clinic_address:string;consultation_price:string;bio:string;is_available:boolean;schedules:{id:number;day_name:string;start_time:string;end_time:string}[]};
type Pet={id:number;owner:number;name:string;species_display:string;age_months:number;breed:string;vaccinations:{id:number;vaccine_name:string;date_given:string}[]};
type Visit={id:number;patient:number;pet_name:string;doctor_name:string;status_display:string;status:string;appointment_date:string;doctor_notes:string;complaint:string};
const species:[string,string][]=[['dog','Собака'],['cat','Кошка'],['bird','Птица'],['rodent','Грызун'],['other','Другой вид']];
const userId=Number(session?.dataset.user);
function MyPets(){return <><Data<Pet[]> url="/pets/">{rows=>rows.length?<div className="service-grid">{rows.map(p=><article key={p.id}><small>{p.species_display} · {p.age_months} мес.</small><h2>{p.name}</h2><p>{p.breed}</p><details><summary>Прививки</summary>{p.vaccinations.map(v=><p key={v.id}>{v.vaccine_name} · {v.date_given}</p>)}<Action url={'/pets/'+p.id+'/vaccinations/'} label="Добавить прививку" inputs={[{key:'vaccine_name',label:'Название вакцины'},{key:'date_given',label:'Дата прививки',type:'date'}]}/></details></article>)}</div>:<p className="empty">Добавьте первого питомца для записи к врачу.</p>}</Data>
  <details className="panel"><summary>Добавить питомца</summary><Action url="/pets/" label="Сохранить питомца" inputs={[{key:'name',label:'Кличка'},{key:'species',label:'Вид',options:species},{key:'age_months',label:'Возраст в месяцах',type:'number',min:0},{key:'breed',label:'Порода',optional:true}]}/></details></>;}
function Doctors(){return <Data<Doctor[]> url="/doctors/">{rows=><>{rows.length?<div className="service-grid">{rows.map(d=><article key={d.id}><small>{d.specialization}</small><h2>{d.doctor_username}</h2><p>{d.bio}</p><p>{d.clinic_address}</p><b>Приём · {d.consultation_price}</b><details><summary>Расписание и запись</summary>{d.schedules.map(s=><p key={s.id}>{s.day_name} · {s.start_time.slice(0,5)}–{s.end_time.slice(0,5)}</p>)}
  {!d.is_available||!d.schedules.length?<p>Запись пока закрыта.</p>:!signed?<Login/>:<Data<Pet[]> url="/pets/">{pets=>pets.some(p=>p.owner===userId)?<Action url="/appointments/" label="Записаться" data={{doctor:d.id}} inputs={[{key:'pet',label:'Питомец',options:pets.filter(p=>p.owner===userId).map(p=>[p.id,p.name])},{key:'appointment_date',label:'Дата и время',type:'datetime-local'},{key:'complaint',label:'Причина обращения'}]} after={()=>location.assign('?tab=visits')}/>:<a href="?tab=pets">Добавить своего питомца</a>}</Data>}</details><Reviews url={'/doctors/'+d.id+'/reviews/'}/>
  {clinician&&(d.user===userId||role==='admin')&&<details><summary>Настроить расписание</summary><Action url={'/doctors/'+d.id+'/schedule/'} label="Сохранить расписание" inputs={[{key:'day_of_week',label:'День недели',options:['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((v,i)=>[i,v])},{key:'start_time',label:'Начало',type:'time'},{key:'end_time',label:'Окончание',type:'time'}]}/></details>}</article>)}</div>:<p className="empty">Врачи пока не добавлены.</p>}
  {clinician&&!rows.some(d=>d.user===userId)&&<details><summary>Создать анкету врача</summary><Action url="/doctors/" label="Создать анкету" inputs={[{key:'specialization',label:'Специализация'},{key:'consultation_price',label:'Стоимость приёма'},{key:'clinic_address',label:'Адрес клиники',optional:true}]}/></details>}</>}</Data>;}
export function Clinic(){return <div className="service"><div className="service-title"><div><h1>Ветклиника</h1><p>Расписание врачей, записи на приём и прививки ваших питомцев.</p></div><img src="/static/island/murka.webp" alt="Полосатая кошка"/></div><Tabs items={[[ 'doctors','Врачи'],['pets','Питомцы'],['visits','Записи на приём']]}/>
  {!tab||tab==='doctors'?<Doctors/>:!signed?<Login/>:tab==='pets'?<MyPets/>:<Data<Visit[]> url="/appointments/">{rows=>rows.length?rows.map(v=><article className="panel" key={v.id}><small>{v.status_display}</small><h2>{v.pet_name}</h2><p>{v.doctor_name} · {new Date(v.appointment_date).toLocaleString('ru-RU')}</p><p>{v.complaint}</p>{v.doctor_notes&&<p>{v.doctor_notes}</p>}{v.patient===userId&&['pending','confirmed'].includes(v.status)&&<Action method="PATCH" url={'/appointments/'+v.id+'/cancel/'} label="Отменить запись"/>}{clinician&&<Action method="PATCH" url={'/appointments/'+v.id+'/doctor-update/'} label="Обновить запись" inputs={[{key:'status',label:'Статус',options:[['confirmed','Подтверждена'],['completed','Завершена'],['cancelled','Отменена']]},{key:'doctor_notes',label:'Рекомендации',optional:true}]}/>}</article>):<p className="empty">Записей на приём пока нет. <a href="/clinic">Выбрать врача</a></p>}</Data>}</div>;}
