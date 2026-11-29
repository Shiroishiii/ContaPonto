import * as faceapi from 'face-api.js'

/**
 * Utilitários para detecção facial e extração de descritores
 * Usa face-api.js com modelo TinyFaceDetector para performance
 */

let modelsLoaded = false
let loadPromise = null

/**
 * Carregar modelos do face-api.js
 * Deve ser chamado uma vez na inicialização da aplicação
 */
export const loadFaceModels = async () => {
  if (modelsLoaded) return true
  if (loadPromise) return loadPromise

  loadPromise = (async () => {
    try {
      const MODEL_URL = '/models'

      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL)
      ])

      modelsLoaded = true
      console.log('[FaceDetection] Modelos carregados com sucesso')
      return true
    } catch (error) {
      console.error('[FaceDetection] Erro ao carregar modelos:', error)
      modelsLoaded = false
      loadPromise = null
      throw error
    }
  })()

  return loadPromise
}

/**
 * Verificar se os modelos estão carregados
 */
export const areModelsLoaded = () => modelsLoaded

/**
 * Extrair descritor facial de um elemento de vídeo
 * @param {HTMLVideoElement} videoElement - Elemento de vídeo com stream da câmera
 * @returns {Promise<Float32Array|null>} Descritor facial (128 dimensões) ou null se não detectado
 */
export const extractFaceDescriptor = async (videoElement) => {
  if (!modelsLoaded) {
    await loadFaceModels()
  }

  try {
    // Detectar face com landmarks e extrair descritor
    const detection = await faceapi
      .detectSingleFace(videoElement, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
      .withFaceLandmarks()
      .withFaceDescriptor()

    if (!detection) {
      console.warn('[FaceDetection] Nenhuma face detectada')
      return null
    }

    // Validar qualidade da detecção
    const landmarks = detection.landmarks
    const descriptor = detection.descriptor

    // Calcular métricas de qualidade
    const quality = calculateQualityMetrics(landmarks, videoElement)

    return {
      descriptor: Array.from(descriptor), // Converter Float32Array para array para JSON
      quality,
      landmarks: landmarks.positions.map(p => ({ x: p.x, y: p.y }))
    }
  } catch (error) {
    console.error('[FaceDetection] Erro ao extrair descritor:', error)
    throw error
  }
}

/**
 * Calcular métricas de qualidade da detecção facial
 */
const calculateQualityMetrics = (landmarks, videoElement) => {
  const positions = landmarks.positions

  // Posições dos olhos
  const leftEye = positions.slice(36, 42)
  const rightEye = positions.slice(42, 48)

  // Calcular centro dos olhos
  const leftEyeCenter = getCenter(leftEye)
  const rightEyeCenter = getCenter(rightEye)

  // Distância entre olhos (inter-pupilar)
  const eyeDistance = Math.hypot(
    rightEyeCenter.x - leftEyeCenter.x,
    rightEyeCenter.y - leftEyeCenter.y
  )

  // Tamanho da face baseado na distância dos olhos
  const faceSize = eyeDistance * 2.5 // Aproximação

  // Verificar se olhos estão abertos (usando altura dos olhos)
  const leftEyeHeight = Math.max(...leftEye.map(p => p.y)) - Math.min(...leftEye.map(p => p.y))
  const rightEyeHeight = Math.max(...rightEye.map(p => p.y)) - Math.min(...rightEye.map(p => p.y))
  const avgEyeHeight = (leftEyeHeight + rightEyeHeight) / 2
  const eyesOpen = avgEyeHeight > eyeDistance * 0.15 // Threshold aproximado

  // Pose (yaw, pitch, roll) baseado na posição dos olhos e nariz
  const noseTip = positions[30]
  const noseBridge = positions[27]
  const yaw = Math.atan2(rightEyeCenter.x - leftEyeCenter.x, rightEyeCenter.y - leftEyeCenter.y) * 180 / Math.PI
  const pitch = Math.atan2(noseTip.y - noseBridge.y, eyeDistance) * 180 / Math.PI

  // Calcular score de qualidade composto
  let score = 1.0

  // Penalizar se olhos muito fechados
  if (!eyesOpen) score *= 0.7

  // Penalizar pose extrema
  if (Math.abs(yaw) > 30) score *= 0.8
  if (Math.abs(pitch) > 30) score *= 0.8

  // Penalizar face muito pequena
  if (faceSize < 60) score *= 0.9

  // Confiança baseada no tamanho da face
  const confidence = Math.min(faceSize / 120, 1.0)

  // Iluminação aproximada (baseada no brilho médio - simplificado)
  const illumination = 0.8 // Placeholder - precisaria analisar pixels do vídeo

  // Nitidez (placeholder)
  const sharpness = 0.85 // Placeholder

  return {
    score: Math.round(score * 100) / 100,
    confidence: Math.round(confidence * 100) / 100,
    pose: {
      yaw: Math.round(yaw * 10) / 10,
      pitch: Math.round(pitch * 10) / 10,
      roll: 0 // Simplificado
    },
    illumination,
    sharpness,
    occlusion: false, // Placeholder
    eyesOpen,
    faceSize: Math.round(faceSize),
    eyeDistance: Math.round(eyeDistance)
  }
}

/**
 * Calcular centro de um array de pontos
 */
const getCenter = (points) => {
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 })
  return { x: sum.x / points.length, y: sum.y / points.length }
}

