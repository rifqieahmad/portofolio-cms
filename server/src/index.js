import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import multer from 'multer';
import { fileTypeFromFile } from 'file-type';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pool, initializeDatabase } from './db.js';
import { asyncRoute, requireAuth } from './middleware.js';

const app = express();
const port = Number(process.env.PORT || 4000);
const uploadDir = path.join(process.cwd(), 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });
const imageTypes = new Map([['image/jpeg', '.jpg'], ['image/png', '.png'], ['image/webp', '.webp'], ['image/gif', '.gif']]);
const imageUpload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, callback) => callback(null, `${crypto.randomUUID()}${imageTypes.get(file.mimetype) || '.img'}`)
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => callback(imageTypes.has(file.mimetype) ? null : new Error('Format gambar harus JPG, PNG, WebP, atau GIF.'), imageTypes.has(file.mimetype))
});
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(',').map((item) => item.trim()) || 'http://localhost:5173' }));
app.use(express.json({ limit: '32kb' }));
app.use('/uploads', express.static(uploadDir, { fallthrough: false, maxAge: '7d', immutable: true }));
app.use('/api/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false }));

const schemas = {
  about: z.object({ name: z.string().trim().min(1).max(100), headline: z.string().trim().min(1).max(160), bio: z.string().trim().max(3000), location: z.string().trim().max(120), email: z.string().email().max(254), avatar_url: z.union([z.string().url().max(1000), z.literal('')]) }),
  project: z.object({ title: z.string().trim().min(1).max(160), description: z.string().trim().max(3000), image_url: z.union([z.string().url().max(1000), z.string().regex(/^\/uploads\/[0-9a-f-]{36}\.(?:jpg|png|webp|gif)$/i).max(1000), z.literal('')]), project_url: z.union([z.string().url().max(1000), z.literal('')]), tags: z.array(z.string().trim().min(1).max(40)).max(12), featured: z.boolean(), sort_order: z.number().int().min(0).max(10000) }),
  skill: z.object({ name: z.string().trim().min(1).max(100), category: z.string().trim().max(100), level: z.number().int().min(0).max(100), sort_order: z.number().int().min(0).max(10000) }),
  experience: z.object({ role: z.string().trim().min(1).max(160), company: z.string().trim().min(1).max(160), location: z.string().trim().max(120), start_date: z.iso.date().nullable(), end_date: z.iso.date().nullable(), description: z.string().trim().max(3000), sort_order: z.number().int().min(0).max(10000) }),
  message: z.object({ name: z.string().trim().min(1).max(100), email: z.string().email().max(254), subject: z.string().trim().max(160), body: z.string().trim().min(10).max(4000) })
};

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const labels = { title: 'nama proyek', description: 'deskripsi', image_url: 'foto proyek', project_url: 'URL proyek', tags: 'tag proyek (maksimal 12)', featured: 'status unggulan', sort_order: 'urutan' };
      const field = result.error.issues[0]?.path?.[0];
      const label = labels[field] || (field ? `kolom ${field}` : 'data');
      return res.status(400).json({ error: `Periksa kembali ${label}.`, details: result.error.flatten().fieldErrors });
    }
    req.body = result.data;
    next();
  };
}

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.post('/api/auth/login', validate(z.object({ email: z.string().email(), password: z.string().min(1).max(200) })), asyncRoute(async (req, res) => {
  const { rows } = await pool.query('SELECT id, email, password_hash FROM users WHERE email = $1', [req.body.email.toLowerCase()]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(req.body.password, user.password_hash))) return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
  const token = jwt.sign({ sub: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, user: { id: user.id, email: user.email } });
}));

app.get('/api/portfolio', asyncRoute(async (_req, res) => {
  const [about, projects, skills, experiences] = await Promise.all([
    pool.query('SELECT name, headline, bio, location, email, avatar_url FROM about WHERE id = 1'),
    pool.query('SELECT id, title, description, image_url, project_url, tags, featured FROM projects ORDER BY featured DESC, sort_order ASC, id DESC'),
    pool.query('SELECT id, name, category, level FROM skills ORDER BY sort_order, id'),
    pool.query('SELECT id, role, company, location, start_date, end_date, description FROM experiences ORDER BY sort_order, start_date DESC NULLS LAST, id DESC')
  ]);
  res.json({ about: about.rows[0], projects: projects.rows, skills: skills.rows, experiences: experiences.rows });
}));

