import type { Approval,ChatResponse } from "../api/contracts";
import type { TraceItem } from "../api/trace";
export interface Turn {
 id:string;message:string;apiBase:string;state:"sending"|"answered"|"failed"|"unknown";answer?:string;requestId?:string;error?:string;
 response?:ChatResponse;trace?:TraceItem[];traceError?:string;traceLoading?:boolean;
 approval?:Approval;token?:string;decisionState?:"submitting"|"unknown"|"ready";decisionError?:string;
}
export interface RoomState {generation:number;conversationId?:string;turns:Turn[]}
export const initialRoom:RoomState={generation:0,turns:[]};
export type Action={type:"reset"}|{type:"send";generation:number;turn:Turn}|{type:"update";generation:number;id:string;patch:Partial<Turn>;conversationId?:string};
export function roomReducer(state:RoomState,action:Action):RoomState {
 if(action.type==="reset")return {generation:state.generation+1,turns:[]};
 if(action.generation!==state.generation)return state;
 if(action.type==="send")return state.turns.some(t=>t.state==="sending")?state:{...state,turns:[...state.turns,action.turn]};
 return {...state,conversationId:action.conversationId??state.conversationId,turns:state.turns.map(t=>t.id===action.id?{...t,...action.patch}:t)};
}
