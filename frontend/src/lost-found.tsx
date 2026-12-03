import {mapFields,focusMapCard} from './map-fields';
import {SectionHero} from './section-hero';
import {tr} from './locale';
import React,{useEffect,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Action,Data,Login,session,role,signed,type Input} from './forms';
import './lost-found.css';

const kinds:NonNullable<Input['options']>=[['dog',tr("Собака")],['cat',tr("Кошка")],['bird',tr("Птица")],['other',tr("Другой вид")]];
const types:NonNullable<Input['options']>=[['lost',tr("Потеряно")],['found',tr("Найдено")]];
const noticeFields:Input[]=[...mapFields,
  {key:'post_type',label:tr("Тип объявления"),options:types},{key:'species',label:tr("Вид животного"),options:kinds},
  {key:'title',label:tr("Заголовок")},{key:'description',label:tr("Описание и особые приметы"),type:'textarea'},
  {key:'location',label:tr("Район или адрес")},{key:'event_date',label:tr("Дата события"),type:'date'},
  {key:'contact_phone',label:tr("Телефон для связи"),type:'tel'},{key:'photo',label:tr("Фото животного"),type:'file',optional:true}
];
type Notice={id:number;author:number;post_type:string;species:string;title:string;description:string;photo:string|null;species_display:string;location:string;event_date:string;contact_phone:string;is_resolved:boolean};

export function FormButton({label,title,url,fields,submit,compact=false}:{compact?:boolean;label:string;title:string;url:string;fields:Input[];submit:string}){
  const ref=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  const cache=useQueryClient();
  useEffect(()=>{if(open)ref.current?.showModal();},[open]);
  function close(){ref.current?.close();setOpen(false);}
  return <><button type="button" className="primary notice-create" aria-haspopup="dialog" aria-label={compact?label:undefined} title={compact?label:undefined} onClick={()=>setOpen(true)}>{compact?'+':label}</button>
    {open&&<dialog className="notice-dialog" ref={ref} aria-label={title} onCancel={close}>
      <button type="button" aria-label={tr("Закрыть окно")} className="notice-close" onClick={close}>×</button><h2>{title}</h2>
      {signed?<Action url={url} inputs={fields} label={submit} after={()=>{void cache.invalidateQueries({queryKey:['activity']});close();}}/>:<Login/>}
    </dialog>}</>;
}

export function AddNotice({profile=false,compact=false}:{profile?:boolean;compact?:boolean}){
  return <FormButton compact={compact} label={compact?tr("Подать объявление"):profile?tr("+ Добавить потеряшку"):tr("+ Подать объявление")} title={tr("Новое объявление")} url="/lost-found/" fields={noticeFields} submit={tr("Опубликовать объявление")}/>;
}

function NoticeEditor({notice}:{notice:Notice}){
  const ref=useRef<HTMLDialogElement>(null);
  const [open,setOpen]=useState(false);
  useEffect(()=>{if(open)ref.current?.showModal();},[open]);
  const close=()=>setOpen(false);
  const url='/lost-found/'+notice.id+'/';
  const label=tr("Изменить объявление");
  return <><button type="button" className="notice-pencil" title={label} aria-label={label} onClick={()=>setOpen(true)}>
    <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m4 20 4.5-1 12-12a2.5 2.5 0 0 0-3.5-3.5l-12 12L4 20Zm11.5-15 3.5 3.5"/></svg>
  </button>{open&&<dialog ref={ref} className="notice-dialog" aria-label={label} onCancel={close}>
    <button className="notice-close" aria-label={tr("Закрыть окно")} onClick={close}>×</button><h2>{label}</h2>
    <Action url={url} method="PATCH" inputs={noticeFields.filter(f=>!['latitude','longitude','location'].includes(f.key)).map(f=>({...f,value:String(notice[f.key as keyof Notice]??'')}))} label={tr("Сохранить")} after={close}/>
    <Action url={url} method="DELETE" label={tr("Удалить запись")} after={close}/>
  </dialog>}</>;
}

