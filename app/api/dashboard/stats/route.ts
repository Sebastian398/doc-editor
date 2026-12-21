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
    // =====================================
    // 1. VALIDAR SESIÓN
    // =====================================

    const session =
      await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        { error: 'No autorizado' },
        { status: 401 }
      )
    }

    const userId = session.user.id

    // =====================================
    // 2. MES ACTUAL EN BOGOTÁ
    // =====================================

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

    // =====================================
    // 3. CONSULTAR DATOS
    // =====================================

    const [
      documents,
      rooms,
      flows,
    ] = await Promise.all([

      prisma.document.findMany({
        where: {
          ownerId: userId,
        },

        select: {
          id: true,
          name: true,
          createdAt: true,

          rooms: {
            where: {
              deletedAt: null,
            },

            select: {
              id: true,
              createdAt: true,
              signedAt: true,
              isCompleted: true,
            },
          },
        },
      }),

      prisma.room.findMany({
        where: {
          document: {
            ownerId: userId,
          },

          deletedAt: null,

          OR: [
            {
              createdAt: {
                gte: startUtc,
                lt: endUtc,
              },
            },
            {
              signedAt: {
                gte: startUtc,
                lt: endUtc,
              },
            },
          ],
        },

        select: {
          createdAt: true,
          signedAt: true,
        },
      }),

      prisma.flow.findMany({
        where: {
          ownerId: userId,

          createdAt: {
            gte: startUtc,
            lt: endUtc,
          },
        },

        select: {
          createdAt: true,
        },
      }),
    ])

    // =====================================
    // 4. TOTAL DE DOCUMENTOS
    // =====================================

    const totalDocuments =
      documents.length

    // =====================================
    // 5. TOP 3 DOCUMENTOS
    // =====================================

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

    // =====================================
    // 6. INICIALIZAR ACTIVIDAD
    // =====================================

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
    ) => {
      const parts =
        getBogotaDateParts(date)

      if (
        parts.year !== year ||
        parts.month !== month
      ) {
        return
      }

      const activity =
        monthlyActivity[parts.day - 1]

      if (!activity) return

      activity[type]++
      activity.total++
    }

    // =====================================
    // 7. DOCUMENTOS CARGADOS
    // =====================================

    for (const doc of documents) {
      addActivity(
        doc.createdAt,
        'documents'
      )
    }

    // =====================================
    // 8. SALAS CREADAS Y FINALIZADAS
    // =====================================

    for (const room of rooms) {
      addActivity(
        room.createdAt,
        'roomsCreated'
      )

      if (room.signedAt) {
        addActivity(
          room.signedAt,
          'roomsCompleted'
        )
      }
    }

    // =====================================
    // 9. FLOWS CREADOS
    // =====================================

    for (const flow of flows) {
      addActivity(
        flow.createdAt,
        'flows'
      )
    }

    // =====================================
    // 10. RESPUESTA
    // =====================================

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
