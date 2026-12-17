
"use strict";

const $ = id => document.getElementById(id);

let currentFilter = "all";
let cache = [];
let editingData = null;
let seasons = [];
let currentSeason = 1;
let top10Items = [];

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
  const s = String(value || "").trim();
  if (!s) return "";

  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]+)/,
    /\/document\/d\/([a-zA-Z0-9_-]+)/,
    /\/d\/([a-zA-Z0-9_-]+)/,
    /[?&]id=([a-zA-Z0-9_-]+)/
  ];

  for (const pattern of patterns) {
    const match = s.match(pattern);
    if (match) return match[1];
  }

  return s;
}

function genres(value) {
  if (Array.isArray(value)) return value.map(String);
  if (!value) return [];

  return String(value)
    .split(/[,;/|]/)
    .map(x => x.trim())
    .filter(Boolean);
}

function normalizeSeason(season) {
  const number = Number(
    season.temporada ??
    season.numero ??
    season.season ??
    1
  );

  const episodes = season.episodios ??
    season.episodes ??
    [];

  return {
    temporada: number,
    episodios: Array.isArray(episodes)
      ? episodes.map((ep, index) => ({
          numero: Number(ep.numero ?? ep.episode ?? index + 1),
          titulo: ep.titulo ?? ep.title ?? `Episódio ${index + 1}`,
          descricao: ep.descricao ?? ep.description ?? "",
          imagem: ep.imagem ?? ep.image ?? "",
          duracao: ep.duracao ?? ep.duration ?? "",
          link: driveValue(
            ep.link ?? ep.driveId ?? ep.drive ?? ep.url ?? ""
          )
        }))
      : []
  };
}

// ======================================
// CATÁLOGO
// ======================================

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

    const topButton = document.createElement("button");
    topButton.type = "button";
    topButton.className = "ghost";
    topButton.textContent = isInTop10(item.id)
      ? "★ Top 10"
      : "＋ Add ao Top 10";
    topButton.style.cssText =
      "border:1px solid #e50914;color:#e50914;";

    topButton.onclick = () => openTop10Position(item);

    actions.append(edit, del, topButton);
    row.append(img, info, actions);

    $("mediaList").append(row);
  });
}

// ======================================
// TOP 10 — POSIÇÃO INDIVIDUAL
// ======================================

function isInTop10(mediaId) {
  return top10Items.some(
    item => String(item.media_id) === String(mediaId)
  );
}

function getTop10Position(mediaId) {
  const item = top10Items.find(
    x => String(x.media_id) === String(mediaId)
  );

  return item ? Number(item.position) : null;
}

async function loadTop10() {
  const { data, error } = await tiaflixSupabase
    .from("media_top10")
    .select("position,media_id")
    .order("position", { ascending: true });

  if (error) {
    console.error("Erro ao carregar Top 10:", error);
    top10Items = [];
    return;
  }

  top10Items = data || [];
  renderList();
}

function closeTop10Modal() {
  const modal = $("top10PositionModal");
  if (modal) modal.remove();
}

