import { prisma } from '@/lib/db'
import { emitFlowUpdated } from '@/lib/socket-emitter'
import crypto from 'crypto'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

export async function GET() {
  const session = await getServerSession(authOptions)

  if (
    !session?.user ||
    (
      session.user.role !== 'ADMIN' &&
      session.user.role !== 'MANAGER'
    )
  ) {
    return Response.json(
      {
        error: 'No autorizado',
      },
      {
        status: 403,
      }
    )
  }
  const flows = await prisma.flow.findMany({
    where: {
      ownerId: session.user.id,
    },
    include: {
      rooms: true,
      items: {
        include: {
          room: {
            include: {
              document: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  })

  return Response.json(flows)
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)

  if (
    !session?.user ||
    (
      session.user.role !== 'ADMIN' &&
      session.user.role !== 'MANAGER'
    )
  ) {
    return Response.json(
      {
        error: 'No autorizado',
      },
      {
        status: 403,
      }
    )
  }
  
  const body = await req.json()

  const flowName = body.name?.trim()

  if (!flowName) {

    return Response.json(
      {
        error:
          'El nombre del Flow es obligatorio',
      },
      {
        status: 400,
      }
    )

  }

  if (flowName.length < 4) {

    return Response.json(
      {
        error:
          'El nombre debe tener mínimo 4 caracteres',
      },
      {
        status: 400,
      }
    )

  }

  const existingFlow =
    await prisma.flow.findFirst({
      where: {
        ownerId: session.user.id,
        name: flowName,
      },
    })

  if (existingFlow) {

    return Response.json(
      {
        error:
          'Ya existe un Flow con ese nombre',
      },
      {
        status: 409,
      }
    )

  }

  // VALIDAR SALAS FINALIZADAS

  const completedRooms = await prisma.room.findMany({
    where: {
      id: {
        in: body.roomIds,
      },
      isCompleted: true,
    },

    select: {
      id: true,
    },
  })

  if (completedRooms.length > 0) {
    return Response.json(
      {
        error:
          'No puedes agregar salas finalizadas a un Flow.',
        code: 'COMPLETED_ROOMS_NOT_ALLOWED',
      },
      {
        status: 409,
      }
    )
  }

  const flow = await prisma.$transaction(async tx => {
    const created = await tx.flow.create({
      data: {
        name: body.name,
        ownerId: session.user.id,

        items: {
          create: body.roomIds.map(
            (roomId: string) => ({
              roomId,
            })
          ),
        },

        rooms: {
          create: {
            link: crypto.randomUUID(),
          },
        },
      },

      include: {
        rooms: true,
      },
    })

    await tx.auditLog.create({
      data: {
        userId: session.user.id,
        action: 'CREATED',
        entity: 'FLOW',
        entityId: created.id,
      },
    })

    return created
  })

  emitFlowUpdated()
  return Response.json(flow)
}