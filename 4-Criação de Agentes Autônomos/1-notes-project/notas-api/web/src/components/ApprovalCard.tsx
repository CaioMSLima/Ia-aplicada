import { useEffect, useState, useRef } from "react";
import type { Turn } from "../state/war-room";
export function ApprovalCard({turn,onDecision,onRefresh}:{turn:Turn;onDecision:(choice:"approve"|"deny")=>void;onRefresh:()=>void}) {
 const a=turn.approval!;const [now,setNow]=useState(Date.now);
 const heading=useRef<HTMLHeadingElement>(null),focusAfterDecision=useRef(false);
 useEffect(()=>{if(focusAfterDecision.current&&a.state!=="pending"){heading.current?.focus({preventScroll:true});focusAfterDecision.current=false;}},[a.state]);
 useEffect(()=>{const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,Date.parse(a.expiresAt)-Date.now())+10);return ()=>clearTimeout(timer);},[a.expiresAt]);
 const busy=turn.decisionState==="submitting",unknown=turn.decisionState==="unknown",expired=a.state==="expired"||now>=Date.parse(a.expiresAt)&&a.state==="pending";
 const ready=a.state==="pending"&&!expired&&!unknown&&!busy;
 const label=unknown?"Resultado desconhecido":expired?"Proposta expirada":a.state==="approved"?"Aprovada":a.state==="denied"?"Negada":"Aguardando sua decisão";
 return <section className="approval-card" aria-labelledby={"approval-"+turn.id} aria-busy={busy}>
  <div className="card-top"><span className="eyebrow">APROVAÇÃO HUMANA</span><span className="state-tag">{label}</span></div>
  <h3 ref={heading} tabIndex={-1} id={"approval-"+turn.id}>{a.summary}</h3><p>{a.consequences}</p>
  <dl className="proposal-meta"><div><dt>Alvo</dt><dd>{a.target}</dd></div><div><dt>Validade</dt><dd><time dateTime={a.expiresAt}>{new Date(a.expiresAt).toLocaleTimeString("pt-BR")}</time></dd></div></dl>
  <p className="muted small">Proposta {a.id}</p>
  {a.state==="approved"&&<p role="status">{a.execution.status==="succeeded"?"Ação executada e registrada.":"Decisão aprovada; a ação falhou: "+a.execution.errorCode}</p>}
  {a.state==="denied"&&<p role="status">Ação não executada.</p>}
  {turn.decisionError&&<p className="error" role="alert">{turn.decisionError}</p>}
  <div className="card-actions">
   {a.state==="pending"&&!expired&&<><button className="primary" disabled={!ready} onClick={()=>{focusAfterDecision.current=true;onDecision("approve");}}>Aprovar</button><button disabled={!ready} onClick={()=>{focusAfterDecision.current=true;onDecision("deny");}}>Negar</button></>}
   {unknown||expired?<button disabled={busy} onClick={onRefresh}>Consultar estado</button>:null}
   {busy&&<span role="status">Confirmando com a API…</span>}
  </div>
 </section>;
}
