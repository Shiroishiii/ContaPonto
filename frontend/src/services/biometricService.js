import { post, get } from './api'

/**
 * Serviço de biometria para o frontend
 * Integra com a API de biometria do backend
 */

// Verificar status biométrico do funcionário
export const getBiometricStatus = (token, employeeId = null) => {
  const params = employeeId ? `?employeeId=${employeeId}` : ''
  return get(`/biometrics/status${params}`, token)
}

// Cadastrar biometria (enrollment)
export const enrollBiometric = (token, faceDescriptor, quality, deviceInfo) => {
  return post('/biometrics/enroll', { faceDescriptor, quality, deviceInfo }, token)
}

// Desativar biometria
export const disableBiometric = (token, reason, employeeId = null) => {
  const body = { reason }
  if (employeeId) body.employeeId = employeeId
  return post('/biometrics/disable', body, token)
}

// Iniciar verificação biométrica (gera desafio de vivacidade)
export const initiateBiometricVerification = (token, punchType, latitude, longitude) => {
  const body = { punchType }
  if (latitude !== undefined && longitude !== undefined) {
    body.latitude = latitude
    body.longitude = longitude
  }
  return post('/biometrics/verify/initiate', body, token)
}

// Completar verificação biométrica
export const completeBiometricVerification = (token, attemptId, challengeId, faceDescriptor, livenessResponse, latitude, longitude) => {
  const body = {
    attemptId,
    challengeId,
    faceDescriptor,
    livenessResponse
  }
  if (latitude !== undefined && longitude !== undefined) {
    body.latitude = latitude
    body.longitude = longitude
  }
  return post('/biometrics/verify/complete', body, token)
}

// Listar tentativas de verificação
export const listVerificationAttempts = (token, params = {}) => {
  const queryString = new URLSearchParams(Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value != null)
  )).toString()
  return get(`/biometrics/attempts?${queryString}`, token)
}

// Obter geolocalização da empresa (admin)
export const getCompanyGeolocation = (token) => {
  return get('/company/geolocation', token)
}

// Atualizar geolocalização da empresa (admin)
export const updateCompanyGeolocation = (token, latitude, longitude, radiusMeters) => {
  return post('/company/geolocation', { latitude, longitude, radiusMeters }, token)
}

// Validar localização do usuário
export const validateUserLocation = (token, latitude, longitude) => {
  return post('/company/geolocation/validate', { latitude, longitude }, token)
}

// Obter geolocalização do navegador
export const getGeolocation = () => {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocalização não suportada'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve(position),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  })
}

/**
 * Tipos de desafio de vivacidade
 */
export const LIVENESS_CHALLENGES = {
  BLINK: { type: 'BLINK', instruction: 'Pisque lentamente uma vez', icon: 'eye' },
  TURN_LEFT: { type: 'TURN_LEFT', instruction: 'Vire a cabeça para a esquerda', icon: 'rotate-left' },
  TURN_RIGHT: { type: 'TURN_RIGHT', instruction: 'Vire a cabeça para a direita', icon: 'rotate-right' },
  SMILE: { type: 'SMILE', instruction: 'Sorria naturalmente', icon: 'smile' },
  NOD: { type: 'NOD', instruction: 'Balance a cabeça para cima e para baixo', icon: 'arrow-up-down' }
}

/**
 * Mapear tipo de ponto para label
 */
export const PUNCH_TYPE_LABELS = {
  ENTRY: 'Entrada',
  BREAK_START: 'Início do intervalo',
  BREAK_END: 'Fim do intervalo',
  EXIT: 'Saída'
}

/**
 * Status de verificação biométrica
 */
export const VERIFICATION_STATUS = {
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  FAILED_LIVENESS: 'FAILED_LIVENESS',
  FAILED_MATCH: 'FAILED_MATCH',
  FAILED_GEOLOCATION: 'FAILED_GEOLOCATION',
  EXPIRED: 'EXPIRED'
}

/**
 * Obter label amigável do status
 */
export const getVerificationStatusLabel = (status) => {
  const labels = {
    PENDING: 'Aguardando',
    VERIFIED: 'Verificado',
    FAILED_LIVENESS: 'Falha na vivacidade',
    FAILED_MATCH: 'Rosto não reconhecido',
    FAILED_GEOLOCATION: 'Fora da localização permitida',
    EXPIRED: 'Expirado'
  }
  return labels[status] || status
}

/**
 * Obter cor do status
 */
export const getVerificationStatusColor = (status) => {
  const colors = {
    PENDING: 'var(--a)',
    VERIFIED: 'var(--g)',
    FAILED_LIVENESS: 'var(--r)',
    FAILED_MATCH: 'var(--r)',
    FAILED_GEOLOCATION: 'var(--r)',
    EXPIRED: 'var(--a)'
  }
  return colors[status] || 'var(--t)'
}