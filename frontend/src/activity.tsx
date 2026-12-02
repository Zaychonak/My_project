import {tr,activityText} from './locale';
import React,{useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {AddNotice,FormButton,Notices} from './lost-found';
import {petFields,vaccinationFields} from './pet-fields';
import {Action} from './forms';
import './dashboard.css';
import {browserFavorites,saveBookmark} from './bookmarks';

const groups={
  favorites:[tr("Избранное"),tr("Сохранённые питомцы и товары появятся здесь.")],
  clinic:[tr("Мои питомцы и приёмы"),tr("Добавьте своего питомца в ветклинике, чтобы вести историю прививок и записываться на приём.")],
  applications:[tr("Мои заявки"),tr("Здесь появятся заявки на усыновление и передержку.")],
  shop:[tr("Корзина и заказы"),tr("Здесь появятся товары в корзине и оформленные заказы.")],
  stories:[tr("Мои истории"),tr("Вы пока не публиковали историй.")],
  announcements:[tr("Мои объявления"),tr("Здесь будут ваши анкеты животных и объявления о поиске.")],
  responses:[tr("Лайки и отзывы"),tr("Вы пока не оставляли откликов.")],
  support:[tr("Помощь питомцам"),tr("Здесь будет учтена новая помощь, отмеченная с вашего аккаунта.")]
} as const;
type Group=keyof typeof groups;
type RecordItem={title:string;detail:string;url:string;image?:string;price?:string;action?:string;product?:number;notes?:string[];notice_id?:number;pet_id?:number};
const emptyLinks:Record<Group,[string,string]>={
  favorites:['/animals',tr("Посмотреть питомцев")], clinic:['/clinic?tab=pets',tr("Мои питомцы")], applications:['/animals',tr("Найти друга")],
  shop:['/shop',tr("В магазин")], stories:['/stories',tr("К историям")], announcements:['/animals',tr("К анкетам")], responses:['/stories',tr("Читать истории")], support:['/animals',tr("Помочь питомцу")]
};
const metrics = [['orders',tr("Заказы"),'shop'],['visits',tr("Записи к врачу"),'clinic'],['foster',tr("Заявки на передержку"),'applications'],['favorites',tr("Избранное"),'favorites']] as const;
export function Activity({identity,controls,settings}:{identity:React.ReactNode;controls:React.ReactNode;settings:React.ReactNode}){
  const [active,setActive]=useState<Group>('favorites');
  const cache=useQueryClient();
  const query=useQuery<Record<Group,RecordItem[]> & {stats:Record<string,number>}>({queryKey:['activity'],queryFn:async()=>{
    const response=await fetch('/profile/activity/');
    if(!response.ok)throw new Error(tr("Не удалось загрузить списки."));
    return response.json();
  }});
  const [legacy,setLegacy]=useState(()=>[...new Set([...browserFavorites('os.gallery'),...browserFavorites('os.adoption.favorites')])]);
  const restore=useMutation({mutationFn:async()=>{
    for(const key of legacy)await saveBookmark(key,true);
  },onSuccess:()=>{
    try{localStorage.removeItem('os.gallery');localStorage.removeItem('os.adoption.favorites');}catch{}
    setLegacy([]);void cache.invalidateQueries({queryKey:['activity']});void cache.invalidateQueries({queryKey:['bookmarks']});
  }});
  const records=(query.data?.[active] || []).filter(r=>!r.notice_id);
  return <div className="profile-dashboard">
    <aside className="dashboard-sidebar">{identity}
      <nav aria-label={tr("Разделы личного профиля")}>{(Object.keys(groups) as Group[]).map(key=>
        <button type="button" key={key} aria-pressed={active===key} onClick={()=>setActive(key)}>{groups[key][0]}<span>{query.data?.[key].length??'—'}</span></button>)}</nav>
      {controls}
    </aside>
    <div className="dashboard-work"><h1>{tr("Мой профиль")}</h1>
      <div className="dashboard-stats">{metrics.map(([key,label,group])=><button key={key} onClick={()=>setActive(group)}>
        <strong>{query.data?.stats[key]??'—'}</strong><span>{label}</span></button>)}</div>
      <section className="dashboard-section"><h2>{groups[active][0]}</h2>
        {active==='clinic'&&<FormButton label={tr("+ Добавить питомца")} title={tr("Новый питомец")} fields={petFields} url="/pets/" submit={tr("Сохранить питомца")}/>}
        {active==='announcements'&&<><AddNotice profile/><Notices profile url="/lost-found/my/"/></>}
        {query.isError?<p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>{tr("Повторить")}</button></p>:
        !query.data?<p role="status">{tr("Загружаем ваши списки…")}</p>:records.length?<div className="dashboard-cards">{records.map((r,i)=>
          <article key={active+i}>{r.image&&<span className="card-image-frame"><img src={r.image} alt="" loading="lazy"/></span>}<div>
            <h3>{activityText(r.title)}</h3><p>{activityText(r.detail)}</p>{r.price&&<strong>{r.price}{tr(" сом.")}</strong>}
            {r.notes?.map((note,n)=><p key={n}>{activityText(note)}</p>)}
            {r.pet_id&&<FormButton label={tr("+ Добавить прививку")} title={tr("Прививка · ")+r.title} fields={vaccinationFields} url={'/pets/'+r.pet_id+'/vaccinations/'} submit={tr("Сохранить прививку")}/>}
            {r.product&&<Action url="/cart/add/" data={{product:r.product}} label={tr("В корзину")} success={tr("Добавлено в корзину")} after={()=>void cache.invalidateQueries({queryKey:['activity']})}/>}
            <a href={r.url}>{tr(r.action||"Открыть раздел")} <span className="action-arrow" aria-hidden="true">→</span></a></div></article>)}</div>:
          active==='announcements'?null:<div className="dashboard-empty"><p>{groups[active][1]}</p><a href={emptyLinks[active][0]}>{emptyLinks[active][1]} <span className="action-arrow" aria-hidden="true">→</span></a></div>}
        {active==='favorites'&&legacy.length>0&&<><button className="outline" disabled={restore.isPending} onClick={()=>restore.mutate()}>{tr("Перенести избранное из этого браузера")}</button>{restore.isError&&<p role="alert">{restore.error.message}</p>}</>}
      </section>{settings}
    </div>
  </div>;
}
