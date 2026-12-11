-- =====================================================================
--  SYAPH360 · Migración 10 · Atención en oficina con código QR
--  El visitante escanea el QR de la oficina, escoge torre, apartamento y
--  motivo, y recibe un turno. La administración atiende la fila, registra
--  el resultado y hace seguimiento; el visitante califica la atención.
--  Correr una sola vez, después de 01 a 09.
-- =====================================================================

alter table public.conjuntos add column oficina_token text unique;
update public.conjuntos set oficina_token = replace(gen_random_uuid()::text, '-', '') where oficina_token is null;
alter table public.conjuntos alter column oficina_token set default replace(gen_random_uuid()::text, '-', '');
alter table public.conjuntos alter column oficina_token set not null;

create table public.atenciones (
  id uuid primary key default gen_random_uuid(),
  conjunto_id uuid not null references public.conjuntos on delete cascade,
  fecha date not null default hoy(),
  turno int not null,
  unidad_id uuid references public.unidades on delete set null,
  torre text,
  apto text,
  relacion text not null default 'Propietario' check (relacion in ('Propietario','Arrendatario','Otro')),
  motivo text not null check (motivo in ('Pagos y cartera','Paz y salvo','PQRS o queja','Reservas','Mudanza','Otro motivo')),
  nombre text,
  telefono text,
  detalle text,
  user_id uuid default auth.uid(),
  estado text not null default 'En espera' check (estado in ('En espera','En atención','Atendido','No se presentó')),
  atendido_por uuid,
  atendido_nombre text,
  inicio_at timestamptz,
  fin_at timestamptz,
  resultado text check (resultado in ('Resuelto','Requiere seguimiento','Se radicó PQRS','No se presentó')),
  nota text,
  seguimiento_fecha date,
  seguimiento_cerrado_at timestamptz,
  seguimiento_nota text,
  calificacion int check (calificacion between 1 and 5),
  comentario text,
  created_at timestamptz not null default now(),
  unique (conjunto_id, fecha, turno)
);
create index atenciones_conj on public.atenciones (conjunto_id, created_at desc);

alter table public.atenciones enable row level security;
create policy at_ver on public.atenciones for select using (es_gestion(conjunto_id) or es_porteria(conjunto_id) or unidad_id = mi_unidad(conjunto_id));
create policy at_admin on public.atenciones for update using (es_admin(conjunto_id)) with check (es_admin(conjunto_id));
alter publication supabase_realtime add table public.atenciones;

