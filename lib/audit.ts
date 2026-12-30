import { prisma } from '@/lib/db'

type AuditInput = {
  userId?: string | null
  entity: string
  action: string
  entityId?: string | null
  details?: Record<string, unknown>
}

export async function createAuditLog({
  userId,
  entity,
  action,
  entityId,
  details,
}: AuditInput) {
  return prisma.auditLog.create({
    data: {
      userId: userId ?? null,
      entity,
      action,
      entityId: entityId ?? null,
      details: details
        ? JSON.stringify(details)
        : null,
    },
  })
}