/* Golden · Customer Success · telas
   Vem do protótipo aprovado em 29/12/2026. Ajustes do aplicativo próprio ficam em montar.py. */
(function () {
// Golden · Painel de CS 2027 · telas
// Cada parte que depende dos dados é um desenho (data-draw). Fora deles o script só escuta,
// mostra ou esconde e preenche campos. O texto fixo mora no index.html.
const GC = window.GCS;
const E = { aba: 'hoje', mid: null, formMid: null, eid: null, formEid: null, armar: 0, filaToda: false, zoomTodas: false, tipoZoom: {} };
const FILA_CURTA = 8; // quantos aparecem na fila antes de pedir a fila inteira
const raiz = document.querySelector('.gcs');
const ABAS = ['hoje', 'carteira', 'ficha', 'encontros', 'boletim', 'indicadores', 'automacao', 'mensagens'];
const DESENHOS = {
  hoje: ['num', 'cfg', 'fila', 'fila-n', 'decisoes', 'proximos'],
  carteira: ['tabela'],
  ficha: ['ficha-sel', 'fic', 'cfg', 'fic-status', 'fic-sinal', 'fic-alertas', 'ck-data', 'marco', 'fic-hist', 'fic-presencas', 'fic-msg', 'fic-msg-titulo'],
  encontros: ['enc-lista', 'enc-titulo', 'enc-sub', 'enc-painel'],
  boletim: ['bol', 'bol-data'],
  indicadores: ['num', 'cfg', 'barra', 'g-saude', 'g-presenca', 'g-ciclos', 'g-pagamentos', 'g-niveis'],
  automacao: ['num', 'cfg', 'zoom-lista', 'nomes-lista', 'apelidos-lista'],
  mensagens: [],
};
['financeiro', 'agenda', 'avisos', 'usuarios', 'integracoes'].forEach((a) => {
  ABAS.push(a);
  DESENHOS[a] = [];
});
window.GCS_TELAS = { ABAS: ABAS, DESENHOS: DESENHOS, E: E };
const COR = { ok: 'var(--color-ok)', warn: 'var(--color-warn)', bad: 'var(--color-bad)', mudo: 'var(--cds-chart-muted)' };
const ROTULO_MARCA = { P: 'Presente', F: 'Faltou', A: 'Abono' };

// ---------- utilitários ----------
const cria = (tag, cls, txt) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
};
const cada = (sel, fn) => {
  document.querySelectorAll(sel).forEach(fn);
};
const campo = (id) => document.getElementById(id);
const valor = (id) => {
  const e = campo(id);
  return e ? e.value : '';
};
const poe = (id, v) => {
  const e = campo(id);
  if (e) e.value = v == null ? '' : v;
};
const semAcento = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const slug = (s) =>
  semAcento(s)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
const linhas = (id) => {
  const d = dash.data(id);
  return d && d.status === 'ok' && Array.isArray(d.data) ? d.data : null;
};
const redesenhar = (nomes) => {
  nomes.forEach((n) => {
    try {
      dash.draw(n);
    } catch (e) {
      /* desenho ainda não registrado */
    }
  });
};

// Tira o esqueleto, devolve as linhas se a fonte carregou e avisa no próprio lugar se falhou.
function pronto(elm, id) {
  const d = dash.data(id);
  if (!d || d.status !== 'loading') elm.classList.remove('dash-skeleton');
  if (d && d.status === 'ok' && Array.isArray(d.data)) return d.data;
  elm.replaceChildren();
  if (d && d.status === 'error') {
    const txt = 'Não carregou. Atualize a página.';
    if (elm.tagName === 'TBODY') {
      const tr = cria('tr');
      const td = cria('td', 'gcs-erro', txt);
      td.colSpan = 12;
      tr.append(td);
      elm.append(tr);
    } else if (elm.tagName === 'UL') elm.append(cria('li', 'gcs-erro', txt));
    else if (elm.tagName !== 'SELECT') elm.append(cria('span', 'gcs-erro', txt));
  }
  return null;
}

// Refaz o conteúdo sem perder o foco do teclado.
const chaveBotao = (b) => [b.dataset.act, b.dataset.mid, b.dataset.eid, b.dataset.v, b.dataset.zid, b.dataset.chave].join('|');
function comFoco(elm, refazer) {
  const a = document.activeElement;
  let chave = null;
  if (a && a !== elm && elm.contains(a) && a.dataset && a.dataset.act) chave = chaveBotao(a);
  refazer();
  if (chave) {
    const alvo = Array.prototype.find.call(elm.querySelectorAll('[data-act]'), (b) => chaveBotao(b) === chave);
    if (alvo) alvo.focus({ preventScroll: true });
  }
}

const marca = (e, campoNome, mid) => {
  e.dataset.source = 'membros';
  e.dataset.field = campoNome;
  e.dataset.where = 'mid=' + encodeURIComponent(mid);
  return e;
};
const atual = (ms) => (ms || []).find((m) => m.mid === E.mid) || null;
const pilula = (m) => marca(cria('span', 'gcs-pill gcs-st-' + m.status, m.status_txt), 'status_txt', m.mid);
const botao = (txt, act, dados, cls) => {
  const b = cria('button', 'gcs-btn ' + (cls || ''), txt);
  b.type = 'button';
  b.dataset.act = act;
  Object.keys(dados || {}).forEach((k) => {
    b.dataset[k] = dados[k];
  });
  return b;
};
const nomeBotao = (m) => {
  const b = cria('button', 'gcs-link', m.membro);
  b.type = 'button';
  b.dataset.act = 'ficha';
  b.dataset.mid = m.mid;
  return marca(b, 'membro', m.mid);
};

// Modelos de mensagem: o texto é o da aba Mensagens, com o nome e a data do ciclo já trocados.
function textoModelo(k) {
  const p = document.querySelector('.gcs-modelo[data-msg="' + k + '"]');
  return p
    ? p.textContent
        .split('\n')
        .map((l) => l.trim())
        .join('\n')
        .trim()
    : '';
}
function tituloModelo(k) {
  const h = document.querySelector('.gcs-modelo-titulo[data-msg="' + k + '"]');
  return h ? h.textContent.trim() : '';
}
function mensagemPara(m) {
  if (!m || !m.msg) return '';
  // a data do ciclo só entra na mensagem enquanto ainda está por vir; ciclo já encerrado fica com o colchete para quem envia ajustar
  const fim = m.dias_fim != null && m.dias_fim >= 0 ? GC.fmt(GC.dia(m.fim_ciclo)) : '';
  return textoModelo(m.msg)
    .split('[nome]')
    .join(m.primeiro)
    .split('[data]')
    .join(fim || '[data]');
}
// O boletim copiado sai no formato do WhatsApp: títulos entre asteriscos, uma linha por item.
function textoBoletim(id) {
  const corpo = campo(id);
  if (!corpo) return '';
  const saida = [];
  Array.prototype.forEach.call(corpo.children, (c) => {
    if (c.tagName === 'UL') Array.prototype.forEach.call(c.children, (li) => saida.push(li.textContent.trim()));
    else if (c.classList.contains('gcs-bol-titulo')) saida.push('*' + c.textContent.replace(/\s+/g, ' ').trim() + '*');
    else saida.push('', '*' + c.textContent.trim() + '*');
  });
  return saida.join('\n');
}
// Copia para a área de transferência. Se o navegador recusar o caminho direto, usa o campo de apoio que já está na página;
// se nem assim der, avisa para a pessoa selecionar e copiar.
function copiar(txt, b) {
  if (!txt) return;
  const feito = () => {
    b.classList.add('is-feito');
    setTimeout(() => b.classList.remove('is-feito'), 1600);
    cada('#nao-copiou', (p) => {
      p.hidden = true;
    });
  };
  const reserva = () => {
    let ok = false;
    cada('#area-copia', (ta) => {
      ta.value = txt;
      ta.focus({ preventScroll: true });
      ta.select();
      try {
        ok = document.execCommand('copy');
      } catch (e) {
        ok = false;
      }
      ta.value = '';
    });
    if (b.focus) b.focus({ preventScroll: true });
    if (ok) feito();
    else {
      cada('#nao-copiou', (p) => {
        p.hidden = false;
      });
      clearTimeout(copiar.t);
      copiar.t = setTimeout(() => {
        cada('#nao-copiou', (p) => {
          p.hidden = true;
        });
      }, 9000);
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(feito, reserva);
  else reserva();
}

// ---------- gravação: uma escrita por vez em cada registro ----------
const esperas = {};
function sinal(falhou) {
  cada('#nao-salvo', (p) => {
    p.hidden = !falhou;
  });
  cada('#salvo', (p) => {
    p.hidden = falhou;
  });
  clearTimeout(sinal.t);
  sinal.t = setTimeout(
    () => {
      cada('#salvo, #nao-salvo', (p) => {
        p.hidden = true;
      });
    },
    falhou ? 9000 : 2200
  );
}
// Com inteiro, o que montarPatch devolve vira o registro todo, no lugar do que havia.
function gravar(caminho, montarPatch, inteiro) {
  const passo = async () => {
    const db = await claude.use('db');
    if (!db) throw new Error('sem acesso ao banco');
    const ref = db.doc(caminho);
    const foto = await ref.get();
    const patch = montarPatch(foto.exists ? foto.data() || {} : {}, foto.exists);
    if (!patch) return;
    if (foto.exists && !inteiro) await ref.update(patch);
    else if (!foto.exists && foto.metadata && foto.metadata.fromCache) throw new Error('leitura não confirmada');
    else await ref.set(patch);
  };
  const p = (esperas[caminho] || Promise.resolve()).then(passo).then(
    () => {
      sinal(false);
      return true;
    },
    () => {
      sinal(true);
      return false;
    }
  );
  esperas[caminho] = p;
  return p;
}
const nomeDe = (mid) => {
  const m = (linhas('membros') || []).find((x) => x.mid === mid);
  return m ? m.membro : mid;
};

// ---------- números e referências ----------
dash.draw('num', (e) => {
  const d = dash.data(e.dataset.source);
  if (!d || d.status !== 'loading') e.classList.remove('dash-skeleton');
  const r = d && d.status === 'ok' && Array.isArray(d.data) ? d.data[Number(e.dataset.row || 0)] : null;
  const v = r ? r[e.dataset.field] : null;
  e.textContent = v == null ? '-' : String(v);
});
dash.draw('cfg', (e) => {
  const v = GC.CFG[e.dataset.cfg];
  const d = typeof v === 'string' ? GC.dia(v) : null;
  e.textContent = d ? GC.fmt(d) : String(v);
});
dash.draw('barra', (e) => {
  const rs = linhas(e.dataset.source);
  const r = rs && rs[0];
  const v = r ? Number(r[e.dataset.campo]) || 0 : 0;
  const t = r ? Number(r[e.dataset.total]) || 0 : 0;
  e.style.width = t ? Math.round((100 * v) / t) + '%' : '0%';
  e.style.background = COR[e.dataset.cor] || dash.colors[0];
});

// ---------- Hoje ----------
function itemFila(m) {
  const li = cria('li', 'gcs-item gcs-borda-' + m.sev_max);
  const quem = cria('div', 'gcs-item-quem');
  const tags = cria('div', 'gcs-tags');
  tags.append(marca(cria('span', 'gcs-chip', m.nivel), 'nivel', m.mid), pilula(m));
  quem.append(nomeBotao(m), tags);
  const meio = cria('div', 'gcs-item-meio');
  const porque = marca(cria('div', 'gcs-item-porque'), 'alertas_txt', m.mid);
  m.alertas.forEach((a) => porque.append(cria('span', 'gcs-al gcs-sev-' + a.sev, a.t)));
  meio.append(porque);
  if (m.passo_txt) meio.append(marca(cria('div', 'gcs-item-passo', m.passo_txt), 'passo_txt', m.mid));
  const acoes = cria('div', 'gcs-item-acoes');
  const botoes = cria('div', 'gcs-item-botoes');
  botoes.append(botao('Registrar contato', 'registrar', { mid: m.mid }));
  acoes.append(botoes);
  if (m.msg && tituloModelo(m.msg)) {
    const b = botao('', 'copiar-msg', { mid: m.mid }, 'gcs-btn-sec gcs-duplo');
    b.append(cria('span', 'gcs-l1', 'Copiar mensagem'), cria('span', 'gcs-l2', 'Copiada'));
    botoes.append(b);
    acoes.append(cria('span', 'gcs-mini', 'Modelo: ' + tituloModelo(m.msg)));
  }
  li.append(quem, meio, acoes);
  return li;
}
function filaItens(ms) {
  const motivo = valor('f-fila');
  return ms.filter((m) => m.ativo && m.n_alertas > 0 && (!motivo || m.alertas.some((a) => a.g === motivo))).sort(GC.porUrgencia);
}
dash.draw('fila', (ul) => {
  const ms = pronto(ul, 'membros');
  if (!ms) return;
  const todos = filaItens(ms);
  const itens = E.filaToda ? todos : todos.slice(0, FILA_CURTA);
  cada('[data-vazio="fila"]', (p) => {
    p.hidden = todos.length > 0;
  });
  cada('#fila-pe', (d) => {
    d.hidden = todos.length <= FILA_CURTA;
  });
  comFoco(ul, () => ul.replaceChildren.apply(ul, itens.map(itemFila)));
});
dash.draw('fila-n', (e) => {
  const ms = linhas('membros');
  const total = ms ? filaItens(ms).length : 0;
  e.textContent = String(e.dataset.n === 'total' || E.filaToda ? total : Math.min(total, FILA_CURTA));
});
dash.draw('decisoes', (ul) => {
  const ms = pronto(ul, 'membros');
  if (!ms) return;
  const itens = ms.filter((m) => m.decisao_txt);
  cada('[data-vazio="decisoes"]', (p) => {
    p.hidden = itens.length > 0;
  });
  comFoco(ul, () =>
    ul.replaceChildren.apply(
      ul,
      itens.map((m) => {
        const li = cria('li', 'gcs-linha');
        const topo = cria('div', 'gcs-linha-topo');
        topo.append(nomeBotao(m), marca(cria('span', 'gcs-chip', m.grupo), 'grupo', m.mid));
        li.append(topo, marca(cria('p', '', m.decisao_txt), 'decisao_txt', m.mid));
        if (m.decisao_obs) li.append(marca(cria('p', 'gcs-mini', m.decisao_obs), 'decisao_obs', m.mid));
        return li;
      })
    )
  );
});

const ordenados = (es) =>
  es
    .filter((e) => GC.dia(e.data))
    .slice()
    .sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0));
function quando(e) {
  const d1 = GC.dia(e.data);
  const d2 = GC.dia(e.fim);
  if (!d1) return '';
  if (d2 && d2 > d1) return GC.semana(d1) + ' ' + GC.fmtCurta(d1) + ' a ' + GC.semana(d2) + ' ' + GC.fmt(d2);
  return GC.semana(d1) + ' ' + GC.fmt(d1);
}
const contagem = (e) => {
  const p = GC.obj(e.p);
  const v = Object.keys(p).map((k) => p[k]);
  return { P: v.filter((s) => s === 'P').length, F: v.filter((s) => s === 'F').length, A: v.filter((s) => s === 'A').length };
};
const ultimoDia = (e) => GC.dia(e.fim) || GC.dia(e.data);

dash.draw('proximos', (ul) => {
  const es = pronto(ul, 'encontros');
  if (!es) return;
  const hoje = GC.hoje();
  const itens = ordenados(es)
    .filter((e) => ultimoDia(e) >= hoje)
    .slice(0, 4);
  cada('[data-vazio="proximos"]', (p) => {
    p.hidden = itens.length > 0;
  });
  comFoco(ul, () =>
    ul.replaceChildren.apply(
      ul,
      itens.map((e) => {
        const li = cria('li', 'gcs-linha');
        const b = cria('button', 'gcs-link', e.titulo || 'Encontro');
        b.type = 'button';
        b.dataset.act = 'encontro';
        b.dataset.eid = e.id;
        const dias = GC.dif(GC.dia(e.data), hoje);
        li.append(b, cria('p', '', quando(e)), cria('p', 'gcs-mini', [e.local, e.tipo, dias > 0 ? 'faltam ' + dias + ' dias' : 'é hoje'].filter(Boolean).join(' · ')));
        return li;
      })
    )
  );
});

// ---------- Carteira ----------
function celula(txt, cls) {
  return cria('td', cls || '', txt == null || txt === '' ? '-' : String(txt));
}
function linhaTabela(m) {
  const tr = cria('tr');
  tr.dataset.key = m.mid;
  const nome = cria('td');
  const b = cria('button', 'gcs-link', m.membro);
  b.type = 'button';
  b.dataset.act = 'ficha';
  b.dataset.mid = m.mid;
  nome.append(b);
  const st = cria('td');
  st.append(cria('span', 'gcs-pill gcs-st-' + m.status, m.status_txt));
  tr.append(
    nome,
    celula(m.nivel, 'gcs-nq'),
    celula(m.grupo),
    st,
    celula(m.sinais_txt, 'gcs-nq'),
    celula(m.ativo ? m.uso_txt : ''),
    celula(m.ativo ? m.contato_txt : '', 'gcs-nq'),
    celula(m.passos_txt, 'gcs-nq'),
    celula(m.pagamento),
    celula(m.fim_txt),
    celula(m.n_alertas, 'gcs-num')
  );
  return tr;
}
dash.draw('tabela', (tb) => {
  const ms = pronto(tb, 'membros');
  if (!ms) return;
  const g = valor('f-grupo');
  const n = valor('f-nivel');
  const s = valor('f-saude');
  const q = semAcento(valor('f-busca').trim());
  const sel = ms.filter(
    (m) => (g === 'ativos' ? m.ativo : !g || m.grupo === g) && (!n || m.nivel === n) && (!s || m.status === s) && (!q || semAcento(m.membro).indexOf(q) >= 0)
  );
  cada('[data-vazio="tabela"]', (p) => {
    p.hidden = sel.length > 0;
  });
  comFoco(tb, () => tb.replaceChildren.apply(tb, sel.map(linhaTabela)));
});

// ---------- Ficha ----------
const FIC = {};
dash.draw('fic', (e) => {
  const d = dash.data('membros');
  if (!d || d.status !== 'loading') e.classList.remove('dash-skeleton');
  const m = d && d.status === 'ok' ? atual(d.data) : null;
  const k = e.dataset.f;
  if (!m) {
    e.textContent = '-';
    return;
  }
  const v = FIC[k] ? FIC[k](m) : m[k];
  e.textContent = v == null || v === '' ? '-' : String(v);
  if (k in m && !FIC[k]) marca(e, k, m.mid);
});
dash.draw('fic-status', (e) => {
  const m = atual(linhas('membros'));
  e.replaceChildren();
  if (m) e.append(pilula(m));
  ajustarFicha();
});
dash.draw('fic-sinal', (e) => {
  const m = atual(linhas('membros'));
  const v = m && m.ativo ? m['sinal_' + e.dataset.s] : null;
  const estado = v === true ? 'sim' : v === false ? 'nao' : 'na';
  ['sim', 'nao', 'na'].forEach((k) => e.classList.toggle('gcs-sinal-' + k, k === estado));
  e.textContent = !m || !m.ativo ? '-' : v === true ? 'Sim' : v === false ? 'Não' : 'Ainda não vale';
});
dash.draw('fic-alertas', (e) => {
  const m = atual(linhas('membros'));
  const al = m ? m.alertas : [];
  cada('[data-vazio="fic-alertas"]', (p) => {
    p.hidden = !m || al.length > 0;
  });
  e.replaceChildren.apply(
    e,
    al.map((a) => cria('span', 'gcs-al gcs-sev-' + a.sev, a.t))
  );
  if (m) marca(e, 'alertas_txt', m.mid);
});
// Mostra na ficha só o que vale para o membro e marca o que já foi feito. Não escreve texto: liga e desliga partes fixas.
// Jornada, entregas e check-in são da Carteira 2027; os outros grupos têm acompanhamento leve, com foco na renovação.
function ajustarFicha() {
  const m = atual(linhas('membros'));
  const algumFeito = !!m && Object.keys(m.ck).some((k) => m.ck[k]);
  const comJornada = !!m && m.tem_rotina && (m.foco || algumFeito);
  cada('#checks li[data-item], #checks-ciclo li[data-item]', (li) => {
    const k = li.dataset.item;
    const niveis = (li.dataset.niveis || '').split(' ');
    li.hidden = k === 'cadastro' ? !m || !m.foco : !comJornada || niveis.indexOf(m.nivel) < 0;
    li.querySelectorAll('input[type="checkbox"]').forEach((c) => {
      c.checked = !!m && (k === 'cadastro' ? m.formulario_ok : !!m.ck[k]);
      c.disabled = !m || k === 'cadastro';
    });
  });
  cada('#checks', (ul) => {
    ul.hidden = !m || (!m.foco && !comJornada);
  });
  cada('#bloco-ciclo', (b) => {
    b.hidden = !comJornada;
  });
  cada('#nota-jornada', (p) => {
    p.hidden = !comJornada;
  });
  cada('#nota-mesa', (p) => {
    p.hidden = !m || !m.foco || m.tem_rotina;
  });
  cada('#nota-leve', (p) => {
    p.hidden = !m || m.foco || comJornada;
  });
  cada('#ficha-checkin', (c) => {
    c.hidden = !m || !m.foco;
  });
  cada('#marcos', (ul) => {
    ul.hidden = !m || !m.marcos.length;
  });
  cada('#sem-marcos', (p) => {
    p.hidden = !m || m.marcos.length > 0;
  });
  cada('[data-atende]', (p) => {
    p.hidden = !m || !m.ativo || p.dataset.atende !== m.nivel;
  });
  cada('#semaforo', (b) => {
    b.hidden = !m || !m.ativo;
  });
}
dash.draw('ck-data', (e) => {
  const m = atual(linhas('membros'));
  const d = m ? GC.dia(m.ck[e.dataset.item]) : null;
  e.textContent = d ? 'em ' + GC.fmt(d) : '';
});
dash.draw('marco', (e) => {
  const m = atual(linhas('membros'));
  const iso = m ? m.marcos[Number(e.dataset.i)] : '';
  const d = GC.dia(iso);
  const li = e.parentElement;
  const hoje = GC.hoje();
  const proximo = !!d && iso === m.checkin_proximo;
  if (li) {
    li.classList.toggle('gcs-marco-proximo', proximo);
    li.classList.toggle('gcs-marco-passou', !!d && !proximo && d < hoje);
  }
  if (!d) {
    e.textContent = '-';
    return;
  }
  const quando = proximo
    ? d < hoje
      ? 'próximo, atrasado há ' + GC.dif(hoje, d) + ' dias'
      : 'próximo, faltam ' + GC.dif(d, hoje) + ' dias'
    : d < hoje
      ? 'já passou'
      : 'faltam ' + GC.dif(d, hoje) + ' dias';
  e.textContent = GC.fmt(d) + ' · ' + quando;
});
dash.draw('fic-hist', (ul) => {
  const m = atual(linhas('membros'));
  const hs = m ? m.hist : [];
  cada('[data-vazio="fic-hist"]', (p) => {
    p.hidden = !m || hs.length > 0;
  });
  ul.replaceChildren.apply(
    ul,
    hs.slice(0, 40).map((h) => {
      const li = cria('li', 'gcs-linha');
      const topo = cria('div', 'gcs-linha-topo');
      topo.append(cria('b', '', GC.fmt(GC.dia(h.d))), cria('span', 'gcs-chip', h.c || 'Contato'));
      if (h.k === 'conquista') topo.append(cria('span', 'gcs-pill gcs-st-ok', 'Conquista'));
      if (h.auto) topo.append(cria('span', 'gcs-chip', 'entrou sozinho'));
      if (!h.r) topo.append(cria('span', 'gcs-chip', 'sem resposta'));
      li.append(topo);
      if (h.t) li.append(cria('p', 'gcs-linha-texto', h.t));
      return li;
    })
  );
});
dash.draw('fic-presencas', (ul) => {
  const m = atual(linhas('membros'));
  const es = linhas('encontros');
  const hoje = GC.hoje();
  const itens = m && es ? ordenados(es).filter((e) => GC.dia(e.data) <= hoje || GC.obj(e.p)[m.mid]) : [];
  cada('[data-vazio="fic-presencas"]', (p) => {
    p.hidden = !m || itens.length > 0;
  });
  ul.replaceChildren.apply(
    ul,
    itens.map((e) => {
      const s = GC.obj(e.p)[m.mid];
      const li = cria('li', 'gcs-linha gcs-linha-lado');
      const txt = cria('div');
      txt.append(cria('b', '', e.titulo || 'Encontro'), cria('p', 'gcs-mini', quando(e)));
      li.append(txt, cria('span', 'gcs-pill gcs-marca-' + (s || 'nada'), ROTULO_MARCA[s] || 'Sem marcação'));
      return li;
    })
  );
});
dash.draw('fic-msg', (e) => {
  const m = atual(linhas('membros'));
  const txt = mensagemPara(m);
  cada('#sugestao', (b) => {
    b.hidden = !txt;
  });
  e.textContent = txt;
});
dash.draw('fic-msg-titulo', (e) => {
  const m = atual(linhas('membros'));
  e.textContent = m && m.msg ? tituloModelo(m.msg) : '';
});
dash.draw('ficha-sel', (sel) => {
  const ms = linhas('membros');
  if (!ms) {
    sel.replaceChildren();
    return;
  }
  const grupos = [];
  ms.forEach((m) => {
    if (grupos.indexOf(m.grupo) < 0) grupos.push(m.grupo);
  });
  if (document.activeElement !== sel || sel.options.length !== ms.length) {
    sel.replaceChildren.apply(
      sel,
      grupos.map((g) => {
        const og = document.createElement('optgroup');
        og.label = g;
        ms.filter((m) => m.grupo === g).forEach((m) => og.append(new Option(m.membro, m.mid)));
        return og;
      })
    );
  }
  sel.value = E.mid || '';
  sel.onchange = () => trocarMembro(sel.value);
});

// Preenche os campos fixos da ficha com o que já está registrado. Só quando o membro muda, para não apagar o que está sendo digitado.
function preencher(ms) {
  const m = atual(ms);
  const hoje = GC.iso(GC.hoje());
  E.formMid = E.mid;
  poe('c-data', hoje);
  poe('c-resposta', 'sim');
  poe('c-tipo', 'contato');
  poe('c-resumo', '');
  poe('c-passo', m ? m.passo : '');
  poe('c-passo-data', m ? m.passo_data : '');
  poe('k-data', hoje);
  poe('k-mudou', 'sim');
  poe('k-subir', 'nao');
  poe('k-nota', '');
  poe('k-texto', '');
  poe('k-prio', '');
  poe('a-saude', m ? m.saude_manual : '');
  poe('a-motivo', m ? m.saude_motivo : '');
  poe('a-objetivo', m ? m.objetivo : '');
  poe('a-decisao', m ? m.decisao : '');
  poe('a-obs', m ? m.obs : '');
}
function trocarMembro(mid) {
  if (!mid) return;
  E.mid = mid;
  preencher(linhas('membros'));
  ajustarFicha();
  redesenhar(DESENHOS.ficha);
}
function abrirFicha(mid, focarContato) {
  E.mid = mid;
  preencher(linhas('membros'));
  ajustarFicha();
  abrir('ficha');
  if (focarContato) {
    const c = campo('c-resumo');
    if (c) c.focus();
  }
}

// ---------- Encontros ----------
function escolherEncontro(es) {
  const ord = ordenados(es);
  if (!ord.length) return null;
  const hoje = GC.hoje();
  // o mais recente já realizado sem marcação; senão o próximo; senão o último
  const pendente = ord.filter((e) => ultimoDia(e) <= hoje && !contagem(e).P && !contagem(e).F).pop();
  const proximo = ord.find((e) => ultimoDia(e) >= hoje);
  return (pendente || proximo || ord[ord.length - 1]).id;
}
const encontroAtual = () => (linhas('encontros') || []).find((e) => e.id === E.eid) || null;
// Carrega a saída registrada no campo. Só quando o encontro muda, para não apagar o que está sendo digitado.
function preencherEncontro() {
  if (E.formEid === E.eid) return;
  const enc = encontroAtual();
  if (E.eid && !enc) return;
  E.formEid = E.eid;
  poe('s-saida', enc ? enc.saida || '' : '');
}

dash.draw('enc-lista', (ul) => {
  const es = pronto(ul, 'encontros');
  if (!es) return;
  const ord = ordenados(es);
  const hoje = GC.hoje();
  cada('[data-vazio="enc-lista"]', (p) => {
    p.hidden = ord.length > 0;
  });
  comFoco(ul, () =>
    ul.replaceChildren.apply(
      ul,
      ord.map((e) => {
        const li = cria('li');
        const b = cria('button', 'gcs-enc-item');
        b.type = 'button';
        b.dataset.act = 'encontro';
        b.dataset.eid = e.id;
        b.setAttribute('aria-pressed', e.id === E.eid ? 'true' : 'false');
        const c = contagem(e);
        const passou = ultimoDia(e) < hoje;
        const tantos = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
        const resumo =
          c.P + c.F + c.A
            ? tantos(c.P, 'presente', 'presentes') + ' · ' + tantos(c.F, 'falta', 'faltas') + (c.A ? ' · ' + tantos(c.A, 'abono', 'abonos') : '')
            : passou
              ? 'presença ainda não marcada'
              : 'a realizar';
        b.append(
          cria('span', 'gcs-enc-quando', quando(e)),
          cria('b', 'gcs-enc-nome', e.titulo || 'Encontro'),
          cria('span', 'gcs-mini', [e.local, e.tipo].filter(Boolean).join(' · ')),
          cria('span', 'gcs-mini ' + (passou && !(c.P + c.F + c.A) ? 'gcs-txt-warn' : ''), resumo)
        );
        if (e.saida) b.append(cria('span', 'gcs-mini', 'Saída: ' + e.saida));
        li.append(b);
        return li;
      })
    )
  );
});
dash.draw('enc-titulo', (e) => {
  const enc = encontroAtual();
  e.textContent = enc ? enc.titulo || 'Encontro' : 'Presença';
});
dash.draw('enc-sub', (e) => {
  const enc = encontroAtual();
  e.textContent = enc ? [quando(enc), enc.local, enc.tipo].filter(Boolean).join(' · ') : '';
});
function esperados(ms) {
  const n = valor('p-nivel');
  const ordem = { Mesa: 0, Group: 1, Circle: 2 };
  return ms
    .filter((m) => m.ativo && (!n || m.nivel === n))
    .slice()
    .sort((a, b) => (ordem[a.nivel] == null ? 9 : ordem[a.nivel]) - (ordem[b.nivel] == null ? 9 : ordem[b.nivel]) || a.membro.localeCompare(b.membro, 'pt-BR'));
}
dash.draw('enc-painel', (ul) => {
  const ms = pronto(ul, 'membros');
  const enc = encontroAtual();
  cada('[data-vazio="enc-painel"]', (p) => {
    p.hidden = !!enc;
  });
  cada('#acoes-presenca, #form-saida', (d) => {
    d.hidden = !enc;
  });
  if (!ms || !enc) {
    ul.replaceChildren();
    return;
  }
  const p = GC.obj(enc.p);
  comFoco(ul, () =>
    ul.replaceChildren.apply(
      ul,
      esperados(ms).map((m) => {
        const li = cria('li', 'gcs-pres-linha');
        const quem = cria('div', 'gcs-pres-quem');
        quem.append(nomeBotao(m), cria('span', 'gcs-chip', m.nivel));
        const seg = cria('div', 'gcs-seg');
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', 'Presença de ' + m.membro);
        ['P', 'F', 'A'].forEach((v) => {
          if (v === 'A' && !(m.cota_abonos && enc.tipo === 'Presencial') && p[m.mid] !== 'A') return;
          const b = botao(ROTULO_MARCA[v], 'marcar', { mid: m.mid, v: v }, 'gcs-seg-b gcs-seg-' + v);
          b.setAttribute('aria-pressed', p[m.mid] === v ? 'true' : 'false');
          seg.append(b);
        });
        li.append(quem, seg);
        return li;
      })
    )
  );
});

// ---------- Boletim ----------
dash.draw('bol', (ul) => {
  const rs = pronto(ul, 'boletim');
  if (!rs) return;
  ul.replaceChildren.apply(
    ul,
    rs.filter((r) => r.parte === ul.dataset.parte).map((r) => cria('li', '', r.texto))
  );
});
dash.draw('bol-data', (e) => {
  const h = GC.hoje();
  e.textContent = e.dataset.qual === 'mes' ? GC.mesRot(h).toUpperCase() : GC.fmtCurta(GC.maisDias(h, -((h.getDay() + 6) % 7)));
});

// ---------- Indicadores ----------
function dica(box) {
  const t = cria('div', 'gcs-dica');
  t.hidden = true;
  box.append(t);
  return {
    mostrar: (ev, textos) => {
      t.replaceChildren.apply(
        t,
        textos.filter(Boolean).map((x, i) => cria(i ? 'span' : 'b', '', x))
      );
      t.hidden = false;
      const r = box.getBoundingClientRect();
      const x = Math.min(Math.max(8, ev.clientX - r.left + 12), Math.max(8, r.width - t.offsetWidth - 8));
      const y = Math.max(4, ev.clientY - r.top - t.offsetHeight - 10);
      t.style.left = x + 'px';
      t.style.top = y + 'px';
    },
    esconder: () => {
      t.hidden = true;
    },
  };
}
const nomeSerie = (grafico, serie) => {
  const s = document.querySelector('[data-legenda="' + grafico + '"] [data-serie="' + serie + '"]');
  return s ? s.textContent.trim() : serie;
};

dash.draw('g-saude', (box) => {
  const rs = pronto(box, 'saude_nivel');
  if (!rs) return;
  cada('[data-vazio="g-saude"]', (p) => {
    p.hidden = rs.length > 0;
  });
  box.replaceChildren();
  const partes = [
    ['saudavel', 'ok'],
    ['atencao', 'warn'],
    ['risco', 'bad'],
    ['sem_avaliacao', 'mudo'],
  ];
  const max = Math.max.apply(null, rs.map((r) => r.total).concat([1]));
  rs.forEach((r) => {
    const linha = cria('div', 'gcs-emp');
    const trilho = cria('div', 'gcs-emp-trilho');
    const barra = cria('div', 'gcs-emp-barra');
    barra.style.width = Math.max(6, Math.round((100 * r.total) / max)) + '%';
    partes.forEach((par) => {
      const n = r[par[0]];
      if (!n) return;
      const seg = cria('span', 'gcs-emp-seg gcs-cor-' + par[1], String(n));
      seg.style.flexGrow = String(n);
      seg.dataset.t1 = r.nivel + ' · ' + nomeSerie('saude', par[0]);
      seg.dataset.t2 = n + ' de ' + r.total + ' pessoas';
      barra.append(seg);
    });
    trilho.append(barra);
    linha.append(cria('span', 'gcs-emp-rot', r.nivel), trilho, cria('b', 'gcs-emp-total', String(r.total)));
    box.append(linha);
  });
  const tip = dica(box);
  box.onpointermove = (ev) => {
    const seg = ev.target.closest ? ev.target.closest('.gcs-emp-seg') : null;
    if (seg) tip.mostrar(ev, [seg.dataset.t1, seg.dataset.t2]);
    else tip.esconder();
  };
  box.onpointerleave = tip.esconder;
  box.setAttribute('role', 'img');
  box.setAttribute(
    'aria-label',
    'Semáforo por nível: ' + rs.map((r) => r.nivel + ' com ' + r.total + ' pessoas, ' + r.saudavel + ' saudáveis, ' + r.atencao + ' em atenção, ' + r.risco + ' em risco e ' + r.sem_avaliacao + ' sem avaliação').join('; ')
  );
});

// Gráfico de colunas empilhadas com eixo, grade, valor impresso e dica ao apontar.
function colunas(box, dados, opt) {
  box.replaceChildren();
  const W = Math.max(260, box.clientWidth || 0);
  const H = opt.altura || 240;
  const m = { t: 22, r: 6, b: 26, l: opt.sufixo ? 44 : 34 };
  const svg = d3
    .select(box)
    .append('svg')
    .attr('class', 'gcs-svg')
    .attr('width', W)
    .attr('height', H)
    .attr('viewBox', '0 0 ' + W + ' ' + H)
    .attr('role', 'img')
    .attr('aria-label', opt.aria);
  // poucas colunas não se esticam pela largura toda: ficam à esquerda, com largura de leitura
  const x = d3
    .scaleBand()
    .domain(dados.map((d, i) => i))
    .range([m.l, m.l + Math.min(W - m.r - m.l, dados.length * 120)])
    .padding(0.3);
  const topo = opt.max || Math.max(1, d3.max(dados, (d) => d.total));
  const y = d3
    .scaleLinear()
    .domain([0, topo])
    .range([H - m.b, m.t]);
  if (!opt.max) y.nice(4);
  const ticks = y.ticks(4).filter((v) => Number.isInteger(v));
  const grade = svg.append('g');
  grade
    .selectAll('line')
    .data(ticks)
    .join('line')
    .attr('x1', m.l)
    .attr('x2', W - m.r)
    .attr('y1', (v) => y(v))
    .attr('y2', (v) => y(v))
    .style('stroke', (v) => (v === 0 ? 'var(--cds-chart-axis)' : 'var(--cds-chart-grid)'));
  grade
    .selectAll('text')
    .data(ticks)
    .join('text')
    .attr('class', 'gcs-eixo')
    .attr('x', m.l - 6)
    .attr('y', (v) => y(v))
    .attr('dy', '0.32em')
    .attr('text-anchor', 'end')
    .text((v) => v + (opt.sufixo || ''));
  const pular = Math.max(1, Math.ceil(46 / x.step()));
  const tip = dica(box);
  const col = svg
    .append('g')
    .selectAll('g')
    .data(dados)
    .join('g')
    .attr('class', 'gcs-col')
    .attr('transform', (d, i) => 'translate(' + x(i) + ',0)');
  col.each(function (d) {
    let base = 0;
    const g = d3.select(this);
    d.partes.forEach((p) => {
      if (!p.v) return;
      g.append('rect')
        .attr('x', 0)
        .attr('width', x.bandwidth())
        .attr('y', y(base + p.v))
        .attr('height', Math.max(1, y(base) - y(base + p.v)))
        .attr('rx', 2)
        .style('fill', p.cor);
      base += p.v;
    });
    g.append('rect')
      .attr('x', -x.step() * 0.15)
      .attr('width', x.step())
      .attr('y', m.t)
      .attr('height', H - m.b - m.t)
      .style('fill', 'transparent');
  });
  col
    .append('text')
    .attr('class', 'gcs-valor')
    .attr('x', x.bandwidth() / 2)
    .attr('y', (d) => y(d.total) - 6)
    .attr('text-anchor', 'middle')
    .text((d) => (d.total ? d.valorTxt : ''));
  col
    .append('text')
    .attr('class', 'gcs-eixo')
    .attr('x', x.bandwidth() / 2)
    .attr('y', H - m.b + 16)
    .attr('text-anchor', 'middle')
    .text((d, i) => (i % pular === 0 ? d.rotulo : ''));
  col.on('pointermove', (ev, d) => tip.mostrar(ev, d.dica)).on('pointerleave', () => tip.esconder());
}

dash.draw('g-presenca', (box) => {
  const rs = pronto(box, 'presenca_encontro');
  if (!rs) return;
  cada('[data-vazio="g-presenca"]', (p) => {
    p.hidden = rs.length > 0;
  });
  if (!rs.length) {
    box.replaceChildren();
    box.classList.add('gcs-graf-vazio');
    return;
  }
  box.classList.remove('gcs-graf-vazio');
  colunas(
    box,
    rs.map((r) => ({
      rotulo: r.rotulo,
      total: r.pct,
      valorTxt: r.pct + '%',
      partes: [{ v: r.pct, cor: dash.colors[0] }],
      dica: [r.titulo, GC.fmt(GC.dia(r.data)), r.presentes + ' presentes de ' + r.registros + ' marcados', r.abonos ? r.abonos + ' com abono' : ''],
    })),
    { max: 100, sufixo: '%', aria: 'Presença por encontro, em porcentagem: ' + rs.map((r) => r.rotulo + ' ' + r.pct + '%').join(', ') }
  );
});
dash.draw('g-ciclos', (box) => {
  const rs = pronto(box, 'ciclos_mes');
  if (!rs) return;
  const tem_ciclo = rs.some((r) => r.total > 0);
  cada('[data-vazio="g-ciclos"]', (p) => {
    p.hidden = tem_ciclo;
  });
  if (!tem_ciclo) {
    box.replaceChildren();
    box.classList.add('gcs-graf-vazio');
    return;
  }
  box.classList.remove('gcs-graf-vazio');
  colunas(
    box,
    rs.map((r) => ({
      rotulo: r.rotulo,
      total: r.total,
      valorTxt: String(r.total),
      partes: [
        { v: r.em_curso, cor: dash.colors[0] },
        { v: r.em_aberto, cor: COR.warn },
      ],
      dica: [r.rotulo, r.em_curso ? r.em_curso + ' · ' + nomeSerie('ciclos', 'em_curso').toLowerCase() : '', r.em_aberto ? r.em_aberto + ' · ' + nomeSerie('ciclos', 'em_aberto').toLowerCase() : '', r.nomes],
    })),
    {
      aria:
        'Ciclos que terminam por mês: ' +
        rs
          .filter((r) => r.total)
          .map((r) => r.rotulo + ' ' + r.total)
          .join(', '),
    }
  );
});
dash.draw('g-pagamentos', (ul) => {
  const rs = pronto(ul, 'pagamentos');
  if (!rs) return;
  const max = Math.max.apply(null, rs.map((r) => r.pessoas).concat([1]));
  ul.replaceChildren.apply(
    ul,
    rs.map((r) => {
      const li = cria('li', 'gcs-barra-linha');
      const trilho = cria('span', 'gcs-trilho');
      const v = cria('i', 'gcs-trilho-v');
      v.style.width = Math.round((100 * r.pessoas) / max) + '%';
      v.style.background = r.nivel === 'ok' ? dash.colors[0] : COR[r.nivel === 'na' ? 'mudo' : r.nivel];
      trilho.append(v);
      li.append(cria('span', 'gcs-barra-rot', r.situacao), trilho, cria('b', 'gcs-barra-n', String(r.pessoas)));
      return li;
    })
  );
});
dash.draw('g-niveis', (tb) => {
  const rs = pronto(tb, 'niveis');
  if (!rs) return;
  tb.replaceChildren.apply(
    tb,
    rs.map((r) => {
      const tr = cria('tr');
      tr.dataset.key = r.nivel;
      tr.append(celula(r.nivel), celula(r.pessoas, 'gcs-num'), celula(r.pagantes, 'gcs-num'), celula(r.cortesias, 'gcs-num'));
      return tr;
    })
  );
});

// ---------- Automação ----------
const quandoZoom = (r) => {
  const d = GC.dia(r.data);
  return [d ? GC.semana(d) + ' ' + GC.fmt(d) : '', r.hora, r.minutos ? r.minutos + ' min' : ''].filter(Boolean).join(' · ');
};
// As opções de tipo são as do formulário de novo encontro: o texto delas mora no HTML.
function seletorTipo(r) {
  const s = cria('select', 'dash-select');
  s.dataset.tipoZoom = r.id;
  s.setAttribute('aria-label', 'Tipo do encontro');
  cada('#e-tipo option', (o) => s.append(new Option(o.textContent, o.value)));
  s.value = E.tipoZoom[r.id] || r.tipo;
  return s;
}
dash.draw('zoom-lista', (ul) => {
  const rs = pronto(ul, 'zoom_reunioes');
  if (!rs) return;
  const hoje = GC.hoje();
  const itens = E.zoomTodas ? rs : rs.filter((r) => GC.dif(hoje, GC.dia(r.data)) <= GC.CFG.janelaZoom);
  cada('[data-vazio="zoom-lista"]', (p) => {
    p.hidden = itens.length > 0;
  });
  comFoco(ul, () =>
    ul.replaceChildren.apply(
      ul,
      itens.map((r) => {
        const li = cria('li', 'gcs-linha');
        const topo = cria('div', 'gcs-linha-topo');
        topo.append(cria('b', '', quandoZoom(r)), cria('span', 'gcs-chip', r.a_dois ? 'a dois' : r.participantes + ' participantes'));
        if (r.eid) topo.append(cria('span', 'gcs-pill gcs-st-ok', 'No calendário'));
        li.append(topo);
        if (r.titulo) li.append(cria('p', '', r.titulo));
        if (r.reconhecidos) li.append(cria('p', 'gcs-mini', 'Reconhecidos: ' + r.membros_txt));
        if (r.pendentes) li.append(cria('p', 'gcs-mini', 'A identificar: ' + r.pendentes_txt));
        const acoes = cria('div', 'gcs-acoes-linha');
        if (r.eid) {
          acoes.append(botao('Ver presença', 'encontro', { eid: r.eid }, 'gcs-btn-sec'));
          if (r.faltam.length) acoes.append(botao('Acrescentar ' + r.faltam.length + (r.faltam.length === 1 ? ' presença' : ' presenças'), 'lancar-zoom', { zid: r.id }));
        } else if (r.reconhecidos) acoes.append(seletorTipo(r), botao('Lançar no calendário', 'lancar-zoom', { zid: r.id }));
        if (acoes.childNodes.length) li.append(acoes);
        return li;
      })
    )
  );
});
// Quem é quem: cada nome sem dono ganha uma lista com a carteira, mais as duas opções fixas que estão no HTML.
dash.draw('nomes-lista', (ul) => {
  const rs = pronto(ul, 'nomes_pendentes');
  if (!rs) return;
  const ms = linhas('membros') || [];
  cada('[data-vazio="nomes-lista"]', (p) => {
    p.hidden = rs.length > 0;
  });
  if (ul.contains(document.activeElement) && document.activeElement.tagName === 'SELECT' && ul.childElementCount === rs.length) return;
  const grupos = [];
  ms.forEach((m) => {
    if (grupos.indexOf(m.grupo) < 0) grupos.push(m.grupo);
  });
  ul.replaceChildren.apply(
    ul,
    rs.map((r) => {
      const li = cria('li', 'gcs-linha gcs-linha-lado gcs-linha-quebra');
      const txt = cria('div');
      const d = GC.dia(r.ultima);
      const conta = [r.reunioes ? r.reunioes + (r.reunioes === 1 ? ' reunião' : ' reuniões') : '', r.mensagens ? r.mensagens + (r.mensagens === 1 ? ' mensagem' : ' mensagens') : '', d ? 'por último em ' + GC.fmt(d) : ''];
      txt.append(cria('b', '', r.nome), cria('p', 'gcs-mini', [r.origem].concat(conta).filter(Boolean).join(' · ')));
      const s = cria('select', 'dash-select');
      s.dataset.apelido = r.chave;
      s.dataset.nome = r.nome;
      s.dataset.origem = r.origem;
      s.setAttribute('aria-label', 'Quem é ' + r.nome);
      cada('#opcoes-apelido option', (o) => s.append(new Option(o.textContent, o.value)));
      grupos.forEach((g) => {
        const og = document.createElement('optgroup');
        og.label = g;
        ms.filter((m) => m.grupo === g).forEach((m) => og.append(new Option(m.membro, m.mid)));
        s.append(og);
      });
      li.append(txt, s);
      return li;
    })
  );
});
dash.draw('apelidos-lista', (ul) => {
  const rs = pronto(ul, 'apelidos');
  if (!rs) return;
  cada('[data-vazio="apelidos-lista"]', (p) => {
    p.hidden = rs.length > 0;
  });
  const ordem = rs.slice().sort((a, b) => String(a.nome || a.id).localeCompare(String(b.nome || b.id), 'pt-BR'));
  comFoco(ul, () =>
    ul.replaceChildren.apply(
      ul,
      ordem.map((a) => {
        const li = cria('li', 'gcs-linha gcs-linha-lado gcs-linha-quebra');
        const txt = cria('div');
        txt.append(cria('b', '', a.nome || a.id), cria('p', 'gcs-mini', a.mid ? nomeDe(a.mid) : 'não é membro do Golden'));
        li.append(txt, botao('Desfazer', 'desfazer-apelido', { chave: a.id }, 'gcs-btn-sec'));
        return li;
      })
    )
  );
});

function lancarZoom(zid) {
  const r = (linhas('zoom_reunioes') || []).find((x) => x.id === zid);
  if (!r || !r.mids.length) return;
  const tipo = E.tipoZoom[zid] || r.tipo;
  const titulo = r.titulo || (tipo === 'Sessão individual' && r.mids.length === 1 ? tipo + ' · ' + nomeDe(r.mids[0]) : tipo + ' pelo Zoom');
  const eid = r.eid || r.data + '-zoom-' + slug(zid).slice(0, 12);
  gravar('data/cs/encontros/' + eid, (doc, existe) => {
    const ja = GC.obj(doc.p);
    const p = {};
    r.mids.forEach((mid) => {
      if (!ja[mid]) p[mid] = 'P';
    });
    if (existe) return Object.keys(p).length ? { p: p } : null;
    return { data: r.data, fim: '', titulo: titulo, tipo: tipo, local: 'Zoom', saida: '', p: p, zoom: r.id };
  });
}
function salvarApelido(s) {
  const chave = s.dataset.apelido;
  if (!chave || !s.value) return;
  const doc = { nome: s.dataset.nome || chave, mid: s.value === '-' ? '' : s.value, origem: s.dataset.origem || '' };
  gravar('data/cs/apelidos/' + chave, () => doc, true).then((ok) => {
    if (!ok) s.value = '';
  });
}
function desfazerApelido(chave) {
  if (!chave) return;
  const caminho = 'data/cs/apelidos/' + chave;
  const p = (esperas[caminho] || Promise.resolve())
    .then(async () => {
      const db = await claude.use('db');
      if (!db) throw new Error('sem acesso ao banco');
      await db.doc(caminho).delete();
    })
    .then(
      () => sinal(false),
      () => sinal(true)
    );
  esperas[caminho] = p;
}

// Conversa exportada do WhatsApp: o arquivo é lido aqui no navegador e só a contagem por pessoa e por dia é guardada.
async function abrirZip(buf) {
  const v = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let fim = buf.byteLength - 22;
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim -= 1;
  if (fim < 0) throw new Error('zip');
  const total = v.getUint16(fim + 10, true);
  let pos = v.getUint32(fim + 16, true);
  let achado = null;
  for (let n = 0; n < total && pos + 46 <= buf.byteLength; n += 1) {
    if (v.getUint32(pos, true) !== 0x02014b50) break;
    const metodo = v.getUint16(pos + 10, true);
    const comprimido = v.getUint32(pos + 20, true);
    const tamNome = v.getUint16(pos + 28, true);
    const nome = new TextDecoder().decode(u8.subarray(pos + 46, pos + 46 + tamNome));
    if (/\.txt$/i.test(nome) && (!achado || comprimido > achado.comprimido)) achado = { metodo: metodo, comprimido: comprimido, local: v.getUint32(pos + 42, true) };
    pos += 46 + tamNome + v.getUint16(pos + 30, true) + v.getUint16(pos + 32, true);
  }
  if (!achado || v.getUint32(achado.local, true) !== 0x04034b50) throw new Error('zip');
  const inicio = achado.local + 30 + v.getUint16(achado.local + 26, true) + v.getUint16(achado.local + 28, true);
  const dados = u8.subarray(inicio, inicio + achado.comprimido);
  if (achado.metodo === 0) return new TextDecoder().decode(dados);
  if (achado.metodo !== 8 || typeof DecompressionStream === 'undefined') throw new Error('zip');
  const fluxo = new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new TextDecoder().decode(await new Response(fluxo).arrayBuffer());
}
// Cada mensagem começa com data e hora; o nome vem antes do primeiro dois-pontos. Linha de sistema não tem nome e fica fora.
function lerConversa(texto) {
  const re = /^[\u200e\u200f\ufeff]*\[?(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4}),?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp]\.?\s?[Mm]\.?)?\]?(?:\s+-)?\s+(.*)$/;
  const itens = [];
  let primeiroMaior = false;
  let segundoMaior = false;
  String(texto || '')
    .split(/\r?\n/)
    .forEach((l) => {
      const m = re.exec(l);
      if (!m) return;
      const ponto = m[4].indexOf(': ');
      if (ponto < 1 || ponto > 70) return;
      const nome = m[4].slice(0, ponto).replace(/^[\u200e\u202a-\u202e~\s]+|[\u200e\u202a-\u202e\s]+$/g, '');
      const chave = GC.chaveNome(nome);
      if (!chave) return;
      if (+m[1] > 12) primeiroMaior = true;
      if (+m[2] > 12) segundoMaior = true;
      itens.push([+m[1], +m[2], +m[3] < 100 ? 2000 + +m[3] : +m[3], chave, nome]);
    });
  if (!itens.length) return null;
  const diaPrimeiro = primeiroMaior || !segundoMaior; // 28/12 é dia e mês; só troca quando o arquivo veio no formato mês e dia
  const hoje = GC.iso(GC.hoje());
  const corte = GC.iso(GC.maisDias(GC.hoje(), -GC.CFG.janelaGrupo));
  const dois = (n) => String(n).padStart(2, '0');
  const dias = {};
  const nomes = {};
  let mensagens = 0;
  itens.forEach((x) => {
    const dia = x[2] + '-' + dois(diaPrimeiro ? x[1] : x[0]) + '-' + dois(diaPrimeiro ? x[0] : x[1]);
    if (!GC.dia(dia) || dia < corte || dia > hoje) return;
    const alvo = dias[dia] || (dias[dia] = {});
    alvo[x[3]] = (alvo[x[3]] || 0) + 1;
    nomes[x[3]] = x[4];
    mensagens += 1;
  });
  const lidos = Object.keys(dias).sort();
  return { dias: dias, nomes: nomes, mensagens: mensagens, de: lidos[0] || '', ate: lidos[lidos.length - 1] || '' };
}
async function importarConversa(entrada) {
  const arquivo = entrada.files && entrada.files[0];
  if (!arquivo) return;
  const mostra = (id, sim) =>
    cada('#' + id, (p) => {
      p.hidden = !sim;
    });
  mostra('g-erro', false);
  mostra('g-lendo', true);
  let lido = null;
  try {
    if (arquivo.size > 60 * 1024 * 1024) throw new Error('grande');
    const buf = await arquivo.arrayBuffer();
    const u8 = new Uint8Array(buf);
    lido = lerConversa(u8[0] === 0x50 && u8[1] === 0x4b ? await abrirZip(buf) : new TextDecoder().decode(u8));
  } catch (e) {
    lido = null;
  }
  mostra('g-lendo', false);
  entrada.value = '';
  if (!lido) {
    mostra('g-erro', true);
    return;
  }
  const hoje = GC.iso(GC.hoje());
  const corte = GC.iso(GC.maisDias(GC.hoje(), -GC.CFG.janelaGrupo));
  gravar(
    'data/cs/grupo/atividade',
    (doc) => {
      // o arquivo novo vale para os dias que ele cobre; dia fora desse intervalo que ainda está na janela fica como estava
      const dias = {};
      const antes = GC.obj(doc.dias);
      Object.keys(antes).forEach((d) => {
        if (d >= corte && (!lido.de || d < lido.de || d > lido.ate)) dias[d] = antes[d];
      });
      Object.keys(lido.dias).forEach((d) => {
        dias[d] = lido.dias[d];
      });
      const todos = Object.keys(dias).sort();
      return { de: todos[0] || '', ate: todos[todos.length - 1] || '', em: hoje, mensagens: lido.mensagens, dias: dias, nomes: Object.assign({}, GC.obj(doc.nomes), lido.nomes) };
    },
    true
  );
}

