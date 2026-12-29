import { prisma } from '../lib/db'

type ActivityEvent = {
  userId: string | null
  entity: string
  entityId: string
  action: string
  createdAt: Date
}

async function backfillActivity() {
  console.log('Iniciando recuperación histórica...')

  const [documents, rooms, flows] = await Promise.all([
    prisma.document.findMany({
      select: {
        id: true,
        ownerId: true,
        createdAt: true,
        deletedAt: true,
      },
    }),

    prisma.room.findMany({
      select: {
        id: true,
        createdAt: true,
        signedAt: true,
        deletedAt: true,

        document: {
          select: {
            ownerId: true,
          },
        },
      },
    }),

    prisma.flow.findMany({
      select: {
        id: true,
        ownerId: true,
        createdAt: true,
      },
    }),
  ])

  const events: ActivityEvent[] = []

  for (const doc of documents) {
    events.push({
      userId: doc.ownerId,
      entity: 'DOCUMENT',
      entityId: doc.id,
      action: 'CREATED',
      createdAt: doc.createdAt,
    })

    if (doc.deletedAt) {
      events.push({
        userId: doc.ownerId,
        entity: 'DOCUMENT',
        entityId: doc.id,
        action: 'TRASHED',
        createdAt: doc.deletedAt,
      })
    }
  }

  for (const room of rooms) {
    events.push({
      userId: room.document.ownerId,
      entity: 'ROOM',
      entityId: room.id,
      action: 'CREATED',
      createdAt: room.createdAt,
    })

    if (room.signedAt) {
      events.push({
        userId: room.document.ownerId,
        entity: 'ROOM',
        entityId: room.id,
        action: 'COMPLETED',
        createdAt: room.signedAt,
      })
    }

    if (room.deletedAt) {
      events.push({
        userId: room.document.ownerId,
        entity: 'ROOM',
        entityId: room.id,
        action: 'TRASHED',
        createdAt: room.deletedAt,
      })
    }
  }

  for (const flow of flows) {
    events.push({
      userId: flow.ownerId,
      entity: 'FLOW',
      entityId: flow.id,
      action: 'CREATED',
      createdAt: flow.createdAt,
    })
  }

  let inserted = 0
  let skipped = 0

  for (const event of events) {
    const existing = await prisma.auditLog.findFirst({
      where: {
        entity: event.entity,
        entityId: event.entityId,
        action: event.action,
      },
    })

    if (existing) {
      skipped++
      continue
    }

    await prisma.auditLog.create({
      data: event,
    })

    inserted++
  }

  console.log({
    total: events.length,
    inserted,
    skipped,
  })
}

backfillActivity()
  .catch(error => {
    console.error('ERROR EN BACKFILL:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })