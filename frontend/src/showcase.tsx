import React,{useState} from 'react';
import {Data,role} from './forms';
import {tr} from './locale';
import {HomeNotices} from './lost-found';
import {DoctorCard,DoctorDialog,type Doctor,type Selection} from './clinic';
import {ShelterCard,type Shelter} from './shelters';
import {Card as StoryCard,StoryDialog,type DialogState,type Story} from './stories';
import {ProductCard,type Category,type Product} from './services';
import './showcase.css';

type Animal={id:number;name:string;photo:string|null;status:string;status_display:string;age_months:number;is_popular:boolean;target_amount:string;collected_amount:string;funding_percent:number};
function Section({title,path,children}:{title:string;path:string;children:React.ReactNode}){
  return <section><div className="section-heading"><h2>{tr(title)}</h2><a className="outline" href={path}>{tr("Смотреть всех")} →</a></div>{children}</section>;
}
function Stat<T>({url,label,count}:{url:string;label:string;count?:(rows:T[])=>number}){
  return <div><dt>{tr(label)}</dt><dd><Data<T[]> url={url}>{rows=><>{count?count(rows):rows.length}</>}</Data></dd></div>;
}
function NoItems(){return <p className="empty">{tr('Пока нет опубликованных карточек.')}</p>;}
function AnimalPreview({animal:a}:{animal:Animal}){
  return <article className="home-pet">
    {a.photo&&<div className="card-image-frame"><img loading="lazy" src={a.photo} alt={a.name}/></div>}
    <div className="home-pet-copy"><span className="market-category">{tr(a.status_display)}</span>
      <h3>{a.name}</h3><small>{a.age_months}{tr(" мес.")}</small>
      {Number(a.target_amount)>0&&<label>{tr("Собрано ")}{Number(a.collected_amount)}{tr(" из ")}{Number(a.target_amount)} {tr("сом.")}<progress value={a.funding_percent} max={100}/></label>}
      <a href={'/animals?id='+a.id} className="outline">{tr("Познакомиться")}</a></div>
  </article>;
}
export function Showcase(){
  const [doctor,setDoctor]=useState<Selection|null>(null);
  const [story,setStory]=useState<DialogState|null>(null);
  const shop=(categories:Category[])=><Data<Product[]> url="/products/">{rows=>{
    const top=rows.filter(p=>p.is_active).sort((a,b)=>b.reviews_count-a.reviews_count||b.average_rating-a.average_rating).slice(0,4);
    return top.length?<div className="service-grid market-grid">{top.map(p=><ProductCard key={p.id} product={p} categories={categories}/>)}</div>:<NoItems/>;
  }}</Data>;
  return <div className="home-showcase" id="care">
    <dl className="home-stats">
      <Stat<Animal> url="/animals/" label="Спасённых животных" count={rows=>rows.filter(a=>a.status==='adopted').length}/>
      <Stat url="/shelters/" label="Приютов-партнёров"/><Stat url="/doctors/" label="Врачей"/>
      <Stat<Story> url="/stories/" label="Счастливых историй" count={rows=>rows.filter(s=>s.is_approved).length}/>
    </dl>
    <Section title="Наши подопечные ищут дом" path="/animals"><Data<Animal[]> url="/animals/">{rows=>{
      const animals=rows.filter(a=>a.status!=='adopted').sort((a,b)=>Number(b.is_popular)-Number(a.is_popular)).slice(0,6);
      return animals.length?<div className="home-pet-grid">{animals.map(a=><AnimalPreview key={a.id} animal={a}/>)}</div>:<NoItems/>;
    }}</Data></Section>
    <HomeNotices/>
    <Section title="Наши приюты" path="/shelters"><Data<Shelter[]> url="/shelters/">{rows=>rows.length?<div className="home-row">{rows.slice(0,3).map(s=><ShelterCard key={s.id} s={s}/>)}</div>:<NoItems/>}</Data></Section>
    <Section title="Забота о здоровье — Ветклиника" path="/clinic"><Data<Doctor[]> url="/doctors/">{rows=>{
      const available=rows.filter(d=>d.is_available&&d.schedules.length).sort((a,b)=>b.average_rating-a.average_rating).slice(0,3);
      return available.length?<div className="home-row">{available.map(d=><DoctorCard key={d.id} doctor={d} open={setDoctor}/>)}</div>:<NoItems/>;
    }}</Data>{doctor&&<DoctorDialog selection={doctor} close={()=>setDoctor(null)}/>}</Section>
    <Section title="Истории спасения" path="/stories"><Data<Story[]> url="/stories/">{rows=>{
      const stories=rows.filter(s=>s.is_approved).slice(0,3);
      return stories.length?<div className="home-row">{stories.map(s=><StoryCard key={s.id} story={s} open={setStory}/>)}</div>:<NoItems/>;
    }}</Data>{story&&<StoryDialog state={story} close={()=>setStory(null)}/>}</Section>
    <Section title="Зоомагазин заботы" path="/market">{role==='admin'||role==='shopmanager'?<Data<Category[]> url="/categories/">{shop}</Data>:shop([])}</Section>
  </div>;
}
