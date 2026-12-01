# Complaint Management System

Ministry of Mines complaint, feedback and satisfaction-survey system.
Backend: Node/Express + PostgreSQL (`backend/`). Frontend: Next.js (`frontend/`).
Runs on the server with Docker Compose.

First-time server setup (DNS, ports, HTTPS certificate) is in [DEPLOYMENT.md](DEPLOYMENT.md).
This page has the everyday commands — copy a block and run it.

---

## Deploy an update

The server always runs the **`production`** branch from GitHub. Deploying is:
put your work on `production` (step 1), then run one command on the server (step 2).

### 1. On your computer — send the change to `production`

Run in the project folder. Replace `feature/satisfaction-surveys` with your branch
if you work on another one.

```bash
git status
git add -A
git commit -m "Describe what changed"
git push origin feature/satisfaction-surveys

git checkout production
git pull origin production
git merge --ff-only feature/satisfaction-surveys
git push origin production
git checkout feature/satisfaction-surveys
```

- Look at `git status` before `git add -A`: never commit `.env` files or backups.
- The `git push origin production` line must end with something like
  `abc1234..def5678  production -> production`. If it says
  `Could not connect to server`, the internet connection is down — run that one
  line again later.
- If `merge --ff-only` refuses, `production` has changes your branch does not
  have. Stop and ask before forcing anything.

### 2. On the server — deploy

```bash
cd ~/Projects/compliant-management-system
bash deploy.sh
```

`deploy.sh` pulls the code, rebuilds and restarts the backend and frontend,
updates the database (migrations) and adds any missing base data (seeders). It
is safe to run again; it only adds what is missing.

> First time only, before `deploy.sh` exists on the server:
> ```bash
> cd ~/Projects/compliant-management-system
> git pull --ff-only origin production && bash deploy.sh
> ```

### 3. Check it worked

```bash
docker compose ps
docker compose logs --tail=50 backend
```

- Every container should say `Up`.
- The backend log should end with `Database connected successfully` and show
  no `ERROR`.
- Then open the site, log in, and look at the page you changed.

---

## Before a risky change: back up the database

On the server:

```bash
cd ~/Projects/compliant-management-system
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' > backup-$(date +%F-%H%M).sql
ls -lh backup-*.sql
```

The file must not be empty. Keep backups out of git (they hold personal data).

---

## When something goes wrong

| What you see | What it means / what to do |
|---|---|
| Server says `Already up to date` and nothing changes | Step 1 did not reach GitHub `production`. Redo step 1 and check the push line. |
| `Could not connect to server` on push | Network problem on your computer. Try again later or on another connection. |
| `deploy: this folder is on branch '…', expected 'production'` | Run `git checkout production` on the server, then `bash deploy.sh`. |
| A container is not `Up` | `docker compose logs --tail=100 backend` (or `frontend`) and read the last error. |
| `required variable DB_PASSWORD is missing` | The root `.env` file (next to `docker-compose.yml`) is missing or has no `DB_PASSWORD`. |

Useful server commands:

```bash
docker compose restart backend          # restart the backend only
docker compose logs -f backend          # follow the backend log (Ctrl+C to stop)
docker compose logs -f frontend         # follow the frontend log
```

---

## Settings (`.env` files)

These files hold passwords and keys. They live only on the server and on your
computer — **never commit them**. Templates without secrets:
`backend/.env.example`, `frontend/.env.example`, `.env.example`.

| File | Needed for |
|---|---|
| `.env` (project root) | `DB_PASSWORD` for the database container |
| `backend/.env` | database, `JWT_SECRET`, `ALTCHA_HMAC_KEY` (CAPTCHA), `CAPTCHA_ENABLED`, email |
| `frontend/.env` | `AUTH_SECRET` / `NEXTAUTH_SECRET`, site URLs |

To create a new random secret: `openssl rand -hex 32`

### The "I am not a robot" check (CAPTCHA) and HTTPS

The CAPTCHA only works on **HTTPS** pages (or `localhost`). While the server is
reached over plain HTTP (e.g. `http://10.0.71.199:3002`), browsers block it and
the public forms show *"Verification failed. Try again later."*

Turn it **off** on the server until HTTPS is ready (the rate limits still protect the forms):

```bash
cd ~/Projects/compliant-management-system
sed -i "/^CAPTCHA_ENABLED=/d" backend/.env
echo "" >> backend/.env
echo "CAPTCHA_ENABLED=false" >> backend/.env
docker compose up -d --force-recreate backend
docker compose logs --tail=20 backend | grep captcha
```

The log should say `CAPTCHA is OFF`. Turn it back **on** as soon as the site has HTTPS:

```bash
cd ~/Projects/compliant-management-system
sed -i "/^CAPTCHA_ENABLED=/d" backend/.env
docker compose up -d --force-recreate backend
```

---

## Local development

```bash
# backend (port 4000)
cd backend
npm install
npm run db:update      # migrations + base data
npm run dev

# frontend (port 3000), in a second terminal
cd frontend
npm install --legacy-peer-deps
npm run dev
```

Sample staff accounts for testing (never on the server): `cd backend && npm run seed:demo`

Tests:

```bash
cd backend
npm test                              # unit tests
npm run test:integration:sectors      # sector / permission access (needs PostgreSQL)
npm run test:integration:audit        # admin audit log (needs PostgreSQL)
```
