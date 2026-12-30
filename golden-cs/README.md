# Golden · Customer Success

Painel de CS do Golden (Science Play). Aplicativo estático, sem etapa de build, com login e dados no Supabase do Science Play OS.

## Estrutura

- `app/` · o que a Vercel publica (Root Directory do projeto). HTML, CSS e JS puros.
  - `index.html` · casca do aplicativo e as seções
  - `css/base.css` · design system B2N (tokens, tema escuro e claro, fontes)
  - `css/painel.css` e `css/app.css` · componentes
  - `js/nucleo.js` · cliente do banco, sessão, permissões, tempo real
  - `js/modelo.js` · cálculo (semáforo, alertas, indicadores)
  - `js/telas.js` · Hoje, Carteira, Ficha, Encontros, Boletim, Indicadores, Fontes de dados
  - `js/modulos.js` · Financeiro, Mensagens, Agenda e fila, Avisos, Usuários, Integrações
  - `js/app.js` · login, navegação, tema, busca
  - `js/vendor/` · supabase-js e d3 em cópia local (nada vem de CDN)
  - `vercel.json` · cabeçalhos de segurança (CSP) e cache
- `supabase/001_estrutura.sql` · tabelas `gcs_*`, segurança por linha, gatilhos e funções
- `supabase/002_protege_papeis.sql` · só administrador define papel
- `supabase/functions/gcs-admin/` · função de acessos (confirmar e-mail, link de primeiro acesso, criar pessoa)

## Publicação

- Vercel · projeto com Root Directory `golden-cs/app`, sem framework e sem comando de build
- Domínio · https://cs.scienceplay.com (CNAME `cs` no DNS do domínio, apontando para a Vercel)
- Ao mudar um arquivo de `css/` ou `js/`, subir o número em `?v=` no `index.html` e em `js/config.js`

## Banco

- Projeto Supabase do Science Play OS. O painel usa o login, os papéis e as permissões que já existem lá (`cs.view`, `cs.edit`, `is_admin`).
- Ordem de instalação: `001_estrutura.sql`, `002_protege_papeis.sql`, depois as cargas (modelos e regras, carteira, acessos) e a função `gcs-admin`.
- `002_protege_papeis.sql` vale para o Science Play OS inteiro: cadastro novo nasce como `member` e só administrador muda papel.
- As cargas não ficam neste repositório.

## O que não entra aqui

- Dados de membros, textos dos modelos de mensagem e qualquer chave secreta. Tudo isso vive só no banco, atrás do login.
- A chave em `js/config.js` é a chave pública do projeto, a mesma do aplicativo principal.

## Regras do produto

- Nenhuma mensagem é de venda: a tela e o banco recusam termo comercial em mensagem para membro.
- Envio automático para membro nasce desligado. Só o administrador master liga.
- Pagamento com problema gera aviso para a equipe e para a Helena.
