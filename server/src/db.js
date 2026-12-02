import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Pool } = pg;
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS about (
      id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1), name TEXT NOT NULL DEFAULT 'Nama Anda',
      headline TEXT NOT NULL DEFAULT 'Profesional kreatif', bio TEXT NOT NULL DEFAULT 'Ceritakan kisah dan fokus Anda di sini.',
      location TEXT NOT NULL DEFAULT 'Indonesia', email TEXT NOT NULL DEFAULT 'hello@example.com',
      avatar_url TEXT NOT NULL DEFAULT '', updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS skills (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT 'Umum',
      level INTEGER NOT NULL DEFAULT 80 CHECK (level BETWEEN 0 AND 100), sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS experiences (
      id SERIAL PRIMARY KEY, role TEXT NOT NULL, company TEXT NOT NULL, location TEXT NOT NULL DEFAULT '',
      start_date DATE, end_date DATE, description TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS projects (
      id SERIAL PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '', project_url TEXT NOT NULL DEFAULT '', tags TEXT[] NOT NULL DEFAULT '{}',
      featured BOOLEAN NOT NULL DEFAULT FALSE, sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL, read BOOLEAN NOT NULL DEFAULT FALSE, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    INSERT INTO about (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
  `);
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  if (rows[0].count === 0 && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await pool.query('INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING', [process.env.ADMIN_EMAIL.toLowerCase(), hash]);
  }
  const skills = await pool.query('SELECT COUNT(*)::int AS count FROM skills');
  if (skills.rows[0].count === 0) {
    await pool.query("INSERT INTO skills (name, category, level) VALUES ('Product Design','Design',92),('Vue.js','Development',86),('Node.js','Development',80),('Design Systems','Design',88)");
    await pool.query("INSERT INTO projects (title,description,tags,featured) VALUES ($1,$2,$3,true),($4,$5,$6,true)", [
      'Ruang — Digital workspace', 'Platform kolaborasi yang membantu tim fokus pada hal penting.', ['Product Design', 'Vue.js'],
      'Arunika — Brand experience', 'Identitas digital untuk cerita yang lebih berkesan.', ['Branding', 'Strategy']
    ]);
  }
}
