import { post, get } from './api'

/**
 * Serviço de ponto manual para o frontend
 * Permite solicitar registro manual quando biometria falha
 */

// Criar solicitação de ponto manual
export const createManualPunchRequest = (token, punchType, reason, latitude, longitude) => {
  return post('/manual-punches', { punchType, reason, latitude, longitude }, token)
}

// Listar solicitações do usuário
export const listMyManualPunchRequests = (token, params = {}) => {
  const queryString = new URLSearchParams(Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== '' && value != null)
  )).toString()
  return get(`/manual-punches/my-requests?${queryString}`, token)
}

// Obter detalhes de uma solicitação
export const getManualPunchRequest = (token, id) => {
  return get(`/manual-punches/${id}`, token)
}

// Obter contagem de solicitações pendentes (admin)
export const getPendingManualPunchCount = (token) => {
  return get('/manual-punches/pending/count', token)
}