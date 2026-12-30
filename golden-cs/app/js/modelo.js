/* Golden · Customer Success · regras do painel
   Vem do protótipo aprovado em 29/12/2026. Ajustes do aplicativo próprio ficam em montar.py. */
(function () {
// Golden · Painel de CS 2027 · modelo
// Regras do Playbook de CS: semáforo de três sinais, gatilhos de ação, jornada de entrada e entregas por nível.
// Fontes automáticas: área de membros da Hotmart, reuniões do Zoom e conversa do grupo do WhatsApp.
// As telas ficam em telas.js.
const G = (window.GCS = {});

// Referências fixas do painel. Mudou aqui, muda na conta e no texto da página.
G.CFG = {
  janelaSinal: 30, // dias em que uso e relação contam no semáforo
  janelaPresenca: 90, // dias considerados na taxa de presença
  avisoCiclo: 60, // dias antes do fim do ciclo para a conversa de valor
  avisoProposta: 30, // dias antes do fim do ciclo para a proposta de renovação
  avisoLembrete: 15, // dias antes do fim do ciclo para o lembrete da data da cobrança
  avisoCheckin: 7, // dias de antecedência do check-in
  toleranciaCheckin: 15, // dias depois da data em que o check-in ainda vale
  esperaResposta: 5, // dias sem resposta antes de avisar
  notaBaixa: 6, // nota do check-in que pede Plano revisto
  notaAlta: 9, // nota do check-in que abre convite para indicar
  semanaBoletim: 7, // dias que o boletim olha para trás
  filaBoletim: 3, // quantos nomes entram na linha de mensagens do boletim
  janelaGrupo: 120, // dias da conversa do grupo que o painel guarda, só como contagem por pessoa
  janelaZoom: 60, // dias de reuniões do Zoom que a aba Automação mostra antes de pedir a lista inteira
  inicioRotina: '2027-01-01', // a rotina do playbook começa em janeiro de 2027: check-in com data anterior não fica pendente
};

// Jornada de entrada (primeiros 30 dias) e o que o membro leva na mão ao longo do ciclo. Os nomes ficam no HTML.
// A Mesa é acompanhada direto pelo Brunno: só o cadastro entra aqui.
// No Group, a entrevista de entrada é a 1ª das duas sessões individuais publicadas; a 2ª é a revisão do meio do ano.
G.ENTRADA = [
  { k: 'boasvindas', niveis: ['Circle', 'Group'] },
  { k: 'acesso', niveis: ['Circle', 'Group'] },
  { k: 'webinar', niveis: ['Circle', 'Group'] },
  { k: 'entrevista', niveis: ['Group'] },
  { k: 'raiox', niveis: ['Group'] },
  { k: 'mapa', niveis: ['Circle', 'Group'] },
  { k: 'plano', niveis: ['Circle', 'Group'] },
  { k: 'kit_midia', niveis: ['Circle'] },
  { k: 'welcome_kit', niveis: ['Group'] },
  { k: 'mes1', niveis: ['Circle', 'Group'] },
];
G.NO_CICLO = [
  { k: 'modulos_nb', niveis: ['Circle', 'Group'] },
  { k: 'palestrese', niveis: ['Circle', 'Group'] },
  { k: 'premium_nb', niveis: ['Group'] },
  { k: 'relatorio6', niveis: ['Circle', 'Group'] },
  { k: 'sessao2', niveis: ['Group'] },
  { k: 'seu_ano', niveis: ['Circle', 'Group'] },
];
// Encontros a que cada nível tem direito por ciclo, como está na página do Golden.
// O tipo do encontro diz em qual conta ele entra; "Bônus" e "Sessão individual" contam como presença e uso, mas não consomem nenhuma.
G.COTAS = {
  Circle: { presenciais: 2, online: 12, carreira: 12, grupo: 24, abonos: 0 },
  Group: { presenciais: 6, online: 12, carreira: 12, grupo: 24, abonos: 1 },
};
G.STATUS = { ok: 'Saudável', atencao: 'Atenção', risco: 'Risco', sem: 'Sem avaliação', hist: 'Histórico' };
G.NIVEIS = ['Circle', 'Group', 'Mesa'];

// ---------- datas (sempre no fuso de quem abre, sem passar por UTC) ----------
G.dia = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};
G.hoje = () => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};
const dois = (n) => String(n).padStart(2, '0');
G.iso = (d) => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate());
G.dif = (a, b) => Math.round((a - b) / 864e5); // a menos b, em dias
G.maisDias = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
G.maisMeses = (d, n) => {
  const r = new Date(d.getFullYear(), d.getMonth() + n, d.getDate());
  if (r.getDate() !== d.getDate()) r.setDate(0); // 30/11 + 3 meses = 28/02
  return r;
};
G.fmt = (d) => (d ? dois(d.getDate()) + '/' + dois(d.getMonth() + 1) + '/' + d.getFullYear() : '');
G.fmtCurta = (d) => (d ? dois(d.getDate()) + '/' + dois(d.getMonth() + 1) : '');
G.semana = (d) => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][d.getDay()];
G.mesRot = (d) =>
  ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][d.getMonth()] +
  '/' +
  String(d.getFullYear()).slice(2);
G.haDias = (n) => (n === 0 ? 'hoje' : n === 1 ? 'ontem' : 'há ' + n + ' dias');
// até dois meses diz há quantos dias; depois disso, a data
G.haTempo = (d, hoje) => (G.dif(hoje, d) <= 60 ? G.haDias(G.dif(hoje, d)) : 'em ' + G.fmt(d));

// ---------- leitura tolerante do que vem dos registros ----------
G.obj = (v) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  if (typeof v === 'string' && v) {
    try {
      const o = JSON.parse(v);
      return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
    } catch (e) {
      return {};
    }
  }
  return {};
};
G.lista = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v) {
    try {
      const o = JSON.parse(v);
      return Array.isArray(o) ? o : [];
    } catch (e) {
      return [];
    }
  }
  return [];
};
const tem = (v) => v !== undefined && v !== null;
const PESO_SEV = { bad: 3, warn: 2, info: 1 };

G.porUrgencia = (a, b) =>
  b.peso_alertas - a.peso_alertas ||
  (a.cortesia || a.dias_fim == null ? 9999 : a.dias_fim) - (b.cortesia || b.dias_fim == null ? 9999 : b.dias_fim) ||
  a.membro.localeCompare(b.membro, 'pt-BR');

