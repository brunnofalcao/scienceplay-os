/* Golden · Customer Success · núcleo
   Conversa com o banco (Supabase do Science Play OS) e entrega os dados às telas.
   As telas do painel falam com dois objetos: dash (dados, cálculos e desenhos) e claude.use('db') (registros de CS).
   Aqui os dois existem de verdade, por cima das tabelas gcs_ com segurança por linha. */
(function () {
  'use strict';
  const cfg = window.GCS_CONFIG || {};
  const AP = (window.GCSAPP = { cfg: cfg, eu: null, pronto: false, hashInicial: String(location.hash || '') });
  const copia = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

  let sb = null;
  try {
    sb = window.supabase.createClient(cfg.url, cfg.chave, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'golden-cs' },
    });
  } catch (e) {
    console.error('Não foi possível iniciar o cliente do banco.', e);
  }
  AP.sb = sb;

  // ---------- avisos entre as partes do aplicativo ----------
  AP.avisar = (nome, detalhe) => document.dispatchEvent(new CustomEvent('gcs:' + nome, { detail: detalhe }));
  AP.ouvir = (nome, fn) => document.addEventListener('gcs:' + nome, (ev) => fn(ev.detail));

  // ---------- erros em português ----------
  function Erro(msg, codigo) {
    const e = new Error(msg);
    e.codigo = codigo || '';
    e.amigavel = true;
    return e;
  }
  function erroDe(error) {
    if (!error) return Erro('Não foi possível concluir.');
    if (error.amigavel) return error;
    const msg = String(error.message || error.msg || error.error_description || error);
    const cod = String(error.code || error.error_code || '');
    if (cod === '42501' || /row-level security|permission denied/i.test(msg)) return Erro('Você não tem permissão para fazer isso.', 'permissao');
    if (cod === 'P0001' || cod === 'P0002') return Erro(msg, 'regra');
    if (cod === '23505') return Erro('Já existe um registro com esse identificador.', 'duplicado');
    if (cod === '23514' || cod === '23502') return Erro('Algum campo ficou com valor que o painel não aceita. Revise e tente de novo.', 'campo');
    if (cod === 'PGRST202' || cod === '42883' || cod === 'PGRST205' || cod === '42P01') return Erro('Falta configuração: o banco do painel ainda não foi instalado.', 'sem_banco');
    if (cod === 'PGRST301' || /jwt expired|invalid jwt/i.test(msg)) return Erro('Sua sessão terminou. Entre de novo.', 'sessao');
    if (/failed to fetch|networkerror|load failed|fetch/i.test(msg)) return Erro('Sem conexão com o banco. Confira a internet e tente de novo.', 'rede');
    return Erro(msg || 'Não foi possível concluir.', cod);
  }
  function erroAuth(error) {
    const msg = String((error && (error.message || error.msg)) || '');
    const cod = String((error && (error.code || error.error_code)) || '');
    if (cod === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return Erro('E-mail ou senha não conferem.', 'credenciais');
    if (cod === 'email_not_confirmed' || /email not confirmed/i.test(msg)) return Erro('Este e-mail ainda não foi confirmado. Peça ao administrador para confirmar o seu acesso.', 'nao_confirmado');
    if (cod === 'over_request_rate_limit' || cod === 'over_email_send_rate_limit' || /rate limit|too many/i.test(msg)) return Erro('Muitas tentativas em pouco tempo. Espere um minuto e tente de novo.', 'limite');
    if (cod === 'weak_password' || /password should be|weak password/i.test(msg)) return Erro('Essa senha é fraca demais. Use pelo menos 8 caracteres, com letras e números.', 'senha_fraca');
    if (cod === 'same_password' || /different from the old password/i.test(msg)) return Erro('Escolha uma senha diferente da anterior.', 'senha_igual');
    if (cod === 'otp_expired' || /expired|invalid.*token|token.*invalid/i.test(msg)) return Erro('Este link de acesso já foi usado ou venceu. Peça um novo ao administrador.', 'link');
    if (/failed to fetch|networkerror|load failed/i.test(msg)) return Erro('Sem conexão. Confira a internet e tente de novo.', 'rede');
    return Erro(msg || 'Não foi possível entrar.', cod);
  }
  AP.erroDe = erroDe;

  // ---------- dash: fontes, cálculos e desenhos ----------
  const fontes = {};
  const calcs = {};
  const desenhos = {};
  const ouvintes = [];
  const memo = {};
  let versao = 0;
  const CARREGANDO = { status: 'loading', data: [] };

  function data(id) {
    const c = calcs[id];
    if (!c) return fontes[id] || CARREGANDO;
    const m = memo[id];
    if (m && m.v === versao) return m.r;
    const ins = c.inputs.map(data);
    let r;
    if (ins.some((d) => d.status !== 'ok')) r = { status: ins.some((d) => d.status === 'error') ? 'error' : 'loading', data: null };
    else {
      try {
        r = { status: 'ok', data: c.fn.apply(null, ins.map((d) => d.data)) };
      } catch (e) {
        console.error('Cálculo ' + id + ' falhou.', e);
        r = { status: 'error', data: null };
      }
    }
    memo[id] = { v: versao, r: r };
    return r;
  }
  function rodar(nome) {
    const fn = desenhos[nome];
    if (!fn) return;
    document.querySelectorAll('[data-draw="' + nome + '"]').forEach((el) => {
      if (el.closest('[hidden]')) return;
      if (el.parentElement && el.parentElement.closest('[data-draw]')) return;
      try {
        fn(el);
      } catch (e) {
        console.error('Desenho ' + nome + ' falhou.', e);
      }
      if (AP.depoisDeDesenhar) AP.depoisDeDesenhar(nome, el);
    });
  }
  let pedido = 0;
  function tudo() {
    versao += 1;
    ouvintes.forEach((f) => {
      try {
        f();
      } catch (e) {
        console.error('Ouvinte de dados falhou.', e);
      }
    });
    Object.keys(desenhos).forEach(rodar);
    AP.avisar('dados');
  }
  // vários avisos seguidos viram um redesenho só
  function tudoLogo() {
    cancelAnimationFrame(pedido);
    pedido = requestAnimationFrame(tudo);
  }
  window.dash = {
    data: data,
    calc: (id, def) => {
      calcs[id] = def;
    },
    loader: () => {},
    draw: (nome, fn) => {
      if (fn) desenhos[nome] = fn;
      else rodar(nome);
    },
    onData: (fn) => {
      ouvintes.push(fn);
      try {
        fn();
      } catch (e) {
        console.error('Ouvinte de dados falhou.', e);
      }
    },
    colors: ['var(--serie-1)', 'var(--serie-2)', 'var(--serie-3)', 'var(--serie-4)'],
    params: () => ({}),
    setParams: () => {},
    resetParams: () => {},
    refresh: () => AP.carregar(),
    // o endereço só muda depois que a entrada terminou de ler o link de acesso
    setLink: (aba) => {
      if (!AP.pronto) return;
      try {
        if (location.hash !== '#' + aba) history.replaceState(null, '', '#' + aba);
      } catch (e) {
        /* endereço fica como está */
      }
    },
  };
  AP.redesenhar = tudo;
  AP.publicar = (id, linhas) => {
    fontes[id] = { status: 'ok', data: linhas };
  };
  AP.falhou = (id) => {
    fontes[id] = { status: 'error', data: null };
  };
  AP.linhas = (id) => {
    const d = data(id);
    return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : null;
  };

  // ---------- leitura do banco ----------
  const TABELAS = {
    gcs_membros: () => sb.from('gcs_membros').select('*').order('membro'),
    gcs_docs: () => sb.from('gcs_docs').select('colecao,id,dados'),
    gcs_hotmart: () => sb.from('gcs_hotmart').select('mid,conta,ultimo_acesso,acessos,engajamento'),
    gcs_zoom: () => sb.from('gcs_zoom').select('reuniao,data,hora,minutos,titulo,anfitriao,participantes,nome').order('id'),
    gcs_modelos: () => sb.from('gcs_modelos').select('*').order('nome'),
    gcs_regras: () => sb.from('gcs_regras').select('*').order('ordem'),
    gcs_fila: () => sb.from('gcs_fila').select('*').order('agendado_para', { ascending: false }).limit(600),
    gcs_config: () => sb.from('gcs_config').select('chave,valor'),
  };
  const docs = { fichas: {}, encontros: {}, apelidos: {}, grupo: {} };
  function publicarDocs() {
    Object.keys(docs).forEach((col) => {
      AP.publicar(
        col,
        Object.keys(docs[col])
          .sort()
          .map((id) => Object.assign({ id: id }, copia(docs[col][id])))
      );
    });
  }
  function receber(tabela, linhas) {
    if (tabela === 'gcs_membros') AP.publicar('carteira', linhas);
    else if (tabela === 'gcs_hotmart') AP.publicar('hotmart', linhas);
    else if (tabela === 'gcs_zoom') AP.publicar('zoom', linhas);
    else if (tabela === 'gcs_modelos') AP.publicar('modelos', linhas);
    else if (tabela === 'gcs_regras') AP.publicar('regras', linhas);
    else if (tabela === 'gcs_fila') AP.publicar('fila', linhas);
    else if (tabela === 'gcs_config') {
      const c = {};
      linhas.forEach((l) => {
        c[l.chave] = l.valor;
      });
      AP.config = c;
      AP.publicar('config', [c]);
    } else if (tabela === 'gcs_docs') {
      Object.keys(docs).forEach((col) => {
        docs[col] = {};
      });
      linhas.forEach((l) => {
        if (docs[l.colecao]) docs[l.colecao][l.id] = l.dados || {};
      });
      publicarDocs();
    }
  }
  async function ler(tabela) {
    const { data: linhas, error } = await TABELAS[tabela]();
    if (error) throw erroDe(error);
    return linhas || [];
  }
  AP.lidoEm = 0;
  AP.carregar = async function () {
    const nomes = Object.keys(TABELAS);
    const res = await Promise.all(nomes.map((t) => ler(t).then((l) => ({ ok: true, l: l }), (e) => ({ ok: false, e: e }))));
    const falha = res.find((r) => !r.ok);
    if (falha && nomes.every((t, i) => !res[i].ok)) throw falha.e;
    nomes.forEach((t, i) => {
      if (res[i].ok) receber(t, res[i].l);
      else {
        console.error('Leitura de ' + t + ' falhou.', res[i].e);
        ({ gcs_membros: ['carteira'], gcs_hotmart: ['hotmart'], gcs_zoom: ['zoom'], gcs_modelos: ['modelos'], gcs_regras: ['regras'], gcs_fila: ['fila'], gcs_config: ['config'], gcs_docs: Object.keys(docs) })[t].forEach(AP.falhou);
      }
    });
    AP.lidoEm = Date.now();
    tudo();
    if (falha) throw falha.e;
  };
  const esperaTabela = {};
  AP.recarregar = async function (tabela) {
    receber(tabela, await ler(tabela));
    tudoLogo();
  };
  function recarregarLogo(tabela) {
    clearTimeout(esperaTabela[tabela]);
    esperaTabela[tabela] = setTimeout(() => AP.recarregar(tabela).catch((e) => console.error(e)), 350);
  }

  // ---------- registros de CS: o que as telas chamam de db ----------
  function localDoc(colecao, id, dados) {
    if (!docs[colecao]) return;
    if (dados == null) delete docs[colecao][id];
    else docs[colecao][id] = dados;
    publicarDocs();
    tudo();
  }
  function refDoc(caminho) {
    const p = String(caminho).split('/');
    const colecao = p[2];
    const id = p.slice(3).join('/');
    return {
      id: id,
      path: caminho,
      get: async () => {
        const { data: d, error } = await sb.from('gcs_docs').select('dados').eq('colecao', colecao).eq('id', id).maybeSingle();
        if (error) throw erroDe(error);
        return { id: id, exists: !!d, data: () => (d ? Object.freeze(copia(d.dados)) : undefined), metadata: { fromCache: false, hasPendingWrites: false } };
      },
      set: async (dados) => {
        const { error } = await sb.from('gcs_docs').upsert({ colecao: colecao, id: id, dados: dados }, { onConflict: 'colecao,id' });
        if (error) throw erroDe(error);
        localDoc(colecao, id, copia(dados));
      },
      update: async (pedaco) => {
        const { data: novo, error } = await sb.rpc('gcs_doc_mesclar', { p_colecao: colecao, p_id: id, p_pedaco: pedaco });
        if (error) throw erroDe(error);
        localDoc(colecao, id, novo);
      },
      delete: async () => {
        const { data: fora, error } = await sb.from('gcs_docs').delete().eq('colecao', colecao).eq('id', id).select('id');
        if (error) throw erroDe(error);
        if (!fora || !fora.length) throw Erro('Você não tem permissão para fazer isso.', 'permissao');
        localDoc(colecao, id, null);
      },
    };
  }
  window.claude = {
    use: async (nome) => (nome === 'db' && sb ? { doc: refDoc } : null),
  };

  // ---------- gravações dos módulos novos ----------
  const comFiltro = (q, filtro) => {
    Object.keys(filtro || {}).forEach((k) => {
      q = q.eq(k, filtro[k]);
    });
    return q;
  };
  AP.incluir = async function (tabela, linha) {
    const { data: l, error } = await sb.from(tabela).insert(linha).select();
    if (error) throw erroDe(error);
    await AP.recarregar(tabela);
    return l && l[0];
  };
  AP.alterar = async function (tabela, filtro, pedaco) {
    const { data: l, error } = await comFiltro(sb.from(tabela).update(pedaco), filtro).select();
    if (error) throw erroDe(error);
    if (!l || !l.length) throw Erro('Você não tem permissão para fazer isso.', 'permissao');
    await AP.recarregar(tabela);
    return l[0];
  };
  AP.apagar = async function (tabela, filtro) {
    const { data: l, error } = await comFiltro(sb.from(tabela).delete(), filtro).select();
    if (error) throw erroDe(error);
    if (!l || !l.length) throw Erro('Você não tem permissão para fazer isso.', 'permissao');
    await AP.recarregar(tabela);
  };
  AP.rpc = async function (nome, args) {
    const { data: r, error } = await sb.rpc(nome, args || {});
    if (error) throw erroDe(error);
    return r;
  };
  // funções do servidor que usam a chave de serviço (criar pessoa, link de primeiro acesso)
  AP.funcao = async function (nome, corpo) {
    let r;
    try {
      r = await sb.functions.invoke(nome, { body: corpo });
    } catch (e) {
      throw erroDe(e);
    }
    if (r.error) {
      const resp = r.error.context;
      let det = null;
      try {
        if (resp && typeof resp.json === 'function') det = await resp.json();
      } catch (e) {
        det = null;
      }
      if (resp && resp.status === 404) throw Erro('Falta configuração: a função de acessos ainda não foi publicada no servidor.', 'sem_funcao');
      if (det && det.erro) throw Erro(det.erro, det.codigo || 'funcao');
      if (/failed to send|fetch/i.test(String(r.error.message))) throw Erro('Falta configuração: a função de acessos ainda não foi publicada no servidor.', 'sem_funcao');
      throw erroDe(r.error);
    }
    return r.data;
  };

  // ---------- entrada ----------
  AP.sessao = async () => {
    const { data: d, error } = await sb.auth.getSession();
    if (error) throw erroAuth(error);
    return d.session;
  };
  AP.entrar = async (email, senha) => {
    const { data: d, error } = await sb.auth.signInWithPassword({ email: email, password: senha });
    if (error) throw erroAuth(error);
    return d.session;
  };
  AP.sair = async () => {
    desligarAoVivo();
    try {
      await sb.auth.signOut({ scope: 'local' });
    } catch (e) {
      /* a sessão local some de qualquer jeito */
    }
    AP.eu = null;
  };
  AP.pedirSenha = async (email) => {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw erroAuth(error);
  };
  AP.abrirLink = async (token) => {
    const { data: d, error } = await sb.auth.verifyOtp({ token_hash: token, type: 'recovery' });
    if (error) throw erroAuth(error);
    return d.session;
  };
  AP.definirSenha = async (senha) => {
    const { error } = await sb.auth.updateUser({ password: senha });
    if (error) throw erroAuth(error);
  };
  AP.quemSou = async () => {
    const { data: eu, error } = await sb.rpc('gcs_eu');
    if (error) throw erroDe(error);
    AP.eu = eu || null;
    return AP.eu;
  };
  // o aviso sai fora da chamada do cliente, para ninguém consultar o banco no meio dela
  if (sb) {
    sb.auth.onAuthStateChange((evento, sessao) => {
      if (evento === 'PASSWORD_RECOVERY') AP.recuperacao = true;
      const email = sessao && sessao.user ? sessao.user.email : '';
      setTimeout(() => AP.avisar('sessao', { evento: evento, email: email }), 0);
    });
  }

  // ---------- ao vivo: quem está com o painel aberto vê o que o outro registrou ----------
  let canal = null;
  function ligarAoVivo() {
    if (!cfg.tempoReal || canal) return;
    try {
      canal = sb.channel('golden-cs');
      ['gcs_docs', 'gcs_membros', 'gcs_fila', 'gcs_modelos', 'gcs_regras'].forEach((t) => {
        canal.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => recarregarLogo(t));
      });
      canal.subscribe((estado) => {
        AP.aoVivo = estado === 'SUBSCRIBED';
        AP.avisar('ao-vivo', AP.aoVivo);
      });
    } catch (e) {
      console.warn('Atualização ao vivo indisponível.', e);
    }
  }
  function desligarAoVivo() {
    if (!canal) return;
    try {
      sb.removeChannel(canal);
    } catch (e) {
      /* canal já fechado */
    }
    canal = null;
  }
  AP.ligarAoVivo = ligarAoVivo;

  // volta para a aba do navegador: confere se algo mudou; virou o dia: refaz as contas
  let diaVisto = new Date().toDateString();
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !AP.eu || !AP.eu.ver) return;
    if (Date.now() - AP.lidoEm > 120000) AP.carregar().catch((e) => console.error(e));
  });
  setInterval(() => {
    const d = new Date().toDateString();
    if (d !== diaVisto && AP.eu) {
      diaVisto = d;
      tudo();
    }
  }, 60000);
})();
