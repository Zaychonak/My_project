
import {tr} from './locale';
import {LostFound} from './lost-found';
import {Chat} from './chat';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {accountText as t,LanguageSelect} from './locale';
import {Shelters} from './shelters';
import {Stories} from "./stories";
import {Community,Directory} from "./community";
import { Home, Animals, SiteNav } from './home';
import {Shop} from './services';
import {Clinic} from './clinic';
import './site.css';
import { ProfilePage } from './profile';
import '@fontsource-variable/nunito/index.css';
import '@fontsource-variable/nunito/wght-italic.css';
import './tokens.css';
import styles from './register.module.css';
import './atmosphere.css';

const AnimalMap=React.lazy(()=>import('./map').then(m=>({default:m.AnimalMap})));

function readNightMode() {
  try { return JSON.parse(localStorage.getItem('os.theme') || 'null')?.theme === 'dark'; }
  catch { return false; }
}
document.documentElement.dataset.theme = readNightMode() ? 'dark' : 'light';

function ThemeSwitch() {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === 'dark');
  const label = tr(dark ? 'Включить дневной режим' : 'Включить ночной режим');
  function toggle() {
    const theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('os.theme', JSON.stringify({palette:'caramel', theme})); } catch {}
    setDark(!dark);
  }
  return <button className={styles.mode} type="button" onClick={toggle} aria-label={label} title={label}>
    <svg aria-hidden="true" viewBox="0 0 24 24">{dark
      ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></>
      : <path d="M20.5 14a8.6 8.6 0 0 1-10.7-10.7A8.8 8.8 0 1 0 20.5 14Z"/>}</svg>
  </button>;
}

function Paw() {
  return <svg viewBox="0 0 48 48" aria-hidden="true" fill="currentColor">
    <ellipse cx="8" cy="19" rx="5" ry="7" transform="rotate(-26 8 19)"/><ellipse cx="18" cy="10" rx="5" ry="7"/><ellipse cx="30" cy="10" rx="5" ry="7"/><ellipse cx="40" cy="19" rx="5" ry="7" transform="rotate(26 40 19)"/>
    <path fillRule="evenodd" d="M24 18c-6 0-9 6-14 12-6 9 0 15 8 13 5-2 7-2 12 0 8 2 14-4 8-13-5-6-8-12-14-12Zm0 18c-2-2-8-6-6-9 1-3 5-3 6 0 2-3 6-3 7 0 1 3-4 7-7 9Z"/></svg>;
}

function Logo() {
  return <a href="/" className={styles.logo} aria-label={tr("Островок Заботы — на главную")}><Paw/>
    <strong>{t('brand1')}<br/>{t('brand2')}</strong></a>;
}

const schema = z.object({
  username:z.string().trim().min(1,t('required')).max(150,t('longName')).regex(/^[\p{L}\p{N}_@.+-]+$/u,t('invalidName')),
  email:z.string().trim().min(1,t('required')).email(t('invalidEmail')),
  password:z.string().min(6,t('shortPassword'))
});
type Fields = z.infer<typeof schema>;
const fields = ['username','email','password'] as const;

class RegistrationError extends Error {
  constructor(readonly details: Record<string, unknown>) { super(t('server')); }
}
async function createAccount(data: Fields): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/register/', {method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','Accept-Language':document.documentElement.lang},body:JSON.stringify(data)});
  } catch { throw new Error(t('network')); }
  if (response.status===201) return data.username;
  throw new RegistrationError(await response.json().catch(()=>({})));
}

function Registration() {
  const {register, handleSubmit, setError, clearErrors, reset, formState:{errors}} = useForm<Fields>({resolver:zodResolver(schema)});
  const [visible, setVisible] = useState(false);
  const mutation = useMutation({mutationFn:createAccount, retry:false,
    onSuccess:()=>reset(),
    onError:(error)=>{
      let handled=false;
      if(error instanceof RegistrationError) for(const name of fields) {
        const issue=error.details?.[name];
        if(Array.isArray(issue) && typeof issue[0]==='string') {
          setError(name,{message:issue[0]},{shouldFocus:!handled}); handled=true;
        }
      }
      if(!handled) setError('root',{message:error.message});
    }
  });
  if(mutation.isSuccess) return <div role="status"><h1>{t('success')}</h1><p>{t('welcome',{name:mutation.data})}</p><a className={styles.accountLink} href="/profile">{t('openProfile')}</a></div>;
  return <><h1>{t('title')}</h1><p>{t('intro')}</p>
    <form noValidate onSubmit={handleSubmit(data=>{clearErrors();mutation.mutate(data);})}>
      {fields.map(name=><div className={styles.field} key={name}>
        <label htmlFor={name}>{t(name)}</label><div className={styles.inputWrap}>
          <input {...register(name)} id={name} required autoComplete={name==='password'?'new-password':name} type={name==='password'?(visible?'text':'password'):name==='email'?'email':'text'}
            aria-invalid={!!errors[name]} aria-describedby={errors[name]?`${name}-error`:name==='password'?'password-hint':undefined}/>
          {name==='password' && <button type="button" aria-label={t(visible?'hide':'show')} aria-pressed={visible} onClick={()=>setVisible(!visible)}>
            <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{visible&&<path d="m3 3 18 18"/>}</svg>
          </button>}</div>
        {errors[name]?<small role="alert" id={name+'-error'}>{errors[name]?.message}</small>:name==='password'&&<small id="password-hint">{t('hint')}</small>}
      </div>)}
      {errors.root&&<small role="alert">{errors.root.message}</small>}
      <button className={styles.submit} disabled={mutation.isPending}>{t(mutation.isPending?'pending':'submit')}</button>
    </form><a className={styles.accountLink} href="/profile">{t('existingAccount')}</a></>;
}