// ---------- nomes: quem é quem no Zoom e no WhatsApp ----------
// O nome que a pessoa usa no Zoom, ou que está salvo no telefone de quem exporta a conversa, nem sempre é o da carteira.
// Casa sozinho quando traz o primeiro nome e mais um nome do membro, ou o telefone da carteira.
// O resto alguém liga uma vez, na aba Automação, e fica guardado.
const RUIDO = ['dr', 'dra', 'iphone', 'ipad', 'galaxy', 'celular', 'de', 'do', 'da', 'dos', 'das', 'e', 'brasil', 'zoom', 'usuario', 'user'];
G.pedacos = (nome) =>
  String(nome || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((t) => t && RUIDO.indexOf(t) < 0 && !/^\d+$/.test(t));
G.chaveNome = (nome) => {
  const letras = G.pedacos(nome);
  const digitos = String(nome || '').replace(/\D/g, '');
  if (!letras.length && digitos.length >= 8) return 'tel-' + digitos.slice(-8);
  return letras.join('-').slice(0, 60);
};
G.casador = function (carteira, apelidos) {
  const idx = (carteira || [])
    .filter((r) => r && r.mid)
    .map((r) => ({ mid: r.mid, t: G.pedacos(r.membro), tel: String(r.whatsapp || '').replace(/\D/g, '').slice(-8) }));
  const ligado = {};
  (apelidos || []).forEach((a) => {
    if (a && a.id) ligado[a.id] = a.mid || '';
  });
  const memo = {};
  // como: nome, telefone ou apelido quando achou o membro; fora quando alguém marcou que não é membro; ruido quando não há nome; vazio quando falta ligar
  const porChave = (chave) => {
    if (chave in memo) return memo[chave];
    let r = { chave: chave, mid: null, como: chave ? '' : 'ruido' };
    if (chave && chave in ligado) r = { chave: chave, mid: ligado[chave] || null, como: ligado[chave] ? 'apelido' : 'fora' };
    else if (chave.indexOf('tel-') === 0) {
      const achou = idx.filter((m) => m.tel.length === 8 && m.tel === chave.slice(4));
      if (achou.length === 1) r = { chave: chave, mid: achou[0].mid, como: 'telefone' };
    } else if (chave) {
      const t = chave.split('-');
      let melhores = [];
      let pontos = 0;
      if (t.length >= 2)
        idx.forEach((m) => {
          if (!m.t.length || t.indexOf(m.t[0]) < 0) return;
          const comuns = m.t.filter((x) => t.indexOf(x) >= 0).length;
          if (comuns < 2) return;
          if (comuns > pontos) {
            pontos = comuns;
            melhores = [m.mid];
          } else if (comuns === pontos) melhores.push(m.mid);
        });
      if (melhores.length === 1) r = { chave: chave, mid: melhores[0], como: 'nome' };
    }
    memo[chave] = r;
    return r;
  };
  return { nome: (n) => porChave(G.chaveNome(n)), chave: porChave };
};

// ---------- Zoom: uma linha por reunião, com quem da carteira estava nela ----------
const SEM_TITULO = /zoom meeting|reuni[aã]o zoom|personal meeting room|sala de reuni[aã]o pessoal/i;
G.reunioesZoom = function (zoom, carteira, apelidos, encontros) {
  const casa = G.casador(carteira, apelidos);
  const nomeDe = {};
  (carteira || []).forEach((r) => {
    if (r && r.mid) nomeDe[r.mid] = r.membro;
  });
  const porId = {};
  const ordem = [];
  (zoom || []).forEach((z) => {
    if (!z || !z.reuniao || !G.dia(z.data)) return;
    const id = String(z.reuniao);
    if (!porId[id]) {
      porId[id] = {
        id: id,
        data: String(z.data).slice(0, 10),
        hora: z.hora || '',
        minutos: Number(z.minutos) || 0,
        titulo: z.titulo || '',
        anfitriao: z.anfitriao || '',
        participantes: Number(z.participantes) || 0,
        nomes: [],
      };
      ordem.push(id);
    }
    if (z.nome) porId[id].nomes.push(String(z.nome));
  });
  const lancado = {};
  (encontros || []).forEach((e) => {
    if (e && e.zoom) lancado[String(e.zoom)] = e;
  });
  return ordem
    .map((id) => {
      const r = porId[id];
      const anfit = G.chaveNome(r.anfitriao);
      const mids = [];
      const pend = [];
      r.nomes.forEach((n) => {
        const c = casa.nome(n);
        if (!c.chave || c.chave === anfit || c.como === 'fora') return;
        if (c.mid) {
          if (mids.indexOf(c.mid) < 0) mids.push(c.mid);
        } else if (!pend.some((p) => p.chave === c.chave)) pend.push({ chave: c.chave, nome: n });
      });
      const aDois = (r.participantes || r.nomes.length) === 2;
      const tipo = aDois ? 'Sessão individual' : /carreira/i.test(r.titulo) ? 'Carreira' : /hot ?seat|board|aplica/i.test(r.titulo) ? 'Sessão em grupo' : 'Encontro online';
      const enc = lancado[id] || null;
      const marcas = enc ? G.obj(enc.p) : {};
      return {
        id: id,
        data: r.data,
        hora: r.hora,
        minutos: r.minutos,
        titulo: SEM_TITULO.test(r.titulo) ? '' : r.titulo,
        anfitriao: r.anfitriao,
        participantes: r.participantes || r.nomes.length,
        a_dois: aDois,
        tipo: tipo,
        reconhecidos: mids.length,
        pendentes: pend.length,
        mids: mids,
        pend: pend,
        membros_txt: mids.map((m) => nomeDe[m] || m).join(', '),
        pendentes_txt: pend.map((p) => p.nome).join(', '),
        eid: enc ? enc.id : '',
        faltam: enc ? mids.filter((m) => !marcas[m]) : [],
      };
    })
    .sort((a, b) => (a.data + a.hora < b.data + b.hora ? 1 : a.data + a.hora > b.data + b.hora ? -1 : 0));
};

// ---------- grupo do WhatsApp: só a contagem de mensagens por pessoa e por dia ----------
G.grupoLido = function (grupo) {
  const dias = {};
  const nomes = {};
  let de = '';
  let ate = '';
  let em = '';
  (grupo || []).forEach((g) => {
    if (!g) return;
    if (g.em && String(g.em).slice(0, 10) > em) em = String(g.em).slice(0, 10);
    const n = G.obj(g.nomes);
    Object.keys(n).forEach((k) => {
      nomes[k] = String(n[k]);
    });
    const d = G.obj(g.dias);
    Object.keys(d).forEach((dia) => {
      const x = G.obj(d[dia]);
      const alvo = dias[dia] || (dias[dia] = {});
      Object.keys(x).forEach((k) => {
        alvo[k] = Math.max(alvo[k] || 0, Number(x[k]) || 0);
      });
    });
    if (g.ate && String(g.ate).slice(0, 10) > ate) ate = String(g.ate).slice(0, 10);
    if (g.de && (!de || String(g.de).slice(0, 10) < de)) de = String(g.de).slice(0, 10);
  });
  return { dias: dias, nomes: nomes, de: de, ate: ate, em: em };
};

// ---------- uma linha por membro: carteira da planilha + registros de CS + presença + fontes automáticas ----------
G.montar = function (carteira, fichas, encontros, hotmart, zoom, grupo, apelidos) {
  const C = G.CFG;
  const hoje = G.hoje();
  const inicioJanela = G.maisDias(hoje, -C.janelaPresenca);
  const inicioBoletim = G.maisDias(hoje, -C.semanaBoletim);
  const inicioRotina = G.dia(C.inicioRotina);
  const desdeRotina = (d) => !!d && (!inicioRotina || d >= inicioRotina);
  const fic = {};
  (fichas || []).forEach((f) => {
    if (f && f.id) fic[f.id] = f;
  });
  // Hotmart: uma linha por membro consultado
  const hot = {};
  (hotmart || []).forEach((h) => {
    if (h && h.mid) hot[h.mid] = h;
  });
  // Zoom: reuniões em que cada membro foi reconhecido, da mais recente para a mais antiga
  const zoomDe = {};
  G.reunioesZoom(zoom, carteira, apelidos, encontros).forEach((r) =>
    r.mids.forEach((mid) => {
      (zoomDe[mid] || (zoomDe[mid] = [])).push({ d: r.data, a_dois: r.a_dois, minutos: r.minutos });
    })
  );
  // grupo: dias com mensagem e última mensagem de cada membro
  const casa = G.casador(carteira, apelidos);
  const gl = G.grupoLido(grupo);
  const inicioSinal = G.iso(G.maisDias(hoje, -C.janelaSinal));
  const grupoDe = {};
  Object.keys(gl.dias).forEach((dia) => {
    const x = gl.dias[dia];
    Object.keys(x).forEach((k) => {
      const c = casa.chave(k);
      if (!c.mid || !x[k]) return;
      const g = grupoDe[c.mid] || (grupoDe[c.mid] = { dias: {}, ultima: '' });
      if (dia > g.ultima) g.ultima = dia;
      if (dia >= inicioSinal) g.dias[dia] = 1;
    });
  });
  const encs = (encontros || [])
    .map((e) => ({ data: G.dia(e.data), tipo: e.tipo || '', p: G.obj(e.p) }))
    .filter((e) => e.data)
    .sort((a, b) => a.data - b.data);
  const saudePlanilha = { 'Em acompanhamento': 'ok', Atenção: 'atencao', 'Risco confirmado': 'risco' };

  return (carteira || [])
    .filter((r) => r && r.mid)
    .map((r, ordem) => {
      const f = fic[r.mid] || {};
      const ativo = r.grupo !== 'Histórico';
      const foco = r.grupo === 'Carteira 2027';
      const mesa = r.nivel === 'Mesa';
      const entrada = G.dia(r.entrada);
      const fim = G.dia(r.fim_ciclo);
      const diasFim = fim ? G.dif(fim, hoje) : null;
      // cortesia não tem renovação a vender: a data de saída aparece, mas não entra nos avisos de ciclo
      const cortesia = r.vinculo === 'Convidado' || /^cortesia$/i.test(r.renovacao || '');

      // fontes automáticas deste membro: área de membros, reuniões do Zoom e conversa do grupo
      const hm = hot[r.mid] || null;
      const hmConta = hm ? (String(hm.conta || '').toLowerCase() === 'sim' ? 'sim' : 'nao') : '';
      const hmUltimo = hmConta === 'sim' ? G.dia(hm.ultimo_acesso) : null;
      const zs = (zoomDe[r.mid] || []).filter((z) => G.dia(z.d) <= hoje);
      const zoomUltima = zs.length ? G.dia(zs[0].d) : null;
      const conversa = zs.find((z) => z.a_dois);
      const zoomConversa = conversa ? G.dia(conversa.d) : null;
      const gp = grupoDe[r.mid] || null;
      const grupoUltima = gp && gp.ultima ? G.dia(gp.ultima) : null;
      const grupoDias = gp ? Object.keys(gp.dias).length : 0;

      // contatos: o histórico do painel, o último contato que estiver na planilha e as conversas a dois lidas do Zoom
      const cPlan = G.dia(r.contato_data);
      const hist = G.lista(f.hist)
        .filter((h) => h && h.d)
        .map((h, i) => ({ d: String(h.d), c: h.c || '', t: h.t || '', r: h.r !== false, k: h.k || 'contato', i: i, auto: false }));
      if (cPlan && (r.contato_resumo || !hist.length)) hist.push({ d: G.iso(cPlan), c: 'Planilha', t: r.contato_resumo || '', r: true, k: 'contato', i: -1, auto: false });
      zs.filter((z) => z.a_dois).forEach((z) =>
        hist.push({ d: z.d, c: 'Zoom', t: 'Conversa a dois no Zoom' + (z.minutos ? ' · ' + z.minutos + ' min' : ''), r: true, k: 'contato', i: -2, auto: true })
      );
      // mais recente primeiro; no mesmo dia, o que foi registrado por último vem antes
      hist.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : b.i - a.i));
      // conversa do Zoom anterior ao começo da rotina aparece no histórico, mas não entra na conta de contato
      const histConta = hist.filter((h) => !h.auto || desdeRotina(G.dia(h.d)));
      const cData = histConta.length ? G.dia(histConta[0].d) : null;
      const contatoDias = cData ? G.dif(hoje, cData) : null;
      const ultimoRespondeu = histConta.length ? histConta[0].r : false;
      const conquistas = hist.filter((h) => h.k === 'conquista' && G.dia(h.d) >= inicioBoletim).map((h) => ({ d: h.d, t: h.t }));

      // próximo passo: o do painel vale por cima do da planilha; sem nenhum, mostra o da planilha de pagamentos
      const passoCs = tem(f.passo) ? f.passo || '' : r.passo_cs || '';
      const passoData = G.dia(tem(f.passo) ? f.passo_data : r.passo_cs_data);
      const passoVencido = !!(passoData && passoData < hoje);
      const passoPagto = r.passo_pagto ? [r.passo_pagto, r.passo_dono].filter(Boolean).join(' · ') : r.passo_dono ? 'Com ' + r.passo_dono : '';
      const passoTxt = passoCs || passoData ? (passoCs || 'Próximo passo') + (passoData ? ' · até ' + G.fmtCurta(passoData) : '') : passoPagto;

      // presença e encontros usados no ciclo
      let P = 0;
      let F = 0;
      let presenciais = 0;
      let online = 0;
      let carreira = 0;
      let sessoesGrupo = 0;
      let abonos = 0;
      let marcacoes = 0;
      let marcacoesRotina = 0; // marcações em encontros a partir do começo da rotina: só essas abrem a avaliação
      let ultimaPresenca = null;
      const sequencia = [];
      encs.forEach((e) => {
        const s = e.p[r.mid];
        if (s !== 'P' && s !== 'F' && s !== 'A') return;
        if (e.data > hoje) return;
        marcacoes += 1;
        if (desdeRotina(e.data)) marcacoesRotina += 1;
        const noCiclo = !entrada || e.data >= entrada;
        if (s === 'A') {
          if (noCiclo && e.tipo === 'Presencial') abonos += 1;
          return;
        }
        sequencia.push(s);
        if (e.data >= inicioJanela) {
          if (s === 'P') P += 1;
          else F += 1;
        }
        if (s !== 'P') return;
        ultimaPresenca = e.data;
        if (!noCiclo) return;
        if (e.tipo === 'Presencial') presenciais += 1;
        else if (e.tipo === 'Encontro online') online += 1;
        else if (e.tipo === 'Carreira') carreira += 1;
        else if (e.tipo === 'Sessão em grupo') sessoesGrupo += 1;
      });
      const presencaPct = P + F ? Math.round((100 * P) / (P + F)) : null;
      const duasFaltas = sequencia.length >= 2 && sequencia.slice(-2).every((s) => s === 'F');
      const cota = G.COTAS[r.nivel] || null;

      // jornada de entrada e entregas do nível
      const ck = G.obj(f.ck);
      const formOk = !!r.formulario && !/^n[ãa]o/i.test(r.formulario);
      const doNivel = (lista) => lista.filter((x) => x.niveis.indexOf(r.nivel) >= 0);
      const entradaItens = doNivel(G.ENTRADA);
      const cicloItens = doNivel(G.NO_CICLO);
      const passosFeitos = entradaItens.filter((x) => ck[x.k]).length + (formOk ? 1 : 0);
      const passosTotal = entradaItens.length + 1;
      const entregasFeitas = cicloItens.filter((x) => ck[x.k]).length;

      // pagamento
      const pg = r.pagamento || '';
      const pagto = /atraso/i.test(pg)
        ? 'bad'
        : /recusad|aguardando|fora da planilha/i.test(pg)
          ? 'warn'
          : /quitado|em dia|cortesia/i.test(pg)
            ? 'ok'
            : 'na';

      // check-ins de 3, 6 e 9 meses
      const checkins = G.lista(f.checkins)
        .filter((c) => c && c.d)
        .map((c) => ({ d: String(c.d), mudou: c.mudou !== false, nota: c.nota === '' || c.nota == null ? null : Number(c.nota), t: c.t || '', p: c.p || '', subir: c.subir === true }))
        .sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
      const ckPlan = G.dia(r.checkin_ultimo);
      if (ckPlan && !checkins.some((c) => c.d >= G.iso(ckPlan))) checkins.push({ d: G.iso(ckPlan), mudou: true, nota: null, t: '', p: '', subir: false });
      const ultimoCk = checkins.length ? checkins[checkins.length - 1] : null;
      const ckUlt = ultimoCk ? G.dia(ultimoCk.d) : null;
      const corte = G.maisDias(hoje, -C.toleranciaCheckin);
      const ref = ckUlt && ckUlt > corte ? ckUlt : corte;
      const marcos = entrada ? [3, 6, 9].map((n) => G.maisMeses(entrada, n)) : [];
      // check-in é da Carteira 2027; os outros grupos têm acompanhamento leve, com foco na renovação
      const ckProx = (foco && marcos.find((d) => d > ref && (!inicioRotina || d >= inicioRotina))) || null;

      // ---- semáforo: os três sinais do playbook ----
      // 1 · uso: esteve em uma reunião do Zoom ou em um encontro marcado, ou entrou na área de membros, na janela
      const usoVisto = G.dia(f.uso_data);
      const fontesUso = [
        { d: zoomUltima, t: 'Zoom' },
        { d: ultimaPresenca, t: 'encontro' },
        { d: hmUltimo, t: 'Hotmart' },
        { d: usoVisto, t: 'área de membros' },
      ]
        .filter((x) => x.d)
        .sort((a, b) => b.d - a.d);
      const usoData = fontesUso.length ? fontesUso[0].d : null;
      const sinalUso = !!usoData && G.dif(hoje, usoData) <= C.janelaSinal;
      const usoTxt = usoData ? fontesUso[0].t + ' ' + G.haTempo(usoData, hoje) : 'sem registro';
      // 2 · relação: respondeu a um contato, teve conversa a dois no Zoom ou falou no grupo na janela
      const comResposta = hist.find((h) => h.r && !h.auto);
      const fontesRel = [
        { d: comResposta ? G.dia(comResposta.d) : null, t: 'respondeu' },
        { d: zoomConversa, t: 'conversa no Zoom' },
        { d: grupoUltima, t: 'falou no grupo' },
      ]
        .filter((x) => x.d)
        .sort((a, b) => b.d - a.d);
      const respData = fontesRel.length ? fontesRel[0].d : null;
      const sinalRelacao = !!respData && G.dif(hoje, respData) <= C.janelaSinal;
      const relacaoTxt = respData ? fontesRel[0].t + ' ' + G.haTempo(respData, hoje) : 'sem resposta registrada';
      const interacaoDias = respData ? G.dif(hoje, respData) : contatoDias;
      // 3 · progresso: respondeu ao último check-in e contou algo que mudou. Só vale depois do 1º check-in da Carteira 2027.
      const vencidos = marcos.filter((d) => d <= hoje && (!inicioRotina || d >= inicioRotina));
      let sinalProgresso = null;
      let progressoTxt = foco ? 'vale a partir do 1º check-in' : 'vale só para a Carteira 2027';
      if (foco && (vencidos.length || ultimoCk)) {
        const ultimoMarco = vencidos.length ? vencidos[vencidos.length - 1] : null;
        const emDia = !!ultimoCk && (!ultimoMarco || ckUlt >= G.maisDias(ultimoMarco, -C.janelaSinal));
        sinalProgresso = emDia && ultimoCk.mudou;
        progressoTxt = !emDia ? 'check-in pendente' : ultimoCk.mudou ? 'contou o que mudou em ' + G.fmtCurta(ckUlt) : 'respondeu em ' + G.fmtCurta(ckUlt) + ', sem mudança';
      }
      const sinais = [sinalUso, sinalRelacao].concat(sinalProgresso == null ? [] : [sinalProgresso]);
      const sinaisOk = sinais.filter(Boolean).length;
      const sugestao = sinaisOk === sinais.length ? 'ok' : sinaisOk === sinais.length - 1 ? 'atencao' : 'risco';

      // saúde: avaliação de quem acompanha, depois o risco apontado na planilha de pagamentos, depois os sinais
      const manual = tem(f.saude) ? f.saude || '' : saudePlanilha[r.saude] || '';
      const motivo = tem(f.saude) ? f.saude_motivo || '' : r.saude_motivo || '';
      // presença e fonte automática de antes do começo da rotina não abrem a avaliação sozinhas; sinal dentro da janela abre
      const autoRegistro = desdeRotina(hmUltimo) || desdeRotina(zoomUltima) || desdeRotina(grupoUltima);
      const temRegistro = histConta.length > 0 || marcacoesRotina > 0 || !!usoVisto || checkins.length > 0 || sinalUso || sinalRelacao || autoRegistro;
      const riscoRenov = /risco/i.test(r.renovacao || '');
      let status = 'hist';
      let origem = 'fora do acompanhamento ativo';
      if (ativo && manual) {
        status = manual;
        origem = 'avaliação de quem acompanha';
      } else if (ativo && riscoRenov) {
        status = 'risco';
        origem = 'a planilha de pagamentos aponta risco de não renovar';
      } else if (ativo && !temRegistro) {
        status = 'sem';
        origem = 'ainda sem contato, presença ou check-in registrados';
      } else if (ativo) {
        status = sugestao;
        origem = 'sugestão do painel pelos sinais';
      }
      const acao =
        status === 'ok'
          ? 'Reconhecer e mapear indicação e próximo nível.'
          : status === 'atencao'
            ? 'Contato em até 5 dias úteis.'
            : status === 'risco'
              ? 'Contato em 48 h e novo plano.' + (r.nivel === 'Group' || mesa ? ' Avisar o Brunno.' : '')
              : status === 'sem'
                ? 'Fazer o primeiro contato e registrar.'
                : '';

      // por que está em risco, em uma frase curta para o boletim
      const riscoMotivo = !ativo
        ? ''
        : status === 'risco' && manual === 'risco' && motivo
          ? motivo
          : /atraso/i.test(pg)
            ? 'pagamento em atraso'
            : /recusad/i.test(pg)
              ? 'cobrança recusada na Hotmart'
              : status === 'risco' && manual === 'risco'
                ? 'risco confirmado por quem acompanha'
                : status === 'risco' && riscoRenov
                  ? 'risco de não renovar, pela planilha de pagamentos'
                  : status === 'risco'
                    ? 'sem uso e sem resposta em ' + C.janelaSinal + ' dias'
                    : '';

      // gatilhos de ação: g é o grupo do filtro da fila, k é o modelo de mensagem sugerido
      const al = [];
      if (ativo) {
        if (/atraso/i.test(pg)) al.push({ g: 'pagto', k: 'parcela', sev: 'bad', t: 'Pagamento em atraso · avisar em 24 h' });
        else if (/recusad/i.test(pg)) al.push({ g: 'pagto', k: 'parcela', sev: 'bad', t: 'Cobrança recusada na Hotmart · avisar em 24 h' });
        else if (/fora da planilha/i.test(pg)) al.push({ g: 'pagto', k: '', sev: 'warn', t: 'Fora da planilha de pagamentos' });
        if (passoVencido) al.push({ g: 'rotina', k: '', sev: 'bad', t: 'Próximo passo vencido' });
        if (ultimoCk && ultimoCk.nota != null && ultimoCk.nota <= C.notaBaixa)
          al.push({ g: 'rotina', k: '', sev: 'bad', t: 'Nota ' + ultimoCk.nota + ' no último check-in · rever o Plano' });
        if (r.grupo === 'Renovação em aberto') al.push({ g: 'renov', k: 'proposta', sev: 'warn', t: 'Renovação em aberto' });
        else if (cortesia) {
          if (diasFim != null && diasFim >= 0 && diasFim <= C.avisoCiclo) al.push({ g: 'renov', k: '', sev: 'warn', t: 'Cortesia termina em ' + diasFim + ' dias · definir se continua' });
          else if (diasFim != null && diasFim < 0) al.push({ g: 'renov', k: '', sev: 'info', t: 'Cortesia com data de saída vencida · atualizar no cadastro' });
        } else if (diasFim != null && diasFim < 0) al.push({ g: 'renov', k: 'proposta', sev: 'warn', t: 'Ciclo terminou' });
        else if (diasFim != null && diasFim <= C.avisoCiclo)
          al.push({
            g: 'renov',
            k: diasFim <= C.avisoProposta ? 'proposta' : 'valor',
            sev: 'warn',
            t:
              'Ciclo termina em ' +
              diasFim +
              ' dias · ' +
              (diasFim <= C.avisoLembrete ? 'lembrete da data da cobrança' : diasFim <= C.avisoProposta ? 'proposta de renovação' : 'Seu ano no Golden e conversa de valor'),
          });
        if (contatoDias == null) al.push({ g: 'contato', k: foco && !mesa ? 'boasvindas' : '', sev: 'warn', t: 'Sem contato registrado' });
        else if (!sinalUso && !sinalRelacao && contatoDias >= C.esperaResposta)
          al.push({ g: 'contato', k: 'reativacao', sev: 'bad', t: 'Sem sinal de uso nem resposta em ' + C.janelaSinal + ' dias · contato em 48 h' });
        else if (contatoDias > C.janelaSinal) al.push({ g: 'contato', k: 'reativacao', sev: 'warn', t: 'Sem contato há ' + contatoDias + ' dias' });
        else if (!ultimoRespondeu && contatoDias >= C.esperaResposta) al.push({ g: 'contato', k: '', sev: 'warn', t: 'Sem resposta há ' + contatoDias + ' dias' });
        if (ckProx && G.dif(ckProx, hoje) <= C.avisoCheckin)
          al.push(
            mesa
              ? { g: 'rotina', k: '', sev: 'warn', t: 'Revisão do trimestre ' + (ckProx < hoje ? 'atrasada' : 'até ' + G.fmtCurta(ckProx)) + ' · direto com o Brunno' }
              : { g: 'rotina', k: 'checkin', sev: 'warn', t: ckProx < hoje ? 'Check-in atrasado' : 'Check-in até ' + G.fmtCurta(ckProx) }
          );
        if (ultimoCk && ultimoCk.subir && r.nivel === 'Circle') al.push({ g: 'rotina', k: '', sev: 'info', t: 'Sinal de próximo nível · conversa de subida para o Group' });
        if (foco && !formOk) al.push({ g: 'rotina', k: 'formulario', sev: 'info', t: 'Cadastro de entrada pendente' });
        if (duasFaltas) al.push({ g: 'faltas', k: 'faltou', sev: 'info', t: 'Faltou aos 2 últimos encontros' });
        if (status === 'ok' && ultimoCk && ultimoCk.nota != null && ultimoCk.nota >= C.notaAlta)
          al.push({ g: 'rotina', k: '', sev: 'info', t: 'Nota ' + ultimoCk.nota + ' no check-in · convite para indicar, com aprovação do Brunno' });
      }
      const niver = G.dia(r.aniversario);
      let niverDias = null;
      if (niver && ativo) {
        let prox = new Date(hoje.getFullYear(), niver.getMonth(), niver.getDate());
        if (prox < hoje) prox = new Date(hoje.getFullYear() + 1, niver.getMonth(), niver.getDate());
        niverDias = G.dif(prox, hoje);
        if (niverDias <= 7) al.push({ g: 'rotina', k: 'aniversario', sev: 'info', t: 'Aniversário ' + G.fmtCurta(prox) });
      }
      al.sort((a, b) => PESO_SEV[b.sev] - PESO_SEV[a.sev]);
      const comMsg = al.find((a) => a.k);

      // o que espera decisão do Brunno: o que foi escrito no painel ou na planilha, mais o passo que a planilha de pagamentos deixou com ele
      const decisao = tem(f.decisao) ? f.decisao || '' : r.decisao || '';
      const decisoes = [];
      if (decisao) decisoes.push(decisao);
      const daPlanilha = /brunno/i.test(r.passo_dono || '');
      if (daPlanilha) decisoes.push(r.passo_pagto || 'Definir o próximo passo');

      return {
        mid: r.mid,
        ordem: ordem,
        membro: r.membro,
        primeiro: String(r.membro || '').split(' ')[0],
        grupo: r.grupo || '',
        nivel: r.nivel || '',
        vinculo: r.vinculo || '',
        responsavel: r.responsavel || '',
        email: r.email || '',
        whatsapp: r.whatsapp || '',
        instagram: r.instagram || '',
        ativo: ativo,
        foco: foco,
        entrada_txt: G.fmt(entrada),
        fim_ciclo: r.fim_ciclo || '',
        dias_fim: diasFim,
        fim_txt: fim ? G.fmt(fim) + (cortesia ? ' · cortesia' : diasFim < 0 ? ' · terminou há ' + -diasFim + ' dias' : ' · faltam ' + diasFim + ' dias') : cortesia ? 'Cortesia, sem data de saída' : '',
        cortesia: cortesia,
        renovacao: r.renovacao || '',
        pagamento: pg,
        pagto_nivel: pagto,
        obs_pagto: r.obs_pagto || '',
        passo_pagto_txt: passoPagto,
        formulario_ok: formOk,
        contato_dias: contatoDias,
        contato_txt: contatoDias == null ? 'nunca' : G.haDias(contatoDias),
        interacao_dias: interacaoDias,
        risco_motivo: riscoMotivo,
        hist: hist,
        contato_resumo: histConta.length ? [G.fmt(G.dia(histConta[0].d)), histConta[0].c, histConta[0].t].filter(Boolean).join(' · ') : '',
        hm_conta: hmConta,
        hm_dias: hmUltimo ? G.dif(hoje, hmUltimo) : null,
        hotmart_txt: !hm
          ? !r.email
            ? 'sem e-mail na carteira'
            : ativo
              ? 'ainda não consultado'
              : 'fora da leitura'
          : hmConta !== 'sim'
            ? 'o e-mail da carteira não aparece na área de membros'
            : hmUltimo
              ? 'último acesso ' + G.haTempo(hmUltimo, hoje) + ' · ' + (Number(hm.acessos) || 0) + ' acessos' + (hm.engajamento ? ' · engajamento ' + String(hm.engajamento).toLowerCase() : '')
              : 'tem conta e nunca acessou',
        zoom_n: zs.length,
        zoom_dias: zoomUltima ? G.dif(hoje, zoomUltima) : null,
        zoom_txt: zs.length ? 'última presença ' + G.haTempo(zoomUltima, hoje) + ' · ' + zs.length + (zs.length === 1 ? ' reunião lida' : ' reuniões lidas') : 'sem presença nas reuniões lidas',
        grupo_dias30: grupoDias,
        grupo_txt: !gl.ate
          ? 'conversa ainda não importada'
          : grupoDias
            ? 'falou em ' + grupoDias + (grupoDias === 1 ? ' dia' : ' dias') + ' dos últimos ' + C.janelaSinal + ' · última mensagem ' + G.haTempo(grupoUltima, hoje)
            : grupoUltima
              ? 'última mensagem ' + G.haTempo(grupoUltima, hoje)
              : 'sem mensagem na conversa lida',
        conquistas: conquistas,
        passo: passoCs,
        passo_data: passoData ? G.iso(passoData) : '',
        passo_txt: passoTxt,
        presencas: P,
        faltas: F,
        presenca_pct: presencaPct,
        presenciais: presenciais,
        cota_presenciais: cota ? cota.presenciais : 0,
        online: online,
        cota_online: cota ? cota.online : 0,
        carreira: carreira,
        cota_carreira: cota ? cota.carreira : 0,
        sessoes_grupo: sessoesGrupo,
        cota_grupo: cota ? cota.grupo : 0,
        abonos: abonos,
        cota_abonos: cota ? cota.abonos : 0,
        tem_rotina: !!cota,
        ck: ck,
        passos_feitos: passosFeitos,
        passos_total: passosTotal,
        passos_txt: foco || passosFeitos ? passosFeitos + ' de ' + passosTotal : '',
        entregas_feitas: entregasFeitas,
        entregas_total: cicloItens.length,
        checkins: checkins,
        checkin_ultimo_txt: ultimoCk ? G.fmt(ckUlt) + (ultimoCk.nota != null ? ' · nota ' + ultimoCk.nota : '') : '',
        checkin_nota: ultimoCk ? ultimoCk.nota : null,
        subir: !!(ativo && ultimoCk && ultimoCk.subir && r.nivel === 'Circle'),
        checkin_proximo: ckProx ? G.iso(ckProx) : '',
        marcos: marcos.map((d) => G.iso(d)),
        sinal_uso: sinalUso,
        uso_txt: usoTxt,
        sinal_relacao: sinalRelacao,
        relacao_txt: relacaoTxt,
        sinal_progresso: sinalProgresso,
        progresso_txt: progressoTxt,
        sinais_ok: ativo ? sinaisOk : null,
        sinais_total: ativo ? sinais.length : null,
        sinais_txt: ativo ? sinaisOk + ' de ' + sinais.length : '',
        status: status,
        status_txt: G.STATUS[status],
        status_origem: origem,
        acao_txt: acao,
        saude_manual: manual,
        saude_motivo: motivo,
        objetivo: tem(f.objetivo) ? f.objetivo || '' : r.objetivo || '',
        decisao: decisao,
        decisao_txt: decisoes.join(' · '),
        decisao_obs: daPlanilha ? r.obs_pagto || '' : '',
        obs: tem(f.obs) ? f.obs || '' : r.obs_cs || '',
        niver_dias: niverDias,
        alertas: al,
        alertas_txt: al.map((a) => a.t).join(' · '),
        n_alertas: al.length,
        peso_alertas: al.reduce((s, a) => s + PESO_SEV[a.sev], 0),
        sev_max: al.length ? al[0].sev : 'none',
        msg: comMsg ? comMsg.k : '',
      };
    });
};

