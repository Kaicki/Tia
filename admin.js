
// ==========================================
// TIAFLIX ADMIN — SEM LOGIN
// ==========================================

const $ = id => document.getElementById(id);

let currentFilter = "all";
let cache = [];

function message(id, text, error = false) {
  const el = $(id);
  if (!el) return;

  el.textContent = text;
  el.classList.toggle("error", error);
}

function slugify(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function driveValue(value) {
  const s = String(value || "");
  const match = s.match(/[-\w]{25,}/);
  return match ? match[0] : s;
}

function genres(value) {
  if (Array.isArray(value)) {
    return value.map(String);
  }

  if (!value) return [];

  return String(value)
    .split(/[,;/|]/)
    .map(x => x.trim())
    .filter(Boolean);
}

// ==========================================
// CARREGAR CATÁLOGO
// ==========================================

async function loadCatalog() {
  const { data, error } = await tiaflixSupabase
    .from("media_catalog")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    message("formMessage", error.message, true);
    return;
  }

  cache = data || [];

  $("movieCount").textContent =
    cache.filter(x => x.type === "movie").length;

  $("seriesCount").textContent =
    cache.filter(x => x.type === "series").length;

  $("totalCount").textContent = cache.length;

  renderList();
}

// ==========================================
// MOSTRAR CONTEÚDOS
// ==========================================

function renderList() {
  const query = $("filter").value.trim().toLowerCase();

  const items = cache.filter(item =>
    (currentFilter === "all" || item.type === currentFilter) &&
    String(item.title || "").toLowerCase().includes(query)
  );

  $("mediaList").innerHTML = "";

  if (!items.length) {
    $("mediaList").innerHTML =
      '<p class="muted">Nenhum conteúdo encontrado.</p>';
    return;
  }

  items.forEach(item => {
    const row = document.createElement("article");
    row.className = "media-item";

    const img = document.createElement("img");
    img.className = "thumb";
    img.src = item.poster || "";
    img.alt = "";
    img.onerror = () => {
      img.style.visibility = "hidden";
    };

    const info = document.createElement("div");
    info.className = "media-info";

    const title = document.createElement("strong");
    title.textContent = item.title || "Sem título";

    const meta = document.createElement("small");
    meta.textContent =
      (item.type === "movie" ? "Filme" : "Série") +
      " · " + (item.year || "Ano não informado");

    info.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "item-actions";

    const edit = document.createElement("button");
    edit.className = "ghost";
    edit.textContent = "Editar";
    edit.onclick = () => editItem(item);

    const del = document.createElement("button");
    del.className = "delete";
    del.textContent = "Excluir";
    del.onclick = () => deleteItem(item);

    actions.append(edit, del);
    row.append(img, info, actions);

    $("mediaList").append(row);
  });
}

// ==========================================
// FORMULÁRIO
// ==========================================

function clearForm() {
  $("mediaForm").reset();
  $("mediaId").value = "";
  $("formHeading").textContent = "Adicionar título";
  $("cancelEdit").hidden = true;
}

function editItem(item) {
  $("mediaId").value = item.id;
  $("mediaType").value = item.type;
  $("title").value = item.title || "";
  $("description").value = item.description || "";
  $("year").value = item.year || "";

  $("category").value = Array.isArray(item.category)
    ? item.category.join(", ")
    : (item.category || "");

  $("poster").value = item.poster || "";
  $("backdrop").value = item.backdrop || "";
  $("videoUrl").value = item.video_url || "";
  $("duration").value = item.duration || "";
  $("featured").checked = !!item.featured;

  $("formHeading").textContent = "Editar conteúdo";
  $("cancelEdit").hidden = false;

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

// ==========================================
// EXCLUIR
// ==========================================

async function deleteItem(item) {
  if (!confirm('Excluir "' + item.title + '" do catálogo?')) {
    return;
  }

  const { error } = await tiaflixSupabase
    .from("media_catalog")
    .delete()
    .eq("id", item.id);

  if (error) {
    message("formMessage", error.message, true);
    return;
  }

  message("formMessage", "Conteúdo excluído.");
  await loadCatalog();
}

// ==========================================
// SALVAR FILME OU SÉRIE
// ==========================================

$("mediaForm").addEventListener("submit", async e => {
  e.preventDefault();

  const id = $("mediaId").value;
  const title = $("title").value.trim();
  const category = genres($("category").value);

  if (!title) {
    message("formMessage", "Informe o título.", true);
    return;
  }

  const original = {
    id: id || slugify(title),
    titulo: title,
    ano: $("year").value.trim(),
    genero: category,
    duracao: $("duration").value.trim(),
    descricao: $("description").value.trim(),
    capa: $("poster").value.trim(),
    banner: $("backdrop").value.trim(),
    link: driveValue($("videoUrl").value.trim()),
    destaque: $("featured").checked
  };

  const payload = {
    type: $("mediaType").value,
    title: title,
    description: original.descricao,
    year: original.ano,
    category: category.join(", "),
    poster: original.capa,
    backdrop: original.banner,
    video_url: original.link,
    duration: original.duracao,
    featured: original.destaque,
    external_key: slugify(title),
    data: original
  };

  const result = id
    ? await tiaflixSupabase
        .from("media_catalog")
        .update(payload)
        .eq("id", id)
    : await tiaflixSupabase
        .from("media_catalog")
        .upsert(payload, {
          onConflict: "type,external_key"
        });

  if (result.error) {
    message("formMessage", result.error.message, true);
    return;
  }

  message(
    "formMessage",
    id ? "Alterações salvas." : "Conteúdo cadastrado."
  );

  clearForm();
  await loadCatalog();
});

$("cancelEdit").onclick = clearForm;

$("filter").addEventListener("input", renderList);

// ==========================================
// FILTROS
// ==========================================

document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(x =>
      x.classList.remove("active")
    );

    btn.classList.add("active");
    currentFilter = btn.dataset.filter;

    renderList();
  });
});