-- ---------- Página pública del QR ----------
create or replace function public.oficina_info(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('nombre', c.nombre, 'logo', c.logo, 'ciudad', c.ciudad,
    'en_espera', (select count(*) from atenciones a where a.conjunto_id = c.id and a.fecha = hoy() and a.estado = 'En espera'))
  from conjuntos c where c.oficina_token = p_token $$;

create or replace function public.registrar_atencion(p_token text, p_torre text, p_apto text, p_relacion text, p_motivo text,
  p_nombre text, p_telefono text, p_detalle text) returns json
language plpgsql security definer set search_path = public as $$
declare c conjuntos%rowtype; v_turno int; v_uni uuid; v_dig text; v_id uuid; v_antes int; v_cod text;
begin
  select * into c from conjuntos where oficina_token = p_token;
  if c.id is null then raise exception 'Este código QR ya no es válido. Pide uno nuevo en la administración.'; end if;
  if (select count(*) from atenciones where conjunto_id = c.id and created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Hay muchos registros en este momento. Intenta de nuevo en un minuto.';
  end if;
  if coalesce(trim(p_apto), '') = '' and auth.uid() is null then raise exception 'Escribe el número del apartamento o la casa.'; end if;
  -- Unidad: si quien registra es residente del conjunto, su propia unidad; si no, por torre + apartamento
  if auth.uid() is not null then v_uni := mi_unidad(c.id); end if;
  if v_uni is null and coalesce(trim(p_apto), '') <> '' then
    v_dig := regexp_replace(coalesce(p_torre, '') || coalesce(p_apto, ''), '\D', '', 'g');
    select u.id into v_uni from unidades u
      where u.conjunto_id = c.id and (
        (v_dig <> '' and regexp_replace(u.codigo, '\D', '', 'g') = v_dig)
        or upper(regexp_replace(u.codigo, '\s', '', 'g')) = upper(regexp_replace(coalesce(p_torre, '') || coalesce(p_apto, ''), '\s', '', 'g'))
        or upper(u.codigo) = upper(trim(p_apto)))
      order by (regexp_replace(u.codigo, '\D', '', 'g') = v_dig) desc limit 1;
  end if;
  perform pg_advisory_xact_lock(hashtext('turno' || c.id::text));
  select coalesce(max(turno), 0) + 1 into v_turno from atenciones where conjunto_id = c.id and fecha = hoy();
  insert into atenciones (conjunto_id, turno, unidad_id, torre, apto, relacion, motivo, nombre, telefono, detalle)
    values (c.id, v_turno, v_uni, nullif(left(trim(p_torre), 10), ''), nullif(left(trim(p_apto), 20), ''),
      coalesce(nullif(p_relacion, ''), 'Propietario'), p_motivo, nullif(left(trim(p_nombre), 80), ''), nullif(left(trim(p_telefono), 20), ''),
      nullif(left(trim(p_detalle), 500), ''))
    returning id into v_id;
  select count(*) into v_antes from atenciones where conjunto_id = c.id and fecha = hoy() and estado = 'En espera' and turno < v_turno;
  select codigo into v_cod from unidades where id = v_uni;
  perform notificar(c.id, null, null, true, false, false,
    'Turno ' || v_turno || ' en oficina · ' || p_motivo,
    coalesce(v_cod, nullif(trim(coalesce(p_torre, '') || ' ' || coalesce(p_apto, '')), ''), 'Sin unidad') || coalesce(' · ' || nullif(trim(p_nombre), ''), '') || ' (' || lower(coalesce(nullif(p_relacion, ''), 'Propietario')) || ')',
    'atencion', 'atencion');
  return json_build_object('id', v_id, 'turno', v_turno, 'antes', v_antes, 'unidad', v_cod);
end $$;

create or replace function public.estado_atencion(p_id uuid, p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('estado', a.estado, 'turno', a.turno, 'motivo', a.motivo, 'resultado', a.resultado,
    'atendido_nombre', a.atendido_nombre, 'calificacion', a.calificacion, 'fecha', a.fecha,
    'antes', (select count(*) from atenciones b where b.conjunto_id = a.conjunto_id and b.fecha = a.fecha and b.estado = 'En espera' and b.turno < a.turno))
  from atenciones a join conjuntos c on c.id = a.conjunto_id where a.id = p_id and c.oficina_token = p_token $$;

create or replace function public.calificar_atencion(p_id uuid, p_token text, p_cal int, p_comentario text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update atenciones a set calificacion = p_cal, comentario = nullif(left(trim(p_comentario), 300), '')
  from conjuntos c
  where a.id = p_id and c.id = a.conjunto_id and c.oficina_token = p_token and a.estado = 'Atendido' and a.calificacion is null and p_cal between 1 and 5;
end $$;

grant execute on function public.oficina_info(text) to anon, authenticated;
grant execute on function public.registrar_atencion(text, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.estado_atencion(uuid, text) to anon, authenticated;
grant execute on function public.calificar_atencion(uuid, text, int, text) to anon, authenticated;

-- El logo del conjunto se ve en la página pública del QR
create or replace function public.es_logo_publico(p text) returns boolean
language sql stable security definer set search_path = public as $$ select exists (select 1 from conjuntos where logo = p) $$;
create policy soportes_logo_publico on storage.objects for select to anon using (bucket_id = 'soportes' and public.es_logo_publico(name));

-- ---------- Avisos al residente sobre su trámite ----------
create or replace function public.tg_atencion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.estado = 'En atención' and old.estado = 'En espera' then
    new.inicio_at := coalesce(new.inicio_at, now());
  end if;
  if new.estado in ('Atendido','No se presentó') and old.estado not in ('Atendido','No se presentó') then
    new.fin_at := coalesce(new.fin_at, now());
    new.inicio_at := coalesce(new.inicio_at, new.fin_at);
    if new.unidad_id is not null and new.estado = 'Atendido' then
      perform notificar(new.conjunto_id, new.unidad_id, null, false, false, false,
        'Tu visita a la oficina: ' || lower(new.motivo),
        coalesce(new.resultado, 'Atendido') || case when new.seguimiento_fecha is not null then '. La administración te responde a más tardar el ' || to_char(new.seguimiento_fecha, 'DD/MM/YYYY') || '.' else '.' end
          || coalesce(' ' || new.nota, ''), 'atencion', 'misatenciones');
    end if;
  end if;
  if new.seguimiento_cerrado_at is not null and old.seguimiento_cerrado_at is null and new.unidad_id is not null then
    perform notificar(new.conjunto_id, new.unidad_id, null, false, false, false,
      'Seguimiento cerrado: ' || lower(new.motivo), coalesce(new.seguimiento_nota, 'La administración cerró tu trámite.'), 'atencion', 'misatenciones');
  end if;
  return new;
end $$;
create trigger atenciones_reglas before update on public.atenciones for each row execute function public.tg_atencion();
