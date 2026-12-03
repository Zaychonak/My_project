import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useQuery} from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {request,signed} from './forms';
import {tr} from './locale';
import {districts} from './map-fields';
import './map.css';

const layers={
  lost:['Потеряно','?', '#a04a36'],found:['Найдено','♥','#915743'],
  shelter:['Приюты','⌂','#805337'],clinic:['Ветклиники','✚','#78433b'],
  shop:['Зоомагазины','▤','#985d30'],help_point:['Пункты помощи','✦','#6d4939'],
} as const;
type Kind=keyof typeof layers;
type Entry={id:number;type:Kind;title:string;address:string;district:string;phone:string;hours?:string;
  latitude:number;longitude:number;photo:string|null;url:string;approx_radius_m?:number};
type Point=[number,number];
const city:Point=[38.5598,68.7870];
const basemaps={
  World_Street_Map:{label:'Схема города',attribution:'Tiles &copy; Esri &mdash; Source: Esri, OpenStreetMap contributors'},
  World_Imagery:{label:'Спутник',attribution:'Imagery &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'},
} as const;
type Basemap=keyof typeof basemaps;
const kinds=Object.keys(layers) as Kind[];
const radii=[1,3,5,10,0];
const key=(e:Entry)=>e.type+'-'+e.id;
const login='/profile?next=/map';

