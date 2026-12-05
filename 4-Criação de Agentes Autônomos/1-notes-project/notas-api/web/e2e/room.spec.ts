import { test,expect } from "@playwright/test";
test("build base, chat continuity, trace, approval, themes, focus and narrow viewport",async({page})=>{
 const requestId="11111111-1111-4111-8111-111111111111",conversationId="33333333-3333-4333-8333-333333333333",id="22222222-2222-4222-8222-222222222222";
 let decision:string|null=null,chats:Record<string,unknown>[]=[];
 const proposal=()=>({id,sourceRequestId:requestId,conversationId,state:decision==="approve"?"approved":decision==="deny"?"denied":"pending",tool:"open_incident",summary:"Abrir incidente medium para checkout",target:"checkout",consequences:"Cria um incidente. Não executa remediação.",createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+900_000).toISOString(),decision,
 ...(decision?{decidedAt:new Date().toISOString()}:{}),execution:{status:decision==="approve"?"succeeded":"not_started",result:decision==="approve"?{id:"incident",title:"Falha",service_id:"checkout",severity:"medium",status:"open",created_at:new Date().toISOString(),resolved_at:null,summary:null}:null,errorCode:null}});
 await page.route("**/gateway/**",async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(request.method()==="OPTIONS"){await route.fulfill({status:204,headers:{"access-control-allow-origin":"*","access-control-allow-headers":"content-type,authorization","access-control-allow-methods":"GET,POST"}});return;}
  if(path.endsWith("/chat")){
   const body=request.postDataJSON();chats.push(body);
   const writing=String(body.message).includes("abra");
   await route.fulfill({status:writing?202:200,headers:{"access-control-allow-origin":"http://127.0.0.1:4173"},json:{answer:writing?"Ação aguardando aprovação.":"Serviços disponíveis: checkout e payments.",action:null,data:null,mode:"local",requestId,conversationId,metrics:{},trace:[{type:"answer",node:"local",content:"Resultado observado."}],...(writing?{approval:proposal(),approvalToken:"A".repeat(43)}:{})}});return;
  }
  if(path.endsWith("/decision"))decision=request.postDataJSON().decision;
  await route.fulfill({status:200,headers:{"access-control-allow-origin":"http://127.0.0.1:4173"},json:{approval:proposal()}});
 });
 await page.goto("./");
 await expect(page.getByRole("heading",{name:"O que vamos investigar?"})).toBeVisible();
 await page.screenshot({path:"test-results/war-room-desktop.png",fullPage:true});
 await page.getByRole("button",{name:"Configurações",exact:true}).click();
 await expect(page.getByLabel("URL da API")).toBeFocused();
 await page.getByLabel("URL da API").fill("https://api.example.test/gateway/");
 await page.getByLabel("Aparência").selectOption("dark");
 await page.getByRole("button",{name:"Salvar",exact:true}).click();
 await expect(page.getByRole("button",{name:"Configurações",exact:true})).toBeFocused();
 const composer=page.getByRole("textbox",{name:"Mensagem para o OpsPilot"});
 await composer.fill("liste serviços");await page.getByRole("button",{name:"Enviar mensagem"}).click();
 await expect(page.getByText("Serviços disponíveis: checkout e payments.")).toBeVisible();
 await page.getByText("Ver raciocínio",{exact:false}).first().click();
 await expect(page.getByText("Resultado observado.")).toBeVisible();
 await composer.fill("abra um incidente medium do checkout");await page.getByRole("button",{name:"Enviar mensagem"}).click();
 await expect(page.getByRole("heading",{name:"Abrir incidente medium para checkout"})).toBeVisible();
 expect(chats[1].conversationId).toBe(conversationId);expect(chats.every(c=>c.approvalMode==="required")).toBe(true);
 await page.getByRole("button",{name:"Aprovar",exact:true}).click();
 await expect(page.getByText("Ação executada e registrada.")).toBeVisible();
 await expect(page.getByRole("heading",{name:"Abrir incidente medium para checkout",exact:true})).toBeFocused();
 await page.screenshot({path:"test-results/war-room-dark.png",fullPage:true});
 await page.setViewportSize({width:320,height:800});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:"test-results/war-room-mobile.png",fullPage:true});
 await page.getByRole("button",{name:"Configurações",exact:true}).click();
 await page.getByLabel("Aparência").selectOption("light");
 await page.getByRole("button",{name:"Salvar",exact:true}).click();
 await expect(page.locator("html")).toHaveAttribute("data-theme","light");
 await page.reload();await expect(page.getByRole("heading",{name:"O que vamos investigar?"})).toBeVisible();
 await expect(page.locator(".api-strip")).toContainText("https://api.example.test/gateway/");
});
test("invalid settings, Escape and cancel keep current destination",async({page})=>{
 await page.goto("./");await page.getByRole("button",{name:"Configurações",exact:true}).click();
 await page.getByLabel("URL da API").fill("javascript:alert(1)");await page.getByRole("button",{name:"Salvar",exact:true}).click();
 await expect(page.getByText("Use uma URL HTTP(S) absoluta",{exact:false})).toBeVisible();
 await page.keyboard.press("Escape");await expect(page.getByRole("button",{name:"Configurações",exact:true})).toBeFocused();
 await expect(page.locator(".api-strip")).toContainText("http://127.0.0.1:4173");
});

