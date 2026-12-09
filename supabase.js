// TIAFLIX — configuração do Supabase
// Preencha com os dados do seu projeto em Supabase > Project Settings > API.
// Use somente a chave publishable/anon no navegador. NUNCA coloque service_role aqui.
window.TIAFLIX_SUPABASE_URL = "https://SEU-PROJETO.supabase.co";
window.TIAFLIX_SUPABASE_KEY = "SUA_CHAVE_PUBLISHABLE_OU_ANON";

window.tiaflixSupabase = window.supabase.createClient(
  window.TIAFLIX_SUPABASE_URL,
  window.TIAFLIX_SUPABASE_KEY
);
