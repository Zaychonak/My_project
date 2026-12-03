import {tr} from './locale';
import {Showcase} from './showcase';
import {useBookmarks} from './bookmarks';
import React, {useRef, useState} from 'react';

const pets = [
  {name:tr("Бруно"),age:tr("2 года"),kind:tr("Собака"),note:tr("Любит долгие прогулки и мячик."),image:'bruno'},
  {name:tr("Мурка"),age:tr("1 год"),kind:tr("Кошка"),note:tr("Любит мурлыкать на руках."),image:'murka'},
  {name:tr("Макс"),age:tr("3 месяца"),kind:tr("Собака"),note:tr("Уже учится первым командам."),image:'max'},
  {name:tr("Луна"),age:tr("1 год"),kind:tr("Кошка"),note:tr("Осторожная, но очень ласковая."),image:'luna'},
  {name:tr("Джек"),age:tr("1 год"),kind:tr("Собака"),note:tr("Хорошо ладит с детьми."),image:'jack'}
];
const photo=(id:string)=>'/static/island/'+id+'.webp';

export function SiteNav() {
  return <nav className="site-nav" aria-label={tr("Разделы сайта")}>{Object.entries({'/':tr("Главная"),'/animals':tr("Животные"),'/shelters':tr("Приюты"),'/lost-found':tr("Потеряшки"),'/map':tr("Карта"),'/stories':tr("Истории"),'/clinic':tr("Ветклиника"),'/market':tr("Магазин"),'/profile':tr("Профиль")}).map(([url,label])=>
    <a key={url} href={url} aria-current={(location.pathname===url||(url==='/market'&&location.pathname==='/shop'))?'page':undefined}>{label}</a>)}</nav>;
}

export function Animals({home=false}:{home?:boolean}) {
  const [kind,setKind]=useState(tr("Все"));
  const [search,setSearch]=useState('');
  const {keys:favorites,toggle:favorite,busy,error}=useBookmarks('os.gallery');
  const dialog=useRef<HTMLDialogElement>(null);
  const [selected,select]=useState(pets[0]);
  const shown=pets.filter(p=>(kind===tr("Все")||kind===p.kind||(kind===tr("Избранные")&&favorites.includes(p.image)))&&p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="animal-section" id="animals"><div className="section-heading">{home?<h2>{tr("Наши подопечные")}</h2>:<h1>{tr("Наши подопечные")}</h1>}
    <input type="search" className="name-search" aria-label={tr("Поиск питомца по имени")} placeholder={tr("Поиск по имени")} value={search} onChange={e=>setSearch(e.target.value)}/></div>
    <div className="chips" aria-label={tr("Фильтр питомцев")}>{[[tr("Все"),tr("Все")],[tr("Собаки"),tr("Собака")],[tr("Кошки"),tr("Кошка")],[tr("Избранные"),tr("Избранные")]].map(([label,value])=><button key={value} aria-pressed={kind===value} onClick={()=>setKind(value)}>{label}</button>)}</div>
    {error&&<p role="alert">{error}</p>}<div className="animal-grid">{shown.map(p=><article key={p.image} className="animal-card"><div className="pet-frame"><img loading="lazy" src={photo(p.image)} alt={p.kind+' '+p.name}/><button className="heart" disabled={busy} aria-label={tr("В избранное: ")+p.name} aria-pressed={favorites.includes(p.image)} onClick={()=>favorite(p.image)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21C9 18 2 13 2 7a5 5 0 0 1 10-1A5 5 0 0 1 22 7c0 6-7 11-10 14Z"/></svg></button></div>
    <div className="pet-copy"><small>{p.kind} · {p.age}</small><h3>{p.name}</h3><p>{p.note}</p><button className="outline" onClick={()=>{select(p);dialog.current?.showModal();}}>{tr("Познакомиться")}</button></div></article>)}</div>
    {!shown.length&&<p className="empty">{kind===tr("Избранные")?tr("Здесь появятся питомцы, которых вы отметите сердечком."):tr("Никого не нашли. Попробуйте другое имя.")}</p>}
    <dialog ref={dialog} className="pet-dialog" aria-labelledby="pet-title"><img src={photo(selected.image)} alt={selected.name}/><div><small>{selected.kind} · {selected.age}</small><h2 id="pet-title">{selected.name}</h2><p>{selected.note}</p><button className="outline" onClick={()=>dialog.current?.close()}>{tr("Закрыть")}</button></div></dialog>
  </section>;
}

function HeroMarks(){
  return <svg className="hero-marks" viewBox="0 0 800 540" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
    <defs>
      <g id="hero-paw"><ellipse cx="-15" cy="-7" rx="4" ry="6" transform="rotate(-22 -15 -7)"/><ellipse cx="-6" cy="-16" rx="4" ry="6"/><ellipse cx="6" cy="-16" rx="4" ry="6"/><ellipse cx="15" cy="-7" rx="4" ry="6" transform="rotate(22 15 -7)"/><path d="M-12 7Q0-13 12 7C20 22 6 17 0 17S-20 22-12 7Z"/></g>
      <path id="hero-heart" d="M0 13C-25-3-12-19 0-7C12-19 25-3 0 13Z"/>
    </defs>
    <use href="#hero-paw" transform="translate(48 62) rotate(-24)"/><use href="#hero-heart" transform="translate(530 82) rotate(13)"/>
    <use href="#hero-paw" transform="translate(606 350) rotate(21) scale(1.3)"/><use href="#hero-heart" transform="translate(126 478) rotate(-19) scale(.8)"/>
  </svg>;
}

export function Home(){
  return <><section className="island-hero"><HeroMarks/><div className="hero-copy"><h1>{tr("Островок")}<br/><em>{tr("Заботы")}</em></h1><p>{tr("Дай шанс на счастливую жизнь тем, кто больше всего в этом нуждается.")}</p><div className="actions"><a className="primary" href="/animals">{tr("Выбрать питомца")}</a><a className="outline" href="#care">{tr("Как позаботиться")}</a></div></div><img className="hero-photo" src={photo('together')} alt={tr("Золотистый щенок прижался к полосатому котёнку")} fetchPriority="high"/></section>
    <Showcase/></>;
}