// ---------- números calculados (cada um aparece em Fontes com a conta) ----------
dash.calc('membros', {
  title: 'Membros com semáforo e gatilhos',
  description: 'Uma linha por pessoa: junta a carteira da planilha com os registros de CS, a presença nos encontros e o que entra sozinho da Hotmart, do Zoom e da conversa do grupo.',
  inputs: ['carteira', 'fichas', 'encontros', 'hotmart', 'zoom', 'grupo', 'apelidos'],
  fn: (carteira, fichas, encontros, hotmart, zoom, grupo, apelidos) => GCS.montar(carteira, fichas, encontros, hotmart, zoom, grupo, apelidos),
});

// ---------- o que entra sozinho: Zoom, nomes a ligar, resumo das fontes e cadastro que falta ----------
dash.calc('zoom_reunioes', {
  title: 'Reuniões do Zoom com membros',
  description: 'Uma linha por reunião lida do Zoom: quem da carteira foi reconhecido pelo nome, quais nomes faltam ligar e se a reunião já está no calendário.',
  inputs: ['zoom', 'carteira', 'apelidos', 'encontros'],
  fn: (zoom, carteira, apelidos, encontros) => GCS.reunioesZoom(zoom, carteira, apelidos, encontros),
});

dash.calc('nomes_pendentes', {
  title: 'Nomes a identificar',
  description: 'Nomes que apareceram no Zoom ou na conversa do grupo e ainda não foram ligados a ninguém da carteira.',
  inputs: ['zoom_reunioes', 'grupo', 'carteira', 'apelidos'],
  fn: (reunioes, grupo, carteira, apelidos) => {
    const casa = GCS.casador(carteira, apelidos);
    const mapa = {};
    const poe = (chave, nome, origem, vezes, dia) => {
      const x = mapa[chave] || (mapa[chave] = { chave: chave, nome: nome, zoom: 0, grupo: 0, ultima: '' });
      x[origem] += vezes;
      if (dia > x.ultima) x.ultima = dia;
    };
    (reunioes || []).forEach((r) => r.pend.forEach((p) => poe(p.chave, p.nome, 'zoom', 1, r.data)));
    const gl = GCS.grupoLido(grupo);
    Object.keys(gl.dias).forEach((dia) =>
      Object.keys(gl.dias[dia]).forEach((k) => {
        const c = casa.chave(k);
        if (!k || c.mid || c.como === 'fora') return;
        poe(k, gl.nomes[k] || k, 'grupo', Number(gl.dias[dia][k]) || 0, dia);
      })
    );
    return Object.keys(mapa)
      .map((k) => {
        const x = mapa[k];
        return {
          chave: x.chave,
          nome: x.nome,
          origem: x.zoom && x.grupo ? 'Zoom e grupo' : x.zoom ? 'Zoom' : 'Grupo',
          reunioes: x.zoom,
          mensagens: x.grupo,
          ultima: x.ultima,
        };
      })
      .sort((a, b) => b.reunioes - a.reunioes || b.mensagens - a.mensagens || a.nome.localeCompare(b.nome, 'pt-BR'));
  },
});

