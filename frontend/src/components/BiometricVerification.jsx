import { useEffect, useRef, useState, useCallback } from 'react'
import * as faceapi from 'face-api.js'
import { loadFaceModels, extractFaceDescriptor, captureVideoFrame, canvasToBase64, validateLivenessResponse } from '../utils/faceDetection'
import { completeBiometricVerification, getGeolocation } from '../services/biometricService'
import { createManualPunchRequest } from '../services/manualPunchService'
import { Icon, Badge } from './ui'

const CHALLENGE_LABELS = {
  BLINK: { label: 'Pisque lentamente', icon: 'eye', instruction: 'Pisque uma vez de forma natural e devagar' },
  TURN_LEFT: { label: 'Vire à esquerda', icon: 'rotate-left', instruction: 'Vire a cabeça para a esquerda e volte ao centro' },
  TURN_RIGHT: { label: 'Vire à direita', icon: 'rotate-right', instruction: 'Vire a cabeça para a direita e volte ao centro' },
  SMILE: { label: 'Sorria', icon: 'smile', instruction: 'Sorria naturalmente mostrando os dentes' },
  NOD: { label: 'Balance a cabeça', icon: 'arrow-up-down', instruction: 'Balance a cabeça para cima e para baixo lentamente' }
}

export function BiometricVerification({ attemptId, challenge, punchType, onSuccess, onError, onCancel, onManualRequest, token }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [status, setStatus] = useState('loading') // loading, ready, capturing, processing, success, error
  const [error, setError] = useState('')
  const [countdown, setCountdown] = useState(3)
  const [faceDetected, setFaceDetected] = useState(false)
  const [frames, setFrames] = useState([])
  const [capturing, setCapturing] = useState(false)
  const [modelsLoaded, setModelsLoaded] = useState(false)
  const countdownRef = useRef(null)
  const detectionIntervalRef = useRef(null)
  const frameCaptureIntervalRef = useRef(null)

  // Carregar modelos ao montar
  useEffect(() => {
    const initModels = async () => {
      try {
        await loadFaceModels()
        setModelsLoaded(true)
        startDetection()
      } catch (err) {
        setError('Erro ao carregar modelos de detecção facial')
        setStatus('error')
      }
    }
    initModels()

    return () => {
      stopDetection()
      if (countdownRef.current) clearTimeout(countdownRef.current)
      if (videoRef.current?.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(t => t.stop())
      }
    }
  }, [])

  // Iniciar detecção facial contínua
  const startDetection = async () => {
    if (!modelsLoaded || !videoRef.current) return

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
      })
      videoRef.current.srcObject = stream
      videoRef.current.play()

      // Aguardar vídeo carregar
      await new Promise(resolve => {
        videoRef.current.onloadeddata = resolve
      })

      // Iniciar contagem regressiva
      startCountdown()

      // Loop de detecção
      detectionIntervalRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState !== 4) return

        try {
          const detection = await faceapi
            .detectSingleFace(videoRef.current, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
            .withFaceLandmarks()

          setFaceDetected(!!detection)

          // Desenhar overlay no canvas
          drawOverlay(detection)

        } catch (err) {
          console.error('Detection error:', err)
        }
      }, 100)

    } catch (err) {
      setError('Não foi possível acessar a câmera. Verifique as permissões.')
      setStatus('error')
    }
  }

  const stopDetection = () => {
    if (detectionIntervalRef.current) clearInterval(detectionIntervalRef.current)
    if (frameCaptureIntervalRef.current) clearInterval(frameCaptureIntervalRef.current)
    if (videoRef.current?.srcObject) {
      videoRef.current.srcObject.getTracks().forEach(t => t.stop())
      videoRef.current.srcObject = null
    }
  }

  const startCountdown = () => {
    let count = 3
    setCountdown(count)
    const tick = () => {
      count--
      if (count > 0) {
        setCountdown(count)
        countdownRef.current = setTimeout(tick, 1000)
      } else {
        setCountdown(0)
        setStatus('capturing')
        startFrameCapture()
      }
    }
    countdownRef.current = setTimeout(tick, 1000)
  }

  const startFrameCapture = () => {
    setCapturing(true)
    setFrames([])

    // Capturar frames a cada 200ms durante o desafio
    const captureFrame = () => {
      if (videoRef.current && videoRef.current.readyState === 4) {
        const canvas = captureVideoFrame(videoRef.current)
        const base64 = canvasToBase64(canvas, 'image/jpeg', 0.7)
        setFrames(prev => [...prev, base64])
      }
    }

    // Captura inicial
    captureFrame()
    frameCaptureIntervalRef.current = setInterval(captureFrame, 200)

    // Parar após tempo estimado baseado no desafio
    const duration = getChallengeDuration(challenge.type)
    setTimeout(() => {
      stopFrameCapture()
      processVerification()
    }, duration)
  }

  const stopFrameCapture = () => {
    if (frameCaptureIntervalRef.current) clearInterval(frameCaptureIntervalRef.current)
    setCapturing(false)
  }

  const getChallengeDuration = (type) => {
    const durations = {
      BLINK: 3000,
      TURN_LEFT: 5000,
      TURN_RIGHT: 5000,
      SMILE: 3000,
      NOD: 5000
    }
    return durations[type] || 3000
  }

  const drawOverlay = (detection) => {
    if (!canvasRef.current || !videoRef.current) return

    const canvas = canvasRef.current
    const video = videoRef.current
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')

    // Limpar canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    if (detection) {
      const { box } = detection.detection
      const scaleX = canvas.width / video.width
      const scaleY = canvas.height / video.height

      // Desenhar retângulo da face
      ctx.strokeStyle = '#10b981'
      ctx.lineWidth = 3
      ctx.strokeRect(box.x * scaleX, box.y * scaleY, box.width * scaleX, box.height * scaleY)

      // Desenhar landmarks
      const landmarks = detection.landmarks.positions
      ctx.fillStyle = '#10b981'
      landmarks.forEach(point => {
        ctx.beginPath()
        ctx.arc(point.x * scaleX, point.y * scaleY, 2, 0, 2 * Math.PI)
        ctx.fill()
      })

      // Desenhar conexões dos olhos
      drawEyeConnections(ctx, landmarks, scaleX, scaleY)
    }
  }

  const drawEyeConnections = (ctx, landmarks, scaleX, scaleY) => {
    const leftEye = landmarks.slice(36, 42)
    const rightEye = landmarks.slice(42, 48)

    ctx.strokeStyle = '#10b981'
    ctx.lineWidth = 2

    // Olho esquerdo
    ctx.beginPath()
    leftEye.forEach((point, i) => {
      if (i === 0) ctx.moveTo(point.x * scaleX, point.y * scaleY)
      else ctx.lineTo(point.x * scaleX, point.y * scaleY)
    })
    ctx.closePath()
    ctx.stroke()

    // Olho direito
    ctx.beginPath()
    rightEye.forEach((point, i) => {
      if (i === 0) ctx.moveTo(point.x * scaleX, point.y * scaleY)
      else ctx.lineTo(point.x * scaleX, point.y * scaleY)
    })
    ctx.closePath()
    ctx.stroke()
  }

  const processVerification = async () => {
    setStatus('processing')
    stopDetection()

    try {
      // Extrair descritor facial do último frame com face detectada
      const descriptorResult = await extractFaceDescriptor(videoRef.current)

      if (!descriptorResult) {
        throw new Error('Não foi possível detectar seu rosto. Tente novamente.')
      }

      // Validar resposta de vivacidade
      const validation = validateLivenessResponse(challenge.type, frames)
      if (!validation.valid) {
        throw new Error(validation.reason)
      }

      // Obter geolocalização
      let latitude, longitude
      try {
        const position = await getGeolocation()
        latitude = position.coords.latitude
        longitude = position.coords.longitude
      } catch (geoError) {
        console.warn('Geolocation not available:', geoError)
      }

      // Completar verificação no backend
      const result = await completeBiometricVerification(
        token,
        attemptId,
        challenge.id,
        descriptorResult.descriptor,
        frames,
        latitude,
        longitude
      )

      if (result.status === 'VERIFIED') {
        setStatus('success')
        onSuccess(result)
      } else {
        throw new Error(getErrorMessage(result.status))
      }

    } catch (err) {
      setError(err.message)
      setStatus('error')
      onError(err.message)
    }
  }

  const getErrorMessage = (status) => {
    const messages = {
      FAILED_LIVENESS: 'A verificação de vivacidade falhou. Certifique-se de seguir a instrução corretamente.',
      FAILED_MATCH: 'Rosto não reconhecido. Tente novamente ou solicite ponto manual.',
      FAILED_GEOLOCATION: 'Você está fora da área permitida para registro.',
      EXPIRED: 'O desafio expirou. Tente novamente.',
      VERIFICATION_FAILED: 'Falha na verificação. Tente novamente.'
    }
    return messages[status] || 'Erro desconhecido. Tente novamente.'
  }

  const handleRetry = () => {
    setError('')
    setStatus('loading')
    setFrames([])
    setFaceDetected(false)
    startDetection()
  }

  const handleManualRequest = () => {
    onManualRequest()
  }

  const challengeInfo = CHALLENGE_LABELS[challenge.type] || { label: challenge.type, icon: 'help', instruction: 'Siga as instruções na tela' }

  // Renderizar estados
  if (status === 'loading') {
    return (
      <div className="biometric-modal" style={styles.modal}>
        <div style={styles.content}>
          <div style={styles.spinner} />
          <div style={styles.loadingText}>Carregando detecção facial...</div>
        </div>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="biometric-modal" style={styles.modal}>
        <div style={styles.content}>
          <div style={styles.errorIcon}>
            <Icon n="alert-circle" style={{ width: 48, height: 48, color: 'var(--r)' }} />
          </div>
          <div style={styles.errorTitle}>Verificação falhou</div>
          <div style={styles.errorMessage}>{error}</div>
          <div style={styles.buttonGroup}>
            <button className="bt" style={styles.retryButton} onClick={handleRetry}>
              <Icon n="refresh-cw" /> Tentar novamente
            </button>
            <button className="bt" style={styles.manualButton} onClick={handleManualRequest}>
              <Icon n="user-plus" /> Ponto manual
            </button>
            <button className="bt" style={styles.cancelButton} onClick={onCancel}>
              <Icon n="x" /> Cancelar
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (status === 'success') {
    return (
      <div className="biometric-modal" style={styles.modal}>
        <div style={styles.content}>
          <div style={styles.successIcon}>
            <Icon n="check-circle" style={{ width: 64, height: 64, color: 'var(--g)' }} />
          </div>
          <div style={styles.successTitle}>Verificação concluída!</div>
          <div style={styles.successMessage}>Sua identidade foi confirmada com sucesso.</div>
        </div>
      </div>
    )
  }

  return (
    <div className="biometric-modal" style={styles.modal}>
      <div style={styles.content}>
        {/* Header com tipo de desafio */}
        <div style={styles.challengeHeader}>
          <Badge t={challengeInfo.label} tone="a" style={{ marginBottom: 12 }} />
          <div style={styles.challengeInstruction}>{challengeInfo.instruction}</div>
        </div>

        {/* Área de vídeo com overlay */}
        <div style={styles.videoContainer}>
          <video
            ref={videoRef}
            autoPlay
            muted
            playsInline
            style={styles.video}
          />
          <canvas
            ref={canvasRef}
            style={styles.canvas}
          />

          {/* Contagem regressiva */}
          {countdown > 0 && (
            <div style={styles.countdownOverlay}>
              <div style={styles.countdownNumber}>{countdown}</div>
            </div>
          )}

          {/* Indicador de captura */}
          {status === 'capturing' && (
            <div style={styles.capturingIndicator}>
              <div style={styles.recordingDot} />
              <span>Capturando... {Math.round((frames.length / (getChallengeDuration(challenge.type) / 200)) * 100)}%</span>
            </div>
          )}

          {/* Indicador de face detectada */}
          {faceDetected && status !== 'capturing' && (
            <div style={styles.faceDetectedBadge}>
              <Icon n="check" style={{ width: 16, height: 16 }} />
              Rosto detectado
            </div>
          )}

          {!faceDetected && status !== 'capturing' && countdown === 0 && (
            <div style={styles.noFaceWarning}>
              <Icon n="alert-triangle" style={{ width: 20, height: 20 }} />
              Posicione seu rosto no quadro
            </div>
          )}
        </div>

        {/* Status de processamento */}
        {status === 'processing' && (
          <div style={styles.processingOverlay}>
            <div style={styles.spinner} />
            <div>Processando verificação...</div>
          </div>
        )}

        {/* Botão de cancelar */}
        <button style={styles.cancelButton} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  )
}

const styles = {
  modal: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0, 0, 0, 0.9)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: 20
  },
  content: {
    background: 'var(--c)',
    borderRadius: 16,
    padding: 24,
    maxWidth: 480,
    width: '100%',
    maxHeight: '90vh',
    overflow: 'auto',
    position: 'relative'
  },
  spinner: {
    width: 40,
    height: 40,
    border: '3px solid var(--b)',
    borderTopColor: 'var(--a)',
    borderRadius: '50%',
    animation: 'spin 1s linear infinite',
    margin: '0 auto 16px'
  },
  loadingText: {
    textAlign: 'center',
    color: 'var(--t2)',
    fontSize: 14
  },
  errorIcon: {
    textAlign: 'center',
    marginBottom: 16
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: 600,
    textAlign: 'center',
    marginBottom: 8,
    color: 'var(--r)'
  },
  errorMessage: {
    textAlign: 'center',
    color: 'var(--t2)',
    marginBottom: 24,
    fontSize: 14
  },
  buttonGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: 12
  },
  retryButton: {
    background: 'var(--a)'
  },
  manualButton: {
    background: 'var(--n)'
  },
  cancelButton: {
    background: 'transparent',
    border: '1px solid var(--b)',
    color: 'var(--t2)'
  },
  successIcon: {
    textAlign: 'center',
    marginBottom: 16
  },
  successTitle: {
    fontSize: 20,
    fontWeight: 600,
    textAlign: 'center',
    marginBottom: 8,
    color: 'var(--g)'
  },
  successMessage: {
    textAlign: 'center',
    color: 'var(--t2)'
  },
  challengeHeader: {
    textAlign: 'center',
    marginBottom: 20
  },
  challengeInstruction: {
    fontSize: 14,
    color: 'var(--t2)',
    marginTop: 8,
    lineHeight: 1.5
  },
  videoContainer: {
    position: 'relative',
    width: '100%',
    aspectRatio: '4/3',
    borderRadius: 12,
    overflow: 'hidden',
    background: '#000',
    marginBottom: 16
  },
  video: {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
    transform: 'scaleX(-1)' // Espelhar para efeito espelho
  },
  canvas: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    pointerEvents: 'none'
  },
  countdownOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(0, 0, 0, 0.7)',
    zIndex: 10
  },
  countdownNumber: {
    fontSize: 120,
    fontWeight: 700,
    color: '#fff',
    textShadow: '0 4px 20px rgba(0,0,0,0.5)'
  },
  capturingIndicator: {
    position: 'absolute',
    top: 12,
    left: 12,
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    background: 'rgba(220, 38, 38, 0.9)',
    color: '#fff',
    padding: '6px 12px',
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 600,
    zIndex: 10
  },
  recordingDot: {
    width: 8,
    height: 8,
    borderRadius: '50%',
    background: '#fff',
    animation: 'pulse 1s infinite'
  },
  faceDetectedBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    background: 'rgba(16, 185, 129, 0.9)',
    color: '#fff',
    padding: '6px 12px',
    borderRadius: 20,
    fontSize: 12,
    fontWeight: 600,
    zIndex: 10
  },
  noFaceWarning: {
    position: 'absolute',
    bottom: 12,
    left: '50%',
    transform: 'translateX(-50%)',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    background: 'rgba(245, 158, 11, 0.9)',
    color: '#fff',
    padding: '8px 16px',
    borderRadius: 20,
    fontSize: 13,
    fontWeight: 500,
    zIndex: 10
  },
  processingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(0, 0, 0, 0.8)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    color: '#fff',
    zIndex: 20
  }
}

export default BiometricVerification