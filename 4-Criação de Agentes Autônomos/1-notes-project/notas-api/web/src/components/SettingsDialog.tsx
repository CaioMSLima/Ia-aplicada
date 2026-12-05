import { useRef, useState } from "react";
import { apiBaseSchema, type Settings } from "../settings";
export function SettingsDialog({settings,onSave}:{settings:Settings;onSave:(settings:Settings)=>void}) {
 const ref=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [url,setUrl]=useState(settings.apiBase),[theme,setTheme]=useState(settings.theme),[error,setError]=useState("");
 function close(){ref.current?.close();trigger.current?.focus();}
 return <>
  <button ref={trigger} className="icon-button" aria-label="Configurações" title="Configurações" onClick={()=>{setUrl(settings.apiBase);setTheme(settings.theme);setError("");ref.current?.showModal();}}>⚙</button>
  <dialog ref={ref} aria-labelledby="settings-title" onClose={()=>trigger.current?.focus()}>
   <form onSubmit={e=>{e.preventDefault();const result=apiBaseSchema.safeParse(url);if(!result.success){setError(result.error.issues[0].message);return;}onSave({...settings,apiBase:result.data,theme});close();}}>
    <p className="eyebrow">PREFERÊNCIAS LOCAIS</p><h2 id="settings-title">Configurações</h2>
    <p className="muted">Escolha a instância usada nesta War Room.</p>
    <label htmlFor="api-url">URL da API</label>
    <input autoFocus id="api-url" value={url} onChange={e=>setUrl(e.target.value)} aria-invalid={!!error} aria-describedby="api-help api-error" autoComplete="url" spellCheck={false}/>
    <p id="api-help" className="muted small">Informe o servidor da API. Em desenvolvimento, a interface usa 5173 e a API normalmente usa http://127.0.0.1:3000/. Ao trocar de API, a conversa atual e os cartões serão encerrados nesta tela. Propostas sem decisão expiram.</p>
    <p id="api-error" className="error" role="alert">{error}</p>
    <label htmlFor="theme">Aparência</label><select id="theme" value={theme} onChange={e=>setTheme(e.target.value as Settings["theme"])}><option value="system">Usar tema do sistema</option><option value="dark">Escuro</option><option value="light">Claro</option></select>
    <div className="dialog-actions"><button type="button" onClick={close}>Cancelar</button><button className="primary" type="submit">Salvar</button></div>
   </form>
  </dialog>
 </>;
}