// ==========================================
// IMPORTAÇÃO DOS JSON
// ==========================================

function extractRecords(json) {
  if (Array.isArray(json)) return json;

  if (json && typeof json === "object") {
    for (const key of [
      "filmes",
      "series",
      "movies",
      "items",
      "catalogo",
      "catalog",
      "data",
      "results"
    ]) {
      if (Array.isArray(json[key])) {
        return json[key];
      }
    }
  }

  throw new Error("Não encontrei uma lista de conteúdos no JSON.");
}

function normalizeRecord(record, type, index) {
  const title = String(
    record.titulo ||
    record.title ||
    record.name ||
    record.nome ||
    ("Sem título " + (index + 1))
  );

  const category = genres(
    record.genero ??
    record.genres ??
    record.category ??
    record.categoria
  );

  const poster = String(
    record.capa ??
    record.poster ??
    record.thumbnail ??
    record.imagem ??
    ""
  );

  const backdrop = String(
    record.banner ??
    record.backdrop ??
    record.fundo ??
    record.background ??
    ""
  );

  const video = driveValue(
    record.link ??
    record.video_url ??
    record.driveUrl ??
    record.driveId ??
    record.url ??
    ""
  );

  return {
    type,
    title,

    description: String(
      record.descricao ??
      record.description ??
      record.sinopse ??
      ""
    ),

    year: String(record.ano ?? record.year ?? ""),
    category: category.join(", "),
    poster,
    backdrop,
    video_url: video,

    duration: String(
      record.duracao ??
      record.duration ??
      ""
    ),

    featured: Boolean(
      record.destaque ??
      record.featured ??
      false
    ),

    external_key:
      slugify(record.id ?? record.slug ?? title) ||
      type + "-" + index,

    // Guarda o objeto original completo,
    // incluindo temporadas e episódios.
    data: record
  };
}

async function importFile(file, type) {
  const json = JSON.parse(await file.text());
  const records = extractRecords(json);

  const rows = records.map((record, index) =>
    normalizeRecord(record, type, index)
  );

  const batchSize = 100;

  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);

    const { error } = await tiaflixSupabase
      .from("media_catalog")
      .upsert(batch, {
        onConflict: "type,external_key"
      });

    if (error) throw error;
  }

  return rows.length;
}

// ==========================================
// BOTÃO IMPORTAR
// ==========================================

$("importBtn").addEventListener("click", async () => {
  const movies = $("moviesJson").files[0];
  const series = $("seriesJson").files[0];

  if (!movies && !series) {
    message(
      "importMessage",
      "Selecione pelo menos um arquivo JSON.",
      true
    );
    return;
  }

  $("importBtn").disabled = true;

  message(
    "importMessage",
    "Importando... não feche esta página."
  );

  try {
    let count = 0;

    if (movies) {
      count += await importFile(movies, "movie");
    }

    if (series) {
      count += await importFile(series, "series");
    }

    message(
      "importMessage",
      count + " registros enviados ao Supabase."
    );

    await loadCatalog();

  } catch (err) {
    message(
      "importMessage",
      "Falha na importação: " + (err.message || err),
      true
    );

  } finally {
    $("importBtn").disabled = false;
  }
});

// ==========================================
// INICIALIZAÇÃO
// ==========================================

(async () => {
  if (!window.tiaflixSupabase) {
    message(
      "formMessage",
      "Erro ao conectar ao Supabase. Confira supabase.js.",
      true
    );
    return;
  }

  $("dashboardView").hidden = false;

  await loadCatalog();
})();
