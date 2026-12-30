/* Golden · Customer Success · casca do aplicativo
   Entrada, permissões, navegação, tema, avisos, gavetas, busca e o movimento.
   Movimento pelas regras do brandbook: curto, decidido, sem enfeite; número conta rápido e termina em ouro;
   a troca de tema é o corte de 56 graus. Quem pede menos movimento no sistema não recebe nenhum. */
(function () {
  'use strict';
  const AP = window.GCSAPP;
  const T = window.GCS_TELAS;
  if (!AP || !T) return;
  const $ = (id) => document.getElementById(id);
  const todos = (sel, raiz) => Array.prototype.slice.call((raiz || document).querySelectorAll(sel));
  const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TITULOS = {
    hoje: 'Hoje', carteira: 'Carteira', ficha: 'Ficha do membro', encontros: 'Encontros e presença', boletim: 'Boletim de sexta',
    indicadores: 'Indicadores', financeiro: 'Financeiro', automacao: 'Fontes de dados', mensagens: 'Mensagens', agenda: 'Agenda e fila',
    avisos: 'Avisos', usuarios: 'Usuários', integracoes: 'Integrações',
  };
  const SO_MASTER = ['usuarios', 'integracoes'];

  // ---------- qual tela aparece ----------
  function mostrar(qual) {
    $('entrada').hidden = qual !== 'entrada';
    $('tela-estado').hidden = qual !== 'estado';
    $('app').hidden = qual !== 'app';
    $('abrindo').dataset.fim = '';
    if (qual === 'entrada') requestAnimationFrame(() => requestAnimationFrame(() => ($('entrada').dataset.pronta = '')));
  }
  function carregando(sim) {
    if (sim) delete $('abrindo').dataset.fim;
    else $('abrindo').dataset.fim = '';
  }
  let aoTentar = null;
  function estado(selo, tom, titulo, texto, tentar) {
    $('estado-selo').textContent = selo;
    $('estado-selo').dataset.tom = tom;
    $('estado-titulo').textContent = titulo;
    $('estado-texto').textContent = texto;
    aoTentar = tentar || null;
    $('estado-tentar').hidden = !tentar;
    mostrar('estado');
  }

  // ---------- avisos no canto ----------
  AP.aviso = function (texto, tom) {
    const caixa = document.querySelector('.gcs-avisos') || $('camadas');
    const p = document.createElement('p');
    p.className = 'ap-aviso';
    p.dataset.tom = tom || 'neutro';
    p.setAttribute('role', tom === 'erro' ? 'alert' : 'status');
    p.textContent = texto;
    caixa.append(p);
    setTimeout(() => p.remove(), tom === 'erro' ? 8000 : 3600);
  };

  // ---------- número que conta rápido e termina em ouro ----------
  AP.numero = function (el, valor) {
    const novo = String(valor);
    const antes = el.dataset.v;
    el.dataset.v = novo;
    if (calmo() || antes === novo || !/^\d+$/.test(novo) || el.closest('[hidden]')) {
      el.textContent = novo;
      return;
    }
    const de = /^\d+$/.test(antes || '') ? Number(antes) : 0;
    const para = Number(novo);
    const dur = Math.min(900, 260 + Math.abs(para - de) * 22);
    const t0 = performance.now();
    cancelAnimationFrame(el._quadro);
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const s = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(de + (para - de) * s));
      if (p < 1) el._quadro = requestAnimationFrame(passo);
      else {
        el.textContent = novo;
        delete el.dataset.contou;
        void el.offsetWidth;
        el.dataset.contou = '';
      }
    };
    el._quadro = requestAnimationFrame(passo);
  };
  AP.depoisDeDesenhar = function (nome, el) {
    if (nome !== 'num' || !el.classList.contains('gcs-kpi-num')) return;
    const v = el.textContent;
    if (/^\d+$/.test(v) && !el.classList.contains('dash-skeleton')) AP.numero(el, v);
    const pai = el.closest('#kpi-pagamento, #kpi-saude');
    if (pai) {
      if (Number(v) > 0) el.dataset.alerta = '';
      else delete el.dataset.alerta;
    }
  };

  // ---------- gaveta lateral ----------
  AP.gaveta = function (op) {
    const antes = document.activeElement;
    const fundo = document.createElement('div');
    fundo.className = 'gaveta-fundo';
    const g = document.createElement('div');
    g.className = 'gaveta';
    g.setAttribute('role', 'dialog');
    g.setAttribute('aria-modal', 'true');
    g.setAttribute('aria-label', op.titulo);
    const topo = document.createElement('div');
    topo.className = 'gaveta-topo';
    const h = document.createElement('h2');
    h.className = 'gaveta-titulo';
    h.textContent = op.titulo;
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'ap-icone';
    x.setAttribute('aria-label', 'Fechar');
    x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
    topo.append(h, x);
    const corpo = document.createElement('div');
    corpo.className = 'gaveta-corpo';
    corpo.append(op.corpo);
    const pe = document.createElement('div');
    pe.className = 'gaveta-pe';
    const api = {
      fechar: () => {
        document.removeEventListener('keydown', tecla, true);
        fundo.remove();
        if (antes && antes.focus && document.contains(antes)) antes.focus({ preventScroll: true });
      },
    };
    const cancelar = document.createElement('button');
    cancelar.type = 'button';
    cancelar.className = 'ap-btn ap-btn-ter';
    cancelar.textContent = 'Fechar';
    cancelar.addEventListener('click', api.fechar);
    pe.append(cancelar);
    (op.acoes || []).slice().reverse().forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ap-btn ' + (a.classe || '');
      b.textContent = a.rotulo;
      let armado = !a.confirma;
      b.addEventListener('click', async () => {
        if (!armado) {
          armado = true;
          b.textContent = a.confirma;
          setTimeout(() => {
            armado = false;
            b.textContent = a.rotulo;
          }, 4000);
          return;
        }
        b.dataset.ocupado = '';
        try {
          await a.aoClicar(api, b);
        } finally {
          delete b.dataset.ocupado;
        }
      });
      pe.append(b);
    });
    g.append(topo, corpo, pe);
    fundo.append(g);
    function tecla(ev) {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        api.fechar();
      } else if (ev.key === 'Tab') {
        const foco = todos('button, [href], input, select, textarea', g).filter((e) => !e.disabled && !e.hidden && e.offsetParent !== null);
        if (!foco.length) return;
        const primeiro = foco[0];
        const ultimo = foco[foco.length - 1];
        if (ev.shiftKey && document.activeElement === primeiro) {
          ev.preventDefault();
          ultimo.focus();
        } else if (!ev.shiftKey && document.activeElement === ultimo) {
          ev.preventDefault();
          primeiro.focus();
        }
      }
    }
    x.addEventListener('click', api.fechar);
    fundo.addEventListener('mousedown', (ev) => {
      if (ev.target === fundo) api.fechar();
    });
    document.addEventListener('keydown', tecla, true);
    $('camadas').append(fundo);
    const primeiroCampo = corpo.querySelector('input:not([type=checkbox]), textarea, select');
    (primeiroCampo || x).focus({ preventScroll: true });
    aplicarPede();
    return api;
  };

  // ---------- permissões na tela (o banco é quem barra de verdade) ----------
  function aplicarPede() {
    const eu = AP.eu || {};
    todos('[data-pede="master"]').forEach((e) => {
      e.hidden = !eu.master;
    });
    todos('[data-pede="editar"]').forEach((e) => {
      if ('disabled' in e) e.disabled = !eu.editar;
      if (!eu.editar) e.title = 'Seu acesso é só de leitura.';
      else if (e.title === 'Seu acesso é só de leitura.') e.removeAttribute('title');
    });
  }
  function aplicarPermissoes() {
    const eu = AP.eu || {};
    const nome = eu.nome || eu.email || 'Sem nome';
    $('eu-nome').textContent = nome;
    $('eu-papel').textContent = eu.master ? 'Administrador master' : eu.editar ? 'Customer Success' : 'Leitura';
    $('eu-iniciais').textContent = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
    $('faixa-leitura').hidden = !!eu.editar;
    const raiz = $('gcs');
    if (eu.editar) delete raiz.dataset.leitura;
    else raiz.dataset.leitura = '';
    // quem só lê não encontra campo de registro aberto
    todos('.gcs form.gcs-form input, .gcs form.gcs-form select, .gcs form.gcs-form textarea, .gcs form.gcs-form button, #checks input, #checks-ciclo input, #g-arquivo').forEach((c) => {
      if (c.closest('#form-mensagem') && !c.matches('[type=submit]')) return;
      if (!eu.editar) c.disabled = true;
    });
    aplicarPede();
  }

  // ---------- navegação ----------
  function marcador(parado) {
    const m = $('nav-marcador');
    const b = document.querySelector('.nav .gcs-aba[aria-selected="true"]');
    if (!m) return;
    if (!b || b.hidden) {
      m.style.height = '0px';
      return;
    }
    if (parado) m.dataset.parado = '';
    m.style.setProperty('--y', b.offsetTop + 'px');
    m.style.height = b.offsetHeight + 'px';
    if (parado) requestAnimationFrame(() => delete m.dataset.parado);
  }
  function entrar(sec) {
    if (calmo() || !sec) return;
    const pecas = [];
    Array.prototype.forEach.call(sec.children, (c) => {
      if (c.hidden) return;
      if (c.matches('.gcs-grade, .gcs-colunas, .gcs-hoje, .gcs-duas, .msg-grade, .int-grade')) Array.prototype.push.apply(pecas, Array.prototype.filter.call(c.children, (x) => !x.hidden));
      else pecas.push(c);
    });
    pecas.slice(0, 14).forEach((p, i) => {
      p.classList.remove('entra');
      p.style.setProperty('--i', i);
    });
    void sec.offsetWidth;
    pecas.slice(0, 14).forEach((p) => p.classList.add('entra'));
    sec.dataset.entrou = '';
    clearTimeout(sec._t);
    sec._t = setTimeout(() => {
      delete sec.dataset.entrou;
      pecas.forEach((p) => p.classList.remove('entra'));
    }, 1300);
  }
  function aoAbrir(aba, semEntrada) {
    const eu = AP.eu || {};
    if (SO_MASTER.indexOf(aba) >= 0 && AP.eu && !eu.master) {
      T.abrir('hoje');
      AP.aviso('Você não tem permissão para acessar esta área.', 'erro');
      return;
    }
    $('titulo').textContent = TITULOS[aba] || 'Painel';
    document.title = (TITULOS[aba] || 'Painel') + ' · Golden CS';
    marcador(false);
    fecharMenu();
    todos('.barra-baixo .gcs-aba').forEach((b) => (b.tabIndex = 0));
    const palco = document.scrollingElement || document.documentElement;
    if (palco.scrollTop > 0) palco.scrollTop = 0;
    if (!semEntrada) entrar($(aba));
    aplicarPede();
  }
  document.addEventListener('gcs:aba', (ev) => aoAbrir(ev.detail, !dentro));
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('.gcs-aba');
    if (b && !$('gcs').contains(b)) T.abrir(b.dataset.aba);
  });
  $('nav-lista').addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    const bs = todos('.nav .gcs-aba').filter((b) => !b.hidden);
    const i = bs.indexOf(document.activeElement);
    if (i < 0) return;
    const prox = bs[(i + (ev.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length];
    ev.preventDefault();
    T.abrir(prox.dataset.aba);
    prox.focus();
  });
  function abrirMenu() {
    $('app').dataset.menu = 'aberto';
    $('bt-menu').setAttribute('aria-expanded', 'true');
    marcador(true);
  }
  function fecharMenu() {
    delete $('app').dataset.menu;
    $('bt-menu').setAttribute('aria-expanded', 'false');
  }
  $('bt-menu').addEventListener('click', abrirMenu);
  $('bt-mais').addEventListener('click', abrirMenu);
  $('veu').addEventListener('click', fecharMenu);
  window.addEventListener('resize', () => marcador(true));

  // ---------- tema: a troca é o corte ----------
  function trocarTema() {
    const raiz = document.documentElement;
    const novo = raiz.dataset.tema === 'claro' ? 'escuro' : 'claro';
    const aplicar = () => {
      raiz.dataset.tema = novo;
      try {
        localStorage.setItem('gcs-tema', novo);
      } catch (e) {
        /* sem armazenamento, o tema vale até fechar */
      }
    };
    if (!calmo() && document.startViewTransition) document.startViewTransition(aplicar);
    else aplicar();
  }
  $('bt-tema').addEventListener('click', trocarTema);

  // ---------- atualizar ----------
  async function atualizar() {
    const b = $('bt-atualizar');
    b.dataset.girando = '';
    try {
      await AP.carregar();
      $('faixa-rede').hidden = true;
    } catch (e) {
      falhaRede(e);
    } finally {
      delete b.dataset.girando;
    }
  }
  function falhaRede(e) {
    if (e && e.codigo === 'sessao') return sair();
    $('faixa-rede-texto').textContent = (e && e.message) || '';
    $('faixa-rede').hidden = false;
  }
  $('bt-atualizar').addEventListener('click', atualizar);
  $('bt-rede').addEventListener('click', atualizar);

  // ---------- busca rápida ----------
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function abrirBusca() {
    if ($('busca-fundo')) return;
    const fundo = document.createElement('div');
    fundo.className = 'busca-fundo';
    fundo.id = 'busca-fundo';
    const caixa = document.createElement('div');
    caixa.className = 'busca';
    caixa.setAttribute('role', 'dialog');
    caixa.setAttribute('aria-label', 'Buscar membro ou seção');
    const campo = document.createElement('input');
    campo.className = 'busca-campo';
    campo.type = 'search';
    campo.placeholder = 'Nome do membro ou seção do painel';
    campo.setAttribute('aria-label', 'Buscar');
    campo.autocomplete = 'off';
    const lista = document.createElement('ul');
    lista.className = 'busca-lista';
    lista.setAttribute('role', 'listbox');
    caixa.append(campo, lista);
    fundo.append(caixa);
    let itens = [];
    let sel = 0;
    const fechar = () => fundo.remove();
    const escolher = (it) => {
      fechar();
      if (!it) return;
      if (it.mid) T.abrirFicha(it.mid, false);
      else T.abrir(it.aba);
    };
    const pintar = () => {
      const q = semAcento(campo.value.trim());
      const eu = AP.eu || {};
      const secoes = Object.keys(TITULOS)
        .filter((a) => eu.master || SO_MASTER.indexOf(a) < 0)
        .map((a) => ({ aba: a, t: TITULOS[a], s: 'Seção' }));
      const ms = (AP.linhas('membros') || []).map((m) => ({ mid: m.mid, t: m.membro, s: [m.nivel, m.status_txt].filter(Boolean).join(' · ') }));
      itens = (q ? ms.concat(secoes).filter((it) => semAcento(it.t).indexOf(q) >= 0) : secoes).slice(0, 12);
      sel = Math.min(sel, Math.max(0, itens.length - 1));
      lista.replaceChildren();
      if (!itens.length) {
        const li = document.createElement('li');
        li.className = 'busca-vazio';
        li.textContent = 'Nada encontrado com esse nome.';
        lista.append(li);
        return;
      }
      itens.forEach((it, i) => {
        const li = document.createElement('li');
        li.className = 'busca-item';
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', i === sel ? 'true' : 'false');
        const a = document.createElement('span');
        a.textContent = it.t;
        const b = document.createElement('small');
        b.textContent = it.s;
        li.append(a, b);
        li.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          escolher(it);
        });
        lista.append(li);
      });
    };
    campo.addEventListener('input', () => {
      sel = 0;
      pintar();
    });
    campo.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        if (itens.length) sel = (sel + (ev.key === 'ArrowDown' ? 1 : itens.length - 1)) % itens.length;
        pintar();
        const li = lista.children[sel];
        if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        escolher(itens[sel]);
      } else if (ev.key === 'Escape') fechar();
    });
    fundo.addEventListener('mousedown', (ev) => {
      if (ev.target === fundo) fechar();
    });
    $('camadas').append(fundo);
    pintar();
    campo.focus();
  }
  $('bt-busca').addEventListener('click', abrirBusca);
  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'k' || ev.key === 'K')) {
      if ($('app').hidden) return;
      ev.preventDefault();
      abrirBusca();
    } else if (ev.key === 'Escape' && $('app').dataset.menu) fecharMenu();
  });

  // ---------- entrada ----------
  const msgEntrada = (id, txt) => {
    const p = $(id);
    p.textContent = txt || '';
    p.hidden = !txt;
  };
  function mostrarEntrada(erro) {
    $('form-entrada').hidden = false;
    $('form-senha').hidden = true;
    msgEntrada('en-erro', erro || '');
    msgEntrada('en-ok', '');
    mostrar('entrada');
    if (!erro) setTimeout(() => $('en-email').focus(), 50);
  }
  function mostrarSenha(email) {
    $('form-entrada').hidden = true;
    $('form-senha').hidden = false;
    $('se-email').value = email || '';
    msgEntrada('se-erro', '');
    mostrar('entrada');
    setTimeout(() => $('se-senha').focus(), 50);
  }
  $('form-entrada').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const email = $('en-email').value.trim().toLowerCase();
    const senha = $('en-senha').value;
    msgEntrada('en-ok', '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return msgEntrada('en-erro', 'Escreva o e-mail completo.');
    if (!senha) return msgEntrada('en-erro', 'Escreva a senha.');
    const b = $('en-entrar');
    b.dataset.ocupado = '';
    b.textContent = 'Entrando';
    msgEntrada('en-erro', '');
    try {
      await AP.entrar(email, senha);
      $('en-senha').value = '';
      await entrarNoApp();
    } catch (e) {
      msgEntrada('en-erro', e.message || 'Não foi possível entrar.');
      mostrar('entrada');
    } finally {
      delete b.dataset.ocupado;
      b.textContent = 'Entrar';
    }
  });
  $('en-esqueci').addEventListener('click', async () => {
    const email = $('en-email').value.trim().toLowerCase();
    msgEntrada('en-ok', '');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      msgEntrada('en-erro', 'Escreva o seu e-mail no campo acima e toque de novo em Esqueci minha senha.');
      $('en-email').focus();
      return;
    }
    msgEntrada('en-erro', '');
    try {
      await AP.pedirSenha(email);
      msgEntrada('en-ok', 'Se esse e-mail tiver conta, chega uma mensagem com o link para criar uma senha nova. Se não chegar em alguns minutos, peça um link de primeiro acesso ao administrador.');
    } catch (e) {
      msgEntrada('en-erro', e.message);
    }
  });
  $('form-senha').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const a = $('se-senha').value;
    const r = $('se-repete').value;
    if (a.length < 8 || !/[A-Za-z]/.test(a) || !/\d/.test(a)) return msgEntrada('se-erro', 'Use pelo menos 8 caracteres, com letras e números.');
    if (a !== r) return msgEntrada('se-erro', 'As duas senhas não estão iguais.');
    const b = $('se-salvar');
    b.dataset.ocupado = '';
    msgEntrada('se-erro', '');
    try {
      await AP.definirSenha(a);
      $('se-senha').value = '';
      $('se-repete').value = '';
      modoSenha = false;
      await entrarNoApp();
      AP.aviso('Senha definida. Você já está dentro.', 'ok');
    } catch (e) {
      msgEntrada('se-erro', e.message);
    } finally {
      delete b.dataset.ocupado;
    }
  });
  async function sair() {
    carregando(true);
    await AP.sair();
    location.replace(location.pathname);
  }
  $('bt-sair').addEventListener('click', sair);
  $('estado-sair').addEventListener('click', sair);
  $('estado-tentar').addEventListener('click', () => {
    if (aoTentar) aoTentar();
  });

  // ---------- do login até o painel ----------
  let modoSenha = false;
  let dentro = false;
  async function entrarNoApp() {
    carregando(true);
    let eu;
    try {
      eu = await AP.quemSou();
    } catch (e) {
      if (e.codigo === 'sessao') {
        await AP.sair();
        return mostrarEntrada('Sua sessão terminou. Entre de novo.');
      }
      if (e.codigo === 'sem_banco') return estado('Falta configuração', 'falta', 'O banco do painel ainda não foi instalado', 'O login funcionou, mas as tabelas do painel de CS ainda não existem no Science Play OS. Assim que forem criadas, esta tela abre o painel.', entrarNoApp);
      return estado('Erro', 'falta', 'Não foi possível carregar este módulo', e.message || '', entrarNoApp);
    }
    if (!eu || !eu.ver) {
      return estado('Sem acesso', 'falta', 'Você não tem permissão para acessar esta área', 'A conta ' + ((eu && eu.email) || '') + ' entrou no Science Play OS, mas não tem acesso ao painel de CS do Golden. Peça ao administrador master para liberar.', entrarNoApp);
    }
    aplicarPermissoes();
    mostrar('app');
    AP.pronto = true;
    if (SO_MASTER.indexOf(T.E.aba) >= 0 && !eu.master) T.abrir('hoje');
    else aoAbrir(T.E.aba, true);
    marcador(true);
    try {
      await AP.carregar();
      $('faixa-rede').hidden = true;
    } catch (e) {
      falhaRede(e);
    }
    aplicarPermissoes();
    dentro = true;
    window.dash.setLink(T.E.aba);
    entrar($(T.E.aba));
    AP.avisar('pronto', T.E.aba);
    AP.ligarAoVivo();
  }
  AP.ouvir('dados', aplicarPede);

  async function iniciar() {
    if (!AP.sb) return estado('Erro', 'falta', 'Não foi possível carregar este módulo', 'O navegador não conseguiu iniciar a conexão com o banco. Atualize a página.', () => location.reload());
    const m = /[#&]acesso=([A-Za-z0-9_-]{16,})/.exec(AP.hashInicial);
    try {
      if (m) {
        try {
          history.replaceState(null, '', location.pathname);
        } catch (e) {
          /* endereço fica como está */
        }
        const s = await AP.abrirLink(m[1]);
        modoSenha = true;
        AP.pronto = true;
        return mostrarSenha(s && s.user ? s.user.email : '');
      }
      const sessao = await AP.sessao();
      AP.pronto = true;
      if (AP.recuperacao || /[#&]type=recovery/.test(AP.hashInicial)) modoSenha = !!sessao;
      if (modoSenha) return mostrarSenha(sessao && sessao.user ? sessao.user.email : '');
      if (!sessao) return mostrarEntrada();
      await entrarNoApp();
    } catch (e) {
      AP.pronto = true;
      mostrarEntrada(e.message || 'Não foi possível abrir o painel.');
    }
  }
  AP.ouvir('sessao', (s) => {
    if (s.evento === 'PASSWORD_RECOVERY' && AP.pronto && !dentro) {
      modoSenha = true;
      mostrarSenha(s.email);
    } else if (s.evento === 'SIGNED_OUT' && dentro) location.replace(location.pathname);
  });
  iniciar();
})();
