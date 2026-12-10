import crypto from 'crypto'
import { prisma } from '@/lib/db'
import { transporter } from '@/lib/mail'

export async function POST(
 req: Request
) {
  try {
    const {
      email,
    } = await req.json()

    const user =
    await prisma.user.findUnique({
      where: {
        email,
      },
    })

    if (!user) {
      return Response.json({ok: true,})
    }

    const token = crypto
      .randomBytes(32)
      .toString('hex')

    await prisma.user.update({
      where: { id: user.id,},
      data: {
        resetToken: token,
        resetExpires: new Date(
          Date.now() +
          1000 * 60 * 30
        ),
      },
    })

    const resetLink = `${process.env.NEXTAUTH_URL}/r-password?token=${token}`
    /*await transporter.sendMail({
      from: process.env.SMTP_USER,
      to: user.email,
      subject: 'Restablecer contraseña',
      html: `
        <h2>
        Recuperación de contraseña
        </h2>

        <p>
        Haz clic en el siguiente enlace:
        </p>

        <a href="${resetLink}">
        Restablecer contraseña
        </a>

        <p>
        El enlace expirará en 30 minutos.
        </p>
      `,
    }) */
    return Response.json({
      ok: true,
      resetLink,
    })
  } catch (error) {
    console.error(
      'ERROR RECOVERY MAIL:',
      error
    )

    return new Response(
      'Error',
      {status: 500,}
    )
  }
}