// ---------- abas ----------
function abrir(aba) {
  if (ABAS.indexOf(aba) < 0) aba = 'hoje';
  E.aba = aba;
  cada('.gcs-sec', (s) => {
    s.hidden = s.id !== aba;
  });
  cada('.gcs-aba', (b) => {
    const on = b.dataset.aba === aba;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.tabIndex = on ? 0 : -1;
  });
  try {
    dash.setLink(aba);
  } catch (e) {
    /* sem link nesta versão */
  }
  redesenhar(DESENHOS[aba] || []);
  document.dispatchEvent(new CustomEvent('gcs:aba', { detail: aba }));
}
function abaDoEndereco() {
  const h = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  if (ABAS.indexOf(h) >= 0) return h;
  const alvo = h ? document.getElementById(h) : null;
  const sec = alvo && alvo.closest ? alvo.closest('.gcs-sec') : null;
  return sec ? sec.id : null;
}

// ---------- ações ----------
function marcarPresenca(b) {
  if (!E.eid) return;
  const ja = b.getAttribute('aria-pressed') === 'true';
  const mid = b.dataset.mid;
  const v = ja ? null : b.dataset.v;
  Array.prototype.forEach.call(b.parentElement.querySelectorAll('button'), (x) => x.setAttribute('aria-pressed', 'false'));
  if (!ja) b.setAttribute('aria-pressed', 'true');
  gravar('data/cs/encontros/' + E.eid, (doc, existe) => {
    if (!existe) return null;
    const p = {};
    p[mid] = v;
    return { p: p };
  });
}
function todosPresentes() {
  const enc = encontroAtual();
  const ms = linhas('membros');
  if (!enc || !ms) return;
  const ja = GC.obj(enc.p);
  const p = {};
  esperados(ms).forEach((m) => {
    if (!ja[m.mid]) p[m.mid] = 'P';
  });
  if (!Object.keys(p).length) return;
  gravar('data/cs/encontros/' + enc.id, (doc, existe) => (existe ? { p: p } : null));
}
function excluirEncontro(b) {
  const enc = encontroAtual();
  if (!enc) return;
  if (!b.classList.contains('is-feito')) {
    b.classList.add('is-feito');
    clearTimeout(E.armar);
    E.armar = setTimeout(() => b.classList.remove('is-feito'), 5000);
    return;
  }
  b.classList.remove('is-feito');
  const caminho = 'data/cs/encontros/' + enc.id;
  E.eid = null;
  const p = (esperas[caminho] || Promise.resolve())
    .then(async () => {
      const db = await claude.use('db');
      if (!db) throw new Error('sem acesso ao banco');
      await db.doc(caminho).delete();
    })
    .then(
      () => sinal(false),
      () => sinal(true)
    );
  esperas[caminho] = p;
}
function marcarEntrega(c) {
  const mid = E.mid;
  if (!mid) return;
  const k = c.dataset.ck;
  const dia = c.checked ? GC.iso(GC.hoje()) : null;
  const nome = nomeDe(mid);
  gravar('data/cs/fichas/' + mid, () => {
    const ck = {};
    ck[k] = dia;
    return { membro: nome, ck: ck };
  }).then((ok) => {
    if (!ok) c.checked = !c.checked;
  });
}
function usoVisto() {
  const mid = E.mid;
  if (!mid) return;
  const nome = nomeDe(mid);
  gravar('data/cs/fichas/' + mid, () => ({ membro: nome, uso_data: GC.iso(GC.hoje()) }));
}
// Interação no grupo conta como resposta no sinal de relação, sem precisar abrir o formulário.
function grupoVisto(b) {
  const mid = E.mid;
  if (!mid) return;
  const nome = nomeDe(mid);
  const dia = GC.iso(GC.hoje());
  const texto = b.dataset.texto || '';
  gravar('data/cs/fichas/' + mid, (doc) => {
    const hist = GC.lista(doc.hist).slice(-199);
    hist.push({ d: dia, c: 'Grupo', t: texto, r: true, k: 'contato' });
    const patch = { membro: nome, hist: hist };
    if (!doc.contato_data || dia >= doc.contato_data) {
      patch.contato_data = dia;
      patch.contato_resumo = texto;
    }
    return patch;
  });
}
function salvarContato() {
  const mid = E.mid;
  if (!mid) return;
  const data = valor('c-data') || GC.iso(GC.hoje());
  const canal = valor('c-canal');
  const respondeu = valor('c-resposta') !== 'nao';
  const tipo = valor('c-tipo') === 'conquista' ? 'conquista' : 'contato';
  const resumo = valor('c-resumo').trim();
  const passo = valor('c-passo').trim();
  const passoData = valor('c-passo-data');
  const nome = nomeDe(mid);
  gravar('data/cs/fichas/' + mid, (doc) => {
    const hist = GC.lista(doc.hist).slice(-199);
    hist.push({ d: data, c: canal, t: resumo, r: respondeu, k: tipo });
    const patch = { membro: nome, hist: hist, passo: passo, passo_data: passoData || '' };
    if (!doc.contato_data || data >= doc.contato_data) {
      patch.contato_data = data;
      patch.contato_resumo = resumo;
    }
    return patch;
  }).then((ok) => {
    if (ok && E.mid === mid) {
      poe('c-resumo', '');
      poe('c-tipo', 'contato');
    }
  });
}
function salvarCheckin() {
  const mid = E.mid;
  if (!mid) return;
  const data = valor('k-data') || GC.iso(GC.hoje());
  const mudou = valor('k-mudou') !== 'nao';
  const bruta = valor('k-nota').trim();
  const nota = bruta === '' || isNaN(Number(bruta)) ? null : Math.max(0, Math.min(10, Math.round(Number(bruta))));
  const texto = valor('k-texto').trim();
  const prio = valor('k-prio').trim();
  const subir = valor('k-subir') === 'sim';
  const nome = nomeDe(mid);
  gravar('data/cs/fichas/' + mid, (doc) => {
    const checkins = GC.lista(doc.checkins).slice(-11);
    checkins.push({ d: data, mudou: mudou, nota: nota, t: texto, p: prio, subir: subir });
    const hist = GC.lista(doc.hist).slice(-199);
    hist.push({ d: data, c: 'Check-in', t: [texto, prio ? 'Prioridade: ' + prio : ''].filter(Boolean).join(' '), r: true, k: 'contato' });
    const patch = { membro: nome, checkins: checkins, hist: hist };
    if (prio) patch.objetivo = prio;
    if (!doc.contato_data || data >= doc.contato_data) {
      patch.contato_data = data;
      patch.contato_resumo = texto;
    }
    return patch;
  }).then((ok) => {
    if (ok && E.mid === mid) {
      poe('k-nota', '');
      poe('k-texto', '');
      poe('k-prio', '');
      poe('k-subir', 'nao');
      if (prio) poe('a-objetivo', prio);
    }
  });
}
function salvarAcompanhamento() {
  const mid = E.mid;
  if (!mid) return;
  const patch = {
    membro: nomeDe(mid),
    saude: valor('a-saude'),
    saude_motivo: valor('a-motivo').trim(),
    objetivo: valor('a-objetivo').trim(),
    decisao: valor('a-decisao').trim(),
    obs: valor('a-obs').trim(),
  };
  gravar('data/cs/fichas/' + mid, () => patch);
}
function salvarSaida() {
  const enc = encontroAtual();
  if (!enc) return;
  const saida = valor('s-saida').trim();
  gravar('data/cs/encontros/' + enc.id, (doc, existe) => (existe ? { saida: saida } : null));
}
function novoEncontro() {
  const data = valor('e-data');
  const titulo = valor('e-titulo').trim();
  if (!data || !titulo) return;
  const fim = valor('e-fim');
  const doc = { data: data, fim: fim && fim > data ? fim : '', titulo: titulo, tipo: valor('e-tipo'), local: valor('e-local').trim(), saida: '', p: {} };
  const base = data + '-' + (slug(titulo) || 'encontro');
  (async () => {
    const db = await claude.use('db');
    if (!db) throw new Error('sem acesso ao banco');
    let id = base;
    for (let n = 2; n < 9; n += 1) {
      const foto = await db.doc('data/cs/encontros/' + id).get();
      if (!foto.exists) break;
      id = base + '-' + n;
    }
    await db.doc('data/cs/encontros/' + id).set(doc);
    return id;
  })().then(
    (id) => {
      sinal(false);
      E.eid = id;
      preencherEncontro();
      poe('e-titulo', '');
      poe('e-local', '');
      poe('e-data', '');
      poe('e-fim', '');
      redesenhar(DESENHOS.encontros);
    },
    () => sinal(true)
  );
}