dash.calc('automacao', {
  title: 'O que entra sozinho',
  description: 'Resumo das fontes automáticas entre as pessoas com acesso ativo: área de membros da Hotmart, reuniões do Zoom e conversa do grupo.',
  inputs: ['membros', 'zoom_reunioes', 'nomes_pendentes', 'grupo'],
  fn: (membros, reunioes, pendentes, grupo) => {
    const C = GCS.CFG;
    const ativos = (membros || []).filter((m) => m.ativo);
    const conta = (teste) => ativos.filter(teste).length;
    const gl = GCS.grupoLido(grupo);
    const rs = reunioes || [];
    const datas = rs.map((r) => r.data).sort();
    return [
      {
        ativos: ativos.length,
        hm_consultados: conta((m) => m.hm_conta !== ''),
        hm_com_conta: conta((m) => m.hm_conta === 'sim'),
        hm_sem_conta: conta((m) => m.hm_conta === 'nao'),
        hm_30: conta((m) => m.hm_dias != null && m.hm_dias <= C.janelaSinal),
        hm_90: conta((m) => m.hm_dias != null && m.hm_dias <= C.janelaPresenca),
        zoom_reunioes: rs.length,
        zoom_em_grupo: rs.filter((r) => !r.a_dois).length,
        zoom_a_dois: rs.filter((r) => r.a_dois).length,
        zoom_a_lancar: rs.filter((r) => !r.eid).length,
        zoom_desde: datas.length ? GCS.fmt(GCS.dia(datas[0])) : '-',
        zoom_30: conta((m) => m.zoom_dias != null && m.zoom_dias <= C.janelaSinal),
        nomes_pendentes: (pendentes || []).length,
        grupo_ate: gl.ate ? GCS.fmt(GCS.dia(gl.ate)) : 'conversa ainda não importada',
        grupo_em: gl.em ? GCS.fmt(GCS.dia(gl.em)) : 'nenhuma',
        grupo_pessoas: Object.keys(gl.nomes).length,
        grupo_30: conta((m) => m.grupo_dias30 > 0),
      },
    ];
  },
});

