// Movimento do Utilitário — mesmas curvas, durações e padrões do APP TEMPO.
// A tela já nasce pronta: se uma animação falhar, o resultado continua certo.
// Só transform, opacity e clip-path, fora a altura da caixa que troca de conteúdo.
window.Anima = (function () {
  "use strict";

  const ENTRA = "cubic-bezier(.16, .9, .3, 1)", ACELERA = "cubic-bezier(.6, 0, .9, .35)", DOIS = "cubic-bezier(.65, 0, .35, 1)";
  const MOLA = "cubic-bezier(.25, 1.45, .45, 1)";
  const calmo = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pode = () => !calmo.matches && !!Element.prototype.animate;
  const anima = (el, quadros, ms, op) => el.animate(quadros, Object.assign({ duration: ms, easing: ENTRA, fill: "backwards" }, op));
  const naTela = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
  const io = k => { k = Math.min(1, Math.max(0, k)); return k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2; };

  const TIQUE = '<svg class="an-tique" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function desenha(el, delay) {
    const p = el.querySelector(".an-tique path");
    if (p && pode()) anima(p, [{ strokeDashoffset: "24px" }, { strokeDashoffset: "0px" }], 320, { delay: delay || 0, easing: "ease-out" });
  }

  // ------------------------------------------------ itens que entram em cascata
  function cascata(itens, op) {
    op = op || {};
    if (!pode()) return;
    const lista = Array.from(itens).filter(naTela).slice(0, op.max || 12);
    const passo = Math.min(op.passo || 45, 400 / (lista.length || 1));
    const de = op.de || "translateY(18px)";
    lista.forEach((x, i) => anima(x, [{ opacity: 0, transform: de }, { opacity: 1, transform: "none" }], op.ms || 400, { delay: (op.delay || 0) + i * passo }));
  }

  // Blocos da tela nova: sobem um depois do outro
  function tela(pagina) {
    const blocos = Array.from(pagina.querySelectorAll(".titulo-pagina, .card, .subabas, .caixa-escura, .previa-tamanho, .previa-detalhe"))
      .filter(b => !(b.parentElement && b.parentElement.closest(".card")));
    cascata(blocos, { de: "translateY(22px)", ms: 460, max: 16 });
  }

  // ---------------------------------------- a marca corre de um botão ao outro
  // Uma camada por cima repete os botões já ligados e é recortada no formato da
  // marca: por isso a letra só inverte onde ela passa.
  function marca(grupo, velho, novo) {
    if (grupo._para) grupo._para();
    if (!pode() || !velho || velho === novo) return;
    const bs = Array.from(grupo.children), caixa = b => ({ x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight });
    // sem isso, a cor lida seria a do começo da transição do CSS
    velho.style.transition = novo.style.transition = "none";
    const a = caixa(velho), z = caixa(novo), W = grupo.clientWidth, H = grupo.clientHeight;
    const est = getComputedStyle(novo), fundo = est.backgroundColor, tinta = est.color;
    velho.style.transition = novo.style.transition = "";
    if (!a.w || !z.w) return;
    const raio = Math.min(parseFloat(est.borderTopLeftRadius) || 0, z.h / 2);
    const cp = document.createElement("div");
    cp.className = "an-cp"; cp.setAttribute("aria-hidden", "true"); cp.inert = true;
    cp.style.cssText = `width:${W}px;height:${H}px;background:${fundo}`;
    bs.forEach(b => {
      const c = b.cloneNode(true), g = caixa(b);
      c.removeAttribute("data-tip"); c.tabIndex = -1;
      c.style.cssText = `position:absolute;margin:0;left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px;background:none;transition:none;color:${tinta}`;
      cp.appendChild(c);
    });
    const direita = z.x > a.x, mix = (p, q, k) => p + (q - p) * k, quadros = [];
    for (let i = 0; i <= 24; i++) {
      const k = i / 24, frente = io(k / .8), tras = io((k - .16) / .84);   // a ponta da frente sai antes
      const e = mix(a.x, z.x, direita ? tras : frente), d = mix(a.x + a.w, z.x + z.w, direita ? frente : tras);
      quadros.push({ clipPath: `inset(${z.y}px ${W - d}px ${H - z.y - z.h}px ${e}px round ${raio}px)` });
    }
    grupo.appendChild(cp); grupo.classList.add("an-corre");
    const an = anima(cp, quadros, 450, { easing: "linear", fill: "both" });
    let t = 0;
    const para = () => { clearTimeout(t); if (grupo._para === para) { grupo._para = null; grupo.classList.remove("an-corre"); } cp.remove(); };
    grupo._para = para; an.onfinish = para; t = setTimeout(para, 700);
  }

  // A caixa é uma só: muda de tamanho e as linhas de dentro trocam
  function trocaCaixa(velha, nova, troca) {
    const de = velha ? velha.offsetHeight : 0;
    troca();
    if (!pode() || !nova || velha === nova) return;
    const ate = nova.offsetHeight;
    if (de && Math.abs(de - ate) > 2 && Math.max(de, ate) < 900)
      anima(nova, [{ height: de + "px", clipPath: "inset(0 round 28px)" }, { height: ate + "px", clipPath: "inset(0 round 28px)" }], 460, { easing: DOIS });
    cascata(nova.children, { de: "translateY(-14px)", ms: 420, delay: 60 });
  }

  // --------------------------------------------------- botões: encolhe e quica
  const ALVOS = ".btn, .btn-icone, .inserter, .remover";
  let preso = null;
  document.addEventListener("pointerdown", e => {
    const b = e.target.closest && e.target.closest(ALVOS);
    if (!b || b.disabled || e.button || !pode()) return;
    const f = Math.min(1, 14 / (.08 * (b.offsetWidth || 1)));   // botão largo quica menos
    const esc = v => `scale(${1 + (v - 1) * f})`;
    preso = { b, esc, a: b.animate([{ transform: "none" }, { transform: esc(.88) }], { duration: 90, easing: "ease-out", fill: "forwards" }) };
  });
  const solta = () => {
    if (!preso) return;
    const { b, esc, a } = preso; preso = null;
    if (b.isConnected) b.animate([.88, 1.08, .97, 1.04, .99, 1].map(v => ({ transform: esc(v) })), { duration: 460, easing: "ease-out" });
    a.cancel();
  };
  ["pointerup", "pointercancel", "dragend", "blur"].forEach(ev => window.addEventListener(ev, solta));

  // O botão vira círculo, desenha o tique e abre em verde
  function feito(btn, texto) {
    if (btn._feito) btn._feito();
    if (!pode() || !naTela(btn)) return 0;
    const c = document.createElement("span"), lado = `calc(50% - ${btn.offsetHeight / 2}px)`;
    c.className = "an-feito"; c.setAttribute("aria-hidden", "true"); c.innerHTML = TIQUE + "<b></b>";
    const nome = c.lastChild; nome.textContent = texto; nome.style.fontWeight = 600;
    const cor = getComputedStyle(btn).backgroundColor, verde = getComputedStyle(document.documentElement).getPropertyValue("--ok").trim();
    btn.disabled = false; btn.appendChild(c); btn.classList.add("an-troca");
    anima(c, [{ clipPath: "inset(0 0 round 999px)", backgroundColor: cor, easing: DOIS }, { clipPath: `inset(0 ${lado} round 999px)`, backgroundColor: cor, offset: .36, easing: ENTRA }, { clipPath: "inset(0 0 round 999px)", backgroundColor: verde }], 620, { easing: "linear" });
    anima(nome, [{ opacity: 0 }, { opacity: 1 }], 200, { delay: 340 });
    anima(c.firstChild, [{ opacity: 0 }, { opacity: 1 }], 100, { delay: 230 });
    desenha(c, 250);
    let t = 0;
    const fim = () => { clearTimeout(t); btn._feito = null; btn.classList.remove("an-troca"); c.remove(); };
    btn._feito = fim;
    t = setTimeout(() => {
      btn.classList.remove("an-troca");
      const s = anima(c, [{ opacity: 1 }, { opacity: 0 }], 260, { easing: "ease-in", fill: "both" });
      s.onfinish = fim; t = setTimeout(fim, 500);
    }, 1400);
    return 860;
  }

  // ------------------------------------------------------- janelas ("Cortina")
  function cortina(box) {
    const H = box.offsetHeight, h = Math.min(H, 72);
    return { fechada: `inset(0px 0px ${H - h}px 0px round 28px)`, aberta: "inset(0px 0px 0px 0px round 28px)", ms: Math.round(Math.min(820, 560 + Math.max(0, H - h) * .7)) };
  }
  function limpa(ov) { clearTimeout(ov._t); (ov._as || []).forEach(a => a.cancel()); ov._as = []; ov.inert = false; }
  function abreJanela(ov) {
    limpa(ov); ov.classList.add("aberto");
    if (!pode()) return;
    const box = ov.firstElementChild, c = cortina(box), pecas = Array.from(box.children).slice(1), passo = Math.min(60, 420 / (pecas.length || 1));
    ov._as = [
      anima(ov, [{ backgroundColor: "rgba(15, 15, 16, 0)" }, { backgroundColor: "rgba(15, 15, 16, .45)" }], 300, { easing: "ease-out" }),
      anima(box, [{ opacity: 0, transform: "translateY(120px)", clipPath: c.fechada, easing: ENTRA }, { opacity: 1, transform: "none", clipPath: c.fechada, offset: .45, easing: DOIS }, { opacity: 1, transform: "none", clipPath: c.aberta }], c.ms, { easing: "linear" }),
    ].concat(pecas.map((x, i) => anima(x, [{ opacity: 0, transform: "translateY(-18px)" }, { opacity: 1, transform: "none" }], 340, { delay: c.ms * .57 + i * passo })));
  }
  function fechaJanela(ov) {
    if (!ov.classList.contains("aberto") || ov.inert) return;
    if (!pode()) { limpa(ov); ov.classList.remove("aberto"); return; }
    const box = ov.firstElementChild, c = cortina(box), cs = getComputedStyle(box);
    const de = { clipPath: cs.clipPath !== "none" ? cs.clipPath : c.aberta, transform: cs.transform, opacity: cs.opacity };
    limpa(ov); ov.inert = true;
    ov._as = [
      anima(box, [Object.assign({ easing: DOIS }, de), { clipPath: c.fechada, transform: "none", opacity: de.opacity, offset: .55, easing: ACELERA }, { clipPath: c.fechada, transform: "translateY(90px)", opacity: 0 }], 440, { easing: "linear", fill: "both" }),
      anima(ov, [{ opacity: 1 }, { opacity: 0 }], 200, { delay: 240, easing: "ease-in", fill: "both" }),
    ];
    ov._t = setTimeout(() => { ov.classList.remove("aberto"); limpa(ov); }, 450);
  }

  // --------------------------------------------- menu suspenso: de cima p/ baixo
  function abreMenu(raiz, painel) {
    clearTimeout(raiz._t); raiz.classList.remove("fechando"); painel.getAnimations && painel.getAnimations().forEach(a => a.cancel());
    raiz.classList.add("aberto");
    if (!pode()) return;
    anima(painel, [{ clipPath: "inset(0px -40px 100% -40px round 20px)" }, { clipPath: "inset(0px -40px -48px -40px round 20px)" }], 300);
    cascata(painel.children, { de: "translateY(-10px)", ms: 280, passo: 25, max: 10 });
  }
  function fechaMenu(raiz, painel) {
    if (!raiz.classList.contains("aberto")) return;
    raiz.classList.remove("aberto");
    if (!pode()) return;
    raiz.classList.add("fechando");
    anima(painel, [{ clipPath: "inset(0px -40px -48px -40px round 20px)", opacity: 1 }, { clipPath: "inset(0px -40px 100% -40px round 20px)", opacity: .4 }], 180, { easing: ACELERA, fill: "both" });
    raiz._t = setTimeout(() => { raiz.classList.remove("fechando"); painel.getAnimations().forEach(a => a.cancel()); }, 190);
  }

  // ---------------------------------------------- blocos que mudam de lugar
  // foto: Map(chave → retângulo). Quem já existia desliza; quem é novo nasce.
  function desliza(foto, atuais) {
    if (!pode()) return;
    atuais.forEach((el, chave) => {
      const de = foto.get(chave), r = el.getBoundingClientRect();
      if (!de) { anima(el, [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "none" }], 320, { easing: MOLA }); return; }
      const dx = de.left - r.left, dy = de.top - r.top;
      if (Math.abs(dx) + Math.abs(dy) > 1) anima(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], 420, { easing: DOIS });
    });
  }

  // O número conta até o valor e termina no texto exato
  function conta(el, valor, formata, ms) {
    cancelAnimationFrame(el._q);
    if (!pode() || !naTela(el)) { el.textContent = formata(valor); return; }
    const t0 = performance.now(), D = ms || 700;
    const passo = t => {
      const k = Math.min(1, Math.max(0, (t - t0) / D));
      el.textContent = formata(valor * (1 - (1 - k) ** 3));
      if (k < 1) el._q = requestAnimationFrame(passo);
    };
    passo(t0);
  }

  // ------------------------------------------------------------------- dicas
  const dica = document.createElement("div");
  dica.className = "dica"; dica.setAttribute("role", "tooltip");
  document.body.appendChild(dica);
  let alvo = null, espera = 0;
  function someDica() { clearTimeout(espera); alvo = null; dica.style.display = "none"; }
  function mostraDica(el) {
    dica.textContent = el.getAttribute("data-tip"); dica.style.display = "block";
    const r = el.getBoundingClientRect(), d = dica.getBoundingClientRect();
    const x = Math.max(8, Math.min(innerWidth - d.width - 8, r.left + r.width / 2 - d.width / 2));
    const y = r.top - d.height - 8 > 8 ? r.top - d.height - 8 : r.bottom + 8;
    dica.style.left = x + "px"; dica.style.top = y + "px";
    if (pode()) anima(dica, [{ opacity: 0, transform: "translateY(4px)" }, { opacity: 1, transform: "none" }], 140);
  }
  function olhaDica(e) {
    const el = e.target.closest && e.target.closest("[data-tip]");
    if (el === alvo) return;
    someDica();
    if (!el || !el.getAttribute("data-tip")) return;
    alvo = el; espera = setTimeout(() => { if (el.isConnected) mostraDica(el); }, 350);
  }
  document.addEventListener("pointerover", olhaDica);
  document.addEventListener("focusin", e => { if (e.target.matches(":focus-visible")) olhaDica(e); });
  ["pointerdown", "keydown", "focusout"].forEach(ev => document.addEventListener(ev, someDica));
  document.addEventListener("scroll", someDica, true);

  return { pode, anima, cascata, tela, marca, trocaCaixa, feito, abreJanela, fechaJanela, abreMenu, fechaMenu, desliza, conta, desenha, TIQUE, ENTRA, DOIS };
})();
