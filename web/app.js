// Utilitário do Tulão — frontend (vanilla JS, sem build step)
// Fala com o backend Python via window.pywebview.api.*
// Visual: style.css (padrão do APP TEMPO). Movimento: animacoes.js (window.Anima).

(function () {
  "use strict";

  const A = window.Anima;

  const estado = {
    gif: { caminho: null, saida: null },
    audio: { caminho: null },
    entrega: { arquivos: [], pasta: null },
    youtube: { info: null },
    social: { info: null },
    pinterest: { titulo: null, imagens: [] },
    fontes: { arquivos: [] }, // [{caminho, nome, peso, subfamilia}]
    renomear: {
      pasta: null,
      arquivos: [],
      filtro: "",
      subAba: "montar",
      blocks: [{ tipo: "Nome atual" }],
      retirar: { buscar: "", case: false },
      substituir: { buscar: "", trocar: "", case: false },
      manterExt: true,
      drag: null,
    },
  };

  // --------------------------------------------------------------- utils

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }
  function el(tag, props, children) {
    const n = document.createElement(tag);
    if (props) for (const k in props) {
      if (k === "class") n.className = props[k];
      else if (k === "text") n.textContent = props[k];
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), props[k]);
      else n.setAttribute(k, props[k]);
    }
    (children || []).forEach(c => n.appendChild(c));
    return n;
  }

  const ICONES = {
    pasta: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l2.3 2.5h7.5A2.5 2.5 0 0 1 21 10v6.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 16.5z"/>',
    arquivo: '<path d="M14 3H7.5A2.5 2.5 0 0 0 5 5.5v13A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V8z"/><path d="M14 3v5h5"/>',
    soltos: '<path d="M6 12h.01M12 12h.01M18 12h.01"/>',
    video: '<path d="M8 5.5v13l10.5-6.5z"/>',
    foto: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9.5" r="1.2"/><path d="M5 17l4.5-4 3 2.5L16 12l4 4"/>',
    mais: '<path d="M12 5v14M5 12h14"/>',
    fechar: '<path d="M7 7l10 10M17 7L7 17"/>',
    seta: '<path d="M6 9.5l6 6 6-6"/>',
  };
  function icone(nome, tam) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const at = { width: tam || 16, height: tam || 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" };
    for (const k in at) s.setAttribute(k, at[k]);
    s.innerHTML = ICONES[nome];
    return s;
  }

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("mostrando");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("mostrando"), 2600);
  }

  function status(sel, msg, tipo) {
    const n = $(sel);
    n.textContent = "";
    n.className = "status" + (tipo ? " " + tipo : "");
    if (tipo === "ok" && msg) {
      const bola = el("span", { class: "feito-bola" });
      bola.innerHTML = A.TIQUE;
      n.appendChild(bola);
      n.appendChild(el("span", { text: msg }));
      if (A.pode()) A.anima(bola, [{ transform: "scale(0)" }, { transform: "scale(1)" }], 320, { easing: "cubic-bezier(.25, 1.45, .45, 1)" });
      A.desenha(bola, 160);
    } else n.textContent = msg || "";
  }

  // Barra de progresso: aparece enquanto trabalha e some no fim
  function barra(sel, pct) {
    const b = $(sel);
    b.parentElement.classList.toggle("ativo", pct > 0);
    b.style.width = pct + "%";
  }

  // Troca o conteúdo de uma prévia pelo "carregando"; devolve como desfazer
  function carregando(sel, itens) {
    const caixa = $(sel), antes = Array.from(caixa.childNodes);
    caixa.textContent = "";
    if (itens) for (let i = 0; i < itens; i++) caixa.appendChild(el("i"));
    else caixa.appendChild(el("div", { class: "an-sk", role: "status", "aria-label": "Carregando" }, [el("i"), el("i"), el("i"), el("i")]));
    return () => { caixa.textContent = ""; antes.forEach(n => caixa.appendChild(n)); };
  }

  function api() {
    if (!window.pywebview || !window.pywebview.api) throw new Error("Backend ainda não carregou.");
    return window.pywebview.api;
  }

  async function chamar(metodo, ...args) {
    const r = await api()[metodo](...args);
    if (r && typeof r === "object" && "erro" in r) throw new Error(r.erro);
    return r;
  }

  const ouvintes = {};
  window.tulao = {
    emit(evento, dados) { (ouvintes[evento] || []).forEach(fn => { try { fn(dados); } catch (e) { console.error(e); } }); },
    on(evento, fn) { (ouvintes[evento] = ouvintes[evento] || []).push(fn); },
  };

  // --------------------------------------------------------- componente: Dropdown

  const dropdownsAbertos = [];

  function criarDropdown(container, opts) {
    // opts: { value, options:[string], onSelect(v), width }
    let value = opts.value;
    let options = opts.options || [];
    const raiz = el("div", { class: "dd" + (opts.compacto ? " compacto" : "") });
    if (opts.width) raiz.style.maxWidth = opts.width + "px";
    const btn = el("button", { type: "button", class: "dd-btn" });
    const span = el("span", { class: "valor-dd", text: value || "" });
    btn.appendChild(span); btn.appendChild(el("span", { class: "chev" }, [icone("seta", 14)]));
    const painel = el("div", { class: "dd-painel" });
    raiz.appendChild(btn); raiz.appendChild(painel);
    container.innerHTML = "";
    container.appendChild(raiz);

    function fechar() { A.fechaMenu(raiz, painel); }
    fechar.raiz = raiz;
    function fecharOutros() { dropdownsAbertos.forEach(f => { if (f !== fechar) f(); }); }

    function render() {
      span.textContent = value || "";
      painel.innerHTML = "";
      options.forEach(label => {
        const opt = el("div", {
          class: "dd-opt" + (label === value ? " selecionada" : ""), text: label,
          onclick: () => { value = label; fechar(); render(); if (opts.onSelect) opts.onSelect(label); },
        });
        painel.appendChild(opt);
      });
    }

    btn.addEventListener("click", e => {
      e.stopPropagation();
      const abrindo = !raiz.classList.contains("aberto");
      fecharOutros();
      if (abrindo) A.abreMenu(raiz, painel); else fechar();
    });

    // os menus dos blocos do Renomear são recriados: solta os que já saíram da tela
    for (let i = dropdownsAbertos.length; i--;) if (!dropdownsAbertos[i].raiz.isConnected) dropdownsAbertos.splice(i, 1);
    dropdownsAbertos.push(fechar);
    render();

    return {
      setValue(v) { value = v; render(); },
      setOptions(opts2, novoValor) { options = opts2; if (novoValor !== undefined) value = novoValor; render(); },
      getValue() { return value; },
    };
  }

  document.addEventListener("click", () => dropdownsAbertos.forEach(f => f()));

  // ----------------------------------------------------------- componente: Slider

  function criarSlider(container, opts) {
    // opts: { min, max, value, suffix, onChange }
    const linha = el("div", { class: "slider-linha" });
    const input = el("input", { type: "range", class: "tulao-slider", min: opts.min, max: opts.max });
    input.value = opts.value;
    const valor = el("span", { class: "valor", text: opts.value + (opts.suffix || "") });
    const pinta = () => input.style.setProperty("--p", (input.value - opts.min) / (opts.max - opts.min) * 100 + "%");
    pinta();
    input.addEventListener("input", () => {
      pinta();
      valor.textContent = input.value + (opts.suffix || "");
      if (opts.onChange) opts.onChange(Number(input.value));
    });
    linha.appendChild(input); linha.appendChild(valor);
    container.innerHTML = "";
    container.appendChild(linha);
    return {
      getValue() { return Number(input.value); },
      setValue(v) { input.value = v; pinta(); valor.textContent = v + (opts.suffix || ""); },
    };
  }

  // --------------------------------------------------------------- navegação

  function irParaAba(aba) {
    const nova = $(`.aba-btn[data-aba="${aba}"]`), velha = $(".aba-btn.ativa");
    if (!nova || nova === velha) return;
    $all(".aba-btn").forEach(b => b.classList.toggle("ativa", b === nova));
    $all(".pagina").forEach(p => p.classList.toggle("ativa", p.id === "pagina-" + aba));
    $(".main").scrollTop = 0;
    A.marca($("#nav"), velha, nova);
    A.tela($("#pagina-" + aba));
  }

  // Segmentado (Renomear, Código, Limpeza): a marca corre e a caixa troca de conteúdo
  function escolherSub(btn, velhaCaixa, novaCaixa, troca) {
    const grupo = btn.parentElement, velho = $(".subaba-btn.ativa", grupo);
    if (velho === btn) return;
    $all(".subaba-btn", grupo).forEach(b => b.classList.toggle("ativa", b === btn));
    A.marca(grupo, velho, btn);
    A.trocaCaixa(velhaCaixa, novaCaixa, troca);
  }

  $all(".aba-btn").forEach(btn => {
    btn.addEventListener("click", () => irParaAba(btn.dataset.aba));
  });

  // Evita que soltar um arquivo fora de uma dropzone faça a janela "navegar"
  // pro arquivo (comportamento padrão do WebKit).
  document.addEventListener("dragover", e => e.preventDefault());
  document.addEventListener("drop", e => e.preventDefault());

  // --------------------------------------------------------------- dropzone genérica

  // O WebKit não entrega o caminho real de um arquivo arrastado da Finder
  // (por segurança — nenhum navegador entrega). Em vez de insistir nisso,
  // o arrastar vira um atalho pro mesmo seletor de arquivo do clique: você
  // ainda pode simplesmente soltar o arquivo aqui, só que por baixo dos
  // panos ele abre o seletor (geralmente já na pasta certa) em vez de usar
  // o arquivo arrastado diretamente.
  function ligarDropzone(zonaSel, aoEscolher) {
    const zona = $(zonaSel);
    zona.addEventListener("click", async () => {
      const caminho = await chamar("escolher_arquivo", null, false);
      if (caminho) aoEscolher(caminho);
    });
    zona.addEventListener("dragover", e => { e.preventDefault(); zona.classList.add("arrastando"); });
    zona.addEventListener("dragleave", () => zona.classList.remove("arrastando"));
    zona.addEventListener("drop", async e => {
      e.preventDefault();
      zona.classList.remove("arrastando");
      const caminho = await chamar("escolher_arquivo", null, false);
      if (caminho) aoEscolher(caminho);
    });
  }

  // ================================================================= GIF

  const ddGifDither = criarDropdown($("#gif-dither-dd"), {
    value: "Bayer (leve, recomendado)",
    options: ["Bayer (leve, recomendado)", "Sem dithering (mais leve)", "Floyd-Steinberg (pesado)", "Sierra (qualidade máxima)"],
    onSelect: atualizarDetalheGif,
  });
  const slGifFps = criarSlider($("#gif-fps-slider"), { min: 10, max: 24, value: 15, onChange: atualizarDetalheGif });
  const slGifOtim = criarSlider($("#gif-otim-slider"), { min: 0, max: 100, value: 50, suffix: "%", onChange: atualizarDetalheGif });
  const slGifCores = criarSlider($("#gif-cores-slider"), { min: 32, max: 256, value: 256, onChange: atualizarDetalheGif });

  function labelDitherCurto(v) {
    if (v.startsWith("Bayer")) return "Bayer (leve)";
    if (v.startsWith("Sem")) return "sem dithering";
    if (v.startsWith("Floyd")) return "Floyd-Steinberg";
    return "Sierra";
  }

  function atualizarDetalheGif() {
    $("#gif-detalhe").textContent =
      `${slGifFps.getValue()} fps · ${slGifCores.getValue()} cores · ${labelDitherCurto(ddGifDither.getValue())}`;
  }
  atualizarDetalheGif();

  ligarDropzone("#gif-dropzone", caminho => {
    estado.gif.caminho = caminho;
    $("#gif-dropzone-txt").textContent = caminho.split("/").pop() + "\n(arraste outro para trocar)";
    $("#gif-caixa").innerHTML = "";
    $("#gif-caixa").textContent = "Clique em Converter pra ver a prévia aqui";
    $("#gif-tamanho").textContent = "Tamanho estimado: —";
    $("#gif-abrir-pasta").style.display = "none";
    status("#gif-status", "Pronto.");
  });

  $("#gif-original").addEventListener("click", () => {
    $("#gif-largura").value = ""; $("#gif-altura").value = "";
  });

  $("#gif-escolher-pasta").addEventListener("click", async () => {
    const p = await chamar("escolher_pasta");
    if (p) { estado.gif.pasta = p; $("#gif-pasta-txt").textContent = p; }
  });

  $("#gif-converter").addEventListener("click", async () => {
    if (!estado.gif.caminho) return toast("Escolha um vídeo primeiro.");
    const btn = $("#gif-converter");
    btn.disabled = true;
    barra("#gif-barra", 30);
    status("#gif-status", "Convertendo… pode levar alguns segundos.");
    const voltar = carregando("#gif-caixa");
    try {
      const opcoes = {
        fps: slGifFps.getValue(), otimizacao: slGifOtim.getValue(), cores: slGifCores.getValue(),
        dither: ddGifDither.getValue(),
        largura: $("#gif-largura").value ? parseInt($("#gif-largura").value) : null,
        altura: $("#gif-altura").value ? parseInt($("#gif-altura").value) : null,
        pasta: estado.gif.pasta || null,
      };
      const r = await chamar("gif_converter", estado.gif.caminho, opcoes);
      barra("#gif-barra", 100);
      status("#gif-status", "Pronto!", "ok");
      const img = el("img", {});
      img.src = "file://" + r.caminho + "?t=" + Date.now();
      $("#gif-caixa").innerHTML = ""; $("#gif-caixa").appendChild(img);
      if (A.pode()) A.anima(img, [{ opacity: 0, transform: "scale(.94)" }, { opacity: 1, transform: "none" }], 460);
      A.feito(btn, "Pronto");
      $("#gif-tamanho").textContent = "Tamanho: " + r.tamanho_fmt;
      $("#gif-abrir-pasta").style.display = "";
      estado.gif.saida = r.caminho;
    } catch (e) {
      voltar();
      status("#gif-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
      setTimeout(() => { barra("#gif-barra", 0); }, 600);
    }
  });

  $("#gif-abrir-pasta").addEventListener("click", () => {
    if (estado.gif.saida) chamar("abrir_pasta_no_finder", estado.gif.saida);
  });

  // ================================================================ ÁUDIO

  const ddAudioFormato = criarDropdown($("#audio-formato-dd"), { value: "MP3", options: ["MP3"] });
  const ddAudioTaxa = criarDropdown($("#audio-taxa-dd"), {
    value: "Original", options: ["Original", "22050 Hz", "32000 Hz", "44100 Hz", "48000 Hz"],
  });
  const slAudioBitrate = criarSlider($("#audio-bitrate-slider"), { min: 64, max: 320, value: 192, suffix: " kbps" });

  chamar("audio_formatos").then(lista => {
    if (lista && lista.length) ddAudioFormato.setOptions(lista, lista.includes("MP3") ? "MP3" : lista[0]);
  }).catch(() => {});

  ligarDropzone("#audio-dropzone", caminho => {
    estado.audio.caminho = caminho;
    $("#audio-dropzone-txt").textContent = caminho.split("/").pop() + "\n(arraste outro para trocar)";
    status("#audio-status", "Pronto.");
  });

  $("#audio-escolher-pasta").addEventListener("click", async () => {
    const p = await chamar("escolher_pasta");
    if (p) { estado.audio.pasta = p; $("#audio-pasta-txt").textContent = p; }
  });

  $("#audio-converter").addEventListener("click", async () => {
    if (!estado.audio.caminho) return toast("Escolha um áudio primeiro.");
    const btn = $("#audio-converter");
    btn.disabled = true;
    barra("#audio-barra", 40);
    status("#audio-status", "Convertendo…");
    try {
      const opcoes = {
        formato: ddAudioFormato.getValue(), bitrate: slAudioBitrate.getValue(),
        taxa: ddAudioTaxa.getValue(), pasta: estado.audio.pasta || null,
      };
      const r = await chamar("audio_converter", estado.audio.caminho, opcoes);
      barra("#audio-barra", 100);
      status("#audio-status", `Pronto! ${r.tamanho_fmt} — ${r.caminho.split("/").pop()}`, "ok");
      A.feito(btn, "Pronto");
    } catch (e) {
      status("#audio-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
      setTimeout(() => { barra("#audio-barra", 0); }, 600);
    }
  });

  // ============================================================== ENTREGA

  async function escolherVideosEntrega(e) {
    e.preventDefault();
    $("#entrega-dropzone").classList.remove("arrastando");
    const lista = await chamar("escolher_arquivo", null, true);
    if (!lista || !lista.length) return;
    estado.entrega.arquivos = lista;
    $("#entrega-dropzone-txt").textContent = (lista.length === 1
      ? lista[0].split("/").pop() : lista.length + " vídeos escolhidos") + "\n(clique para trocar)";
    $("#entrega-resultados").innerHTML = "";
    status("#entrega-status", "Pronto.");
  }
  $("#entrega-dropzone").addEventListener("click", escolherVideosEntrega);
  $("#entrega-dropzone").addEventListener("drop", escolherVideosEntrega);
  $("#entrega-dropzone").addEventListener("dragover", e => { e.preventDefault(); $("#entrega-dropzone").classList.add("arrastando"); });
  $("#entrega-dropzone").addEventListener("dragleave", () => $("#entrega-dropzone").classList.remove("arrastando"));

  $("#entrega-escolher-pasta").addEventListener("click", async () => {
    const p = await chamar("escolher_pasta");
    if (p) { estado.entrega.pasta = p; $("#entrega-pasta-txt").textContent = p; }
  });

  window.tulao.on("entrega_progresso", d => {
    barra("#entrega-barra", Math.max(4, d.item / d.total * 100));
    status("#entrega-status", `Convertendo ${d.item + 1} de ${d.total}: ${d.nome}`);
  });

  $("#entrega-converter").addEventListener("click", async () => {
    if (!estado.entrega.arquivos.length) return toast("Escolha os vídeos primeiro.");
    const btn = $("#entrega-converter");
    const caixa = $("#entrega-resultados");
    btn.disabled = true;
    caixa.innerHTML = "";
    barra("#entrega-barra", 4);
    status("#entrega-status", "Convertendo…");
    try {
      const r = await chamar("entrega_converter", estado.entrega.arquivos, estado.entrega.pasta || null);
      barra("#entrega-barra", 100);
      const falhas = r.itens.filter(i => !i.ok).length;
      status("#entrega-status", falhas ? `${falhas} de ${r.itens.length} com problema.` : "Pronto! Tudo conferido.", falhas ? "erro" : "ok");
      r.itens.forEach(i => {
        const texto = el("div", { class: "flex-1" }, [
          el("div", { class: "entrega-nome", text: i.nome }),
          el("div", { class: "status " + (i.ok ? "ok" : "erro"), text: i.detalhe }),
        ]);
        if (i.aviso) texto.appendChild(el("div", { class: "status", text: i.aviso }));
        const linha = el("div", { class: "entrega-item" }, [texto]);
        if (i.caminho) linha.appendChild(el("button", {
          type: "button", class: "btn secundario pequeno", text: "Mostrar no Finder",
          onclick: () => chamar("abrir_pasta_no_finder", i.caminho),
        }));
        caixa.appendChild(linha);
      });
      if (!falhas) A.feito(btn, "Pronto");
      A.cascata(caixa.children);
    } catch (e) {
      status("#entrega-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
      setTimeout(() => { barra("#entrega-barra", 0); }, 600);
    }
  });

  // ============================================================== YOUTUBE

  const ddYoutubeRes = criarDropdown($("#youtube-resolucao-dd"), { value: "", options: [] });

  $("#youtube-colar").addEventListener("click", async () => {
    try { $("#youtube-url").value = await navigator.clipboard.readText(); } catch (e) {}
  });

  $("#youtube-buscar").addEventListener("click", async () => {
    const url = $("#youtube-url").value.trim();
    if (!url) return;
    const btn = $("#youtube-buscar");
    btn.disabled = true;
    status("#youtube-status", "");
    const voltar = carregando("#youtube-caixa");
    try {
      const info = await chamar("youtube_info", url);
      estado.youtube.info = info;
      const opcoes = info.resolucoes.map(r => `${r.altura}p${r.tamanho_fmt && r.tamanho_fmt !== "—" ? " — " + r.tamanho_fmt : ""}`);
      ddYoutubeRes.setOptions(opcoes, opcoes[0] || "");
      $("#youtube-caixa").innerHTML = "";
      const wrap = el("div", { class: "ficha" });
      if (info.thumbnail) {
        const img = el("img", { src: info.thumbnail });
        wrap.appendChild(img);
      }
      wrap.appendChild(el("div", { class: "nome", text: info.titulo }));
      wrap.appendChild(el("div", { class: "sub", text: `${info.canal || ""} · ${info.duracao_fmt}` }));
      $("#youtube-caixa").appendChild(wrap);
      A.cascata(wrap.children);
    } catch (e) {
      voltar();
      status("#youtube-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });

  $("#youtube-escolher-pasta").addEventListener("click", async () => {
    const p = await chamar("escolher_pasta");
    if (p) { estado.youtube.pasta = p; $("#youtube-pasta-txt").textContent = p; }
  });

  window.tulao.on("youtube_progresso", d => { barra("#youtube-barra", Math.max(2, d.pct)); });

  $("#youtube-baixar").addEventListener("click", async () => {
    if (!estado.youtube.info) return;
    const pasta = estado.youtube.pasta;
    if (!pasta) return toast("Escolha a pasta de destino.");
    const btn = $("#youtube-baixar");
    btn.disabled = true;
    status("#youtube-status", "Baixando…");
    try {
      const altura = parseInt(ddYoutubeRes.getValue()) || null;
      const r = await chamar("youtube_baixar", $("#youtube-url").value.trim(), pasta, altura, estado.youtube.info.titulo);
      status("#youtube-status", "Pronto! " + r.caminho.split("/").pop(), "ok");
      A.feito(btn, "Pronto");
    } catch (e) {
      status("#youtube-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
      setTimeout(() => { barra("#youtube-barra", 0); }, 800);
    }
  });

  $("#youtube-atualizar-ferramenta").addEventListener("click", async () => {
    toast("Atualizando baixador…");
    try { await chamar("youtube_atualizar_ferramenta"); toast("Baixador atualizado. Feche e abra o app."); }
    catch (e) { toast("Erro: " + e.message); }
  });

  // =============================================================== SOCIAL

  $("#social-colar").addEventListener("click", async () => {
    try { $("#social-url").value = await navigator.clipboard.readText(); } catch (e) {}
  });

  $("#social-buscar").addEventListener("click", async () => {
    const url = $("#social-url").value.trim();
    if (!url) return;
    const btn = $("#social-buscar");
    btn.disabled = true;
    status("#social-status", "");
    const voltar = carregando("#social-caixa");
    try {
      const info = await chamar("social_info", url);
      estado.social.info = info;
      $("#social-caixa").innerHTML = "";
      const wrap = el("div", { class: "ficha" });
      if (info.thumbnail) wrap.appendChild(el("img", { src: info.thumbnail }));
      wrap.appendChild(el("div", { class: "nome", text: info.titulo }));
      wrap.appendChild(el("div", { class: "sub", text: `${info.plataforma} · ${info.autor || ""} · ${info.duracao_fmt}` }));
      info.itens.forEach((it, i) => {
        wrap.appendChild(el("div", { class: "chip-social" }, [
          el("div", { class: "ph" }, [icone(it.video ? "video" : "foto", 18)]),
          el("div", { text: `Item ${i + 1} — ${it.ext.toUpperCase()}` }),
        ]));
      });
      $("#social-caixa").appendChild(wrap);
      A.cascata(wrap.children);
    } catch (e) {
      voltar();
      status("#social-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });

  $("#social-escolher-pasta").addEventListener("click", async () => {
    const p = await chamar("escolher_pasta");
    if (p) { estado.social.pasta = p; $("#social-pasta-txt").textContent = p; }
  });

  window.tulao.on("social_progresso", d => {
    barra("#social-barra", Math.max(4, d.item / d.total * 100));
    status("#social-status", `Baixando item ${d.item + 1} de ${d.total}…`);
  });

  $("#social-baixar").addEventListener("click", async () => {
    if (!estado.social.info) return;
    const pasta = estado.social.pasta;
    if (!pasta) return toast("Escolha a pasta de destino.");
    const btn = $("#social-baixar");
    btn.disabled = true;
    try {
      const r = await chamar("social_baixar", estado.social.info.itens, pasta, estado.social.info.titulo);
      status("#social-status", `Pronto! ${r.arquivos.length} arquivo(s) salvo(s).`, "ok");
      barra("#social-barra", 100);
      A.feito(btn, "Pronto");
    } catch (e) {
      status("#social-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
      setTimeout(() => barra("#social-barra", 0), 800);
    }
  });

  $("#social-atualizar-ferramenta").addEventListener("click", async () => {
    toast("Atualizando baixador…");
    try { await chamar("youtube_atualizar_ferramenta"); toast("Baixador atualizado. Feche e abra o app."); }
    catch (e) { toast("Erro: " + e.message); }
  });

  // ============================================================ PINTEREST

  $("#pinterest-colar").addEventListener("click", async () => {
    try { $("#pinterest-url").value = await navigator.clipboard.readText(); } catch (e) {}
  });

  $("#pinterest-escolher-pasta").addEventListener("click", async () => {
    const p = await chamar("escolher_pasta");
    if (p) { estado.pinterest.pasta = p; $("#pinterest-pasta-txt").textContent = p; }
  });

  $("#pinterest-buscar").addEventListener("click", async () => {
    const url = $("#pinterest-url").value.trim();
    if (!url) return;
    const btn = $("#pinterest-buscar");
    btn.disabled = true;
    status("#pinterest-status", "");
    const caixa = $("#pinterest-caixa"), caixaAntes = caixa.style.display;
    caixa.style.display = "none";
    const voltar = carregando("#pinterest-grid", 12);
    try {
      const r = await chamar("pinterest_buscar", url);
      estado.pinterest.titulo = r.titulo;
      estado.pinterest.imagens = r.imagens;
      const st = r.stats || {};
      const extras = [];
      if (st.total_board) extras.push(`${st.total_board} pins no board`);
      if (st.sem_imagem) extras.push(`${st.sem_imagem} sem imagem`);
      if (st.repetidas) extras.push(`${st.repetidas} repetida(s)`);
      $("#pinterest-titulo").textContent = `${r.titulo} — ${r.imagens.length} imagem(ns)` + (extras.length ? ` (${extras.join(", ")})` : "");
      const grid = $("#pinterest-grid");
      grid.innerHTML = "";
      // Mostra todas na prévia (carregam sob demanda conforme você rola).
      r.imagens.forEach(src => {
        const img = el("img", { src });
        img.loading = "lazy";
        img.decoding = "async";
        grid.appendChild(img);
      });
      A.cascata(grid.children, { de: "scale(.8)", max: 24, passo: 25 });
    } catch (e) {
      voltar();
      caixa.style.display = caixaAntes;
      status("#pinterest-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });

  window.tulao.on("pinterest_progresso", d => {
    barra("#pinterest-barra", (d.feito / d.total * 100));
    status("#pinterest-status", `Baixando ${d.feito} de ${d.total}…`);
  });

  $("#pinterest-baixar").addEventListener("click", async () => {
    if (!estado.pinterest.imagens.length) return;
    const pasta = estado.pinterest.pasta || await chamar("escolher_pasta");
    if (!pasta) return;
    estado.pinterest.pasta = pasta;
    $("#pinterest-pasta-txt").textContent = pasta;
    const btn = $("#pinterest-baixar");
    btn.disabled = true;
    try {
      const r = await chamar("pinterest_baixar_todas", estado.pinterest.titulo, estado.pinterest.imagens, pasta);
      status("#pinterest-status", `Pronto! ${r.baixadas} de ${r.total} imagens salvas em ${r.pasta}.`, "ok");
      A.feito(btn, "Pronto");
    } catch (e) {
      status("#pinterest-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
      setTimeout(() => { barra("#pinterest-barra", 0); }, 800);
    }
  });

  // ============================================================= RENOMEAR

  const R = estado.renomear;
  const TIPOS_BLOCO = ["Nome atual", "Texto", "Separador", "Número", "Letra"];
  const ORDENS_NUMERO = ["Ordem de seleção", "Mais novos primeiro", "Mais antigos primeiro", "Ordem Alfabética"];

  $("#renomear-escolher-pasta").addEventListener("click", async () => {
    const pasta = await chamar("escolher_pasta");
    if (!pasta) return;
    R.pasta = pasta;
    $("#renomear-pasta-atual").textContent = pasta;
    const arquivos = await chamar("renomear_listar", pasta);
    R.arquivos = arquivos.map(a => ({ ...a, marcado: true }));
    renderListaArquivos();
    A.cascata($("#renomear-lista").children, { de: "translateY(-12px)", ms: 320 });
    atualizarPreviaRenomear();
  });

  $("#renomear-escolher-arquivos").addEventListener("click", async () => {
    const caminhos = await chamar("escolher_arquivo", null, true);
    if (!caminhos || !caminhos.length) return;
    R.pasta = null;
    $("#renomear-pasta-atual").textContent = `${caminhos.length} arquivo(s) selecionado(s) manualmente`;
    R.arquivos = caminhos.map(c => ({ caminho: c, nome: c.split("/").pop(), marcado: true }));
    renderListaArquivos();
    A.cascata($("#renomear-lista").children, { de: "translateY(-12px)", ms: 320 });
    atualizarPreviaRenomear();
  });

  $("#renomear-filtro").addEventListener("input", e => {
    R.filtro = e.target.value;
    renderListaArquivos();
  });

  function renderListaArquivos() {
    const cont = $("#renomear-lista");
    cont.innerHTML = "";
    const filtro = (R.filtro || "").trim().toLowerCase();
    const visiveis = filtro ? R.arquivos.filter(a => a.nome.toLowerCase().includes(filtro)) : R.arquivos;
    if (!R.arquivos.length) {
      cont.appendChild(el("div", { class: "vazio", text: "Nenhum arquivo carregado." }));
      return;
    }
    if (!visiveis.length) {
      cont.appendChild(el("div", { class: "vazio", text: "Nenhum arquivo corresponde ao filtro." }));
      return;
    }
    visiveis.forEach(a => {
      const c = el("input", { type: "checkbox" });
      c.checked = a.marcado;
      c.addEventListener("change", () => { a.marcado = c.checked; atualizarPreviaRenomear(); });
      cont.appendChild(el("div", { class: "item" }, [c, el("span", { class: "nome", text: a.nome })]));
    });
  }

  $all(".subaba-btn[data-sub]").forEach(btn => {
    btn.addEventListener("click", () => {
      const antes = R.subAba;
      R.subAba = btn.dataset.sub;
      escolherSub(btn, $("#renomear-sub-" + antes), $("#renomear-sub-" + R.subAba), () => {
        ["montar", "retirar", "substituir"].forEach(s => {
          $("#renomear-sub-" + s).style.display = (s === R.subAba) ? "" : "none";
        });
      });
      atualizarPreviaRenomear();
    });
  });

  async function atualizarPreviaRenomear() {
    const marcados = R.arquivos.filter(a => a.marcado).map(a => a.caminho);
    const corpo = $("#renomear-tabela-corpo");
    corpo.innerHTML = "";
    if (!marcados.length) return;
    try {
      const estadoEnvio = { arquivos: marcados, sub_aba: R.subAba, blocks: R.blocks, retirar: R.retirar, substituir: R.substituir, manter_ext: R.manterExt };
      const prev = await chamar("renomear_preview", estadoEnvio);
      R.ultimaPreview = prev;
      prev.forEach(p => {
        corpo.appendChild(el("tr", {}, [
          el("td", { text: p.original.split("/").pop() }),
          el("td", { text: p.novo }),
        ]));
      });
    } catch (e) { /* silencioso */ }
  }

  const chipDe = new WeakMap(); // bloco → chip na tela, para o chip deslizar até o lugar novo

  function renderConstrutor() {
    const cont = $("#renomear-construtor");
    const foto = new Map();
    R.blocks.forEach(b => { const c = chipDe.get(b); if (c && c.isConnected) foto.set(b, c.getBoundingClientRect()); });
    const primeira = !cont.children.length;
    cont.innerHTML = "";
    const addInserter = pos => {
      cont.appendChild(el("button", { type: "button", class: "inserter", "data-tip": "Inserir bloco aqui", "aria-label": "Inserir bloco aqui", onclick: () => {
        R.blocks.splice(pos, 0, { tipo: "Texto", valor: "" });
        renderConstrutor(); atualizarPreviaRenomear();
      } }, [icone("mais", 14)]));
    };
    addInserter(0);
    R.blocks.forEach((b, i) => {
      const chip = renderChip(b, i);
      chipDe.set(b, chip);
      cont.appendChild(chip);
      addInserter(i + 1);
    });
    if (!primeira) A.desliza(foto, new Map(R.blocks.map(b => [b, chipDe.get(b)])));
  }

  function renderChip(b, i) {
    const chip = el("div", { class: "chip", draggable: "true" });
    chip.dataset.index = i;
    chip.appendChild(el("div", { class: "alca" }, [0,1,2,3,4,5].map(() => el("span"))));

    const ddWrap = el("div", {});
    chip.appendChild(ddWrap);
    criarDropdown(ddWrap, {
      value: b.tipo, options: TIPOS_BLOCO, compacto: true,
      onSelect: novoTipo => {
        const base = { tipo: novoTipo };
        if (novoTipo === "Separador") base.valor = "_";
        if (novoTipo === "Número") { base.inicio = 1; base.digitos = 3; base.ordem = "Ordem Alfabética"; }
        if (novoTipo === "Letra") { base.ordem = "Ordem Alfabética"; }
        chipDe.set(base, chip); // mudou de tipo, mas é o mesmo lugar
        R.blocks[i] = base;
        renderConstrutor(); atualizarPreviaRenomear();
      },
    });

    const extra = el("div", { class: "corpo-extra" });
    if (b.tipo === "Texto") {
      const inp = el("input", { type: "text", placeholder: "texto…" });
      inp.value = b.valor || "";
      inp.addEventListener("input", () => { b.valor = inp.value; atualizarPreviaRenomear(); });
      extra.appendChild(inp);
    } else if (b.tipo === "Separador") {
      const inp = el("input", { type: "text", placeholder: "_" });
      inp.style.width = "40px";
      inp.value = b.valor || "_";
      inp.addEventListener("input", () => { b.valor = inp.value; atualizarPreviaRenomear(); });
      extra.appendChild(inp);
    } else if (b.tipo === "Número") {
      const ini = el("input", { type: "number", "data-tip": "Início", "aria-label": "Início" });
      ini.value = b.inicio != null ? b.inicio : 1;
      ini.addEventListener("input", () => { b.inicio = parseInt(ini.value) || 0; atualizarPreviaRenomear(); });
      const dig = el("input", { type: "number", "data-tip": "Dígitos", "aria-label": "Dígitos" });
      dig.value = b.digitos != null ? b.digitos : 3;
      dig.addEventListener("input", () => { b.digitos = parseInt(dig.value) || 1; atualizarPreviaRenomear(); });
      extra.appendChild(ini); extra.appendChild(dig);
    }
    if (b.tipo === "Número" || b.tipo === "Letra") {
      const ordemWrap = el("div", {});
      extra.appendChild(ordemWrap);
      criarDropdown(ordemWrap, {
        value: b.ordem || "Ordem Alfabética", options: ORDENS_NUMERO, compacto: true,
        onSelect: novaOrdem => { b.ordem = novaOrdem; atualizarPreviaRenomear(); },
      });
    }
    if (extra.children.length) chip.appendChild(extra);

    chip.appendChild(el("button", { type: "button", class: "remover", "data-tip": "Remover bloco", "aria-label": "Remover bloco", onclick: () => {
      R.blocks.splice(i, 1);
      renderConstrutor(); atualizarPreviaRenomear();
    } }, [icone("fechar", 12)]));

    chip.addEventListener("dragstart", e => { R.drag = i; chip.classList.add("arrastando"); e.dataTransfer.effectAllowed = "move"; });
    chip.addEventListener("dragend", () => { chip.classList.remove("arrastando"); R.drag = null; $all(".chip").forEach(c => c.classList.remove("sobre-alvo")); });
    chip.addEventListener("dragover", e => { e.preventDefault(); chip.classList.add("sobre-alvo"); });
    chip.addEventListener("dragleave", () => chip.classList.remove("sobre-alvo"));
    chip.addEventListener("drop", e => {
      e.preventDefault();
      if (R.drag === null || R.drag === i) return;
      const item = R.blocks.splice(R.drag, 1)[0];
      R.blocks.splice(i, 0, item);
      renderConstrutor(); atualizarPreviaRenomear();
    });

    return chip;
  }

  $("#retirar-buscar").addEventListener("input", e => { R.retirar.buscar = e.target.value; atualizarPreviaRenomear(); });
  $("#retirar-case").addEventListener("change", e => { R.retirar.case = e.target.checked; atualizarPreviaRenomear(); });
  $("#subst-buscar").addEventListener("input", e => { R.substituir.buscar = e.target.value; atualizarPreviaRenomear(); });
  $("#subst-trocar").addEventListener("input", e => { R.substituir.trocar = e.target.value; atualizarPreviaRenomear(); });
  $("#subst-case").addEventListener("change", e => { R.substituir.case = e.target.checked; atualizarPreviaRenomear(); });
  $("#renomear-manter-ext").addEventListener("change", e => { R.manterExt = e.target.checked; atualizarPreviaRenomear(); });

  $("#renomear-resetar").addEventListener("click", () => {
    R.blocks = [{ tipo: "Nome atual" }];
    R.retirar = { buscar: "", case: false };
    R.substituir = { buscar: "", trocar: "", case: false };
    $("#retirar-buscar").value = ""; $("#retirar-case").checked = false;
    $("#subst-buscar").value = ""; $("#subst-trocar").value = ""; $("#subst-case").checked = false;
    renderConstrutor();
    atualizarPreviaRenomear();
  });

  $("#renomear-aplicar").addEventListener("click", async () => {
    const marcados = R.arquivos.filter(a => a.marcado).map(a => a.caminho);
    if (!marcados.length) return toast("Selecione os arquivos na lista.");
    const btn = $("#renomear-aplicar");
    btn.disabled = true;
    try {
      const estadoEnvio = { arquivos: marcados, sub_aba: R.subAba, blocks: R.blocks, retirar: R.retirar, substituir: R.substituir, manter_ext: R.manterExt };
      const r = await chamar("renomear_aplicar", estadoEnvio);
      status("#renomear-status", `${r.renomeados} arquivo(s) renomeado(s).`, "ok");
      A.feito(btn, "Pronto");
      if (R.pasta) {
        const arquivos = await chamar("renomear_listar", R.pasta);
        R.arquivos = arquivos.map(a => ({ ...a, marcado: true }));
      } else if (R.ultimaPreview) {
        const mapa = {};
        R.ultimaPreview.forEach(p => { mapa[p.original] = p.novo; });
        R.arquivos = R.arquivos.map(a => {
          const novoNome = mapa[a.caminho];
          if (!novoNome || novoNome === a.nome) return a;
          const dir = a.caminho.slice(0, a.caminho.length - a.nome.length);
          return { ...a, caminho: dir + novoNome, nome: novoNome };
        });
      }
      renderListaArquivos();
      atualizarPreviaRenomear();
    } catch (e) {
      status("#renomear-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });

  // -------------------------------------------------- splitter (navegador)

  (function configurarSplitterRenomear() {
    const grid = $("#renomear-grid");
    const navegador = $("#renomear-navegador");
    const resizeV = $("#renomear-resize-v");
    const resizeH = $("#renomear-resize-h");
    if (!grid || !navegador || !resizeV || !resizeH) return;

    function arrastar(handle, aoMover) {
      handle.addEventListener("pointerdown", e => {
        e.preventDefault();
        handle.classList.add("arrastando");
        handle.setPointerCapture(e.pointerId);
        const mover = ev => aoMover(ev);
        const soltar = () => {
          handle.classList.remove("arrastando");
          window.removeEventListener("pointermove", mover);
          window.removeEventListener("pointerup", soltar);
        };
        window.addEventListener("pointermove", mover);
        window.addEventListener("pointerup", soltar);
      });
    }

    arrastar(resizeV, e => {
      const base = grid.getBoundingClientRect().left;
      let largura = e.clientX - base;
      largura = Math.max(180, Math.min(largura, grid.clientWidth - 260));
      grid.style.setProperty("--renomear-largura", largura + "px");
    });

    arrastar(resizeH, e => {
      const lista = $("#renomear-lista");
      const base = lista.getBoundingClientRect().top;
      let altura = e.clientY - base;
      altura = Math.max(90, Math.min(altura, window.innerHeight * 0.7));
      // Ao arrastar, a lista sai do tamanho flexível (acompanhando a altura
      // natural da coluna da direita) e passa a ter altura fixa, escolhida
      // pelo usuário.
      lista.style.flex = "0 0 auto";
      lista.style.height = altura + "px";
    });
  })();

  renderConstrutor();

  // =============================================================== FONTES

  $("#fontes-selecionar").addEventListener("click", async () => {
    const caminhos = await chamar("escolher_arquivo", null, true);
    if (!caminhos || !caminhos.length) return;
    for (const c of caminhos) {
      const info = await chamar("fontes_info", c);
      estado.fontes.arquivos.push({ caminho: c, nome: c.split("/").pop(), peso: info.peso, subfamilia: info.subfamilia });
      if (!$("#fontes-familia").value) $("#fontes-familia").value = info.familia;
    }
    renderTabelaFontes();
    $all("#fontes-tabela-corpo tr").slice(0, 12).forEach((tr, i) => A.cascata(tr.children, { passo: 0, delay: i * 30 }));
  });

  $("#fontes-limpar").addEventListener("click", () => {
    estado.fontes.arquivos = [];
    renderTabelaFontes();
    status("#fontes-status", "");
  });

  function renderTabelaFontes() {
    const corpo = $("#fontes-tabela-corpo");
    corpo.innerHTML = "";
    estado.fontes.arquivos.forEach(f => {
      corpo.appendChild(el("tr", {}, [
        el("td", { text: f.nome }),
        el("td", { text: f.peso }),
        el("td", { text: f.subfamilia }),
      ]));
    });
  }

  $("#fontes-escolher-pasta").addEventListener("click", async () => {
    const p = await chamar("escolher_pasta");
    if (p) { estado.fontes.pasta = p; $("#fontes-pasta-txt").textContent = "Saída: " + p; }
  });

  $("#fontes-corrigir").addEventListener("click", async () => {
    if (!estado.fontes.arquivos.length) return toast("Selecione ao menos uma fonte.");
    const familia = $("#fontes-familia").value.trim();
    if (!familia) return toast("Preencha a família.");
    const btn = $("#fontes-corrigir");
    btn.disabled = true;
    status("#fontes-status", "Corrigindo…");
    try {
      let ok = 0;
      for (const f of estado.fontes.arquivos) {
        const pasta = estado.fontes.pasta || f.caminho.split("/").slice(0, -1).join("/");
        await chamar("fontes_corrigir", f.caminho, pasta, familia, f.subfamilia, f.peso);
        ok++;
      }
      status("#fontes-status", `Pronto! ${ok} fonte(s) corrigida(s).`, "ok");
      A.feito(btn, "Pronto");
    } catch (e) {
      status("#fontes-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });

  // ======================================================= Atualização

  let infoAtualizacao = null;
  window.tulao.on("atualizacao_disponivel", info => {
    infoAtualizacao = info;
    $("#update-texto").textContent = `A versão ${info.version} está disponível.`;
    A.abreJanela($("#update-overlay"));
  });
  $("#update-depois").addEventListener("click", () => A.fechaJanela($("#update-overlay")));
  $("#update-agora").addEventListener("click", async () => {
    if (!infoAtualizacao) return;
    $("#update-agora").disabled = true;
    const r = await chamar("aplicar_atualizacao", infoAtualizacao);
    if (!r.ok) toast("Não foi possível iniciar o atualizador. Veja o log em ~/Library/Logs/UtilitarioDoTulao.log");
  });

  // ============================================================= cores

  let coresSalvas = null;
  let modoEscuro = false;
  let modoEscuroSalvo = false;

  // 0 (preto) a 1 (branco), para escolher o texto que se lê sobre uma cor
  function claridade(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || "");
    if (!m) return 1;
    const [r, g, b] = m.slice(1).map(x => { const v = parseInt(x, 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
    return .2126 * r + .7152 * g + .0722 * b;
  }

  // Um lugar só pinta a interface: cores escolhidas + modo escuro. O restante
  // das variáveis do escuro está no style.css.
  function pintar(cores, escuro) {
    const root = document.documentElement, c = cores || {};
    const destaque = escuro && claridade(c.roxo) < .12 ? "#f2f2f4" : c.roxo; // destaque preto sumiria no escuro
    const vars = {
      "--branco": escuro ? "#2c2c2e" : c.branco,
      "--fundo": escuro ? "#1c1c1e" : c.cinza_claro,
      "--destaque": destaque,
      "--destaque-texto": destaque && (claridade(destaque) > .3 ? "#121212" : "#ffffff"),
      "--veu": destaque && (claridade(destaque) > .3 ? "rgba(0, 0, 0, .1)" : "rgba(255, 255, 255, .16)"),
      "--vermelho": c.vermelho,
      "--escuro": c.cinza_escuro,
    };
    Object.keys(vars).forEach(k => vars[k] ? root.style.setProperty(k, vars[k]) : root.style.removeProperty(k));
    if (escuro) root.setAttribute("data-tema", "escuro"); else root.removeAttribute("data-tema");
  }

  function preencherFormularioCores(cores) {
    $all("#config-cores-lista .config-linha").forEach(linha => {
      const chave = linha.dataset.cor;
      const valor = cores[chave];
      if (!valor) return;
      linha.querySelector(".config-swatch").value = valor;
      linha.querySelector(".config-hex").textContent = valor;
    });
  }

  function lerFormularioCores() {
    const cores = {};
    $all("#config-cores-lista .config-linha").forEach(linha => {
      cores[linha.dataset.cor] = linha.querySelector(".config-swatch").value;
    });
    return cores;
  }

  $all("#config-cores-lista .config-linha").forEach(linha => {
    const input = linha.querySelector(".config-swatch");
    input.addEventListener("input", () => {
      linha.querySelector(".config-hex").textContent = input.value;
      pintar(lerFormularioCores(), modoEscuro);
    });
  });

  $("#config-modo-escuro").addEventListener("change", e => {
    modoEscuro = e.target.checked;
    pintar(lerFormularioCores(), modoEscuro);
  });

  $("#btn-config").addEventListener("click", async () => {
    try {
      const cores = coresSalvas || await chamar("obter_cores");
      preencherFormularioCores(cores);
    } catch (e) {}
    $("#config-modo-escuro").checked = modoEscuro;
    A.abreJanela($("#config-overlay"));
  });

  $("#config-fechar").addEventListener("click", () => {
    modoEscuro = modoEscuroSalvo;
    $("#config-modo-escuro").checked = modoEscuro;
    pintar(coresSalvas, modoEscuro); // descarta a pré-visualização não salva
    A.fechaJanela($("#config-overlay"));
  });

  $("#config-salvar").addEventListener("click", async () => {
    const cores = lerFormularioCores();
    try {
      const r = await chamar("salvar_cores", cores);
      coresSalvas = r.cores || cores;
      await chamar("definir_modo_escuro", modoEscuro);
      modoEscuroSalvo = modoEscuro;
      pintar(coresSalvas, modoEscuro);
      setTimeout(() => A.fechaJanela($("#config-overlay")), A.feito($("#config-salvar"), "Salvo"));
    } catch (e) {
      toast("Não consegui salvar as cores: " + e.message);
    }
  });

  $("#config-restaurar").addEventListener("click", async () => {
    try {
      const r = await chamar("restaurar_cores_padrao");
      coresSalvas = r.cores;
      pintar(coresSalvas, modoEscuro);
      preencherFormularioCores(coresSalvas);
      toast("Cores restauradas ao padrão.");
    } catch (e) {
      toast("Não consegui restaurar as cores: " + e.message);
    }
  });

  $("#config-atualizar-tudo").addEventListener("click", async () => {
    const btn = $("#config-atualizar-tudo");
    btn.disabled = true;
    status("#config-atualizar-tudo-status", "Atualizando o baixador…");
    let avisoBaixador = "";
    try {
      await chamar("youtube_atualizar_ferramenta");
    } catch (e) {
      avisoBaixador = "Não consegui atualizar o baixador (yt-dlp). ";
    }
    status("#config-atualizar-tudo-status", "Procurando atualização do app…");
    try {
      const info = await chamar("checar_atualizacao");
      if (info && info.version) {
        infoAtualizacao = info;
        $("#update-texto").textContent = `A versão ${info.version} está disponível.`;
        A.fechaJanela($("#config-overlay"));
        A.abreJanela($("#update-overlay"));
      } else {
        status("#config-atualizar-tudo-status", avisoBaixador + "Baixador em dia. O app já está na versão mais recente.", avisoBaixador ? "erro" : "ok");
      }
    } catch (e) {
      status("#config-atualizar-tudo-status", avisoBaixador + "Não consegui checar a versão do app: " + e.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });

  // =============================================================== CÓDIGO

  $all("#codigo-subabas .subaba-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      $all("#codigo-subabas .subaba-btn").forEach(b => b.classList.remove("ativa"));
      btn.classList.add("ativa");
      $all(".codigo-ferramenta").forEach(c => c.classList.remove("ativa"));
      const alvo = $("#codigo-sub-" + btn.dataset.codigoSub);
      if (alvo) alvo.classList.add("ativa");
    });
  });

  function converterEmbedVimeoBehance(bruto) {
    const texto = (bruto || "").trim();
    if (!texto) return { ok: false };
    const mSrc = texto.match(/\ssrc=["']([^"']+)["']/i);
    const mId = mSrc && mSrc[1].match(/\/video\/(\d+)/);
    const mW = texto.match(/\swidth=["']?(\d+)["']?/i);
    const mH = texto.match(/\sheight=["']?(\d+)["']?/i);
    if (!mId || !mW || !mH) return { ok: false };
    const id = mId[1], largura = mW[1], altura = mH[1];
    const codigo = `<iframe src="https://player.vimeo.com/video/${id}?background=1" width="${largura}" height="${altura}" frameborder="0" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    return { ok: true, codigo, id, largura, altura };
  }

  const evbEntrada = $("#codigo-evb-entrada");
  const evbSaida = $("#codigo-evb-saida");
  const evbCopiar = $("#codigo-evb-copiar");

  evbEntrada.addEventListener("input", () => {
    const r = converterEmbedVimeoBehance(evbEntrada.value);
    if (!r.ok) {
      evbSaida.value = "";
      evbCopiar.disabled = true;
      status("#codigo-evb-status", evbEntrada.value.trim() ? "Não encontrei o link, a largura e a altura nesse código. Confira se colou o <iframe> completo." : "", evbEntrada.value.trim() ? "erro" : "");
      return;
    }
    evbSaida.value = r.codigo;
    evbCopiar.disabled = false;
    status("#codigo-evb-status", `Vídeo ${r.id} — ${r.largura}×${r.altura}.`, "ok");
  });

  evbCopiar.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(evbSaida.value);
    } catch (e) {
      evbSaida.removeAttribute("readonly");
      evbSaida.select();
      document.execCommand("copy");
      evbSaida.setAttribute("readonly", "readonly");
    }
    toast("Código copiado.");
  });

  // ============================================================= LIMPEZA

  const LZ = {
    resumo: null,
    raizes: {},          // rótulo do dropdown -> caminho
    raizMedida: null,    // caminho da última medição
    pastaAtual: null,
    itens: [],           // itens da pasta mostrada
    parados: [],
    selecionados: new Set(),
    selParados: new Set(),
    ocupado: false,
    carregou: false,
  };

  function fmtBytes(n) {
    n = Number(n || 0);
    const un = ["B", "KB", "MB", "GB", "TB"];
    let i = 0;
    while (n >= 1024 && i < un.length - 1) { n /= 1024; i++; }
    const casas = i >= 3 ? 1 : 0;
    return n.toFixed(casas).replace(".", ",") + " " + un[i];
  }

  function seloNuvem(nome) {
    if (!nome) return null;
    const cls = nome === "Google Drive" ? "drive" : nome === "Dropbox" ? "dropbox" : "outro";
    return el("span", { class: "selo " + cls, text: nome });
  }

  const ddLimpezaRaiz = criarDropdown($("#limpeza-raiz-dd"), { value: "Pasta pessoal (tudo)", options: ["Pasta pessoal (tudo)"] });

  function confirmar(titulo, texto, rotuloSim, perigo) {
    return new Promise(resolve => {
      $("#limpeza-conf-titulo").textContent = titulo;
      $("#limpeza-conf-texto").textContent = texto;
      $("#limpeza-conf-sim").textContent = rotuloSim || "Confirmar";
      $("#limpeza-conf-sim").className = "btn" + (perigo ? " perigo cheio" : "");
      const ov = $("#limpeza-confirmar");
      A.abreJanela(ov);
      const fim = v => { A.fechaJanela(ov); $("#limpeza-conf-sim").onclick = null; $("#limpeza-conf-nao").onclick = null; resolve(v); };
      $("#limpeza-conf-sim").onclick = () => fim(true);
      $("#limpeza-conf-nao").onclick = () => fim(false);
    });
  }

  async function carregarResumoLimpeza() {
    try {
      const r = await chamar("limpeza_resumo");
      LZ.resumo = r;
      A.conta($("#limpeza-livre"), r.disponivel, v => fmtBytes(v) + " disponíveis");
      $("#limpeza-barra-uso").style.width = (r.usado / r.total * 100).toFixed(1) + "%";
      $("#limpeza-barra-liberavel").style.width = (r.liberavel / r.total * 100).toFixed(1) + "%";
      $("#limpeza-disco-detalhe").textContent = r.liberavel > 0
        ? `${fmtBytes(r.livre)} vazios + ${fmtBytes(r.liberavel)} que o Mac libera sozinho quando precisa (igual ao Finder) · disco de ${fmtBytes(r.total)}`
        : `${fmtBytes(r.usado)} usados de ${fmtBytes(r.total)}`;

      const lista = $("#limpeza-nuvens-lista");
      lista.innerHTML = "";
      LZ.raizes = { "Pasta pessoal (tudo)": r.home };
      if (!r.nuvens.length) lista.appendChild(el("div", { class: "pista", text: "Não achei Drive nem Dropbox neste Mac." }));
      r.nuvens.forEach(n => {
        const rotulo = `${n.servico} · ${n.conta || n.caminho_bonito}`;
        LZ.raizes[rotulo] = n.caminho;
        const linha = el("div", { class: "limpeza-nuvem" });
        linha.appendChild(seloNuvem(n.servico));
        linha.appendChild(el("span", { class: "conta", text: n.conta || n.caminho_bonito, "data-tip": n.caminho_bonito }));
        if (n.antiga) linha.appendChild(el("span", { class: "selo antigo", text: "conta antiga", "data-tip": "Pasta de uma conexão antiga do Drive. Confira se o conteúdo também está no Drive atual antes de apagar." }));
        if (!n.liberavel) linha.appendChild(el("span", { class: "selo antigo", text: "formato antigo", "data-tip": "O app não consegue deixar só online nesse formato. Use o botão direito › Dropbox no Finder." }));
        const acoes = el("div", { class: "acoes" });
        acoes.appendChild(el("button", { class: "btn secundario pequeno", text: "Medir", onclick: () => { ddLimpezaRaiz.setValue(rotulo); medirLimpeza(n.caminho); } }));
        if (n.liberavel) acoes.appendChild(el("button", {
          class: "btn secundario pequeno", text: "Tudo só online",
          onclick: () => liberarLimpeza([n.caminho], `todo o ${n.servico} (${n.conta})`, true),
        }));
        linha.appendChild(acoes);
        lista.appendChild(linha);
      });
      A.cascata(lista.children);
      const atual = ddLimpezaRaiz.getValue();
      ddLimpezaRaiz.setOptions(Object.keys(LZ.raizes), LZ.raizes[atual] ? atual : "Pasta pessoal (tudo)");
      if (!r.tem_evict) toast("Este macOS não tem o comando de liberar (fileproviderctl). A medição funciona normalmente.");
      mostrarUltimoAutomatico(r.ultimo);
    } catch (e) {
      $("#limpeza-disco-detalhe").textContent = "Erro: " + e.message;
    }
  }

  function setOcupado(sim) {
    LZ.ocupado = sim;
    $("#limpeza-varrer").disabled = sim;
    $("#limpeza-cancelar").style.display = sim ? "" : "none";
    $("#limpeza-prog-wrap").style.display = sim ? "" : "none";
    $("#limpeza-prog-wrap").classList.toggle("ativo", sim);
  }

  window.tulao.on("limpeza_progresso", d => {
    status("#limpeza-status", `Medindo… ${d.arquivos.toLocaleString("pt-BR")} arquivos · ${d.atual}`);
  });
  window.tulao.on("limpeza_liberar_progresso", d => {
    const msg = `Deixando só online… ${d.feitos} de ${d.total} · ${d.atual}`;
    status("#limpeza-status", msg);
    status("#limpeza-par-status", msg);
  });

  async function medirLimpeza(caminho) {
    if (LZ.ocupado) return;
    caminho = caminho || LZ.raizes[ddLimpezaRaiz.getValue()];
    setOcupado(true);
    LZ.selecionados.clear();
    status("#limpeza-status", "Medindo…");
    try {
      const r = await chamar("limpeza_varrer", caminho);
      if (r.cancelado) { status("#limpeza-status", "Medição interrompida."); return; }
      LZ.raizMedida = r.raiz;
      let msg = `${fmtBytes(r.disco)} em disco · ${r.arquivos.toLocaleString("pt-BR")} arquivos · ${r.segundos}s`;
      if (r.sem_acesso) msg += ` · ${r.sem_acesso} pasta(s) sem permissão foram puladas`;
      status("#limpeza-status", msg, "ok");
      await abrirPastaLimpeza(r.raiz);
    } catch (e) {
      status("#limpeza-status", "Erro: " + e.message, "erro");
    } finally {
      setOcupado(false);
    }
  }

  async function abrirPastaLimpeza(pasta, voltando) {
    const r = await chamar("limpeza_listar", pasta);
    LZ.pastaAtual = r.pasta;
    LZ.itens = r.itens;
    LZ.selecionados.clear();
    $("#limpeza-caminho").style.display = "";
    $("#limpeza-caminho-txt").textContent = r.pasta_bonita;
    $("#limpeza-caminho-total").textContent = fmtBytes(r.disco);
    $("#limpeza-voltar").disabled = !r.pai || r.pasta === LZ.raizMedida;
    $("#limpeza-voltar").dataset.pai = r.pai || "";
    renderListaLimpeza();
    // entrar numa pasta vem da direita; voltar, da esquerda
    const linhas = $all("#limpeza-lista .limpeza-item:not(.cabeca)");
    A.cascata(linhas, { de: `translateX(${voltando ? -40 : 40}px)`, passo: 30 });
    if (A.pode()) linhas.slice(0, 12).forEach((l, i) => A.anima($(".barrinha > div", l), [{ transform: "scaleX(0)" }, { transform: "none" }], 520, { delay: 120 + i * 30 }));
  }

  function rodapeAcoes(qtd, bytes, todosLiberaveis, algumNuvem, aoLiberar, aoLixo) {
    const rod = el("div", { class: "limpeza-rodape" });
    rod.appendChild(el("span", { class: "flex-1", text: qtd ? `${qtd} selecionado(s) · ${fmtBytes(bytes)}` : "Marque os itens para agir sobre eles." }));
    const bLib = el("button", { class: "btn pequeno", text: "Deixar só online", onclick: aoLiberar });
    bLib.disabled = !qtd || !todosLiberaveis;
    const dicaLib = "Tira do disco e mantém no Drive/Dropbox (como o Remover Download do Finder).";
    const bLixo = el("button", { class: "btn perigo pequeno", text: "Mover pro Lixo", onclick: aoLixo });
    bLixo.disabled = !qtd || algumNuvem;
    const dicaLixo = algumNuvem ? "Itens do Drive/Dropbox: use Deixar só online (apagar tiraria da nuvem também)." : "";
    // a dica fica em volta: botão desligado não recebe o mouse
    rod.appendChild(el("span", { "data-tip": dicaLib }, [bLib]));
    rod.appendChild(el("span", { "data-tip": dicaLixo }, [bLixo]));
    return rod;
  }

  function renderListaLimpeza() {
    const box = $("#limpeza-lista");
    box.innerHTML = "";
    const itens = LZ.itens;
    if (!itens.length) { box.appendChild(el("div", { class: "lista-arquivos" }, [el("div", { class: "vazio", text: "Nada ocupando espaço aqui." })])); return; }
    const max = itens[0].disco || 1;
    box.appendChild(el("div", { class: "limpeza-item cabeca" }, [
      el("span"), el("span", { text: "Nome" }), el("span", { text: "" }), el("span", { class: "tam", text: "No disco" }), el("span"),
    ]));
    itens.forEach(it => {
      const marcavel = it.tipo !== "soltos";
      const cb = el("input", { type: "checkbox" });
      cb.checked = LZ.selecionados.has(it.caminho);
      cb.disabled = !marcavel;
      cb.addEventListener("change", () => { cb.checked ? LZ.selecionados.add(it.caminho) : LZ.selecionados.delete(it.caminho); renderRodapeLimpeza(); });
      const desenho = el("span", { class: "icone" }, [icone(it.tipo === "pasta" ? "pasta" : it.tipo === "soltos" ? "soltos" : "arquivo")]);
      const nome = el("div", { class: "nome" + (it.tipo === "pasta" ? " pasta-link" : "") }, [
        desenho, el("span", { class: "t", text: it.nome, "data-tip": it.nome }),
      ]);
      const selo = seloNuvem(it.nuvem);
      if (selo) nome.appendChild(selo);
      if (it.tipo === "pasta") nome.addEventListener("click", () => abrirPastaLimpeza(it.caminho).catch(e => toast(e.message)));
      const barra = el("div", { class: "barrinha" }, [el("div")]);
      barra.firstChild.style.width = Math.max(1, it.disco / max * 100) + "%";
      const acoes = el("div", { class: "acoes" });
      if (it.tipo !== "soltos") acoes.appendChild(el("button", { class: "btn secundario pequeno", text: "Finder", onclick: () => chamar("abrir_pasta_no_finder", it.caminho) }));
      box.appendChild(el("div", { class: "limpeza-item" }, [cb, nome, barra, el("span", { class: "tam", text: fmtBytes(it.disco) }), acoes]));
    });
    box.appendChild(el("div", { id: "limpeza-rodape-slot" }));
    renderRodapeLimpeza();
  }

  function renderRodapeLimpeza() {
    const slot = $("#limpeza-rodape-slot");
    if (!slot) return;
    const sel = LZ.itens.filter(i => LZ.selecionados.has(i.caminho));
    const bytes = sel.reduce((s, i) => s + i.disco, 0);
    slot.innerHTML = "";
    slot.appendChild(rodapeAcoes(sel.length, bytes, sel.length && sel.every(i => i.liberavel), sel.some(i => i.nuvem),
      () => liberarLimpeza(sel.map(i => i.caminho), `${sel.length} item(ns), ${fmtBytes(bytes)}`),
      () => lixoLimpeza(sel.map(i => i.caminho), `${sel.length} item(ns), ${fmtBytes(bytes)}`)));
  }

  async function depoisDeAgir() {
    await carregarResumoLimpeza();
    if (LZ.pastaAtual) await abrirPastaLimpeza(LZ.pastaAtual).catch(() => {});
    if (LZ.parados.length) buscarParados(true);
  }

  async function liberarLimpeza(caminhos, descricao, tudo) {
    const ok = await confirmar("Deixar só online",
      `Tirar do disco ${descricao}? Os arquivos continuam no Drive/Dropbox e baixam de novo quando você abrir.` +
      (tudo ? " Pode demorar se houver muita coisa baixada." : ""), "Deixar só online");
    if (!ok) return;
    status("#limpeza-status", "Deixando só online…");
    try {
      const r = await chamar("limpeza_liberar", caminhos);
      let msg = `Pronto: ${fmtBytes(r.liberado)} liberados em ${r.arquivos} arquivo(s).`;
      if (r.n_falhas) msg += ` ${r.n_falhas} não saíram (podem estar marcados como "disponível off-line" ou abertos em algum app).`;
      if (r.nao_suportados && r.nao_suportados.length) msg += " " + r.nao_suportados[0].motivo;
      status("#limpeza-status", msg, r.n_falhas ? "erro" : "ok");
      status("#limpeza-par-status", msg, r.n_falhas ? "erro" : "ok");
      toast(`${fmtBytes(r.liberado)} liberados`);
      await depoisDeAgir();
    } catch (e) {
      status("#limpeza-status", "Erro: " + e.message, "erro");
    }
  }

  async function lixoLimpeza(caminhos, descricao) {
    const ok = await confirmar("Mover pro Lixo", `Mover ${descricao} pro Lixo? O espaço só volta quando você esvaziar o Lixo.`, "Mover pro Lixo", true);
    if (!ok) return;
    try {
      const r = await chamar("limpeza_lixo", caminhos);
      let msg = `${r.movidos.length} item(ns) no Lixo (${fmtBytes(r.liberado)}). Esvazie o Lixo para liberar o espaço.`;
      if (r.falhas.length) msg += ` ${r.falhas.length} não foram movidos.`;
      status("#limpeza-status", msg, r.falhas.length ? "erro" : "ok");
      status("#limpeza-par-status", msg, r.falhas.length ? "erro" : "ok");
      await depoisDeAgir();
    } catch (e) {
      status("#limpeza-status", "Erro: " + e.message, "erro");
    }
  }

  $("#limpeza-varrer").addEventListener("click", () => medirLimpeza());
  $("#limpeza-cancelar").addEventListener("click", () => chamar("limpeza_cancelar"));
  $("#limpeza-escolher").addEventListener("click", async () => {
    const pasta = await chamar("escolher_pasta");
    if (!pasta) return;
    const rotulo = "Pasta: " + pasta.split("/").pop();
    LZ.raizes[rotulo] = pasta;
    ddLimpezaRaiz.setOptions(Object.keys(LZ.raizes), rotulo);
    medirLimpeza(pasta);
  });
  $("#limpeza-voltar").addEventListener("click", () => {
    const pai = $("#limpeza-voltar").dataset.pai;
    if (pai) abrirPastaLimpeza(pai, true).catch(e => toast(e.message));
  });

  // --- Arquivos grandes parados

  async function buscarParados(silencioso) {
    try {
      const r = await chamar("limpeza_parados", $("#limpeza-par-mb").value, $("#limpeza-par-dias").value);
      LZ.parados = r.itens;
      LZ.selParados.clear();
      if (!silencioso) status("#limpeza-par-status", r.qtd ? `${r.qtd} arquivo(s) ocupando ${fmtBytes(r.total)}.` : "Nenhum arquivo nessas condições.", r.qtd ? "" : "ok");
      renderParados();
      if (!silencioso) A.cascata($all("#limpeza-par-lista .limpeza-item:not(.cabeca)"));
    } catch (e) {
      status("#limpeza-par-status", e.message, "erro");
    }
  }

  function renderParados() {
    const box = $("#limpeza-par-lista");
    box.innerHTML = "";
    if (!LZ.parados.length) return;
    const tudo = el("input", { type: "checkbox" });
    tudo.addEventListener("change", () => { LZ.parados.forEach(a => tudo.checked ? LZ.selParados.add(a.caminho) : LZ.selParados.delete(a.caminho)); renderParados(); });
    tudo.checked = LZ.selParados.size === LZ.parados.length;
    box.appendChild(el("div", { class: "limpeza-item cabeca" }, [tudo, el("span", { text: "Arquivo" }), el("span", { text: "Parado há" }), el("span", { class: "tam", text: "No disco" }), el("span")]));
    LZ.parados.forEach(a => {
      const cb = el("input", { type: "checkbox" });
      cb.checked = LZ.selParados.has(a.caminho);
      cb.addEventListener("change", () => { cb.checked ? LZ.selParados.add(a.caminho) : LZ.selParados.delete(a.caminho); renderRodapeParados(); });
      const col = el("div", { class: "col" }, [el("span", { class: "t", text: a.nome, "data-tip": a.nome }), el("span", { class: "sub", text: a.caminho_bonito, "data-tip": a.caminho_bonito })]);
      const nome = el("div", { class: "nome" }, [col]);
      const selo = seloNuvem(a.nuvem);
      if (selo) nome.appendChild(selo);
      const acoes = el("div", { class: "acoes" }, [el("button", { class: "btn secundario pequeno", text: "Finder", onclick: () => chamar("abrir_pasta_no_finder", a.caminho) })]);
      box.appendChild(el("div", { class: "limpeza-item" }, [cb, nome, el("span", { text: `${a.dias} dias` }), el("span", { class: "tam", text: fmtBytes(a.disco) }), acoes]));
    });
    box.appendChild(el("div", { id: "limpeza-par-rodape-slot" }));
    renderRodapeParados();
  }

  function renderRodapeParados() {
    const slot = $("#limpeza-par-rodape-slot");
    if (!slot) return;
    const sel = LZ.parados.filter(a => LZ.selParados.has(a.caminho));
    const bytes = sel.reduce((s, a) => s + a.disco, 0);
    slot.innerHTML = "";
    slot.appendChild(rodapeAcoes(sel.length, bytes, sel.length && sel.every(a => a.liberavel), sel.some(a => a.nuvem),
      () => liberarLimpeza(sel.map(a => a.caminho), `${sel.length} arquivo(s), ${fmtBytes(bytes)}`),
      () => lixoLimpeza(sel.map(a => a.caminho), `${sel.length} arquivo(s), ${fmtBytes(bytes)}`)));
  }

  $("#limpeza-par-buscar").addEventListener("click", () => buscarParados(false));

  // --- Automático

  function mostrarUltimoAutomatico(u) {
    if (!u || !u.quando) { $("#limpeza-auto-ultimo").textContent = ""; return; }
    const quando = new Date(u.quando * 1000).toLocaleString("pt-BR");
    let t = `Última rodada: ${quando}.`;
    if (u.liberado) t += ` Liberou ${fmtBytes(u.liberado)}.`;
    if (u.parados && u.parados.length) t += ` Achou ${u.parados.length} arquivo(s) grande(s) parado(s).`;
    if (u.erro) t += " Erro: " + u.erro;
    $("#limpeza-auto-ultimo").textContent = t;
  }

  async function carregarConfigLimpeza() {
    try {
      const c = await chamar("limpeza_config");
      $("#limpeza-auto-avisar").checked = !!c.avisar;
      $("#limpeza-auto-mb").value = c.avisar_mb;
      $("#limpeza-auto-dias").value = c.avisar_dias;
      $("#limpeza-auto-liberar").checked = !!c.liberar_auto;
      $("#limpeza-auto-lib-dias").value = c.liberar_dias;
      $("#limpeza-auto-hora").value = c.hora;
      status("#limpeza-auto-status", c.agendado ? `Ligado: roda todo dia às ${c.hora}h.` : "Desligado.");
    } catch (e) {}
  }

  $("#limpeza-auto-salvar").addEventListener("click", async () => {
    try {
      const c = await chamar("limpeza_salvar_config", {
        avisar: $("#limpeza-auto-avisar").checked,
        avisar_mb: Number($("#limpeza-auto-mb").value),
        avisar_dias: Number($("#limpeza-auto-dias").value),
        liberar_auto: $("#limpeza-auto-liberar").checked,
        liberar_dias: Number($("#limpeza-auto-lib-dias").value),
        hora: Number($("#limpeza-auto-hora").value),
      });
      status("#limpeza-auto-status", c.agendado ? `Salvo. Roda todo dia às ${c.hora}h, mesmo com o app fechado.` : "Salvo. Automático desligado.", "ok");
      A.feito($("#limpeza-auto-salvar"), "Salvo");
    } catch (e) {
      status("#limpeza-auto-status", "Erro: " + e.message, "erro");
    }
  });

  $("#limpeza-auto-rodar").addEventListener("click", async () => {
    const btn = $("#limpeza-auto-rodar");
    btn.disabled = true;
    status("#limpeza-auto-status", "Rodando… (pode levar alguns minutos)");
    try {
      const u = await chamar("limpeza_rodar_agora");
      mostrarUltimoAutomatico(u);
      status("#limpeza-auto-status", "Pronto. O resumo também aparece nas notificações do Mac.", "ok");
      carregarResumoLimpeza();
    } catch (e) {
      status("#limpeza-auto-status", "Erro: " + e.message, "erro");
    } finally {
      btn.disabled = false;
    }
  });

  $all("#limpeza-subabas .subaba-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const nova = $("#limpeza-sub-" + btn.dataset.limpezaSub);
      escolherSub(btn, $(".limpeza-sub.ativa"), nova, () => $all(".limpeza-sub").forEach(c => c.classList.toggle("ativa", c === nova)));
    });
  });

  $all('.aba-btn[data-aba="limpeza"]').forEach(btn => btn.addEventListener("click", () => {
    if (LZ.carregou) return;
    LZ.carregou = true;
    carregarResumoLimpeza();
    carregarConfigLimpeza();
  }));

  // ============================================================= boot

  function iniciar() {
    chamar("versao_atual").then(v => { $("#versao-rodape").textContent = "v" + v; }).catch(() => {});
    chamar("obter_cores").then(cores => {
      coresSalvas = cores;
      pintar(cores, false);
      return chamar("obter_modo_escuro");
    }).then(r => {
      modoEscuro = modoEscuroSalvo = !!(r && r.modo_escuro);
      pintar(coresSalvas, modoEscuro);
    }).catch(() => {});
    chamar("arquivos_iniciais").then(caminhos => {
      if (!caminhos || !caminhos.length) return;
      irParaAba("renomear");
      R.pasta = null;
      R.filtro = "";
      const filtroInput = $("#renomear-filtro");
      if (filtroInput) filtroInput.value = "";
      $("#renomear-pasta-atual").textContent = `${caminhos.length} arquivo(s) recebido(s) do Finder`;
      R.arquivos = caminhos.map(c => ({ caminho: c, nome: c.split("/").pop(), marcado: true }));
      renderListaArquivos();
      atualizarPreviaRenomear();
    }).catch(() => {});
  }
  if (window.pywebview) iniciar();
  else window.addEventListener("pywebviewready", iniciar);

})();
