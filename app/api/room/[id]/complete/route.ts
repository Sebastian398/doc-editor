import { prisma } from '@/lib/db'
import { headers } from 'next/headers'
import { authOptions } from '@/lib/auth'
import { getServerSession } from 'next-auth'
import { generateSignerToken } from '@/lib/token'

export async function POST(
  req: Request,
  {
    params,
  }: {
    params: Promise<{
      id: string
    }>
  }
) {

  const { id } = await params
  const session = await getServerSession(authOptions)
  if (!session?.user) {
    return Response.json(
      {error: 'No autorizado',},
      {status: 401,}
    )
  }
  const headersList = await headers()
  const userAgent = headersList.get('user-agent')
  const forwardedFor = headersList.get('x-forwarded-for')
  const realIp =
  forwardedFor
    ? forwardedFor
      .split(',')[0]
      .trim()
    : headersList.get('x-real-ip')
      ?? 'unknown'
  const signerToken = generateSignerToken()
  const signerName = session.user.name ?? null
  const signerEmail = session.user.email ?? null
  const room =
  await prisma.room.findUnique({
    where: { id },
    include: {responses: true,},
  })
  if (!room) {
    return Response.json(
      {error: 'Sala no encontrada',},
      {status: 404,}
    )
  }
  if (room.isCompleted) {
    return Response.json({
      ok: true,
    })
  }
  const updatedRoom =
  await prisma.room.update({
    where: {id,},
    data: {
      isCompleted: true,
      signedAt: new Date(),
    },
  })
  if (
    room?.documentHash &&
    room?.responseHash
  ) {

    await prisma
      .completionCertificate
      .upsert({

        where: {roomId: id,},

        update: {
          signerToken,
          signerName,
          signerEmail,
          documentHash: room.documentHash,
          responseHash: room.responseHash,
          ipAddress: realIp,
          userAgent,
          signedAt: updatedRoom.signedAt!,
        },

        create: {
          roomId: id,
          signerToken,
          signerName,
          signerEmail,
          documentHash: room.documentHash,
          responseHash: room.responseHash,
          ipAddress: realIp,
          userAgent,
          signedAt:updatedRoom.signedAt!,
        },
      })
    await prisma.signatureRecord.create({
      data: {
        roomId: id,
        signerToken,
        signerName,
        signerEmail,
        ipAddress: realIp,
        userAgent,
        signedAt: updatedRoom.signedAt!,
      },

    })  
  }

  return Response.json({
    ok: true,
  })

}