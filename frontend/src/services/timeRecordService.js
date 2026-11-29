import { get, post } from './api'
export const getToday = (token) => get('/time-records/today', token)
export const createTimeRecord = (type, token, biometricData = null) => {
  const body = { type }
  if (biometricData) body.biometricData = biometricData
  return post('/time-records', body, token)
}
