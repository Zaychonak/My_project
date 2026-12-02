import {SectionHero} from './section-hero';
import {tr} from './locale';
import React,{useEffect,useRef,useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {Action,Data,Login,request,role,session,signed} from './forms';
import './stories.css';

export type Story={id:number;author:number;author_username:string;animal:number|null;animal_name?:string;animal_photo?:string;photo:string|null;title:string;content:string;short_content:string;created_at:string;is_approved:boolean;is_liked:boolean;likes_count:number;comments_count:number};
type Comment={id:number;author_username:string;text:string;created_at:string};
export type DialogState={mode:'create'}|{mode:'edit'|'read'|'comments';story:Story};
const date=(value:string)=>new Date(value).toLocaleDateString(document.documentElement.lang,{day:'numeric',month:'long',year:'numeric'});
const storyUrl=(story:Story)=>'/stories/'+story.id+'/';
const query=new URLSearchParams(location.search);

const heroPuppy = new URL('./puppy.webp', import.meta.url).href;

function Comments({story}:{story:Story}){
  const url=storyUrl(story)+'comments/';
  const comments=useQuery({queryKey:['service',url],queryFn:()=>request<Comment[]>(url),refetchInterval:15000});
  const [text,setText]=useState('');
  const cache=useQueryClient();
  const send=useMutation({mutationFn:(value:string)=>request<Comment>(url,'POST',{text:value}),onSuccess:()=>{
    setText('');void cache.invalidateQueries({queryKey:['service']});
  }});
  return <section className="story-comments" aria-label={tr("Комментарии")}><h3>{tr("Комментарии")}</h3>
    {comments.isError?<p role="alert">{tr("Не удалось загрузить комментарии. ")}<button onClick={()=>comments.refetch()}>{tr("Повторить")}</button></p>:
      !comments.data?<p role="status">{tr("Загружаем…")}</p>:comments.data.length?comments.data.map(c=><div key={c.id}><b>{c.author_username}</b> <small>{date(c.created_at)}</small><p>{c.text}</p></div>):<p>{tr("Комментариев пока нет.")}</p>}
    {signed?<form onSubmit={e=>{e.preventDefault();if(text.trim()&&!send.isPending)send.mutate(text.trim());}}>
      <label>{tr("Ваш комментарий")}<textarea required rows={3} value={text} onChange={e=>setText(e.target.value)}/></label>
      <button className="primary" disabled={!text.trim()||send.isPending}>{tr("Отправить")}</button>
      {send.isError&&<p role="alert">{send.error.message}</p>}</form>:<a href="/profile?next=/stories">{tr("Войти, чтобы оставить комментарий")}</a>}
  </section>;
}

export function StoryDialog({state,close}:{state:DialogState;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  const commentsStart=useRef<HTMLDivElement>(null);
  useEffect(()=>{const dialog=ref.current!;dialog.showModal();
    if(state.mode==='comments')commentsStart.current?.focus();
    return ()=>dialog.close();},[state]);
  const story=state.mode==='create'?undefined:state.story;
  const writing=state.mode==='create'||state.mode==='edit';
  return <dialog ref={ref} className="story-dialog" onCancel={close} aria-labelledby="story-dialog-title">
    <button className="story-close" aria-label={tr("Закрыть окно")} onClick={close}>×</button>
    <h2 id="story-dialog-title">{writing?(story?tr("Редактировать историю"):tr("Рассказать историю")):story?.title}</h2>
    {writing?(signed?<Data<{id:number;name:string}[]> url="/animals/">{animals=><Action url={story?storyUrl(story):'/stories/'} method={story?'PATCH':'POST'}
      inputs={[{key:'title',label:tr("Заголовок"),value:story?.title},{key:'content',type:'textarea',label:tr("История"),value:story?.content},
        {key:'animal',label:tr("Питомец"),optional:true,options:animals.map(a=>[a.id,a.name]),value:story?.animal??''},{key:'photo',label:tr("Фотография"),type:'file',optional:true}]}
      label={story?tr("Сохранить изменения"):tr("Опубликовать историю")} after={close}/>}</Data>:<Login/>):
      story&&<>{(story.photo||story.animal_photo)&&<img className="story-full-photo" src={story.photo||story.animal_photo} alt={story.animal_name||''}/>}
        <div className="story-body">{story.content.split(/\r?\n\s*\n/).map((paragraph,index)=>{
          const emphasis=paragraph.match(/^\*\*(.+)\*\*$/s);
          return <p key={index}>{emphasis?<strong>{emphasis[1]}</strong>:paragraph}</p>;
        })}</div><div ref={commentsStart} tabIndex={-1}><Comments story={story}/></div></>}
  </dialog>;
}

export function Card({story:s,open}:{story:Story;open:(state:DialogState)=>void}){
  const cache=useQueryClient();
  const like=useMutation({mutationFn:()=>request(storyUrl(s)+'like/','POST',{}),onSuccess:()=>cache.invalidateQueries({queryKey:['service']})});
  const author=signed&&Number(session?.dataset.user)===s.author;
  const photo=s.photo||s.animal_photo;
  const menu=useRef<HTMLDetailsElement>(null);
  return <article className="story-card">
    <div className="story-byline"><span className="story-avatar" aria-hidden="true">{s.author_username.slice(0,1).toUpperCase()}</span>
      <div><b>{s.author_username}</b><time dateTime={s.created_at}>{date(s.created_at)}</time></div>
      {(author||role==='admin')&&<details ref={menu} className="story-menu"><summary aria-label={tr("Действия с историей «")+s.title+'»'}>•••</summary><div>
        {author&&<><button onClick={()=>{menu.current!.open=false;open({mode:'edit',story:s});}}>{tr("Редактировать")}</button><Action url={storyUrl(s)} method="DELETE" label={tr("Удалить историю")}/></>}
        {role==='admin'&&<Action url={storyUrl(s)+'moderate/'} method="PATCH" data={{is_approved:!s.is_approved}} label={s.is_approved?tr("Скрыть"):tr("Одобрить")} after={()=>{if(menu.current)menu.current.open=false;}}/>}
      </div></details>}
    </div>
    {photo&&<span className="card-image-frame"><img className="story-cover" src={photo} alt={s.animal_name||''} loading="lazy"/></span>}
    <div className="story-copy">{s.animal_name&&<span className="story-pet">{s.animal_name}</span>}{!s.is_approved&&<small>{tr("Скрытая публикация")}</small>}
      <h2>{s.title}</h2><p>{s.short_content}</p><button className="story-read" onClick={()=>open({mode:'read',story:s})}>{tr("Читать полностью")} <span className="action-arrow" aria-hidden="true">→</span></button></div>
    <div className="story-reactions">
      {signed?<button aria-pressed={s.is_liked} disabled={like.isPending} onClick={()=>like.mutate()}>{s.is_liked?'♥':'♡'}{tr(" Нравится · ")}{s.likes_count}</button>:
        <a href="/profile?next=/stories">{tr("♡ Нравится · ")}{s.likes_count}</a>}
      <button onClick={()=>open({mode:'comments',story:s})}>{tr("Комментарии · ")}{s.comments_count}</button>
    </div>{like.isError&&<p role="alert">{like.error.message}</p>}
  </article>;
}

export function Stories(){
  const mine=query.get('mine')==='1';
  const [input,setInput]=useState(query.get('search')||'');
  const [search,setSearch]=useState(input.trim());
  const [dialog,setDialog]=useState<DialogState|null>(null);
  useEffect(()=>{const timer=setTimeout(()=>{
    const url=new URL(location.href);
    const value=input.trim();
    if(value)url.searchParams.set('search',value);else url.searchParams.delete('search');
    history.replaceState(null,'',url);setSearch(value);
  },250);return ()=>clearTimeout(timer);},[input]);
  const params=new URLSearchParams();
  if(search)params.set('search',search);
  const all='/stories'+(params.size?'?'+params:'');
  const mineParams=new URLSearchParams(params);mineParams.set('mine','1');
  return <section className="stories">
    <SectionHero title={tr("Истории спасения и заботы")} description={tr("Первая прогулка, тихое мурчание, долгожданный дом. Здесь делятся тем, как меняется жизнь рядом с питомцем.")} photo={heroPuppy} alt={tr("Золотистый щенок отдыхает на пледе")}/>
    <div className="stories-toolbar"><nav aria-label={tr("Лента историй")}><a href={all} aria-current={!mine?'page':undefined}>{tr("Все истории")}</a>
      <a href={'/stories?'+mineParams} aria-current={mine?'page':undefined}>{tr("Мои истории")}</a></nav>
      <input type="search" aria-label={tr("Поиск по заголовку и тексту истории")} placeholder={tr("Поиск по историям")} value={input} onChange={e=>setInput(e.target.value)}/>
      <button className="story-create" onClick={()=>setDialog({mode:'create'})}>{tr("+ Рассказать историю")}</button></div>
    {mine&&!signed?<Login/>:<Data<Story[]> url={(mine?'/stories/my/':'/stories/')+(params.size?'?'+params:'')}>{rows=>rows.length?
      <div className="stories-grid">{rows.map(s=><Card key={s.id} story={s} open={setDialog}/>)}</div>:
      <p className="empty">{search?tr("По этому запросу историй пока нет."):mine?tr("Здесь появится ваша первая история."):tr("Историй пока нет.")}</p>}</Data>}
    {dialog&&<StoryDialog state={dialog} close={()=>setDialog(null)}/>}
  </section>;
}
