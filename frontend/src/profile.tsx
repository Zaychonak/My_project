import {tr} from './locale';
import {Activity} from './activity';
import React, { useState, useRef } from 'react';
import {Action} from './forms';
import {accountText as t} from './locale';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import styles from './register.module.css';


const fields = ['email', 'phone', 'country', 'address', 'age', 'bio', 'avatar'] as const;
type Field = typeof fields[number];
type Account = {date_joined:string;role:string;username:string; email:string; profile: null | {
  phone:string; country:string; address:string|null; age:number|null; bio:string|null; avatar:string|null;
}};
type Errors = Partial<Record<Field | 'form', string>>;

function csrf() {
  return document.querySelector<HTMLInputElement>('#profile-session input')?.value || '';
}

function SignIn() {
  const session = document.getElementById('profile-session')?.dataset;
  return <><h1>{t('profileTitle')}</h1><p>{t('profileIntro')}</p>
    <form action={"/profile"+location.search} method="post">
      <input type="hidden" name="csrfmiddlewaretoken" value={csrf()}/>
      <label className={styles.field}>{t('username')}<span className={styles.inputWrap}>
        <input required name="username" defaultValue={session?.username} autoComplete="username"/></span></label>
      <label className={styles.field}>{t('password')}<span className={styles.inputWrap}>
        <input required name="password" type="password" autoComplete="current-password"/></span></label>
      {session?.error==='yes' && <small role="alert">{t('loginError')}</small>}
      <button className={styles.submit}>{t('signIn')}</button>
    </form><a className={styles.accountLink} href="/register">{t('submit')}</a></>;
}

function Editor({account}:{account:Account}) {
  const client = useQueryClient();
  const [errors, setErrors] = useState<Errors>({});
  const [saved, setSaved] = useState(false);
  const [photoVersion, setPhotoVersion] = useState(0);
  const settingsRef = useRef<HTMLDetailsElement>(null);
  const upload = useRef<HTMLInputElement>(null);
  const save = useMutation({mutationFn:async (data:FormData) => {
    const photo = data.get('profile.avatar');
    if (photo instanceof File && !photo.size) data.delete('profile.avatar');
    const response = await fetch('/profile/', {method:'PATCH', headers:{'X-CSRFToken':csrf(),Accept:'application/json'},body:data});
    if (response.status===401) { location.reload(); return; }
    const result = await response.json();
    if (!response.ok) {
      const issues: Errors = {};
      for (const key of fields) {
        const message = key==='email' ? result.email : result.profile?.[key];
        if (Array.isArray(message)) issues[key]=message.join(' ');
      }
      if (!Object.keys(issues).length) issues.form=t('saveError');
      setErrors(issues);
      return;
    }
    client.setQueryData(['profile'], result);
    if (photo instanceof File && photo.size) setPhotoVersion(n=>n+1);

    setSaved(true);
  },onError:()=>setErrors({form:t('network')})});
  const roles:Record<string,string>={user:tr("Пользователь"),doctor:tr("Врач"),shopmanager:tr("Менеджер"),admin:tr("Администратор")};
  const identity=<div className="dashboard-identity">
    <button type="button" className="dashboard-avatar" aria-label={tr("Сменить фото профиля")} disabled={save.isPending} onClick={()=>upload.current?.click()}>
      {account.profile?.avatar?<img src={'/profile/photo?v='+photoVersion} alt=""/>:<strong>{account.username.slice(0,1).toUpperCase()}</strong>}
      <span>{tr("Сменить фото")}</span></button>
    <input hidden ref={upload} type="file" accept="image/*" onChange={e=>{
      const file=e.target.files?.[0]; if(!file)return;
      const data=new FormData();data.set('profile.avatar',file);setErrors({});setSaved(false);save.mutate(data);e.target.value='';
    }}/>
    {(errors.avatar||errors.form)&&<small role="alert">{errors.avatar||errors.form}</small>}
    <h2>{account.username}</h2><p>{account.email}</p><span className="dashboard-role">{roles[account.role]||account.role}</span>
    <small>{tr("С нами с ")}{new Date(account.date_joined).toLocaleDateString(document.documentElement.lang,{day:'numeric',month:'long',year:'numeric'})}</small>
  </div>;
  const controls=<div className="dashboard-controls"><button onClick={()=>{
    if(settingsRef.current){settingsRef.current.open=true;settingsRef.current.scrollIntoView({block:'center'});settingsRef.current.querySelector('input')?.focus({preventScroll:true});}
  }}>{tr("Редактировать личные данные")}</button><form action="/profile/sign-out" method="post"><input type="hidden" name="csrfmiddlewaretoken" value={csrf()}/>
    <button className={styles.accountLink}>{t('signOut')}</button></form></div>;
  const settings=<details ref={settingsRef} className="dashboard-settings"><summary>{tr("Личные данные")}</summary><form onChange={()=>{setSaved(false);setErrors({});}} onSubmit={event=>{
      event.preventDefault();setErrors({});setSaved(false);save.mutate(new FormData(event.currentTarget));
    }}>
      <fieldset className={styles.profileFields} disabled={save.isPending}>
        {fields.filter(key=>key!=='avatar').map(key=>{
          const name=key==='email'?key:'profile.'+key;
          const value=key==='email'?account.email:account.profile?.[key]??'';
          const attributes={id:key,name,'aria-invalid':!!errors[key],'aria-describedby':errors[key]?key+'-error':undefined};
          return <div className={styles.field} key={key}><label htmlFor={key}>{t(key)}</label>
            <div className={styles.inputWrap}>{key==='bio'?<textarea {...attributes} rows={3} defaultValue={value}/>:
              <input {...attributes} type={{email:'email',age:'number',phone:'tel',address:'text',country:'text'}[key]}
                defaultValue={value} required={key==='email'} min={key==='age'?5:undefined}
                maxLength={key==='phone'?20:key==='country'?100:undefined}/>}</div>
            {errors[key]&&<small role="alert" id={key+'-error'}>{errors[key]}</small>}
          </div>;
        })}
      </fieldset>
      {errors.form&&<small role="alert">{errors.form}</small>}
      {saved&&<span role="status">{t('saved')}</span>}
      <button className={styles.submit} disabled={save.isPending}>{t(save.isPending?'saving':'save')}</button>
    </form><details><summary>{tr("Управление аккаунтом")}</summary><Action url="/profile/" method="DELETE" label={tr("Удалить аккаунт и его данные")} after={()=>location.assign('/register')}/></details></details>;
  return <Activity identity={identity} controls={controls} settings={settings}/>;
}

export function ProfilePage() {
  const authenticated=document.getElementById('profile-session')?.dataset.authenticated==='yes';
  const profile=useQuery<Account|null>({queryKey:['profile'],enabled:authenticated,retry:false,queryFn:async()=>{
    const response=await fetch('/profile/',{headers:{Accept:'application/json'}});
    if(response.status===401) return null;
    if(!response.ok) throw new Error();
    return response.json();
  }});
  if(!authenticated || profile.data===null) return <SignIn/>;
  if(profile.isError) return <><h1>{t('profileTitle')}</h1><p role="alert">{t('loadError')}</p><button className={styles.submit} onClick={()=>profile.refetch()}>{t('retry')}</button></>;
  if(!profile.data) return <p role="status">{t('loading')}</p>;
  return <Editor account={profile.data}/>;
}
