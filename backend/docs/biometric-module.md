# Módulo Biométrico - Documentação da API

**Versão:** 1.0.0  
**Data:** 29/11/2026  
**Base URL:** `/api/biometrics`  
**Autenticação:** JWT Bearer Token

---

## Visão Geral

O módulo biométrico implementa uma arquitetura híbrida (frontend capture + backend validation) para reconhecimento facial no ContaPonto. Suporta:

- **Cadastro biométrico** com validação de qualidade e criptografia AES-256-GCM
- **Verificação com detecção de vivacidade** (challenge-response)
- **Validação de geolocalização** (fórmula de Haversine)
- **Integração com 4 tipos de ponto**: ENTRY, BREAK_START, BREAK_END, EXIT
- **Fluxo de revisão manual** para falhas biométricas
- **Conformidade LGPD** - exclusão em cascata de dados biométricos

---

## Configuração de Ambiente

```env
# Biometric Configuration
FACE_SIMILARITY_THRESHOLD=0.85           # Threshold para match facial (0-1)
FACE_MIN_ENROLLMENT_QUALITY=0.7          # Qualidade mínima para cadastro (0-1)
FACE_LIVENESS_TIMEOUT_MINUTES=5          # Tempo de expiração do desafio
FACE_MAX_VERIFICATION_ATTEMPTS=3         # Máximo de tentativas antes de bloqueio
BIOMETRIC_ENCRYPTION_KEY=your-secure-key # Chave AES-256 (32 bytes em produção!)
```

---

## Modelos de Dados

### BiometricProfile
```typescript
{
  id: string                    // UUID
  employeeId: string            // FK para Employee
  encryptedTemplate: string     // Template criptografado (base64)
  status: BiometricStatus       // ACTIVE | DISABLED | PENDING_REVIEW
  qualityScore: float           // Score de qualidade (0-1)
  enrolledAt: DateTime
  lastVerifiedAt: DateTime?
  disabledAt: DateTime?
  disableReason: string?
  companyId: string             // Isolamento multi-empresa
}
```

### FaceVerificationAttempt
```typescript
{
  id: string
  employeeId: string
  punchType: PunchType          // ENTRY | BREAK_START | BREAK_END | EXIT
  challengeId: string
  challengeType: LivenessChallengeType  // BLINK | TURN_LEFT | TURN_RIGHT | SMILE | NOD
  status: VerificationStatus    // PENDING | VERIFIED | FAILED_LIVENESS | FAILED_MATCH | FAILED_GEOLOCATION | EXPIRED
  similarityScore: float?       // Score de similaridade (0-1)
  livenessPassed: boolean?
  geolocationValid: boolean?
  userLatitude: float?
  userLongitude: float?
  companyLatitude: float?
  companyLongitude: float?
  distanceMeters: int?
  errorReason: string?
  deviceInfo: Json?
  ipAddress: string?
  createdAt: DateTime
  completedAt: DateTime?
  expiresAt: DateTime           // 5 min após criação
}
```

### ManualPunchRequest
```typescript
{
  id: string
  employeeId: string
  requestedPunchType: PunchType
  reason: ManualPunchReason     // BIOMETRIC_FAILED | DEVICE_UNAVAILABLE | NETWORK_ISSUE | OTHER
  failureDetails: string?
  requestedAt: DateTime
  requestedLocation: Json?      // { latitude, longitude, accuracy }
  status: ManualPunchStatus     // PENDING | APPROVED | REJECTED
  reviewedBy: string?           // FK para User (admin)
  reviewedAt: DateTime?
  reviewerNote: string?
  createdTimeRecordId: string?  // FK para TimeRecord criado após aprovação
}
```

---

## Enums

### BiometricStatus
- `ACTIVE` - Perfil ativo e pronto para verificação
- `DISABLED` - Desativado (pelo admin ou funcionário)
- `PENDING_REVIEW` - Aguardando revisão manual

### VerificationStatus
- `PENDING` - Aguardando conclusão
- `VERIFIED` - Verificação bem-sucedida
- `FAILED_LIVENESS` - Falha na detecção de vivacidade
- `FAILED_MATCH` - Face não corresponde ao template
- `FAILED_GEOLOCATION` - Fora do raio permitido
- `EXPIRED` - Tentativa expirou (5 min)

