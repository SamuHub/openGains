# OpenGains

**Open-source gym, food and running tracker in one self-hosted app.** For you, your partner and whoever you invite.

[Léelo en español](README.es.md)

<p>
  <img src="docs/capturas/inicio.png" width="24%" alt="Home screen with this week's muscles, calories left and body weight" />
  <img src="docs/capturas/ejercicio.png" width="24%" alt="Exercise shown in 3D with the working muscles in red" />
  <img src="docs/capturas/ligas.png" width="24%" alt="Leagues reached in each exercise, shown as Spartan helmets" />
  <img src="docs/capturas/comida.png" width="24%" alt="Meals of the day with calories and macros" />
</p>

**Gym**
- 597 exercises in 3D that you can turn around, with the working muscles and the common mistakes shown on the body.
- Log a normal set with one tap: weights and reps come filled in with the next step of your progression.
- Train as a couple on one phone. Each person's sets go to their own history.
- Leagues, from Iron to Spartan, compare your lifts with people of your sex and weight.

**Food**
- Barcode scanner, search, favourite meals and your own foods.
- A calorie and macro plan, worked out again every week from what you burn and corrected with the scale.
- Optional catalogue from Open Food Facts and USDA, stored on your server.

**Activity**
- Runs and walks with GPS, splits, pace map and best times. Imports GPX and TCX files.
- Other sports by hand: football, climbing, padel, swimming…

**And in general**
- Works offline and syncs later. Installs on iPhone and Android from the browser.
- No ads, no tracking, no subscription. Your data stays in your own database.

The interface and the code comments are in Spanish. Translations are welcome.

## Try it

You need Docker with Compose and about 3 GB of disk. The first build downloads 300 MB of 3D exercises.

```bash
git clone https://github.com/SamuHub/OpenGains.git && cd OpenGains
cp .env.example .env
sed -i "s/^DB_CLAVE=.*/DB_CLAVE=$(openssl rand -hex 24)/" .env
docker compose up -d --build
docker compose exec api node demo.mjs     # optional: a made-up person with nine weeks of data
```

Open <http://localhost:8080> and sign in with the email and password printed by the last command.

To start over with your own account, delete **all the data** with `docker compose down -v` and start it again.

## Set it up

1. `docker compose exec api node invitar.mjs` prints a link, valid for two days, to create the first account. For more people, use *Perfil › Invitar a alguien*.
2. Load the foods: `docker compose run --rm alimentos`. It downloads 1.6 GB, keeps the products sold in Spain and deletes the download. Add `--paises en:france` for another country, or `--fuente usda` for basic foods only (10 MB, names in English).
3. Optional map behind your routes: `scripts/mapa.sh west,south,east,north`, with the coordinates of your area. Madrid and its region take 120 MB.

Forgot a password? `docker compose exec api node invitar.mjs person@example.com` prints a link to set a new one.

## Put it online

Phones only install the app, use GPS and receive notifications over HTTPS. Put any reverse proxy that handles certificates in front of port 8080, such as Caddy or a Cloudflare Tunnel, and set these in `.env`:

| Variable | Value |
|---|---|
| `ORIGEN` | The exact public address, without a trailing slash: `https://opengains.example.com` |
| `CABECERA_IP` | The header where **your** proxy puts the visitor's IP. It is used to limit login attempts. With Caddy, `x-forwarded-for`; with Cloudflare, `cf-connecting-ip`. Without it, every visitor counts as the same one |
| `ESCUCHA` | `0.0.0.0` only if the proxy runs on another machine |
| `ZONA_HORARIA` | Your time zone, such as `Europe/Madrid` |
| `CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD` | Optional: sign in with Cloudflare Access instead of a password |

`scripts/copia.sh` writes a backup of the whole database to `copias/`. The same file says how to restore it.

## Good to know

- Photos and videos of your own exercises stay on the phone; they are not uploaded.
- Everyone with an account sees the names of the others, to choose a training partner. Workouts are only shared between people who have trained together.
- iPhone steps, weight and body fat arrive through the HealthySync app, in *Perfil*. The weigh-in reminder uses web push.
- Calories burnt and leagues are estimates, not medical advice.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md). React and Hono in TypeScript, FastAPI for food, and one PostgreSQL. The calculations are pure functions in `packages/core`.

## Licence

[AGPL-3.0](LICENSE). You can use, change and host it freely; if you offer a modified version to others, you have to share its source.

What comes from others, and is credited in the app under *Perfil*:

- 3D exercises: [TalktoFit 3D Exercises](https://github.com/cihataykas/talktofit-3d-exercises) and gym3d (MIT).
- Exercise data: [exercises-dataset](https://github.com/hasaneyldrm/exercises-dataset) (MIT). Its images and videos have another owner and are neither used nor downloaded.
- League standards: [FitnessVolt](https://fitnessvolt.com/strength-standards/) (CC BY 4.0).
- Foods: [Open Food Facts](https://world.openfoodfacts.org) (ODbL) and USDA FoodData Central (public domain).
- Map: [Protomaps](https://protomaps.com), with data © OpenStreetMap contributors (ODbL).
- Body map: body-muscles (Apache 2.0). Fonts: League Spartan and Hanken Grotesk (OFL 1.1). Icons: Lucide (ISC).
