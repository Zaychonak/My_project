import {SectionHero} from './section-hero';
import {tr} from './locale';
import {useBookmarks} from './bookmarks';
import React,{useState} from 'react';
import {Action,Data,Editor,Login,role,session,signed,type Input} from './forms';
const admin=role==='admin';
const mine=(id:number)=>admin||Number(session?.dataset.user)===id;
type Fields=Record<string,string|number|boolean|null>;
type Animal=Fields & {id:number;added_by:number;name:string;description:string;species_display:string;status_display:string;photo:string|null;status:string};
type Shelter=Fields & {id:number;name:string;address:string;phone:string;email:string;photo:string|null;description:string;animals_count:number};
type Application=Fields & {id:number;animal_name:string;app_type_display:string;status:string;status_display:string;address:string;phone:string;user:number;admin_comment:string};
const species:NonNullable<Input['options']>=[['dog',tr("Собака")],['cat',tr("Кошка")],['bird',tr("Птица")],['other',tr("Другой вид")]];
const status:Input['options']=[['looking_for_home',tr("Ищет дом")],['needs_foster',tr("Нужна передержка")],['on_foster',tr("На передержке")],['adopted',tr("Нашёл дом")]];
const photo:Input={key:'photo',label:tr("Фотография"),type:'file',optional:true};
const animalFields:Input[]=[{key:'name',label:tr("Кличка")},{key:'species',label:tr("Вид"),options:species},{key:'description',label:tr("О питомце")},{key:'breed',label:tr("Порода"),optional:true},{key:'age_months',label:tr("Возраст в месяцах"),type:'number',min:0},{key:'character',label:tr("Характер"),optional:true},{key:'health_status',label:tr("Здоровье"),optional:true},{key:'status',label:tr("Статус"),options:status},{key:'target_amount',label:tr("Цель сбора"),type:'number',min:0,optional:true},photo];
const applicationFields:Input[]=[{key:'application_type',label:tr("Как хотите помочь"),options:[['adoption',tr("Забрать домой")],['foster',tr("Временная передержка")]]},{key:'phone',label:tr("Телефон"),type:'tel'},{key:'address',label:tr("Адрес")},{key:'experience',label:tr("Опыт ухода"),optional:true},{key:'duration_days',label:tr("Срок передержки в днях"),optional:true,type:'number',min:1}];
function Picture({src,alt}:{src:string|null;alt:string}){return src?<span className="card-image-frame"><img className="community-photo" src={src} alt={alt} loading="lazy"/></span>:null;}
const search=new URLSearchParams(location.search);
export function Directory({examples}:{examples:React.ReactNode}){
  const [animalId,setAnimalId]=useState(search.get('id'));
  const [query,setQuery]=useState('');
  const [kind,setKind]=useState('');
  const shelter=search.get('shelter');
  const foster=search.get('status')==='needs_foster';
  const onlyMine=search.get('mine')==='1';
  const [favOnly,setFavOnly]=useState(false);
  const {keys:fav,toggle,busy,error}=useBookmarks('os.adoption.favorites');
  return <section className="service"><SectionHero title={foster?tr("Ищут временный дом"):tr("Животные")} description={tr("Познакомиться с подопечными")} photo="/static/island/max.webp"/>{error&&<p role="alert">{error}</p>}<div className="chips"><a href="/shelters">{tr("Приюты")}</a><a href="/applications">{tr("Мои заявки")}</a>{signed&&<a href={onlyMine?'/animals':'?mine=1'}>{onlyMine?tr("Все животные"):tr("Мои объявления")}</a>}{animalId&&<button onClick={()=>setAnimalId(null)}>{tr("Все анкеты")}</button>}{shelter&&<a href="/animals">{tr("Все приюты")}</a>}</div>
  <Data<Shelter[]> url="/shelters/">{shelters=>{const fields=[...animalFields,{key:'shelter',label:tr("Приют"),options:shelters.map(s=>[s.id,s.name] as [number,string]),optional:true}];return <>
    {signed&&<Editor fields={fields} url="/animals/" label={tr("Добавить питомца")}/>}
    <Data<Animal[]> url={onlyMine&&signed?'/animals/my/':'/animals/'+(shelter?'?shelter='+encodeURIComponent(shelter):'')}>{rows=>{
      if(!rows.length)return <><p className="empty">{foster?tr("Сейчас никто не ищет передержку."):onlyMine?tr("Вы пока не добавили питомцев."):shelter?tr("В этом приюте пока нет анкет."):tr("Пока нет опубликованных анкет. Ниже — примеры карточек.")}</p>{!onlyMine&&!shelter&&!foster&&examples}</>;
      const found=rows.filter(a=>(!foster||a.status==='needs_foster')&&(!animalId||String(a.id)===animalId)&&(!kind||a.species===kind)&&(!favOnly||fav.includes(String(a.id)))&&a.name.toLowerCase().includes(query.toLowerCase().trim()));
      return <><div className="filters"><label>{tr("Поиск по имени")}<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label><label>{tr("Вид")}<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">{tr("Все")}</option>{species.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><button className="outline" aria-pressed={favOnly} onClick={()=>setFavOnly(!favOnly)}>{favOnly?tr("Показать всех"):tr("Избранные")}</button></div><div className="service-grid animal-directory">{found.map(a=><article key={a.id}><Picture src={a.photo} alt={a.name}/><small>{tr(a.species_display)} · {tr(a.status_display)}</small><h2>{a.name}</h2><p>{a.description}</p><p>{[a.shelter_name,a.breed,a.character,a.health_status].filter(Boolean).join(' · ')}</p><button className="outline" aria-pressed={fav.includes(String(a.id))} disabled={busy} onClick={()=>toggle(String(a.id))}>{fav.includes(String(a.id))?tr("Убрать из избранного"):tr("В избранное")}</button>
      {a.status!=='adopted'&&<details open={search.get('adopt')==='1'&&animalId===String(a.id)||undefined}><summary>{tr("Забрать домой или на передержку")}</summary>{signed?<Action url="/applications/" data={{animal:a.id}} inputs={applicationFields} label={tr("Отправить заявку")} success={tr("Заявка отправлена")}/>:<Login/>}</details>}
      {Number(a.target_amount)>0&&<details><summary>{tr("Помощь питомцу")}</summary><p>{tr("Собрано ")}{a.collected_amount}{tr(" из ")}{a.target_amount}{tr(". Здесь можно отметить уже переданную помощь.")}</p><Action url={'/animals/'+a.id+'/donate/'} inputs={[{key:'amount',label:tr("Переданная сумма"),type:'number',min:1}]} label={tr("Записать сумму")}/></details>}
      {mine(a.added_by)&&<Editor url={'/animals/'+a.id+'/'} fields={fields} row={a} label={tr("Редактировать анкету")}/>}</article>)}</div>{!found.length&&<p>{tr("Совпадений нет.")}</p>}</>;
    }}</Data></>;}}</Data></section>;
}
function Applications(){return !signed?<Login/>:<Data<Application[]> url="/applications/">{rows=>rows.length?rows.map(a=><article key={a.id} className="panel"><small>{tr(a.status_display)}</small><h2>{a.animal_name}</h2><p>{tr(a.app_type_display)} · {a.phone}</p><p>{a.address}</p>{a.admin_comment&&<p>{a.admin_comment}</p>}{a.status==='pending'&&mine(a.user)&&<Editor row={a} fields={applicationFields} url={'/applications/'+a.id+'/'} label={tr("Изменить заявку")}/>}{admin&&<Action url={'/applications/'+a.id+'/review/'} method="PATCH" inputs={[{key:'status',label:tr("Решение"),options:[['approved',tr("Одобрить")],['rejected',tr("Отклонить")]]},{key:'admin_comment',label:tr("Комментарий"),optional:true}]} label={tr("Сохранить решение")}/>}</article>):<p className="empty">{tr("Заявок пока нет. ")}<a href="/animals">{tr("Посмотреть питомцев")}</a></p>}</Data>;}
const pages={
 '/applications':[tr("Заявки"),tr("Усыновление и временная передержка."),Applications],
} as const;
export function Community({path}:{path:keyof typeof pages}){const [title,subtitle,Body]=pages[path];return <section className="service"><div className="service-title"><div><h1>{title}</h1><p>{subtitle}</p></div><img src="/static/island/bruno.webp" alt=""/></div><Body/></section>;}
