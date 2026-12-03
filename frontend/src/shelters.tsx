import {mapFields,focusMapCard} from './map-fields';
import {SectionHero} from './section-hero';
import {tr} from './locale';
import React,{useEffect,useRef,useState} from 'react';
import {Action,Data,role,type Input} from './forms';
import './shelters.css';

export type Shelter={id:number;name:string;address:string;description:string;phone:string;email:string;photo:string|null;animals_count:number};
type Pet={id:number;name:string;age_months:number;photo:string|null;status:string};
function ShelterForm({s,close}:{s?:Shelter;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal()},[]);
  const fields:Input[]=[...mapFields,{key:'name',label:tr("Название")},{key:'description',label:tr("О приюте"),type:'textarea',optional:true},
    {key:'address',label:tr("Адрес")},{key:'phone',label:tr("Телефон"),type:'tel'},{key:'email',label:tr("Почта"),type:'email',optional:true},{key:'photo',label:tr("Фотография"),type:'file',optional:true}];
  const url=s?'/shelters/'+s.id+'/':'/shelters/';
  return <dialog className="notice-dialog" ref={ref} onCancel={close} aria-labelledby="shelter-dialog-title"><button className="notice-close" onClick={close} aria-label={tr("Закрыть окно")}>×</button>
    <h2 id="shelter-dialog-title">{s?tr("Редактировать приют"):tr("Добавить приют")}</h2>
    <Action url={url} method={s?'PATCH':'POST'} label={tr("Сохранить")} after={close} inputs={fields.map(f=>({...f,value:s?String(s[f.key as keyof Shelter]??''):undefined}))}/>
    {s&&<Action method="DELETE" url={url} label={tr("Удалить приют")} after={close}/>}</dialog>;
}
function House(){return <svg aria-hidden="true" viewBox="0 0 200 115" className="shelter-art"><ellipse cx="100" cy="102" rx="76" ry="7" fill="var(--ln)"/><g stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round"><path d="M53 58l47-37 47 37v42H53z" fill="var(--ac2)"/><path d="m42 59 58-46 58 46-8 8-50-39-50 39z" fill="var(--sf)"/><path d="M83 101V78a17 17 0 0 1 34 0v23" fill="var(--ac)"/></g></svg>;}
export function ShelterCard({s,edit}:{s:Shelter;edit?:()=>void}){
  const [open,setOpen]=useState(false);
  return <article className="shelter-card" id={"shelter-"+s.id} ref={focusMapCard}><div className="shelter-cover">{s.photo?<img src={s.photo} alt={s.name}/>:<House/>}
    <span>{tr("Питомцев в приюте: ")}{s.animals_count}</span></div><div className="shelter-info"><h2>{s.name}</h2><p>{s.description}</p>
    <address><div><span aria-label={tr("Адрес")}>⌖</span> {s.address}</div>
      <div><span aria-label={tr("Телефон")}>☎</span> {s.phone.match(/\d/)?<a href={'tel:'+s.phone.replace(/[^+\d]/g,'')}>{s.phone}</a>:s.phone}</div>
      {s.email&&<div><span aria-label={tr("Почта")}>✉</span> <a href={'mailto:'+s.email}>{s.email}</a></div>}</address>
    <div className="actions"><button className="primary" aria-expanded={open} onClick={()=>setOpen(!open)}>{open?tr("Свернуть список"):tr("Посмотреть питомцев приюта")}</button>
    {edit&&role==='admin'&&<button className="shelter-edit" aria-label={tr("Редактировать приют")} onClick={edit}>✎</button>}</div>
    {open&&<Data<{animals:Pet[]}> url={'/shelters/'+s.id+'/'}>{detail=>{
      const pets=detail.animals.filter(p=>p.status!=='adopted');
      return pets.length?<div className="shelter-pets">{pets.map(p=><div key={p.id}>{p.photo&&<span className="card-image-frame"><img src={p.photo} alt={p.name}/></span>}<strong>{p.name}</strong><small>{p.age_months}{tr(" мес.")}</small>
      <a href={'/animals?id='+p.id+'&adopt=1'}>{tr("Забрать домой")}</a></div>)}</div>:<p>{tr("В приюте пока нет питомцев, которые ищут дом.")}</p>;
    }}</Data>}</div></article>;
}
export function Shelters(){
  const [search,setSearch]=useState(new URLSearchParams(location.search).get('search')||'');
  const [term,setTerm]=useState(search);
  const [editor,setEditor]=useState<Shelter|null|undefined>(undefined);
  useEffect(()=>{const id=setTimeout(()=>{const u=new URL(location.href);if(search.trim())u.searchParams.set('search',search.trim());else u.searchParams.delete('search');history.replaceState(null,'',u);setTerm(search.trim());},220);return ()=>clearTimeout(id)},[search]);
  return <section className="service shelters"><SectionHero title={tr("Приюты")} description={tr("Здесь заботятся о животных, пока те ждут свою семью.")} photo="/static/island/luna.webp"/>
   <div className="shelter-tools"><label>{tr("Найти приют")}<input type="search" value={search} placeholder={tr("Название или адрес")} onChange={e=>setSearch(e.target.value)}/></label>
   {role==='admin'&&<button className="primary" onClick={()=>setEditor(null)}>{tr("+ Добавить приют")}</button>}</div>
   <Data<Shelter[]> url={'/shelters/'+(term?'?search='+encodeURIComponent(term):'')}>{rows=>rows.length?<div className="shelter-grid">{rows.map(s=><ShelterCard key={s.id} s={s} edit={()=>setEditor(s)}/>)}</div>:<p className="empty">{tr("Приюты не найдены.")}</p>}</Data>
   {editor!==undefined&&<ShelterForm s={editor||undefined} close={()=>setEditor(undefined)}/>}</section>;
}