### LivenessChallengeType
- `BLINK` - Pisque lentamente uma vez
- `TURN_LEFT` - Vire a cabeça para a esquerda
- `TURN_RIGHT` - Vire a cabeça para a direita
- `SMILE` - Sorria naturalmente
- `NOD` - Balance a cabeça para cima/baixo

### ManualPunchReason
- `BIOMETRIC_FAILED` - Falha na verificação biométrica
- `DEVICE_UNAVAILABLE` - Dispositivo sem câmera/biometria
- `NETWORK_ISSUE` - Problema de conectividade
- `OTHER` - Outro motivo

### ManualPunchStatus
- `PENDING` - Aguardando revisão do admin
- `APPROVED` - Aprovado (registro de ponto criado)
- `REJECTED` - Rejeitado

### PunchType
- `ENTRY` - Entrada
- `BREAK_START` - Início do intervalo
- `BREAK_END` - Fim do intervalo
- `EXIT` - Saída

---

## Endpoints

### 1. Cadastrar Biometria
**POST** `/api/biometrics/enroll`  
**Permissão:** EMPLOYEE (próprio perfil)  

**Request Body:**
```json
{
  "faceDescriptor": [128 floats],    // Array Float32Array do face-api.js
  "quality": {
    "score": 0.85,                   // 0-1
    "confidence": 0.9,               // 0-1
    "pose": { "yaw": 5, "pitch": 2, "roll": 1 },
    "illumination": 0.8,             // 0-1
    "sharpness": 0.9,                // 0-1
    "occlusion": false,
    "eyesOpen": true
  },
  "deviceInfo": {
    "userAgent": "Mozilla/5.0...",
    "platform": "Linux x86_64",
    "screenResolution": "1920x1080"
  }
}
```

**Response 201:**
```json
{
  "success": true,
  "data": {
    "profileId": "uuid",
    "qualityScore": 0.87,
    "enrolledAt": "2026-11-29T10:30:00.000Z",
    "message": "Biometria cadastrada com sucesso"
  }
}
```

**Erros:**
- `400` - Dados inválidos (descriptor ≠ 128, quality fora de range)
- `409` - Biometria já cadastrada (use DELETE primeiro)
- `403` - Funcionário não pertence à empresa do usuário

---

### 2. Consultar Status Biométrico
**GET** `/api/biometrics/status?employeeId=`  
**Permissão:** ADMIN (qualquer), EMPLOYEE (próprio)  

**Query Params:**
- `employeeId` (opcional para EMPLOYEE, obrigatório para ADMIN)

**Response 200:**
```json
{
  "success": true,
  "data": {
    "hasBiometric": true,
    "status": "ACTIVE",
    "qualityScore": 0.87,
    "enrolledAt": "2026-11-29T10:30:00.000Z",
    "lastVerifiedAt": "2026-11-29T08:00:00.000Z",
    "disabledAt": null,
    "disableReason": null
  }
}
```

---

### 3. Desativar Biometria
**POST** `/api/biometrics/disable`  
**Permissão:** EMPLOYEE (próprio), ADMIN (qualquer)  

**Request Body:**
```json
{
  "employeeId": "uuid",              // Obrigatório para ADMIN
  "reason": "Motivo da desativação"  // 10-500 caracteres
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "profileId": "uuid",
    "status": "DISABLED",
    "disabledAt": "2026-11-29T10:30:00.000Z",
    "message": "Biometria desativada com sucesso"
  }
}
```

---

### 4. Excluir Biometria (LGPD)
**DELETE** `/api/biometrics/profile?employeeId=`  
**Permissão:** ADMIN only  

**Query Params:**
- `employeeId` (obrigatório)

**Response 200:**
```json
{
  "success": true,
  "data": {
    "deletedProfile": true,
    "deletedAttempts": 5,
    "message": "Dados biométricos excluídos permanentemente (LGPD)"
  }
}
```

**Nota:** Remove em cascata: BiometricProfile + FaceVerificationAttempts

---

### 5. Iniciar Verificação (Gerar Desafio)
**POST** `/api/biometrics/verify/initiate`  
**Permissão:** EMPLOYEE  

