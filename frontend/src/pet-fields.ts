import {tr} from './locale';
import type {Input} from './forms';
const species:[string,string][]=[['dog',tr("Собака")],['cat',tr("Кошка")],['bird',tr("Птица")],['rodent',tr("Грызун")],['other',tr("Другой вид")]];

export const petFields:Input[]=[{key:'name',label:tr("Кличка")},{key:'species',label:tr("Вид"),options:species},
  {key:'age_months',label:tr("Возраст в месяцах"),type:'number',min:0},{key:'breed',label:tr("Порода"),optional:true},
  {key:'gender',label:tr("Пол"),options:[['male',tr("Самец")],['female',tr("Самка")]],optional:true},
  {key:'weight_kg',label:tr("Вес в кг"),optional:true},{key:'photo',label:tr("Фото питомца"),type:'file',optional:true}];
export const vaccinationFields:Input[]=[{key:'vaccine_name',label:tr("Название вакцины")},{key:'date_given',label:tr("Дата прививки"),type:'date'},
        {key:'next_due_date',label:tr("Следующая прививка"),type:'date',optional:true},{key:'notes',label:tr("Заметка"),optional:true}];
