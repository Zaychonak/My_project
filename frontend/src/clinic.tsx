import {mapFields,focusMapCard} from './map-fields';
import {SectionHero} from './section-hero';
import {tr} from './locale';
import {petFields,vaccinationFields} from './pet-fields';
import React, {useEffect, useRef, useState} from 'react';
import {Action,Data,Editor,Login,session,signed,role,type Input} from './forms';
import {Tabs,ReviewList} from './services';
import './clinic.css';

export type Doctor={id:number;user:number;doctor_username:string;specialization:string;experience_years:number;home_visit:boolean;average_rating:number;reviews_count:number;clinic_address:string;consultation_price:string;bio:string;is_available:boolean;photo:string|null;schedules:{id:number;day_of_week:number;day_name:string;start_time:string;end_time:string}[]};
type Pet={id:number;photo:string|null;owner:number;name:string;species_display:string;age_months:number;weight_kg:string|null;breed:string;vaccinations:{id:number;vaccine_name:string;date_given:string}[]};
type Visit={id:number;patient:number;pet_name:string;doctor_name:string;status_display:string;status:string;appointment_date:string;doctor_notes:string;complaint:string};
const userId=Number(session?.dataset.user);
const doctorFields:Input[]=[...mapFields,{key:"phone",label:tr("Телефон"),optional:true},{key:'specialization',label:tr("Специализация")},{key:'consultation_price',label:tr("Стоимость приёма")},
  {key:'experience_years',label:tr("Стаж в годах"),type:'number',min:0},{key:'clinic_address',label:tr("Адрес клиники"),optional:true},
  {key:'bio',label:tr("О враче"),type:'textarea',optional:true},{key:'photo',label:tr("Портрет"),type:'file',optional:true},
  {key:'is_available',label:tr("Ведёт приём"),options:[['true',tr("Да")],['false',tr("Нет")]],value:'true'},
  {key:'home_visit',label:tr("Выезжает на дом"),options:[['true',tr("Да")],['false',tr("Нет")]],value:'false'}];

function DoctorSettings({doctor,own=true}:{doctor:Doctor;own?:boolean}) {
  const base='/doctors/'+doctor.id+'/';
  if(role!=='doctor'&&role!=='admin')return <details><summary>{tr("Моя анкета врача")}</summary>
    <Action url="/doctors/me/" method="PATCH" label={tr("Сохранить")} inputs={doctorFields.map(f=>({...f,value:String(doctor[f.key as keyof Doctor]??'')}))}/>
    <p>{tr("Настройка расписания доступна с ролью врача.")}</p></details>;
  return <>
    <Editor fields={doctorFields} row={doctor} url={base} label={own?tr("Моя анкета врача"):tr("Изменить анкету")}/>
    <details><summary>{tr("Настроить расписание")}</summary>
      {doctor.schedules.map(s=><div key={s.id}>
        {tr(s.day_name)} · {s.start_time.slice(0,5)}–{s.end_time.slice(0,5)}
        <Action method="DELETE" url={base+'schedule/'+s.day_of_week+'/'} label={tr("Убрать день: ")+tr(s.day_name)}/>
      </div>)}
      <Action url={base+'schedule/'} label={tr("Сохранить расписание")} inputs={[
        {key:'day_of_week',label:tr("День недели"),options:[tr("Пн"),tr("Вт"),tr("Ср"),tr("Чт"),tr("Пт"),tr("Сб"),tr("Вс")].map((v,i)=>[i,v])},
        {key:'start_time',label:tr("Начало"),type:'time'},{key:'end_time',label:tr("Окончание"),type:'time'}]}/>
    </details>
  </>;
}

function Cabinet(){
  return <Data<Doctor[]> url="/doctors/">{rows=>{
    const mine=rows.find(d=>d.user===userId);
    return <>
      {(role==='doctor'||mine)&&<section className="clinic-cabinet"><h2>{tr("Кабинет врача")}</h2>
        {mine?<DoctorSettings doctor={mine}/>:<Editor url="/doctors/" label={tr("Моя анкета врача")} fields={doctorFields}/>}
      </section>}
      {role==='admin'&&<details className="clinic-cabinet"><summary>{tr("Управление анкетами врачей")}</summary>
        {!mine&&<Editor url="/doctors/" label={tr("Создать анкету врача")} fields={doctorFields}/>}
        {rows.filter(d=>d!==mine).map(d=><details key={d.id}><summary>{d.doctor_username}</summary><DoctorSettings doctor={d} own={false}/></details>)}
      </details>}
    </>;
  }}</Data>;
}

