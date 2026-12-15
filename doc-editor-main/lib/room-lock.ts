import type { Prisma } from '@prisma/client'

type TransactionClient =
  Prisma.TransactionClient

export async function lockRoom(
  tx: TransactionClient,
  roomId: string
) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`
    SELECT id
    FROM \`Room\`
    WHERE id = ${roomId}
    FOR UPDATE
  `

  return rows.length > 0
}