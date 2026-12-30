import { io } from 'socket.io-client'
import { logSystemError } from '@/lib/error-logger'

const socket = io('http://192.168.240.125:4000')

let connectionErrorLogged = false

socket.on('connect', () => {
  connectionErrorLogged = false
})

socket.on('connect_error', (error) => {
  console.error(
    '[SOCKET.IO] Error de conexión:',
    error
  )

  // Evitar registros repetidos durante la misma desconexión
  if (connectionErrorLogged) return

  connectionErrorLogged = true

  void logSystemError({
    module: 'SOCKET_IO',
    operation: 'CONNECTION_ERROR',
    message:
      'No fue posible establecer conexión con Socket.IO.',
    severity: 'ERROR',
  })
})

socket.on('disconnect', (reason) => {
  if (reason === 'io client disconnect') {
    return
  }

  console.warn(
    '[SOCKET.IO] Desconectado:',
    reason
  )

  void logSystemError({
    module: 'SOCKET_IO',
    operation: 'DISCONNECTED',
    message:
      'Se perdió la conexión con el servidor Socket.IO.',
    severity: 'WARNING',
  })
})

function safeEmit(
  event: string,
  payload?: unknown
) {
  try {
    socket.emit(event, payload)
  } catch (error) {
    console.error(
      '[SOCKET.IO] Error emitiendo evento:',
      event,
      error
    )

    void logSystemError({
      module: 'SOCKET_IO',
      operation: 'EMIT_ERROR',
      message:
        'Error inesperado al emitir una notificación.',
      severity: 'ERROR',
    })
  }
}

export function emitDashboardUpdated() {
  safeEmit('dashboard-updated')
}

export function emitRoomUpdated(roomId: string) {
  safeEmit('room-updated', { roomId })
}

export function emitFlowUpdated() {
  safeEmit('flow-updated')
}