if (raiz) {
  raiz.addEventListener('click', (ev) => {
    const aba = ev.target.closest('.gcs-aba');
    if (aba && raiz.contains(aba)) {
      abrir(aba.dataset.aba);
      return;
    }
    const b = ev.target.closest('[data-act]');
    if (!b || !raiz.contains(b)) return;
    const act = b.dataset.act;
    if (act === 'ficha') abrirFicha(b.dataset.mid, false);
    else if (act === 'registrar') abrirFicha(b.dataset.mid, true);
    else if (act === 'copiar-msg') copiar(mensagemPara((linhas('membros') || []).find((m) => m.mid === b.dataset.mid)), b);
    else if (act === 'copiar-sug') copiar(mensagemPara(atual(linhas('membros'))), b);
    else if (act === 'copiar-modelo') copiar(textoModelo(b.dataset.msg), b);
    else if (act === 'copiar-boletim') copiar(textoBoletim(b.dataset.alvo), b);
    else if (act === 'encontro') {
      E.eid = b.dataset.eid;
      preencherEncontro();
      if (E.aba !== 'encontros') abrir('encontros');
      else redesenhar(DESENHOS.encontros);
    } else if (act === 'marcar') marcarPresenca(b);
    else if (act === 'todos-presentes') todosPresentes();
    else if (act === 'excluir-encontro') excluirEncontro(b);
    else if (act === 'uso-visto') usoVisto();
    else if (act === 'grupo-visto') grupoVisto(b);
    else if (act === 'fila-toda') {
      E.filaToda = !E.filaToda;
      b.classList.toggle('is-feito', E.filaToda);
      redesenhar(['fila', 'fila-n']);
    } else if (act === 'lancar-zoom') lancarZoom(b.dataset.zid);
    else if (act === 'desfazer-apelido') desfazerApelido(b.dataset.chave);
    else if (act === 'zoom-todas') {
      E.zoomTodas = !E.zoomTodas;
      b.classList.toggle('is-feito', E.zoomTodas);
      redesenhar(['zoom-lista']);
    }
  });
  raiz.addEventListener('change', (ev) => {
    const c = ev.target;
    if (!c || !c.matches) return;
    if (c.matches('#checks input[data-ck], #checks-ciclo input[data-ck]')) marcarEntrega(c);
    else if (c.matches('#f-fila')) redesenhar(['fila', 'fila-n']);
    else if (c.matches('#f-grupo, #f-nivel, #f-saude')) redesenhar(['tabela']);
    else if (c.matches('#p-nivel')) redesenhar(['enc-painel']);
    else if (c.matches('select[data-tipo-zoom]')) E.tipoZoom[c.dataset.tipoZoom] = c.value;
    else if (c.matches('select[data-apelido]')) salvarApelido(c);
    else if (c.matches('#g-arquivo')) importarConversa(c);
  });
  raiz.addEventListener('input', (ev) => {
    if (ev.target && ev.target.id === 'f-busca') redesenhar(['tabela']);
  });
  raiz.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.target;
    if (f.id === 'form-contato') salvarContato();
    else if (f.id === 'form-checkin') salvarCheckin();
    else if (f.id === 'form-acompanhamento') salvarAcompanhamento();
    else if (f.id === 'form-encontro') novoEncontro();
    else if (f.id === 'form-saida') salvarSaida();
  });
  raiz.addEventListener('keydown', (ev) => {
    const t = ev.target;
    if (!t.classList || !t.classList.contains('gcs-aba')) return;
    if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
    const i = ABAS.indexOf(t.dataset.aba);
    const prox = ABAS[(i + (ev.key === 'ArrowRight' ? 1 : ABAS.length - 1)) % ABAS.length];
    abrir(prox);
    cada('.gcs-aba[data-aba="' + prox + '"]', (b) => b.focus());
    ev.preventDefault();
  });
}

