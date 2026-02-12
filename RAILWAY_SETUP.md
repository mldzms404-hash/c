# Railway Deployment Checklist

## 1) Prepare the repository

1. Make sure these files exist in the repo root:
   - `server.js`
   - `package.json`
   - `railway.json`
   - `assets/`
   - `index.html`, `login.html`, `admin.html`, `editor.html`, `parents.html`
2. Push code to GitHub.

## 2) Fix "No repositories found" in Railway

If Railway shows `No repositories found - try a different search`:

1. Click `Configure GitHub App`.
2. In GitHub, install Railway app on your account/org.
3. Grant access to the repository (or all repositories).
4. Return to Railway and refresh the repo list.

## 3) Create the Railway project

1. `New Project` -> `Deploy from GitHub repo`.
2. Select your repository.
3. Railway will auto-detect Node.js.

## 4) Add environment variables

In Railway -> Project -> `Variables`, add:

- `MONGODB_URI` = your MongoDB Atlas connection string
- `NODE_ENV` = `production`

`PORT` is managed by Railway automatically.

## 5) Deploy and verify

After deploy, verify:

1. `https://YOUR_DOMAIN/health` returns `ok: true`
2. `https://YOUR_DOMAIN/admin` opens the admin page
3. `https://YOUR_DOMAIN/editor` opens the editor page
4. `https://YOUR_DOMAIN/assets/certificate-ar.jpg` loads successfully

## 6) API quick test

Use browser or curl:

- `GET /api/health`
- `GET /api/certificates/list`

If DB is not connected, API returns `503` with `DB_UNAVAILABLE` until `MONGODB_URI` is fixed.