export function AnimalMap(){
  const canvas=useRef<HTMLDivElement>(null);
  const map=useRef<L.Map|null>(null);
  const [enabled,setEnabled]=useState<Kind[]>(kinds);
  const [district,setDistrict]=useState('');
  const [radius,setRadius]=useState(0);
  const [center,setCenter]=useState<Point>(city);
  const [selected,select]=useState<string|null>(new URLSearchParams(location.search).get('point'));
  const [popup,setPopup]=useState<HTMLDivElement|null>(null);
  const [pick,setPick]=useState<'center'|Entry|null>(null);
  const [draft,setDraft]=useState<{entry:Entry;point:Point}|null>(null);
  const [detail,setDetail]=useState<Entry|null>(null);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [basemap,setBasemap]=useState<Basemap>('World_Street_Map');
  const [tileError,setTileError]=useState(false);
  const tileLayer=useRef<L.TileLayer|null>(null);
  const params=new URLSearchParams({types:enabled.join(',')});
  if(district)params.set('district',district);
  if(radius){params.set('lat',String(center[0]));params.set('lng',String(center[1]));params.set('radius_km',String(radius));}
  const url='/api/map/markers/?'+params;
  const query=useQuery({queryKey:['service',url],queryFn:()=>request<Entry[]>(url),retry:false});
  const rows=query.data;
  const entry=rows?.find(e=>key(e)===selected);

  useEffect(()=>{
    const m=L.map(canvas.current!,{scrollWheelZoom:false}).setView(city,14);
    map.current=m;
    const observer=new ResizeObserver(()=>m.invalidateSize());
    observer.observe(canvas.current!);
    return ()=>{observer.disconnect();m.remove();map.current=null};
  },[]);
  useEffect(()=>{
    const tile=L.tileLayer(`https://server.arcgisonline.com/ArcGIS/rest/services/${basemap}/MapServer/tile/{z}/{y}/{x}`,{
      maxZoom:19,attribution:basemaps[basemap].attribution,
    });
    const onError=()=>setTileError(true);
    setTileError(false);
    tileLayer.current=tile;
    tile.on('tileerror',onError).addTo(map.current!);
    return ()=>{tile.off('tileerror',onError);tile.remove();tileLayer.current=null};
  },[basemap]);
  useEffect(()=>{
    const m=map.current!;
    const group=L.layerGroup().addTo(m);
    for(const item of rows||[]){
      const pos:Point=[item.latitude,item.longitude];
      const [,symbol,color]=layers[item.type];
      const mark=item.approx_radius_m
        ?L.circle(pos,{radius:item.approx_radius_m,color,weight:2,fillOpacity:.23,dashArray:'5 4'})
        :L.marker(pos,{title:item.title,icon:L.divIcon({className:'island-pin',html:'<b style="background:'+color+'">'+symbol+'</b>',iconSize:[34,34],iconAnchor:[17,17]})});
      mark.addTo(group).on('click',()=>{if(!pick)select(key(item))});
    }
    return ()=>{group.remove()};
  },[rows,pick]);
  useEffect(()=>{
    if(!radius)return;
    const circle=L.circle(center,{radius:radius*1000,color:'#986343',fillOpacity:.055,weight:2,interactive:false}).addTo(map.current!).bringToBack();
    map.current!.fitBounds(circle.getBounds(),{padding:[16,16],maxZoom:15});
    return ()=>{circle.remove()};
  },[center,radius]);
  useEffect(()=>{
    const m=map.current!;
    if(!entry||pick){setPopup(null);return;}
    const node=document.createElement('div');
    const pos:Point=[entry.latitude,entry.longitude];
    m.flyTo(pos,Math.max(14,m.getZoom()),{duration:.45});
    const pop=L.popup({maxWidth:255,minWidth:195,autoPan:true}).setLatLng(pos).setContent(node).openOn(m);
    setPopup(node);
    const closed=()=>select(null);
    pop.on('remove',closed);
    return ()=>{pop.off('remove',closed);pop.remove()};
  },[entry,pick]);
  useEffect(()=>{
    if(!pick)return;
    const m=map.current!;
    function chosen(e:L.LeafletMouseEvent){
      const pt:Point=[e.latlng.lat,e.latlng.lng];
      if(pick==='center'){setCenter(pt);setRadius(r=>r||3);}
      else if(pick)setDraft({entry:pick,point:pt});
      setPick(null);setStatus('');
    }
    m.on('click',chosen);
    return ()=>{m.off('click',chosen)};
  },[pick]);

  function locate(){
    if(!navigator.geolocation){setStatus(tr('Геолокация недоступна. Выберите точку на карте.'));return;}
    setStatus(tr('Определяем местоположение…'));
    navigator.geolocation.getCurrentPosition(p=>{setCenter([p.coords.latitude,p.coords.longitude]);setRadius(r=>r||3);setStatus('');},
      ()=>setStatus(tr('Геолокация недоступна. Выберите точку на карте.')),{timeout:10000});
  }
  async function submit(path:string,data:FormData|Record<string,number>,message:string){
    setBusy(true);setStatus('');
    try{await request(path,'POST',data);setStatus(tr(message));setDraft(null)}
    catch(err){setStatus(err instanceof Error?err.message:tr('Не удалось сохранить'))}
    finally{setBusy(false)}
  }
  const subscribe=()=>submit('/api/map/subscriptions/',{latitude:center[0],longitude:center[1],radius_km:radius},'Подписка сохранена');
  function toggle(k:Kind){select(null);setEnabled(prev=>prev.includes(k)?prev.filter(v=>v!==k):[...prev,k]);}
  const detailDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(draft||detail)detailDialog.current?.showModal()},[draft,detail]);
  return <section className="island-map"><div className="map-heading"><h1>{tr('Карта животных')}</h1><span>{tr('Душанбе')}</span></div>
    <div className="map-layout"><aside><fieldset><legend>{tr('Слои карты')}</legend><div className="map-chips">{kinds.map(k=><button key={k} aria-pressed={enabled.includes(k)} onClick={()=>toggle(k)}><b>{layers[k][1]}</b> {tr(layers[k][0])}</button>)}</div></fieldset>
      <label>{tr('Район')}<select value={district} onChange={e=>{setDistrict(e.target.value);select(null)}}><option value="">{tr('Все районы')}</option>{districts.map(d=><option key={d}>{d}</option>)}</select></label>
      <label>{tr('Радиус поиска')} · {radius?radius+' '+tr('км'):tr('Весь город')}<input type="range" min="0" max="4" value={radii.indexOf(radius)} onChange={e=>setRadius(radii[Number(e.target.value)])}/></label>
      <div className="map-actions"><button onClick={locate}>{tr('Рядом со мной')}</button><button onClick={()=>{select(null);setPick('center')}}>{tr('Выбрать центр')}</button></div>
      {signed?<button className="primary" disabled={busy||!radius} onClick={subscribe}>🔔 {tr('Уведомлять о пропажах в этом радиусе')}</button>:<a className="outline" href={login} title={tr('Войти для подписки')}>🔔 {tr('Уведомлять о пропажах в этом радиусе')}</a>}
      <h2>{tr('Найдено объектов')} · {rows?.length??'…'}</h2>
      {query.isError?<button onClick={()=>query.refetch()}>{tr('Не удалось загрузить карту. Повторить')}</button>:query.isPending?<p>{tr('Загружаем…')}</p>:!rows?.length?<p>{tr('Здесь пока нет объектов')}</p>:null}
      <div className="map-results">{rows?.map(e=><button aria-pressed={key(e)===selected} key={key(e)} onClick={()=>{setPick(null);select(key(e));canvas.current?.scrollIntoView({block:'nearest'})}}><b>{layers[e.type][1]} {e.title}</b><small>{tr(layers[e.type][0])} · {e.district||e.address}</small></button>)}</div>
    </aside><div className={'map-pane'+(pick?' picking':'')}><div ref={canvas} className="map-canvas" aria-label={tr('Интерактивная карта Душанбе')}/>
      <div className="map-basemaps" role="group" aria-label={tr('Режим карты')}>
        {(Object.keys(basemaps) as Basemap[]).map(mode=><button type="button" key={mode} aria-pressed={mode===basemap}
          onClick={()=>setBasemap(mode)}>{tr(basemaps[mode].label)}</button>)}
      </div>
      {pick&&<div className="map-hint">{tr('Нажмите на карту, чтобы выбрать место')} <button onClick={()=>setPick(null)}>{tr('Отмена')}</button></div>}
      {tileError&&<button className="map-tile-error" onClick={()=>{setTileError(false);tileLayer.current?.redraw()}}>{tr('Подложка карты недоступна. Повторить')}</button>}
    </div></div>
    {status&&<p role="status" className="map-feedback">{status}</p>}
    {entry&&popup&&!pick&&createPortal(<div className="map-popup">{entry.photo&&<img src={entry.photo} alt=""/>}<small>{tr(layers[entry.type][0])}</small><h3>{entry.title}</h3><p>{entry.address}</p>{entry.hours&&<p>{entry.hours}</p>}{entry.phone&&<p>{entry.phone}</p>}
      {entry.type==='shop'||entry.type==='help_point'?<button onClick={()=>setDetail(entry)}>{tr('Открыть карточку')}</button>:<a href={entry.url}>{tr('Открыть карточку')}</a>}
      {entry.approx_radius_m&&<>{signed?<button onClick={()=>{setPick(entry);select(null)}}>{tr('Я видел(а) этого питомца здесь')}</button>:<a href={login}>{tr('Войти, чтобы сообщить о встрече')}</a>}</>}
    </div>,popup)}
    {(draft||detail)&&<dialog ref={detailDialog} className="notice-dialog map-dialog" onCancel={()=>{setDraft(null);setDetail(null)}}>
      <button className="notice-close" onClick={()=>{setDraft(null);setDetail(null)}} aria-label={tr('Закрыть окно')}>×</button>
      {detail?<><h2>{detail.title}</h2><p>{detail.address}</p><p>{detail.phone}</p><p>{detail.hours}</p></>:draft&&<><h2>{tr('Место обнаружения')}</h2><p>{draft.entry.title}</p><form onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);data.set('notice',String(draft.entry.id));data.set('latitude',String(draft.point[0]));data.set('longitude',String(draft.point[1]));data.set('seen_at',new Date(String(data.get('seen_at'))).toISOString());if(!(data.get('photo') as File)?.size)data.delete('photo');void submit('/api/map/sightings/',data,'Отметка сохранена')} }>
       <label>{tr('Когда вы видели питомца?')}<input required name="seen_at" type="datetime-local" defaultValue={new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16)}/></label>
       <label>{tr('Комментарий')}<textarea maxLength={2000} name="comment"/></label><label>{tr('Фото')}<input type="file" name="photo" accept="image/*"/></label>
       <button className="primary" disabled={busy}>{tr('Отправить отметку')}</button>{status&&<p role="status">{status}</p>}</form></>}
    </dialog>}
  </section>;
}
