# Realty Advisor

React/Vite public property site with a Node.js API for shared listings, enquiries, requirements, cleaning requests and property image uploads.

## Requirements

- Node.js 22.13 or newer (Hostinger currently offers Node.js 24 on supported Web App plans).
- A writable persistent directory for SQLite data and property photos.

## Run locally

1. Install packages with `npm install`.
2. In one terminal, run `npm run dev:backend`.
3. In another terminal, run `npm run dev` and open the Vite URL.
4. The backend prints the private admin URL. For the Vite preview, use the same `/office/<secret>/manage.html` path on the Vite URL.

Listings and submitted form data are stored by the server in SQLite. The browser does not retain a local data cache. A new database starts with empty collections; add verified listings through the private admin page after deployment.

## Hostinger deployment

1. Create a Node.js Web App using Node.js 24 (or another version at least 22.13).
2. Keep npm as the package manager. Use `npm run build` as the build command and `server.js` as the entry file (the package also provides `npm start`).
3. Set `NODE_ENV=production` and set `DATA_DIR` to an absolute, writable directory outside Hostinger's versioned deployment folders. For example: `/home/<account>/domains/<your-domain>/data`. The app now refuses to start in production without an explicit `DATA_DIR`; this prevents the SQLite database and uploaded photos from silently living inside a replaceable deployment folder.
4. Set `PUBLIC_SITE_URL` to the final HTTPS website origin (for example, `https://your-domain.com`, without a trailing slash). This is used in canonical tags, social metadata and the sitemap.
5. Deploy the project. At startup, the server logs a private admin URL such as `/office/<secret>/manage.html`. Keep that URL private. The generated secret is stored under `DATA_DIR`, so it persists across deployments. Admin pages are served only under this private URL; direct requests to `/manage.html`, `/properties.html`, and the other admin paths return 404.
6. Once the domain and SSL are active, check `/api/health`, `/robots.txt`, and `/sitemap.xml`. Add real listings through the private admin page after deployment.

### Search engine setup

- The server serves `/robots.txt` and a live `/sitemap.xml` containing the public pages and current property listings. Property detail pages get listing-specific titles, descriptions, canonical URLs, social sharing metadata and structured data from the database.
- After the domain is connected and HTTPS works, submit `https://your-domain.com/sitemap.xml` in Google Search Console and verify the public pages there. Repeat for Bing Webmaster Tools if desired.
- Keep listing titles, descriptions, locations, prices and photos accurate and specific. Search placement depends on competition, content quality, links, site performance and indexing; no implementation can guarantee the top position.

`DATA_DIR` holds `realty-advisor.sqlite`, the generated admin secret (if no environment secret was configured), and the `uploads` directory. Back up this directory. Property image files are stored there and served publicly through `/api/uploads/`.

## API

- `GET /api/properties`: public active property collection.
- `POST /api/enquiries`, `/api/requirements`, `/api/service-requests`: public form submission endpoints.
- `GET` and `PUT /api/admin/<secret>/<collection>`: admin collection access. The secret is a bearer link; anyone who obtains it can edit the listings and view submitted contacts.
- `GET /api/health`: process health check.

Admin changes use the shared SQLite database, while public forms write to the same database. Uploaded base64 images are converted into files under `DATA_DIR/uploads` and listing records store their public URLs.

## Data and privacy

The admin secret URL has no login screen and is not linked from the public navigation. It is a bearer secret, not account authentication; keep it private and rotate `ADMIN_SECRET` if it is exposed. The server generates a 256-bit secret on first launch and prints the URL in the Node app logs. Public visitors can submit contact details, but only the admin secret route can read those inbox collections.

SQLite is suitable for this small, low-traffic catalog. Keep a backup of the data directory before deployments or changes. The local-development server persists its data in `./data` unless `DATA_DIR` is set.
