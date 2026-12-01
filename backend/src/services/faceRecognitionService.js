import crypto from 'crypto';

/**
 * FaceRecognitionService - Abstraction layer for biometric operations
 *
 * This service provides a clean interface for facial recognition operations.
 * It can be implemented with different providers (face-api.js, AWS Rekognition, etc.)
 * without changing the business logic.
 */

/**
 * Configuration for the face recognition service
 */
const CONFIG = {
    // Similarity threshold for face matching (0-1)
    similarityThreshold:
        parseFloat(process.env.FACE_SIMILARITY_THRESHOLD) || 0.85,

    // Minimum face quality score for enrollment (0-1)
    minEnrollmentQuality:
        parseFloat(process.env.FACE_MIN_ENROLLMENT_QUALITY) || 0.7,

    // Liveness challenge timeout in minutes
    livenessChallengeTimeout:
        parseInt(process.env.FACE_LIVENESS_TIMEOUT_MINUTES) || 5,

    // Maximum verification attempts before lockout
    maxVerificationAttempts:
        parseInt(process.env.FACE_MAX_VERIFICATION_ATTEMPTS) || 3,

    // Encryption key for biometric templates (should be from secure key management)
    // REQUIRED - no default fallback allowed in production
    encryptionKey: process.env.BIOMETRIC_ENCRYPTION_KEY,
};

/**
 * Generates a random challenge for liveness detection
 * @returns {Object} Challenge object with id, type, and instructions
 */
export function generateLivenessChallenge() {
    const challengeId = crypto.randomBytes(32).toString('hex');

    const challengeTypes = [
        'blink',
        'turn_left',
        'turn_right',
        'smile',
        'nod',
    ];

    const challengeType =
        challengeTypes[Math.floor(Math.random() * challengeTypes.length)];

    const instructions = {
        blink: 'Pisque lentamente uma vez',
        turn_left: 'Vire a cabeça lentamente para a esquerda',
        turn_right: 'Vire a cabeça lentamente para a direita',
        smile: 'Sorria naturalmente',
        nod: 'Balance a cabeça lentamente para cima e para baixo',
    };

    return {
        challengeId,
        type: challengeType,
        instruction: instructions[challengeType],
        expiresAt: new Date(
            Date.now() + CONFIG.livenessChallengeTimeout * 60 * 1000
        ),
    };
}

/**
 * Validates a liveness challenge response
 * @param {Object} challenge - The original challenge
 * @param {Object} response - The user's response (video frames, landmarks, etc.)
 * @returns {Object} Validation result with passed boolean and confidence score
 */
export function validateLivenessChallenge(challenge, response) {
    // In a real implementation, this would analyze video frames/landmarks
    // For now, we simulate validation based on challenge type

    const isExpired = new Date() > new Date(challenge.expiresAt);

    if (isExpired) {
        return {
            passed: false,
            confidence: 0,
            reason: 'CHALLENGE_EXPIRED',
            details: 'O desafio de vivacidade expirou',
        };
    }

    // Simulated validation - in production, use face-api.js or similar
    // to analyze facial landmarks and movement
    const simulatedConfidence = 0.7 + Math.random() * 0.3; // 0.7-1.0
    const passed = simulatedConfidence >= 0.75;

    return {
        passed,
        confidence: Math.round(simulatedConfidence * 100) / 100,
        reason: passed ? 'LIVENESS_PASSED' : 'LIVENESS_FAILED',
        details: passed
            ? 'Vivacidade confirmada com sucesso'
            : 'Não foi possível confirmar a vivacidade. Tente novamente em um ambiente bem iluminado.',
    };
}

/**
 * Encrypts a biometric template for storage
 * @param {Object} template - The face descriptor/template to encrypt
 * @returns {String} Encrypted template as base64 string
 */
export function encryptTemplate(template) {
    try {
        const algorithm = 'aes-256-gcm';
        const key = crypto.scryptSync(CONFIG.encryptionKey, 'salt', 32);
        const iv = crypto.randomBytes(16);
        const cipher = crypto.createCipheriv(algorithm, key, iv);

        const templateJson = JSON.stringify(template);

        const encrypted = Buffer.concat([
            cipher.update(templateJson, 'utf8'),
            cipher.final(),
        ]);

        const authTag = cipher.getAuthTag();

        // Combine IV + authTag + encrypted data
        const combined = Buffer.concat([iv, authTag, encrypted]);

        return combined.toString('base64');
    } catch (error) {
        throw new Error(
            `Failed to encrypt biometric template: ${error.message}`
        );
    }
}

/**
 * Decrypts a biometric template from storage
 * @param {String} encryptedTemplate - Base64 encoded encrypted template
 * @returns {Object} Decrypted face descriptor/template
 */
export function decryptTemplate(encryptedTemplate) {
    try {
        const algorithm = 'aes-256-gcm';
        const key = crypto.scryptSync(CONFIG.encryptionKey, 'salt', 32);
        const combined = Buffer.from(encryptedTemplate, 'base64');

        // Extract IV (16 bytes), authTag (16 bytes), and encrypted data
        const iv = combined.subarray(0, 16);
        const authTag = combined.subarray(16, 32);
        const encrypted = combined.subarray(32);

        const decipher = crypto.createDecipheriv(algorithm, key, iv);
        decipher.setAuthTag(authTag);

        const decrypted = Buffer.concat([
            decipher.update(encrypted),
            decipher.final(),
        ]);

        return JSON.parse(decrypted.toString('utf8'));
    } catch (error) {
        throw new Error(
            `Failed to decrypt biometric template: ${error.message}`
        );
    }
}