function Booking({doctor}:{doctor:Doctor}){
  return <>
    {doctor.bio&&<p>{doctor.bio}</p>}
    {doctor.schedules.map(s=><p key={s.id}>{tr(s.day_name)} · {s.start_time.slice(0,5)}–{s.end_time.slice(0,5)}</p>)}
    {!doctor.is_available||!doctor.schedules.length?<p>{tr("Запись пока закрыта.")}</p>:!signed?<Login/>:
      <Data<Pet[]> url="/pets/">{rows=>{
        const pets=rows.filter(p=>p.owner===userId);
        return pets.length?<Action url="/appointments/" label={tr("Подтвердить запись")} data={{doctor:doctor.id}} inputs={[
          {key:'pet',label:tr("Питомец"),value:new URLSearchParams(location.search).get('pet')||'',options:pets.map(p=>[p.id,p.name])},
          {key:'appointment_date',label:tr("Дата и время"),type:'datetime-local'},
          {key:'complaint',label:tr("Причина обращения"),type:'textarea'}]} after={()=>location.assign('?tab=visits')}/>:
          <a href="?tab=pets">{tr("Добавить питомца для записи")}</a>;
      }}</Data>}
  </>;
}

export type Selection={doctor:Doctor;view:'booking'|'reviews'};
export function DoctorDialog({selection,close}:{selection:Selection;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current!;dialog.showModal();return ()=>dialog.close();},[]);
  const {doctor,view}=selection;
  return <dialog ref={ref} className="clinic-dialog" aria-labelledby="clinic-dialog-title" onClose={close}>
    <button type="button" className="clinic-close" aria-label={tr("Закрыть окно")} onClick={()=>ref.current?.close()}>×</button>
    <h2 id="clinic-dialog-title">{view==='reviews'?tr("Отзывы"):tr("Запись на приём")}</h2>
    <p><strong>{doctor.doctor_username}</strong> · {doctor.specialization}</p>
    {view==='reviews'?<ReviewList url={'/doctors/'+doctor.id+'/reviews/'}/>:<Booking doctor={doctor}/>}
  </dialog>;
}

export function DoctorCard({doctor:d,open}:{doctor:Doctor;open:(s:Selection)=>void}){
  const stars=Math.round(d.average_rating);
  const years=new Intl.PluralRules(document.documentElement.lang).select(d.experience_years);
  return <article className="clinic-card" id={"doctor-"+d.id} ref={focusMapCard}>
    <div className="clinic-person">
      {d.photo?<span className="card-image-frame"><img className="clinic-avatar" src={d.photo} alt=""/></span>:<span className="clinic-avatar" aria-hidden="true">{d.doctor_username.slice(0,1).toUpperCase()}</span>}
      <div><span className="clinic-badge">{d.specialization}</span><h2>{d.doctor_username}</h2></div>
    </div>
    <div className="clinic-rating"><span aria-hidden="true">{'★'.repeat(stars)+'☆'.repeat(5-stars)}</span>
      {d.reviews_count ? d.average_rating.toLocaleString(document.documentElement.lang)+tr("/5 · Отзывов: ")+d.reviews_count : tr("Пока без отзывов")}</div>
    <dl><dt>{tr("Стаж")}</dt><dd>{d.experience_years} {years==='one'?tr("год"):years==='few'?tr("года"):tr("лет")}</dd>
      <dt>{tr("Адрес")}</dt><dd>{d.clinic_address||tr("Уточняется")}</dd></dl>
    {d.home_visit&&<span className="clinic-badge home-visit">{tr("Выезд на дом")}</span>}
    <div className="clinic-card-bottom"><p>{tr("Приём ")}<strong>{Number(d.consultation_price).toLocaleString(document.documentElement.lang)}{tr(" сом.")}</strong></p>
      <div className="actions"><button className="primary" onClick={()=>open({doctor:d,view:'booking'})}>{tr("Записаться на приём")}</button>
        <button className="outline" onClick={()=>open({doctor:d,view:'reviews'})}>{tr("Отзывы")}</button></div>
    </div>
  </article>;
}

function Doctors(){
  const [params,setParams]=useState(()=>new URLSearchParams(location.search));
  const [search,setSearch]=useState(params.get('search')||'');
  const [selected,select]=useState<Selection|null>(null);
  const api=new URLSearchParams();
  for(const key of ['search','home_visit','ordering']){const value=params.get(key);if(value)api.set(key,value);}
  function filter(key:string,value:string){
    const next=new URLSearchParams(location.search);
    if(value)next.set(key,value);else next.delete(key);
    history.replaceState(null,'',location.pathname+(next.size?'?'+next:''));
    setParams(next);
  }
  useEffect(()=>{
    if(search.trim()===(params.get('search')||''))return;
    const timer=setTimeout(()=>filter('search',search.trim()),250);
    return ()=>clearTimeout(timer);
  },[search,params]);
  return <>
    <div className="clinic-filters">
      <label>{tr("Поиск врача")}<input type="search" placeholder={tr("Имя или специализация")} value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <label>{tr("Сортировка")}<select value={params.get('ordering')||''} onChange={e=>filter('ordering',e.target.value)}>
        <option value="">{tr("По умолчанию")}</option><option value="consultation_price">{tr("Сначала дешевле")}</option>
        <option value="-consultation_price">{tr("Сначала дороже")}</option><option value="-experience_years">{tr("Сначала опытнее")}</option>
      </select></label>
      <label className="clinic-switch"><input type="checkbox" checked={params.get('home_visit')==='true'} onChange={e=>filter('home_visit',e.target.checked?'true':'')}/>{tr("Только с выездом на дом")}</label>
    </div>
    <Data<Doctor[]> url={'/doctors/'+(api.size?'?'+api:'')}>{rows=>rows.length?
      <div className="clinic-grid">{rows.map(d=><DoctorCard key={d.id} doctor={d} open={select}/>)}</div>:
      <p className="empty">{api.size?tr("По вашему запросу врачи не найдены. Попробуйте изменить фильтры."):tr("Врачи пока не добавлены.")}</p>}</Data>
    {selected&&<DoctorDialog selection={selected} close={()=>select(null)}/>}
  </>;
}

