/* Golden · Customer Success · módulos do aplicativo
   Financeiro, criador de mensagens, agenda e fila, avisos, usuários, integrações e cadastro do membro.
   Tudo que grava passa pelo banco, que confere a permissão de quem está conectado. */
(function () {
  'use strict';
  const AP = window.GCSAPP;
  const T = window.GCS_TELAS;
  const G = window.GCS;
  if (!AP || !T || !G) return;

  // ---------- utilitários ----------
  const el = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  };
  const $ = (id) => document.getElementById(id);
  const todos = (sel, raiz) => Array.prototype.slice.call((raiz || document).querySelectorAll(sel));
  const vazio = (nome, sim) => todos('[data-vazio="' + nome + '"]').forEach((p) => (p.hidden = !sim));
  const etq = (txt, tom) => {
    const s = el('span', 'ap-etq', txt);
    if (tom) s.dataset.tom = tom;
    return s;
  };
  const botao = (txt, acao, dados, cls) => {
    const b = el('button', 'gcs-btn ' + (cls || 'gcs-btn-sec ap-btn-mini'), txt);
    b.type = 'button';
    b.dataset.acao = acao;
    Object.keys(dados || {}).forEach((k) => (b.dataset[k] = dados[k]));
    return b;
  };
  const dois = (n) => String(n).padStart(2, '0');
  const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const hhmm = (d) => dois(d.getHours()) + ':' + dois(d.getMinutes());
  const dataPt = (iso) => (iso ? G.fmt(G.dia(iso)) || '' : '');
  const quandoLongo = (d) => DIAS[d.getDay()] + ', ' + G.fmt(d) + ' às ' + hhmm(d);
  const membros = () => AP.linhas('membros') || [];
  const membro = (mid) => membros().find((m) => m.mid === mid) || null;
  const cru = (mid) => (AP.linhas('carteira') || []).find((r) => r.mid === mid) || null;
  const pode = () => !!(AP.eu && AP.eu.editar);
  const master = () => !!(AP.eu && AP.eu.master);
  const erro = (e) => AP.aviso((e && e.message) || 'Não foi possível concluir.', 'erro');
  const EQUIPE = ['Yasmin', 'Brunno', 'Camila Gori', 'Helena'];

  // mesma lista de termos que o banco recusa em mensagem para membro
  const VENDA = /(desconto|promo[cç][aã]o|promocional|oferta|cupom|compre |comprar|adquira|garanta (j[aá] )?(a )?(sua )?vaga|[uú]ltimas vagas|vagas limitadas|[uú]ltima chance|imperd[ií]vel|pre[cç]o especial|condi[cç][aã]o especial|condi[cç][oõ]es especiais|condi[cç][oõ]es de renova[cç][aã]o|black november|black friday|upgrade|suba de n[ií]vel|renove (agora|j[aá])|proposta de renova[cç][aã]o|b[oô]nus exclusivo|indique e ganhe|aproveite|oportunidade [uú]nica|[uú]ltimo lote|virada de lote|pr[eé]-venda|por apenas|% off)/;
  AP.temVenda = (t) => {
    const m = VENDA.exec(String(t || '').toLowerCase());
    return m ? m[1].trim() : '';
  };

  const ROT_CANAL = { whatsapp: 'WhatsApp', email: 'E-mail', helena: 'Helena' };
  const ROT_SIT_MODELO = { rascunho: ['Rascunho', ''], pronto: ['Pronto para uso', 'ouro'], em_analise: ['Em análise na Meta', 'alerta'], aprovado: ['Aprovado na Meta', 'ok'], reprovado: ['Reprovado na Meta', 'risco'] };
  const ROT_SIT_FILA = { aguardando: ['Aguardando', 'ouro'], falta_configuracao: ['Falta configuração', 'alerta'], enviado: ['Enviado', 'ok'], falhou: ['Falhou', 'risco'], cancelado: ['Cancelado', ''] };
  const ROT_RITMO = { na_hora: 'Na hora', resumo_8h: 'Resumo das 8h', boletim_sexta: 'Boletim de sexta', antes_do_evento: 'Antes do encontro' };
  const ROT_GRUPO = { avisos: 'Avisos', agendamentos: 'Agendamentos', jornada: 'Jornada', pagamento: 'Pagamento', datas: 'Datas', equipe: 'Equipe' };

  // caixas de números com a mesma cara das do painel
  function caixas(box, itens) {
    if (box.children.length !== itens.length) {
      box.replaceChildren.apply(
        box,
        itens.map(() => {
          const d = el('div', 'gcs-kpi');
          d.append(el('p', 'gcs-kpi-rot'), el('p', 'gcs-kpi-num'), el('p', 'gcs-kpi-sub'));
          return d;
        })
      );
    }
    itens.forEach((it, i) => {
      const d = box.children[i];
      d.children[0].textContent = it.rot;
      if (AP.numero) AP.numero(d.children[1], it.n);
      else d.children[1].textContent = String(it.n);
      d.children[2].textContent = it.sub || '';
      if (it.alerta && it.n > 0) d.children[1].dataset.alerta = '';
      else delete d.children[1].dataset.alerta;
    });
  }
  function semDados(box, id) {
    const d = window.dash.data(id);
    if (d && d.status === 'ok') return false;
    box.replaceChildren();
    if (d && d.status === 'error') box.append(el(box.tagName === 'TBODY' ? 'tr' : box.tagName === 'UL' ? 'li' : 'p', 'gcs-erro', 'Não foi possível carregar este módulo.'));
    return true;
  }

  // ---------- datas de carga ----------
  window.dash.draw('carga', (e) => {
    const c = AP.config && AP.config.carga;
    e.textContent = c && c[e.dataset.qual] ? dataPt(c[e.dataset.qual]) : 'data não registrada';
  });

  // ============================================================ FINANCEIRO
  const pgTipo = (m) => {
    const pg = m.pagamento || '';
    if (/atraso|recusad|aguardando pagamento/i.test(pg)) return 'problema';
    if (m.cortesia || /cortesia/i.test(pg)) return 'cortesia';
    if (/quitado|em dia/i.test(pg)) return 'em-dia';
    return 'definir';
  };
  const SITUACOES = ['Em dia', 'Quitado', 'Cobrança recusada', 'Em atraso', 'Aguardando pagamento', 'Informar parcelas', 'Sem cobrança no período', 'Cortesia'];
  const ativos = () => membros().filter((m) => m.ativo);
  const filaDe = (mid) => (AP.linhas('fila') || []).filter((f) => f.mid === mid);

  // situação da Hotmart, lida da configuração que a entrada da Hotmart atualiza a cada evento
  const hotmart = () => (AP.config && AP.config.hotmart) || {};
  const quando = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };
  function faixaHotmart() {
    const f = document.getElementById('fin-fonte');
    if (!f) return;
    const h = hotmart();
    const selo = f.querySelector('.ap-selo');
    const tit = f.querySelector('.ap-estado-titulo');
    const txt = f.querySelector('.ap-estado-texto');
    if (h.ligado) {
      selo.dataset.tom = 'ok';
      selo.textContent = 'Ligada';
      tit.textContent = 'Hotmart ligada a este painel';
      txt.textContent = 'Atraso, recusa, regularização, reembolso e cancelamento dos produtos do ecossistema Golden mudam a situação sozinhos. Último aviso da Hotmart: ' + (quando(h.ultimo_contato_em) || 'sem data') + '. O que foi combinado por fora da Hotmart continua sendo ajustado à mão.';
    }
  }
  window.dash.draw('fin-kpis', (box) => {
    faixaHotmart();
    if (semDados(box, 'membros')) return;
    const a = ativos();
    const n = (t) => a.filter((m) => pgTipo(m) === t).length;
    caixas(box, [
      { rot: 'Em dia ou quitado', n: n('em-dia'), sub: 'de ' + a.length + ' com acesso ativo' },
      { rot: 'Com problema', n: n('problema'), sub: 'recusado, em atraso ou aguardando', alerta: true },
      { rot: 'Cobrança a definir', n: n('definir'), sub: 'sem parcelas ou sem cobrança' },
      { rot: 'Cortesias', n: n('cortesia'), sub: 'convidados e cortesias' },
    ]);
  });

  function linhaMembro(m, extra) {
    const li = el('li', 'ap-item');
    const t = el('div', 'ap-linha');
    t.append(T.nomeBotao(m), el('span', 'gcs-chip', m.nivel || 'sem nível'));
    (extra.etiquetas || []).forEach((x) => t.append(x));
    const s = el('div', 'ap-item-s', extra.sub || '');
    const a = el('div', 'ap-item-a');
    (extra.acoes || []).forEach((x) => a.append(x));
    li.append(t, a, s);
    return li;
  }
  window.dash.draw('fin-problemas', (ul) => {
    if (semDados(ul, 'membros')) return;
    const lista = ativos()
      .filter((m) => pgTipo(m) === 'problema')
      .sort((x, y) => (/atraso/i.test(y.pagamento) ? 1 : 0) - (/atraso/i.test(x.pagamento) ? 1 : 0) || x.membro.localeCompare(y.membro));
    ul.replaceChildren.apply(
      ul,
      lista.map((m) => {
        const helena = filaDe(m.mid)
          .filter((f) => f.para_tipo === 'helena')
          .sort((x, y) => String(y.criado_em).localeCompare(String(x.criado_em)))[0];
        const partes = [m.obs_pagto, m.passo_pagto_txt ? 'Próximo passo: ' + m.passo_pagto_txt : ''].filter(Boolean);
        partes.push(
          helena
            ? 'Helena: aviso de ' + G.fmt(new Date(helena.criado_em)) + ' · ' + (helena.situacao === 'enviado' ? 'entregue' : helena.situacao === 'falta_configuracao' ? 'guardado, falta ligar a ponte' : ROT_SIT_FILA[helena.situacao][0].toLowerCase())
            : 'Helena ainda não avisada sobre este caso'
        );
        const b1 = botao('Avisar a Helena', 'fin-helena', { mid: m.mid });
        b1.dataset.pede = 'editar';
        return linhaMembro(m, {
          etiquetas: [etq(m.pagamento, /atraso/i.test(m.pagamento) ? 'risco' : 'alerta')],
          sub: partes.join(' · '),
          acoes: [botao('Mensagem ao membro', 'msg-abrir', { mid: m.mid, modelo: 'parcela' }), b1],
        });
      })
    );
    vazio('fin-problemas', !lista.length);
  });
  window.dash.draw('fin-vencendo', (ul) => {
    if (semDados(ul, 'membros')) return;
    const lista = ativos()
      .filter((m) => !m.cortesia && m.dias_fim != null && m.dias_fim <= 90 && !/^renovad/i.test(m.renovacao || ''))
      .sort((x, y) => x.dias_fim - y.dias_fim);
    ul.replaceChildren.apply(
      ul,
      lista.map((m) =>
        linhaMembro(m, {
          etiquetas: [etq(m.dias_fim < 0 ? 'terminou há ' + -m.dias_fim + ' dias' : m.dias_fim === 0 ? 'termina hoje' : 'faltam ' + m.dias_fim + ' dias', m.dias_fim <= 30 ? 'risco' : m.dias_fim <= 60 ? 'alerta' : 'ouro')],
          sub: 'Fim do ciclo em ' + dataPt(m.fim_ciclo) + ' · renovação: ' + (m.renovacao || 'sem informação'),
        })
      )
    );
    vazio('fin-vencendo', !lista.length);
  });
  window.dash.draw('fin-definir', (ul) => {
    if (semDados(ul, 'membros')) return;
    const lista = ativos().filter((m) => pgTipo(m) === 'definir');
    ul.replaceChildren.apply(
      ul,
      lista.map((m) => linhaMembro(m, { etiquetas: [etq(m.pagamento || 'Sem informação', '')], sub: [m.obs_pagto, m.passo_pagto_txt].filter(Boolean).join(' · ') }))
    );
    vazio('fin-definir', !lista.length);
  });
  window.dash.draw('fin-tabela', (tb) => {
    if (semDados(tb, 'membros')) return;
    const f = ($('fin-filtro') || {}).value || '';
    const lista = ativos().filter((m) => !f || pgTipo(m) === f);
    const tom = { problema: 'risco', 'em-dia': 'ok', cortesia: 'ouro', definir: '' };
    tb.replaceChildren.apply(
      tb,
      lista.map((m) => {
        const tr = el('tr');
        const td = (filho, cls) => {
          const c = el('td', cls);
          if (filho instanceof Node) c.append(filho);
          else c.textContent = filho || '';
          return c;
        };
        let pg;
        if (pode()) {
          pg = el('select', 'dash-select');
          pg.dataset.pagamento = m.mid;
          pg.setAttribute('aria-label', 'Situação de pagamento de ' + m.membro);
          const ops = SITUACOES.slice();
          if (m.pagamento && ops.indexOf(m.pagamento) < 0) ops.unshift(m.pagamento);
          if (!m.pagamento) ops.unshift('');
          ops.forEach((o) => pg.append(new Option(o || 'Sem informação', o)));
          pg.value = m.pagamento || '';
        } else pg = etq(m.pagamento || 'Sem informação', tom[pgTipo(m)]);
        tr.append(td(T.nomeBotao(m)), td(m.nivel), td(m.vinculo), td(pg), td(m.renovacao), td(dataPt(m.fim_ciclo), 'gcs-nq'), td(m.obs_pagto));
        return tr;
      })
    );
    vazio('fin-tabela', !lista.length);
  });
  T.DESENHOS.financeiro.push('carga', 'fin-kpis', 'fin-problemas', 'fin-vencendo', 'fin-definir', 'fin-tabela');
  T.DESENHOS.automacao.push('carga');

  async function mudarPagamento(sel) {
    const mid = sel.dataset.pagamento;
    const m = membro(mid);
    const antes = m ? m.pagamento || '' : '';
    const novo = sel.value;
    if (novo === antes) return;
    sel.disabled = true;
    try {
      const filaAntes = filaDe(mid).length;
      await AP.alterar('gcs_membros', { mid: mid }, { pagamento: novo || null });
      await AP.recarregar('gcs_fila');
      const novos = filaDe(mid).length - filaAntes;
      AP.aviso(novos > 0 ? 'Situação atualizada. ' + novos + (novos === 1 ? ' aviso entrou' : ' avisos entraram') + ' na fila, com a Helena.' : 'Situação atualizada.', 'ok');
    } catch (e) {
      sel.value = antes;
      erro(e);
    } finally {
      sel.disabled = false;
    }
  }
  async function avisarHelena(mid, b) {
    const m = membro(mid);
    if (!m) return;
    b.dataset.ocupado = '';
    try {
      const ligado = !!(AP.config && AP.config.canais && AP.config.canais.helena);
      await AP.incluir('gcs_fila', {
        canal: 'helena', para_tipo: 'helena', para_nome: 'Helena', mid: mid, assunto: 'Pagamento com problema',
        corpo: 'Pagamento com problema · ' + m.membro + (m.nivel ? ' · ' + m.nivel : '') + ' · ' + m.pagamento + (m.passo_pagto_txt ? ' · ' + m.passo_pagto_txt : ''),
        situacao: ligado ? 'aguardando' : 'falta_configuracao',
        detalhe: ligado ? null : 'A ponte com a Helena ainda não foi conectada.',
      });
      AP.aviso(ligado ? 'Aviso para a Helena na fila.' : 'Aviso guardado para a Helena. Ele sai quando a ponte com o sistema dela for ligada.', 'ok');
    } catch (e) {
      erro(e);
    } finally {
      delete b.dataset.ocupado;
    }
  }

  // ============================================================ MENSAGENS
  const M = { grupo: '', id: null, mid: '', equipe: 'Yasmin', valores: {}, sujo: false, assunto: '' };
  const modelos = () => AP.linhas('modelos') || [];
  const modeloAtual = () => modelos().find((x) => x.id === M.id) || null;
  const variaveis = (mod) => {
    const vistos = [];
    ((mod.assunto || '') + ' ' + mod.corpo).replace(/\{\{\s*([a-z_0-9]+)\s*\}\}/g, (tudo, k) => {
      if (vistos.indexOf(k) < 0) vistos.push(k);
      return tudo;
    });
    return vistos;
  };
  const ROT_VAR = { nome: 'Primeiro nome', link: 'Link', data: 'Data', hora: 'Hora', encontro: 'Encontro', mes: 'Mês da parcela', conquista: 'Conquista', aviso: 'Texto do aviso', material: 'Material', email: 'E-mail de acesso', membro: 'Membro', nivel: 'Nível', whatsapp: 'WhatsApp', situacao: 'Situação', passo: 'Próximo passo', motivo: 'Motivo' };
  function automaticos(m) {
    const v = { mes: MESES[new Date().getMonth()] };
    if (m) {
      Object.assign(v, {
        nome: m.primeiro, membro: m.membro, nivel: m.nivel, email: m.email, whatsapp: m.whatsapp || 'sem número no cadastro',
        situacao: m.pagamento, passo: m.passo_pagto_txt || m.passo_txt || '', motivo: m.saude_motivo || m.risco_motivo || '',
      });
    }
    return v;
  }
  const resolver = (txt, valores) =>
    String(txt || '').replace(/\{\{\s*([a-z_0-9]+)\s*\}\}/g, (tudo, k) => (valores[k] != null && String(valores[k]).trim() !== '' ? String(valores[k]) : '[' + k.replace(/_/g, ' ') + ']'));
  const faltando = (txt) => {
    const f = [];
    String(txt || '').replace(/\[([^\]\n]{1,40})\]/g, (tudo, k) => {
      if (f.indexOf(k) < 0) f.push(k);
      return tudo;
    });
    return f;
  };
  const digitos = (z) => {
    const d = String(z || '').replace(/\D/g, '');
    if (d.length < 10) return '';
    return d.length <= 11 ? '55' + d : d;
  };

  // guarda dos textos onde as telas da fila e da ficha vão buscar o modelo do gatilho
  let assinaturaModelos = '';
  function guardarModelos() {
    const caixa = $('modelos-dom');
    if (!caixa) return;
    const ms = modelos().filter((x) => x.ativo && x.publico === 'membro');
    const ass = ms.map((x) => x.id + ':' + x.atualizado_em).join('|');
    if (ass === assinaturaModelos) return;
    assinaturaModelos = ass;
    caixa.replaceChildren();
    ms.forEach((x) => {
      const p = el('p', 'gcs-modelo', x.corpo.replace(/\{\{\s*([a-z_0-9]+)\s*\}\}/g, (tudo, k) => '[' + k.replace(/_/g, ' ') + ']'));
      p.dataset.msg = x.id;
      const t = el('span', 'gcs-modelo-titulo', x.nome);
      t.dataset.msg = x.id;
      caixa.append(t, p);
    });
    T.redesenhar(['fila', 'fic-msg', 'fic-msg-titulo']);
  }

  window.dash.draw('msg-conta', (e) => {
    const ms = modelos().filter((x) => x.ativo);
    const eq = ms.filter((x) => x.publico === 'equipe').length;
    e.textContent = ms.length ? ms.length + ' modelos · ' + (ms.length - eq) + ' para membro, ' + eq + ' para a equipe' : '';
  });
  window.dash.draw('msg-lista', (box) => {
    if (semDados(box, 'modelos')) return;
    const lista = modelos().filter((x) => x.ativo && (!M.grupo || x.grupo === M.grupo));
    box.replaceChildren.apply(
      box,
      lista.map((x) => {
        const b = el('button', 'ap-item');
        b.type = 'button';
        b.dataset.acao = 'msg-escolher';
        b.dataset.modelo = x.id;
        b.setAttribute('aria-pressed', x.id === M.id ? 'true' : 'false');
        const a = el('span', 'ap-item-a');
        a.append(etq(ROT_CANAL[x.canal], x.canal === 'whatsapp' ? 'ouro' : ''));
        if (x.publico === 'equipe') a.append(etq('Equipe', ''));
        b.append(el('span', 'ap-item-t', x.nome), a, el('span', 'ap-item-s', x.momento || ROT_GRUPO[x.grupo]));
        return b;
      })
    );
    vazio('msg-lista', !lista.length);
  });
  T.DESENHOS.mensagens.push('msg-conta', 'msg-lista');

  function opcoesMembros(sel, comVazio) {
    const ms = membros();
    const grupos = [];
    ms.forEach((m) => {
      if (grupos.indexOf(m.grupo) < 0) grupos.push(m.grupo);
    });
    const filhos = comVazio ? [new Option(comVazio, '')] : [];
    grupos.forEach((g) => {
      const og = document.createElement('optgroup');
      og.label = g || 'Sem grupo';
      ms.filter((m) => m.grupo === g).forEach((m) => og.append(new Option(m.membro, m.mid)));
      filhos.push(og);
    });
    sel.replaceChildren.apply(sel, filhos);
  }
  function montarCompositor() {
    const mod = modeloAtual();
    $('mc-corpo').hidden = !mod;
    $('mc-vazio').hidden = !!mod;
    $('mc-editar').hidden = !mod;
    $('mc-canal').hidden = !mod;
    $('mc-situacao').hidden = !mod;
    if (!mod) {
      $('mc-nome').textContent = 'Criar mensagem';
      $('mc-momento').textContent = 'Escolha um modelo na lista ao lado.';
      return;
    }
    $('mc-nome').textContent = mod.nome;
    $('mc-momento').textContent = (mod.publico === 'equipe' ? 'Aviso interno · ' : '') + (mod.momento || ROT_GRUPO[mod.grupo]);
    $('mc-canal').textContent = ROT_CANAL[mod.canal];
    $('mc-canal').dataset.tom = mod.canal === 'whatsapp' ? 'ouro' : '';
    const sit = ROT_SIT_MODELO[mod.situacao] || ROT_SIT_MODELO.rascunho;
    $('mc-situacao').textContent = sit[0];
    $('mc-situacao').dataset.tom = sit[1];
    $('mc-para-rot').firstChild.textContent = mod.publico === 'equipe' ? 'Sobre o membro' : 'Para';
    opcoesMembros($('mc-para'), mod.publico === 'equipe' ? 'Nenhum membro em especial' : 'Escolha a pessoa');
    $('mc-para').value = membro(M.mid) ? M.mid : '';
    M.mid = $('mc-para').value;
    // campos das variáveis que o modelo pede
    const caixa = $('mc-vars');
    caixa.replaceChildren();
    if (mod.publico === 'equipe') {
      const l = el('label', 'gcs-campo', 'Vai para');
      const s = el('select', 'dash-select');
      s.id = 'mc-equipe';
      EQUIPE.forEach((p) => s.append(new Option(p, p)));
      s.value = M.equipe;
      l.append(s);
      caixa.append(l);
    }
    const auto = automaticos(membro(M.mid));
    variaveis(mod).forEach((k) => {
      if (k in auto && k !== 'mes') return;
      const l = el('label', 'gcs-campo', ROT_VAR[k] || k.replace(/_/g, ' '));
      const i = el('input', 'gcs-input');
      i.type = k === 'data' ? 'date' : k === 'hora' ? 'time' : 'text';
      i.dataset.variavel = k;
      i.autocomplete = 'off';
      i.value = M.valores[k] != null ? M.valores[k] : k === 'mes' ? auto.mes : '';
      if (k === 'mes' && M.valores[k] == null) M.valores[k] = auto.mes;
      l.append(i);
      caixa.append(l);
    });
    if (variaveis(mod).indexOf('encontro') >= 0) {
      const l = el('label', 'gcs-campo', 'Puxar de um encontro');
      const s = el('select', 'dash-select');
      s.id = 'mc-encontro';
      s.append(new Option('Escolher do calendário', ''));
      (AP.linhas('encontros') || [])
        .slice()
        .sort((a, b) => String(a.data).localeCompare(String(b.data)))
        .forEach((e) => s.append(new Option(dataPt(e.data) + ' · ' + e.titulo, e.id)));
      l.append(s);
      caixa.prepend(l);
    }
    if (!$('mc-dia').value) {
      const agora = new Date();
      const prox = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), agora.getHours() + 1, 0);
      $('mc-dia').value = G.iso(prox);
      $('mc-hora').value = hhmm(prox);
    }
    M.sujo = false;
    refazerTexto();
  }
  function valoresAgora() {
    const m = membro(M.mid);
    const auto = automaticos(m);
    const v = Object.assign({}, auto);
    Object.keys(M.valores).forEach((k) => {
      let x = M.valores[k];
      if (x == null || x === '') return;
      // com a pessoa escolhida, o dado do cadastro vale por cima do que foi digitado antes
      if (m && k in auto && k !== 'mes') return;
      if (k === 'data' && /^\d{4}-\d{2}-\d{2}$/.test(x)) {
        const d = G.dia(x);
        x = DIAS[d.getDay()] + ', ' + G.fmtCurta(d);
      }
      v[k] = x;
    });
    return v;
  }
  function refazerTexto() {
    const mod = modeloAtual();
    if (!mod) return;
    const v = valoresAgora();
    if (!M.sujo) $('mc-texto').value = resolver(mod.corpo, v);
    M.assunto = mod.canal === 'email' ? resolver(mod.assunto, v) : '';
    conferirTexto();
  }
  function pintarBolha(caixa, assunto, texto) {
    caixa.replaceChildren();
    if (assunto) caixa.append(el('p', 'zap-assunto', assunto));
    String(texto)
      .split(/(\[[^\]\n]{1,40}\]|\*[^*\n]+\*|_[^_\n]+_)/g)
      .forEach((p) => {
        if (!p) return;
        if (/^\[[^\]]+\]$/.test(p)) caixa.append(el('mark', '', p));
        else if (/^\*[^*]+\*$/.test(p)) caixa.append(el('b', '', p.slice(1, -1)));
        else if (/^_[^_]+_$/.test(p)) caixa.append(el('i', '', p.slice(1, -1)));
        else caixa.append(document.createTextNode(p));
      });
  }
  function conferirTexto() {
    const mod = modeloAtual();
    if (!mod) return { ok: false };
    const texto = $('mc-texto').value;
    const m = membro(M.mid);
    const paraMembro = mod.publico === 'membro';
    const venda = paraMembro ? AP.temVenda(M.assunto + ' ' + texto) : '';
    const falta = faltando(M.assunto + ' ' + texto);
    const longo = mod.canal === 'whatsapp' && texto.length > 1024;
    $('mc-venda').hidden = !venda;
    if (venda) $('mc-venda').textContent = 'Este texto tem termo de venda ("' + venda + '"). Nenhuma mensagem deste painel é de venda: reescreva para poder copiar, enviar ou agendar.';
    const dicas = [];
    if (falta.length) dicas.push('Falta preencher: ' + falta.join(', ') + '.');
    if (M.sujo) dicas.push('Texto editado à mão: os campos acima não mexem mais nele.');
    $('mc-falta').hidden = !dicas.length;
    $('mc-falta').replaceChildren(document.createTextNode(dicas.join(' ') + (M.sujo ? ' ' : '')));
    if (M.sujo) {
      const b = el('button', 'gcs-link', 'Refazer pelo modelo');
      b.type = 'button';
      b.dataset.acao = 'msg-refazer';
      $('mc-falta').append(b);
    }
    pintarBolha($('zap-bolha'), M.assunto, texto);
    $('zap-bolha').dataset.hora = $('mc-hora').value || hhmm(new Date());
    $('zap-sub').textContent = paraMembro ? ROT_CANAL[mod.canal] + ' · para ' + (m ? m.primeiro : 'a pessoa escolhida') : 'Aviso interno · para ' + M.equipe;
    $('zap-conta').textContent = texto.length + (mod.canal === 'whatsapp' ? ' de 1024 caracteres' : ' caracteres');
    $('zap-limite').textContent = mod.canal === 'whatsapp' && paraMembro ? 'Utilidade' : '';
    if (longo) $('zap-pe').dataset.estouro = '';
    else delete $('zap-pe').dataset.estouro;
    // contato da pessoa
    const zap = paraMembro && mod.canal === 'whatsapp' && m ? digitos(m.whatsapp) : '';
    const dica = $('mc-contato');
    dica.hidden = !paraMembro || !m;
    if (paraMembro && m) {
      dica.textContent =
        mod.canal === 'whatsapp'
          ? zap
            ? 'WhatsApp do cadastro: ' + m.whatsapp + (cru(m.mid) && cru(m.mid).aceite_whatsapp ? ' · aceite de mensagens marcado' : ' · aceite de mensagens ainda não marcado')
            : 'Sem WhatsApp no cadastro. Dá para copiar o texto; para abrir a conversa, preencha o número em Editar cadastro.'
          : m.email
            ? 'E-mail do cadastro: ' + m.email
            : 'Sem e-mail no cadastro.';
    }
    const trava = !!venda || longo;
    const link = $('mc-zap');
    link.hidden = !zap || trava;
    if (zap && !trava) link.href = 'https://wa.me/' + zap + '?text=' + encodeURIComponent(texto);
    else link.removeAttribute('href');
    todos('[data-acao="msg-copiar"]', $('form-mensagem')).forEach((b) => (b.disabled = trava || !texto.trim()));
    $('mc-registrar').hidden = !paraMembro || !m;
    // quando
    const q = quandoMarcado();
    $('mc-quando').textContent = q ? (q.getTime() <= Date.now() ? 'Esse horário já passou. Escolha um horário à frente.' : 'Fica para ' + quandoLongo(q) + '.') : 'Escolha o dia e a hora.';
    return { ok: !trava && !falta.length && !!texto.trim(), venda: venda, falta: falta, longo: longo };
  }
  function quandoMarcado() {
    const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec($('mc-dia').value || '');
    const h = /^(\d{2}):(\d{2})/.exec($('mc-hora').value || '');
    return d && h ? new Date(+d[1], +d[2] - 1, +d[3], +h[1], +h[2]) : null;
  }
  function escolherModelo(id, mid) {
    M.id = id;
    M.valores = {};
    if (mid != null) M.mid = mid;
    T.redesenhar(['msg-lista']);
    montarCompositor();
  }
  AP.abrirMensagem = function (mid, modeloId) {
    const m = membro(mid);
    let id = modeloId && modelos().some((x) => x.id === modeloId && x.ativo) ? modeloId : null;
    if (!id && m && m.msg && modelos().some((x) => x.id === m.msg && x.ativo)) id = m.msg;
    M.mid = mid || '';
    T.abrir('mensagens');
    if (id) escolherModelo(id, mid || '');
    else if (M.id) montarCompositor();
    const alvo = $('msg-compositor');
    if (alvo && alvo.scrollIntoView && window.innerWidth < 1024) alvo.scrollIntoView({ block: 'start' });
  };
  async function agendar() {
    const mod = modeloAtual();
    if (!mod) return;
    const c = conferirTexto();
    const m = membro(M.mid);
    const q = quandoMarcado();
    if (mod.publico === 'membro' && !m) return AP.aviso('Escolha para quem vai a mensagem.', 'erro');
    if (c.venda) return AP.aviso('O texto tem termo de venda. Reescreva antes de agendar.', 'erro');
    if (c.longo) return AP.aviso('O texto passou de 1024 caracteres.', 'erro');
    if (c.falta.length) return AP.aviso('Falta preencher: ' + c.falta.join(', ') + '.', 'erro');
    if (!q) return AP.aviso('Escolha o dia e a hora.', 'erro');
    if (q.getTime() <= Date.now()) return AP.aviso('Esse horário já passou. Escolha um horário à frente.', 'erro');
    const helena = mod.publico === 'equipe' && M.equipe === 'Helena';
    try {
      await AP.incluir('gcs_fila', {
        modelo_id: mod.id,
        canal: helena ? 'helena' : mod.canal,
        para_tipo: mod.publico === 'membro' ? 'membro' : helena ? 'helena' : 'equipe',
        para_nome: mod.publico === 'membro' ? m.membro : M.equipe,
        mid: m ? m.mid : null,
        assunto: M.assunto || null,
        corpo: $('mc-texto').value.trim(),
        agendado_para: q.toISOString(),
      });
      AP.aviso('Na agenda para ' + quandoLongo(q) + '.', 'ok');
    } catch (e) {
      erro(e);
    }
  }

  // editor de modelo
  function editarModelo(mod) {
    const novo = !mod;
    const f = el('form', 'gcs-form');
    f.noValidate = true;
    const campo = (rot, filho) => {
      const l = el('label', 'gcs-campo', rot);
      l.append(filho);
      return l;
    };
    const texto = (v, ph) => {
      const i = el('input', 'gcs-input');
      i.type = 'text';
      i.value = v || '';
      i.autocomplete = 'off';
      if (ph) i.placeholder = ph;
      return i;
    };
    const escolha = (ops, v) => {
      const s = el('select', 'dash-select');
      ops.forEach((o) => s.append(new Option(o[1], o[0])));
      s.value = v;
      return s;
    };
    const nome = texto(mod && mod.nome, 'Ex.: Mudança de horário do encontro');
    const grupo = escolha(Object.keys(ROT_GRUPO).map((k) => [k, ROT_GRUPO[k]]), mod ? mod.grupo : 'avisos');
    const canal = escolha([['whatsapp', 'WhatsApp'], ['email', 'E-mail']], mod ? mod.canal : 'whatsapp');
    const publico = escolha([['membro', 'Membro'], ['equipe', 'Equipe (aviso interno)']], mod ? mod.publico : 'membro');
    const momento = texto(mod && mod.momento, 'Quando usar');
    const assunto = texto(mod && mod.assunto, 'Assunto do e-mail');
    const corpo = el('textarea', 'gcs-input');
    corpo.rows = 10;
    corpo.value = mod ? mod.corpo : '';
    corpo.placeholder = 'Oi, {{nome}}! ...';
    const situacao = escolha(Object.keys(ROT_SIT_MODELO).map((k) => [k, ROT_SIT_MODELO[k][0]]), mod ? mod.situacao : 'rascunho');
    const fichas = el('div', 'var-fichas');
    ['nome', 'encontro', 'data', 'hora', 'link', 'mes', 'aviso', 'material', 'email', 'conquista'].forEach((k) => {
      const b = el('button', 'var-ficha', '{{' + k + '}}');
      b.type = 'button';
      b.addEventListener('click', () => {
        const a = corpo.selectionStart == null ? corpo.value.length : corpo.selectionStart;
        corpo.setRangeText('{{' + k + '}}', a, corpo.selectionEnd == null ? a : corpo.selectionEnd, 'end');
        corpo.focus();
        conferir();
      });
      fichas.append(b);
    });
    const alerta = el('p', 'ap-erro-campo');
    alerta.hidden = true;
    alerta.setAttribute('role', 'alert');
    const conta = el('p', 'gcs-nota');
    const linhaAssunto = campo('Assunto', assunto);
    const d2a = el('div', 'gcs-form-2');
    d2a.append(campo('Tipo', grupo), campo('Canal', canal));
    const d2b = el('div', 'gcs-form-2');
    d2b.append(campo('Público', publico), campo('Situação', situacao));
    f.append(campo('Nome do modelo', nome), d2a, d2b, campo('Quando usar', momento), linhaAssunto, campo('Texto', corpo), el('p', 'gcs-nota', 'Toque em uma variável para inserir no texto. Ela é trocada pelo dado do membro na hora de criar a mensagem.'), fichas, conta, alerta);
    if (mod && mod.padrao) f.append(el('p', 'ap-dica-campo', 'Modelo padrão do Golden: o texto pode ser ajustado, mas ele não pode ser apagado.'));
    function conferir() {
      linhaAssunto.hidden = canal.value !== 'email';
      const venda = publico.value === 'membro' ? AP.temVenda(nome.value + ' ' + assunto.value + ' ' + corpo.value) : '';
      const longo = canal.value === 'whatsapp' && corpo.value.length > 1024;
      conta.textContent = corpo.value.length + (canal.value === 'whatsapp' ? ' de 1024 caracteres' : ' caracteres');
      alerta.hidden = !venda && !longo;
      alerta.textContent = venda ? 'Termo de venda no texto ("' + venda + '"). Nenhuma mensagem deste painel é de venda.' : longo ? 'O texto de uma mensagem de WhatsApp vai até 1024 caracteres.' : '';
      return !venda && !longo;
    }
    f.addEventListener('input', conferir);
    f.addEventListener('change', conferir);
    conferir();
    const acoes = [
      {
        rotulo: novo ? 'Criar modelo' : 'Salvar modelo',
        aoClicar: async (g) => {
          if (!conferir()) return;
          if (nome.value.trim().length < 2) return AP.aviso('Dê um nome ao modelo.', 'erro');
          if (corpo.value.trim().length < 10) return AP.aviso('O texto está curto demais.', 'erro');
          if (canal.value === 'email' && !assunto.value.trim()) return AP.aviso('Mensagem de e-mail precisa de assunto.', 'erro');
          const dados = { nome: nome.value.trim(), grupo: grupo.value, canal: canal.value, publico: publico.value, momento: momento.value.trim(), assunto: canal.value === 'email' ? assunto.value.trim() : null, corpo: corpo.value.trim(), situacao: situacao.value };
          try {
            if (novo) {
              let id = T.slug(dados.nome).replace(/-/g, '_').slice(0, 50) || 'modelo';
              if (id.length < 2) id = 'modelo_' + id;
              let n = 2;
              const base = id;
              while (modelos().some((x) => x.id === id)) id = base + '_' + n++;
              await AP.incluir('gcs_modelos', Object.assign({ id: id }, dados));
              M.id = id;
            } else await AP.alterar('gcs_modelos', { id: mod.id }, dados);
            g.fechar();
            AP.aviso('Modelo salvo.', 'ok');
            M.valores = {};
            montarCompositor();
          } catch (e) {
            alerta.hidden = false;
            alerta.textContent = e.message;
          }
        },
      },
    ];
    if (mod && !mod.padrao) {
      acoes.push({
        rotulo: 'Apagar modelo',
        classe: 'ap-btn-perigo',
        confirma: 'Clique de novo para apagar',
        aoClicar: async (g) => {
          try {
            await AP.apagar('gcs_modelos', { id: mod.id });
            M.id = null;
            g.fechar();
            montarCompositor();
            AP.aviso('Modelo apagado.', 'ok');
          } catch (e) {
            erro(e);
          }
        },
      });
    }
    AP.gaveta({ titulo: novo ? 'Novo modelo' : 'Editar modelo', corpo: f, acoes: acoes });
  }

  // ============================================================ AGENDA E FILA
  const A = { filtro: 'agora' };
  const fila = () => AP.linhas('fila') || [];
  const vencida = (f) => new Date(f.agendado_para).getTime() <= Date.now();
  const grupoFila = (f) => {
    if (f.situacao === 'enviado') return 'enviadas';
    if (f.situacao === 'cancelado' || f.situacao === 'falhou') return 'outras';
    if (f.para_tipo !== 'membro') return 'equipe';
    return vencida(f) ? 'agora' : 'agendadas';
  };
  window.dash.draw('ag-kpis', (box) => {
    if (semDados(box, 'fila')) return;
    const fs = fila();
    const seteDias = Date.now() - 7 * 864e5;
    caixas(box, [
      { rot: 'Para enviar agora', n: fs.filter((f) => grupoFila(f) === 'agora').length, sub: 'mensagens no horário ou atrasadas', alerta: true },
      { rot: 'Agendadas', n: fs.filter((f) => grupoFila(f) === 'agendadas').length, sub: 'com dia e hora à frente' },
      { rot: 'Avisos da equipe', n: fs.filter((f) => grupoFila(f) === 'equipe').length, sub: 'guardados até o canal ser ligado' },
      { rot: 'Enviadas em 7 dias', n: fs.filter((f) => f.situacao === 'enviado' && new Date(f.enviado_em || f.agendado_para).getTime() >= seteDias).length, sub: 'marcadas como enviadas' },
    ]);
  });
  window.dash.draw('ag-lista', (box) => {
    if (semDados(box, 'fila')) return;
    const lista = fila()
      .filter((f) => A.filtro === 'todas' || grupoFila(f) === A.filtro)
      .sort((x, y) => (A.filtro === 'agendadas' ? 1 : -1) * String(x.agendado_para).localeCompare(String(y.agendado_para)));
    box.replaceChildren();
    let diaAtual = '';
    lista.forEach((f) => {
      const d = new Date(f.agendado_para);
      const chave = G.iso(d);
      if (chave !== diaAtual) {
        diaAtual = chave;
        const dif = G.dif(new Date(d.getFullYear(), d.getMonth(), d.getDate()), G.hoje());
        box.append(el('p', 'fila-dia', DIAS_CURTOS[d.getDay()] + ' · ' + G.fmt(d) + (dif === 0 ? ' · hoje' : dif === 1 ? ' · amanhã' : dif === -1 ? ' · ontem' : '')));
      }
      const linha = el('div', 'fila-linha');
      const meio = el('div');
      const topo = el('div', 'ap-linha');
      const m = f.mid ? membro(f.mid) : null;
      topo.append(el('b', '', 'Para ' + f.para_nome));
      const sit = ROT_SIT_FILA[f.situacao] || [f.situacao, ''];
      topo.append(etq(ROT_CANAL[f.canal] || f.canal, ''), etq(f.situacao === 'aguardando' && vencida(f) && f.para_tipo === 'membro' ? 'No horário de enviar' : sit[0], f.situacao === 'aguardando' && vencida(f) ? 'alerta' : sit[1]));
      if (f.para_tipo !== 'membro' && m) topo.append(el('span', 'gcs-chip', 'sobre ' + m.membro));
      meio.append(topo);
      if (f.assunto) meio.append(el('p', 'gcs-mini', f.assunto));
      meio.append(el('p', 'fila-texto', f.corpo));
      const pe = [];
      if (f.detalhe) pe.push(f.detalhe);
      if (f.enviado_em) pe.push('enviada em ' + G.fmt(new Date(f.enviado_em)) + ' às ' + hhmm(new Date(f.enviado_em)));
      if (pe.length) meio.append(el('p', 'gcs-mini', pe.join(' · ')));
      const acoes = el('div', 'fila-acoes');
      const aberta = f.situacao === 'aguardando' || f.situacao === 'falta_configuracao';
      if (aberta) {
        const c = botao('', 'ag-copiar', { fid: f.id }, 'gcs-btn-sec ap-btn-mini gcs-duplo');
        c.append(el('span', 'gcs-l1', 'Copiar'), el('span', 'gcs-l2', 'Copiado'));
        acoes.append(c);
        const zap = f.canal === 'whatsapp' && m ? digitos(m.whatsapp) : '';
        if (zap) {
          const a = el('a', 'gcs-btn gcs-btn-sec ap-btn-mini', 'Abrir no WhatsApp');
          a.href = 'https://wa.me/' + zap + '?text=' + encodeURIComponent(f.corpo);
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          acoes.append(a);
        }
        const ok = botao(f.para_tipo === 'membro' ? 'Marcar como enviada' : 'Marcar como avisado', 'ag-enviada', { fid: f.id }, 'ap-btn-mini');
        ok.dataset.pede = 'editar';
        const x = botao('Cancelar', 'ag-cancelar', { fid: f.id }, 'gcs-btn-sec ap-btn-mini');
        x.dataset.pede = 'editar';
        acoes.append(ok, x);
      }
      linha.append(el('span', 'fila-hora', hhmm(d)), meio, acoes);
      box.append(linha);
    });
    vazio('ag-lista', !lista.length);
  });
  T.DESENHOS.agenda.push('ag-kpis', 'ag-lista');
  async function marcarFila(id, situacao, detalhe) {
    try {
      await AP.alterar('gcs_fila', { id: id }, { situacao: situacao, detalhe: detalhe });
      AP.aviso(situacao === 'enviado' ? 'Marcada como enviada.' : 'Cancelada.', 'ok');
    } catch (e) {
      erro(e);
    }
  }

  // ============================================================ AVISOS
  const regras = () => AP.linhas('regras') || [];
  const canalLigado = (c) => !!(AP.config && AP.config.canais && AP.config.canais[c]);
  window.dash.draw('av-lista', (tb) => {
    if (semDados(tb, 'regras')) return;
    const pub = tb.dataset.publico;
    const lista = regras().filter((r) => r.publico === pub);
    tb.replaceChildren.apply(
      tb,
      lista.map((r) => {
        const tr = el('tr');
        const c1 = el('td');
        c1.append(el('b', '', r.nome), el('br'), el('span', 'gcs-mini', r.dispara));
        const c2 = el('td', 'gcs-nq', ROT_RITMO[r.ritmo] || r.ritmo);
        const c3 = el('td');
        if (pub === 'equipe') {
          const caixa = el('div', 'gcs-tags');
          (r.destinatarios || []).forEach((d) => caixa.append(etq(d, d === 'Helena' ? 'ouro' : '')));
          if (master()) caixa.append(botao('Mudar', 'av-quem', { regra: r.id }));
          c3.append(caixa);
        } else {
          const mod = modelos().find((x) => x.id === r.modelo_id);
          const b = el('button', 'gcs-link', mod ? mod.nome : 'Sem modelo');
          b.type = 'button';
          if (mod) {
            b.dataset.acao = 'msg-abrir';
            b.dataset.modelo = mod.id;
          } else b.disabled = true;
          c3.append(b, el('br'), el('span', 'gcs-mini', ROT_CANAL[r.canal]));
        }
        const c4 = el('td');
        c4.append(etq(r.motor === 'banco' ? 'No banco' : 'Aguardando', r.motor === 'banco' ? 'ok' : ''));
        const c5 = el('td');
        const l = el('label', 'ap-chave');
        const i = el('input');
        i.type = 'checkbox';
        i.checked = !!r.ativo;
        i.dataset.regra = r.id;
        const semCanal = pub === 'membro' && !canalLigado(r.canal);
        i.disabled = !master() || semCanal;
        l.title = !master() ? 'Só o administrador master liga e desliga avisos.' : semCanal ? 'Depende do canal conectado em Integrações.' : '';
        i.setAttribute('aria-label', (r.ativo ? 'Desligar ' : 'Ligar ') + r.nome);
        l.append(i, el('i'));
        c5.append(l);
        tr.append(c1, c2, c3, c4, c5);
        return tr;
      })
    );
  });
  T.DESENHOS.avisos.push('av-lista');
  function mudarQuem(id) {
    const r = regras().find((x) => x.id === id);
    if (!r) return;
    const f = el('form', 'gcs-form');
    f.append(el('p', 'gcs-nota', r.nome + ' · ' + r.dispara));
    const marcados = {};
    EQUIPE.forEach((p) => {
      const l = el('label', 'ap-check ap-linha');
      const i = el('input');
      i.type = 'checkbox';
      i.checked = (r.destinatarios || []).indexOf(p) >= 0;
      marcados[p] = i;
      l.append(i, el('span', '', p + (p === 'Helena' ? ' · sistema financeiro no WhatsApp' : '')));
      f.append(l);
    });
    AP.gaveta({
      titulo: 'Quem recebe',
      corpo: f,
      acoes: [
        {
          rotulo: 'Salvar',
          aoClicar: async (g) => {
            try {
              await AP.alterar('gcs_regras', { id: id }, { destinatarios: EQUIPE.filter((p) => marcados[p].checked) });
              g.fechar();
              AP.aviso('Destinatários atualizados.', 'ok');
            } catch (e) {
              erro(e);
            }
          },
        },
      ],
    });
  }

  // ============================================================ USUÁRIOS
  const ROT_ACESSO = { master: 'Master', cs: 'CS · vê e registra', leitura: 'Leitura · só vê', sem_acesso: 'Sem acesso' };
  let usuariosPedido = 0;
  async function carregarUsuarios() {
    if (!master()) return;
    const meu = ++usuariosPedido;
    try {
      const l = await AP.rpc('gcs_usuarios');
      if (meu !== usuariosPedido) return;
      AP.publicar('usuarios', l || []);
    } catch (e) {
      AP.falhou('usuarios');
      erro(e);
    }
    T.redesenhar(['us-lista', 'us-resumo']);
  }
  window.dash.draw('us-resumo', (e) => {
    const us = AP.linhas('usuarios');
    if (!us) return (e.textContent = '');
    const com = us.filter((u) => u.acesso !== 'sem_acesso').length;
    e.textContent = us.length + ' pessoas no Science Play OS · ' + com + ' com acesso ao painel de CS';
  });
  window.dash.draw('us-lista', (tb) => {
    if (!master()) {
      tb.replaceChildren();
      const tr = el('tr');
      const td = el('td', '', 'Você não tem permissão para acessar esta área.');
      td.colSpan = 6;
      tr.append(td);
      tb.append(tr);
      return;
    }
    if (semDados(tb, 'usuarios')) return;
    const us = AP.linhas('usuarios') || [];
    tb.replaceChildren.apply(
      tb,
      us.map((u) => {
        const tr = el('tr');
        const c1 = el('td');
        c1.append(el('b', '', u.nome || 'Sem nome'));
        const c2 = el('td', '', u.email || '');
        const c3 = el('td');
        if (u.acesso === 'master') c3.append(etq('Master', 'ouro'));
        else {
          const s = el('select', 'dash-select');
          s.dataset.acesso = u.id;
          s.setAttribute('aria-label', 'Acesso de ' + u.nome);
          ['cs', 'leitura', 'sem_acesso'].forEach((k) => s.append(new Option(ROT_ACESSO[k], k)));
          s.value = u.acesso;
          c3.append(s);
          const outros = String(u.por || '').split(', ').filter((p) => p && ['cs_manager', 'cs_operator', 'support_operator'].indexOf(p) < 0);
          if (outros.length) c3.append(el('br'), el('span', 'gcs-mini', 'o acesso também vem do papel ' + outros.join(', ') + ' no Science Play OS: tirar aqui não remove'));
        }
        const c4 = el('td');
        c4.append(etq(u.confirmado ? 'E-mail confirmado' : 'Falta confirmar o e-mail', u.confirmado ? 'ok' : 'alerta'));
        const c5 = el('td', 'gcs-nq', u.ultimo_login ? G.fmt(new Date(u.ultimo_login)) : 'nunca entrou');
        const c6 = el('td');
        const a = el('div', 'fila-acoes');
        if (!u.confirmado) a.append(botao('Confirmar e-mail', 'us-confirmar', { uid: u.id }));
        if (u.id !== (AP.eu && AP.eu.id)) a.append(botao('Link de primeiro acesso', 'us-link', { uid: u.id, nome: u.nome || u.email }));
        c6.append(a);
        tr.append(c1, c2, c3, c4, c5, c6);
        return tr;
      })
    );
    vazio('us-lista', !us.length);
  });
  T.DESENHOS.usuarios.push('us-lista', 'us-resumo');
  async function mudarAcesso(sel) {
    const us = AP.linhas('usuarios') || [];
    const u = us.find((x) => x.id === sel.dataset.acesso);
    sel.disabled = true;
    try {
      const r = await AP.rpc('gcs_definir_acesso', { p_id: sel.dataset.acesso, p_acesso: sel.value });
      AP.aviso(r && r.acesso !== sel.value ? 'Papel de CS ajustado, mas ' + (u ? u.nome : 'a pessoa') + ' continua com acesso por outro papel do Science Play OS.' : 'Acesso atualizado.', r && r.acesso !== sel.value ? 'neutro' : 'ok');
    } catch (e) {
      erro(e);
    }
    await carregarUsuarios();
  }
  function mostrarLink(nome, token) {
    const url = location.origin + location.pathname + '#acesso=' + token;
    const c = el('div', 'gcs-form');
    c.append(el('p', '', 'Envie este link para ' + nome + ', por um canal seu. Ao abrir, a pessoa define a própria senha e já entra.'));
    const campo = el('textarea', 'gcs-input');
    campo.readOnly = true;
    campo.rows = 4;
    campo.value = url;
    c.append(campo, el('p', 'gcs-nota', 'O link vale para um uso só e vence em pouco tempo. Se vencer, gere outro aqui. Ele dá acesso à conta: mande só para a própria pessoa.'));
    AP.gaveta({
      titulo: 'Link de primeiro acesso',
      corpo: c,
      acoes: [
        {
          rotulo: 'Copiar link',
          naoFecha: true,
          aoClicar: (g, b) => {
            T.copiar(url, b);
            AP.aviso('Link copiado.', 'ok');
          },
        },
      ],
    });
  }
  async function acaoUsuario(acao, dados, b) {
    if (b) b.dataset.ocupado = '';
    try {
      const r = await AP.funcao('gcs-admin', Object.assign({ acao: acao }, dados));
      if (acao === 'link' && r && r.token) mostrarLink(dados.nome, r.token);
      else if (acao === 'confirmar') AP.aviso('E-mail confirmado.', 'ok');
      await carregarUsuarios();
      return r;
    } catch (e) {
      erro(e);
      return null;
    } finally {
      if (b) delete b.dataset.ocupado;
    }
  }
  function novaPessoa() {
    const f = el('form', 'gcs-form');
    f.noValidate = true;
    const mk = (rot, tipo, auto) => {
      const l = el('label', 'gcs-campo', rot);
      const i = el('input', 'gcs-input');
      i.type = tipo;
      i.autocomplete = auto || 'off';
      l.append(i);
      f.append(l);
      return i;
    };
    const nome = mk('Nome', 'text');
    const email = mk('E-mail', 'email');
    const l = el('label', 'gcs-campo', 'Acesso ao painel');
    const s = el('select', 'dash-select');
    ['cs', 'leitura'].forEach((k) => s.append(new Option(ROT_ACESSO[k], k)));
    l.append(s);
    f.append(l, el('p', 'gcs-nota', 'A conta é criada no Science Play OS, já com o e-mail confirmado. Você recebe um link de primeiro acesso para enviar: é a pessoa que define a própria senha.'));
    AP.gaveta({
      titulo: 'Adicionar pessoa',
      corpo: f,
      acoes: [
        {
          rotulo: 'Criar acesso',
          aoClicar: async (g, b) => {
            if (nome.value.trim().length < 2) return AP.aviso('Escreva o nome.', 'erro');
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value.trim())) return AP.aviso('Confira o e-mail.', 'erro');
            const r = await acaoUsuario('criar', { nome: nome.value.trim(), email: email.value.trim().toLowerCase(), acesso: s.value }, b);
            if (!r) return;
            g.fechar();
            if (r.token) mostrarLink(nome.value.trim(), r.token);
            else AP.aviso('Pessoa criada.', 'ok');
          },
        },
      ],
    });
  }

  // ============================================================ INTEGRAÇÕES
  const I = { funcao: 'conferindo' };
  async function conferirFuncao() {
    if (!master()) return;
    try {
      await AP.funcao('gcs-admin', { acao: 'ping' });
      I.funcao = 'ok';
    } catch (e) {
      I.funcao = e.codigo === 'sem_funcao' ? 'falta' : 'erro';
    }
    T.redesenhar(['int-lista']);
  }
  window.dash.draw('int-lista', (box) => {
    if (!master()) {
      box.replaceChildren(el('p', 'gcs-vazio', 'Você não tem permissão para acessar esta área.'));
      return;
    }
    const noDominio = /(^|\.)cs\.scienceplay\.com$/.test(location.hostname);
    const itens = [
      { nome: 'Banco e login', tom: 'ok', selo: 'Ligado', texto: 'Tabelas do painel no banco do Science Play OS, com segurança por linha. As contas e as senhas são as do Science Play OS.', lista: ['Leitura: permissão cs.view. Registro: cs.edit. Administração: master.', 'Alterações de cadastro, regras e acessos ficam na auditoria.'] },
      { nome: 'Endereço cs.scienceplay.com', tom: noDominio ? 'ok' : 'falta', selo: noDominio ? 'Ligado' : 'Falta configuração', texto: noDominio ? 'O painel já responde pelo endereço próprio.' : 'O painel está publicado, mas o endereço próprio depende de um registro no DNS do domínio.', lista: noDominio ? [] : ['No gerenciador de DNS de scienceplay.com, criar o registro CNAME com nome cs apontando para a Vercel.', 'No Supabase, incluir o endereço novo na lista de redirecionamento do login, para o e-mail de troca de senha voltar para cá.'] },
      { nome: 'Função de acessos', tom: I.funcao === 'ok' ? 'ok' : 'falta', selo: I.funcao === 'ok' ? 'Ligada' : I.funcao === 'conferindo' ? 'Conferindo' : 'Falta configuração', texto: 'Cria pessoa, confirma e-mail e gera o link de primeiro acesso. Roda no servidor, com a chave de serviço que nunca sai de lá.', lista: I.funcao === 'ok' ? [] : ['Publicar a função gcs-admin no Supabase do Science Play OS.'] },
      hotmart().ligado
        ? { nome: 'Hotmart', tom: 'ok', selo: 'Ligada', texto: 'Os eventos dos produtos do ecossistema Golden (Ecossistema Golden e A Mesa) entram sozinhos e mudam a situação de pagamento. Último aviso: ' + (quando(hotmart().ultimo_contato_em) || 'sem data') + '.', lista: [] }
        : { nome: 'Hotmart', tom: 'falta', selo: 'Falta configuração', texto: 'A entrada da Hotmart já está publicada no servidor. Falta a Hotmart começar a avisar.', lista: ['No cofre de segredos das funções do Supabase, guardar o token da Hotmart com o nome HOTMART_HOTTOK. Você copia o token na Hotmart e cola lá.', 'Na Hotmart, em Ferramentas > Webhook, cadastrar o endereço da entrada do painel com os eventos de compra, assinatura e área de membros.'] },
      { nome: 'WhatsApp · Atendimento Science Play', tom: canalLigado('whatsapp') ? 'ok' : 'falta', selo: canalLigado('whatsapp') ? 'Ligado' : 'Falta configuração', texto: 'O envio automático sai pelo número do Atendimento, pela API oficial da Meta. Até lá, toda mensagem é copiada e enviada por quem atende.', lista: ['Token e identificador do número, digitados por você no cofre do servidor.', 'Cada modelo de utilidade aprovado na Meta. A situação de cada um fica em Mensagens.', 'Aceite de mensagens marcado no cadastro de cada membro.'] },
      { nome: 'E-mail de avisos', tom: canalLigado('email') ? 'ok' : 'falta', selo: canalLigado('email') ? 'Ligado' : 'Falta configuração', texto: 'Para o e-mail de aniversário e para os avisos internos de Brunno e Yasmin.', lista: ['Chave do serviço de e-mail, digitada por você no cofre do servidor.', 'Remetente em um domínio verificado.'] },
      { nome: 'Helena', tom: canalLigado('helena') ? 'ok' : 'modulo', selo: canalLigado('helena') ? 'Ligada' : 'Este módulo ainda precisa ser conectado', texto: 'Pagamento com problema já gera o aviso para a Helena no banco. Falta a ponte: o sistema dela precisa de uma porta para receber.', lista: ['Do lado do sistema financeiro: uma entrada para avisos de fora.', 'Daqui sai: membro, nível, situação do pagamento e próximo passo. Sem valores.'] },
      { nome: 'Zoom', tom: 'modulo', selo: 'Este módulo ainda precisa ser conectado', texto: 'A presença nas reuniões entra por carga. Com o aviso de reunião encerrada do Zoom, ela entra sozinha e o painel sabe quem faltou.', lista: ['Aplicativo do Zoom com o evento de reunião encerrada e a lista de participantes.'] },
      { nome: 'Rotina diária das regras', tom: 'modulo', selo: 'Depende de backend', texto: 'Resumo das 8h, aniversários, fim de ciclo e faltas seguidas precisam de uma rotina diária no servidor. Hoje só o aviso de pagamento roda sozinho.', lista: ['Controle visual existente, mas ainda precisa de enforcement real no backend.'] },
    ];
    box.replaceChildren.apply(
      box,
      itens.map((it) => {
        const c = el('div', 'int-card');
        const s = el('span', 'ap-selo', it.selo);
        if (it.tom === 'ok') s.dataset.tom = 'ok';
        else if (it.tom === 'falta') s.dataset.tom = 'falta';
        c.append(s, el('h3', 'int-nome', it.nome), el('p', 'gcs-nota', it.texto));
        if (it.lista.length) {
          const ul = el('ul', 'int-lista');
          it.lista.forEach((t) => ul.append(el('li', '', t)));
          c.append(ul);
        }
        return c;
      })
    );
  });
  T.DESENHOS.integracoes.push('int-lista');

  // ============================================================ CADASTRO DO MEMBRO
  function editarCadastro(mid) {
    const r = mid ? cru(mid) : null;
    if (mid && !r) return;
    const novo = !r;
    const f = el('form', 'gcs-form');
    f.noValidate = true;
    const campos = {};
    const linha = () => {
      const d = el('div', 'gcs-form-2');
      f.append(d);
      return d;
    };
    const texto = (onde, chave, rot, tipo, extra) => {
      const l = el('label', 'gcs-campo', rot);
      const i = el('input', 'gcs-input');
      i.type = tipo || 'text';
      i.autocomplete = 'off';
      i.value = (r && r[chave]) || '';
      Object.assign(i, extra || {});
      l.append(i);
      onde.append(l);
      campos[chave] = i;
      return i;
    };
    const escolha = (onde, chave, rot, ops, padrao) => {
      const l = el('label', 'gcs-campo', rot);
      const s = el('select', 'dash-select');
      const atual = (r && r[chave]) || '';
      const lista = ops.slice();
      if (atual && lista.indexOf(atual) < 0) lista.unshift(atual);
      if (!padrao) lista.unshift('');
      lista.forEach((o) => s.append(new Option(o || 'Sem informação', o)));
      s.value = atual || padrao || '';
      l.append(s);
      onde.append(l);
      campos[chave] = s;
      return s;
    };
    texto(f, 'membro', 'Nome completo', 'text', { required: true });
    let d = linha();
    escolha(d, 'nivel', 'Nível', ['Circle', 'Group', 'Mesa'], novo ? 'Circle' : '');
    escolha(d, 'grupo', 'Grupo', ['Carteira 2027', 'Ciclo 2026 até o fim', 'Renovação em aberto', 'Histórico'], novo ? 'Carteira 2027' : '');
    d = linha();
    escolha(d, 'vinculo', 'Vínculo', ['Pagante', 'Convidado', 'Pendente', 'Encerrado'], novo ? 'Pagante' : '');
    texto(d, 'responsavel', 'Responsável', 'text').value = (r && r.responsavel) || (novo ? 'Yasmin' : '');
    d = linha();
    texto(d, 'email', 'E-mail da compra na Hotmart', 'email');
    texto(d, 'whatsapp', 'WhatsApp com DDD', 'tel', { placeholder: '61 99999 0000' });
    d = linha();
    texto(d, 'instagram', 'Instagram', 'text', { placeholder: '@perfil' });
    texto(d, 'aniversario', 'Aniversário', 'date');
    d = linha();
    texto(d, 'entrada', 'Entrada no ciclo', 'date');
    texto(d, 'fim_ciclo', 'Fim do ciclo', 'date');
    d = linha();
    escolha(d, 'pagamento', 'Pagamento', SITUACOES);
    escolha(d, 'renovacao', 'Renovação', ['Ciclo em curso', 'Renovação prevista', 'Em negociação', 'Risco de não renovar', 'Sem resposta', 'Não renova', 'Cortesia', 'Cortesia proposta', 'A confirmar', 'Sem informação']);
    const obs = el('textarea', 'gcs-input');
    obs.rows = 2;
    obs.value = (r && r.obs_pagto) || '';
    const lo = el('label', 'gcs-campo', 'Observação dos pagamentos');
    lo.append(obs);
    f.append(lo);
    campos.obs_pagto = obs;
    const la = el('label', 'ap-check ap-linha');
    const aceite = el('input');
    aceite.type = 'checkbox';
    aceite.checked = !!(r && r.aceite_whatsapp);
    la.append(aceite, el('span', '', 'Aceitou receber avisos do Golden pelo WhatsApp'));
    f.append(la, el('p', 'gcs-nota', 'O aceite é o que libera mensagem automática pelo número do Atendimento. Sem ele, o membro só recebe mensagem enviada por uma pessoa.'));
    AP.gaveta({
      titulo: novo ? 'Novo membro' : 'Cadastro de ' + r.membro,
      corpo: f,
      acoes: [
        {
          rotulo: novo ? 'Criar membro' : 'Salvar cadastro',
          aoClicar: async (g) => {
            const dados = {};
            Object.keys(campos).forEach((k) => {
              const v = String(campos[k].value || '').trim();
              dados[k] = v === '' ? null : v;
            });
            dados.aceite_whatsapp = aceite.checked;
            if (!dados.membro || dados.membro.length < 3) return AP.aviso('Escreva o nome completo.', 'erro');
            if (dados.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(dados.email)) return AP.aviso('Confira o e-mail.', 'erro');
            if (dados.whatsapp && String(dados.whatsapp).replace(/\D/g, '').length < 10) return AP.aviso('O WhatsApp precisa do DDD e do número.', 'erro');
            if (dados.entrada && dados.fim_ciclo && dados.fim_ciclo < dados.entrada) return AP.aviso('O fim do ciclo está antes da entrada.', 'erro');
            if (dados.email) dados.email = dados.email.toLowerCase();
            try {
              if (novo) {
                const base = T.slug(dados.membro) || 'membro';
                let id = base;
                let n = 2;
                while ((AP.linhas('carteira') || []).some((x) => x.mid === id)) id = base + '-' + n++;
                await AP.incluir('gcs_membros', Object.assign({ mid: id, origem: 'painel', formulario: 'Não respondido' }, dados));
                g.fechar();
                AP.aviso('Membro criado.', 'ok');
                T.abrirFicha(id, false);
              } else {
                const antes = filaDe(mid).length;
                await AP.alterar('gcs_membros', { mid: mid }, dados);
                await AP.recarregar('gcs_fila');
                g.fechar();
                const novos = filaDe(mid).length - antes;
                AP.aviso(novos > 0 ? 'Cadastro salvo. O pagamento com problema gerou ' + novos + (novos === 1 ? ' aviso' : ' avisos') + ' na fila, com a Helena.' : 'Cadastro salvo.', 'ok');
              }
            } catch (e) {
              erro(e);
            }
          },
        },
      ],
    });
  }

  // ============================================================ contadores do menu
  function contadores() {
    const poe = (nome, n) => todos('[data-conta="' + nome + '"]').forEach((b) => (b.textContent = n > 0 ? String(n) : ''));
    const ms = AP.linhas('membros');
    if (ms) {
      poe('hoje', ms.filter((m) => m.ativo && m.n_alertas > 0).length);
      poe('financeiro', ms.filter((m) => m.ativo && pgTipo(m) === 'problema').length);
    }
    const fs = AP.linhas('fila');
    if (fs) poe('agenda', fs.filter((f) => grupoFila(f) === 'agora').length);
  }

  // ============================================================ eventos
  AP.ouvir('dados', () => {
    guardarModelos();
    contadores();
    if (M.id && !modeloAtual()) {
      M.id = null;
      montarCompositor();
    }
  });
  const aoChegar = (aba) => {
    if (!AP.eu) return;
    if (aba === 'usuarios') carregarUsuarios();
    else if (aba === 'integracoes') conferirFuncao();
    else if (aba === 'mensagens') montarCompositor();
  };
  AP.ouvir('aba', aoChegar);
  AP.ouvir('pronto', aoChegar);
  // a agenda muda de cara quando uma mensagem chega no horário
  setInterval(() => {
    if (AP.eu && AP.linhas('fila')) {
      contadores();
      if (T.E.aba === 'agenda') T.redesenhar(['ag-kpis', 'ag-lista']);
    }
  }, 60000);

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-acao]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    const a = b.dataset.acao;
    if (a === 'ir') T.abrir(b.dataset.abaDestino);
    else if (a === 'fin-helena') avisarHelena(b.dataset.mid, b);
    else if (a === 'msg-abrir') AP.abrirMensagem(b.dataset.mid || '', b.dataset.modelo || '');
    else if (a === 'msg-para-membro') AP.abrirMensagem(T.E.mid || '', '');
    else if (a === 'msg-escolher') escolherModelo(b.dataset.modelo);
    else if (a === 'msg-copiar') T.copiar($('mc-texto').value, b);
    else if (a === 'msg-refazer') {
      M.sujo = false;
      refazerTexto();
    } else if (a === 'msg-registrar') {
      const mod = modeloAtual();
      if (!M.mid) return;
      T.abrirFicha(M.mid, true);
      const c = $('c-resumo');
      if (c && mod && !c.value) c.value = 'Mensagem enviada: ' + mod.nome + '.';
      const canal = $('c-canal');
      if (canal && mod) canal.value = mod.canal === 'email' ? 'E-mail' : 'WhatsApp';
      const resp = $('c-resposta');
      if (resp) resp.value = 'nao';
    } else if (a === 'modelo-novo') editarModelo(null);
    else if (a === 'modelo-editar') editarModelo(modeloAtual());
    else if (a === 'ag-copiar') {
      const f = fila().find((x) => x.id === b.dataset.fid);
      if (f) T.copiar((f.assunto ? f.assunto + '\n\n' : '') + f.corpo, b);
    } else if (a === 'ag-enviada') marcarFila(b.dataset.fid, 'enviado', 'envio manual');
    else if (a === 'ag-cancelar') marcarFila(b.dataset.fid, 'cancelado', 'cancelada no painel');
    else if (a === 'av-quem') mudarQuem(b.dataset.regra);
    else if (a === 'usuario-novo') novaPessoa();
    else if (a === 'us-link') acaoUsuario('link', { id: b.dataset.uid, nome: b.dataset.nome }, b);
    else if (a === 'us-confirmar') acaoUsuario('confirmar', { id: b.dataset.uid }, b);
    else if (a === 'cadastro-editar') editarCadastro(T.E.mid);
    else if (a === 'cadastro-novo') editarCadastro(null);
  });
  document.addEventListener('click', (ev) => {
    const g = ev.target.closest('#msg-grupos .ap-aba');
    if (g) {
      M.grupo = g.dataset.grupo;
      todos('#msg-grupos .ap-aba').forEach((x) => x.setAttribute('aria-pressed', x === g ? 'true' : 'false'));
      T.redesenhar(['msg-lista']);
      return;
    }
    const fl = ev.target.closest('#ag-filtros .ap-aba');
    if (fl) {
      A.filtro = fl.dataset.filtro;
      todos('#ag-filtros .ap-aba').forEach((x) => x.setAttribute('aria-pressed', x === fl ? 'true' : 'false'));
      T.redesenhar(['ag-lista']);
    }
  });
  document.addEventListener('change', (ev) => {
    const c = ev.target;
    if (!c || !c.matches) return;
    if (c.matches('select[data-pagamento]')) mudarPagamento(c);
    else if (c.matches('#fin-filtro')) T.redesenhar(['fin-tabela']);
    else if (c.matches('#mc-para')) {
      M.mid = c.value;
      montarCompositor();
    } else if (c.matches('#mc-equipe')) {
      M.equipe = c.value;
      conferirTexto();
    } else if (c.matches('#mc-encontro')) {
      const e = (AP.linhas('encontros') || []).find((x) => x.id === c.value);
      if (e) {
        M.valores.encontro = e.titulo;
        M.valores.data = e.data;
        if (e.local) M.valores.link = e.local;
        todos('[data-variavel]', $('mc-vars')).forEach((i) => {
          if (M.valores[i.dataset.variavel] != null) i.value = M.valores[i.dataset.variavel];
        });
        refazerTexto();
      }
    } else if (c.matches('#mc-dia, #mc-hora')) conferirTexto();
    else if (c.matches('input[data-regra]')) {
      const id = c.dataset.regra;
      const liga = c.checked;
      c.disabled = true;
      AP.alterar('gcs_regras', { id: id }, { ativo: liga }).then(
        () => AP.aviso(liga ? 'Aviso ligado.' : 'Aviso desligado.', 'ok'),
        (e) => {
          erro(e);
          T.redesenhar(['av-lista']);
        }
      );
    } else if (c.matches('select[data-acesso]')) mudarAcesso(c);
  });
  document.addEventListener('input', (ev) => {
    const c = ev.target;
    if (!c || !c.matches) return;
    if (c.matches('[data-variavel]')) {
      M.valores[c.dataset.variavel] = c.value;
      refazerTexto();
    } else if (c.matches('#mc-texto')) {
      M.sujo = true;
      conferirTexto();
    }
  });
  document.addEventListener('submit', (ev) => {
    if (ev.target && ev.target.id === 'form-mensagem') {
      ev.preventDefault();
      agendar();
    }
  });
})();