**Request Body:**
```json
{
  "punchType": "ENTRY",              // ENTRY | BREAK_START | BREAK_END | EXIT
  "latitude": -23.5505,              // Opcional: geolocalização atual
  "longitude": -46.6333
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "attemptId": "uuid",
    "challenge": {
      "challengeId": "hex-string-64",
      "type": "BLINK",
      "instruction": "Pisque lentamente uma vez",
      "expiresAt": "2026-11-29T10:35:00.000Z"
    },
    "punchType": "ENTRY",
    "requiresGeolocation": true,
    "companyGeolocation": {
      "latitude": -23.5505,
      "longitude": -46.6333,
      "radiusMeters": 100
    }
  }
}
```

**Erros:**
- `400` - Tipo de ponto inválido
- `404` - Perfil biométrico não encontrado ou inativo
- `409` - Tentativa anterior ainda pendente (não expirada)
- `423` - Biometria desativada

---

### 6. Completar Verificação
**POST** `/api/biometrics/verify/complete`  
**Permissão:** EMPLOYEE  

**Request Body:**
```json
{
  "attemptId": "uuid",               // ID da tentativa (do initiate)
  "challengeId": "hex-string-64",    // ID do desafio (do initiate)
  "faceDescriptor": [128 floats],    // Novo descriptor capturado
  "livenessResponse": {              // Resposta ao desafio
    "type": "BLINK",
    "data": { /* frames, landmarks, etc */ }
  },
  "latitude": -23.5505,              // Opcional: geolocalização
  "longitude": -46.6333
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "attemptId": "uuid",
    "status": "VERIFIED",
    "similarityScore": 0.92,
    "livenessPassed": true,
    "geolocationValid": true,
    "distanceMeters": 15,
    "verifiedAt": "2026-11-29T10:31:00.000Z",
    "message": "Verificação biométrica concluída com sucesso"
  }
}
```

**Possíveis Status de Falha:**
- `FAILED_LIVENESS` - Vivacidade não confirmada
- `FAILED_MATCH` - Similaridade abaixo do threshold (0.85)
- `FAILED_GEOLOCATION` - Fora do raio da empresa
- `EXPIRED` - Tentativa expirou (5 min)

---

### 7. Listar Tentativas de Verificação
**GET** `/api/biometrics/attempts`  
**Permissão:** ADMIN (empresa), EMPLOYEE (próprias)  

**Query Params:**
- `employeeId` (opcional para ADMIN)
- `status` (PENDING | VERIFIED | FAILED_LIVENESS | FAILED_MATCH | FAILED_GEOLOCATION | EXPIRED)
- `punchType` (ENTRY | BREAK_START | BREAK_END | EXIT)
- `dateFrom` (ISO 8601)
- `dateTo` (ISO 8601)
- `page` (default: 1)
- `limit` (default: 20, max: 100)

**Response 200:**
```json
{
  "success": true,
  "data": {
    "attempts": [
      {
        "id": "uuid",
        "employeeId": "uuid",
        "employeeName": "João Silva",
        "punchType": "ENTRY",
        "status": "VERIFIED",
        "similarityScore": 0.92,
        "livenessPassed": true,
        "geolocationValid": true,
        "distanceMeters": 15,
        "createdAt": "2026-11-29T08:00:00.000Z",
        "completedAt": "2026-11-29T08:00:30.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 45,
      "totalPages": 3
    }
  }
}
```

---

## Fluxo de Integração com Registro de Ponto

### Pré-requisito
Funcionário deve ter biometria **ATIVA** para usar verificação facial.

### Fluxo Completo