app.post('/api/messages', rateLimit({ windowMs: 60 * 60 * 1000, limit: 5, standardHeaders: 'draft-7', legacyHeaders: false }), validate(schemas.message), asyncRoute(async (req, res) => {
  const { name, email, subject, body } = req.body;
  await pool.query('INSERT INTO messages (name,email,subject,body) VALUES ($1,$2,$3,$4)', [name, email, subject, body]);
  res.status(201).json({ message: 'Terima kasih, pesan Anda berhasil dikirim.' });
}));

app.use('/api/admin', requireAuth);
app.post('/api/admin/uploads/image', (req, res) => {
  imageUpload.single('image')(req, res, async (error) => {
    if (error) return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Ukuran gambar maksimal 5 MB.' : error.message });
    if (!req.file) return res.status(400).json({ error: 'Pilih file gambar untuk diunggah.' });
    let detectedType;
    try { detectedType = await fileTypeFromFile(req.file.path); } catch { /* Reject unreadable image data below. */ }
    if (!detectedType || detectedType.mime !== req.file.mimetype || !imageTypes.has(detectedType.mime)) {
      await fs.promises.unlink(req.file.path);
      return res.status(400).json({ error: 'Isi file tidak cocok dengan format gambar yang didukung.' });
    }
    res.status(201).json({ url: `/uploads/${req.file.filename}` });
  });
});
app.get('/api/admin/messages', asyncRoute(async (_req, res) => {
  const { rows } = await pool.query('SELECT id,name,email,subject,body,read,created_at FROM messages ORDER BY created_at DESC LIMIT 100');
  res.json(rows);
}));
app.patch('/api/admin/messages/:id', validate(z.object({ read: z.boolean() })), asyncRoute(async (req, res) => {
  const { rows } = await pool.query('UPDATE messages SET read=$1 WHERE id=$2 RETURNING id,read', [req.body.read, req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Pesan tidak ditemukan.' });
  res.json(rows[0]);
}));
app.put('/api/admin/about', validate(schemas.about), asyncRoute(async (req, res) => {
  const { name, headline, bio, location, email, avatar_url } = req.body;
  const { rows } = await pool.query('UPDATE about SET name=$1,headline=$2,bio=$3,location=$4,email=$5,avatar_url=$6,updated_at=NOW() WHERE id=1 RETURNING *', [name, headline, bio, location, email, avatar_url]);
  res.json(rows[0]);
}));

const resources = {
  projects: { table: 'projects', schema: schemas.project },
  skills: { table: 'skills', schema: schemas.skill },
  experiences: { table: 'experiences', schema: schemas.experience }
};
for (const [path, { table, schema }] of Object.entries(resources)) {
  const fields = Object.keys(schema.shape);
  app.post(`/api/admin/${path}`, validate(schema), asyncRoute(async (req, res) => {
    const values = fields.map((field) => req.body[field]);
    const columns = fields.join(', ');
    const params = values.map((_, i) => `$${i + 1}`).join(', ');
    const { rows } = await pool.query(`INSERT INTO ${table} (${columns}) VALUES (${params}) RETURNING *`, values);
    res.status(201).json(rows[0]);
  }));
  app.put(`/api/admin/${path}/:id`, validate(schema), asyncRoute(async (req, res) => {
    const values = fields.map((field) => req.body[field]);
    const setters = fields.map((field, index) => `${field}=$${index + 1}`).join(', ');
    const { rows } = await pool.query(`UPDATE ${table} SET ${setters} WHERE id=$${fields.length + 1} RETURNING *`, [...values, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Data tidak ditemukan.' });
    res.json(rows[0]);
  }));
  app.delete(`/api/admin/${path}/:id`, asyncRoute(async (req, res) => {
    const { rowCount } = await pool.query(`DELETE FROM ${table} WHERE id=$1`, [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: 'Data tidak ditemukan.' });
    res.status(204).end();
  }));
}

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' });
});

try {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET harus diisi dengan secret acak minimal 32 karakter.');
  await initializeDatabase();
  app.listen(port, () => console.log(`Portfolio CMS API berjalan di port ${port}`));
} catch (error) {
  console.error('Gagal menyiapkan API:', error.message);
  process.exit(1);
}
