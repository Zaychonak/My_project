import {useMutation,useQueryClient} from '@tanstack/react-query';
import './product-cards.css';
import {SectionHero} from './section-hero';
import {tr} from './locale';
import React, {useEffect,useRef,useState} from 'react';
import {Action,Data,Editor,Login,request,signed,role,type Input} from './forms';

const manager=role==='shopmanager'||role==='admin';
const tab=new URLSearchParams(location.search).get('tab');
export function Tabs({items}:{items:[string,string][]}){
  return <nav className="chips" aria-label={tr("Подразделы")}>{items.map(([key,title],i)=><a key={key} aria-current={(tab===key||(!tab&&i===0))?'page':undefined} href={'?tab='+key}>{title}</a>)}</nav>;
}
type Review={id:number;user_username:string;rating:number;comment:string};
export function ReviewList({url}:{url:string}){
  return <><Data<Review[]> url={url}>{rows=>rows.length?rows.map(r=><p key={r.id}><b>{r.user_username} · {r.rating}/5</b> {r.comment}</p>):<p>{tr("Отзывов пока нет.")}</p>}</Data>
  {signed&&<Action url={url} label={tr("Оставить отзыв")} inputs={[{key:'rating',label:tr("Оценка"),type:'number',min:1,max:5},{key:'comment',label:tr("Комментарий"),optional:true}]}/>}</>;
}
export type Product={id:number;title:string;description:string;price:string;image?:string;category:number;is_active:boolean;average_rating:number;reviews_count:number;category_name:string;is_favorite:boolean};
export type Category={id:number;name:string;description:string};
type Cart={items:{id:number;product_title:string;quantity:number;subtotal:number}[];total_cart_price:number};
type Order={phone:string;address:string;id:number;status:string;total_price:string;order_items:{id:number;product_title:string;quantity:number}[]};
const statuses:Record<string,string>={pending:tr("В обработке"),paid:tr("Оплачен"),shipped:tr("Отправлен"),delivered:tr("Доставлен"),cancelled:tr("Отменён")};
const categoryFields:Input[]=[{key:'name',label:tr("Название категории")},{key:'description',label:tr("Описание"),optional:true}];
function productFields(categories:Category[]):Input[]{return [
  {key:'title',label:tr("Название товара")},{key:'price',label:tr("Цена")},
  {key:'category',label:tr("Категория"),options:categories.map(c=>[c.id,c.name])},
  {key:'description',label:tr("Описание"),type:'textarea',optional:true},
  {key:'image',label:tr("Фото товара"),type:'file',optional:true},
  {key:'is_active',label:tr("Показывать в магазине"),options:[['true',tr("Да")],['false',tr("Нет")]],value:'true'}
];}
export function ProductCard({product:p,categories}:{product:Product;categories:Category[]}){
  const [panel,setPanel]=useState<'reviews'|'edit'|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const cache=useQueryClient();
  const base='/products/'+p.id+'/';
  const favorite=useMutation({mutationFn:()=>request(base+'favorite/','POST',{}),
    onSuccess:()=>cache.invalidateQueries({queryKey:['service']})});
  useEffect(()=>{if(panel)dialog.current?.showModal();},[panel]);
  const close=()=>setPanel(null);
  const login='/profile?next=/market';
  const heartLabel=p.is_favorite?tr("Убрать из избранного"):tr("В избранное");
  const stars=Math.min(5,Math.max(0,Math.round(p.average_rating)));
  return <article className="market-card">
    <div className="market-picture"><img src={p.image||'/static/island/shop/rope.webp'} alt={p.image?p.title:''} loading="lazy"/>
      {signed?<button className="market-heart" aria-label={heartLabel} aria-pressed={p.is_favorite} disabled={favorite.isPending} onClick={()=>favorite.mutate()}>{p.is_favorite?'♥':'♡'}</button>:
        <a className="market-heart" href={login} aria-label={heartLabel}>♡</a>}
      {manager&&<button className="market-edit" title={tr("Редактировать товар")} aria-label={tr("Редактировать товар")} onClick={()=>setPanel('edit')}>✎</button>}
    </div><div className="market-copy"><span className="market-category">{p.category_name}</span>
      <h2><button className="market-title" onClick={()=>setPanel('reviews')}>{p.title}</button></h2>
      <p className="market-description">{p.description}</p>
      <button className="market-rating" onClick={()=>setPanel('reviews')} aria-label={tr("Отзывы")+' · '+p.reviews_count}>
        <span aria-hidden="true">{'★'.repeat(stars)+'☆'.repeat(5-stars)}</span> {p.reviews_count?p.average_rating+' · '+p.reviews_count:tr("Пока без отзывов")}</button>
      <div className="market-buy"><strong>{Number(p.price).toLocaleString(document.documentElement.lang)} {tr("сом.")}</strong>
        {signed?<Action url="/cart/add/" data={{product:p.id}} label={tr("В корзину")} success={tr("Добавлено")}/>:<a className="primary" href={login}>{tr("В корзину")}</a>}</div>
      {favorite.isError&&<p role="alert">{favorite.error.message}</p>}
    </div>
    {panel&&<dialog ref={dialog} className="notice-dialog market-dialog" aria-label={p.title} onCancel={close}>
      <button className="notice-close" aria-label={tr("Закрыть окно")} onClick={close}>×</button>
      <h2>{panel==='reviews'?p.title:tr("Редактировать товар")}</h2>
      {panel==='reviews'?<><p>{p.description}</p><h3>{tr("Отзывы")}</h3><ReviewList url={base+'reviews/'}/></>:
        <><Action url={base} method="PATCH" label={tr("Сохранить")} after={close} inputs={productFields(categories).map(f=>({...f,value:String(p[f.key as keyof Product]??'')}))}/>
          <Action url={base} method="DELETE" label={tr("Удалить запись")} after={close}/></>}
    </dialog>}
  </article>;
}
function Products(){
  const [search,setSearch]=useState('');const [category,setCategory]=useState('');
  return <Data<Category[]> url="/categories/">{categories=><><div className="filters"><label>{tr("Поиск")}<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={tr("Название товара")}/></label><label>{tr("Категория")}<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">{tr("Все категории")}</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label></div>
    <Data<Product[]> url={'/products/?category='+category}>{rows=>{
      const found=rows.filter(p=>p.title.toLowerCase().includes(search.trim().toLowerCase()));
      return found.length?<div className="service-grid market-grid">{found.map(p=><ProductCard key={p.id} product={p} categories={categories}/>)}</div>:<p className="empty">{tr("Товары не найдены.")}</p>;
    }}</Data>
    {manager&&<details><summary>{tr("Управление каталогом")}</summary><Editor url="/categories/" fields={categoryFields} label={tr("Добавить категорию")}/>{categories.map(c=><Editor key={c.id} url={'/categories/'+c.id+'/'} row={c} fields={categoryFields} label={tr("Категория: ")+c.name}/>)}<Editor url="/products/" fields={productFields(categories)} label={tr("Добавить товар")}/></details>}</>}</Data>;
}
function Basket(){return <Data<Cart> url="/cart/">{cart=>cart.items.length?<><div className="list">{cart.items.map(item=><article key={item.id}><h3>{item.product_title}</h3><p>{tr("Сумма: ")}{item.subtotal}</p><Action url={'/cart/update/'+item.id+'/'} method="PATCH" label={tr("Обновить")} inputs={[{key:'quantity',label:tr("Количество"),type:'number',min:1,value:item.quantity}]}/><Action url={'/cart/remove/'+item.id+'/'} method="DELETE" label={tr("Убрать")}/></article>)}</div><Action url="/cart/clear/" method="DELETE" label={tr("Очистить корзину")}/><h2>{tr("Итого: ")}{cart.total_cart_price}</h2><Action url="/orders/" label={tr("Оформить заказ")} inputs={[{key:'phone',label:tr("Телефон"),type:'tel'},{key:'address',label:tr("Адрес доставки")}]} after={()=>location.assign('?tab=orders')}/></>:<p className="empty">{tr("Корзина пуста. ")}<a href="/shop">{tr("Перейти в каталог")}</a></p>}</Data>;}
export function Shop(){return <div className="service"><SectionHero title={tr("Магазин")} description={tr("Всё для кормления, игр и ухода за питомцем.")} photo="/static/island/jack.webp"/><Tabs items={[[ 'catalog',tr("Каталог")],['favorites',tr("Избранное")],['basket',tr("Корзина")],['orders',tr("Заказы")]]}/>
  {!tab||tab==='catalog'?<Products/>:!signed?<Login/>:tab==='basket'?<Basket/>:tab==='favorites'?<Data<{id:number;product:number;product_title:string;product_price:string}[]> url="/favorites/">{rows=>rows.length?rows.map(p=><article className="panel" key={p.id}><h2>{p.product_title}</h2><p>{p.product_price}</p><Action url="/cart/add/" data={{product:p.product}} label={tr("В корзину")}/><Action url={'/products/'+p.product+'/favorite/'} label={tr("Убрать из избранного")}/></article>):<p className="empty">{tr("Здесь появятся ваши избранные товары.")}</p>}</Data>:<Data<Order[]> url="/orders/">{rows=>rows.length?rows.map(o=><article className="panel" key={o.id}><h2>{tr("Заказ №")}{o.id}</h2><p>{statuses[o.status]} · {o.total_price}</p><details><summary>{tr("Доставка")}</summary><p>{o.address} · {o.phone}</p>{o.status==='pending'&&<Action url={'/orders/'+o.id+'/'} method="PATCH" label={tr("Сохранить контакты")} inputs={[{key:'address',label:tr("Адрес"),value:o.address},{key:'phone',label:tr("Телефон"),type:'tel',value:o.phone}]}/>}</details>{o.order_items.map(i=><div key={i.id}>{i.product_title} · {i.quantity}{tr(" шт.")}</div>)}{manager&&<Action method="PATCH" url={'/orders/'+o.id+'/status/'} label={tr("Изменить статус")} inputs={[{key:'status',label:tr("Статус"),options:Object.entries(statuses)}]}/>}</article>):<p className="empty">{tr("У вас пока нет заказов.")}</p>}</Data>}</div>;}
