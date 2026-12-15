
// ======================================
// TIAFLIX — CONEXÃO SUPABASE
// ======================================

window.TIAFLIX_SUPABASE_URL =
  "https://iluxplveetejveswadkk.supabase.co";

window.TIAFLIX_SUPABASE_KEY =
  "sb_publishable_k2BEU1jldefM3jzHaXeZxw_x5iOquB4";

// Criar conexão com o Supabase
if (
  window.supabase &&
  window.supabase.createClient
) {
  window.tiaflixSupabase =
    window.supabase.createClient(
      window.TIAFLIX_SUPABASE_URL,
      window.TIAFLIX_SUPABASE_KEY
    );

  console.log("TIAFLIX conectado ao Supabase!");
} else {
  console.error(
    "Erro: biblioteca do Supabase não encontrada."
  );
}
