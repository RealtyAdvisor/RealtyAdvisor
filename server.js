import { createServer } from 'node:http';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { homedir } from 'node:os';

const root = process.cwd();
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const distDir = resolve(process.env.DIST_DIR || join(root, 'dist'));
if (process.env.NODE_ENV === 'production' && !existsSync(join(distDir, 'index.html'))) {
  throw new Error('Production build is missing. Run the configured build command before starting the server.');
}
const configuredDataDir = process.env.DATA_DIR?.trim();
// Hostinger keeps versioned deployments in hbuilds under the domain directory.
// Store production data beside hbuilds and public_html so it survives deploys.
const hostingerDataDir = join(homedir(), 'data');
if (process.env.NODE_ENV === 'production' && configuredDataDir && !isAbsolute(configuredDataDir)) {
  throw new Error('DATA_DIR must be an absolute, persistent folder outside the deployment directory.');
}
const dataDir = resolve(configuredDataDir || (process.env.NODE_ENV === 'production' ? hostingerDataDir : join(root, 'data')));
const uploadsDir = join(dataDir, 'uploads');
mkdirSync(uploadsDir, { recursive: true });

const secretFile = join(dataDir, 'admin-secret');
const adminSecret = process.env.ADMIN_SECRET || (existsSync(secretFile) ? readFileSync(secretFile, 'utf8').trim() : randomBytes(32).toString('hex'));
if (!existsSync(secretFile)) writeFileSync(secretFile, adminSecret, { mode: 0o600 });

const database = new DatabaseSync(join(dataDir, 'realty-advisor.sqlite'));
database.exec('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS collections (name TEXT PRIMARY KEY, payload TEXT NOT NULL);');
for (const name of ['properties', 'enquiries', 'requirements', 'service-requests']) {
  database.prepare('INSERT OR IGNORE INTO collections (name, payload) VALUES (?, ?)').run(name, '[]');
}
const readCollection = name => JSON.parse(database.prepare('SELECT payload FROM collections WHERE name = ?').get(name)?.payload || '[]');
const saveCollection = (name, value) => database.prepare('INSERT INTO collections (name, payload) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET payload=excluded.payload').run(name, JSON.stringify(value));

const privatePages = new Set(['manage.html', 'properties.html', 'enquiries.html', 'requirements.html', 'service-requests.html', 'add-property.html']);
const collections = new Set(['properties', 'enquiries', 'requirements', 'service-requests']);
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.woff2':'font/woff2', '.ico':'image/x-icon', '.xml':'application/xml; charset=utf-8', '.txt':'text/plain; charset=utf-8' };
const adminBase = `/office/${adminSecret}`;
console.log(`Realty Advisor admin link: ${adminBase}/manage.html`);
console.log(`Realty Advisor data directory: ${dataDir}`);
const securityHeaders = {
  'X-Content-Type-Options':'nosniff',
  'X-Frame-Options':'DENY',
  'Referrer-Policy':'strict-origin-when-cross-origin',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
};

function send(res, status, value, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...securityHeaders, 'Cache-Control':'no-store', ...headers });
  res.end(JSON.stringify(value));
}

function readJson(req, limit = 80 * 1024 * 1024) {
  return new Promise((resolveBody, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { body += chunk; if (Buffer.byteLength(body) > limit) { reject(Object.assign(new Error('Request is too large'), { status:413 })); req.destroy(); } });
    req.on('end', () => { try { resolveBody(body ? JSON.parse(body) : {}); } catch { reject(Object.assign(new Error('Invalid JSON body'), { status:400 })); } });
    req.on('error', reject);
  });
}

function validSecret(value) {
  const left = Buffer.from(String(value || ''));
  const right = Buffer.from(adminSecret);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function persistImage(value, cache) {
  if (typeof value !== 'string' || !value.startsWith('data:image/')) return value;
  if (cache.has(value)) return cache.get(value);
  const match = value.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw Object.assign(new Error('Unsupported image format'), { status:400 });
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > 10 * 1024 * 1024) throw Object.assign(new Error('Each image must be under 10 MB'), { status:413 });
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const filename = `${randomUUID()}.${ext}`;
  writeFileSync(join(uploadsDir, filename), bytes, { flag:'wx' });
  const url = `/api/uploads/${filename}`;
  cache.set(value, url);
  return url;
}

