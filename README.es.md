# OpenGains

**Gimnasio, comida y carrera en una sola app, en tu propio servidor.** Para ti, tu pareja y quien invites.

[Read it in English](README.md)

<p>
  <img src="docs/capturas/inicio.png" width="24%" alt="Inicio con los músculos de la semana, las calorías que quedan y el peso" />
  <img src="docs/capturas/ejercicio.png" width="24%" alt="Ejercicio en 3D con los músculos que trabajan en rojo" />
  <img src="docs/capturas/ligas.png" width="24%" alt="Ligas de cada ejercicio, con cascos espartanos" />
  <img src="docs/capturas/comida.png" width="24%" alt="Comidas del día con sus calorías y macros" />
</p>

**Gimnasio**
- 597 ejercicios en 3D que puedes girar, con los músculos que trabajan y los errores comunes señalados en el cuerpo.
- Una serie normal se apunta con un toque: el peso y las repeticiones vienen puestos con el siguiente paso de tu progresión.
- Modo Pareja: entrenáis dos con un solo móvil y cada serie va al historial de quien la hizo.
- Ligas, de Hierro a Espartano, que comparan tus marcas con gente de tu sexo y tu peso.

**Comida**
- Lector de códigos de barras, buscador, comidas favoritas y alimentos propios.
- Un plan de calorías y macros que se recalcula cada semana con lo que gastas y se corrige con la báscula.
- Catálogo opcional de Open Food Facts y del USDA, guardado en tu servidor.

**Actividad**
- Carreras y caminatas con GPS, parciales, mapa de ritmo y mejores marcas. Importa archivos GPX y TCX.
- Otros deportes a mano: fútbol, escalada, pádel, natación…

**Y en general**
- Funciona sin conexión y se sincroniza después. Se instala en iPhone y Android desde el navegador.
- Sin anuncios, sin seguimiento y sin suscripción. Tus datos están en tu base de datos.

## Probarla

Hace falta Docker con Compose y unos 3 GB de disco. La primera vez descarga 300 MB de ejercicios en 3D.

```bash
git clone https://github.com/SamuHub/OpenGains.git && cd OpenGains
cp .env.example .env
sed -i "s/^DB_CLAVE=.*/DB_CLAVE=$(openssl rand -hex 24)/" .env
docker compose up -d --build
docker compose exec api node demo.mjs     # opcional: una persona inventada con nueve semanas de datos
```

Abre <http://localhost:8080> y entra con el email y la contraseña que escribe la última orden.

Para empezar de cero con tu cuenta, borra **todos los datos** con `docker compose down -v` y vuelve a arrancar.

## Ponerla a punto

1. `docker compose exec api node invitar.mjs` escribe un enlace, válido dos días, para crear la primera cuenta. Para más gente, *Perfil › Invitar a alguien*.
2. Carga los alimentos: `docker compose run --rm alimentos`. Descarga 1,6 GB, se queda con los productos que se venden en España y borra la descarga. Con `--paises en:france` son los de otro país, y con `--fuente usda`, solo los básicos (10 MB, con los nombres en inglés).
3. Opcional, el mapa detrás de tus rutas: `scripts/mapa.sh oeste,sur,este,norte`, con las coordenadas de tu zona. La Comunidad de Madrid son 120 MB.

¿Contraseña olvidada? `docker compose exec api node invitar.mjs persona@example.com` escribe un enlace para poner otra.

## Publicarla en internet

Los móviles solo instalan la app, dan el GPS y reciben avisos por HTTPS. Pon delante del puerto 8080 un proxy que lleve los certificados, como Caddy o un túnel de Cloudflare, y rellena esto en `.env`:

| Variable | Valor |
|---|---|
| `ORIGEN` | La dirección pública exacta, sin barra final: `https://opengains.example.com` |
| `CABECERA_IP` | La cabecera donde **tu** proxy pone la IP de la visita. Sirve para limitar los intentos de entrar. Con Caddy, `x-forwarded-for`; con Cloudflare, `cf-connecting-ip`. Sin ella, todas las visitas cuentan como la misma |
| `ESCUCHA` | `0.0.0.0` solo si el proxy está en otra máquina |
| `ZONA_HORARIA` | Tu zona horaria, como `Europe/Madrid` |
| `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` | Opcional: entrar con Cloudflare Access en lugar de con contraseña |

`scripts/copia.sh` guarda una copia de toda la base en `copias/`. El propio fichero dice cómo restaurarla.

## Conviene saber

- Las fotos y los vídeos de tus ejercicios propios se quedan en el móvil: no se suben.
- Quien tiene cuenta ve el nombre de los demás, para elegir pareja de entreno. Los entrenos solo se comparten entre quienes han entrenado juntos.
- Los pasos, el peso y la grasa del iPhone llegan con la app HealthySync, desde *Perfil*. El recordatorio para pesarse va por avisos del navegador.
- Las calorías gastadas y las ligas son estimaciones, no consejo médico.

## Desarrollo

Está en [CONTRIBUTING.md](CONTRIBUTING.md). React y Hono en TypeScript, FastAPI para la comida y un solo PostgreSQL. Las cuentas son funciones puras en `packages/core`.

## Licencia

[AGPL-3.0](LICENSE). Puedes usarla, cambiarla y alojarla libremente; si ofreces a otros una versión modificada, tienes que compartir su código.

Lo que viene de otros, que también se cita en la app, en *Perfil*:

- Ejercicios en 3D: [TalktoFit 3D Exercises](https://github.com/cihataykas/talktofit-3d-exercises) y gym3d (MIT).
- Datos de los ejercicios: [exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) (MIT). Sus imágenes y vídeos son de otro dueño: ni se usan ni se descargan.
- Niveles de las ligas: [FitnessVolt](https://fitnessvolt.com/strength-standards/) (CC BY 4.0).
- Alimentos: [Open Food Facts](https://world.openfoodfacts.org) (ODbL) y USDA FoodData Central (dominio público).
- Mapa: [Protomaps](https://protomaps.com), con datos © colaboradores de OpenStreetMap (ODbL).
- Mapa muscular: body-muscles (Apache 2.0). Letras: League Spartan y Hanken Grotesk (OFL 1.1). Iconos: Lucide (ISC).
