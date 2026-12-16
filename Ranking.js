(function(){
"use strict";
var totais={};
function chave(titulo){
return String(titulo||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,200)
}
function tipoDB(tipo){return tipo==="filme"?"movie":"series"}
function id(tipo,titulo){return tipoDB(tipo)+":"+chave(titulo)}
function carregar(){
var db=window.tiaflixSupabase;
if(!db)return Promise.resolve();
return db.from("tiaflix_visualizacoes").select("type,external_key,views").then(function(res){
if(res.error)throw res.error;
totais={};
(res.data||[]).forEach(function(item){
totais[item.type+":"+item.external_key]=Number(item.views)||0
});
}).catch(function(erro){
console.warn("Não foi possível carregar o ranking:",erro)
})
}
function registrar(tipo,titulo){
var db=window.tiaflixSupabase;
if(!db||!titulo)return Promise.resolve();
var tipoReal=tipoDB(tipo),chaveReal=chave(titulo);
return db.rpc("tiaflix_registrar_visualizacao",{
p_tipo:tipoReal,
p_chave:chaveReal
}).then(function(res){
if(res.error)throw res.error;
totais[tipoReal+":"+chaveReal]=Number(res.data)||0;
}).catch(function(erro){
console.warn("Não foi possível registrar a visualização:",erro)
})
}
function contagem(tipo,titulo){
return totais[id(tipo,titulo)]||0
}
window.TIAFLIX_RANKING={
carregar:carregar,
registrar:registrar,
contagem:contagem
};
})();
