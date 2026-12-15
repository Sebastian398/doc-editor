import bcrypt from 'bcryptjs'
import { prisma } from '@/lib/db'

export async function POST(
 req: Request
) {

 try {

  const {
   token,
   password,
  } = await req.json()

  const user =
   await prisma.user.findFirst({

    where: {

     resetToken: token,

     resetExpires: {
      gt: new Date(),
     },

    },

   })

  if (!user) {

   return new Response(
    'Token inválido',
    {
     status: 400,
    }
   )

  }

  const hashedPassword =
   await bcrypt.hash(
    password,
    10
   )

  await prisma.user.update({

   where: {
    id: user.id,
   },

   data: {

    password:
     hashedPassword,

    resetToken:
     null,

    resetExpires:
     null,

   },

  })

  return Response.json({
   ok: true,
  })

 } catch {

  return new Response(
   'Error',
   {
    status: 500,
   }
  )

 }
}