function NoticeCard({notice:n,profile}:{notice:Notice;profile:boolean}){
  const [phone,show]=useState(false);
  const owner=signed&&Number(session?.dataset.user)===n.author;
  const tel=n.contact_phone.replace(/[^\d+]/g,'');
  return <article className="notice-card" id={"notice-"+n.id} ref={focusMapCard}>
    <div className={'card-image-frame notice-picture'+(n.photo?'':' without-photo')}>
      {n.photo&&<img src={n.photo} alt={n.title} loading="lazy"/>}
      <span className={'notice-status '+(n.is_resolved?'resolved':n.post_type)}>{n.is_resolved?tr("Счастливо дома 🐾"):n.post_type==='lost'?tr("Потеряно"):tr("Найдено")}</span>
      <span className="notice-place">{n.location} · <time dateTime={n.event_date}>{new Date(n.event_date+'T12:00:00').toLocaleDateString(document.documentElement.lang)}</time></span>
    </div>
    {(owner||role==='admin')&&<NoticeEditor notice={n}/>}
    <div className="notice-copy"><small>{tr(n.species_display)}</small><h3>{n.title}</h3><p>{n.description}</p>
      <div className="notice-actions">{phone?(tel?<a className="notice-phone" href={'tel:'+tel}>{n.contact_phone}</a>:<span className="notice-phone">{n.contact_phone}</span>):<button className="notice-phone" onClick={()=>show(true)}>{tr("Показать телефон")}</button>}
      {owner&&!n.is_resolved&&<Action url={'/lost-found/'+n.id+'/resolve/'} method="PATCH" label={profile?tr("Отметить как найденного"):tr("Питомец нашёлся")} success={tr("Поиск завершён")}/>}</div>
    </div></article>;
}

export function Notices({url,profile=false}:{url:string;profile?:boolean}){
  return <Data<Notice[]> url={url}>{rows=>rows.length?<div className="notice-grid">{rows.map(n=><NoticeCard key={n.id} notice={n} profile={profile}/>)}</div>:
    <p className="empty">{profile?tr("Вы пока не добавили объявлений о потеряшках."):tr("Объявлений по этому запросу пока нет.")}</p>}</Data>;
}

export function HomeNotices(){
  return <section className="home-notices" aria-labelledby="home-notices-title">
    <div className="section-heading"><h2 id="home-notices-title">{tr("Потеряшки")}</h2>
      <div className="home-notice-actions"><a className="outline" href="/lost-found">{tr("Все объявления ")}<span aria-hidden="true">→</span></a><AddNotice compact/></div></div>
    <Data<Notice[]> url="/lost-found/?is_resolved=false">{rows=>{
      const recent=rows.filter(n=>!n.is_resolved).slice(0,3);
      if(!recent.length)return <p>{tr("Объявлений пока нет.")}</p>;
      return <div className="notice-grid">
        {recent.map(n=><NoticeCard key={n.id} notice={n} profile={false}/>)}
      </div>;
    }}</Data>
  </section>;
}

export function LostFound(){
  const [params,setParams]=useState(()=>new URLSearchParams(location.search));
  const [search,setSearch]=useState(params.get('search')||'');
  function filter(key:string,value:string){
    const next=new URLSearchParams(location.search);
    if(value)next.set(key,value);else next.delete(key);
    history.replaceState(null,'',location.pathname+(next.size?'?'+next:''));
    setParams(next);
  }
  useEffect(()=>{
    if(search.trim()===(params.get('search')||''))return;
    const timer=setTimeout(()=>filter('search',search.trim()),250);return ()=>clearTimeout(timer);
  },[params,search]);
  return <section className="service lost-found">
    <SectionHero title={tr("Потерянные и найденные животные")} description={tr("Узнали знакомую мордочку? Свяжитесь с автором и помогите питомцу вернуться домой.")} photo="/static/island/bruno.webp"><AddNotice/></SectionHero>
    <div className="notice-filters"><div className="chips" role="group" aria-label={tr("Тип объявления")}>{[['',tr("Все")],...types].map(([k,v])=><button key={k} aria-pressed={(params.get('post_type')||'')===k} onClick={()=>filter('post_type',String(k))}>{v}</button>)}</div>
      <label>{tr("Вид животного")}<select value={params.get('species')||''} onChange={e=>filter('species',e.target.value)}><option value="">{tr("Все виды")}</option>{kinds.map(([k,v])=><option value={k} key={k}>{v}</option>)}</select></label>
      <label className="active-notices"><input type="checkbox" checked={params.get('is_resolved')==='false'} onChange={e=>filter('is_resolved',e.target.checked?'false':'')}/>{tr("Только актуальные")}</label>
      <label>{tr("Поиск")}<input type="search" placeholder={tr("Адрес или описание")} value={search} onChange={e=>setSearch(e.target.value)}/></label>
    </div><Notices url={'/lost-found/'+(params.size?'?'+params:'')}/>
  </section>;
}