dash.calc('cadastro', {
  title: 'Cadastro que trava a automação',
  description: 'Entre as pessoas com acesso ativo: quem tem um e-mail que a área de membros não reconhece, quem está sem e-mail e quem está sem WhatsApp na carteira.',
  inputs: ['membros'],
  fn: (membros) => {
    const ativos = (membros || []).filter((m) => m.ativo);
    const linha = (item, teste) => {
      const g = ativos.filter(teste);
      return { item: item, pessoas: g.length, nomes: g.map((m) => m.membro).join(', ') || 'ninguém' };
    };
    return [linha('sem_conta', (m) => m.hm_conta === 'nao'), linha('sem_email', (m) => !m.email), linha('sem_whatsapp', (m) => !m.whatsapp)];
  },
});

dash.calc('resumo', {
  title: 'Resumo da carteira',
  description: 'Totais de quem tem acesso ativo, sem contar o grupo Histórico.',
  inputs: ['membros'],
  fn: (membros) => {
    const C = GCS.CFG;
    const ativos = (membros || []).filter((m) => m.ativo);
    const conta = (teste) => ativos.filter(teste).length;
    const presentes = ativos.reduce((s, m) => s + m.presencas, 0);
    const registros = presentes + ativos.reduce((s, m) => s + m.faltas, 0);
    const risco = conta((m) => m.status === 'risco');
    const atencao = conta((m) => m.status === 'atencao');
    const notas = ativos.map((m) => m.checkin_nota).filter((n) => n != null);
    return [
      {
        ativos: ativos.length,
        foco: conta((m) => m.foco),
        sem_contato: conta((m) => m.contato_dias == null || m.contato_dias > C.janelaSinal),
        risco: risco,
        atencao: atencao,
        em_alerta: risco + atencao,
        saudavel: conta((m) => m.status === 'ok'),
        sem_avaliacao: conta((m) => m.status === 'sem'),
        com_uso: conta((m) => m.sinal_uso),
        com_relacao: conta((m) => m.sinal_relacao),
        com_progresso: conta((m) => m.sinal_progresso === true),
        progresso_vale: conta((m) => m.sinal_progresso != null),
        renov_abertas: conta((m) => m.grupo === 'Renovação em aberto'),
        ciclos_aviso: conta((m) => !m.cortesia && m.grupo !== 'Renovação em aberto' && m.dias_fim != null && m.dias_fim >= 0 && m.dias_fim <= C.avisoCiclo),
        pagto_pendente: conta((m) => m.pagto_nivel === 'bad' || m.pagto_nivel === 'warn'),
        presentes: presentes,
        registros: registros,
        presenca_pct: registros ? Math.round((100 * presentes) / registros) : null,
        checkins_com_nota: notas.length,
        nota_media: notas.length ? Math.round((10 * notas.reduce((s, n) => s + n, 0)) / notas.length) / 10 : null,
        notas_baixas: notas.filter((n) => n <= C.notaBaixa).length,
        notas_medias: notas.filter((n) => n > C.notaBaixa && n < C.notaAlta).length,
        notas_altas: notas.filter((n) => n >= C.notaAlta).length,
        sinal_subir: conta((m) => m.subir),
        na_fila: conta((m) => m.n_alertas > 0),
        decisoes: (membros || []).filter((m) => m.decisao_txt).length,
      },
    ];
  },
});

