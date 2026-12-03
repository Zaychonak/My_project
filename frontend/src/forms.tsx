import {tr} from './locale';
import React from 'react';
import {useQuery,useMutation,useQueryClient} from '@tanstack/react-query';
export const session=document.getElementById('profile-session');
export const signed=session?.dataset.authenticated==='yes';
export const role=session?.dataset.role;


type Payload=Record<string,string|number|boolean>;
export async function request<T>(path:string,method='GET',data?:Payload|FormData):Promise<T>{
  const response=await fetch(path,{method,headers:{Accept:'application/json','Accept-Language':document.documentElement.lang,...(data instanceof FormData?{}:{'Content-Type':'application/json'}),'X-CSRFToken':session?.querySelector('input')?.value||''},body:data instanceof FormData?data:data?JSON.stringify(data):undefined});
  if(!response.ok){
    const errors=await response.json().catch(()=>null);
    const text=errors&&Object.values(errors).flat().filter(x=>typeof x==='string').join(' ');
    throw new Error(text||tr("Не удалось выполнить запрос. Попробуйте ещё раз."));
  }
  return response.status===204 ? null as T : response.json();
}
export function Data<T>({url,children}:{url:string;children:(data:T)=>React.ReactNode}){
  const q=useQuery({queryKey:['service',url],queryFn:()=>request<T>(url),retry:false});
  if(q.isError)return <p role="alert">{q.error.message} <button onClick={()=>q.refetch()}>{tr("Повторить")}</button></p>;
  if(!q.isSuccess)return <p role="status">{tr("Загружаем…")}</p>;
  return <>{children(q.data)}</>;
}
export function Login(){return <div className="empty"><p>{tr("Войдите в профиль, чтобы открыть этот раздел.")}</p><a className="primary" href={'/profile?next='+encodeURIComponent(location.pathname+location.search)}>{tr("Войти")}</a></div>;}
export type Input={key:string;label:string;type?:string;options?:[number|string,string][];optional?:boolean;min?:number;max?:number;value?:string|number};
export function Action({url,method='POST',data={},inputs=[],label,success=tr("Сохранено"),after}:{url:string;method?:string;data?:Payload;inputs?:Input[];label:string;success?:string;after?:()=>void}){
  const cache=useQueryClient();
  const operation=useMutation({mutationFn:async(payload:Payload|FormData)=>request(url,method,method==='DELETE'?undefined:payload),onSuccess:()=>{void cache.invalidateQueries({queryKey:['service']});after?.();}});
  return <form className={'action-form '+(!inputs.length?'compact':'')} onSubmit={e=>{
    e.preventDefault();
    if(method==='DELETE'&&!window.confirm(label+'?'))return;
    const form=new FormData(e.currentTarget);
    const payload={...data};
    let withFile=false;
    for(const [key,value] of Array.from(form.entries())) {
      if ((key==='latitude'||key==='longitude') && value==='') form.delete(key);
      if(value instanceof File){if(value.size)withFile=true;else form.delete(key);}
    }
    if(withFile){for(const [key,value] of Object.entries(data))form.set(key,String(value));operation.mutate(form);return;}
    for(const [key,value] of form)if(typeof value==='string'&&(value!=='' || method==='PATCH'))payload[key]=key==='appointment_date'?new Date(value).toISOString():value;
    operation.mutate(payload);
  }}>{inputs.map(f=><label key={f.key}>{f.label}{f.options?<select name={f.key} defaultValue={f.value??''} required={!f.optional}><option value="">{tr("Выберите")}</option>{f.options.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>:f.type==='textarea'?<textarea name={f.key} rows={4} defaultValue={f.value} required={!f.optional}/>:<input name={f.key} type={f.type||'text'} accept={f.type==='file'?'image/*':undefined} defaultValue={f.type==='file'?undefined:f.value} required={!f.optional} min={f.min} max={f.max}/>}</label>)}
    <button className={inputs.length?'primary':'outline'} disabled={operation.isPending}>{label}</button>
    {operation.isError&&<small role="alert">{operation.error.message}</small>}{operation.isSuccess&&<small role="status">{success}</small>}
  </form>;
}

type Fields=Record<string,string|number|boolean|null>;
export function Editor({url,fields,row,label}:{url:string;fields:Input[];row?:object;label:string}){
  return <details className="portal-editor"><summary>{label}</summary><Action url={url} method={row?'PATCH':'POST'} inputs={fields.map(f=>({...f,value:(row as Fields | undefined)?.[f.key]!=null?String((row as Fields)[f.key]):f.value}))} label={tr("Сохранить")}/>
  {row&&<Action url={url} method="DELETE" label={tr("Удалить запись")}/>}</details>;
}
