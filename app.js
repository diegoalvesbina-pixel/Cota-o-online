const SUPABASE_URL = "https://ujhdvftvikbjhdhfrfqp.supabase.co";
const SUPABASE_KEY = "sb_publishable_ps9gQ3IiW1fcSrcy0krHKQ_FOmoynk9";
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (id) => document.getElementById(id);
let currentUser = null;
const params = new URLSearchParams(location.search);
let supplierToken = params.get("fornecedor");\nlet portalKey = params.get("portal");\nlet batchToken = params.get("lote");
let publicQuoteId = params.get("cotacao");
let supplierData = null;
const edgeUrl = SUPABASE_URL + "/functions/v1/supplier-portal";
function show(id){["loading","auth-view","admin-view","supplier-entry","supplier-view","batch-entry","batch-view"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function message(id,text,error=false){$(id).textContent=text;$(id).classList.toggle("error",error);}
const money = v => Number(v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
async function init(){
 if(batchToken){show("batch-view");await loadBatch();return;}
 if(portalKey){show("batch-entry");await loadBatchPortal();return;}
 if(supplierToken){show("supplier-view");await loadSupplier();return;}
 if(publicQuoteId){show("supplier-entry");await loadPublicQuote();return;}
 const {data:{session}}=await db.auth.getSession();currentUser=session?.user||null;
 show(currentUser?"admin-view":"auth-view");if(currentUser)loadQuotes();
 db.auth.onAuthStateChange((_event,session)=>{currentUser=session?.user||null;show(currentUser?"admin-view":"auth-view");if(currentUser)loadQuotes();});
}
$("auth-form").addEventListener("submit",async e=>{e.preventDefault();$("auth-submit").disabled=true;message("auth-message","Acessando...");const {data,error}=await db.auth.signInWithPassword({email:$("email").value,password:$("password").value});$("auth-submit").disabled=false;if(error)return message("auth-message",error.message,true);currentUser=data.user;show("admin-view");loadQuotes();});
$("signup").onclick=async()=>{const email=$("email").value,password=$("password").value;if(!email||password.length<6)return message("auth-message","Informe e-mail e senha com pelo menos 6 caracteres.",true);const {error}=await db.auth.signUp({email,password});message("auth-message",error?error.message:"Conta criada. Se a confirmação por e-mail estiver ativa, confirme seu endereço antes de entrar.",!!error);};
$("logout").onclick=async()=>{await db.auth.signOut();currentUser=null;show("auth-view");};
$("quote-form").onsubmit=async e=>{e.preventDefault();const title=$("quote-title").value.trim();const raw=$("quote-deadline").value;const {error}=await db.from("quotes").insert({owner_id:currentUser.id,title,deadline:raw?new Date(raw).toISOString():null});if(error)return message("quote-message",error.message,true);$("quote-title").value="";$("quote-deadline").value="";message("quote-message","Cotação criada!");loadQuotes();};
async function loadQuotes(){
 const {data:quotes,error}=await db.from("quotes").select("*").order("created_at",{ascending:false});
 if(error){$("quotes-list").innerHTML='<div class="panel">Não foi possível carregar suas cotações.</div>';return;}
 if(!quotes?.length){$("quotes-list").innerHTML='<div class="panel empty">Você ainda não criou nenhuma cotação.</div>';return;}
 $("quotes-list").innerHTML="";
 for(const q of quotes){const card=document.createElement("article");card.className="quote-card";card.innerHTML='<div class="quote-head"><div><h2></h2><div class="meta"></div></div><span class="status-pill"></span></div><div class="actions"><button class="outline small add-product">+ Produto</button><button class="outline small share-quote">Link único da cotação</button><button class="outline small toggle-status"></button><button class="outline small print">Imprimir comparação</button></div><div class="subpanel products"><h3>Produtos</h3><div class="empty">Carregando...</div></div><div class="subpanel suppliers"><h3>Empresas participantes</h3><div class="empty">Carregando...</div></div><div class="subpanel comparison"><h3>Comparação de preços</h3><div class="empty">Sem preços enviados ainda.</div></div>';
 card.querySelector("h2").textContent=q.title;card.querySelector(".meta").textContent=q.deadline?"Prazo: "+new Date(q.deadline).toLocaleString("pt-BR"):"Sem prazo definido";card.querySelector(".status-pill").textContent=q.status==="open"?"Recebendo preços":q.status==="closed"?"Encerrada":"Rascunho";
 card.querySelector(".toggle-status").textContent=q.status==="open"?"Encerrar":"Abrir para fornecedores";
 card.querySelector(".toggle-status").onclick=()=>changeStatus(q);
 card.querySelector(".add-product").onclick=()=>addProduct(q,card);
 card.querySelector(".share-quote").onclick=()=>shareQuote(q);
 card.querySelector(".print").onclick=()=>window.print();
 $("quotes-list").appendChild(card);await loadQuoteDetails(q,card);
 }
}
async function changeStatus(q){const status=q.status==="open"?"closed":"open";const {error}=await db.from("quotes").update({status}).eq("id",q.id);if(error)alert(error.message);else loadQuotes();}
async function addProduct(q,card){const name=prompt("Nome do produto ou material:");if(!name?.trim())return;const unit=prompt("Unidade (un, kg, litro, caixa...):","un")||"un";const quantity=prompt("Quantidade necessária:","1");if(!quantity||Number(quantity)<=0)return;const {error}=await db.from("quote_products").insert({quote_id:q.id,name:name.trim(),unit:unit.trim(),quantity:Number(quantity)});if(error)alert(error.message);else loadQuoteDetails(q,card);}
async function shareQuote(q){
 const link=location.origin+location.pathname+"?cotacao="+q.id;
 try{await navigator.clipboard.writeText(link);alert("Link único copiado!\n\nEnvie este mesmo link para todas as empresas:\n\n"+link);}
 catch{prompt("Copie e envie este link para todas as empresas:",link);}
}
async function loadQuoteDetails(q,card){
 const [{data:products},{data:suppliers},{data:prices}]=await Promise.all([db.from("quote_products").select("*").eq("quote_id",q.id).order("sort_order"),db.from("quote_suppliers").select("*").eq("quote_id",q.id).order("created_at"),db.from("quote_prices").select("*, quote_products!inner(name,unit,quantity)").eq("quote_products.quote_id",q.id)]);
 const pbox=card.querySelector(".products");pbox.innerHTML="<h3>Produtos</h3>"+(products?.length?products.map(p=>'<div class="supplier-row"><span>'+esc(p.name)+' <span class="meta">('+esc(p.quantity)+' '+esc(p.unit)+')</span></span><button class="text-button small del-product" data-id="'+p.id+'">Excluir</button></div>').join(""):'<div class="empty">Adicione os produtos desta cotação.</div>');
 pbox.querySelectorAll(".del-product").forEach(b=>b.onclick=async()=>{if(confirm("Excluir este produto?")){await db.from("quote_products").delete().eq("id",b.dataset.id);loadQuoteDetails(q,card);}});
 const sbox=card.querySelector(".suppliers");sbox.innerHTML="<h3>Empresas participantes</h3>"+(suppliers?.length?suppliers.map(s=>'<div class="supplier-row"><span>'+esc(s.name)+' · '+(s.status==="responded"?"<b>Respondeu</b>":"Aguardando")+"</span></div>").join(""):'<div class="empty">Nenhuma empresa respondeu ainda. Compartilhe o link único da cotação.</div>');
 const cbox=card.querySelector(".comparison");if(!prices?.length){cbox.innerHTML="<h3>Comparação de preços</h3><div class=empty>Nenhum preço recebido até agora.</div>";return;}
 const supplierMap=Object.fromEntries((suppliers||[]).map(s=>[s.id,s.name]));const rows=prices.map(p=>({name:p.quote_products.name,unit:p.quote_products.unit,price:Number(p.unit_price),supplier:supplierMap[p.supplier_id]}));const byProduct={};rows.forEach(r=>(byProduct[r.name]??=[]).push(r));cbox.innerHTML="<h3>Comparação de preços</h3>"+Object.entries(byProduct).map(([name,arr])=>{arr.sort((a,b)=>a.price-b.price);return '<div class="supplier-row"><span>'+esc(name)+'<br><span class="meta">'+arr.map(x=>esc(x.supplier)+": "+money(x.price)).join(" · ")+'</span></span><b class=best>'+money(arr[0].price)+'</b></div>';}).join("");
}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

async function loadBatchPortal(){
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"portal-get",portal_key:portalKey})});
 const data=await r.json();
 if(!r.ok){message("batch-entry-message",data.error,true);$("batch-start").disabled=true;return;}
 $("batch-entry-subtitle").textContent=data.quotes.length+" cotação(ões) aberta(s) disponível(is). Informe o nome da sua empresa para continuar.";
 if(!data.quotes.length){message("batch-entry-message","Não há cotações abertas com produtos no momento.",true);$("batch-start").disabled=true;}
}
$("batch-entry-form").addEventListener("submit",async e=>{
 e.preventDefault();const name=$("batch-company-name").value.trim();$("batch-start").disabled=true;message("batch-entry-message","Preparando todas as cotações...");
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"batch-start",portal_key:portalKey,company_name:name})});
 const data=await r.json();$("batch-start").disabled=false;if(!r.ok)return message("batch-entry-message",data.error,true);
 batchToken=data.token;history.replaceState(null,"",location.pathname+"?lote="+encodeURIComponent(batchToken));show("batch-view");await loadBatch();
});
async function loadBatch(){
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"batch-get",token:batchToken})});
 const data=await r.json();if(!r.ok){$("batch-title").textContent="Acesso indisponível";return message("batch-message",data.error,true);}
 $("batch-title").textContent="Cotações disponíveis";$("batch-subtitle").textContent="Empresa: "+data.company_name+". Preencha os preços de cada cotação e envie tudo ao final.";
 $("batch-quotes").innerHTML=data.quotes.map(q=>'<section class="subpanel batch-quote" data-quote="'+q.id+'"><h2>'+esc(q.title)+'</h2><p class="meta">'+(q.deadline?"Prazo: "+new Date(q.deadline).toLocaleString("pt-BR"):"Sem prazo definido")+'</p>'+q.products.map(p=>{const old=data.quotes.find(x=>x.id===q.id).prices.find(x=>x.product_id===p.id);return '<div class="price-row" data-product="'+p.id+'"><div class="price-title">'+esc(p.name)+'</div><div class="price-detail">Quantidade: '+esc(p.quantity)+' '+esc(p.unit)+'</div><div class="price-inputs"><label>Preço unitário (R$)<input class="unit-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00" value="'+(old?old.unit_price:"")+'"></label><label>Observação<input class="notes" maxlength="500" placeholder="Marca, prazo, condição..." value="'+esc(old?.notes||"")+'"></label></div></div>';}).join("")+'</section>').join("")||'<div class="empty">Não há cotações abertas com produtos no momento.</div>';
}
$("batch-send").onclick=async()=>{
 const prices=[];document.querySelectorAll(".batch-quote").forEach(section=>section.querySelectorAll(".price-row").forEach(row=>{const v=row.querySelector(".unit-price").value;if(v!=="")prices.push({quote_id:section.dataset.quote,product_id:row.dataset.product,unit_price:v,notes:row.querySelector(".notes").value});}));
 if(!prices.length)return message("batch-message","Informe pelo menos um preço.",true);
 $("batch-send").disabled=true;message("batch-message","Enviando preços...");
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"batch-submit",token:batchToken,prices})});const data=await r.json();$("batch-send").disabled=false;message("batch-message",r.ok?data.message:data.error,!r.ok);
};
$("general-link").onclick=async()=>{
 const {data:{session}}=await db.auth.getSession();if(!session)return message("general-link-message","Faça login novamente.",true);
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY,Authorization:"Bearer "+session.access_token},body:JSON.stringify({action:"portal-link"})});const data=await r.json();if(!r.ok)return message("general-link-message",data.error,true);
 const link=location.origin+location.pathname+"?portal="+encodeURIComponent(data.link_key);
 try{await navigator.clipboard.writeText(link);message("general-link-message","Link geral copiado! Envie este endereço para todas as empresas.");alert("Link geral copiado!\n\n"+link);}catch{prompt("Copie o link geral:",link);}
};
\nasync function loadPublicQuote(){
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"public-get",quote_id:publicQuoteId})});
 const data=await r.json();
 if(!r.ok){$("public-quote-title").textContent="Cotação indisponível";message("entry-message",data.error,true);$("start-supplier").disabled=true;return;}
 $("public-quote-title").textContent=data.quote;
 $("public-quote-subtitle").textContent=data.deadline?"Prazo para resposta: "+new Date(data.deadline).toLocaleString("pt-BR"):"Preencha o nome da sua empresa para continuar.";
 $("public-product-count").textContent=data.products.length+" produto(s) para cotar.";
 if(!data.products.length){message("entry-message","Esta cotação ainda não possui produtos.",true);$("start-supplier").disabled=true;}
}
$("supplier-entry-form").addEventListener("submit",async e=>{
 e.preventDefault();
 const name=$("company-name").value.trim();
 if(name.length<2)return message("entry-message","Informe o nome da empresa.",true);
 $("start-supplier").disabled=true;message("entry-message","Preparando sua cotação...");
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"start",quote_id:publicQuoteId,company_name:name})});
 const data=await r.json();$("start-supplier").disabled=false;
 if(!r.ok)return message("entry-message",data.error,true);
 supplierToken=data.token;publicQuoteId=null;show("supplier-view");await loadSupplier();
});
async function loadSupplier(){
 const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"get",token:supplierToken})});const data=await r.json();if(!r.ok){$("supplier-title").textContent="Link indisponível";message("supplier-message",data.error,true);return;}
 supplierData=data;$("supplier-title").textContent=data.quote;$("supplier-subtitle").textContent=data.deadline?"Prazo: "+new Date(data.deadline).toLocaleString("pt-BR"):"Cotação aberta";$("supplier-name").textContent=data.supplier;
 $("supplier-products").innerHTML=data.products.map(p=>{const old=data.prices.find(x=>x.product_id===p.id);return '<div class="price-row" data-product="'+p.id+'"><div class="price-title">'+esc(p.name)+'</div><div class="price-detail">Quantidade: '+esc(p.quantity)+' '+esc(p.unit)+'</div><div class="price-inputs"><label>Preço unitário (R$)<input class="unit-price" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00" value="'+(old?old.unit_price:"")+'"></label><label>Observação<input class="notes" maxlength="500" placeholder="Marca, prazo, condição..." value="'+esc(old?.notes||"")+'"></label></div></div>';}).join("")||'<div class="empty">Não há produtos nesta cotação.</div>';
}
$("send-prices").onclick=async()=>{if(!supplierData)return;const prices=[...$("supplier-products").querySelectorAll(".price-row")].filter(row=>row.querySelector(".unit-price").value!=="").map(row=>({product_id:row.dataset.product,unit_price:row.querySelector(".unit-price").value,notes:row.querySelector(".notes").value}));if(!prices.length)return message("supplier-message","Informe pelo menos um preço.",true);$("send-prices").disabled=true;const r=await fetch(edgeUrl,{method:"POST",headers:{"Content-Type":"application/json",apikey:SUPABASE_KEY},body:JSON.stringify({action:"submit",token:supplierToken,prices})});const data=await r.json();$("send-prices").disabled=false;message("supplier-message",r.ok?data.message:data.error,!r.ok);};
init();