dash.calc('saude_nivel', {
  title: 'Semáforo por nível',
  description: 'Quantas pessoas com acesso ativo estão em cada cor do semáforo, por nível.',
  inputs: ['membros'],
  fn: (membros) => {
    const ativos = (membros || []).filter((m) => m.ativo);
    const niveis = GCS.NIVEIS.concat(ativos.map((m) => m.nivel)).filter((n, i, a) => a.indexOf(n) === i);
    return niveis
      .map((nivel) => {
        const do_nivel = ativos.filter((m) => m.nivel === nivel);
        const conta = (st) => do_nivel.filter((m) => m.status === st).length;
        return { nivel: nivel, saudavel: conta('ok'), atencao: conta('atencao'), risco: conta('risco'), sem_avaliacao: conta('sem'), total: do_nivel.length };
      })
      .filter((r) => r.total > 0);
  },
});

dash.calc('niveis', {
  title: 'Carteira 2027 por nível',
  description: 'Pessoas, pagantes e cortesias do grupo Carteira 2027 em cada nível.',
  inputs: ['membros'],
  fn: (membros) => {
    const foco = (membros || []).filter((m) => m.foco);
    return GCS.NIVEIS.concat(foco.map((m) => m.nivel))
      .filter((n, i, a) => a.indexOf(n) === i)
      .map((nivel) => {
        const g = foco.filter((m) => m.nivel === nivel);
        return { nivel: nivel, pessoas: g.length, pagantes: g.filter((m) => m.vinculo === 'Pagante').length, cortesias: g.filter((m) => m.vinculo === 'Convidado').length };
      })
      .filter((r) => r.pessoas > 0);
  },
});

