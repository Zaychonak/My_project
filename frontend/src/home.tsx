import {useBookmarks} from './bookmarks';
import {Data} from './forms';
import React, {useRef, useState} from 'react';

const pets = [
  {name:'Бруно',age:'2 года',kind:'Собака',note:'Любит долгие прогулки и мячик.',image:'bruno'},
  {name:'Мурка',age:'1 год',kind:'Кошка',note:'Любит мурлыкать на руках.',image:'murka'},
  {name:'Макс',age:'3 месяца',kind:'Собака',note:'Уже учится первым командам.',image:'max'},
  {name:'Луна',age:'1 год',kind:'Кошка',note:'Осторожная, но очень ласковая.',image:'luna'},
  {name:'Джек',age:'1 год',kind:'Собака',note:'Хорошо ладит с детьми.',image:'jack'}
];
const photo=(id:string)=>'/static/island/'+id+'.webp';

export function SiteNav() {
  return <nav className="site-nav" aria-label="Разделы сайта">{Object.entries({'/':'Главная','/animals':'Животные','/shelters':'Приюты','/lost-found':'Бюро находок','/stories':'Истории','/clinic':'Ветклиника','/shop':'Магазин','/profile':'Профиль'}).map(([url,label])=>
    <a key={url} href={url} aria-current={location.pathname===url?'page':undefined}>{label}</a>)}</nav>;
}

export function Animals({home=false}:{home?:boolean}) {
  const [kind,setKind]=useState('Все');
  const [search,setSearch]=useState('');
  const {keys:favorites,toggle:favorite,busy,error}=useBookmarks('os.gallery');
  const dialog=useRef<HTMLDialogElement>(null);
  const [selected,select]=useState(pets[0]);
  const shown=pets.filter(p=>(kind==='Все'||kind===p.kind||(kind==='Избранные'&&favorites.includes(p.image)))&&p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="animal-section" id="animals"><div className="section-heading">{home?<h2>Наши подопечные</h2>:<h1>Наши подопечные</h1>}
    <input type="search" className="name-search" aria-label="Поиск питомца по имени" placeholder="Поиск по имени" value={search} onChange={e=>setSearch(e.target.value)}/></div>
    <div className="chips" aria-label="Фильтр питомцев">{[['Все','Все'],['Собаки','Собака'],['Кошки','Кошка'],['Избранные','Избранные']].map(([label,value])=><button key={value} aria-pressed={kind===value} onClick={()=>setKind(value)}>{label}</button>)}</div>
    {error&&<p role="alert">{error}</p>}<div className="animal-grid">{shown.map(p=><article key={p.image} className="animal-card"><div className="pet-frame"><img loading="lazy" src={photo(p.image)} alt={p.kind+' '+p.name}/><button className="heart" disabled={busy} aria-label={'В избранное: '+p.name} aria-pressed={favorites.includes(p.image)} onClick={()=>favorite(p.image)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C9 18 2 13 2 7a5 5 0 0 1 10-1A5 5 0 0 1 22 7c0 6-7 11-10 14Z"/></svg></button></div>
    <div className="pet-copy"><small>{p.kind} · {p.age}</small><h3>{p.name}</h3><p>{p.note}</p><button className="outline" onClick={()=>{select(p);dialog.current?.showModal();}}>Познакомиться</button></div></article>)}</div>
    {!shown.length&&<p className="empty">{kind==='Избранные'?'Здесь появятся питомцы, которых вы отметите сердечком.':'Никого не нашли. Попробуйте другое имя.'}</p>}
    <dialog ref={dialog} className="pet-dialog" aria-labelledby="pet-title"><img src={photo(selected.image)} alt={selected.name}/><div><small>{selected.kind} · {selected.age}</small><h2 id="pet-title">{selected.name}</h2><p>{selected.note}</p><button className="outline" onClick={()=>dialog.current?.close()}>Закрыть</button></div></dialog>
  </section>;
}

export function Home(){
  return <><section className="island-hero"><div><h1>Островок<br/><em>Заботы</em></h1><p>Дай шанс на счастливую жизнь тем, кто больше всего в этом нуждается.</p><div className="actions"><a className="primary" href="/animals">Выбрать питомца</a><a className="outline" href="#care">Как позаботиться</a></div></div><img className="hero-photo" src={photo('together')} alt="Золотистый щенок прижался к полосатому котёнку" fetchPriority="high"/></section>
    <div className="quick-links">{[['/animals','Животные','Познакомиться с подопечными'],['/clinic','Ветклиника','Выбрать врача для питомца'],['/shop','Магазин','Подобрать товары для ухода']].map(([url,title,info])=><a href={url} key={url}><strong>{title}</strong><span>{info}</span></a>)}</div>
    <HomeAnimals/><section id="care" className="care"><h2>Забота каждый день</h2><div>{[['/clinic?tab=pets','Мои питомцы','Карточки питомцев и сведения о прививках.'],['/clinic?tab=visits','Мои записи','Предстоящие приёмы и рекомендации врача.'],['/shop?tab=orders','Мои заказы','Покупки для питомца и статус доставки.']].map(([url,name,note])=><a href={url} key={url}><div><h3>{name}</h3><p>{note}</p></div><span aria-hidden="true">↗</span></a>)}</div></section></>;
}

function HomeAnimals(){
  return <Data<{id:number;name:string;photo:string|null;species_display:string;status_display:string}[]> url="/animals/">{rows=>rows.length?<section className="animal-section"><div className="section-heading"><h2>Наши подопечные</h2><a href="/animals">Все анкеты</a></div><div className="service-grid">{rows.slice(0,3).map(a=><article key={a.id}>{a.photo&&<img className="community-photo" src={a.photo} alt={a.name}/>}<small>{a.species_display} · {a.status_display}</small><h3>{a.name}</h3><a href={'/animals?id='+a.id}>Познакомиться</a></article>)}</div></section>:<Animals home/>}</Data>;
}