function Page() {
  const [trail, setTrail] = useState<{id:number; left:number; top:number} | null>(null);

  function showPaws(event: React.MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element)) return;
    const control = event.target.closest('button:enabled, input:enabled, textarea:enabled, a[href]');
    if (!control) return;
    const bounds = control.getBoundingClientRect();
    // Keyboard activation also emits a click, without pointer coordinates.
    const x = event.detail ? event.clientX : bounds.left + bounds.width / 2;
    const y = event.detail ? event.clientY : bounds.top;
    const left = Math.max(4, Math.min(x + 6, window.innerWidth - 66));
    const top = Math.max(4, Math.min(y < 44 ? bounds.bottom : y - 40, window.innerHeight - 42));
    setTrail(previous => ({id:(previous?.id ?? 0) + 1, left, top}));
  }

  const path = location.pathname;
  const account = path === '/profile' || path === '/register';
  return <div className={styles.page} data-page={path} onClickCapture={showPaws}>
    <header><div className={styles.bar}><Logo/><SiteNav/><div className={styles.preferences}><LanguageSelect/><ThemeSwitch/></div></div></header>
    {path==='/profile' && document.getElementById('profile-session')?.dataset.authenticated==='yes' ? <main className="dashboard-main"><ProfilePage/></main> : account ? <main><section className={styles.content}>
      <button type="button" className={styles.emblem} aria-label={t('paws')}><Paw/></button>
      {location.pathname === '/profile' ? <ProfilePage/> : <Registration/>}
    </section></main> : <main className="site-main">{path === '/map' ? <React.Suspense fallback={<p>{tr('Загружаем…')}</p>}><AnimalMap/></React.Suspense> : (path === '/shop' || path === '/market') ? <Shop/> : path === '/clinic' ? <Clinic/> : path === '/animals' ? <Directory examples={<Animals home/>}/> : path === '/stories' ? <Stories/> : path === '/lost-found' ? <LostFound/> : path === '/shelters' ? <Shelters/> : path === '/applications' ? <Community path={path}/> : <Home/>}</main>}
    <footer className="site-footer">
      <div className="footer-intro"><Logo/><p>{tr("Твой мостик от дороги к дому. Место, где забота становится действием, а у каждого хвостика появляется надежда.")}</p></div>
      <nav aria-label={tr("Навигация в подвале")}><h2>{tr("Навигация")}</h2><a href="/animals">{tr("Найти друга")}</a><a href="/shelters">{tr("Приюты")}</a><a href="/animals?status=needs_foster">{tr("Временный дом")}</a><a href="/lost-found">{tr("Потеряшки")}</a><a href="/stories">{tr("Истории")}</a></nav>
      <nav aria-label={tr("Медицина")}><h2>{tr("Медицина")}</h2><a href="/clinic">{tr("Ветеринарные клиники")}</a></nav>
      <nav aria-label={tr("Мы рядом")}><h2>{tr("Мы рядом")}</h2><a href="/animals">{tr("Помощь животным")}</a><a href="/stories">{tr("Добрые истории")}</a><a href="/shelters">{tr("Новые семьи")}</a></nav>
      <small>{tr("© 2026 Островок Заботы. Создано с любовью к животным ❤️")}</small>
    </footer>
    <Chat/>
    {trail && <span key={trail.id} aria-hidden="true" className={styles.trail}
      style={{left:trail.left, top:trail.top}} onAnimationEnd={()=>setTrail(null)}>
      <Paw/><Paw/><Paw/>
    </span>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><Page/></QueryClientProvider>);
