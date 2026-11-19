import { prisma } from '@/lib/db'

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

  const { id } =
    await params

  await prisma.room.update({

    where: {
      id,
    },

    data: {
      isCompleted: true,
    },

  })

  return Response.json({
    ok: true,
  })

}