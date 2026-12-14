import QRCode from 'qrcode'
import { prisma } from '@/lib/db'
import { UAParser } from 'ua-parser-js'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {

  const { roomId } = await params

  const certificate =
    await prisma.completionCertificate.findUnique({
      where: {
        roomId,
      },
      include: {
        room: {
          include: {
            document: true,
          },
        },
      },
    })

  if (!certificate) {

    return new Response(
      'Certificado no encontrado',
      {
        status: 404,
      }
    )

  }

  const pdf =
    await PDFDocument.create()

  let page = pdf.addPage([595, 842])


  const font =
    await pdf.embedFont(
      StandardFonts.Helvetica
    )

  let y = 790

  const draw = (
    text: string,
    size = 12,
    x = 50
  ) => {

    if (y < 60) {

      page =
      pdf.addPage([595, 842])

      y = 790

    }

    page.drawText(text, {
      x,
      y,
      size,
      font,
    })

    y -= size + 8

  }

  const parser = new UAParser(certificate.userAgent ?? '')
  const verifyUrl = `${process.env.NEXTAUTH_URL}/verify/${certificate.roomId}`
  const browser = parser.getBrowser()
  const os = parser.getOS()
  const device = parser.getDevice()
  const qrBase64 =
  await QRCode.toDataURL(
    verifyUrl
  )
  const qrImage =
  await pdf.embedPng(
    qrBase64
  )

  /* ===================================
    HEADER
  =================================== */

  page.drawText(
    'CERTIFICADO DE COMPLETADO',
    {
      x: 50,
      y,
      size: 22,
      font,
    }
  )

  page.drawText(
    'Firmado',
    {
      x: 470,
      y: 792,
      size: 14,
      font,
      color: rgb(0, 0.6, 0),
    }
  )

  y -= 26

  page.drawText(
    'Certificado de verificación de documento digital',
    {
      x: 50,
      y,
      size: 11,
      font,
      color: rgb(0.4, 0.4, 0.4),
    }
  )

  y -= 20

  page.drawLine({
    start: { x: 50, y },
    end: { x: 545, y },
    thickness: 1,
    color: rgb(0.8, 0.8, 0.8),
  })

  y -= 25

  /* ===================================
    GENERAL INFO
  =================================== */

  draw('INFORMACION GENERAL', 14)

  draw(`ID de Certificado: ${certificate.id}`)

  draw(`Documento: ${certificate.room.document.name}`)

  draw(
    `Generado: ${new Date(
      certificate.createdAt
    ).toLocaleString('es-CO')}`
  )

  draw(
    `Firmado: ${new Date(
      certificate.signedAt
    ).toLocaleString('es-CO')}`
  )

  y -= 10

  /* ===================================
    SIGNER
  =================================== */

  draw('INFORMACION FIRMANTE', 14)

  draw(
    `Firmante: ${
      certificate.signerName ??
      'Firmante anónimo'
    }`
  )

  draw(
    `Correo: ${
      certificate.signerEmail ??
      'No disponible'
    }`
  )

  y -= 10

  /* ===================================
    AUTHENTICATION
  =================================== */

  draw('EVIDENCIA DE AUTENTICACION', 14)

  draw(
    `Dirección IP: ${certificate.ipAddress}`
  )

  draw(
  `Navegador: ${
    browser.name ?? 'No disponible'
  } ${
    browser.version ?? ''
  }`
  )

  draw(
  `Sistema Operativo: ${
    os.name ?? 'No disponible'
  } ${
    os.version ?? ''
  }`
  )

  draw(
  `Dispositivo: ${
    device.type ??
    'Desktop'
  }`
  )

  y -= 10

  /* ===================================
    STATUS
  =================================== */

  draw('ESTADO DE DOCUMENTO', 14)

  page.drawRectangle({
    x: 50,
    y: y - 5,
    width: 120,
    height: 22,
    color: rgb(0.90, 0.98, 0.90),
  })

  const valid =
  certificate.documentHash &&
  certificate.responseHash
  page.drawText(
    valid
      ? 'VÁLIDO'
      : 'INVÁLIDO',
    {
      x: 88,
      y,
      size: 12,
      font,
      color: valid
      ? rgb(0,0.6,0)
      : rgb(0.8,0,0),
    }
  )

  y -= 35
  const drawWrappedText = (
  text: string,
  size = 10,
  x = 50,
  maxLength = 65
  ) => {

  const chunks = text.match(
    new RegExp(`.{1,${maxLength}}`, 'g')
  ) || []

  for (const chunk of chunks) {
    draw(chunk, size, x)
  }

  }

  /* ===================================
    HASHES
  =================================== */

  draw('INTEGRIDAD DE DOCUMENTO', 14)

  draw(
  'SHA-256 del documento:',
  12
  )

  drawWrappedText(
  certificate.documentHash,
  10,
  60
  )

  draw('SHA-256 de la respuesta:',12)

  drawWrappedText(
  certificate.responseHash,
  10,
  60
  )

  y -= 10

  /* ===================================
    VERIFICATION
  =================================== */

  draw('VERIFICACION DE CERTIFICADO ', 14)

  draw(`ID del certificado: ${certificate.id}`)

  draw(
  `Estado de verificación: ${
    certificate.documentHash &&
    certificate.responseHash
    ? 'Válido'
    : 'Invalido'
  }`
  )

  draw(
  'URL de verificación:',
  12
  )

  drawWrappedText(
  verifyUrl,
  10,
  60
  )

  draw(
  'Escanee el siguiente código QR para validar este certificado:',
  11
  )
  if (y < 180) {
    page = pdf.addPage([595,842])
    y = 790
  }
  page.drawImage(
    qrImage,
    {
      x: 220,
      y: y - 110,
      width: 120,
      height: 120,
    }
  )

y -= 140

  /* ===================================
    LEGAL
  =================================== */

  draw('AVISO LEGAL', 14)

  const legalText = [

  'Este certificado confirma que el',

  'documento fue completado y firmado',

  'dentro de la plataforma.',

  '',

  'La integridad del documento',

  'está protegida mediante',

  'hashes criptográficos SHA-256.',

  '',

  'Cualquier modificación al',

  'documento o a las respuestas',

  'registradas invalidará',

  'el proceso de verificación.',

  ]

  for (const line of legalText) {
    draw(line, 10)
  }

  y -= 10

  page.drawLine({
    start: { x: 50, y },
    end: { x: 545, y },
    thickness: 1,
    color: rgb(0.85, 0.85, 0.85),
  })

  y -= 18

  page.drawText(
    `Certificado generado automáticamente por Doc-Editor.

    Este certificado puede verificarse mediante el código QR o el enlace de validación incluido en este documento.`,
    {
      x: 50,
      y,
      size: 10,
      font,
      color: rgb(0.45, 0.45, 0.45),
    }
  )
  const bytes = await pdf.save()

  return new Response(
    new Uint8Array(bytes),
    {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          `attachment; filename="Certificate-${roomId}.pdf"`,
      },
    }
  )
}
