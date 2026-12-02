<script setup>
import { computed, onMounted, reactive, ref } from 'vue';

const configuredApiUrl = import.meta.env.VITE_API_URL || '/api';
const API = configuredApiUrl.endsWith('/api') ? configuredApiUrl : `${configuredApiUrl.replace(/\/+$/, '')}/api`;
const publicSiteUrl = import.meta.env.VITE_PUBLIC_SITE_URL || 'http://localhost:5173';
const portfolio = ref(null);
const error = ref('');
const busy = ref(false);
const imageBusy = ref(false);
const adminMode = ref(import.meta.env.VITE_ADMIN_MODE === 'true' || location.hash === '#admin');
const token = ref(localStorage.getItem('portfolio-token') || '');
const activeTab = ref('projects');
const notice = ref('');
const messages = ref([]);
const contact = reactive({ name: '', email: '', subject: '', body: '' });
const login = reactive({ email: '', password: '' });
const projectDraft = reactive({ title: '', description: '', image_url: '', project_url: '', tags: '', featured: false, sort_order: 0 });
const skillDraft = reactive({ name: '', category: '', level: 80, sort_order: 0 });
const experienceDraft = reactive({ role: '', company: '', location: '', start_date: '', end_date: '', description: '', sort_order: 0 });
const aboutDraft = reactive({ name: '', headline: '', bio: '', location: '', email: '', avatar_url: '' });
const currentProjects = computed(() => portfolio.value?.projects || []);

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(token.value ? { Authorization: `Bearer ${token.value}` } : {}), ...options.headers }
  });
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Permintaan gagal.');
  return data;
}

async function loadPortfolio() {
  try { portfolio.value = await request('/portfolio'); error.value = ''; }
  catch { error.value = 'Konten belum dapat dimuat. Pastikan API dan PostgreSQL berjalan.'; }
}

async function sendMessage() {
  busy.value = true; notice.value = '';
  try {
    const result = await request('/messages', { method: 'POST', body: JSON.stringify(contact) });
    notice.value = result.message;
    Object.assign(contact, { name: '', email: '', subject: '', body: '' });
  } catch (err) { notice.value = err.message; }
  finally { busy.value = false; }
}

async function signIn() {
  busy.value = true; notice.value = '';
  try {
    const result = await request('/auth/login', { method: 'POST', body: JSON.stringify(login) });
    token.value = result.token; localStorage.setItem('portfolio-token', token.value);
    notice.value = ''; await loadPortfolio(); await loadMessages();
  } catch (err) { notice.value = err.message; }
  finally { busy.value = false; }
}

async function loadMessages() {
  try { messages.value = await request('/admin/messages'); }
  catch { /* Login screen will handle an expired session. */ }
}

function editAbout() { Object.assign(aboutDraft, portfolio.value?.about || {}); }
async function saveAbout() {
  try { portfolio.value.about = await request('/admin/about', { method: 'PUT', body: JSON.stringify(aboutDraft) }); notice.value = 'Profil berhasil diperbarui.'; }
  catch (err) { notice.value = err.message; }
}
async function saveSkill() {
  try { await request('/admin/skills', { method: 'POST', body: JSON.stringify({ ...skillDraft, level: Number(skillDraft.level), sort_order: Number(skillDraft.sort_order) }) }); Object.assign(skillDraft, { name: '', category: '', level: 80, sort_order: 0 }); await loadPortfolio(); notice.value = 'Keahlian berhasil ditambahkan.'; }
  catch (err) { notice.value = err.message; }
}
async function saveExperience() {
  try { await request('/admin/experiences', { method: 'POST', body: JSON.stringify({ ...experienceDraft, start_date: experienceDraft.start_date || null, end_date: experienceDraft.end_date || null, sort_order: Number(experienceDraft.sort_order) }) }); Object.assign(experienceDraft, { role: '', company: '', location: '', start_date: '', end_date: '', description: '', sort_order: 0 }); await loadPortfolio(); notice.value = 'Pengalaman berhasil ditambahkan.'; }
  catch (err) { notice.value = err.message; }
}
async function removeEntry(collection, entry) {
  const resource = collection === 'skills' ? 'skills' : 'experiences';
  if (!window.confirm(`Hapus “${entry.name || entry.role}”?`)) return;
  try { await request(`/admin/${resource}/${entry.id}`, { method: 'DELETE' }); await loadPortfolio(); notice.value = 'Data dihapus.'; }
  catch (err) { notice.value = err.message; }
}

