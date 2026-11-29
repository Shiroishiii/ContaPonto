<div align="center">

# 🕐 ContaPonto

**Sistema de controle de ponto eletrônico com autenticação biométrica facial**

[![Node.js](https://img.shields.io/badge/Node.js-18+-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18+-blue.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue.svg)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748.svg)](https://www.prisma.io/)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000.svg)](https://vercel.com/)
[![LGPD](https://img.shields.io/badge/LGPD-Compliant-orange.svg)](https://www.gov.br/pt-br/servicos/consultar-a-lei-geral-de-protecao-de-dados-lgpd)
[![License](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

</div>

---

## 📋 Sobre o Projeto

O **ContaPonto** é uma solução completa para controle de jornada de trabalho, desenvolvida com foco em **segurança**, **conformidade legal (LGPD)** e **experiência do usuário**. O sistema substitui métodos tradicionais de ponto (papel, cartão, digital) por **autenticação biométrica facial** com detecção de vivacidade (liveness detection), garantindo que o registro seja feito pela pessoa certa, no lugar certo e na hora certa.

### ✨ Principais Diferenciais

| Funcionalidade | Descrição |
|---|---|
| 🔐 **Biometria Facial** | Face-API.js com modelos TinyFaceDetector + FaceLandmarks68Net + FaceRecognitionNet |
| 🛡 **Detecção de Vivacidade** | 5 desafios aleatórios: Piscar, Virar esquerda/direita, Sorrir, Balançar cabeça |
| 🔒 **Criptografia AES-256-GCM** | Templates biométricos criptografados com PBKDF2 (100k iterações) |
| 📍 **Geolocalização (Haversine)** | Validação de perímetro configurável por empresa |
| ⚖ **LGPD Nativa** | Exclusão em cascata (Right to be Forgotten) + Auditoria completa |
| 📝 **Ponto Manual** | Fluxo de solicitação → aprovação admin para falhas biométricas |
| 🏢 **Multi-empresa** | Isolamento total de dados por `companyId` |

---

## 🏗 Arquitetura

```
conta-ponto/
├── 📦 backend/                 # API REST (Express 5 + Prisma + MySQL)
│   ├── src/
│   │   ├── config/             # Env, Database (Prisma Singleton)
│   │   ├── controllers/        # Camada de apresentação
│   │   ├── middlewares/        # Auth, Validação (Zod), Erros
│   │   ├── routes/             # Rotas versionadas (/api)
│   │   ├── services/           # Regras de negócio
│   │   │   ├── biometricService.js
│   │   │   ├── faceRecognitionService.js
│   │   │   ├── timeRecordService.js
│   │   │   ├── manualPunchService.js
│   │   │   └── ...
│   │   ├── utils/              # AppError, Crypto, Helpers
│   │   ├── validators/         # Schemas Zod
│   │   ├── app.js              # Express Factory
│   │   └── server.js           # Entry point (dev only)
│   ├── api/index.js            # 🚀 Serverless Entry (Vercel)
│   ├── prisma/schema.prisma    # Schema completo
│   └── vercel.json             # Config Vercel Backend
│
├── 🌐 frontend/                # SPA (React 18 + Vite + Tailwind)
│   ├── src/
│   │   ├── components/         # UI + BiometricVerification
│   │   ├── pages/              # ClockIn, Dashboard, Admin...
│   │   ├── services/           # API clients (biometric, timeRecord, manualPunch)
│   │   ├── context/            # AppContext (Auth, State)
│   │   ├── utils/              # faceDetection (face-api.js wrapper)
│   │   └── styles/
│   └── vercel.json             # Config Vercel Frontend (SPA)
│
└── DEPLOYMENT.md               # Guia completo de deploy
```

### Padrões Adotados

- **Service Layer** — Regras de negócio isoladas em `services/`
- **Repository Pattern** — Prisma encapsulado em `config/database.js` (Singleton)
- **Zod Validation** — Schemas em `validators/` + middleware `validate.js`
- **Error Handling** — `AppError` com status codes semânticos
- **Audit Trail** — `AuditLog` automático em operações sensíveis
- **ES Modules** — `type: module` em todo o backend

---

## 🚀 Quick Start

### Pré-requisitos

- Node.js 18+
- MySQL 8.0+ (ou MariaDB 10.5+)
- npm / pnpm / yarn

### Instalação Local

```bash
# 1. Clone o repositório
git clone https://github.com/seu-usuario/conta-ponto.git
cd conta-ponto

# 2. Backend
cd backend
cp .env.example .env
# Edite .env com suas credenciais
npm install
npm run db:generate
npm run db:migrate
npm run dev          # http://localhost:3333

# 3. Frontend (novo terminal)
cd ../frontend
cp .env.example .env.local
npm install
npm run dev          # http://localhost:5173
```

### Variáveis de Ambiente Essenciais

**Backend (`.env`)**
```env
DATABASE_URL="mysql://user:pass@localhost:3306/conta_ponto"
JWT_SECRET="sua-chave-super-secreta-min-32-chars"
FRONTEND_URL="http://localhost:5173"
BIOMETRIC_ENCRYPTION_KEY="chave-hex-64-chars-para-aes-256-gcm"
```

**Frontend (`.env.local`)**
```env
VITE_API_URL=http://localhost:3333/api
```

> 💡 **Gerar chaves seguras:**
> ```bash
> # JWT_SECRET / BIOMETRIC_ENCRYPTION_KEY
> node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
> ```

---

## 📚 API Reference

### Autenticação
| Método | Endpoint | Descrição |
|---|---|---|
| `POST` | `/api/auth/login` | Login usuário/empresa |
| `POST` | `/api/auth/register-company` | Registro nova empresa + admin |
| `GET` | `/api/auth/me` | Dados do usuário autenticado |

### Funcionários
| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/employees` | Listar funcionários da empresa |
| `POST` | `/api/employees` | Cadastrar funcionário |
| `GET` | `/api/employees/:id` | Detalhes do funcionário |
| `PUT` | `/api/employees/:id` | Atualizar funcionário |
| `PATCH` | `/api/employees/:id/status` | Alterar status (ATIVE/INACTIVE) |

### Registro de Ponto
| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/time-records/today` | Registros de hoje do usuário |
| `POST` | `/api/time-records` | Registrar ponto (com/sem biometria) |
| `GET` | `/api/time-records/report` | Relatório mensal (admin) |

### Biometria
| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/biometrics/status` | Status do perfil biométrico |
| `POST` | `/api/biometrics/enroll` | Cadastrar face (descritor + qualidade) |
| `POST` | `/api/biometrics/disable` | Desativar biometria (LGPD) |
| `POST` | `/api/biometrics/verify/initiate` | Iniciar verificação (gera desafio) |
| `POST` | `/api/biometrics/verify/complete` | Completar verificação (descritor + frames) |
| `GET` | `/api/biometrics/attempts` | Histórico de tentativas |

### Ponto Manual
| Método | Endpoint | Descrição |
|---|---|---|
| `POST` | `/api/manual-punches` | Solicitar ponto manual |
| `GET` | `/api/manual-punches/my-requests` | Minhas solicitações |
| `GET` | `/api/manual-punches/pending/count` | Contagem pendentes (admin) |
| `PATCH` | `/api/manual-punches/:id/approve` | Aprovar (admin) |
| `PATCH` | `/api/manual-punches/:id/reject` | Rejeitar (admin) |

### Empresa / Geolocalização
| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/company/geolocation` | Coordenadas + raio da empresa |
| `POST` | `/api/company/geolocation` | Atualizar geolocalização (admin) |
| `POST` | `/api/company/geolocation/validate` | Validar coordenadas do usuário |

### Health Check
| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/health` | Status da API + DB |

---

## 🔐 Segurança & Conformidade

### Criptografia Biométrica
```
Template Facial (Float32Array[128])
        │
        ▼
PBKDF2 (SHA-256, 100.000 iterações, salt 16 bytes)
        │
        ▼
Chave AES-256 (32 bytes) + IV (12 bytes)
        │
        ▼
AES-256-GCM → Ciphertext + AuthTag
        │
        ▼
Armazenado: { encryptedData, iv, authTag, salt, algorithm }
```

### LGPD — Art. 18 (Direitos do Titular)
- ✅ **Confirmação e Acesso** — `GET /api/biometrics/status`
- ✅ **Correção** — Re-enrollment via `POST /api/biometrics/enroll`
- ✅ **Anonimização/Bloqueio/Eliminação** — `POST /api/biometrics/disable`
  - Remove: `BiometricProfile` + `FaceVerificationAttempt` + `AuditLog` (cascata)
- ✅ **Portabilidade** — Exportação via `AuditLog`
- ✅ **Informação sobre compartilhamento** — Logs de auditoria rastreáveis

### Headers de Segurança (Helmet)
- `Content-Security-Policy`
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), geolocation=()`

---

## 🧪 Testes

```bash
# Backend
cd backend
npm test                    # Testes unitários (Node --test)
npm run db:studio          # Prisma Studio (visualizar dados)

# Frontend
cd frontend
npm run build              # Build de produção (valida TypeScript)
npm run preview            # Preview local do build
```

### Cobertura de Testes Backend
- ✅ `faceRecognitionService.test.js` — Criptografia, comparação, validação liveness
- ✅ `biometricService.test.js` — Enrollment, verificação, LGPD delete
- ✅ `timeRecordService.test.js` — Sequência de ponto, validações
- ✅ `workdayCalculationService.test.js` — Cálculos de jornada, horas extras

---

## ☁️ Deploy na Vercel

O projeto está configurado para **deploy como dois projetos independentes** a partir do mesmo repositório GitHub.

### 1. Backend (`conta-ponto-backend`)
- **Root Directory:** `backend/`
- **Framework:** Other
- **Build Command:** `npm run build`
- **Output Directory:** `.`
- **Serverless Function:** `api/index.js` (30s, 1024MB)

### 2. Frontend (`conta-ponto-frontend`)
- **Root Directory:** `frontend/`
- **Framework:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Rewrites:** SPA fallback para `index.html`

### Variáveis de Produção

| Projeto | Variáveis Obrigatórias |
|---|---|
| **Backend** | `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, `BIOMETRIC_ENCRYPTION_KEY` |
| **Frontend** | `VITE_API_URL` |

📖 **Guia completo:** [`DEPLOYMENT.md`](DEPLOYMENT.md) — Inclui checklist pré-deploy, troubleshooting, rollback, monitoramento.

---

## 📁 Schema do Banco (Resumo)

```prisma
// Principais modelos
User              // Conta de acesso (email, passwordHash, role)
Employee          // Dados profissionais (vinculado a User + Company)
Company           // Empresa (geolocalização, timezone, configurações)
WorkSchedule      // Jornada (entrada, saída, intervalos, tolerâncias)
TimeRecord        // Registros de ponto (tipo, origem, biometricData)
BiometricProfile  // Template criptografado + metadados
FaceVerificationAttempt  // Tentativas (desafio, frames, resultado, geo)
ManualPunchRequest     // Solicitações manuais (fluxo aprovação)
AuditLog          // Trilha de auditoria (ação, entidade, detalhes)
```

---

## 🛠 Stack Tecnológica

### Backend
| Tecnologia | Versão | Uso |
|---|---|---|
| Node.js | 18+ | Runtime |
| Express | 5.x | Framework Web |
| Prisma | 6.x | ORM + Migrations |
| MySQL | 8.0+ | Database |
| bcrypt | 6.x | Hash senhas (12 rounds) |
| jsonwebtoken | 9.x | JWT Auth |
| zod | 4.x | Validação schemas |
| helmet | 8.x | Security headers |
| cors | 2.x | CORS configurável |
| morgan | 1.x | Logging HTTP |

### Frontend
| Tecnologia | Versão | Uso |
|---|---|---|
| React | 18.x | UI Library |
| Vite | 5.x | Build Tool + Dev Server |
| TailwindCSS | 3.x | Utility-first CSS |
| face-api.js | 0.22.x | Face detection/recognition |
| React Router | 6.x | Roteamento SPA |
| jsPDF | 2.x | Geração de relatórios PDF |

### Deploy & Infra
| Ferramenta | Uso |
|---|---|
| Vercel | Serverless Functions + Static Hosting |
| GitHub Actions | CI/CD (opcional) |
| PlanetScale / Neon / Railway | MySQL Gerenciado |

---

## 📖 Documentação Adicional

- [`DEPLOYMENT.md`](DEPLOYMENT.md) — Guia completo de deploy Vercel
- [`backend/docs/biometric-module.md`](backend/docs/biometric-module.md) — Especificação técnica do módulo biométrico
- [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma) — Schema completo do banco

---

## 🤝 Contribuindo

```bash
# 1. Fork o projeto
# 2. Crie uma branch
git checkout -b feature/nova-funcionalidade

# 3. Commit suas mudanças
git commit -m 'feat: adiciona nova funcionalidade'

# 4. Push para a branch
git push origin feature/nova-funcionalidade

# 5. Abra um Pull Request
```

### Padrões de Commit (Conventional Commits)
- `feat:` — Nova funcionalidade
- `fix:` — Correção de bug
- `docs:` — Documentação
- `refactor:` — Refatoração
- `test:` — Testes
- `chore:` — Manutenção

---

## 📄 Licença

Este projeto está licenciado sob a **MIT License** — veja o arquivo [LICENSE](LICENSE) para detalhes.

---

## ⚖ Conformidade Legal

> **Importante:** Este sistema foi projetado para atender à **Lei 13.874/2019 (Liberdade Econômica)**, **Portaria 671/2021 (ME)** e **LGPD (Lei 13.709/2018)**. A responsabilidade pela configuração correta de jornadas, tolerâncias e regras de negócio cabe ao administrador da empresa. Consulte sempre um contador ou advogado trabalhista.

---

<div align="center">

**Desenvolvido com ❤️ para simplificar o controle de ponto no Brasil**

[Reportar Bug](https://github.com/seu-usuario/conta-ponto/issues) • [Solicitar Feature](https://github.com/seu-usuario/conta-ponto/issues) • [Documentação](DEPLOYMENT.md)

</div>