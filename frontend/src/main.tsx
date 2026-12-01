import {Chat} from './chat';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import i18next from 'i18next';
import {Community,Directory} from "./community";
import { Home, Animals, SiteNav } from './home';
import { Shop, Clinic } from './services';
import './site.css';
import { ProfilePage } from './profile';
import ru from './ru.json';
import { palettes } from './palettes';
import '@fontsource-variable/nunito/index.css';
import '@fontsource-variable/fraunces/index.css';
import './tokens.css';
import styles from './register.module.css';

void i18next.init({lng:'ru', resources:{ru:{translation:ru}},  interpolation:{escapeValue:false}});
const t = i18next.t.bind(i18next);
const paletteNames = Object.keys(palettes) as (keyof typeof palettes)[];
const root = document.documentElement;

function ThemeControls() {
  const [palette, setPalette] = useState(root.dataset.palette || 'terracotta');
  const [dark, setDark] = useState(root.dataset.theme === 'dark');
  function change(next: string, night: boolean) {
    const theme = night ? 'dark' : 'light';
    root.dataset.palette = next;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    setPalette(next);
    setDark(night);
    try { localStorage.setItem('os.theme', JSON.stringify({palette:next,theme})); } catch {}
  }
  return <div className={styles.controls}>
    <div role="group" aria-label={t('palette')} className={styles.swatches}>{paletteNames.map(name =>
      <button key={name} type="button" title={t(name)} aria-label={t(name)} aria-pressed={palette===name}
        onClick={()=>change(name,dark)}><span style={{background:`linear-gradient(135deg,${palettes[name].light.ac} 50%,${palettes[name].light.ac2} 50%)`}} /></button>)}</div>
    <button className={styles.mode} onClick={()=>change(palette,!dark)} aria-label={t(dark?'day':'night')} title={t(dark?'day':'night')}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{dark ? <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></> : <path d="M20.5 14a8.6 8.6 0 0 1-10.7-10.7A8.8 8.8 0 1 0 20.5 14Z"/>}</svg>
    </button></div>;
}

function Paw() {
  return <svg viewBox="0 0 48 48" aria-hidden="true" fill="currentColor">
    <ellipse cx="8" cy="19" rx="5" ry="7" transform="rotate(-26 8 19)"/><ellipse cx="18" cy="10" rx="5" ry="7"/><ellipse cx="30" cy="10" rx="5" ry="7"/><ellipse cx="40" cy="19" rx="5" ry="7" transform="rotate(26 40 19)"/>
    <path fillRule="evenodd" d="M24 18c-6 0-9 6-14 12-6 9 0 15 8 13 5-2 7-2 12 0 8 2 14-4 8-13-5-6-8-12-14-12Zm0 18c-2-2-8-6-6-9 1-3 5-3 6 0 2-3 6-3 7 0 1 3-4 7-7 9Z"/></svg>;
}

function Logo() {
  return <a href="/" className={styles.logo} aria-label="Островок Заботы — на главную"><Paw/>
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
    response = await fetch('/register/', {method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json','Accept-Language':'ru'},body:JSON.stringify(data)});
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
  return <div className={styles.page} onClickCapture={showPaws}>
    <header><div className={styles.bar}><Logo/><SiteNav/><ThemeControls/></div></header>
    {path==='/profile' && document.getElementById('profile-session')?.dataset.authenticated==='yes' ? <main className="dashboard-main"><ProfilePage/></main> : account ? <main><section className={styles.content}>
      <button type="button" className={styles.emblem} aria-label={t('paws')}><Paw/></button>
      {location.pathname === '/profile' ? <ProfilePage/> : <Registration/>}
    </section></main> : <main className="site-main">{path === '/shop' ? <Shop/> : path === '/clinic' ? <Clinic/> : path === '/animals' ? <Directory examples={<Animals home/>}/> : path === '/stories' || path === '/shelters' || path === '/applications' || path === '/lost-found' ? <Community path={path}/> : <Home/>}</main>}
    <footer className="site-footer">
      <div className="footer-intro"><Logo/><p>Твой мостик от дороги к дому. Место, где забота становится действием, а у каждого хвостика появляется надежда.</p></div>
      <nav aria-label="Навигация в подвале"><h2>Навигация</h2><a href="/animals">Найти друга</a><a href="/shelters">Приюты</a><a href="/animals?status=needs_foster">Временный дом</a><a href="/stories">Истории</a></nav>
      <nav aria-label="Медицина"><h2>Медицина</h2><a href="/clinic">Ветеринарные клиники</a></nav>
      <div><h2>Мы рядом</h2><p>💗 Помощь животным<br/>🐾 Добрые истории<br/>🏡 Новые семьи</p></div>
      <small>© 2026 Островок Заботы. Создано с любовью к животным ❤️</small>
    </footer>
    <Chat/>
    {trail && <span key={trail.id} aria-hidden="true" className={styles.trail}
      style={{left:trail.left, top:trail.top}} onAnimationEnd={()=>setTrail(null)}>
      <Paw/><Paw/><Paw/>
    </span>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><Page/></QueryClientProvider>);
