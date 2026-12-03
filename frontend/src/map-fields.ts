import {tr} from './locale';
import type {Input} from './forms';

export const districts=['Исмоили Сомони','Сино','Фирдавси','Шохмансур','Шохин'];
export const mapFields:Input[]=[
  {key:'district',label:tr('Район'),optional:true,options:districts.map(d=>[d,d])},
  {key:'latitude',label:tr('Широта'),optional:true},
  {key:'longitude',label:tr('Долгота'),optional:true},
];
export function focusMapCard(el:HTMLElement|null){
  if(el&&location.hash==='#'+el.id)el.scrollIntoView({block:'center'});
}
