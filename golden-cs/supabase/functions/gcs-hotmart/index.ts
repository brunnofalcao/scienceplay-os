// Golden · Customer Success · entrada da Hotmart
// Recebe o webhook da Hotmart. Confere o token da conta (hottok) contra o segredo HOTMART_HOTTOK,
// guardado no cofre de segredos das funções do Supabase, e entrega o evento ao banco.
// Sem o segredo, responde "Falta configuração" e não grava nada.
import { createClient } from "jsr:@supabase/supabase-js@2";

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

const iguais = (a: string, b: string) => {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "Método não aceito." }, 405);
  const segredo = Deno.env.get("HOTMART_HOTTOK") ?? "";
  if (!segredo) return json({ erro: "Falta configuração: o token da Hotmart ainda não foi guardado." }, 503);

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: "Pedido inválido." }, 400);
  }
  const token = req.headers.get("x-hotmart-hottok") ?? String(corpo.hottok ?? "");
  if (!token || !iguais(token, segredo)) return json({ erro: "Token inválido." }, 401);
  delete corpo.hottok;

  const adm = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await adm.rpc("gcs_hotmart_receber", { p: corpo });
  if (error) return json({ erro: "Não foi possível registrar o evento." }, 500);
  return json({ ok: true, situacao: data?.situacao ?? null });
});
