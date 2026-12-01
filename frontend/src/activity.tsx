import React,{useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {browserFavorites,saveBookmark} from './bookmarks';

const groups={
  favorites:['Избранное','Сохранённые питомцы и товары появятся здесь.'],
  stories:['Мои истории','Вы пока не публиковали историй.'],
  applications:['Мои заявки','Здесь появятся заявки на усыновление и передержку.'],
  announcements:['Мои объявления','Здесь будут ваши анкеты животных и объявления о поиске.'],
  clinic:['Питомцы и приёмы','У вас пока нет питомцев и записей к врачу.'],
  shop:['Корзина и заказы','Здесь появятся товары в корзине и оформленные заказы.'],
  responses:['Лайки, отзывы и комментарии','Вы пока не оставляли откликов.'],
  support:['Помощь питомцам','Здесь будет учтена новая помощь, отмеченная с вашего аккаунта.']
} as const;
type Group=keyof typeof groups;
type RecordItem={title:string;detail:string;url:string};
export function Activity(){
  const [active,setActive]=useState<Group>('favorites');
  const cache=useQueryClient();
  const query=useQuery<Record<Group,RecordItem[]>>({queryKey:['activity'],queryFn:async()=>{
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
  if(query.isError)return <p role="alert">{query.error.message} <button onClick={()=>query.refetch()}>Повторить</button></p>;
  if(!query.data)return <p role="status">Загружаем ваши списки…</p>;
  const lists=query.data;
  const records=lists[active];
  return <section className="activity"><div className="activity-menu" role="group" aria-label="Мои списки">
    {(Object.keys(groups) as Group[]).map(key=><button key={key} aria-pressed={active===key} onClick={()=>setActive(key)}>{groups[key][0]} <span>{lists[key].length}</span></button>)}
    </div><h2>{groups[active][0]}</h2>
    {records.length?<ul>{records.map((r,i)=><li key={i}><a href={r.url}><strong>{r.title}</strong><small>{r.detail}</small></a></li>)}</ul>:<p>{groups[active][1]}</p>}
    {active==='favorites'&&legacy.length>0&&<><button className="outline" disabled={restore.isPending} onClick={()=>restore.mutate()}>Перенести избранное из этого браузера</button>{restore.isError&&<p role="alert">{restore.error.message}</p>}</>}
  </section>;
}
