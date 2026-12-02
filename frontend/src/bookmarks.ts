import {tr} from './locale';
import {useState} from 'react';
import {useMutation,useQuery,useQueryClient} from '@tanstack/react-query';
import {session,signed} from './forms';

export function browserFavorites(storageKey:string):string[]{
  try {
    const saved:unknown=JSON.parse(localStorage.getItem(storageKey)||'[]');
    return Array.isArray(saved)?saved.filter(x=>typeof x==='number'||typeof x==='string').map(String):[];
  } catch {return [];}
}

export async function saveBookmark(key:string,add:boolean){
  const response=await fetch('/profile/bookmarks/',{method:add?'PUT':'DELETE',
    headers:{'Content-Type':'application/json','X-CSRFToken':session?.querySelector('input')?.value||''},
    body:JSON.stringify({key})});
  if(!response.ok)throw new Error(tr("Не удалось сохранить избранное."));
}

export function useBookmarks(storageKey:string){
  const cache=useQueryClient();
  const [guest,setGuest]=useState(()=>browserFavorites(storageKey));
  const saved=useQuery<string[]>({queryKey:['bookmarks'],enabled:signed,queryFn:async()=>{
    const res=await fetch('/profile/bookmarks/');
    if(!res.ok)throw new Error(tr("Не удалось загрузить избранное."));
    return res.json();
  }});
  const keys=signed?saved.data||[]:guest;
  const update=useMutation({mutationFn:({key,add}:{key:string;add:boolean})=>saveBookmark(key,add),
    onSuccess:(_, {key,add})=>{
      cache.setQueryData<string[]>(['bookmarks'],(before=[])=>add?[...new Set([...before,key])]:before.filter(k=>k!==key));
      void cache.invalidateQueries({queryKey:['activity']});
    }});
  function toggle(key:string){
    const add=!keys.includes(key);
    if(signed){update.mutate({key,add});return;}
    const next=add?[...keys,key]:keys.filter(k=>k!==key);
    setGuest(next);
    try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}
  }
  return {keys,toggle,busy:signed&&(saved.isPending||update.isPending),error:update.error?.message||saved.error?.message};
}
