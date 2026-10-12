# Deployment

Two paths: Docker (recommended, matches the brief's §16 requirement for a
Docker-compatible architecture), or a bare VPS with systemd + Nginx.

Both assume you already have a domain pointed at your server and want
HTTPS via Let's Encrypt.

## Option A — Docker

1. **Clone the repo to your server** and create a `.env` file at the repo
   root (next to `docker-compose.yml`):

   ```bash
   POSTGRES_PASSWORD=choose-a-strong-password
   NEXTAUTH_SECRET=run-openssl-rand-base64-32-and-paste-here
   NEXTAUTH_URL=https://your-domain.example.com
   ```

2. **Build and start:**

   ```bash
   docker compose up -d --build
   ```

   This starts Postgres and the app. The app listens on port 3000
   internally.

3. **Run migrations and seed data** (first deploy only — seed is demo data,
   skip it for a real tenant and create your first tenant/admin via a one-
   off script or direct SQL instead):

   ```bash
   docker compose exec app npm run db:migrate
   docker compose exec app npm run db:seed   # optional — demo data only
   ```

4. **Put a reverse proxy in front of it** for TLS termination. Example
   Nginx config:

   ```nginx
   server {
       listen 80;
       server_name your-domain.example.com;
       location / {
           proxy_pass http://127.0.0.1:3000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```

   Then:

   ```bash
   sudo apt install -y nginx certbot python3-certbot-nginx
   sudo ln -s /path/to/this/nginx-config /etc/nginx/sites-enabled/itsm-visor
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d your-domain.example.com
   ```

5. Visit `https://your-domain.example.com`.

### Updating

```bash
git pull
docker compose up -d --build
docker compose exec app npm run db:migrate   # if the schema changed
```

## Option B — bare VPS (no Docker)

1. **Install Node 22, PostgreSQL, Nginx, Certbot:**

   ```bash
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash -
   sudo apt install -y nodejs postgresql nginx certbot python3-certbot-nginx
   ```

2. **Create the database:**

   ```bash
   sudo -u postgres psql -c "CREATE USER itsm WITH PASSWORD 'choose-a-strong-password';"
   sudo -u postgres psql -c "CREATE DATABASE itsm_visor OWNER itsm;"
   ```

3. **Clone the repo, configure, build:**

   ```bash
   git clone <your-repo-url> /opt/itsm-visor
   cd /opt/itsm-visor
   cp .env.example .env   # edit DATABASE_URL, NEXTAUTH_SECRET, NEXTAUTH_URL, AUTH_TRUST_HOST=true
   npm install
   npm run db:migrate
   npm run build
   ```

4. **Run it under systemd** — create `/etc/systemd/system/itsm-visor.service`:

   ```ini
   [Unit]
   Description=ITSM Visor
   After=network.target postgresql.service

   [Service]
   Type=simple
   User=www-data
   WorkingDirectory=/opt/itsm-visor
   EnvironmentFile=/opt/itsm-visor/.env
   ExecStart=/usr/bin/npm run start
   Restart=on-failure

   [Install]
   WantedBy=multi-user.target
   ```

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now itsm-visor
   ```

5. **Nginx + TLS** — same config as in Option A step 4.

### Updating

```bash
cd /opt/itsm-visor
git pull
npm install
npm run db:migrate
npm run build
sudo systemctl restart itsm-visor
```

## Post-deploy checklist

- [ ] Changed `NEXTAUTH_SECRET` to a real random value (not the one in
      `.env.example`)
- [ ] Ran migrations against the production database
- [ ] Did **not** run `db:seed` against production (it's demo data) —
      instead created your real first tenant + admin user directly
- [ ] Confirmed HTTPS works and `NEXTAUTH_URL` matches the real public URL
- [ ] Confirmed Postgres is not exposed to the public internet (if using
      the Docker Compose file as-is, remove the `ports: ["5432:5432"]`
      line once you've confirmed the app can reach it over the Docker
      network)
- [ ] Set up Postgres backups (e.g. `pg_dump` on a cron schedule, stored
      off-server) — not automated by anything in this repo yet
- [ ] Read the "Security considerations and known limitations" section of
      `README.md` before handling real customer data
