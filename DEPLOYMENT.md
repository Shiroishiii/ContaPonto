# ContaPonto - Vercel Deployment Guide

This document describes how to deploy the ContaPonto application as two independent Vercel projects (frontend and backend) from the same GitHub repository.

## Architecture Overview

```
GitHub Repository (monorepo)
├── backend/          → Vercel Project: conta-ponto-backend
│   ├── api/
│   │   └── index.js  → Serverless entry point (exports Express app)
│   ├── src/
│   ├── prisma/
│   ├── package.json
│   └── vercel.json
│
└── frontend/         → Vercel Project: conta-ponto-frontend
    ├── src/
    ├── public/
    ├── package.json
    └── vercel.json
```

## Prerequisites

1. **GitHub Repository** with the monorepo structure
2. **Vercel Account** (https://vercel.com)
3. **External MySQL Database** (PlanetScale, Neon, Railway, Supabase, etc.)
4. **Domain** (optional, for custom domains)

---

## Backend Environment Variables

Configure these in the **conta-ponto-backend** Vercel project settings:

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `DATABASE_URL` | ✅ | MySQL connection string | `mysql://user:pass@host:3306/db?sslmode=require` |
| `JWT_SECRET` | ✅ | Secret for JWT token signing (min 32 chars) | `your-super-secret-jwt-key-min-32-chars` |
| `FRONTEND_URL` | ✅ | Production frontend URL for CORS | `https://conta-ponto-frontend.vercel.app` |
| `BIOMETRIC_ENCRYPTION_KEY` | ✅ | 32-byte hex key for AES-256-GCM biometric encryption | `a1b2c3d4e5f6...` (64 hex chars) |
| `FACE_SIMILARITY_THRESHOLD` | ❌ | Face match threshold 0-1 (default: 0.85) | `0.85` |
| `FACE_MIN_ENROLLMENT_QUALITY` | ❌ | Minimum enrollment quality 0-1 (default: 0.7) | `0.7` |
| `FACE_LIVENESS_TIMEOUT_MINUTES` | ❌ | Liveness challenge timeout minutes (default: 5) | `5` |
| `FACE_MAX_VERIFICATION_ATTEMPTS` | ❌ | Max failed attempts before lockout (default: 3) | `3` |
| `NODE_ENV` | ✅ | Environment (auto-set by Vercel) | `production` |
| `PORT` | ❌ | Port (ignored in serverless) | `3333` |

### Generating BIOMETRIC_ENCRYPTION_KEY

```bash
# Generate a 32-byte (256-bit) key as hex
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Frontend Environment Variables

Configure these in the **conta-ponto-frontend** Vercel project settings:

| Variable | Required | Description | Example |
|----------|----------|-------------|---------|
| `VITE_API_URL` | ✅ | Backend API base URL | `https://conta-ponto-backend.vercel.app/api` |
| `NODE_ENV` | ✅ | Environment (auto-set by Vercel) | `production` |

---

## Deployment Steps

### Step 1: Prepare the Database

1. Create a MySQL database on your preferred provider
2. Run migrations locally first:
   ```bash
   cd backend
   npx prisma migrate deploy
   ```
3. Copy the `DATABASE_URL` for Vercel

### Step 2: Deploy Backend Project

1. Go to Vercel Dashboard → **Add New Project**
2. Import the GitHub repository
3. **Configure Project:**
   - **Framework Preset**: Other
   - **Root Directory**: `backend`
   - **Build Command**: `npm run build` (runs `prisma generate`)
   - **Output Directory**: `.` (current directory)
4. **Environment Variables:** Add all backend variables from the table above
5. **Deploy**

> **Note:** The `api/index.js` file exports the Express app. Vercel will automatically detect this as a serverless function.

### Step 3: Deploy Frontend Project

1. Go to Vercel Dashboard → **Add New Project**
2. Import the **same** GitHub repository
3. **Configure Project:**
   - **Framework Preset**: Vite
   - **Root Directory**: `frontend`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. **Environment Variables:** Add `VITE_API_URL` pointing to your backend URL
5. **Deploy**

### Step 4: Configure Cross-Project Communication

1. After both deployments, copy the **backend production URL** (e.g., `https://conta-ponto-backend.vercel.app`)
2. Update **frontend** project environment variable:
   - `VITE_API_URL` = `https://conta-ponto-backend.vercel.app/api`
3. Update **backend** project environment variable:
   - `FRONTEND_URL` = `https://conta-ponto-frontend.vercel.app` (your frontend URL)
4. Redeploy both projects (Vercel will auto-redeploy on env var changes)

---

## Vercel Configuration Details

### Backend (backend/vercel.json)

```json
{
  "version": 2,
  "buildCommand": "npm run build",
  "outputDirectory": ".",
  "framework": "other",
  "functions": {
    "api/index.js": {
      "maxDuration": 30,
      "memory": 1024
    }
  },
  "routes": [
    { "src": "/api/(.*)", "dest": "/api/index.js" },
    { "src": "/(.*)", "dest": "/api/index.js" }
  ]
}
```

- **api/index.js** - Serverless entry point exporting the Express app
- **maxDuration: 30** - Maximum function execution time (seconds)
- **memory: 1024** - Memory allocation (MB)
- **Routes** - All requests route to the Express app

### Frontend (frontend/vercel.json)

```json
{
  "version": 2,
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "framework": "vite",
  "rewrites": [
    { "source": "/(.*)", "destination": "/index.html" }
  ],
  "headers": [
    {
      "source": "/assets/(.*)",
      "headers": [
        { "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }
      ]
    }
  ]
}
```

- **Rewrites** - SPA fallback to index.html for client-side routing
- **Cache headers** - Long-term caching for static assets

---

## Important Code Adaptations for Serverless

### 1. Prisma Client Singleton (Already Implemented)

**File:** `backend/src/config/database.js`

```javascript
import { PrismaClient } from '@prisma/client'

// Singleton pattern prevents connection exhaustion in serverless
const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error']
})

export default prisma
```

All services import from this singleton: `import prisma from '../config/database.js'`

### 2. Serverless Entry Point

**File:** `backend/api/index.js`

```javascript
import app from '../src/app.js'
export default app  // Vercel invokes this as the handler
```

### 3. No `app.listen()` in Production

**File:** `backend/src/server.js` - Only runs locally

```javascript
import app from './app.js'
import { env } from './config/env.js'
import prisma from './config/database.js'

async function start() {
  await prisma.$connect()
  app.listen(env.port, () => {
    console.log(`Server running on port ${env.port}`)
  })
}
start()
```

In Vercel, the app is invoked directly without `listen()`.

### 4. CORS Configuration (Already Implemented)

**File:** `backend/src/app.js`

```javascript
app.use(cors({
  origin: env.frontendUrl,  // From FRONTEND_URL env var
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}))
```

### 5. Frontend API Configuration (Already Implemented)

**File:** `frontend/src/services/api.js`

```javascript
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3333/api'

export const request = async (endpoint, options = {}, token = null) => {
  const url = `${API_BASE_URL}${endpoint}`
  // ...
}
```

---

## Pre-Deployment Testing Checklist

### Local Testing

- [ ] Backend runs locally: `cd backend && npm run dev`
- [ ] Frontend runs locally: `cd frontend && npm run dev`
- [ ] Database migrations apply: `cd backend && npx prisma migrate dev`
- [ ] Prisma client generates: `cd backend && npm run build`
- [ ] Tests pass: `cd backend && npm test`
- [ ] Frontend build works: `cd frontend && npm run build`

### Serverless Compatibility

- [ ] No `app.listen()` in production code paths
- [ ] Prisma uses singleton pattern (not creating new instances)
- [ ] All environment variables referenced exist in `.env.example`
- [ ] No hardcoded localhost URLs in production code
- [ ] CORS uses `FRONTEND_URL` environment variable
- [ ] Frontend uses `VITE_API_URL` environment variable

### API Endpoints Testing

- [ ] Health check: `GET /api/health`
- [ ] Auth: `POST /api/auth/login`, `POST /api/auth/register-company`
- [ ] Employees: `GET /api/employees`, `POST /api/employees`
- [ ] Time Records: `GET /api/time-records/today`, `POST /api/time-records`
- [ ] Biometrics: `GET /api/biometrics/status`, `POST /api/biometrics/enroll`
- [ ] Biometric Verification: `POST /api/biometrics/verify/initiate`, `POST /api/biometrics/verify/complete`
- [ ] Manual Punches: `POST /api/manual-punches`, `GET /api/manual-punches/my-requests`
- [ ] Company: `GET /api/company/geolocation`, `POST /api/company/geolocation`

### Biometric Features Testing

- [ ] Face enrollment works (camera access, quality check)
- [ ] Liveness challenges: BLINK, TURN_LEFT, TURN_RIGHT, SMILE, NOD
- [ ] Challenge expiration (2 minutes)
- [ ] Geolocation validation (Haversine formula)
- [ ] Verification validity window (5 minutes)
- [ ] Manual punch fallback flow
- [ ] LGPD cascade delete (biometric profile + attempts + audit logs)

### Security Testing

- [ ] JWT tokens work correctly
- [ ] Passwords hashed with bcrypt (12 rounds)
- [ ] Biometric templates encrypted with AES-256-GCM
- [ ] Rate limiting on auth endpoints
- [ ] Helmet security headers present
- [ ] Input validation with Zod on all endpoints
- [ ] Audit logging for sensitive operations

---

## Post-Deployment Verification

1. **Backend Health Check**
   ```
   curl https://conta-ponto-backend.vercel.app/api/health
   ```

2. **Frontend Loads**
   - Visit frontend URL
   - Verify no console errors
   - Test login flow

3. **API Integration**
   - Login with test credentials
   - Verify frontend communicates with backend
   - Test biometric enrollment/verification

4. **CORS Verification**
   - Check browser network tab for CORS errors
   - Verify credentials work cross-origin

5. **Database Connection**
   - Verify Prisma connects to external MySQL
   - Check connection pooling works in serverless

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| Prisma connection timeout | Increase `maxDuration` in vercel.json; check DB connection limits |
| CORS errors | Verify `FRONTEND_URL` matches exactly (including protocol) |
| Function timeout | Optimize queries; increase `maxDuration` up to 60s (Pro) |
| Prisma client not found | Ensure `npm run build` runs `prisma generate` |
| Biometric models not loading | Check `face-api.js` models are in `public/` and accessible |

### Logs

- **Backend**: Vercel Dashboard → Project → Functions → View Logs
- **Frontend**: Vercel Dashboard → Project → Deployments → View Logs

### Database Connection Pooling

For serverless, consider using a connection pooler:
- **PlanetScale**: Built-in connection pooling
- **Neon**: Built-in pooling
- **PgBouncer/MySQL Proxy**: For other providers

---

## Rollback Strategy

1. **Vercel Instant Rollback**: Dashboard → Deployments → Click "..." → "Rollback"
2. **Git Revert**: `git revert <commit>` → Push → Auto-deploy
3. **Environment Variables**: Revert env vars in project settings

---

## Monitoring & Observability

- **Vercel Analytics**: Enable in project settings
- **Vercel Speed Insights**: Enable for Core Web Vitals
- **Error Tracking**: Consider Sentry integration
- **Database Monitoring**: Provider-specific dashboards

---

## Cost Optimization

- **Backend**: Functions scale to zero when not in use
- **Frontend**: Static assets served from CDN (free tier generous)
- **Database**: Choose provider with generous free tier for development
- **Bandwidth**: Vercel includes 100GB/month on Pro

---

## Support & Resources

- [Vercel Documentation](https://vercel.com/docs)
- [Prisma Vercel Guide](https://www.prisma.io/docs/guides/deployment/serverless/vercel)
- [face-api.js Documentation](https://github.com/justadudewhohacks/face-api.js)
- [LGPD Compliance Guide](https://www.gov.br/pt-br/servicos/consultar-a-lei-geral-de-protecao-de-dados-lgpd)