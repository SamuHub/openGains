import postgres from "postgres";

export type Sql = postgres.Sql;

export function conectar(url: string): Sql {
  return postgres(url, { max: 5, idle_timeout: 30, onnotice: () => {} });
}

/**
 * Esquema. Los datos de la app se guardan como documentos (`registros`): uno por registro de IndexedDB,
 * con «gana la última escritura» por `actualizado`. Cada perfil tiene su partición, así que un usuario
 * nunca puede pisar un registro de otro aunque repita su id. `seq` ordena los cambios para la descarga.
 */
const MIGRACIONES: string[] = [
  `create table cuentas (
     email text primary key,
     perfil_id text not null unique,
     nombre text not null,
     creada timestamptz not null default now()
   );
   create sequence registros_seq;
   create table registros (
     perfil_id text not null,
     tabla text not null,
     id text not null,
     actualizado bigint not null,
     borrado boolean not null default false,
     datos jsonb not null,
     seq bigint not null default nextval('registros_seq'),
     primary key (perfil_id, tabla, id)
   );
   create index registros_perfil_seq on registros (perfil_id, seq);
   create table entregas (
     id text primary key,
     de text not null,
     para text not null,
     creada timestamptz not null default now(),
     estado text not null default 'pendiente' check (estado in ('pendiente', 'aceptada', 'rechazada')),
     registros jsonb not null
   );
   create index entregas_para on entregas (para, estado);`,
  // Cardio: los trazados pesan, así que la bajada se corta también por bytes.
  `alter table registros add column tamano integer not null default 0;
   update registros set tamano = octet_length(datos::text);`,
  // Salud del iPhone: token de HealthySync por perfil (solo su hash) y muestras de pasos y distancia.
  `create table salud_tokens (
     perfil_id text primary key,
     hash text not null unique,
     creado bigint not null,
     ultimo_envio bigint
   );
   create table salud_muestras (
     perfil_id text not null,
     dispositivo text not null,
     id text not null,
     tipo text not null check (tipo in ('pasos', 'metros')),
     valor double precision not null,
     inicio bigint not null,
     fin bigint not null,
     fuente text not null,
     diario boolean not null,
     primary key (perfil_id, dispositivo, id)
   );
   create index salud_muestras_perfil_inicio on salud_muestras (perfil_id, inicio);`,
  // Movimiento: pisos, la zona horaria del iPhone, los totales de cada día y los tipos que llegan.
  `alter table salud_muestras drop constraint salud_muestras_tipo_check;
   alter table salud_muestras add constraint salud_muestras_tipo_check check (tipo in ('pasos', 'metros', 'pisos'));
   alter table salud_tokens add column zona text;
   create table salud_dias (
     perfil_id text not null,
     dia text not null,
     pasos integer not null,
     metros integer not null,
     pisos integer,
     primary key (perfil_id, dia)
   );
   create table salud_tipos (
     perfil_id text not null,
     tipo text not null,
     unidad text not null,
     guardado boolean not null,
     veces bigint not null,
     ultimo bigint not null,
     primary key (perfil_id, tipo, unidad, guardado)
   );`,
  // Recordatorio para pesarse: día y hora de cada cuenta, con su próximo aviso, y la suscripción push de cada móvil.
  `create table avisos (
     perfil_id text primary key,
     activo boolean not null,
     dia smallint not null check (dia between 0 and 6),
     hora text not null check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
     zona text not null,
     proximo bigint,
     ultimo bigint
   );
   create index avisos_proximo on avisos (proximo) where activo;
   create table suscripciones_push (
     endpoint text primary key,
     perfil_id text not null,
     p256dh text not null,
     auth text not null,
     creada bigint not null
   );
   create index suscripciones_push_perfil on suscripciones_push (perfil_id);`,
  // Báscula por Salud: también se guardan el peso y la grasa.
  `alter table salud_muestras drop constraint salud_muestras_tipo_check;
   alter table salud_muestras add constraint salud_muestras_tipo_check check (tipo in ('pasos', 'metros', 'pisos', 'peso', 'grasa'));`,
  // Cuentas propias (acceso.ts). El servicio de nutrición también lee sesiones_acceso.
  `create table credenciales (email text primary key, clave text not null, creada timestamptz not null default now());
   create table sesiones_acceso (hash text primary key, email text not null references credenciales on delete cascade, caduca bigint not null);
   create index sesiones_acceso_email on sesiones_acceso (email);
   create table invitaciones (hash text primary key, email text references credenciales on delete cascade, caduca bigint not null);`,
  // Claves VAPID de los avisos, si no vienen en el entorno: una sola fila.
  `create table claves_avisos (unica boolean primary key default true check (unica), publica text not null, privada text not null);`,
];

export async function migrar(sql: Sql) {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(727274)`;
    await tx`create table if not exists migraciones (version int primary key, aplicada timestamptz not null default now())`;
    const hechas = new Set((await tx`select version from migraciones`).map((r) => Number(r.version)));
    for (const [i, m] of MIGRACIONES.entries()) {
      if (hechas.has(i + 1)) continue;
      await tx.unsafe(m);
      await tx`insert into migraciones (version) values (${i + 1})`;
    }
  });
}
