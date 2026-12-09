// TIAFLIX Admin — CRUD e importação. Requer supabase.js + auth.js.
const $ = (id) => document.getElementById(id);
let currentFilter = "all";
let cache = [];

function message(id, text, error=false){ const el=$(id); el.textContent=text; el.classList.toggle("error",error); }
function slugify(value){ return String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""); }

async function loadCatalog(){
  const {data,error}=await tiaflixSupabase.from("media_catalog").select("*").order("created_at",{ascending:false});
  if(error){message("formMessage",error.message,true);return}
  cache=data||[];
  $("movieCount").textContent=cache.filter(x=>x.type==="movie").length;
  $("seriesCount").textContent=cache.filter(x=>x.type==="series").length;
  $("totalCount").textContent=cache.length;
  renderList();
}
function renderList(){
  const query=$("filter").value.trim().toLowerCase();
  const items=cache.filter(item=>(currentFilter==="all"||item.type===currentFilter)&&String(item.title||"").toLowerCase().includes(query));
  $("mediaList").innerHTML="";
  if(!items.length){$("mediaList").innerHTML='<p class="muted">Nenhum conteúdo encontrado.</p>';return}
  for(const item of items){
    const row=document.createElement("article");row.className="media-item";
    const img=document.createElement("img");img.className="thumb";img.src=item.poster||"";img.alt="";img.onerror=()=>img.style.visibility="hidden";
    const info=document.createElement("div");info.className="media-info";
    const title=document.createElement("strong");title.textContent=item.title||"Sem título";
    const meta=document.createElement("small");meta.textContent=(item.type==="movie"?"Filme":"Série")+" · "+(item.year||"Ano não informado");
    info.append(title,meta);
    const actions=document.createElement("div");actions.className="item-actions";
    const edit=document.createElement("button");edit.className="ghost";edit.textContent="Editar";edit.onclick=()=>editItem(item);
    const del=document.createElement("button");del.className="delete";del.textContent="Excluir";del.onclick=()=>deleteItem(item);
    actions.append(edit,del);row.append(img,info,actions);$("mediaList").append(row);
  }
}
function clearForm(){
  $("mediaForm").reset();$("mediaId").value="";$("formHeading").textContent="Adicionar título";$("cancelEdit").hidden=true;
}
function editItem(item){
  $("mediaId").value=item.id;$("mediaType").value=item.type;$("title").value=item.title||"";
  $("description").value=item.description||"";$("year").value=item.year||"";$("category").value=item.category||"";
  $("poster").value=item.poster||"";$("backdrop").value=item.backdrop||"";$("videoUrl").value=item.video_url||"";
  $("duration").value=item.duration||"";$("featured").checked=!!item.featured;
  $("formHeading").textContent="Editar conteúdo";$("cancelEdit").hidden=false;window.scrollTo({top:0,behavior:"smooth"});
}
async function deleteItem(item){
  if(!confirm(`Excluir "${item.title}" do catálogo?`))return;
  const {error}=await tiaflixSupabase.from("media_catalog").delete().eq("id",item.id);
  if(error){message("formMessage",error.message,true);return}
  message("formMessage","Conteúdo excluído.");await loadCatalog();
}
$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();message("loginMessage","Verificando acesso...");
  const {error}=await tiaflixSupabase.auth.signInWithPassword({email:$("email").value,password:$("password").value});
  if(error){message("loginMessage",error.message,true);return}
  await startDashboard();
});
async function startDashboard(){
  const session=await tiaflixRequireAdmin();if(!session)return;
  $("loginView").hidden=true;$("dashboardView").hidden=false;await loadCatalog();
}
$("mediaForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const id=$("mediaId").value;
  const title=$("title").value.trim();
  const payload={
    type:$("mediaType").value,title,description:$("description").value.trim(),
    year:$("year").value.trim(),category:$("category").value.trim(),
    poster:$("poster").value.trim(),backdrop:$("backdrop").value.trim(),
    video_url:$("videoUrl").value.trim(),duration:$("duration").value.trim(),
    featured:$("featured").checked,
    external_key:slugify(title)
  };
  const result=id
    ? await tiaflixSupabase.from("media_catalog").update(payload).eq("id",id)
    : await tiaflixSupabase.from("media_catalog").upsert(payload,{onConflict:"type,external_key"});
  if(result.error){message("formMessage",result.error.message,true);return}
  message("formMessage",id?"Alterações salvas.":"Conteúdo cadastrado.");
  clearForm();await loadCatalog();
});
$("cancelEdit").onclick=clearForm;$("filter").addEventListener("input",renderList);
document.querySelectorAll(".tab").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));btn.classList.add("active");currentFilter=btn.dataset.filter;renderList();
}));
$("logoutBtn").onclick=tiaflixSignOut;

function extractRecords(json){
  if(Array.isArray(json))return json;
  if(json&&typeof json==="object"){
    for(const key of ["filmes","series","movies","items","catalogo","catalog","data","results"])
      if(Array.isArray(json[key]))return json[key];
    const arrays=Object.values(json).filter(Array.isArray);
    if(arrays.length===1)return arrays[0];
  }
  throw new Error("Não encontrei uma lista de conteúdos no JSON. Confira o formato do arquivo.");
}
function normalizeRecord(record,type,index){
  const title=record.title||record.titulo||record.name||record.nome||`Sem título ${index+1}`;
  return {
    type,title:String(title),
    description:String(record.description??record.descricao??record.sinopse??""),
    year:String(record.year??record.ano??""),
    category:String(record.category??record.categoria??""),
    poster:String(record.poster??record.capa??record.thumbnail??record.imagem??""),
    backdrop:String(record.backdrop??record.fundo??record.background??""),
    video_url:String(record.video_url??record.driveUrl??record.driveId??record.link??record.url??""),
    duration:String(record.duration??record.duracao??""),
    featured:Boolean(record.featured??record.destaque??record.relevance??false),
    external_key:slugify(record.id??record.slug??title)||`${type}-${index}`,
    data:record
  };
}
async function importFile(file,type){
  const json=JSON.parse(await file.text());const records=extractRecords(json);
  const rows=records.map((r,i)=>normalizeRecord(r,type,i));
  const {error}=await tiaflixSupabase.from("media_catalog").upsert(rows,{onConflict:"type,external_key"});
  if(error)throw error;
  return rows.length;
}
$("importBtn").addEventListener("click",async()=>{
  const movies=$("moviesJson").files[0],series=$("seriesJson").files[0];
  if(!movies&&!series){message("importMessage","Selecione pelo menos um arquivo JSON.",true);return}
  $("importBtn").disabled=true;message("importMessage","Importando... não feche esta página.");
  try{
    let count=0;
    if(movies)count+=await importFile(movies,"movie");
    if(series)count+=await importFile(series,"series");
    message("importMessage",`${count} registros enviados ao Supabase. Confira o catálogo.`);
    await loadCatalog();
  }catch(err){message("importMessage",`Falha na importação: ${err.message||err}`,true)}
  finally{$("importBtn").disabled=false}
});

(async()=>{
  if(!window.tiaflixSupabase||window.TIAFLIX_SUPABASE_URL.includes("SEU-PROJETO")){
    message("loginMessage","Configure primeiro a URL e a chave em supabase.js.",true);return;
  }
  const {data:{session}}=await tiaflixSupabase.auth.getSession();
  if(session)await startDashboard();
})();