async function persistCollectionImages(items) {
  const cache = new Map();
  return Promise.all(items.map(async item => ({
    ...item,
    image: await persistImage(item.image, cache),
    gallery: await Promise.all((Array.isArray(item.gallery) ? item.gallery : []).map(image => persistImage(image, cache)))
  })));
}

function serveFile(req, res, path) {
  if (!existsSync(path)) { res.writeHead(404); res.end('Not found'); return; }
  const ext = extname(path).toLowerCase();
  res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream', ...securityHeaders, 'Cache-Control':ext === '.html' ? 'no-store' : 'public, max-age=31536000, immutable' });
  if (req.method === 'HEAD') res.end(); else createReadStream(path).pipe(res);
}

const publicHtmlPages = new Set(['index.html', 'search.html', 'property.html', 'services.html', 'about.html']);
const pageMeta = {
  'index.html': ['Realty Advisor Hyderabad | Property Consultant, Homes & Flats', 'Realty Advisor helps you search homes, flats, villas and land in Hyderabad, with local guidance for buying, renting and leasing property.'],
  'search.html': ['2 BHK & 3 BHK Homes in Hyderabad | Realty Advisor Search', 'Browse Realty Advisor listings in Hyderabad and filter homes by 2 BHK or 3 BHK, buy or rent, budget, property type and preferred area.'],
  'property.html': ['Property Details | Realty Advisor Hyderabad', 'View property photos, features, price and location details. Contact Realty Advisor to arrange a viewing or ask about this Hyderabad property.'],
  'services.html': ['Home Deep Cleaning Services in Hyderabad | Realty Advisor', 'Request a detailed home or workspace deep clean in Hyderabad. Share your address, property size and preferred timing with Realty Advisor.'],
  'about.html': ['About Realty Advisor | Hyderabad Property Consultant', 'Meet Realty Advisor and learn about local property guidance in Hyderabad, backed by 15+ years of experience and 200+ completed property deals.']
};
function htmlEscape(value) { return String(value ?? '').replace(/[&<>"']/g, ch => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[ch]); }
function getSiteOrigin(req) {
  const configured = process.env.PUBLIC_SITE_URL?.trim();
  if (configured) { try { return new URL(configured).origin; } catch {} }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const protocol = forwardedProto === 'https' || req.socket.encrypted ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim().replace(/[^a-zA-Z0-9.:[\]-]/g, '');
  return `${protocol}://${host}`;
}
function renderPublicHtml(req, path, source) {
  const origin = getSiteOrigin(req);
  const page = path === '/' ? 'index.html' : path.slice(1);
  let [title, description] = pageMeta[page] || pageMeta['index.html'];
  let canonicalPath = page === 'index.html' ? '/' : `/${page}`;
  let property = null;
  if (page === 'property.html') {
    const id = new URL(req.url, origin).searchParams.get('property');
    if (id) property = readCollection('properties').find(item => String(item.id) === id) || null;
    if (property) {
      const place = property.area || property.location || 'Hyderabad';
      title = `${property.name || property.propertyTitle || 'Property'} in ${place} | Realty Advisor`;
      const details = [property.beds ? `${property.beds} bedroom` : '', property.category || '', property.deal === 'buy' ? 'for sale' : property.deal === 'rent' ? 'for rent' : property.deal === 'lease' ? 'for lease' : '', place].filter(Boolean).join(' ');
      description = `${details}. ${property.description || 'See photos, price, features and contact Realty Advisor to arrange a viewing.'}`.replace(/\s+/g, ' ').slice(0, 300);
      canonicalPath += `?property=${encodeURIComponent(id)}`;
    }
  }
  const canonical = `${origin}${canonicalPath}`;
  const heroAsset = (() => { try { return readdirSync(join(distDir, 'assets')).find(name => name.startsWith('residential-aerial-hero-')); } catch { return ''; } })();
  const image = property?.image && !property.image.startsWith('data:') ? new URL(property.image, origin).href : heroAsset ? `${origin}/assets/${heroAsset}` : '';
  const socialImage = image ? `<meta property="og:image" content="${htmlEscape(image)}"/><meta name="twitter:image" content="${htmlEscape(image)}"/>` : '';
  const area = Number(String(property?.superBuiltUpArea || property?.areaSqft || '').replace(/,/g, '').match(/[\d.]+/)?.[0] || 0);
  const logoAsset = (() => { try { return readdirSync(join(distDir, 'assets')).find(name => name.startsWith('realty-advisor-logo-transparent-')); } catch { return ''; } })();
  const organization = { '@context':'https://schema.org', '@type':'Organization', '@id':`${origin}/#organization`, name:'Realty Advisor', alternateName:'Realty Advisor Hyderabad', url:origin, logo:logoAsset ? `${origin}/assets/${logoAsset}` : undefined, image, description:pageMeta['index.html'][1], telephone:'+91 70134 17946', email:'realtyadvisorproperty@gmail.com', areaServed:{ '@type':'City', name:'Hyderabad' }, knowsAbout:['Residential property in Hyderabad','Property buying, renting and leasing','Deep cleaning services'], sameAs:['https://www.youtube.com/@RealtyAdvisorThirupathi','https://www.linkedin.com/in/realty-advisor-b8a2b1398/','https://www.facebook.com/share/152kTFjrYdt/?mibextid=wwXIfr'] };
  const website = { '@context':'https://schema.org', '@type':'WebSite', '@id':`${origin}/#website`, name:'Realty Advisor', alternateName:'Realty Advisor Hyderabad', url:origin, publisher:{ '@id':`${origin}/#organization` } };
  const webPage = { '@context':'https://schema.org', '@type':'WebPage', name:title, description, url:canonical, isPartOf:{ '@id':`${origin}/#website` }, publisher:{ '@id':`${origin}/#organization` } };
  const structuredData = page === 'index.html' ? `<script type="application/ld+json">${JSON.stringify(organization)}</script><script type="application/ld+json">${JSON.stringify(website)}</script><script type="application/ld+json">${JSON.stringify(webPage)}</script>` : property ? `<script type="application/ld+json">${JSON.stringify({ '@context':'https://schema.org', '@type':'Residence', name:property.name || property.propertyTitle, description, url:canonical, image, address:{ '@type':'PostalAddress', addressLocality:property.area || property.location || 'Hyderabad', addressRegion:'Telangana', addressCountry:'IN' }, floorSize:area ? { '@type':'QuantitativeValue', value:area, unitCode:'FTK' } : undefined })}</script>` : `<script type="application/ld+json">${JSON.stringify(webPage)}</script>`;
  const head = `<title>${htmlEscape(title)}</title><meta name="description" content="${htmlEscape(description)}"/><meta name="robots" content="index,follow,max-image-preview:large"/><link rel="canonical" href="${htmlEscape(canonical)}"/><meta property="og:type" content="${property ? 'article' : 'website'}"/><meta property="og:site_name" content="Realty Advisor"/><meta property="og:title" content="${htmlEscape(title)}"/><meta property="og:description" content="${htmlEscape(description)}"/><meta property="og:url" content="${htmlEscape(canonical)}"/><meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}"/><meta name="twitter:title" content="${htmlEscape(title)}"/><meta name="twitter:description" content="${htmlEscape(description)}"/>${socialImage}${structuredData}`;
  const initialPropertyState = property
    ? `<script>window.__RA_INITIAL_PROPERTIES__=${JSON.stringify([property]).replace(/</g, '\\u003c')};</script>`
    : '';
  const rendered = source
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[^>]*>/i, '')
    .replace(/<meta\s+name="robots"[^>]*>/i, '')
    .replace(/<link\s+rel="canonical"[^>]*>/i, '')
    .replace('</head>', `${head}</head>`);
  return initialPropertyState ? rendered.replace('</body>', `${initialPropertyState}</body>`) : rendered;
}
function sendText(req, res, status, value, contentType) {
  res.writeHead(status, { 'Content-Type':contentType, ...securityHeaders, 'Cache-Control':'no-store' });
  res.end(req.method === 'HEAD' ? undefined : value);
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = decodeURIComponent(url.pathname);
  try {
    if (path === '/api/health' && req.method === 'GET') return send(res, 200, { ok:true });
    if (path === '/robots.txt' && (req.method === 'GET' || req.method === 'HEAD')) {
      const origin = getSiteOrigin(req);
      return sendText(req, res, 200, `User-agent: *\nAllow: /\nDisallow: /office/\nDisallow: /api/admin/\nDisallow: /manage.html\nDisallow: /properties.html\nDisallow: /enquiries.html\nDisallow: /requirements.html\nDisallow: /service-requests.html\nDisallow: /add-property.html\nSitemap: ${origin}/sitemap.xml\n`, 'text/plain; charset=utf-8');
    }
    if (path === '/sitemap.xml' && (req.method === 'GET' || req.method === 'HEAD')) {
      const origin = getSiteOrigin(req);
      const entries = ['/', '/search.html', '/services.html', '/about.html'].map(loc => `<url><loc>${htmlEscape(origin + loc)}</loc><changefreq>${loc === '/' ? 'weekly' : 'monthly'}</changefreq></url>`);
      for (const item of readCollection('properties')) {
        if (!item?.id) continue;
        const loc = `${origin}/property.html?property=${encodeURIComponent(String(item.id))}`;
        const modified = item.updatedAt || item.createdAt;
        const lastmod = modified && !Number.isNaN(Date.parse(modified)) ? `<lastmod>${new Date(modified).toISOString().slice(0, 10)}</lastmod>` : '';
        entries.push(`<url><loc>${htmlEscape(loc)}</loc>${lastmod}<changefreq>weekly</changefreq></url>`);
      }
      return sendText(req, res, 200, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join('')}</urlset>`, 'application/xml; charset=utf-8');
    }
    const uploaded = path.match(/^\/api\/uploads\/([\w-]+\.(?:jpg|png|webp))$/i);
    if (uploaded && req.method === 'GET') return serveFile(req, res, join(uploadsDir, basename(uploaded[1])));

    if (path === '/api/properties' && req.method === 'GET') return send(res, 200, readCollection('properties'));
    const publicPost = path.match(/^\/api\/(enquiries|requirements|service-requests)$/);
    if (publicPost && req.method === 'POST') {
      const name = publicPost[1];
      const record = await readJson(req, 256 * 1024);
      const safe = { ...record, id:`${name}-${Date.now()}-${randomUUID().slice(0,8)}`, status:'New', createdAt:new Date().toISOString() };
      const existing = readCollection(name);
      saveCollection(name, [safe, ...existing]);
      return send(res, 201, safe);
    }

    const privateApi = path.match(/^\/api\/admin\/([^/]+)\/(properties|enquiries|requirements|service-requests)$/);
    if (privateApi) {
      if (!validSecret(privateApi[1])) return send(res, 404, { error:'Not found' });
      const name = privateApi[2];
      if (req.method === 'GET') return send(res, 200, readCollection(name));
      if (req.method === 'PUT') {
        const body = await readJson(req);
        if (!Array.isArray(body)) return send(res, 400, { error:'Expected a list of records' });
        const value = name === 'properties' ? await persistCollectionImages(body) : body;
        saveCollection(name, value);
        return send(res, 200, value);
      }
      return send(res, 405, { error:'Method not allowed' }, { Allow:'GET, PUT' });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end('Method not allowed'); return; }
    const protectedPage = path.match(/^\/office\/([^/]+)\/([^/]+\.html)$/);
    if (protectedPage) {
      if (!validSecret(protectedPage[1]) || !privatePages.has(protectedPage[2])) { res.writeHead(404); res.end('Not found'); return; }
      return serveFile(req, res, join(distDir, protectedPage[2]));
    }
    if (privatePages.has(path.slice(1))) { res.writeHead(404); res.end('Not found'); return; }
    const requestedFile = path === '/' ? 'index.html' : path.replace(/^\/+/, '');
    const file = resolve(distDir, requestedFile);
    const fromDist = relative(distDir, file);
    if (fromDist.startsWith('..') || isAbsolute(fromDist)) { res.writeHead(404); res.end('Not found'); return; }
    if (publicHtmlPages.has(requestedFile) && existsSync(file)) {
      const html = renderPublicHtml(req, path, readFileSync(file, 'utf8'));
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', ...securityHeaders, 'Cache-Control':'no-store' });
      if (req.method === 'HEAD') res.end(); else res.end(html);
      return;
    }
    return serveFile(req, res, file);
  } catch (error) {
    console.error('Request failed:', error.message);
    if (!res.headersSent) send(res, error.status || 500, { error:error.status ? error.message : 'Server error' });
  }
});

const port = Number(process.env.PORT || 3001);
server.listen(port, '0.0.0.0', () => console.log(`Realty Advisor server listening on ${port}`));
