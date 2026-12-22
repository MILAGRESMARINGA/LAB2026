import {useCallback, useEffect, useRef, useState, type FormEvent} from "react";
import {MessageCircle, Send} from "lucide-react";
import {supabase} from "../lib/supabase";
import {EmailChangeReviewQueue} from "./EmailChange";
import "./support-chat.css";

type Ticket = {id: string; subject: string; status: "open" | "closed"; updated_at: string};
type Message = {id: string; author: "reader" | "support"; body: string; created_at: string};
type TicketList = {tickets: Ticket[]; can_manage?: boolean; next_offset: number | null};
type Thread = {ticket: Ticket; messages: Message[]; next_offset: number | null};

async function call<T>(action: string, data: Record<string, string | number> = {}): Promise<T> {
  if (!supabase) throw new Error("O suporte está indisponível.");
  const result = await supabase.rpc("lab_support", {p_action: action, p_data: data});
  if (result.error) throw result.error;
  return result.data as T;
}

function date(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {dateStyle: "short", timeStyle: "short"}).format(new Date(value));
}

export function SupportChat({userId}: {userId: string}) {
  return <SupportConversation key={userId}/>;
}

function SupportConversation() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [listOffset, setListOffset] = useState(0);
  const [listNext, setListNext] = useState<number | null>(null);
  const [messageOffset, setMessageOffset] = useState(0);
  const [master, setMaster] = useState(false);
  const [inbox, setInbox] = useState(false);
  const [selected, select] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refresh, reload] = useState(0);
  const pending = useRef<{signature: string; id: string} | null>(null);
  const sending = useRef(false);
  const current = thread?.ticket.id === selected ? thread : null;

  const sync = useCallback(async () => {
    const list = await call<TicketList>(inbox ? "inbox" : "list", {offset: listOffset});
    const conversation = selected ? await call<Thread>("thread", {id: selected, offset: messageOffset}) : null;
    return {list, conversation};
  }, [inbox, selected, listOffset, messageOffset]);

  useEffect(() => {
    let active = true;
    let checking = false;
    async function update() {
      if (checking || document.hidden) return;
      checking = true;
      try {
        const {list, conversation} = await sync();
        if (!active) return;
        setLoadError("");
        setTickets(list.tickets);
        setListNext(list.next_offset);
        if (!inbox) setMaster(list.can_manage === true);
        setThread(conversation);
      } catch {
        if (active) setLoadError("Não foi possível carregar o suporte. Tente atualizar.");
      } finally {
        checking = false;
        if (active) setLoading(false);
      }
    }
    void update();
    const timer = window.setInterval(() => {
      if (listOffset === 0 && messageOffset === 0) void update();
    }, 20000);
    document.addEventListener("visibilitychange", update);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [sync, inbox, refresh, listOffset, messageOffset]);

  function navigate(id: string | null, nextInbox = inbox) {
    if (sending.current) return;
    if (nextInbox !== inbox) setListOffset(0);
    setInbox(nextInbox);
    setMessageOffset(0);
    select(id);
    setSubject("");
    setBody("");
    setNotice("");
    setError("");
    setLoadError("");
    pending.current = null;
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current || !body.trim() || (!selected && subject.trim().length < 3)) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const signature = JSON.stringify([selected, subject.trim(), body.trim()]);
      if (pending.current?.signature !== signature) pending.current = {signature, id: crypto.randomUUID()};
      const data = {body: body.trim(), request_id: pending.current.id};
      const result = selected
        ? await call<{id: string}>("reply", {...data, id: selected})
        : await call<{id: string}>("open", {...data, subject: subject.trim()});
      if (!selected) select(result.id);
      setMessageOffset(0);
      setBody("");
      setSubject("");
      pending.current = null;
      setNotice("Mensagem enviada.");
      reload(n => n + 1);
    } catch {
      setError("Não foi possível confirmar o envio. Sua mensagem continua no campo. Tente novamente.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function close() {
    if (!selected || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      await call("close", {id: selected});
      setNotice("Conversa encerrada.");
      reload(n => n + 1);
    } catch {
      setError("Não foi possível encerrar a conversa.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return <section className="lab-support" aria-labelledby="lab-support-title">
    <header className="lab-support-heading">
      <span className="lab-support-icon"><MessageCircle aria-hidden="true"/></span>
      <div><h2 id="lab-support-title">Suporte</h2>
        <p>Envie sua pergunta à equipe do LABGAME e acompanhe a resposta aqui.</p>
        <p className="lab-support-email">Prefere e-mail?{" "}<a href="mailto:suporte@institutoavivamento.com.br">suporte@institutoavivamento.com.br</a></p>
      </div>
    </header>
    <div className="lab-support-actions">
      {master && <button type="button" disabled={busy} onClick={() => navigate(null, !inbox)}>
        {inbox ? "Minhas conversas" : "Caixa de atendimento"}
      </button>}
      <button type="button" disabled={busy} onClick={() => {setError(""); reload(n => n + 1);}}>Atualizar</button>
      {selected && <button type="button" disabled={busy} onClick={() => navigate(null)}>Voltar às conversas</button>}
    </div>
    {loadError && <p role="alert">{loadError}</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {master && inbox && !selected && <EmailChangeReviewQueue/>}
    {!selected && <div>
      <h3>{inbox ? "Caixa de atendimento" : "Minhas conversas"}</h3>
      {loading ? <p role="status">Carregando conversas…</p> : tickets.length === 0 ? <p>Nenhuma conversa para mostrar.</p> :
        <ul className="lab-support-list">{tickets.map(ticket => <li key={ticket.id}>
          <button type="button" disabled={busy} onClick={() => navigate(ticket.id)}>
            <strong>{ticket.subject}</strong>
            <small>{ticket.status === "closed" ? "Encerrada" : "Aberta"} · {date(ticket.updated_at)}</small>
          </button>
        </li>)}</ul>}
      <div className="lab-support-actions">
        {listOffset > 0 && <button type="button" onClick={() => setListOffset(Math.max(0, listOffset - 50))}>Conversas mais recentes</button>}
        {listNext != null && <button type="button" onClick={() => setListOffset(listNext ?? 0)}>Conversas anteriores</button>}
      </div>
    </div>}
    {selected && (current ? <div>
      <h3>{current.ticket.subject}</h3>
      <ol className="lab-support-messages" aria-label="Mensagens da conversa">
        {current.messages.map(message => <li key={message.id} data-author={message.author}>
          <strong>{message.author === "support" ? "Equipe LABGAME" : inbox ? "Leitor" : "Você"}</strong>
          <p>{message.body}</p><time dateTime={message.created_at}>{date(message.created_at)}</time>
        </li>)}
      </ol>
      <div className="lab-support-actions">
        {messageOffset > 0 && <button type="button" onClick={() => setMessageOffset(Math.max(0, messageOffset - 100))}>Mensagens mais recentes</button>}
        {current.next_offset != null && <button type="button" onClick={() => setMessageOffset(current.next_offset ?? 0)}>Mensagens anteriores</button>}
      </div>
      {current.ticket.status === "closed" ? <p>Conversa encerrada.</p> :
        inbox && master && <button type="button" disabled={busy} onClick={() => void close()}>Encerrar conversa</button>}
    </div> : !loadError && <p role="status">Abrindo conversa…</p>)}
    {((!selected && !inbox) || current?.ticket.status === "open") && <form onSubmit={send}>
      {!selected && <label>Assunto<input value={subject} onChange={e => setSubject(e.target.value)}
        minLength={3} maxLength={120} required disabled={busy}/></label>}
      <label>{selected ? "Sua mensagem" : "Sua pergunta"}<textarea value={body} onChange={e => setBody(e.target.value)}
        rows={4} maxLength={2000} required disabled={busy}/></label>
      <button className="lab-support-send" type="submit" disabled={busy || !body.trim() || (!selected && subject.trim().length < 3)}>
        <Send size={18} aria-hidden="true"/> {busy ? "Enviando…" : selected ? "Enviar mensagem" : "Enviar pergunta"}
      </button>
    </form>}
  </section>;
}
