export const RETENTION_DAYS = 30

export const RETENTION_MS =
  RETENTION_DAYS * 24 * 60 * 60 * 1000

export function isTrashExpired(deletedAt: Date) {
  return Date.now() >=
    deletedAt.getTime() + RETENTION_MS
}

export function getTrashExpirationDate() {
  return new Date(Date.now() - RETENTION_MS)
}

export function canManageTrash(
  role: string | undefined
) {
  return role === 'ADMIN' || role === 'MANAGER'
}