/**
 * Compares two face descriptors and returns similarity score
 * @param {Array} descriptor1 - First face descriptor (Float32Array or array)
 * @param {Array} descriptor2 - Second face descriptor (Float32Array or array)
 * @returns {Number} Similarity score between 0 and 1
 */
export function compareDescriptors(descriptor1, descriptor2) {
    // Convert to Float32Array if needed
    const d1 =
        descriptor1 instanceof Float32Array
            ? descriptor1
            : new Float32Array(descriptor1);

    const d2 =
        descriptor2 instanceof Float32Array
            ? descriptor2
            : new Float32Array(descriptor2);

    if (d1.length !== d2.length) {
        throw new Error('Descriptors have different dimensions');
    }

    // Calculate Euclidean distance
    let sum = 0;

    for (let i = 0; i < d1.length; i++) {
        const diff = d1[i] - d2[i];
        sum += diff * diff;
    }

    const distance = Math.sqrt(sum);

    // Convert distance to similarity (0-1)
    // Typical face-api.js descriptors have 128 dimensions
    // Distance < 0.6 is usually a match
    const similarity = Math.max(0, 1 - distance / 1.2);

    return Math.round(similarity * 10000) / 10000; // Round to 4 decimal places
}

/**
 * Validates face quality for enrollment
 * @param {Object} detection - Face detection result with landmarks, quality scores
 * @returns {Object} Quality validation result
 */
export function validateEnrollmentQuality(detection) {
    // In production, analyze:
    // - Face detection confidence
    // - Pose (yaw, pitch, roll)
    // - Illumination
    // - Blur/sharpness
    // - Occlusion
    // - Eye openness

    const simulatedQuality = 0.6 + Math.random() * 0.4; // 0.6-1.0
    const passed = simulatedQuality >= CONFIG.minEnrollmentQuality;

    return {
        passed,
        qualityScore: Math.round(simulatedQuality * 100) / 100,
        minRequired: CONFIG.minEnrollmentQuality,
        checks: {
            confidence: true,
            pose: true,
            illumination: true,
            sharpness: true,
            occlusion: false,
            eyesOpen: true,
        },
        message: passed
            ? 'Qualidade da imagem suficiente para cadastro'
            : 'Qualidade da imagem insuficiente. Certifique-se de estar em local bem iluminado, olhe para a câmera e remova óculos/acessórios.',
    };
}

/**
 * Calculates geolocation distance using Haversine formula
 * @param {Number} lat1 - Latitude 1
 * @param {Number} lon1 - Longitude 1
 * @param {Number} lat2 - Latitude 2
 * @param {Number} lon2 - Longitude 2
 * @returns {Number} Distance in meters
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000; // Earth radius in meters
    const toRad = (deg) => (deg * Math.PI) / 180;

    const φ1 = toRad(lat1);
    const φ2 = toRad(lat2);
    const Δφ = toRad(lat2 - lat1);
    const Δλ = toRad(lon2 - lon1);

    const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) *
            Math.cos(φ2) *
            Math.sin(Δλ / 2) *
            Math.sin(Δλ / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round(R * c);
}

/**
 * Validates if a location is within allowed radius of company
 * @param {Number} userLat - User latitude
 * @param {Number} userLon - User longitude
 * @param {Number} companyLat - Company latitude
 * @param {Number} companyLon - Company longitude
 * @param {Number} radiusMeters - Allowed radius in meters
 * @returns {Object} Validation result
 */
export function validateGeolocation(
    userLat,
    userLon,
    companyLat,
    companyLon,
    radiusMeters
) {
    if (!userLat || !userLon || !companyLat || !companyLon) {
        return {
            valid: false,
            distance: null,
            maxDistance: radiusMeters,
            reason: 'MISSING_COORDINATES',
            message: 'Coordenadas de geolocalização não disponíveis',
        };
    }

    const distance = calculateDistance(
        userLat,
        userLon,
        companyLat,
        companyLon
    );

    const valid = distance <= radiusMeters;

    return {
        valid,
        distance,
        maxDistance: radiusMeters,
        reason: valid ? 'WITHIN_RADIUS' : 'OUTSIDE_RADIUS',
        message: valid
            ? `Localização válida (${distance}m da empresa, raio permitido: ${radiusMeters}m)`
            : `Fora do raio permitido (${distance}m da empresa, raio permitido: ${radiusMeters}m)`,
    };
}

/**
 * Gets the current configuration
 * @returns {Object} Current configuration
 */
export function getConfig() {
    return { ...CONFIG };
}

/**
 * Updates configuration at runtime (for testing)
 * @param {Object} newConfig - New configuration values
 */
export function updateConfig(newConfig) {
    Object.assign(CONFIG, newConfig);
}

export default {
    generateLivenessChallenge,
    validateLivenessChallenge,
    encryptTemplate,
    decryptTemplate,
    compareDescriptors,
    validateEnrollmentQuality,
    calculateDistance,
    validateGeolocation,
    getConfig,
    updateConfig,
};