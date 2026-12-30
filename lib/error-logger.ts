import { prisma } from '@/lib/db'

type ErrorLogInput = {
  module: string
  operation: string
  message: string
  severity?: 'ERROR' | 'WARNING' | 'CRITICAL'
}

export async function logSystemError({
  module,
  operation,
  message,
  severity = 'ERROR',
}: ErrorLogInput) {
  try {
    await prisma.systemErrorLog.create({
      data: {
        module,
        operation,
        message,
        severity,
      },
    })
  } catch (error) {
    console.error(
      '[SYSTEM ERROR LOGGER] No fue posible registrar el error:',
      error
    )
  }
}