function MyPets(){
  return <>
    <Editor fields={petFields} url="/pets/" label={tr("Добавить питомца")}/>
    <Data<Pet[]> url="/pets/">{rows=>rows.length?<div className="clinic-grid">{rows.map(p=><article className="clinic-card" key={p.id}>
      <div className="clinic-person">{p.photo&&<span className="card-image-frame"><img className="clinic-avatar" src={'/pets/'+p.id+'/portrait/'} alt=""/></span>}
        <div><span className="clinic-badge">{tr(p.species_display)}</span><h2>{p.name}</h2></div></div>
      <p>{[p.breed,p.age_months+tr(" мес."),p.weight_kg?Number(p.weight_kg)+tr(" кг"):tr("Вес не указан")].filter(Boolean).join(' · ')}</p>
      <h3>{tr("Прививки")}</h3>{p.vaccinations.length?<ul>{p.vaccinations.map(v=><li key={v.id}>{v.vaccine_name} · {v.date_given}</li>)}</ul>:<p>{tr("Прививки пока не указаны.")}</p>}
      <Editor fields={vaccinationFields}
        url={'/pets/'+p.id+'/vaccinations/'} label={tr("Добавить прививку")}/>
      {(userId===p.owner||role==='admin')&&<Editor fields={petFields} url={'/pets/'+p.id+'/'} row={p} label={tr("Редактировать питомца")}/>}
    </article>)}</div>:<p className="empty">{tr("Добавьте первого питомца для записи к врачу.")}</p>}</Data>
  </>;
}

function Visits(){
  return <Data<Visit[]> url="/appointments/">{rows=>rows.length?<div className="clinic-grid">{rows.map(v=><article className="clinic-card" key={v.id}>
    <span className={'clinic-badge status-'+v.status}>{tr(v.status_display)}</span><h2>{v.pet_name}</h2>
    <p>{v.doctor_name} · {new Date(v.appointment_date).toLocaleString(document.documentElement.lang,{dateStyle:'long',timeStyle:'short'})}</p>
    <p>{v.complaint}</p>{v.doctor_notes&&<p><b>{tr("Рекомендации")}</b><br/>{v.doctor_notes}</p>}
    {v.patient===userId&&['pending','confirmed'].includes(v.status)&&<Action method="PATCH" url={'/appointments/'+v.id+'/cancel/'} label={tr("Отменить запись")}/>}
    {(role==='doctor'||role==='admin')&&<details><summary>{tr("Обновить запись")}</summary><Action method="PATCH" url={'/appointments/'+v.id+'/doctor-update/'} label={tr("Сохранить изменения")} inputs={[
      {key:'status',label:tr("Статус"),options:[['pending',tr("Ожидает подтверждения")],['confirmed',tr("Подтверждена")],['completed',tr("Завершена")],['cancelled',tr("Отменена")]],value:v.status},
      {key:'doctor_notes',label:tr("Рекомендации"),value:v.doctor_notes,optional:true}]}/></details>}
  </article>)}</div>:<p className="empty">{tr("Записей на приём пока нет. ")}<a href="/clinic">{tr("Выбрать врача")}</a></p>}</Data>;
}

export function Clinic(){
  const tab=new URLSearchParams(location.search).get('tab')||'doctors';
  return <section className="service clinic"><SectionHero title={tr("Ветклиника")} description={tr("Расписание врачей, записи на приём и прививки ваших питомцев.")} photo="/static/island/murka.webp"/>
    {signed&&<Cabinet/>}
    <Tabs items={[[ 'doctors',tr("Врачи")],['pets',tr("Питомцы")],['visits',tr("Записи на приём")]]}/>
    {tab==='doctors'?<Doctors/>:!signed?<Login/>:tab==='pets'?<MyPets/>:<Visits/>}
  </section>;
}