// Antes dos desenhos: escolhe o membro e o encontro que abrem a ficha e a presença.
dash.onData(() => {
  const ms = linhas('membros');
  if (ms) {
    if (!E.mid || !ms.some((m) => m.mid === E.mid)) {
      const fila = ms.filter((m) => m.ativo).sort(GC.porUrgencia);
      E.mid = fila.length ? fila[0].mid : ms.length ? ms[0].mid : null;
    }
    if (E.formMid !== E.mid) preencher(ms);
    ajustarFicha();
  }
  const es = linhas('encontros');
  if (es && (!E.eid || !es.some((e) => e.id === E.eid))) E.eid = escolherEncontro(es);
  if (es) preencherEncontro();
});

window.addEventListener('hashchange', () => {
  const a = abaDoEndereco();
  if (a && a !== E.aba) abrir(a);
});
// Na impressão, todas as abas saem, uma depois da outra.
window.addEventListener('beforeprint', () => {
  cada('.gcs-sec', (s) => {
    s.hidden = false;
  });
  ABAS.forEach((a) => redesenhar(DESENHOS[a]));
});
window.addEventListener('afterprint', () => abrir(E.aba));

// O ponto da legenda acompanha a cor da primeira série dos gráficos.
cada('.gcs-cor-serie', (i) => {
  i.style.background = dash.colors[0];
});

Object.assign(window.GCS_TELAS, {
  abrir: abrir, abrirFicha: abrirFicha, redesenhar: redesenhar, gravar: gravar, sinal: sinal, copiar: copiar,
  linhas: linhas, cria: cria, pilula: pilula, nomeBotao: nomeBotao, textoModelo: textoModelo, tituloModelo: tituloModelo,
  mensagemPara: mensagemPara, trocarMembro: trocarMembro, slug: slug, semAcento: semAcento,
});
abrir(abaDoEndereco() || 'hoje');

})();
