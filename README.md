# Portfolio CMS

Portfolio CMS terdiri dari web publik, dashboard admin, API, dan PostgreSQL. Web dan CMS adalah dua build dari satu aplikasi Vue agar masing-masing dapat memakai domain tersendiri.

## Peta codebase

- `client/`: Vue 3 + Vite SPA. `client/src/App.vue` memuat situs dan CMS. `VITE_API_URL` adalah origin API; aplikasi menambahkan `/api`. `VITE_ADMIN_MODE=true` mengunci build pada login/admin. Package manager: npm workspaces, lockfile di `package-lock.json`.
- `server/`: Node.js 22 + Express REST API; JWT/bcrypt, validasi Zod, CORS, rate limit, dan upload Multer/file-type. Port internal `4000` (`PORT`).
- `server/src/db.js`: PostgreSQL melalui `pg`; port internal `5432`, schema dan data awal dibuat saat API berjalan.
- Upload proyek disimpan pada volume Docker `upload_data`; database di volume `postgres_data`.
- `Dockerfile`: multi-stage build Vue/Vite lalu Nginx unprivileged untuk web/CMS, port internal `8080`.
- `server/Dockerfile`: multi-stage API Node.js, runtime sebagai user `node`, port internal `4000`.
- `docker-compose.yml`: web, cms, api, dan db untuk Traefik; tanpa binding host port atau nama container statis.
- `package.json`: script `dev`, `build`, `start`. Tidak ada script `lint`, `typecheck`, atau `test` saat ini; CI menjalankannya bila tersedia dan selalu menjalankan build serta pemeriksaan sintaks API.

## Environment

Salin `.env.example` menjadi `.env`. Semua nilai `REPLACE_...` adalah placeholder dan harus diganti dengan nilai milik Anda sebelum deploy.

- `DEPLOY_SLUG`: slug deployment; saat ini `rifqie`.
- `VITE_API_URL`: origin publik API saat frontend dibangun; `https://api-rifqie.kece.in`.
- `VITE_PUBLIC_SITE_URL`: URL web untuk tautan kembali dari CMS.
- `VITE_ADMIN_MODE`: build flag; Compose mengatur `false` untuk web dan `true` untuk CMS.
- `PORT`: port internal API, default `4000`.
- `CLIENT_ORIGIN`: origin web dan CMS yang diizinkan CORS, dipisahkan koma.
- `POSTGRES_DB`, `POSTGRES_USER`, `DB_PASSWORD`: database dan kredensial PostgreSQL. Gunakan password alfanumerik karena Compose menyusun URL koneksi.
- `DATABASE_URL`: API membutuhkannya. Compose membangunnya dari user/database/password dengan hostname internal `db`; nilai dalam contoh hanya untuk menjalankan API langsung di komputer lokal.
- `JWT_SECRET`: secret acak minimal 32 karakter.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`: akun admin awal; dibuat hanya bila tabel user masih kosong.

`.env` dan semua `.env.*` diabaikan Git, kecuali `.env.example`. `.dockerignore` juga mengecualikan env dan key dari build context.

## CI/CD ke VPS Traefik

Workflow ada di `.github/workflows/ci.yml` dan `.github/workflows/deploy.yml`. CI berjalan pada push/PR ke `main`, memeriksa script yang tersedia, build frontend dan image produksi, validasi Compose, guardrails network/port, serta format workflow. Deploy dapat dijalankan manual atau otomatis setelah push ke `main` jika repository variable `ENABLE_AUTO_DEPLOY` bernilai `true`.

Slug `rifqie` menghasilkan:

- Web: `https://web-rifqie.kece.in`
- CMS admin: `https://cms-rifqie.kece.in`
- API: `https://api-rifqie.kece.in/api`
- Health: `https://api-rifqie.kece.in/api/health`

Sebelum deploy, Admin VPS harus mendaftarkan repository di `/opt/apps/rifqie`, menambahkan public deploy key ke `authorized_keys` user `deployer`, memastikan `ForceCommand` miliknya terkonfigurasi, membuat external Docker network `traefik`, dan mengarahkan ketiga DNS record ke VPS. Traefik harus memiliki entrypoint `websecure` dan cert resolver `letsencrypt`. Stack aplikasi tidak membuka host port; Traefik merutekan ke container port `8080` (web/CMS) dan `4000` (API), PostgreSQL hanya di network proyek.

Admin VPS juga perlu menyiapkan `.env` di folder deployment. Compose memerlukan `DEPLOY_SLUG`, `VITE_API_URL`, `VITE_PUBLIC_SITE_URL`, `PORT`, `CLIENT_ORIGIN`, `POSTGRES_DB`, `POSTGRES_USER`, `DB_PASSWORD`, `JWT_SECRET`, `ADMIN_EMAIL`, dan `ADMIN_PASSWORD`. Jangan menaruh secret tersebut di repository.

Di GitHub, buat environment `production` dan isi repository/environment secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`; `VPS_PORT` opsional (default `22`). `VPS_KNOWN_HOSTS` harus memuat host key VPS yang fingerprint-nya sudah dicocokkan dengan Admin VPS. Deploy hanya menjalankan SSH tanpa remote shell command karena user memakai `ForceCommand`.

Setelah prasyarat selesai, buka **Actions → Deploy → Run workflow** pada branch `main`. Untuk deploy otomatis saat push ke `main`, set repository variable `ENABLE_AUTO_DEPLOY=true`. Periksa ketiga URL HTTPS di atas setelah Actions sukses.

## Deploy manual tanpa GitHub Actions

Setelah file repo dan `.env` tersedia di VPS, network `traefik` ada, dan DNS/Traefik siap:

```sh
docker compose up -d --build
docker compose ps
```

Data database dan upload bertahan di named volume. Hindari `docker compose down -v` kecuali data memang ingin dihapus.

## Development lokal

```sh
npm ci
npm run dev
```

Untuk menjalankan API secara langsung, siapkan PostgreSQL lokal lalu isi `DATABASE_URL` di `.env` dengan hostname `localhost`; Vite tersedia di `http://localhost:5173` dan API di `http://localhost:4000/api`.