test("real local API: CORS, 202 gate, deny and approve through browser",async({page})=>{
 await page.goto("./");await page.getByRole("button",{name:"Configurações",exact:true}).click();await page.getByLabel("URL da API").fill("http://127.0.0.1:4319/");await page.getByRole("button",{name:"Salvar",exact:true}).click();
 const composer=page.getByRole("textbox",{name:"Mensagem para o OpsPilot"});
 await composer.fill("abra um incidente medium do checkout");await page.getByRole("button",{name:"Enviar mensagem"}).click();
 await expect(page.getByRole("button",{name:"Aprovar",exact:true})).toBeVisible();
 await page.getByRole("button",{name:"Negar",exact:true}).click();await expect(page.getByText("Ação não executada.",{exact:true})).toBeVisible();
 await composer.fill("abra um incidente medium do checkout");await page.getByRole("button",{name:"Enviar mensagem"}).click();
 await page.getByRole("button",{name:"Aprovar",exact:true}).click();await expect(page.getByText("Ação executada e registrada.")).toBeVisible();
 await composer.fill("liste incidentes");await page.getByRole("button",{name:"Enviar mensagem"}).click();
 await expect(page.locator(".turn").last()).toContainText("checkout");
 await page.screenshot({path:"test-results/war-room-real-api.png",fullPage:true});
});

test("lost decision response reconciles by GET without repeating POST",async({page})=>{
 const requestId="11111111-1111-4111-8111-111111111111",conversationId="33333333-3333-4333-8333-333333333333",id="22222222-2222-4222-8222-222222222222";
 let posts=0,gets=0,committed=false;
 const createdAt=new Date().toISOString(),expiresAt=new Date(Date.now()+900_000).toISOString();
 const proposal=()=>({id,sourceRequestId:requestId,conversationId,state:committed?"denied":"pending",tool:"open_incident",summary:"Abrir incidente de teste",target:"checkout",consequences:"Somente após confirmação.",createdAt,expiresAt,decision:committed?"deny":null,...(committed?{decidedAt:new Date().toISOString()}:{}),execution:{status:"not_started",result:null,errorCode:null}});
 await page.route("**/reconcile/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.endsWith("/chat")){await route.fulfill({status:202,json:{answer:"Pendente",action:null,data:null,mode:"local",conversationId,requestId,metrics:{},approval:proposal(),approvalToken:"A".repeat(43)}});return;}
  if(path.endsWith("/decision")){posts++;committed=true;await route.abort("connectionreset");return;}
  gets++;await route.fulfill({json:{approval:proposal()}});
 });
 await page.goto("./");await page.getByRole("button",{name:"Configurações",exact:true}).click();await page.getByLabel("URL da API").fill("http://127.0.0.1:4173/reconcile/");await page.getByRole("button",{name:"Salvar",exact:true}).click();
 await page.getByRole("textbox",{name:"Mensagem para o OpsPilot"}).fill("abra um incidente medium do checkout");
 await page.getByRole("button",{name:"Enviar mensagem"}).click();await page.getByRole("button",{name:"Negar",exact:true}).click();
 await expect(page.getByText("Ação não executada.",{exact:true})).toBeVisible();expect(posts).toBe(1);expect(gets).toBe(1);
});

test("development serves /opspilot/ and its assets after reload",async({page})=>{
 const failed:string[]=[];page.on("response",response=>{if(response.status()>=400)failed.push(response.url());});
 await page.goto("http://127.0.0.1:5173/opspilot/");
 await expect(page.getByRole("heading",{name:"War Room",exact:true})).toBeVisible();
 await page.reload();await expect(page.getByRole("heading",{name:"O que vamos investigar?"})).toBeVisible();
 expect(failed).toEqual([]);
});
