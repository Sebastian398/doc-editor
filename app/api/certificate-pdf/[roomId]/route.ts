import QRCode from 'qrcode'
import { UAParser } from 'ua-parser-js'
import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib'

import {
  verifyCertificateIntegrity,
} from '@/lib/verification'

export const runtime = 'nodejs'

// =====================================
// CONFIGURACIÓN DEL PDF
// =====================================

const PAGE_WIDTH = 595
const PAGE_HEIGHT = 842

const MARGIN = 50
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2

const TOP = 800
const BOTTOM = 35

const COLORS = {
  text: rgb(0.20, 0.24, 0.30),
  muted: rgb(0.40, 0.45, 0.52),
  heading: rgb(0.12, 0.20, 0.35),
  border: rgb(0.85, 0.87, 0.90),
  background: rgb(0.96, 0.97, 0.98),

  green: rgb(0, 0.50, 0.20),
  greenBg: rgb(0.86, 0.97, 0.89),

  red: rgb(0.75, 0, 0),
  redBg: rgb(1, 0.88, 0.88),
}

// =====================================
// ENDPOINT
// =====================================

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ roomId: string }> }
) {
  try {
    // =====================================
    // 1. OBTENER VERIFICACIÓN
    // =====================================

    const { roomId } = await params

    const verification =
      await verifyCertificateIntegrity(roomId)

    if (!verification) {
      return Response.json(
        {
          error: 'Certificado no encontrado',
        },
        {
          status: 404,
        }
      )
    }

    const {
      certificate,
      valid,
      documentHashMatch,
      responseHashMatch,
      roomCompleted,
    } = verification

    // =====================================
    // 2. VALIDAR URL DE VERIFICACIÓN
    // =====================================

    const baseUrl = process.env.NEXTAUTH_URL

    if (!baseUrl) {
      throw new Error(
        'NEXTAUTH_URL no está configurada.'
      )
    }

    const verifyUrl =
      `${baseUrl.replace(/\/$/, '')}/verify/${encodeURIComponent(roomId)}`

    // =====================================
    // 3. CREAR DOCUMENTO PDF
    // =====================================

    const pdf = await PDFDocument.create()

    let page: PDFPage = pdf.addPage([
      PAGE_WIDTH,
      PAGE_HEIGHT,
    ])

    const font = await pdf.embedFont(
      StandardFonts.Helvetica
    )

    const boldFont = await pdf.embedFont(
      StandardFonts.HelveticaBold
    )

    let y = TOP

    // =====================================
    // 4. FUNCIONES DE DIBUJO
    // =====================================

    // Convertir caracteres incompatibles
    // con las fuentes estándar de pdf-lib.
    const normalizeText = (value: string) => {
      return value
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\u00A0/g, ' ')
        .replace(/[\r\n\t]/g, ' ')
        .replace(/[^\u0020-\u007E\u00A1-\u00FF]/g, '?')
    }

    // Crear nueva página cuando sea necesario.
    const ensureSpace = (height: number) => {
      if (y - height < BOTTOM) {
        page = pdf.addPage([
          PAGE_WIDTH,
          PAGE_HEIGHT,
        ])

        y = TOP
      }
    }

    // Dividir texto utilizando el ancho real
    // de la fuente, incluso sin espacios.
    const wrapText = (
      value: string,
      size: number,
      maxWidth: number,
      selectedFont: PDFFont = font
    ): string[] => {
      const text = normalizeText(value)

      if (!text) return ['']

      const lines: string[] = []
      let current = ''

      for (const char of text) {
        const candidate = current + char

        if (
          current &&
          selectedFont.widthOfTextAtSize(
            candidate,
            size
          ) > maxWidth
        ) {
          lines.push(current)
          current = char
        } else {
          current = candidate
        }
      }

      if (current) {
        lines.push(current)
      }

      return lines
    }

    // Dibujar texto con salto automático.
    const draw = (
      value: string,
      size = 11,
      x = MARGIN,
      options?: {
        color?: ReturnType<typeof rgb>
        selectedFont?: PDFFont
        lineHeight?: number
      }
    ) => {
      const selectedFont =
        options?.selectedFont ?? font

      const lineHeight =
        options?.lineHeight ?? size + 7

      const maxWidth =
        PAGE_WIDTH - MARGIN - x

      const lines = wrapText(
        value,
        size,
        maxWidth,
        selectedFont
      )

      for (const line of lines) {
        ensureSpace(lineHeight)

        if (line) {
          page.drawText(line, {
            x,
            y,
            size,
            font: selectedFont,
            color: options?.color ?? COLORS.text,
          })
        }

        y -= lineHeight
      }
    }

    // Dibujar texto centrado.
    const drawCentered = (
      value: string,
      size = 11,
      selectedFont: PDFFont = font,
      color = COLORS.text
    ) => {
      const lines = wrapText(
        value,
        size,
        CONTENT_WIDTH,
        selectedFont
      )

      for (const line of lines) {
        ensureSpace(size + 8)

        const width =
          selectedFont.widthOfTextAtSize(
            line,
            size
          )

        page.drawText(line, {
          x: (PAGE_WIDTH - width) / 2,
          y,
          size,
          font: selectedFont,
          color,
        })

        y -= size + 8
      }
    }

    // Encabezado de sección.
    const drawSection = (title: string) => {
      ensureSpace(65)

      y -= 12

      draw(title, 14, MARGIN, {
        selectedFont: boldFont,
        color: COLORS.heading,
        lineHeight: 25,
      })
    }

    // Campo con etiqueta y valor.
    const drawField = (
      label: string,
      value: string | null | undefined,
      valueColor = COLORS.muted
    ) => {
      const text =
        value && value.trim()
          ? value
          : 'No disponible'

      draw(label, 11, MARGIN, {
        selectedFont: boldFont,
        lineHeight: 17,
      })

      draw(text, 11, MARGIN, {
        color: valueColor,
        lineHeight: 18,
      })

      y -= 8
    }

    // Dibujar hash dentro de un recuadro.
    const drawHash = (hash: string) => {
      const size = 10
      const lineHeight = 15

      const lines = wrapText(
        hash,
        size,
        CONTENT_WIDTH - 20,
        font
      )

      const boxHeight = Math.max(
        35,
        lines.length * lineHeight + 20
      )

      ensureSpace(boxHeight + 12)

      page.drawRectangle({
        x: MARGIN,
        y: y - boxHeight + 8,
        width: CONTENT_WIDTH,
        height: boxHeight,
        color: COLORS.background,
      })

      let textY = y - 8

      for (const line of lines) {
        page.drawText(line, {
          x: MARGIN + 10,
          y: textY,
          size,
          font,
          color: COLORS.text,
        })

        textY -= lineHeight
      }

      y -= boxHeight + 12
    }

    // =====================================
    // 5. DATOS DEL DISPOSITIVO
    // =====================================

    const parser = new UAParser(
      certificate.userAgent ?? ''
    )

    const browser = parser.getBrowser()
    const os = parser.getOS()
    const device = parser.getDevice()

    // =====================================
    // 6. GENERAR QR
    // =====================================

    const qrBase64 = await QRCode.toDataURL(
      verifyUrl,
      {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 300,
      }
    )

    const qrImage = await pdf.embedPng(
      qrBase64
    )

    // =====================================
    // 7. ENCABEZADO
    // =====================================

    drawCentered(
      'Certificado de verificación de documento digital',
      20,
      boldFont,
      COLORS.heading
    )
    y += 4

    page.drawLine({
      start: {
        x: MARGIN,
        y,
      },
      end: {
        x: PAGE_WIDTH - MARGIN,
        y,
      },
      thickness: 1,
      color: COLORS.border,
    })

    y -= 12

    // =====================================
    // 8. INFORMACIÓN GENERAL
    // =====================================

    drawSection('INFORMACION GENERAL')

    drawField(
      'Documento',
      certificate.room.document.name
    )

    drawField(
      'Firmante',
      certificate.signerName
    )

    drawField(
      'Correo',
      certificate.signerEmail
    )

    drawField(
      'ID de certificado',
      certificate.id
    )

    drawField(
      'ID de sala',
      certificate.roomId
    )

    drawField(
      'Firmado',
      new Date(
        certificate.signedAt
      ).toLocaleString('es-CO')
    )

    drawField(
      'Generado',
      new Date(
        certificate.createdAt
      ).toLocaleString('es-CO')
    )

    drawField(
      'Direccion IP',
      certificate.ipAddress
    )

    // =====================================
    // 9. ESTADO DEL CERTIFICADO
    // =====================================

    drawSection('ESTADO DEL CERTIFICADO')

    ensureSpace(45)

    page.drawRectangle({
      x: MARGIN,
      y: y - 6,
      width: 110,
      height: 20,
      color: valid
        ? COLORS.greenBg
        : COLORS.redBg,
    })

    page.drawText(
      valid ? 'VALIDO' : 'INVALIDO',
      {
        x: MARGIN + 35,
        y,
        size: 12,
        font: boldFont,
        color: valid
          ? COLORS.green
          : COLORS.red,
      }
    )

    y -= 40

    // =====================================
    // 10. VERIFICACIÓN DE INTEGRIDAD
    // =====================================

    drawSection('VERIFICACION DE INTEGRIDAD')

    drawField(
      'Integridad del documento',
      documentHashMatch
        ? 'CORRECTA'
        : 'NO CONFIRMADA',
      documentHashMatch
        ? COLORS.green
        : COLORS.red
    )

    drawField(
      'Integridad de respuestas',
      responseHashMatch
        ? 'CORRECTA'
        : 'NO CONFIRMADA',
      responseHashMatch
        ? COLORS.green
        : COLORS.red
    )

    // =====================================
    // 11. HASH DEL DOCUMENTO
    // =====================================

    drawSection('HASH DEL DOCUMENTO')

    drawHash(
      certificate.documentHash
    )

    // =====================================
    // 12. HASH DE RESPUESTAS
    // =====================================

    drawSection('HASH DE RESPUESTAS')

    drawHash(
      certificate.responseHash
    )

    // =====================================
    // 13. INFORMACIÓN DEL DISPOSITIVO
    // =====================================

    drawSection('INFORMACION DEL DISPOSITIVO')

    drawField(
      'Navegador',
      `${browser.name ?? 'No disponible'} ${
        browser.version ?? ''
      }`
    )

    drawField(
      'Sistema operativo',
      `${os.name ?? 'No disponible'} ${
        os.version ?? ''
      }`
    )

    drawField(
      'Dispositivo',
      device.type ?? 'Desktop'
    )

    // =====================================
    // 14. QR Y ENLACE DE VERIFICACIÓN
    // =====================================

    drawSection('VERIFICACION DEL CERTIFICADO')

    draw(
      'Utilice el codigo QR o el enlace para comprobar la integridad del certificado.',
      11
    )

    y -= 10

    const qrSize = 130

    // Reservar espacio para el QR y su título.
    ensureSpace(qrSize + 40)

    drawCentered(
      'QR de verificación',
      11,
      boldFont,
      COLORS.heading
    )

    y -= 7

    page.drawImage(qrImage, {
      x: (PAGE_WIDTH - qrSize) / 2,
      y: y - qrSize,
      width: qrSize,
      height: qrSize,
    })

    y -= qrSize + 25

    draw(
      'Enlace de verificacion:',
      11,
      MARGIN,
      {
        selectedFont: boldFont,
      }
    )

    draw(
      verifyUrl,
      9,
      MARGIN + 10,
      {
        color: COLORS.muted,
        lineHeight: 15,
      }
    )

    y -= 10

    // =====================================
    // 15. AVISO LEGAL
    // =====================================

    drawSection('AVISO LEGAL')

    draw(
      'Este certificado registra la finalizacion del documento dentro de Doc-Editor.',
      10
    )

    y -= 8

    draw(
      'La integridad del documento y sus respuestas se comprueba mediante comparaciones criptograficas SHA-256.',
      10
    )

    y -= 8

    draw(
      'Si los datos actuales no coinciden con los hashes registrados, la verificacion de integridad fallara.',
      10
    )

    y -= 8

    draw(
      'Este certificado no sustituye por si solo una firma digital certificada.',
      10
    )

    // =====================================
    // 16. PIE DE PÁGINA
    // =====================================

    ensureSpace(95)

    y -= 15

    page.drawLine({
      start: {
        x: MARGIN,
        y,
      },
      end: {
        x: PAGE_WIDTH - MARGIN,
        y,
      },
      thickness: 1,
      color: COLORS.border,
    })

    y -= 25

    drawCentered(
      'Certificado generado automaticamente por Doc-Editor.',
      10,
      font,
      COLORS.muted
    )

    drawCentered(
      'Verifique su integridad mediante el codigo QR o la URL incluida.',
      10,
      font,
      COLORS.muted
    )

    // GENERAR RESPUESTA PDF
    const documentName = certificate.room.document.name

    const cleanName = documentName
      .replace(/\.pdf$/i, '')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .trim() || 'documento'

    const downloadName = `Certificado-${cleanName}.pdf`

    const bytes = await pdf.save()

    return new Response(
      new Uint8Array(bytes),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${downloadName}"`,
          'Cache-Control': 'private, no-store, max-age=0',
        },
      }
    )

  } catch (error) {
    console.error(
      'ERROR GENERANDO CERTIFICADO PDF:',
      error
    )

    return Response.json(
      {
        error:
          'No fue posible generar el certificado PDF.',
      },
      {
        status: 500,
      }
    )
  }
}