```
1. Frontend: Detecta que funcionário tem biometria ativa
   ↓
2. POST /api/biometrics/verify/initiate { punchType: "ENTRY" }
   → Retorna: attemptId, challenge, companyGeolocation
   ↓
3. Frontend: Mostra instrução de vivacidade, captura vídeo/frames
   ↓
4. POST /api/biometrics/verify/complete {
       attemptId,
       challengeId,
       faceDescriptor,
       livenessResponse,
       latitude, longitude
     }
   → Retorna: status (VERIFIED/FAILED_*), similarityScore
   ↓
5a. Se VERIFIED:
    POST /api/time-records {
      type: "ENTRY",
      biometricData: { verificationAttemptId: "attemptId" }
    }
   → Registro criado com source: "BIOMETRIC"
   
5b. Se FALHOU:
    Frontend oferece: "Solicitar ponto manual"
    POST /api/manual-punches/request {
      requestedPunchType: "ENTRY",
      reason: "BIOMETRIC_FAILED",
      failureDetails: "Similaridade 0.72 abaixo do threshold 0.85"
    }
    → Admin revisa em /api/manual-punches
```

### Validações no Registro de Ponto
- `verificationAttemptId` deve existir e pertencer ao funcionário
- Status deve ser `VERIFIED`
- Tentativa não deve ter expirado (5 min)
- `punchType` da tentativa deve corresponder ao registro

---

## Endpoints de Ponto Manual (Falha Biométrica)

### Solicitar Ponto Manual
**POST** `/api/manual-punches/request`  
**Permissão:** EMPLOYEE  

**Request Body:**
```json
{
  "requestedPunchType": "ENTRY",
  "reason": "BIOMETRIC_FAILED",
  "failureDetails": "Similaridade 0.72 abaixo do threshold 0.85",
  "requestedLocation": {
    "latitude": -23.5505,
    "longitude": -46.6333,
    "accuracy": 10
  }
}
```

---

### Listar Solicitações (Admin)
**GET** `/api/manual-punches`  
**Permissão:** ADMIN  

**Query Params:**
- `status` (PENDING | APPROVED | REJECTED)
- `employeeId`
- `page`, `limit`

---

### Contar Pendentes (Admin)
**GET** `/api/manual-punches/pending-count`

---

### Detalhar Solicitação
**GET** `/api/manual-punches/:id`  
**Permissão:** ADMIN, EMPLOYEE (própria)

---

### Revisar Solicitação (Admin)
**POST** `/api/manual-punches/:id/review`  
**Permissão:** ADMIN  

**Request Body:**
```json
{
  "action": "APPROVE",              // APPROVE | REJECT
  "reviewerNote": "Aprovado - funcionário sem câmera"
}
```

**Se APPROVE:** Cria TimeRecord automaticamente com source: "MANUAL"

---

## Endpoints de Geolocalização da Empresa

### Consultar Configuração (Admin)
**GET** `/api/company/geolocation`  
**Permissão:** ADMIN  

**Response 200:**
```json
{
  "success": true,
  "data": {
    "latitude": -23.5505,
    "longitude": -46.6333,
    "radiusMeters": 100,
    "updatedAt": "2026-11-29T10:00:00.000Z",
    "updatedBy": "admin-user-id"
  }
}
```

---

### Atualizar Configuração (Admin)
**PUT** `/api/company/geolocation`  
**Permissão:** ADMIN  

**Request Body:**
```json
{
  "latitude": -23.5505,
  "longitude": -46.6333,
  "radiusMeters": 150
}
```

**Validações:**
- Latitude: -90 a 90
- Longitude: -180 a 180
- Raio: 10 a 5000 metros
- Lat/Long devem ser fornecidas juntas

---

### Validar Localização (Employee)
**POST** `/api/company/geolocation/validate`  
**Permissão:** EMPLOYEE  

**Request Body:**
```json
{
  "latitude": -23.5505,
  "longitude": -46.6333
}
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "valid": true,
    "distance": 15,
    "maxDistance": 100,
    "reason": "WITHIN_RADIUS",
    "message": "Localização válida (15m da empresa, raio permitido: 100m)"
  }
}
```

---

## Códigos de Erro Comuns

