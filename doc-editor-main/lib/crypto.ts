import crypto from 'crypto'

// HASH SHA-256
export function sha256(
  value: string
): string {
  return crypto
    .createHash('sha256')
    .update(value, 'utf8')
    .digest('hex')
}

// RESPUESTA CANÓNICA
export type CanonicalResponseInput = {
  roomId: string
  fieldId: string
  value: string
}

// NORMALIZACIÓN DE RESPUESTAS
export function canonicalizeResponses(
  responses: CanonicalResponseInput[]
): string {

  const normalized = responses
    .map((response) => ({
      roomId: response.roomId,
      fieldId: response.fieldId,
      value: response.value,
    }))
    .sort((a, b) => {

      if (a.fieldId < b.fieldId) return -1

      if (a.fieldId > b.fieldId) return 1

      return 0
    })

  return JSON.stringify(normalized)
}

// HASH CANÓNICO DE RESPUESTAS
export function hashResponses(
  responses: CanonicalResponseInput[]
): string {

  const canonicalData =
    canonicalizeResponses(responses)

  return sha256(canonicalData)
}