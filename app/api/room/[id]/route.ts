import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'
import { emitDashboardUpdated, emitRoomUpdated, emitFlowUpdated } from '@/lib/socket-emitter'

//GET
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)

  if (!session?.user) {
    return Response.json(
      {
        error: 'No autorizado',
      },
      {
        status: 401,
      }
    )
  }
  const { id } = await params

  const room = await prisma.room.findUnique({
    where: { link: id },
    include: {
      document: {
        include: { fields: true },
      },
      responses: true,
    },
  })
  
  if (!room) {
      return new Response(
        JSON.stringify({ error: 'Room no encontrada' }),
        { status: 404 }
      )
    }
  return Response.json(room)
}

// DELETE
export async function DELETE(
  req: Request,
  {
    params,
  }: {
    params: Promise<{ id: string }>
  }
) {
  try {
    const session = await getServerSession(authOptions)

    if (!session?.user?.id) {
      return Response.json(
        {
          error: 'No autorizado',
        },
        {
          status: 401,
        }
      )
    }

    // VALIDAR ROL
    const role = session.user.role

    if (
      role !== 'ADMIN' &&
      role !== 'MANAGER'
    ) {
      return Response.json(
        {
          error:
            'No tienes permisos para eliminar salas.',
        },
        {
          status: 403,
        }
      )
    }

    const { id } = await params

    // CONSULTAR SALA

    const room = await prisma.room.findUnique({
      where: {
        id,
      },

      include: {
        document: {
          select: {
            ownerId: true,
          },
        },

        certificate: {
          select: {
            id: true,
          },
        },

        _count: {
          select: {
            signatures: true,
          },
        },
      },
    })

    if (!room) {
      return Response.json(
        {
          error: 'Sala no encontrada',
        },
        {
          status: 404,
        }
      )
    }

    // VALIDAR PROPIETARIO
    const isAdmin =
      role === 'ADMIN'

    const isOwner =
      room.document.ownerId ===
      session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No puedes eliminar una sala que pertenece a otro usuario.',
        },
        {
          status: 403,
        }
      )
    }

    // PROTEGER EVIDENCIA DOCUMENTAL
    if (
      room.isCompleted ||
      room.certificate ||
      room._count.signatures > 0
    ) {
      return Response.json(
        {
          error:
            'Esta sala contiene evidencia documental y no puede eliminarse.',
        },
        {
          status: 409,
        }
      )
    }

    await prisma.room.delete({
      where: {
        id,
      },
    })

    // NOTIFICAR CAMBIOS
    emitDashboardUpdated()
    emitRoomUpdated(id)
    emitFlowUpdated()

    return Response.json({
      success: true,
    })

  } catch (error) {
    console.error(
      'ERROR ELIMINANDO SALA:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible eliminar la sala.',
      },
      {
        status: 500,
      }
    )
  }
}