async function saveProject() {
  notice.value = '';
  try {
    const payload = { ...projectDraft, tags: projectDraft.tags.split(',').map((tag) => tag.trim()).filter(Boolean), sort_order: Number(projectDraft.sort_order) };
    await request('/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    Object.assign(projectDraft, { title: '', description: '', image_url: '', project_url: '', tags: '', featured: false, sort_order: 0 });
    await loadPortfolio(); notice.value = 'Proyek berhasil ditambahkan.';
  } catch (err) { notice.value = err.message; }
}

async function uploadProjectImage(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  imageBusy.value = true; notice.value = '';
  try {
    const form = new FormData(); form.append('image', file);
    const response = await fetch(`${API}/admin/uploads/image`, { method: 'POST', headers: { Authorization: `Bearer ${token.value}` }, body: form });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Gagal mengunggah gambar.');
    projectDraft.image_url = result.url;
    notice.value = 'Foto proyek berhasil diunggah.';
  } catch (err) { notice.value = err.message; }
  finally { imageBusy.value = false; event.target.value = ''; }
}

async function removeProject(project) {
  if (!window.confirm(`Hapus proyek “${project.title}”?`)) return;
  try { await request(`/admin/projects/${project.id}`, { method: 'DELETE' }); await loadPortfolio(); notice.value = 'Proyek dihapus.'; }
  catch (err) { notice.value = err.message; }
}

function signOut() {
  token.value = ''; localStorage.removeItem('portfolio-token'); messages.value = [];
}

onMounted(async () => { await loadPortfolio(); if (token.value) await loadMessages(); });
</script>

<template>
  <main v-if="adminMode" class="admin-shell">
    <template v-if="!token">
      <section class="login-card">
        <a :href="publicSiteUrl" class="brand"><span class="brand-mark">✳</span>folio<span class="brand-dot">.</span></a>
        <p class="eyebrow">RUANG KERJA</p><h1>Selamat datang<br />kembali.</h1>
        <p class="muted">Masuk untuk mengelola portofolio Anda.</p>
        <form class="stack-form" @submit.prevent="signIn">
          <label>Email<input v-model="login.email" type="email" autocomplete="username" required placeholder="nama@email.com" /></label>
          <label>Kata sandi<input v-model="login.password" type="password" autocomplete="current-password" required placeholder="••••••••••" /></label>
          <button class="button button-dark full" :disabled="busy">{{ busy ? 'Memproses…' : 'Masuk ke dashboard ↗' }}</button>
        </form>
        <p v-if="notice" class="notice" role="status">{{ notice }}</p>
        <a :href="publicSiteUrl" class="back-link">← Kembali ke situs</a>
      </section>
    </template>
    <template v-else>
      <aside class="admin-sidebar">
        <a :href="publicSiteUrl" class="brand"><span class="brand-mark">✳</span>folio<span class="brand-dot">.</span></a>
        <div class="sidebar-label">WORKSPACE</div>
        <button v-for="item in [{id:'projects',label:'↗ Proyek'}, {id:'about',label:'◎ Profil'}, {id:'skills',label:'✳ Keahlian'}, {id:'experience',label:'◷ Pengalaman'}, {id:'messages',label:'✉ Pesan'}]" :key="item.id" class="nav-item" :class="{ selected: activeTab === item.id }" @click="activeTab=item.id; if(item.id==='about') editAbout()">{{ item.label }}</button>
        <div class="sidebar-bottom"><span class="online-dot"></span> Situs Anda aktif <a :href="publicSiteUrl" class="view-site">Lihat situs ↗</a></div>
      </aside>
      <section class="admin-content">
        <header class="admin-top"><span>Workspace <span class="slash">/</span> {{ activeTab === 'projects' ? 'Proyek' : 'Pesan' }}</span><button class="text-button" @click="signOut">Keluar ↗</button></header>
        <div class="admin-main">
          <p class="eyebrow">{{ activeTab === 'projects' ? 'PORTOFOLIO' : activeTab === 'messages' ? 'KOTAK MASUK' : 'KONTEN SITUS' }}</p>
          <div class="admin-heading"><div><h1>{{ ({projects:'Karya pilihan',messages:'Pesan masuk',about:'Profil Anda',skills:'Keahlian',experience:'Pengalaman'})[activeTab] }}</h1><p class="muted">{{ ({projects:'Atur cerita dan proyek yang tampil di situs Anda.',messages:'Pesan dari pengunjung situs.',about:'Perbarui identitas dan ringkasan yang tampil di situs.',skills:'Atur keahlian yang tampil pada profil.',experience:'Tambahkan perjalanan profesional Anda.'})[activeTab] }}</p></div><span v-if="activeTab==='projects' || activeTab==='messages'" class="count-pill">{{ activeTab === 'projects' ? currentProjects.length : messages.length }} item</span></div>
          <p v-if="notice" class="notice" role="status">{{ notice }}</p>
          <template v-if="activeTab === 'about'">
            <form class="project-form" @submit.prevent="saveAbout"><div class="form-grid"><label>Nama<input v-model="aboutDraft.name" required maxlength="100" /></label><label>Headline<input v-model="aboutDraft.headline" required maxlength="160" /></label><label class="wide">Bio<textarea v-model="aboutDraft.bio" rows="4" maxlength="3000"></textarea></label><label>Lokasi<input v-model="aboutDraft.location" maxlength="120" /></label><label>Email<input v-model="aboutDraft.email" type="email" required /></label><label class="wide">URL Avatar<input v-model="aboutDraft.avatar_url" type="url" /></label></div><div class="form-footer"><span></span><button class="button button-dark">Simpan profil ↗</button></div></form>
          </template>
          <template v-else-if="activeTab === 'skills'">
            <form class="project-form" @submit.prevent="saveSkill"><div class="form-title"><span class="plus-mark">＋</span><div><strong>Tambah keahlian</strong><small>Tambahkan skill ke profil Anda</small></div></div><div class="form-grid"><label>Nama keahlian<input v-model="skillDraft.name" required maxlength="100" placeholder="Contoh: Vue.js" /></label><label>Kategori<input v-model="skillDraft.category" maxlength="100" placeholder="Development" /></label><label class="wide">Tingkat keahlian · {{ skillDraft.level }}%<input v-model="skillDraft.level" type="range" min="0" max="100" /></label></div><div class="form-footer"><span></span><button class="button button-dark">Simpan keahlian ↗</button></div></form><div class="project-list"><article v-for="skill in portfolio?.skills || []" :key="skill.id" class="project-row"><div class="project-info"><div class="project-name">{{ skill.name }}</div><p>{{ skill.category }} · {{ skill.level }}%</p></div><button class="delete-button" @click="removeEntry('skills', skill)">Hapus</button></article><div v-if="!portfolio?.skills?.length" class="empty-state">Belum ada keahlian.</div></div>
          </template>
          <template v-else-if="activeTab === 'experience'">
            <form class="project-form" @submit.prevent="saveExperience"><div class="form-title"><span class="plus-mark">＋</span><div><strong>Tambah pengalaman</strong><small>Bagikan perjalanan profesional Anda</small></div></div><div class="form-grid"><label>Posisi<input v-model="experienceDraft.role" required maxlength="160" /></label><label>Perusahaan<input v-model="experienceDraft.company" required maxlength="160" /></label><label>Lokasi<input v-model="experienceDraft.location" maxlength="120" /></label><label>Mulai<input v-model="experienceDraft.start_date" type="date" /></label><label>Selesai<input v-model="experienceDraft.end_date" type="date" /></label><label class="wide">Deskripsi<textarea v-model="experienceDraft.description" rows="2" maxlength="3000"></textarea></label></div><div class="form-footer"><span></span><button class="button button-dark">Simpan pengalaman ↗</button></div></form><div class="project-list"><article v-for="experience in portfolio?.experiences || []" :key="experience.id" class="project-row"><div class="project-info"><div class="project-name">{{ experience.role }} · {{ experience.company }}</div><p>{{ experience.location }} · {{ experience.description }}</p></div><button class="delete-button" @click="removeEntry('experiences', experience)">Hapus</button></article><div v-if="!portfolio?.experiences?.length" class="empty-state">Belum ada pengalaman.</div></div>
          </template>
          <template v-else-if="activeTab === 'projects'">
            <form class="project-form" @submit.prevent="saveProject">
              <div class="form-title"><span class="plus-mark">＋</span><div><strong>Tambah proyek</strong><small>Bagikan karya terbaru Anda</small></div></div>
              <div class="form-grid">
                <label>Nama proyek<input v-model="projectDraft.title" required maxlength="160" placeholder="Contoh: Ruang — Digital workspace" /></label>
                <label>URL proyek<input v-model="projectDraft.project_url" type="url" placeholder="https://…" /></label>
                <label class="wide">Deskripsi<textarea v-model="projectDraft.description" rows="2" maxlength="3000" placeholder="Ceritakan tentang proyek ini…"></textarea></label>
                <label class="wide">Foto proyek<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" :disabled="imageBusy" @change="uploadProjectImage" /><small>JPG, PNG, WebP, atau GIF · maks. 5 MB{{ imageBusy ? ' · Mengunggah…' : '' }}</small><img v-if="projectDraft.image_url" class="upload-preview" :src="projectDraft.image_url" alt="Pratinjau foto proyek" /></label>
                <label>Tag, pisahkan dengan koma<input v-model="projectDraft.tags" placeholder="Design, Vue.js" /></label>
              </div>
              <div class="form-footer"><label class="check-label"><input v-model="projectDraft.featured" type="checkbox" /> Tampilkan sebagai unggulan</label><button class="button button-dark" :disabled="busy">Simpan proyek ↗</button></div>
            </form>
            <div class="project-list">
              <article v-for="project in currentProjects" :key="project.id" class="project-row">
                <div class="project-thumb" :style="project.image_url ? { backgroundImage: `url(${project.image_url})` } : {}"><span v-if="!project.image_url">✳</span></div>
                <div class="project-info"><div class="project-name">{{ project.title }} <span v-if="project.featured" class="featured-label">UNGGULAN</span></div><p>{{ project.description || 'Belum ada deskripsi.' }}</p><div class="tag-list"><span v-for="tag in project.tags" :key="tag">{{ tag }}</span></div></div>
                <button class="delete-button" :aria-label="`Hapus ${project.title}`" @click="removeProject(project)">Hapus</button>
              </article>
              <div v-if="!currentProjects.length" class="empty-state">Belum ada proyek. Tambahkan karya pertama Anda di atas.</div>
            </div>
          </template>
          <div v-else class="message-list">
            <article v-for="message in messages" :key="message.id" class="message-card"><div class="message-top"><strong>{{ message.name }}</strong><span>{{ new Date(message.created_at).toLocaleDateString('id-ID') }}</span></div><a :href="`mailto:${message.email}`">{{ message.email }}</a><h3>{{ message.subject || 'Tanpa subjek' }}</h3><p>{{ message.body }}</p></article>
            <div v-if="!messages.length" class="empty-state">Belum ada pesan dari pengunjung.</div>
          </div>
        </div>
      </section>
    </template>
  </main>

  <div v-else class="site-shell">
    <header class="site-header"><a href="#top" class="brand"><span class="brand-mark">✳</span>folio<span class="brand-dot">.</span></a><nav><a href="#karya">Karya</a><a href="#tentang">Tentang</a><a href="#kontak">Kontak</a></nav><a href="#kontak" class="header-cta">Mari ngobrol <span>↗</span></a></header>
    <div v-if="error" class="api-banner" role="status">{{ error }} <a href="#admin">Buka admin →</a></div>
    <main id="top">
      <section class="hero section-wrap"><div class="hero-copy"><p class="eyebrow"><span class="online-dot"></span> PORTOFOLIO · {{ portfolio?.about?.location || 'INDONESIA' }}</p><h1>{{ portfolio?.about?.headline || 'Merancang pengalaman digital yang berarti.' }}</h1><p class="hero-description">{{ portfolio?.about?.bio || 'Saya adalah profesional kreatif yang senang memecahkan masalah dengan desain dan teknologi.' }}</p><div class="hero-actions"><a class="button button-dark" href="#karya">Lihat karya saya <span>↗</span></a><a class="text-link" href="#tentang">Kenali lebih jauh <span>↓</span></a></div><div class="hero-note"><span class="note-line"></span><span>Terbuka untuk kolaborasi<br /><strong>2025 — sekarang</strong></span></div></div><div class="hero-art"><div class="art-grid"></div><div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div><div class="art-sun"></div><div class="art-card card-back">IDEA<br /><span>→</span></div><div class="art-card card-front"><small>FIELD NOTES · 01</small><strong>Make it<br /><em>matter.</em></strong><span class="card-star">✳</span></div><div class="art-caption">DESIGNING FOR WHAT'S NEXT</div></div></section>
      <section id="karya" class="work-section section-wrap"><div class="section-heading"><div><p class="eyebrow">01 — SELECTED WORK</p><h2>Karya pilihan<span class="brand-dot">.</span></h2></div><p class="section-side">Ide yang tumbuh menjadi<br />sesuatu yang nyata.</p></div><div class="work-grid"><article v-for="(project, index) in currentProjects" :key="project.id" class="work-card" :class="`work-${index % 4}`"><a class="work-image" :href="project.project_url || '#kontak'" :target="project.project_url ? '_blank' : undefined" :rel="project.project_url ? 'noreferrer' : undefined" :style="project.image_url ? { backgroundImage: `url(${project.image_url})` } : {}"><div v-if="!project.image_url" class="mock-project"><span class="mock-index">0{{ index + 1 }}</span><span class="mock-symbol">{{ ['◌','▧','✳','⌘'][index % 4] }}</span><span class="mock-caption">{{ project.tags?.[0] || 'SELECTED WORK' }}</span></div><span class="image-arrow">↗</span></a><div class="work-meta"><div><h3>{{ project.title }}</h3><p>{{ project.description }}</p></div><div class="tag-list"><span v-for="tag in project.tags" :key="tag">{{ tag }}</span></div></div></article><div v-if="!currentProjects.length && !error" class="empty-public">Karya pilihan akan segera hadir.</div></div></section>
      <section id="tentang" class="about-section"><div class="section-wrap about-grid"><div><p class="eyebrow">02 — A LITTLE ABOUT ME</p><h2>Rasa ingin tahu,<br /><em>bertemu tujuan.</em></h2></div><div class="about-detail"><p>{{ portfolio?.about?.bio || 'Saya percaya karya terbaik lahir dari rasa ingin tahu, kolaborasi yang terbuka, dan perhatian pada detail.' }}</p><div class="skill-cloud"><span v-for="skill in portfolio?.skills || []" :key="skill.id">{{ skill.name }} <small>↗</small></span></div><div v-if="portfolio?.experiences?.length" class="experience-list"><p class="eyebrow">PENGALAMAN</p><div v-for="experience in portfolio.experiences" :key="experience.id" class="experience-row"><div><strong>{{ experience.role }}</strong><small>{{ experience.company }} · {{ experience.location }}</small></div><span>{{ experience.start_date ? new Date(experience.start_date).getFullYear() : '' }} — {{ experience.end_date ? new Date(experience.end_date).getFullYear() : 'Kini' }}</span></div></div></div></div></section>
      <section id="kontak" class="contact-section section-wrap"><div class="contact-intro"><p class="eyebrow">03 — LET'S CONNECT</p><h2>Ada ide menarik?<br /><em>Mari wujudkan.</em></h2><p>Saya senang mendengar tentang proyek, kolaborasi, atau sekadar bertukar cerita.</p><a class="email-link" :href="`mailto:${portfolio?.about?.email || 'hello@example.com'}`">{{ portfolio?.about?.email || 'hello@example.com' }} ↗</a></div><form class="contact-form" @submit.prevent="sendMessage"><label>Nama<input v-model="contact.name" required maxlength="100" placeholder="Nama Anda" /></label><label>Email<input v-model="contact.email" required type="email" placeholder="nama@email.com" /></label><label>Topik<input v-model="contact.subject" maxlength="160" placeholder="Tentang apa?" /></label><label>Pesan<textarea v-model="contact.body" required minlength="10" maxlength="4000" rows="3" placeholder="Ceritakan sedikit tentang ide Anda…"></textarea></label><div class="contact-submit"><span v-if="notice" class="notice" role="status">{{ notice }}</span><button class="button button-dark" :disabled="busy">{{ busy ? 'Mengirim…' : 'Kirim pesan ↗' }}</button></div></form></section>
    </main>
    <footer class="site-footer"><a href="#top" class="brand"><span class="brand-mark">✳</span>folio<span class="brand-dot">.</span></a><span>Dibuat dengan rasa ingin tahu. © {{ new Date().getFullYear() }}</span><a href="#admin" class="admin-link">Admin ↗</a></footer>
  </div>
</template>