function openTop10Position(item) {
  closeTop10Modal();

  const currentPosition = getTop10Position(item.id);

  const modal = document.createElement("div");
  modal.id = "top10PositionModal";

  modal.style.cssText = `
    position:fixed;
    inset:0;
    z-index:99999;
    background:rgba(0,0,0,.85);
    display:flex;
    align-items:center;
    justify-content:center;
    padding:18px;
  `;

  const box = document.createElement("div");
  box.style.cssText = `
    width:100%;
    max-width:380px;
    background:#151515;
    border:1px solid #333;
    border-radius:14px;
    padding:22px;
    color:white;
    box-shadow:0 15px 50px rgba(0,0,0,.5);
  `;

  const heading = document.createElement("h2");
  heading.textContent = "Adicionar ao Top 10";
  heading.style.cssText =
    "margin:0 0 8px;color:#e50914;font-size:21px;";

  const description = document.createElement("p");
  description.textContent =
    `Escolha a posição para "${item.title}".`;
  description.style.cssText =
    "color:#aaa;font-size:14px;margin:0 0 18px;";

  const label = document.createElement("label");
  label.textContent = "Posição no ranking";
  label.style.cssText =
    "display:block;margin-bottom:8px;font-size:13px;";

  const select = document.createElement("select");
  select.id = "top10PositionSelect";
  select.style.cssText = `
    width:100%;
    padding:14px;
    background:#242424;
    color:white;
    border:1px solid #444;
    border-radius:8px;
    font-size:16px;
    margin-bottom:18px;
  `;

  for (let position = 1; position <= 10; position++) {
    const existing = top10Items.find(
      x => Number(x.position) === position
    );

    const existingMedia = existing
      ? cache.find(x => String(x.id) === String(existing.media_id))
      : null;

    const option = document.createElement("option");
    option.value = position;

    option.textContent = existingMedia
      ? `${position}º lugar — ${existingMedia.title}`
      : `${position}º lugar — Vazio`;

    if (currentPosition === position) {
      option.selected = true;
    }

    select.append(option);
  }

  const warning = document.createElement("p");
  warning.textContent =
    "Se a posição estiver ocupada, o conteúdo anterior será substituído.";
  warning.style.cssText =
    "color:#aaa;font-size:12px;line-height:1.5;margin:0 0 18px;";

  const buttons = document.createElement("div");
  buttons.style.cssText =
    "display:flex;gap:10px;";

  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancelar";
  cancel.className = "ghost";
  cancel.style.cssText = "flex:1;padding:13px;";
  cancel.onclick = closeTop10Modal;

  const confirmButton = document.createElement("button");
  confirmButton.type = "button";
  confirmButton.textContent = "Confirmar posição";
  confirmButton.style.cssText = `
    flex:1;
    padding:13px;
    background:#e50914;
    color:white;
    border:0;
    border-radius:7px;
    font-weight:bold;
  `;

  confirmButton.onclick = () =>
    saveTop10Position(item, Number(select.value), confirmButton);

  buttons.append(cancel, confirmButton);

  box.append(heading, description, label, select, warning, buttons);
  modal.append(box);

  modal.addEventListener("click", e => {
    if (e.target === modal) closeTop10Modal();
  });

  document.body.append(modal);
}

async function saveTop10Position(item, position, button) {
  if (!Number.isInteger(position) || position < 1 || position > 10) {
    alert("Escolha uma posição válida.");
    return;
  }

  button.disabled = true;
  button.textContent = "SALVANDO...";

  try {
    const existingAtPosition = top10Items.find(
      x => Number(x.position) === position
    );

    const existingForMedia = top10Items.find(
      x => String(x.media_id) === String(item.id)
    );

    // Se o conteúdo já estiver em outra posição, remove
    // sua posição anterior para evitar duplicidade.
    if (
      existingForMedia &&
      Number(existingForMedia.position) !== position
    ) {
      const { error: moveError } = await tiaflixSupabase
        .from("media_top10")
        .delete()
        .eq("media_id", item.id);

      if (moveError) throw moveError;
    }

    // Substitui somente o conteúdo da posição escolhida.
    const { error: saveError } = await tiaflixSupabase
      .from("media_top10")
      .upsert(
        {
          position,
          media_id: item.id,
          updated_at: new Date().toISOString()
        },
        {
          onConflict: "position"
        }
      );

    if (saveError) throw saveError;

    await loadTop10();
    closeTop10Modal();

    const resultMessage = existingAtPosition &&
      String(existingAtPosition.media_id) !== String(item.id)
      ? `${item.title} substituiu o conteúdo anterior na posição ${position}.`
      : `${item.title} foi adicionado ao Top 10 na posição ${position}.`;

    alert(resultMessage);

  } catch (error) {
    console.error("Erro ao atualizar Top 10:", error);

    alert(
      "Não foi possível salvar o Top 10: " +
      (error.message || String(error))
    );

    button.disabled = false;
    button.textContent = "Confirmar posição";
  }
}