dash.calc('presenca_encontro', {
  title: 'Presença por encontro',
  description: 'Presentes sobre presentes mais faltas em cada encontro com marcação. Abono e sem marcação ficam fora.',
  inputs: ['encontros'],
  fn: (encontros) =>
    (encontros || [])
      .map((e) => {
        const p = GCS.obj(e.p);
        const marcas = Object.keys(p).map((k) => p[k]);
        const presentes = marcas.filter((s) => s === 'P').length;
        const faltas = marcas.filter((s) => s === 'F').length;
        const d = GCS.dia(e.data);
        return {
          id: e.id,
          data: e.data || '',
          rotulo: GCS.fmtCurta(d),
          titulo: e.titulo || '',
          presentes: presentes,
          faltas: faltas,
          abonos: marcas.filter((s) => s === 'A').length,
          registros: presentes + faltas,
          pct: presentes + faltas ? Math.round((100 * presentes) / (presentes + faltas)) : null,
        };
      })
      .filter((r) => r.data && r.registros > 0)
      .sort((a, b) => (a.data < b.data ? -1 : 1)),
});

dash.calc('ciclos_mes', {
  title: 'Ciclos por mês de término',
  description: 'Quantos ciclos pagos terminam em cada mês, deste até o mesmo mês do ano que vem, separando quem já está com a renovação em aberto. Cortesias ficam fora.',
  inputs: ['membros'],
  fn: (membros) => {
    const hoje = GCS.hoje();
    const base = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const linhas = [];
    for (let i = 0; i < 13; i += 1) {
      const d = new Date(base.getFullYear(), base.getMonth() + i, 1);
      linhas.push({ mes: GCS.iso(d).slice(0, 7), rotulo: GCS.mesRot(d), em_curso: 0, em_aberto: 0, total: 0, nomes: [] });
    }
    const vencidos = { mes: 'vencidos', rotulo: 'já venceu', em_curso: 0, em_aberto: 0, total: 0, nomes: [] };
    (membros || [])
      .filter((m) => m.ativo && m.fim_ciclo && !m.cortesia)
      .forEach((m) => {
        const alvo = m.dias_fim < 0 && m.fim_ciclo.slice(0, 7) < linhas[0].mes ? vencidos : linhas.find((l) => l.mes === m.fim_ciclo.slice(0, 7));
        if (!alvo) return;
        if (m.grupo === 'Renovação em aberto' || m.dias_fim < 0) alvo.em_aberto += 1;
        else alvo.em_curso += 1;
        alvo.total += 1;
        alvo.nomes.push(m.membro);
      });
    return (vencidos.total ? [vencidos] : []).concat(linhas).map((l) => Object.assign({}, l, { nomes: l.nomes.join(', ') }));
  },
});

