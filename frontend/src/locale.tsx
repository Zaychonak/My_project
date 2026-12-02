import React from 'react';
import account from './ru.json';
import english from './en.json';
import tajik from './tg.json';

type Language='ru'|'tg'|'en';
function readLanguage():Language{
  try {
    const saved=localStorage.getItem('os.language');
    if(saved==='en'||saved==='tg')return saved;
  } catch {}
  return 'ru';
}
const language=readLanguage();
document.documentElement.lang=language;
const dictionary:Record<string,string>=language==='en'?english:language==='tg'?tajik:{};

export function tr(source:string):string{
  const key=source.trim();
  return Object.hasOwn(dictionary,key)?source.replace(key,()=>dictionary[key]):source;
}
export function accountText(key:keyof typeof account,values?:{name:string}){
  const text=tr(account[key]);
  return values?text.replace('{{name}}',()=>values.name):text;
}
export function activityText(text:string){
  return text.split(' · ').map(part=>{
    const number=part.match(/^(\d+(?:[.,]\d+)?) (мес\.|кг|шт\.)$/);
    if(number)return number[1]+' '+tr(number[2]);
    if(part.startsWith('Заказ №'))return tr('Заказ №')+part.slice('Заказ №'.length);
    return tr(part);
  }).join(' · ');
}
document.title=document.title.split(' · ').map(tr).join(' · ');

export function LanguageSelect(){
  return <select className="language-select" aria-label={tr('Язык')} defaultValue={language}
    onChange={e=>{localStorage.setItem('os.language',e.target.value);location.reload();}}>
    <option value="ru" lang="ru" title="Русский">RU</option><option value="tg" lang="tg" title="Тоҷикӣ">TJ</option><option value="en" lang="en" title="English">EN</option>
  </select>;
}