// ======================================
// TEMPORADAS E EPISÓDIOS
// ======================================

function getSeason(number) {
  return seasons.find(
    s => Number(s.temporada) === Number(number)
  );
}

function renderSeasonSelect() {
  const select = $("seasonSelect");
  select.innerHTML = "";

  seasons
    .slice()
    .sort((a, b) => a.temporada - b.temporada)
    .forEach(season => {
      const option = document.createElement("option");
      option.value = season.temporada;
      option.textContent = `Temporada ${season.temporada}`;
      select.append(option);
    });

  if (!getSeason(currentSeason)) {
    const option = document.createElement("option");
    option.value = currentSeason;
    option.textContent = `Temporada ${currentSeason} (nova)`;
    select.append(option);
  }

  select.value = String(currentSeason);
}

function loadSeason(number) {
  currentSeason = Math.max(1, Number(number) || 1);

  if (!getSeason(currentSeason)) {
    seasons.push({
      temporada: currentSeason,
      episodios: []
    });
  }

  renderSeasonSelect();
  renderEpisodes();
}

function renderEpisodes() {
  const container = $("episodesList");
  const season = getSeason(currentSeason);

  container.innerHTML = "";

  if (!season) return;

  season.episodios.forEach((episode, index) => {
    const card = document.createElement("article");
    card.className = "episode-card";

    const heading = document.createElement("div");
    heading.className = "episode-heading";

    const title = document.createElement("strong");
    title.textContent = `Episódio ${index + 1}`;

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete";
    remove.textContent = "Excluir";

    remove.onclick = () => {
      season.episodios.splice(index, 1);
      renderEpisodes();
    };

    heading.append(title, remove);

    const fields = document.createElement("div");
    fields.className = "episode-fields";

    function createInput(labelText, value, placeholder, type = "text") {
      const label = document.createElement("label");
      label.textContent = labelText;

      const input = document.createElement("input");
      input.type = type;
      input.value = value || "";
      input.placeholder = placeholder || "";

      label.append(input);

      return { label, input };
    }

    const name = createInput(
      "Título do episódio",
      episode.titulo,
      `Episódio ${index + 1}`
    );

    const link = createInput(
      "Link individual do episódio",
      episode.link,
      "Cole o link ou somente o ID do Google Drive"
    );

    const image = createInput(
      "Imagem do episódio (opcional)",
      episode.imagem,
      "URL da imagem",
      "url"
    );

    const duration = createInput(
      "Duração (opcional)",
      episode.duracao,
      "Ex.: 25 min"
    );

    const description = document.createElement("label");
    description.textContent = "Descrição (opcional)";

    const textarea = document.createElement("textarea");
    textarea.rows = 2;
    textarea.value = episode.descricao || "";
    textarea.placeholder = "Descrição do episódio";

    description.append(textarea);

    name.input.addEventListener("input", () => {
      episode.titulo = name.input.value;
    });

    link.input.addEventListener("input", () => {
      episode.link = link.input.value;
    });

    image.input.addEventListener("input", () => {
      episode.imagem = image.input.value;
    });

    duration.input.addEventListener("input", () => {
      episode.duracao = duration.input.value;
    });

    textarea.addEventListener("input", () => {
      episode.descricao = textarea.value;
    });

    fields.append(
      name.label,
      link.label,
      image.label,
      duration.label,
      description
    );

    card.append(heading, fields);
    container.append(card);
  });

  $("episodeCount").textContent =
    `${season.episodios.length} episódio(s)`;
}

function addEpisode() {
  const season = getSeason(currentSeason);
  if (!season) return;

  const number = season.episodios.length + 1;

  season.episodios.push({
    numero: number,
    titulo: `Episódio ${number}`,
    descricao: "",
    imagem: "",
    duracao: "",
    link: ""
  });

  renderEpisodes();
}

