// Golden · Customer Success · função de acessos
// Roda no servidor do Supabase. Só o administrador master do Science Play OS consegue usar.
// Cria pessoa, confirma e-mail e gera o link de primeiro acesso. A chave de serviço fica no ambiente da função
// e nunca vai para o navegador. A senha é sempre definida pela própria pessoa, ao abrir o link.
import { createClient } from "jsr:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
const ACESSOS = ["cs", "leitura"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não aceito." }, 405);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const servico = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.toLowerCase().startsWith("bearer ")) return json({ erro: "Entre no painel para continuar.", codigo: "sessao" }, 401);

  // quem está pedindo, com a permissão conferida no banco
  const eu = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: quem, error: erroQuem } = await eu.rpc("gcs_eu");
  if (erroQuem || !quem || !quem.id) return json({ erro: "Sua sessão terminou. Entre de novo.", codigo: "sessao" }, 401);
  if (!quem.master) return json({ erro: "Só o administrador master faz isso.", codigo: "permissao" }, 403);

  let corpo: Record<string, string>;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: "Pedido inválido." }, 400);
  }
  const adm = createClient(url, servico, { auth: { persistSession: false, autoRefreshToken: false } });
  const registrar = async (acao: string, alvo: string, extra: Record<string, unknown> = {}) => {
    await adm.from("audit_logs").insert({ user_id: quem.id, user_email: quem.email, user_role: "master", action: "gcs.acesso." + acao, table_name: "auth.users", record_id: alvo, metadata: extra });
  };
  const link = async (email: string) => {
    const { data, error } = await adm.auth.admin.generateLink({ type: "recovery", email });
    if (error || !data?.properties?.hashed_token) throw new Error(error?.message ?? "Não foi possível gerar o link.");
    return data.properties.hashed_token;
  };

  try {
    switch (corpo.acao) {
      case "ping":
        return json({ ok: true });

      case "confirmar": {
        if (!corpo.id) return json({ erro: "Falta dizer de quem é o e-mail." }, 400);
        const { data, error } = await adm.auth.admin.updateUserById(corpo.id, { email_confirm: true });
        if (error || !data?.user) return json({ erro: "Não foi possível confirmar o e-mail." }, 400);
        await registrar("confirmar", corpo.id, { email: data.user.email });
        return json({ ok: true });
      }

      case "link": {
        if (!corpo.id) return json({ erro: "Falta dizer para quem é o link." }, 400);
        const { data, error } = await adm.auth.admin.getUserById(corpo.id);
        if (error || !data?.user?.email) return json({ erro: "Pessoa não encontrada." }, 404);
        if (!data.user.email_confirmed_at) await adm.auth.admin.updateUserById(corpo.id, { email_confirm: true });
        const token = await link(data.user.email);
        await registrar("link", corpo.id, { email: data.user.email });
        return json({ ok: true, token });
      }

      case "criar": {
        const nome = String(corpo.nome ?? "").trim();
        const email = String(corpo.email ?? "").trim().toLowerCase();
        const acesso = String(corpo.acesso ?? "");
        if (nome.length < 2 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !ACESSOS.includes(acesso)) return json({ erro: "Confira o nome, o e-mail e o acesso." }, 400);
        // a conta nasce sem papel especial: quem dá o acesso é o banco, com a permissão do master conferida de novo
        const { data, error } = await adm.auth.admin.createUser({ email, email_confirm: true, user_metadata: { name: nome } });
        if (error || !data?.user) {
          const ja = /already|registered|exists/i.test(error?.message ?? "");
          return json({ erro: ja ? "Já existe uma conta com esse e-mail no Science Play OS. Defina o acesso dela na lista." : "Não foi possível criar a conta." }, ja ? 409 : 400);
        }
        const { error: erroAcesso } = await eu.rpc("gcs_definir_acesso", { p_id: data.user.id, p_acesso: acesso });
        const token = await link(email);
        await registrar("criar", data.user.id, { email, acesso, acesso_definido: !erroAcesso });
        return json({ ok: true, id: data.user.id, token, aviso: erroAcesso ? "Conta criada, mas o acesso não foi definido. Defina na lista de pessoas." : undefined });
      }

      default:
        return json({ erro: "Ação desconhecida." }, 400);
    }
  } catch (e) {
    return json({ erro: e instanceof Error ? e.message : "Não foi possível concluir." }, 500);
  }
});
