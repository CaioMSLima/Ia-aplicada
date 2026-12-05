import { useEffect, useReducer, useRef, useState } from "react";
import { ApiClient, ApiError } from "./api/client";
import { messageSchema } from "./api/contracts";
import { readSettings,saveSettings,userForApi,type Settings } from "./settings";
import { initialRoom,roomReducer,type Turn } from "./state/war-room";
import { SettingsDialog } from "./components/SettingsDialog";
import { TracePanel } from "./components/TracePanel";
import { ApprovalCard } from "./components/ApprovalCard";
import { pagesApiError } from "./pages-api";
const storage={getItem:(key:string)=>localStorage.getItem(key),setItem:(key:string,value:string)=>localStorage.setItem(key,value)};
export function App() {
 const [initial]=useState(()=>readSettings(storage,location.origin));
 const [settings,setSettings]=useState(initial.settings),[warning,setWarning]=useState(initial.warning);
 const [state,dispatch]=useReducer(roomReducer,initialRoom),[draft,setDraft]=useState(""),[inputError,setInputError]=useState("");
 const generation=useRef(0),sending=useRef(false),controllers=useRef(new Set<AbortController>()),deciding=useRef(new Set<string>());
 const composer=useRef<HTMLTextAreaElement>(null);
 useEffect(()=>{document.documentElement.dataset.theme=settings.theme;},[settings.theme]);
 useEffect(()=>()=>{controllers.current.forEach(c=>c.abort());},[]);
 function controller(){const c=new AbortController();controllers.current.add(c);return c;}
 function configure(next:Settings) {
  if(next.apiBase!==settings.apiBase){controllers.current.forEach(c=>c.abort());controllers.current.clear();generation.current++;sending.current=false;deciding.current.clear();dispatch({type:"reset"});setDraft("");setInputError("");}
  setSettings(next);setWarning(saveSettings(storage,next));
 }
 async function send() {
  const apiError=pagesApiError(location.origin,settings.apiBase);
  if(apiError){setInputError(apiError);composer.current?.focus();return;}
  const parsed=messageSchema.safeParse(draft);if(!parsed.success){setInputError(parsed.error.issues[0].message);composer.current?.focus();return;}
  if(sending.current)return;sending.current=true;setInputError("");
  const gen=generation.current,id=crypto.randomUUID(),base=settings.apiBase,c=controller();
  dispatch({type:"send",generation:gen,turn:{id,message:parsed.data,apiBase:base,state:"sending"}});
  try {
   const result=await new ApiClient(base).chat({message:parsed.data,userId:userForApi(storage,base),approvalMode:"required",...(state.conversationId?{conversationId:state.conversationId}:{})},c.signal);
   if(generation.current!==gen)return;
   dispatch({type:"update",generation:gen,id,conversationId:result.body.conversationId,patch:{state:"answered",answer:result.body.answer,response:result.body,requestId:result.body.requestId,trace:result.trace,approval:result.body.approval,token:result.body.approvalToken,decisionState:"ready"}});
   setDraft("");
  } catch(error) {
   if(generation.current!==gen)return;
   const e=error instanceof ApiError?error:new ApiError("Resposta incompatível da API.",undefined,true);
   dispatch({type:"update",generation:gen,id,patch:{state:e.uncertain?"unknown":"failed",error:e.message,requestId:e.requestId}});
  } finally {controllers.current.delete(c);if(generation.current===gen)sending.current=false;}
 }
 async function trace(turn:Turn) {
  if(!turn.requestId){dispatch({type:"update",generation:generation.current,id:turn.id,patch:{trace:[]}});return;}
  const gen=generation.current,c=controller();
  dispatch({type:"update",generation:gen,id:turn.id,patch:{traceLoading:true,traceError:undefined}});
  try {const events=await new ApiClient(turn.apiBase).trace(turn.requestId,c.signal);dispatch({type:"update",generation:gen,id:turn.id,patch:{trace:events,traceLoading:false}});}
  catch {dispatch({type:"update",generation:gen,id:turn.id,patch:{traceLoading:false,traceError:"Não foi possível consultar o trace. Verifique a API e tente novamente."}});}
  finally {controllers.current.delete(c);}
 }
 async function decision(turn:Turn,choice?:"approve"|"deny") {
  if(!turn.approval||!turn.token||deciding.current.has(turn.id))return;
  if(choice&&turn.decisionState==="unknown")return;
  const gen=generation.current,c=controller();deciding.current.add(turn.id);
  const update=(patch:Partial<Turn>)=>dispatch({type:"update",generation:gen,id:turn.id,patch});
  update({decisionState:"submitting",decisionError:undefined});
  try {
   const approval=await new ApiClient(turn.apiBase).approval(turn.approval.id,turn.token,choice,c.signal);
   if(approval.conversationId!==turn.approval.conversationId||approval.sourceRequestId!==turn.requestId)throw Error("Correlação inválida.");
   update({approval,decisionState:"ready"});
  } catch(error) {
   update({decisionState:"unknown",decisionError:error instanceof Error?error.message:"Não foi possível confirmar a decisão."});
   // Reconcile with a read; never automatically replay the POST.
   if(choice&&!c.signal.aborted) {
    try {const approval=await new ApiClient(turn.apiBase).approval(turn.approval.id,turn.token,undefined,c.signal);update({approval,decisionState:"ready",decisionError:approval.state==="pending"?"A proposta continua pendente. Você pode escolher novamente.":undefined});}
    catch {/* Keep explicit unknown state and manual GET action. */}
   }
  } finally {controllers.current.delete(c);if(generation.current===gen)deciding.current.delete(turn.id);}
 }
 const busy=state.turns.some(t=>t.state==="sending");
 return <div className="app-shell">
  <a href="#composer" className="skip-link">Ir para a mensagem</a>
  <aside className="sidebar" aria-label="Contexto da War Room"><div className="brand"><span className="brand-mark" aria-hidden="true">◈</span><span>OpsPilot<span className="brand-sub">OPERAÇÕES ASSISTIDAS</span></span></div>
   <div className="workspace-label">WORKSPACE</div><div className="nav-current"><span aria-hidden="true">⌘</span> War Room <span className="nav-count">{state.turns.length}</span></div>
   <div className="sidebar-note"><span className="eyebrow">VOCÊ NO CONTROLE</span><p>Investigue pelo chat.<br/>Revise antes de agir.</p><p className="muted small">Ações de escrita aguardam sua decisão nesta conversa.</p></div>
   <div className="sidebar-bottom"><span className="status-dot" aria-hidden="true"/><span>API configurada</span></div>
  </aside>
  <main id="main"><header className="topbar"><div><p className="eyebrow">OPERAÇÕES / INVESTIGAÇÃO</p><h1>War Room</h1></div><div className="top-actions"><span className="session-tag">Sessão local</span><SettingsDialog settings={settings} onSave={configure}/></div></header>
   <div className="api-strip"><span className="muted small">DESTINO DA API</span><code>{settings.apiBase}</code><span className="small muted">Aprovação humana ativa</span></div>
   {warning&&<p className="notice storage-warning" role="status">{warning}</p>}
   <div className="room-layout"><section className="conversation" aria-label="Conversa">
    <div className="section-heading"><h2>Conversa operacional</h2><span className="muted small">{state.turns.length} {state.turns.length===1?"turno":"turnos"}</span></div>
    <span className="sr-only" role="status">{busy?"Aguardando resposta do OpsPilot.":state.turns.length?"Atendimento atualizado. Consulte a resposta na conversa.":""}</span>
    <div className="messages" aria-busy={busy}>
     {state.turns.length===0?<div className="empty-state"><div className="empty-symbol" aria-hidden="true">◈</div><p className="eyebrow">UM LUGAR PARA ENTENDER E AGIR</p><h2>O que vamos investigar?</h2><p className="muted">Consulte serviços, explore alertas e acompanhe incidentes.<br/>O trace mostra o caminho de cada resposta.</p>
      <div className="suggestions">{["Liste serviços","Liste alertas","Liste incidentes abertos"].map(text=><button key={text} onClick={()=>{setDraft(text);composer.current?.focus();}}>{text}<span aria-hidden="true">↗</span></button>)}</div></div>:
      state.turns.map((turn,i)=><article className="turn" key={turn.id}><div className="user-message"><span className="avatar user" aria-hidden="true">V</span><div><div className="message-heading"><strong>Você</strong><span className="muted small">Turno {i+1}</span></div><p>{turn.message}</p></div></div>
       <div className="assistant-message"><span className="avatar pilot" aria-hidden="true">◈</span><div className="answer-body"><div className="message-heading"><strong>OpsPilot</strong><span className="muted small">{turn.response?.mode==="llm"?"Agente IA":turn.response?.mode==="local"?"Modo local":"Atendimento"}</span></div>
        {turn.state==="sending"?<p className="muted" role="status">Analisando sua mensagem…</p>:turn.error?<p className="error" role="alert">{turn.error}</p>:<p className="answer">{turn.answer}</p>}
        {turn.approval&&<ApprovalCard turn={turn} onDecision={choice=>void decision(turn,choice)} onRefresh={()=>void decision(turn)}/>}
        {turn.state!=="sending"&&<TracePanel turn={turn} onLoad={()=>void trace(turn)}/>}
        {turn.requestId&&<p className="request-id">Request {turn.requestId}</p>}
       </div></div></article>)}
    </div>
    <form className="composer" onSubmit={e=>{e.preventDefault();void send();}}>
     <label htmlFor="composer">Mensagem para o OpsPilot</label>
     <div className="compose-box"><textarea ref={composer} id="composer" value={draft} onChange={e=>{setDraft(e.target.value);setInputError("");}} placeholder="Descreva o que está acontecendo ou envie um comando…" rows={3} aria-invalid={!!inputError} aria-describedby="message-help message-error" onKeyDown={e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();void send();}}}/>
      <div className="compose-actions"><span className="muted small">{draft.length}/2.000 <span className="shortcut">· Ctrl + Enter para enviar</span></span><button type="submit" className="primary" disabled={busy}>{busy?"Aguardando…":"Enviar mensagem"} <span aria-hidden="true">↑</span></button></div></div>
     <p id="message-error" className="error small" role="alert">{inputError}</p><p id="message-help" className="muted small composer-help">Confira os resultados. Uma proposta só é executada após sua aprovação.</p>
    </form>
   </section><aside className="context-panel" aria-label="Guia de operação"><p className="eyebrow">NESTA SESSÃO</p><h2>Do contexto à decisão.</h2><ol className="guide"><li><span>01</span><div><h3>Investigue</h3><p>Peça serviços, alertas e incidentes pelo chat.</p></div></li><li><span>02</span><div><h3>Entenda o caminho</h3><p>Abra “Ver raciocínio” para inspecionar os eventos de execução.</p></div></li><li><span>03</span><div><h3>Decida com contexto</h3><p>Revise o alvo e as consequências antes de aprovar uma ação.</p></div></li></ol>
    <div className="context-callout"><span aria-hidden="true">◇</span><p><strong>O controle continua com você.</strong><br/>Negar uma proposta mantém a operação sem alterações.</p></div>
    <p className="muted small">A conversa fica nesta sessão. Preferências de API e aparência são salvas neste navegador.</p>
   </aside></div>
  </main>
 </div>;
}
