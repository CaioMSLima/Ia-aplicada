import type { Turn } from "../state/war-room";
import { labels } from "../api/trace";
const fieldNames:Record<string,string>={from:"Origem",to:"Destino",brief:"Objetivo",route:"Estratégia",reason:"Motivo",override:"Escolha explícita",callId:"Chamada",tool:"Ferramenta",status:"Resultado",code:"Código",message:"Mensagem",content:"Conteúdo",conversationId:"Conversa",revision:"Revisão",throughSeq:"Até a mensagem",messageCount:"Mensagens",estimatedSummaryTokens:"Tokens estimados",inferenceId:"Inferência",fromModel:"Modelo anterior",toModel:"Modelo alternativo",primaryAttempts:"Tentativas"};
function value(raw:unknown):string {return raw===null?"Não disponível":typeof raw==="boolean"?(raw?"Sim":"Não"):String(raw);}
export function TracePanel({turn,onLoad}:{turn:Turn;onLoad:()=>void}) {
 return <details className="trace" onToggle={e=>{if(e.currentTarget.open&&turn.trace===undefined&&!turn.traceLoading&&!turn.traceError)onLoad();}}>
  <summary>Ver raciocínio <span className="muted small">· trace de execução</span></summary>
  {turn.traceLoading?<p role="status">Carregando trace…</p>:turn.traceError?<div><p className="error" role="alert">{turn.traceError}</p>{turn.requestId&&<button onClick={onLoad}>Tentar consultar novamente</button>}</div>:turn.trace?.length?
   <ol className="trace-list">{turn.trace.map(event=><li key={event.seq}><div className="trace-heading"><strong>{labels[event.type]}</strong><span className="muted small">{event.node}</span></div>
    {event.time&&<time className="small muted" dateTime={event.time}>{new Date(event.time).toLocaleTimeString("pt-BR")}</time>}
    {event.redacted&&<p className="notice small">Conteúdo ocultado pela API · {event.reason}</p>}
    <dl>{Object.entries(event.fields).map(([key,raw])=><div key={key}><dt>{fieldNames[key]??key}</dt><dd>{value(raw)}</dd></div>)}</dl>
   </li>)}</ol>:<p className="muted">Nenhum evento de trace disponível para esta resposta.</p>}
 </details>;
}
