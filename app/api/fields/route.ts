import { prisma } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'

type FieldInput = {
  id?: string
  x: number
  y: number
  width: number
  height: number
  xRatio?: number
  yRatio?: number
  widthRatio?: number
  heightRatio?: number
  page?: number
  pageWidth?: number
  pageHeight?: number
  clientId?: string
  type?: 'text' | 'signature' | 'number'
}

export async function POST(req: Request) {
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

    // VALIDAR DATOS

    const body = await req.json()

    const documentId = body?.documentId
    const fields: FieldInput[] = body?.fields

    if (
      typeof documentId !== 'string' ||
      !documentId.trim()
    ) {
      return Response.json(
        { error: 'documentId inválido' },
        { status: 400 }
      )
    }

    if (!Array.isArray(fields)) {
      return Response.json(
        { error: 'Campos inválidos' },
        { status: 400 }
      )
    }

    // VALIDAR PROPIETARIO

    const document = await prisma.document.findFirst({
      where: {
        id: documentId,
        deletedAt: null,
      },

      select: {
        ownerId: true,
      },
    })

    if (!document) {
      return Response.json(
        { error: 'Documento no encontrado' },
        { status: 404 }
      )
    }

    const isAdmin =
      session.user.role === 'ADMIN'

    const isOwner =
      document.ownerId === session.user.id

    if (!isAdmin && !isOwner) {
      return Response.json(
        {
          error:
            'No tienes permisos para modificar esta plantilla.',
        },
        { status: 403 }
      )
    }

    // =====================================
    // 4. VALIDAR CAMPOS
    // =====================================

    const validFields = fields.every(field =>
      field &&
      typeof field.x === 'number' &&
      typeof field.y === 'number' &&
      typeof field.width === 'number' &&
      typeof field.height === 'number' &&
      Number.isFinite(field.x) &&
      Number.isFinite(field.y) &&
      Number.isFinite(field.width) &&
      Number.isFinite(field.height) &&
      field.width > 0 &&
      field.height > 0 &&
      (
        field.id === undefined ||
        (
          typeof field.id === 'string' &&
          field.id.trim().length > 0
        )
      )
    )

    if (!validFields) {
      return Response.json(
        {
          error:
            'Uno o más campos contienen datos inválidos.',
        },
        { status: 400 }
      )
    }

    // CONSULTAR CAMPOS EXISTENTES

    const existingFields = await prisma.field.findMany({
      where: { documentId },

      select: {
        id: true,
        x: true,
        y: true,
        width: true,
        height: true,
        xRatio: true,
        yRatio: true,
        widthRatio: true,
        heightRatio: true,
        page: true,
        pageWidth: true,
        pageHeight: true,
        type: true,
      },
    })

    const existingIds = new Set(
      existingFields.map(field => field.id)
    )

    const existingFieldsMap = new Map(
      existingFields.map(field => [
        field.id,
        field,
      ])
    )


    const receivedIds = fields
      .filter(field => field.id)
      .map(field => field.id as string)

    if (
      new Set(receivedIds).size !==
      receivedIds.length
    ) {
      return Response.json(
        {
          error:
            'Se recibieron identificadores duplicados.',
        },
        { status: 400 }
      )
    }

    const invalidIds = receivedIds.filter(
      id => !existingIds.has(id)
    )

    if (invalidIds.length > 0) {
      return Response.json(
        {
          error:
            'Uno o más campos no pertenecen a este documento.',
        },
        { status: 400 }
      )
    }

    // IDENTIFICAR CAMPOS OMITIDOS

    const receivedIdSet = new Set(receivedIds)

    const omittedIds = existingFields
      .filter(field =>
        !receivedIdSet.has(field.id)
      )
      .map(field => field.id)

    // No permitir que un Editor antiguo
    // reemplace campos existentes sin IDs.
    if (
      existingFields.length > 0 &&
      fields.length > 0 &&
      receivedIds.length === 0
    ) {
      return Response.json(
        {
          error:
            'El Editor no está enviando los identificadores de los campos existentes. Recarga el Editor antes de guardar.',
          code: 'FIELD_IDS_REQUIRED',
        },
        { status: 409 }
      )
    }

    // =====================================
    // 7. GUARDAR EN TRANSACCIÓN
    // =====================================

    const result = await prisma.$transaction(
      async tx => {
        // Comprobar respuestas dentro
        // de la transacción.
        if (omittedIds.length > 0) {
          const responsesCount =
            await tx.response.count({
              where: {
                fieldId: {
                  in: omittedIds,
                },
              },
            })

          if (responsesCount > 0) {
            return {
              ok: false as const,
              status: 409,
              code: 'FIELDS_HAVE_RESPONSES',
              error:
                'No puedes eliminar campos que ya contienen respuestas.',
            }
          }
        }

        // Actualizar campos existentes.
        // Actualizar únicamente campos modificados
        for (const field of fields) {
          if (!field.id) continue

          const existing = existingFieldsMap.get(field.id)

          if (!existing) continue

          const changed =
            existing.x !== field.x ||
            existing.y !== field.y ||
            existing.width !== field.width ||
            existing.height !== field.height ||
            existing.xRatio !== (field.xRatio ?? null) ||
            existing.yRatio !== (field.yRatio ?? null) ||
            existing.widthRatio !== (field.widthRatio ?? null) ||
            existing.heightRatio !== (field.heightRatio ?? null) ||
            existing.page !== (field.page ?? 1) ||
            existing.pageWidth !== (field.pageWidth ?? null) ||
            existing.pageHeight !== (field.pageHeight ?? null) ||
            existing.type !== (field.type ?? 'text')

          if (!changed) continue

          await tx.field.update({
            where: {
              id: field.id,
              documentId,
            },

            data: {
              x: field.x,
              y: field.y,
              width: field.width,
              height: field.height,

              xRatio: field.xRatio,
              yRatio: field.yRatio,
              widthRatio: field.widthRatio,
              heightRatio: field.heightRatio,

              page: field.page ?? 1,
              pageWidth: field.pageWidth,
              pageHeight: field.pageHeight,

              type: field.type ?? 'text',
            },
          })
        }

        // Crear campos nuevos.
        for (const field of fields) {
          if (field.id) continue

          await tx.field.create({
            data: {
              documentId,

              x: field.x,
              y: field.y,
              width: field.width,
              height: field.height,

              xRatio: field.xRatio,
              yRatio: field.yRatio,
              widthRatio: field.widthRatio,
              heightRatio: field.heightRatio,

              page: field.page ?? 1,
              pageWidth: field.pageWidth,
              pageHeight: field.pageHeight,

              type: field.type ?? 'text',
            },
          })
        }

        // Eliminar solo campos omitidos
        // que no tengan respuestas.
        if (omittedIds.length > 0) {
          await tx.field.deleteMany({
            where: {
              documentId,
              id: {
                in: omittedIds,
              },
            },
          })
        }

        const savedFields =
          await tx.field.findMany({
            where: { documentId },
            orderBy: { id: 'asc' },
          })

        return {
          ok: true as const,
          fields: savedFields,
        }
      }
    )

    // =====================================
    // 8. RESPUESTA
    // =====================================

    if (!result.ok) {
      return Response.json(
        {
          error: result.error,
          code: result.code,
        },
        {
          status: result.status,
        }
      )
    }

    return Response.json({
      ok: true,
      fields: result.fields,
    })

  } catch (error) {
    console.error(
      'ERROR GUARDANDO CAMPOS:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible guardar los campos.',
      },
      {
        status: 500,
      }
    )
  }
}