function initializeSeasons(data) {
  const source = Array.isArray(data?.temporadas)
    ? data.temporadas
    : [];

  seasons = source.map(normalizeSeason);

  const seen = new Set();

  seasons = seasons.filter(season => {
    if (seen.has(season.temporada)) return false;
    seen.add(season.temporada);
    return true;
  });

  currentSeason = 1;

  if (!getSeason(1)) {
    seasons.push({
      temporada: 1,
      episodios: []
    });
  }

  $("seasonNumber").value = currentSeason;

  renderSeasonSelect();
  renderEpisodes();
}

$("addEpisode").addEventListener("click", addEpisode);

$("newSeason").addEventListener("click", () => {
  const next = Math.max(
    0,
    ...seasons.map(s => Number(s.temporada) || 0)
  ) + 1;

  loadSeason(next);
  $("seasonNumber").value = next;
});

$("seasonSelect").addEventListener("change", () => {
  const number = Number($("seasonSelect").value);
  $("seasonNumber").value = number;
  loadSeason(number);
});

$("seasonNumber").addEventListener("change", () => {
  loadSeason($("seasonNumber").value);
});

// ======================================
// CAMPOS DE FILME OU SÉRIE
// ======================================

function updateTypeFields() {
  const isSeries = $("mediaType").value === "series";

  $("seriesEditor").hidden = !isSeries;
  $("movieFields").hidden = isSeries;
  $("videoUrl").type = "text";
}

$("mediaType").addEventListener("change", updateTypeFields);

// ======================================
// FORMULÁRIO
// ======================================

