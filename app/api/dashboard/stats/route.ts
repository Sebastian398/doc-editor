import { prisma } from '@/lib/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

export const runtime = 'nodejs'

const TIME_ZONE = 'America/Bogota'

type ActivityDay = {
  day: number
  documents: number
  roomsCreated: number
  roomsCompleted: number
  flows: number
  documentsDeleted: number
  roomsDeleted: number
  total: number
}

function getBogotaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)

  const get = (type: string) =>
    Number(parts.find(part => part.type === type)?.value)

  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
  }
}

export async function GET() {
  try {
    // VALIDAR SESIÓN

    const session =
      await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    const userId = session.user.id

    // MES ACTUAL EN BOGOTÁ

    const now = new Date()

    const {
      year,
      month,
    } = getBogotaDateParts(now)

    const daysInMonth =
      new Date(Date.UTC(year, month, 0)).getUTCDate()

    // Bogotá utiliza UTC-5.
    const startUtc = new Date(
      Date.UTC(year, month - 1, 1, 5)
    )

    const endUtc = new Date(
      Date.UTC(year, month, 1, 5)
    )

    // CONSULTAR DATOS

    const [documents, activityLogs] = await Promise.all([

    // DOCUMENTOS ACTIVOS
    prisma.document.findMany({
      where: {
        ownerId: userId,
        deletedAt: null,
      },

      select: {
        id: true,
        name: true,

        rooms: {
          where: {
            deletedAt: null,
          },

          select: {
            id: true,
          },
        },
      },
    }),

    // HISTÓRICO DE ACTIVIDAD
    prisma.auditLog.findMany({
      where: {
        userId,

        createdAt: {
          gte: startUtc,
          lt: endUtc,
        },

        OR: [
          { entity: 'DOCUMENT', action: 'CREATED' },
          { entity: 'ROOM', action: 'CREATED' },
          { entity: 'ROOM', action: 'COMPLETED' },
          { entity: 'FLOW', action: 'CREATED' },
          { entity: 'DOCUMENT', action: 'TRASHED' },
          { entity: 'ROOM', action: 'TRASHED' },
        ],
      },

      select: {
        entity: true,
        action: true,
        createdAt: true,
      },
    }),

  ])

    // TOTAL DE DOCUMENTOS

    const totalDocuments =
      documents.length

    // TOP 3 DOCUMENTOS

    const topDocuments =
      documents.map(doc => ({
        id: doc.id,
        name: doc.name,
        roomCount: doc.rooms.length,
      }))
      // Mostrar únicamente documentos con salas
      .filter(doc => doc.roomCount > 0)
      .sort(
        (a, b) =>
          b.roomCount - a.roomCount
      )
      .slice(0, 3)

    // INICIALIZAR ACTIVIDAD

    const monthlyActivity: ActivityDay[] =
      Array.from(
        {
          length: daysInMonth,
        },
        (_, index) => ({
          day: index + 1,
          documents: 0,
          roomsCreated: 0,
          roomsCompleted: 0,
          flows: 0,
          documentsDeleted: 0,
          roomsDeleted: 0,
          total: 0,
        })
      )

    const addActivity = (
      date: Date,
      type:
        | 'documents'
        | 'roomsCreated'
        | 'roomsCompleted'
        | 'flows'
        | 'documentsDeleted'
        | 'roomsDeleted'
    ) => {
      const parts = getBogotaDateParts(date)

      if (
        parts.year !== year ||
        parts.month !== month
      ) {
        return
      }

      const activity = monthlyActivity[parts.day - 1]

      if (!activity) return

      activity[type]++
      activity.total++
    }

    // HISTÓRICO DE ACTIVIDAD

    for (const log of activityLogs) {

      if (
        log.entity === 'DOCUMENT' &&
        log.action === 'CREATED'
      ) {
        addActivity(log.createdAt, 'documents')
      }

      if (
        log.entity === 'ROOM' &&
        log.action === 'CREATED'
      ) {
        addActivity(log.createdAt, 'roomsCreated')
      }

      if (
        log.entity === 'ROOM' &&
        log.action === 'COMPLETED'
      ) {
        addActivity(log.createdAt, 'roomsCompleted')
      }

      if (
        log.entity === 'FLOW' &&
        log.action === 'CREATED'
      ) {
        addActivity(log.createdAt, 'flows')
      }

      if (
        log.entity === 'DOCUMENT' &&
        log.action === 'TRASHED'
      ) {
        addActivity(log.createdAt, 'documentsDeleted')
      }

      if (
        log.entity === 'ROOM' &&
        log.action === 'TRASHED'
      ) {
        addActivity(log.createdAt, 'roomsDeleted')
      }
    }

    // RESPUESTA

    return Response.json({
      totalDocuments,
      topDocuments,
      monthlyActivity,

      period: {
        year,
        month,
        timeZone: TIME_ZONE,
      },
    }, {
      headers: {
        'Cache-Control': 'no-store',
      },
    })

  } catch (error) {
    console.error(
      'ERROR CARGANDO ESTADÍSTICAS:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible cargar las estadísticas.',
      },
      {
        status: 500,
      }
    )
  }
}