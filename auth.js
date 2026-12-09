// Autenticação do painel TIAFLIX
async function tiaflixRequireAdmin() {
  const { data: { session }, error } = await tiaflixSupabase.auth.getSession();
  if (error || !session) {
    location.href = "admin.html";
    return null;
  }

  const { data, error: adminError } = await tiaflixSupabase.rpc("tiaflix_is_admin");
  if (adminError || data !== true) {
    await tiaflixSupabase.auth.signOut();
    alert("Este usuário não tem permissão de administrador.");
    location.href = "admin.html";
    return null;
  }
  return session;
}

async function tiaflixSignOut() {
  await tiaflixSupabase.auth.signOut();
  location.href = "admin.html";
}
