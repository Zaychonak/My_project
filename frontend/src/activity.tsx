import React,{useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {Action} from './forms';
import './dashboard.css';
import {browserFavorites,saveBookmark} from './bookmarks';

const groups={
  favorites:['Избранное','Сохранённые питомцы и товары появятся здесь.'],
  clinic:['Питомцы и приёмы','Добавьте своего питомца в ветклинике, чтобы вести историю прививок и записываться на приём.'],
  applications:['Мои заявки','Здесь появятся заявки на усыновление и передержку.'],
  shop:['Корзина и заказы','Здесь появятся товары в корзине и оформленные заказы.'],
  stories:['Мои истории','Вы пока не публиковали историй.'],
  announcements:['Мои объявления','Здесь будут ваши анкеты животных и объявления о поиске.'],
  responses:['Лайки и отзывы','Вы пока не оставляли откликов.'],
  support:['Помощь питомцам','Здесь будет учтена новая помощь, отмеченная с вашего аккаунта.']
} as const;
type Group=keyof typeof groups;
type RecordItem={title:string;detail:string;url:string;image?:string;price?:string;action?:string;product?:number;notes?:string[]};
const emptyLinks:Record<Group,[string,string]>={
  favorites:['/animals','Посмотреть питомцев'], clinic:['/clinic?tab=pets','Мои питомцы'], applications:['/animals','Найти друга'],
  shop:['/shop','В магазин'], stories:['/stories','К историям'], announcements:['/animals','К анкетам'], responses:['/stories','Читать истории'], support:['/animals','Помочь питомцу']
};
const metrics = [['orders','Заказы','shop'],['visits','Записи к врачу','clinic'],['foster','Заявки на передержку','applications'],['favorites','Избранное','favorites']] as const;
export function Activity({identity,controls,settings}:{identity:React.ReactNode;controls:React.ReactNode;settings:React.ReactNode}){
  const [active,setActive]=useState<Group>('favorites');
  const cache=useQueryClient();
  const query=useQuery<Record<Group,RecordItem[]> & {stats:Record<string,number>}>({queryKey:['activity'],queryFn:async()=>{
    const response=await fetch('/profile/activity/');
    if(!response.ok)throw new Error('Не удалось загрузить списки.');
    return response.json();
  }});
  const [legacy,setLegacy]=useState(()=>[...new Set([...browserFavorites('os.gallery'),...browserFavorites('os.adoption.favorites')])]);
  const restore=useMutation({mutationFn:async()=>{
    for(const key of legacy)await saveBookmark(key,true);
  },onSuccess:()=>{
    try{localStorage.removeItem('os.gallery');localStorage.removeItem('os.adoption.favorites');}catch{}
    setLegacy([]);void cache.invalidateQueries({queryKey:['activity']});void cache.invalidateQueries({queryKey:['bookmarks']});
  }});
  const records=query.data?.[active] || [];
  return <div className="profile-dashboard">
    <aside className="dashboard-sidebar">{identity}
      <nav aria-label="Разделы личного профиля">{(Object.keys(groups) as Group[]).map(key=>
        <button type="button" key={key} aria-pressed={active===key} onClick={()=>setActive(key)}>{groups[key][0]}<span>{query.data?.[key].length??'—'}</span></button>)}</nav>
      {controls}
    </aside>
    <div className="dashboard-work"><h1>Мой профиль</h1>
      <div className="dashboard-stats">{metrics.map(([key,label,group])=><button key={key} onClick={()=>setActive(group)}>
        <strong>{query.data?.stats[key]??'—'}</strong><span>{label}</span></button>)}</div>
      <section className="dashboard-section"><h2>{groups[active][0]}</h2>
        {query.isError?<p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>Повторить</button></p>:
        !query.data?<p role="status">Загружаем ваши списки…</p>:records.length?<div className="dashboard-cards">{records.map((r,i)=>
          <article key={active+i}>{r.image&&<img src={r.image} alt="" loading="lazy"/>}<div>
            <h3>{r.title}</h3><p>{r.detail}</p>{r.price&&<strong>{r.price} сом.</strong>}
            {r.notes?.map((note,n)=><p key={n}>{note}</p>)}
            {r.product&&<Action url="/cart/add/" data={{product:r.product}} label="В корзину" success="Добавлено в корзину" after={()=>void cache.invalidateQueries({queryKey:['activity']})}/>}
            <a href={r.url}>{r.action||'Открыть раздел'} →</a></div></article>)}</div>:
          <div className="dashboard-empty"><p>{groups[active][1]}</p><a href={emptyLinks[active][0]}>{emptyLinks[active][1]} →</a></div>}
        {active==='favorites'&&legacy.length>0&&<><button className="outline" disabled={restore.isPending} onClick={()=>restore.mutate()}>Перенести избранное из этого браузера</button>{restore.isError&&<p role="alert">{restore.error.message}</p>}</>}
      </section>{settings}
    </div>
  </div>;
}
