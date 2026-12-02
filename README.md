# Portfolio CMS

Starter MVP untuk situs portofolio dan CMS: Vue 3 + Vite di frontend, Express/Node.js di backend, dan PostgreSQL.

## Jalankan lokal

1. Siapkan PostgreSQL dan buat database `portfolio_cms`.
2. Salin `.env.example` menjadi `.env`, lalu sesuaikan `DATABASE_URL`, `JWT_SECRET`, dan kredensial admin. Gunakan password admin yang kuat.
3. Jalankan `npm install`, kemudian `npm run dev`.
4. Buka `http://localhost:5173`. API tersedia di `http://localhost:4000/api`.

## Jalankan dengan Docker

1. Pastikan Docker Desktop aktif.
2. Salin `.env.docker.example` menjadi `.env.docker`, lalu ubah semua password/secret contoh.
3. Jalankan `docker compose --env-file .env.docker up --build -d`.
4. Buka `http://localhost:8080`. Database PostgreSQL dan foto yang diunggah disimpan di volume Docker `postgres_data` dan `upload_data`.
5. Hentikan dengan `docker compose --env-file .env.docker down`; data database tetap tersimpan. Untuk menghapus data juga, gunakan `docker compose --env-file .env.docker down -v`.

Schema dan data awal dibuat otomatis saat API tersambung ke database. Admin awal dibuat hanya jika tabel users masih kosong.

## Fitur MVP

- Halaman publik portofolio dengan ringkasan profil, keahlian, pengalaman, dan proyek.
- Login admin dengan JWT, password bcrypt, dan endpoint yang dilindungi.
- CRUD proyek, pengalaman, dan keahlian; edit profil/about dari dashboard admin.
- Unggah foto proyek JPG, PNG, WebP, atau GIF hingga 5 MB dari dashboard admin; berkas disimpan di volume Docker `upload_data`.
- Form kontak publik yang menyimpan pesan ke database.
- Validasi input, CORS berbasis origin, helmet, dan pembatasan percobaan login.

CMS ini belum menyertakan pemulihan kata sandi atau editor tulisan. Gunakan HTTPS dan secret unik sebelum dipublikasikan.