dash.calc('entrada_item', {
  title: 'Jornada de entrada e entregas por item',
  description: 'Na Carteira 2027, quantas pessoas já concluíram cada passo e quantas têm aquele passo no seu nível.',
  inputs: ['membros'],
  fn: (membros) => {
    const foco = (membros || []).filter((m) => m.foco);
    const linha = { cadastro: foco.filter((m) => m.formulario_ok).length, cadastro_total: foco.length };
    GCS.ENTRADA.concat(GCS.NO_CICLO).forEach((x) => {
      const com_direito = foco.filter((m) => x.niveis.indexOf(m.nivel) >= 0);
      linha[x.k] = com_direito.filter((m) => m.ck[x.k]).length;
      linha[x.k + '_total'] = com_direito.length;
    });
    return [linha];
  },
});

dash.calc('pagamentos', {
  title: 'Pagamentos por situação',
  description: 'Pessoas com acesso ativo em cada situação de pagamento, como está na planilha.',
  inputs: ['membros'],
  fn: (membros) => {
    const ativos = (membros || []).filter((m) => m.ativo);
    const ordem = { bad: 0, warn: 1, na: 2, ok: 3 };
    const mapa = {};
    ativos.forEach((m) => {
      const k = m.pagamento || 'Sem informação';
      if (!mapa[k]) mapa[k] = { situacao: k, pessoas: 0, nivel: m.pagto_nivel };
      mapa[k].pessoas += 1;
    });
    return Object.keys(mapa)
      .map((k) => mapa[k])
      .sort((a, b) => ordem[a.nivel] - ordem[b.nivel] || b.pessoas - a.pessoas);
  },
});

// Boletim de sexta: as cinco linhas para o Brunno, montadas com o que está registrado.
dash.calc('boletim', {
  title: 'Boletim de sexta',
  description: 'Conquistas da semana, a quem mandar mensagem, quem está em risco, datas e o que espera decisão, mais os números do mês.',
  inputs: ['membros'],
  fn: (membros) => {
    const C = GCS.CFG;
    const todos = membros || [];
    const ativos = todos.filter((m) => m.ativo);
    const linhas = [];
    const poe = (parte, texto, mid) => linhas.push({ parte: parte, texto: texto, mid: mid || '' });
    const peso = { Mesa: 0, Group: 1, Circle: 2 };
    const pesoDe = (m) => (peso[m.nivel] == null ? 9 : peso[m.nivel]);
    const plural = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
    // frase do boletim: começa em minúscula depois do nome e termina com um ponto só
    const frase = (t) => {
      const x = String(t || '').trim().replace(/[.\s]+$/, '');
      return x ? x.charAt(0).toLowerCase() + x.slice(1) + '.' : '';
    };

    ativos.forEach((m) => m.conquistas.forEach((c) => poe('conquistas', m.membro + ': ' + frase(c.t || 'contou uma conquista'), m.mid)));
    if (!linhas.length) poe('conquistas', 'Nenhuma conquista registrada na semana.');

    // a quem mandar mensagem: quem já teve contato, esfriou e não respondeu ao último, do mais antigo para o mais recente
    const frios = ativos
      .filter((m) => !m.sinal_relacao && m.contato_dias != null && m.contato_dias >= C.esperaResposta)
      .sort((a, b) => b.interacao_dias - a.interacao_dias || pesoDe(a) - pesoDe(b) || a.ordem - b.ordem);
    const semNenhum = ativos.filter((m) => m.contato_dias == null).length;
    frios.slice(0, C.filaBoletim).forEach((m) => poe('mensagem', m.membro + ' (' + m.nivel + '): ' + m.interacao_dias + ' dias sem interação.', m.mid));
    if (frios.length > C.filaBoletim) poe('mensagem', 'E mais ' + (frios.length - C.filaBoletim) + ' sem interação em ' + C.janelaSinal + ' dias.');
    if (semNenhum) poe('mensagem', plural(semNenhum, 'pessoa ainda sem nenhum contato registrado', 'pessoas ainda sem nenhum contato registrado') + '.');
    if (!frios.length && !semNenhum) poe('mensagem', 'Ninguém esperando mensagem agora.');

    const risco = ativos.filter((m) => m.risco_motivo).sort(GCS.porUrgencia);
    risco.forEach((m) => poe('risco', m.membro + ': ' + frase(m.risco_motivo) + ' ' + (m.contato_dias == null ? 'Sem contato ainda.' : 'Último contato ' + m.contato_txt + '.'), m.mid));
    if (!risco.length) poe('risco', 'Ninguém em risco agora.');

    const nivers = ativos.filter((m) => m.niver_dias != null && m.niver_dias <= 7).length;
    const renov = ativos.filter((m) => !m.cortesia && m.dias_fim != null && m.dias_fim >= 0 && m.dias_fim <= C.avisoCiclo).length;
    const vencidos = ativos.filter((m) => !m.cortesia && m.dias_fim != null && m.dias_fim < 0).length;
    poe(
      'datas',
      plural(nivers, 'aniversário', 'aniversários') +
        ' nos próximos 7 dias · ' +
        plural(renov, 'renovação', 'renovações') +
        ' em ' +
        C.avisoCiclo +
        ' dias' +
        (vencidos ? ' · ' + plural(vencidos, 'ciclo vencido', 'ciclos vencidos') + ' em aberto' : '')
    );

    const dec = todos.filter((m) => m.decisao_txt);
    // passo curto demais vindo da planilha de pagamentos ganha a observação dela, para a decisão caber na linha
    dec.forEach((m) => poe('decisoes', m.membro + ': ' + frase(m.decisao_txt) + (m.decisao_txt.length < 12 && m.decisao_obs ? ' ' + m.decisao_obs.trim().replace(/[.\s]+$/, '') + '.' : ''), m.mid));
    if (!dec.length) poe('decisoes', 'Nada esperando decisão.');

    poe('numeros', 'Ativos por nível: ' + GCS.NIVEIS.map((n) => n + ' ' + ativos.filter((m) => m.nivel === n).length).join(' · '));
    poe('numeros', 'Pagamentos: ' + ativos.filter((m) => m.pagto_nivel === 'bad').length + ' em atraso · ' + ativos.filter((m) => m.pagto_nivel === 'warn').length + ' com pendência');
    poe('numeros', 'Renovações em ' + C.avisoCiclo + ' dias: ' + renov + ' · com sinal de subida de nível: ' + ativos.filter((m) => m.subir).length);
    poe('numeros', 'Semáforo: ' + ['ok', 'atencao', 'risco', 'sem'].map((s) => GCS.STATUS[s].toLowerCase() + ' ' + ativos.filter((m) => m.status === s).length).join(' · '));
    return linhas;
  },
});

})();