/**
 * Capturar frame do vídeo para análise de vivacidade
 * @param {HTMLVideoElement} videoElement
 * @returns {HTMLCanvasElement} Canvas com o frame capturado
 */
export const captureVideoFrame = (videoElement) => {
  const canvas = document.createElement('canvas')
  canvas.width = videoElement.videoWidth
  canvas.height = videoElement.videoHeight
  const ctx = canvas.getContext('2d')
  ctx.drawImage(videoElement, 0, 0)
  return canvas
}

/**
 * Converter canvas para base64
 */
export const canvasToBase64 = (canvas, type = 'image/jpeg', quality = 0.8) => {
  return canvas.toDataURL(type, quality)
}

/**
 * Validar resposta de vivacidade (lado cliente - validação básica)
 * A validação real é feita no backend
 */
export const validateLivenessResponse = (challengeType, frames) => {
  // Validação básica: verificar se temos frames suficientes
  if (!frames || frames.length === 0) {
    return { valid: false, reason: 'Nenhum frame capturado' }
  }

  // Verificar número mínimo de frames baseado no tipo de desafio
  const minFrames = {
    BLINK: 3,
    TURN_LEFT: 5,
    TURN_RIGHT: 5,
    SMILE: 3,
    NOD: 5
  }

  if (frames.length < (minFrames[challengeType] || 3)) {
    return { valid: false, reason: `Frames insuficientes para ${challengeType}` }
  }

  return { valid: true }
}

/**
 * Obter posição da face no vídeo (para overlay visual)
 */
export const getFacePosition = async (videoElement) => {
  if (!modelsLoaded) {
    await loadFaceModels()
  }

  const detection = await faceapi
    .detectSingleFace(videoElement, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
    .withFaceLandmarks()

  if (!detection) return null

  const { width, height } = detection.detection.box
  const { x, y } = detection.detection.box

  // Converter para coordenadas relativas ao vídeo
  const scaleX = videoElement.videoWidth / videoElement.width
  const scaleY = videoElement.videoHeight / videoElement.height

  return {
    x: x * scaleX,
    y: y * scaleY,
    width: width * scaleX,
    height: height * scaleY,
    landmarks: detection.landmarks.positions.map(p => ({
      x: p.x * scaleX,
      y: p.y * scaleY
    }))
  }
}

export default {
  loadFaceModels,
  areModelsLoaded,
  extractFaceDescriptor,
  captureVideoFrame,
  canvasToBase64,
  validateLivenessResponse,
  getFacePosition
}