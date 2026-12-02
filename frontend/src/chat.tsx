import {tr} from './locale';
import React, {useEffect, useRef, useState} from 'react';
import './chat.css';

type Turn = {question: string; reply?: string; error?: string};
const session = document.getElementById('profile-session');
const historyKey = 'os.chat.' + (session?.dataset.user || '0');

function readHistory(): Turn[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(historyKey) || '[]');
    if (!Array.isArray(value)) return [];
    return value.filter(turn => turn && typeof turn.question === 'string' &&
      (turn.reply === undefined || typeof turn.reply === 'string') &&
      (turn.error === undefined || typeof turn.error === 'string'))
      .map(turn => turn.reply || turn.error ? turn : {...turn, error: tr("Ответ не был получен. Можно отправить вопрос ещё раз.")});
  } catch { return []; }
}

export function Chat() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<Turn[]>(readHistory);
  const [waiting, setWaiting] = useState(false);
  const pending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { sessionStorage.setItem(historyKey, JSON.stringify(turns)); } catch {}
  }, [turns]);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns, waiting]);

  function close() {
    setOpen(false);
    toggle.current?.focus();
  }

  async function send(question: string, retry = false) {
    if (!question || pending.current) return;
    pending.current = true;
    setWaiting(true);
    setTurns(previous => [...(retry ? previous.slice(0, -1) : previous), {question}]);
    if (!retry) setDraft('');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    let result: Turn = {question};
    try {
      const response = await fetch('/chat/', {
        method: 'POST', signal: controller.signal,
        headers: {'Content-Type': 'application/json', 'X-CSRFToken': session?.querySelector('input')?.value || ''},
        body: JSON.stringify({message: question})
      });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        if (typeof data?.reply === 'string' && data.reply.trim()) result.reply = data.reply;
        else result.error = tr("Помощник прислал пустой или непонятный ответ. Попробуйте ещё раз.");
      } else {
        result.error = response.status === 403 ? tr("Обновите страницу и отправьте вопрос ещё раз.") :
          tr("Помощник временно недоступен. Попробуйте чуть позже.");
      }
    } catch {
      result.error = controller.signal.aborted ? tr("Помощник не успел ответить. Попробуйте ещё раз.") :
        tr("Не удалось связаться с сайтом. Проверьте интернет и повторите отправку.");
    } finally {
      clearTimeout(timeout);
      setTurns(previous => [...previous.slice(0, -1), result]);
      pending.current = false;
      setWaiting(false);
    }
  }

  return <aside className="care-chat" aria-label={tr("Чат с ИИ-помощником")} onKeyDown={e => {
    if (open && e.key === 'Escape') close();
  }}>
    {open && <section id="care-chat-panel" aria-labelledby="care-chat-title">
      <div className="chat-heading"><h2 id="care-chat-title">{tr("ИИ-помощник")}</h2><button type="button" aria-label={tr("Закрыть чат")} onClick={close}>×</button></div>
      <div ref={log} className="chat-log" role="log" aria-label={tr("Переписка")}>
        {!turns.length && <p className="chat-bubble">{tr("Здравствуйте! Как я могу помочь вам и вашему питомцу?")}</p>}
        {turns.map((turn, i) => <React.Fragment key={i}>
          <p className="chat-bubble chat-question"><b>{tr("Вы")}</b>{turn.question}</p>
          {turn.reply && <p className="chat-bubble"><b>{tr("ИИ-помощник")}</b>{turn.reply}</p>}
          {turn.error && <div className="chat-error">{turn.error}{i === turns.length - 1 &&
            <button onClick={() => send(turn.question, true)}>{tr("Повторить отправку")}</button>}</div>}
        </React.Fragment>)}
        {waiting && <p className="chat-wait">{tr("Помощник печатает…")}</p>}
      </div>
      <form onSubmit={e => {e.preventDefault(); void send(draft.trim());}}>
        <input ref={input} aria-label={tr("Ваш вопрос")} placeholder={tr("Ваш вопрос…")} value={draft} onChange={e => setDraft(e.target.value)}/>
        <button type="submit" disabled={waiting || !draft.trim()}>{tr("Отправить")}</button>
      </form>
    </section>}
    <button ref={toggle} className="chat-toggle" aria-expanded={open} aria-controls={open ? 'care-chat-panel' : undefined} onClick={() => open ? close() : setOpen(true)}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-3.4-.7L4 20l1.2-4.1A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8m-8 4h5"/></svg>{tr("\n      ИИ-помощник\n    ")}</button>
  </aside>;
}
