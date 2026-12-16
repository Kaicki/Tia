
(function () {
"use strict";

/* =====================================================
   TIAFLIX — SCRIPT PRINCIPAL
   Catálogo JSON + Supabase + Google Drive
===================================================== */

/* ---------- ELEMENTOS ---------- */

var $ = function (id) {
  return document.getElementById(id);
};

var PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4v16l13-8z"/></svg>';

var state = {
  filmes: [],
  series: [],
  todos: [],
  view: "inicio",
  carregado: false
};

var heroTimer = null;
var heroAtual = null;
var buscaTimer = null;

/* ---------- UTILITÁRIOS ---------- */

function simples(valor) {
  return String(valor == null ? "" : valor)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function esc(valor) {
  return String(valor == null ? "" : valor).replace(
    /[&<>"']/g,
    function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[c];
    }
  );
}

function lista(valor) {
  if (Array.isArray(valor)) return valor;

  if (valor && typeof valor === "object") {
    for (var k in valor) {
      if (Array.isArray(valor[k])) {
        return valor[k];
      }
    }
  }

  return [];
}

function pick(obj, chaves) {
  obj = obj || {};

  for (var i = 0; i < chaves.length; i++) {
    var valor = obj[chaves[i]];

    if (valor != null && valor !== "") {
      return valor;
    }
  }

  return "";
}

function driveId(valor) {
  valor = String(valor || "").trim();

  if (!valor) return "";

  var match = valor.match(/[-\w]{25,}/);

  return match ? match[0] : valor;
}

function criarElemento(tag, classe, texto) {
  var el = document.createElement(tag);

  if (classe) el.className = classe;

  if (texto != null) {
    el.textContent = texto;
  }

  return el;
}

function evento(id, tipo, callback) {
  var el = $(id);

  if (el) {
    el.addEventListener(tipo, callback);
  }
}

/* ---------- CATEGORIAS ---------- */

function normalizaCategorias(valor) {
  var resultado = [];

  function adicionar(item) {
    if (item == null) return;

    if (Array.isArray(item)) {
      item.forEach(adicionar);
      return;
    }

    if (typeof item === "object") {
      var nome = pick(item, [
        "nome",
        "titulo",
        "name",
        "title",
        "categoria",
        "genero",
        "genre"
      ]);

      if (nome) adicionar(nome);
      return;
    }

    String(item).split(/[,;/|]/).forEach(function (g) {
      g = g.trim();

      if (!g) return;

      var chave = simples(g);

      var existe = resultado.some(function (x) {
        return simples(x) === chave;
      });

      if (!existe) {
        resultado.push(g);
      }
    });
  }

  adicionar(valor);

  return resultado;
}

function categoriasDo(obj) {
  var campos = [
    "generos",
    "gêneros",
    "genero",
    "gênero",
    "genre",
    "genres",
    "categorias",
    "categoria",
    "category",
    "categories",
    "tags",
    "estilos"
  ];

  var resultado = [];

  campos.forEach(function (campo) {
    if (obj[campo] == null || obj[campo] === "") {
      return;
    }

    normalizaCategorias(obj[campo]).forEach(function (g) {
      var chave = simples(g);

      if (!resultado.some(function (x) {
        return simples(x) === chave;
      })) {
        resultado.push(g);
      }
    });
  });

  return resultado;
}

/* ---------- NORMALIZAÇÃO ---------- */

function normalizarEpisodio(ep, indice) {
  ep = ep || {};

  return {
    titulo: pick(ep, [
      "titulo",
      "title",
      "nome",
      "name"
    ]) || "Episódio " + (indice + 1),

    descricao: pick(ep, [
      "descricao",
      "descrição",
      "sinopse",
      "overview",
      "resumo"
    ]),

    imagem: pick(ep, [
      "imagem",
      "thumbnail",
      "thumb",
      "capa",
      "poster",
      "still"
    ]),

    duracao: pick(ep, [
      "duracao",
      "duração",
      "runtime",
      "tempo"
    ]),

    drive: driveId(pick(ep, [
      "driveId",
      "drive_id",
      "drive",
      "video",
      "link",
      "url"
    ]))
  };
}

function normalizarTemporadas(valor) {
  var temporadas = [];

  if (Array.isArray(valor)) {
    temporadas = valor;
  } else if (valor && typeof valor === "object") {
    temporadas = Object.keys(valor).map(function (chave) {
      var item = valor[chave];

      return Array.isArray(item)
        ? { episodios: item }
        : item;
    });
  }

  return temporadas.map(function (temporada, indice) {
    temporada = temporada || {};

    var episodios = pick(temporada, [
      "episodios",
      "episodes",
      "eps"
    ]);

    return {
      nome: pick(temporada, [
        "nome",
        "titulo",
        "name",
        "temporada"
      ]) || "Temporada " + (
        temporada.numero ||
        temporada.number ||
        temporada.temporada ||
        indice + 1
      ),

      eps: lista(episodios).map(normalizarEpisodio)
    };
  });
}

function norm(obj, tipo, indice) {
  obj = obj || {};

  var titulo = pick(obj, [
    "titulo",
    "title",
    "nome",
    "name"
  ]);

  var item = {
    tipo: tipo,

    id: tipo + "-" + (
      obj.id != null ? obj.id : indice
    ),

    titulo: titulo || "Sem título",

    poster: pick(obj, [
      "poster",
      "capa",
      "imagem",
      "img"
    ]),

    backdrop: pick(obj, [
      "backdrop",
      "banner",
      "fundo"
    ]),

    ano: pick(obj, [
      "ano",
      "year"
    ]),

    sinopse: pick(obj, [
      "sinopse",
      "descricao",
      "descrição",
      "overview",
      "resumo"
    ]),

    elenco: pick(obj, [
      "elenco",
      "cast",
      "atores"
    ]),

    generos: categoriasDo(obj)
  };

  item.backdrop = item.backdrop || item.poster;
  item.poster = item.poster || item.backdrop;

  if (tipo === "filme") {
    item.drive = driveId(pick(obj, [
      "driveId",
      "drive_id",
      "drive",
      "video",
      "link",
      "url"
    ]));
  } else {
    item.temporadas = normalizarTemporadas(
      obj.temporadas || obj.seasons || []
    );
  }

  return item;
}

/* ---------- CARREGAMENTO ---------- */

function carregarJSON(arquivo) {
  return fetch(arquivo + "?v=" + Date.now())
    .then(function (resposta) {
      if (!resposta.ok) {
        throw new Error(
          "Não foi possível carregar " + arquivo
        );
      }

      return resposta.json();
    })
    .catch(function (erro) {
      console.warn("JSON:", arquivo, erro);
      return [];
    });
}

function carregarSupabase() {
  if (!window.tiaflixSupabase) {
    return Promise.resolve(null);
  }

  return window.tiaflixSupabase
    .from("media_catalog")
    .select("type,data,created_at")
    .order("created_at", { ascending: true })
    .then(function (resposta) {
      if (resposta.error) {
        throw resposta.error;
      }

      return resposta.data || [];
    })
    .catch(function (erro) {
      console.warn(
        "Supabase indisponível. Utilizando JSON.",
        erro
      );

      return null;
    });
}

function carregar() {
  return Promise.all([
    carregarJSON("catalogo.json"),
    carregarJSON("catalogoseries.json"),
    carregarSupabase()
  ]).then(function (resultados) {
    var filmesJSON = lista(resultados[0]);
    var seriesJSON = lista(resultados[1]);
    var rows = resultados[2];

    if (Array.isArray(rows)) {
      var filmesDB = rows
        .filter(function (item) {
          return item.type === "movie" && item.data;
        })
        .map(function (item) {
          return item.data;
        });

      var seriesDB = rows
        .filter(function (item) {
          return item.type === "series" && item.data;
        })
        .map(function (item) {
          return item.data;
        });

      if (filmesDB.length) {
        filmesJSON = filmesDB;
      }

      if (seriesDB.length) {
        seriesJSON = seriesDB;
      }
    }

    state.filmes = filmesJSON.map(function (obj, i) {
      return norm(obj, "filme", i);
    });

    state.series = seriesJSON.map(function (obj, i) {
      return norm(obj, "serie", i);
    });

    state.todos = state.filmes.concat(state.series);

    state.carregado = true;

    console.log(
      "TIAFLIX carregado:",
      state.filmes.length,
      "filmes e",
      state.series.length,
      "séries."
    );
  });
}

/* ---------- MINHA LISTA ---------- */

function favs() {
  try {
    var dados = JSON.parse(
      localStorage.getItem("tiaflix_lista") || "[]"
    );

    return Array.isArray(dados) ? dados : [];
  } catch (erro) {
    return [];
  }
}

function salvaFavs(dados) {
  try {
    localStorage.setItem(
      "tiaflix_lista",
      JSON.stringify(dados)
    );
  } catch (erro) {
    console.warn("Não foi possível salvar a lista.", erro);
  }
}

function naLista(titulo) {
  return favs().indexOf(titulo.id) > -1;
}

function alternaLista(titulo) {
  var dados = favs();
  var indice = dados.indexOf(titulo.id);

  if (indice > -1) {
    dados.splice(indice, 1);
  } else {
    dados.push(titulo.id);
  }

  salvaFavs(dados);
}

/* ---------- CARTAZES ---------- */

function cartaz(titulo) {
  var botao = document.createElement("button");

  botao.type = "button";
  botao.className = "cartaz" + (
    titulo.poster ? " tem" : ""
  );

  if (titulo.poster) {
    botao.style.backgroundImage =
      "url('" +
      String(titulo.poster).replace(/'/g, "%27") +
      "')";
  }

  botao.innerHTML =
    "<span>" + esc(titulo.titulo) + "</span>";

  botao.setAttribute(
    "aria-label",
    titulo.titulo || "Abrir título"
  );

  botao.addEventListener("click", function (evento) {
    evento.preventDefault();
    evento.stopPropagation();

    fecharBusca();
    abrirDetalhe(titulo);
  });

  return botao;
}

function fileira(nome, itens) {
  if (!itens || !itens.length) return null;

  var secao = document.createElement("section");
  secao.className = "fileira";

  var titulo = document.createElement("h2");
  titulo.textContent = nome;

  var trilho = document.createElement("div");
  trilho.className = "trilho";

  itens.forEach(function (item) {
    trilho.appendChild(cartaz(item));
  });

  secao.appendChild(titulo);
  secao.appendChild(trilho);

  return secao;
}

function add(pai, elemento) {
  if (pai && elemento) {
    pai.appendChild(elemento);
  }
}

function embaralha(array) {
  var resultado = array.slice();

  for (var i = resultado.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));

    var temp = resultado[i];
    resultado[i] = resultado[j];
    resultado[j] = temp;
  }

  return resultado;
}

/* ---------- DESTAQUE ---------- */

function sorteiaHero() {
  var pool = state.todos.filter(function (titulo) {
    return titulo.backdrop && titulo.id !== heroAtual;
  });

  if (!pool.length) {
    pool = state.todos.filter(function (titulo) {
      return titulo.backdrop;
    });
  }

  if (!pool.length) return null;

  return pool[
    Math.floor(Math.random() * pool.length)
  ];
}

function pintaHero(titulo) {
  var hero = $("hero");

  if (!hero) return;

  if (!titulo) {
    hero.innerHTML = "";
    hero.style.backgroundImage = "";
    return;
  }

  heroAtual = titulo.id;

  hero.style.backgroundImage =
    "url('" +
    String(titulo.backdrop).replace(/'/g, "%27") +
    "')";

  hero.innerHTML =
    '<div class="hero-in">' +
      "<h1>" + esc(titulo.titulo) + "</h1>" +
      "<p>" + esc(titulo.sinopse || "") + "</p>" +
      '<div class="btns">' +
        '<button class="btn br" id="hPlay">' +
          PLAY + "Assistir" +
        "</button>" +
        '<button class="btn cz" id="hInfo">' +
          "Mais info" +
        "</button>" +
      "</div>" +
    "</div>";

  evento("hPlay", "click", function () {
    tocar(titulo);
  });

  evento("hInfo", "click", function () {
    abrirDetalhe(titulo);
  });
}

function destaque() {
  clearInterval(heroTimer);

  pintaHero(sorteiaHero());

  heroTimer = setInterval(function () {
    var player = $("player");
    var detalhe = $("detalhe");
    var buscaEl = $("busca");

    if (
      state.view !== "inicio" ||
      (player && !player.hidden) ||
      (detalhe && !detalhe.hidden) ||
      (buscaEl && !buscaEl.hidden)
    ) {
      return;
    }

    pintaHero(sorteiaHero());
  }, 8000);
}

/* ---------- RENDERIZAÇÃO ---------- */

function render() {
  var conteudo = $("conteudo");
  var hero = $("hero");

  if (!conteudo || !hero) return;

  conteudo.innerHTML = "";

  var view = state.view;

  hero.hidden = view !== "inicio";

  if (view === "inicio") {
    destaque();

    add(
      conteudo,
      fileira(
        "Em alta agora",
        embaralha(state.todos).slice(0, 20)
      )
    );

    add(
      conteudo,
      fileira("Filmes", state.filmes)
    );

    add(
      conteudo,
      fileira("Séries", state.series)
    );

    var generos = {};

    state.todos.forEach(function (titulo) {
      titulo.generos.forEach(function (genero) {
        if (!generos[genero]) {
          generos[genero] = [];
        }

        generos[genero].push(titulo);
      });
    });

    Object.keys(generos).sort().forEach(function (genero) {
      if (generos[genero].length > 2) {
        add(
          conteudo,
          fileira(genero, generos[genero])
        );
      }
    });

    if (!state.todos.length) {
      conteudo.innerHTML =
        '<p class="vazio">' +
        "Nenhum título encontrado. " +
        "Confira os arquivos JSON ou a conexão com Supabase." +
        "</p>";
    }
  } else {
    clearInterval(heroTimer);

    var base = [];

    if (view === "filmes") {
      base = state.filmes;
    } else if (view === "series") {
      base = state.series;
    } else if (view === "lista") {
      base = state.todos.filter(naLista);
    }

    var nomes = {
      filmes: "Filmes",
      series: "Séries",
      lista: "Minha lista"
    };

    var tituloPagina = document.createElement("h1");
    tituloPagina.className = "titulo-pagina";
    tituloPagina.textContent = nomes[view] || "Catálogo";

    conteudo.appendChild(tituloPagina);

    if (!base.length) {
      var vazio = document.createElement("p");
      vazio.className = "vazio";

      vazio.textContent =
        view === "lista"
          ? "Adicione filmes e séries à sua lista para encontrá-los aqui."
          : "Nenhum título disponível.";

      conteudo.appendChild(vazio);
    } else {
      var grade = document.createElement("div");
      grade.className = "grade";

      base.forEach(function (titulo) {
        grade.appendChild(cartaz(titulo));
      });

      conteudo.appendChild(grade);
    }
  }

  window.scrollTo(0, 0);
}

/* ---------- BUSCA ---------- */

function fecharBusca() {
  var elemento = $("busca");

  if (elemento) {
    elemento.hidden = true;
  }

  if ($("q")) {
    $("q").value = "";
  }

  if ($("resultados")) {
    $("resultados").innerHTML = "";
  }

  clearInterval(heroTimer);

  if (state.view === "inicio") {
    destaque();
  }
}

function abrirBusca() {
  fechaDetalhe();

  var elemento = $("busca");

  if (!elemento) return;

  elemento.hidden = false;

  if ($("q")) {
    $("q").value = "";
    $("q").focus();
  }

  if ($("resultados")) {
    $("resultados").innerHTML = "";
  }

  clearInterval(heroTimer);
}

function busca(valor) {
  var alvo = $("resultados");

  if (!alvo) return;

  alvo.innerHTML = "";

  var consulta = simples(valor);

  if (!consulta) return;

  var palavras = consulta.split(/\s+/);

  var resultados = state.todos.filter(function (titulo) {
    var texto = simples(
      titulo.titulo + " " +
      titulo.generos.join(" ") + " " +
      titulo.ano + " " +
      titulo.sinopse
    );

    return palavras.every(function (palavra) {
      return texto.indexOf(palavra) > -1;
    });
  });

  if (!resultados.length) {
    var vazio = document.createElement("p");
    vazio.className = "vazio";
    vazio.style.gridColumn = "1/-1";
    vazio.textContent =
      'Nenhum resultado para "' + valor + '".';

    alvo.appendChild(vazio);
    return;
  }

  resultados.forEach(function (titulo) {
    alvo.appendChild(cartaz(titulo));
  });
}

/* ---------- SEMELHANTES ---------- */

function pontuacaoSemelhanca(origem, candidato) {
  var origemGeneros = origem.generos.map(simples);
  var candidatoGeneros = candidato.generos.map(simples);

  var comuns = origemGeneros.filter(function (genero) {
    return genero && candidatoGeneros.indexOf(genero) > -1;
  });

  var unicos = comuns.filter(function (genero, indice) {
    return comuns.indexOf(genero) === indice;
  });

  if (!unicos.length) return 0;

  var pontos = unicos.length * 10;

  if (origem.tipo === candidato.tipo) {
    pontos += 2;
  }

  return pontos;
}

function obterSemelhantes(origem) {
  return state.todos
    .filter(function (candidato) {
      return candidato.id !== origem.id;
    })
    .map(function (candidato) {
      return {
        titulo: candidato,
        pontos: pontuacaoSemelhanca(
          origem,
          candidato
        )
      };
    })
    .filter(function (item) {
      return item.pontos > 0;
    })
    .sort(function (a, b) {
      return b.pontos - a.pontos;
    })
    .map(function (item) {
      return item.titulo;
    });
}

/* ---------- DETALHES ---------- */

function abrirDetalhe(titulo) {
  var detalhe = $("detalhe");

  if (!detalhe) return;

  fecharBusca();

  var serie = titulo.tipo === "serie";

  var temporadas = Array.isArray(titulo.temporadas)
    ? titulo.temporadas
    : [];

  var meta = [];

  if (titulo.ano) {
    meta.push("<span>" + esc(titulo.ano) + "</span>");
  }

  if (serie) {
    meta.push(
      "<span>" +
      temporadas.length +
      " temporada" +
      (temporadas.length === 1 ? "" : "s") +
      "</span>"
    );
  }

  if (titulo.generos.length) {
    meta.push(
      "<span>" +
      esc(titulo.generos.join(", ")) +
      "</span>"
    );
  }

  detalhe.innerHTML =
    '<div class="det-capa" style="background-image:url(\'' +
      String(titulo.backdrop || "").replace(/'/g, "%27") +
    "')\">" +

      '<button class="fecha" id="dFecha" aria-label="Fechar">' +
        '<svg viewBox="0 0 24 24">' +
          '<path d="M6 6l12 12M18 6 6 18" stroke="#fff" stroke-width="2.4" fill="none"/>' +
        "</svg>" +
      "</button>" +

      '<button class="play-grande" id="dPlayG" aria-label="Assistir">' +
        PLAY +
      "</button>" +

    "</div>" +

    '<div class="det-corpo">' +

      '<div class="selo">' +
        (serie ? "SÉRIE" : "FILME") +
      "</div>" +

      "<h1>" + esc(titulo.titulo) + "</h1>" +

      '<div class="meta">' +
        meta.join("") +
      "</div>" +

      '<button class="btn br full" id="dPlay">' +
        PLAY + "Assistir" +
      "</button>" +

      '<p class="sinopse">' +
        esc(titulo.sinopse || "Sem descrição disponível.") +
      "</p>" +

      (
        titulo.elenco
          ? '<p class="elenco"><b>Elenco:</b> ' +
            esc([].concat(titulo.elenco).join(", ")) +
            "</p>"
          : ""
      ) +

      '<div class="fileira-acoes">' +

        '<button id="dLista"></button>' +

        '<button id="dShare">' +
          '<svg viewBox="0 0 24 24">' +
            '<path d="M18 16a3 3 0 0 0-2.2 1l-7-3.5a3 3 0 0 0 0-1l7-3.5A3 3 0 1 0 15 7l-7 3.5a3 3 0 1 0 0 3l7 3.5a3 3 0 1 0 3-1z"/>' +
          "</svg>" +
          "Compartilhar" +
        "</button>" +

      "</div>" +

      '<div class="abas">' +

        '<button class="on" id="aMain">' +
          (serie ? "Episódios" : "Semelhantes") +
        "</button>" +

        (
          serie
            ? '<button id="aSim">Semelhantes</button>'
            : ""
        ) +

      "</div>" +

      '<div id="dLista2"></div>' +

    "</div>";

  detalhe.hidden = false;
  detalhe.scrollTop = 0;

  document.body.style.overflow = "hidden";

  /* MINHA LISTA */

  function pintaLista() {
    var botao = $("dLista");

    if (!botao) return;

    var ativo = naLista(titulo);

    botao.className = ativo ? "on" : "";

    botao.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="' +
      (
        ativo
          ? "M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"
          : "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"
      ) +
      '"/></svg>Minha lista';
  }

  /* SEMELHANTES */

  function semelhantes() {
    var alvo = $("dLista2");

    if (!alvo) return;

    alvo.innerHTML = "";

    var relacionados = obterSemelhantes(titulo);

    if (!relacionados.length) {
      alvo.innerHTML =
        '<p class="vazio">' +
        "Ainda não encontramos títulos semelhantes." +
        "</p>";

      return;
    }

    var grade = document.createElement("div");
    grade.className = "grade";
    grade.style.padding = "12px 0";

    relacionados.slice(0, 15).forEach(function (item) {
      grade.appendChild(cartaz(item));
    });

    alvo.appendChild(grade);
  }

  /* EPISÓDIOS */

  function episodios() {
    var alvo = $("dLista2");

    if (!alvo) return;

    alvo.innerHTML = "";

    if (!temporadas.length) {
      alvo.innerHTML =
        '<p class="vazio">Nenhuma temporada cadastrada.</p>';

      return;
    }

    var topo = criarElemento("div", "episodios-topo");

    var legenda = criarElemento(
      "span",
      "episodios-legenda",
      "Temporadas e episódios"
    );

    var seletor = document.createElement("select");
    seletor.className = "temp";
    seletor.setAttribute(
      "aria-label",
      "Selecionar temporada"
    );

    temporadas.forEach(function (temporada, indice) {
      var opcao = document.createElement("option");

      opcao.value = String(indice);
      opcao.textContent = temporada.nome;

      seletor.appendChild(opcao);
    });

    topo.appendChild(legenda);
    topo.appendChild(seletor);

    var resumo = criarElemento(
      "div",
      "temporada-resumo"
    );

    var caixa = criarElemento(
      "div",
      "episodios-lista"
    );

    alvo.appendChild(topo);
    alvo.appendChild(resumo);
    alvo.appendChild(caixa);

    function mostrarTemporada() {
      caixa.innerHTML = "";

      var temporada = temporadas[
        Number(seletor.value)
      ];

      if (!temporada || !temporada.eps.length) {
        resumo.textContent = "0 episódios";

        caixa.innerHTML =
          '<p class="vazio">' +
          "Nenhum episódio nesta temporada." +
          "</p>";

        return;
      }

      resumo.textContent =
        temporada.eps.length +
        (
          temporada.eps.length === 1
            ? " episódio"
            : " episódios"
        );

      temporada.eps.forEach(function (episodio, indice) {
        var card = document.createElement("button");

        card.type = "button";
        card.className = "ep-card";

        var thumb = criarElemento("div", "ep-thumb");

        var imagem = document.createElement("img");

        imagem.loading = "lazy";
        imagem.alt = episodio.titulo;
        imagem.src =
          episodio.imagem ||
          titulo.poster ||
          titulo.backdrop ||
          "";

        imagem.onerror = function () {
          this.style.display = "none";
          thumb.classList.add("sem-thumb");
        };

        thumb.appendChild(imagem);

        var conteudo = criarElemento("div", "ep-conteudo");

        var numero = criarElemento(
          "span",
          "ep-numero",
          "EPISÓDIO " + String(indice + 1).padStart(2, "0")
        );

        var nome = criarElemento(
          "strong",
          "ep-titulo",
          episodio.titulo
        );

        conteudo.appendChild(numero);
        conteudo.appendChild(nome);

        if (episodio.descricao) {
          conteudo.appendChild(
            criarElemento(
              "span",
              "ep-descricao",
              episodio.descricao
            )
          );
        }

        if (episodio.duracao) {
          conteudo.appendChild(
            criarElemento(
              "span",
              "ep-duracao",
              episodio.duracao
            )
          );
        }

        var play = criarElemento("span", "ep-play");
        play.innerHTML = PLAY;

        card.appendChild(thumb);
        card.appendChild(conteudo);
        card.appendChild(play);

        card.addEventListener("click", function () {
          tocar(titulo, episodio);
        });

        caixa.appendChild(card);
      });
    }

    seletor.addEventListener(
      "change",
      mostrarTemporada
    );

    mostrarTemporada();
  }

  /* EVENTOS */

  pintaLista();

  if (serie) {
    episodios();
  } else {
    semelhantes();
  }

  evento("dFecha", "click", fechaDetalhe);

  evento("dPlay", "click", function () {
    tocar(titulo);
  });

  evento("dPlayG", "click", function () {
    tocar(titulo);
  });

  evento("dLista", "click", function () {
    alternaLista(titulo);
    pintaLista();

    if (state.view === "lista") {
      render();
    }
  });

  evento("dShare", "click", function () {
    compartilhar(titulo);
  });

  if (serie) {
    evento("aMain", "click", function () {
      $("aMain").className = "on";
      $("aSim").className = "";
      episodios();
    });

    evento("aSim", "click", function () {
      $("aSim").className = "on";
      $("aMain").className = "";
      semelhantes();
    });
  }
}

function fechaDetalhe() {
  var detalhe = $("detalhe");

  if (detalhe) {
    detalhe.hidden = true;
  }

  document.body.style.overflow = "";

  if (state.view === "inicio") {
    destaque();
  }
}

/* ---------- COMPARTILHAMENTO ---------- */

function compartilhar(titulo) {
  var url = location.href.split("#")[0] +
    "#titulo=" +
    encodeURIComponent(titulo.id);

  if (navigator.share) {
    navigator.share({
      title: titulo.titulo,
      text: "Confira " + titulo.titulo + " no TIAFLIX.",
      url: url
    }).catch(function () {});

    return;
  }

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url)
      .then(function () {
        alert("Link copiado!");
      })
      .catch(function () {
        alert("Não foi possível copiar o link.");
      });

    return;
  }

  prompt("Copie o link:", url);
}

/* ---------- PLAYER GOOGLE DRIVE ---------- */

function obterEpisodioInicial(titulo) {
  var temporadas = titulo.temporadas || [];

  for (var i = 0; i < temporadas.length; i++) {
    var eps = temporadas[i].eps || [];

    for (var j = 0; j < eps.length; j++) {
      if (eps[j].drive) {
        return eps[j];
      }
    }
  }

  return null;
}

function tocar(titulo, episodio) {
  var id = "";

  if (episodio) {
    id = episodio.drive;
  } else if (titulo.tipo === "serie") {
    var primeiro = obterEpisodioInicial(titulo);

    if (primeiro) {
      episodio = primeiro;
      id = primeiro.drive;
    }
  } else {
    id = titulo.drive;
  }

  if (!id) {
    alert(
      "Este título ainda não tem um vídeo cadastrado."
    );

    return;
  }

  var player = $("player");
  var wrap = $("videoWrap");
  var nome = $("playerTitulo");

  if (!player || !wrap) return;

  if (nome) {
    nome.textContent =
      titulo.titulo +
      (
        episodio
          ? " — " + episodio.titulo
          : ""
      );
  }

  wrap.innerHTML =
    '<iframe ' +
      'src="https://drive.google.com/file/d/' +
      encodeURIComponent(id) +
      '/preview" ' +
      'allow="autoplay; fullscreen; picture-in-picture" ' +
      'allowfullscreen ' +
      'referrerpolicy="strict-origin-when-cross-origin" ' +
      'title="Player TIAFLIX">' +
    "</iframe>";

  fecharBusca();
  fechaDetalhe();

  player.hidden = false;

  document.body.style.overflow = "hidden";
  clearInterval(heroTimer);
}

function fecharPlayer() {
  var player = $("player");
  var wrap = $("videoWrap");

  if (player) {
    player.hidden = true;
  }

  if (wrap) {
    wrap.innerHTML = "";
  }

  document.body.style.overflow = "";

  if (state.view === "inicio") {
    destaque();
  }
}

evento("voltar", "click", fecharPlayer);

evento("telaCheia", "click", function () {
  var wrap = $("videoWrap");
  var iframe = wrap && wrap.firstElementChild;

  if (!iframe) return;

  if (iframe.requestFullscreen) {
    iframe.requestFullscreen().catch(function () {});
  }
});

/* ---------- NAVEGAÇÃO ---------- */

function mudarView(view) {
  if (
    ["inicio", "filmes", "series", "lista"].indexOf(view) < 0
  ) {
    return;
  }

  state.view = view;

  document.querySelectorAll("#nav button").forEach(
    function (botao) {
      botao.classList.toggle(
        "ativo",
        botao.dataset.view === view
      );
    }
  );

  fecharBusca();
  fechaDetalhe();

  render();
}

document.querySelectorAll("#nav button").forEach(
  function (botao) {
    botao.addEventListener("click", function () {
      mudarView(botao.dataset.view);
    });
  }
);

evento("logo", "click", function (e) {
  e.preventDefault();
  mudarView("inicio");
});

/* ---------- EVENTOS DA BUSCA ---------- */

evento("btnBusca", "click", abrirBusca);

evento("fechaBusca", "click", fecharBusca);

evento("q", "input", function () {
  var valor = this.value;

  clearTimeout(buscaTimer);

  buscaTimer = setTimeout(function () {
    busca(valor);
  }, 150);
});

/* ---------- TECLADO ---------- */

document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;

  var player = $("player");
  var buscaEl = $("busca");
  var detalhe = $("detalhe");

  if (player && !player.hidden) {
    fecharPlayer();
  } else if (buscaEl && !buscaEl.hidden) {
    fecharBusca();
  } else if (detalhe && !detalhe.hidden) {
    fechaDetalhe();
  }
});

/* ---------- INICIALIZAÇÃO ---------- */

function iniciar() {
  carregar()
    .then(function () {
      render();
    })
    .catch(function (erro) {
      console.error(
        "Erro ao iniciar o TIAFLIX:",
        erro
      );

      var conteudo = $("conteudo");

      if (conteudo) {
        conteudo.innerHTML =
          '<p class="vazio">' +
          "Não foi possível carregar o catálogo. " +
          "Verifique sua conexão e tente novamente." +
          "</p>";
      }
    });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", iniciar);
} else {
  iniciar();
}

})();