| Código | Descrição |
|--------|-----------|
| `BIOMETRIC_NOT_ENROLLED` | Funcionário não tem biometria cadastrada |
| `BIOMETRIC_DISABLED` | Biometria desativada |
| `BIOMETRIC_PENDING_REVIEW` | Aguardando revisão |
| `VERIFICATION_ATTEMPT_EXPIRED` | Tentativa expirou (5 min) |
| `VERIFICATION_ATTEMPT_PENDING` | Tentativa anterior ainda pendente |
| `INVALID_CHALLENGE` | Challenge ID inválido ou expirado |
| `LIVENESS_FAILED` | Detecção de vivacidade falhou |
| `FACE_MATCH_FAILED` | Similaridade abaixo do threshold |
| `GEOLOCATION_OUTSIDE_RADIUS` | Fora do raio da empresa |
| `MISSING_GEOLOCATION` | Coordenadas não fornecidas |
| `COMPANY_GEOLOCATION_NOT_SET` | Empresa não configurou geolocalização |

---

## Auditoria

Todas as operações sensíveis são registradas em `AuditLog`:

| Ação | Entidade | Detalhes |
|------|----------|----------|
| `BIOMETRIC_ENROLL` | BiometricProfile | employeeId, qualityScore |
| `BIOMETRIC_DISABLE` | BiometricProfile | employeeId, reason, byAdmin |
| `BIOMETRIC_DELETE` | BiometricProfile | employeeId, attemptsDeleted (LGPD) |
| `BIOMETRIC_VERIFY_INITIATE` | FaceVerificationAttempt | employeeId, punchType, challengeId |
| `BIOMETRIC_VERIFY_COMPLETE` | FaceVerificationAttempt | employeeId, status, similarityScore |
| `MANUAL_PUNCH_REQUEST` | ManualPunchRequest | employeeId, punchType, reason |
| `MANUAL_PUNCH_REVIEW` | ManualPunchRequest | requestId, action, reviewerId, note |
| `COMPANY_GEOLOCATION_UPDATE` | Company | latitude, longitude, radiusMeters |

---

## Testes

Executar testes:
```bash
cd backend
npm test
```

**Cobertura:** 87 testes passando
- Validadores (Zod schemas): 29 testes
- FaceRecognitionService: 16 testes  
- Cenários de integração: 13 testes
- Edge cases e error handling: 15 testes
- Testes existentes (auth, employee, schedule): 14 testes

---

## Segurança

1. **Criptografia:** Templates biométricos criptografados com AES-256-GCM
2. **Chave:** Derivada via scrypt com salt fixo (em produção: KMS/HSM)
3. **Isolamento:** Todos os dados filtrados por `companyId`
4. **Expiração:** Desafios de vivacidade expiram em 5 min
5. **Rate Limit:** Máx 3 tentativas falhas antes de exigir revisão manual
6. **LGPD:** Exclusão em cascata (perfil + tentativas)
7. **Auditoria:** Log completo de todas operações sensíveis

---

## Frontend Integration Guide

### 1. Verificar Status Biométrico
```javascript
const status = await api.get('/biometrics/status');
// status.data.hasBiometric, status.data.status
```

### 2. Cadastro (Enrollment)
```javascript
// Capturar descriptor via face-api.js
const descriptor = await faceapi.computeFaceDescriptor(video);
// Validar qualidade
const quality = await validateQuality(video);
// Enviar
await api.post('/biometrics/enroll', { faceDescriptor: Array.from(descriptor), quality });
```

### 3. Verificação (Punch)
```javascript
// Iniciar
const { data } = await api.post('/biometrics/verify/initiate', { punchType: 'ENTRY' });
// Mostrar instrução: data.challenge.instruction
// Capturar vídeo + descriptor
const { data: result } = await api.post('/biometrics/verify/complete', {
  attemptId: data.attemptId,
  challengeId: data.challenge.challengeId,
  faceDescriptor: Array.from(newDescriptor),
  livenessResponse: { type: data.challenge.type, data: videoFrames },
  latitude: userLat,
  longitude: userLon
});

if (result.data.status === 'VERIFIED') {
  // Registrar ponto com biometria
  await api.post('/time-records', {
    type: 'ENTRY',
    biometricData: { verificationAttemptId: data.attemptId }
  });
} else {
  // Oferecer ponto manual
  await api.post('/manual-punches/request', {
    requestedPunchType: 'ENTRY',
    reason: 'BIOMETRIC_FAILED',
    failureDetails: result.data.errorReason
  });
}
```

---

## Changelog

| Versão | Data | Alterações |
|--------|------|------------|
| 1.0.0 | 29/11/2026 | Implementação inicial completa |