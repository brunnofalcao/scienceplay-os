-- Science Play OS · só administrador define papel.
-- Fecha dois caminhos pelos quais uma conta comum conseguia virar administradora:
-- 1) o cadastro novo aceitava o papel que vinha nos dados do próprio cadastro;
-- 2) qualquer pessoa conectada podia alterar o papel no próprio perfil.
-- Não muda quem já tem acesso, nem o que um administrador consegue fazer.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, email, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), new.email, 'member');
  return new;
end;
$$;

create or replace function public.profiles_protege_papel() returns trigger
language plpgsql set search_path = public as $$
begin
  -- chamadas do próprio servidor (login, painel do Supabase, chave de serviço) seguem livres
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') then return new; end if;
  if auth.uid() is not null and public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.role := 'member';
  else
    new.role := old.role;
  end if;
  return new;
end $$;

create trigger profiles_protege_papel before insert or update on public.profiles
  for each row execute function public.profiles_protege_papel();