function clearForm() {
  $("mediaForm").reset();

  $("mediaId").value = "";
  $("formHeading").textContent = "Adicionar título";
  $("cancelEdit").hidden = true;

  editingData = null;
  seasons = [];

  initializeSeasons(null);
  updateTypeFields();

  message("formMessage", "");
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

  editingData = item.data || {};

  initializeSeasons(editingData);
  updateTypeFields();

  $("formHeading").textContent = "Editar conteúdo";
  $("cancelEdit").hidden = false;

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

// ======================================
// EXCLUIR CONTEÚDO
// ======================================

async function deleteItem(item) {
  if (!confirm(`Excluir "${item.title}" do catálogo?`)) {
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
  await loadTop10();
}

// ======================================
// MONTAR DADOS
// ======================================

function buildOriginal(type, title, category) {
  const common = {
    ...(editingData || {}),
    id: editingData?.id || slugify(title),
    titulo: title,
    ano: $("year").value.trim(),
    genero: category,
    duracao: $("duration").value.trim(),
    descricao: $("description").value.trim(),
    capa: $("poster").value.trim(),
    banner: $("backdrop").value.trim(),
    destaque: $("featured").checked
  };

  if (type === "series") {
    const savedSeasons = seasons
      .slice()
      .sort((a, b) => a.temporada - b.temporada)
      .map(s => ({
        temporada: Number(s.temporada),
        episodios: s.episodios.map((ep, index) => ({
          numero: index + 1,
          titulo: String(ep.titulo || "").trim(),
          descricao: ep.descricao || "",
          imagem: ep.imagem || "",
          duracao: ep.duracao || "",
          link: driveValue(ep.link)
        }))
      }))
      .filter(s => s.episodios.length > 0);

    return {
      ...common,
      link: savedSeasons[0]?.episodios[0]?.link || "",
      temporadas: savedSeasons
    };
  }

  return {
    ...common,
    link: driveValue($("videoUrl").value)
  };
}

// ======================================
// SALVAR FILME OU SÉRIE
// ======================================

$("mediaForm").addEventListener("submit", async e => {
  e.preventDefault();

  const id = $("mediaId").value.trim();
  const title = $("title").value.trim();
  const type = $("mediaType").value;
  const category = genres($("category").value);

  if (!title) {
    message("formMessage", "Informe o título.", true);
    return;
  }

  if (!["movie", "series"].includes(type)) {
    message("formMessage", "Tipo de conteúdo inválido.", true);
    return;
  }

  if (type === "movie" && !String($("videoUrl").value).trim()) {
    message("formMessage", "Informe o link ou ID do filme.", true);
    return;
  }

  if (type === "series") {
    const hasEpisodes = seasons.some(
      s => s.episodios.length > 0
    );

    if (!hasEpisodes) {
      message("formMessage", "Adicione pelo menos um episódio.", true);
      return;
    }

    for (const season of seasons) {
      for (let i = 0; i < season.episodios.length; i++) {
        const ep = season.episodios[i];

        if (!String(ep.titulo || "").trim()) {
          message(
            "formMessage",
            `Informe o título do episódio ${i + 1} da temporada ${season.temporada}.`,
            true
          );
          return;
        }

        if (!String(ep.link || "").trim()) {
          message(
            "formMessage",
            `Informe o link ou ID do episódio ${i + 1} da temporada ${season.temporada}.`,
            true
          );
          return;
        }
      }
    }
  }

  const original = buildOriginal(type, title, category);

  const payload = {
    type,
    title,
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

  const submitButton = $("mediaForm").querySelector('[type="submit"]');

  submitButton.disabled = true;

  message(
    "formMessage",
    id ? "Salvando alterações..." : "Cadastrando conteúdo..."
  );

  try {
    let result;

    if (id) {
      result = await tiaflixSupabase
        .from("media_catalog")
        .update(payload)
        .eq("id", id)
        .select()
        .maybeSingle();

      if (result.error) throw result.error;

      if (!result.data) {
        throw new Error(
          "Nenhum registro foi encontrado para atualizar. Confira o ID do conteúdo e as permissões do Supabase."
        );
      }
    } else {
      result = await tiaflixSupabase
        .from("media_catalog")
        .upsert(payload, {
          onConflict: "type,external_key"
        })
        .select()
        .single();

      if (result.error) throw result.error;
    }

    message(
      "formMessage",
      id
        ? "Alterações salvas com sucesso!"
        : "Conteúdo cadastrado com sucesso!"
    );

    await loadCatalog();
    clearForm();

  } catch (error) {
    console.error("Erro ao salvar conteúdo:", error);
    message(
      "formMessage",
      error.message || String(error),
      true
    );
  } finally {
    submitButton.disabled = false;
  }
});

$("cancelEdit").addEventListener("click", clearForm);
$("filter").addEventListener("input", renderList);

// ======================================
// FILTROS
// ======================================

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

// ======================================
// IMPORTAÇÃO JSON
// ======================================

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

  throw new Error(
    "Não encontrei uma lista de conteúdos no JSON."
  );
}

function normalizeRecord(record, type, index) {
  const title = String(
    record.titulo ||
    record.title ||
    record.name ||
    record.nome ||
    `Sem título ${index + 1}`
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
    duration: String(record.duracao ?? record.duration ?? ""),
    featured: Boolean(
      record.destaque ?? record.featured ?? false
    ),
    external_key:
      slugify(record.id ?? record.slug ?? title) ||
      `${type}-${index}`,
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
    const { error } = await tiaflixSupabase
      .from("media_catalog")
      .upsert(rows.slice(i, i + batchSize), {
        onConflict: "type,external_key"
      });

    if (error) throw error;
  }

  return rows.length;
}

$("importBtn").addEventListener("click", async () => {
  const movies = $("moviesJson").files[0];
  const series = $("seriesJson").files[0];

  if (!movies && !series) {
    message(
      "importMessage",
      "Selecione pelo menos um JSON.",
      true
    );
    return;
  }

  $("importBtn").disabled = true;
  message("importMessage", "Importando arquivos...");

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
      `${count} conteúdos importados.`
    );

    await loadCatalog();
    await loadTop10();

  } catch (error) {
    message(
      "importMessage",
      "Falha na importação: " + (error.message || error),
      true
    );
  } finally {
    $("importBtn").disabled = false;
  }
});

// ======================================
// INICIALIZAÇÃO
// ======================================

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
  $("videoUrl").type = "text";

  initializeSeasons(null);
  updateTypeFields();

  await loadCatalog();
  await loadTop10();

})();
