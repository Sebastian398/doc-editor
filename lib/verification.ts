import fs from 'fs/promises'
import path from 'path'

import { prisma } from '@/lib/db'
import { sha256, hashResponses } from '@/lib/crypto'

export async function verifyCertificateIntegrity(
  roomId: string
) {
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
    return null
  }

  // =====================================
  // LOCALIZAR DOCUMENTO
  // =====================================

  const publicDirectory =
    path.resolve(process.cwd(), 'public')

  const relativePath =
    certificate.room.document.fileUrl
      .replace(/^\/+/, '')

  const filePath =
    path.resolve(publicDirectory, relativePath)

  if (
    !filePath.startsWith(
      publicDirectory + path.sep
    )
  ) {
    throw new Error(
      'Ruta de documento inválida'
    )
  }

  // =====================================
  // HASH ACTUAL DEL DOCUMENTO
  // =====================================

  const pdfBuffer =
    await fs.readFile(filePath)

  const currentDocumentHash =
    sha256(
      pdfBuffer.toString('base64')
    )

  // =====================================
  // HASH ACTUAL DE RESPUESTAS
  // =====================================

  const responses =
    await prisma.response.findMany({
      where: {
        roomId,
      },

      select: {
        roomId: true,
        fieldId: true,
        value: true,
      },
    })

  const currentResponseHash =
    hashResponses(responses)

  // =====================================
  // COMPARACIONES
  // =====================================

  const documentHashMatch =
    currentDocumentHash ===
    certificate.documentHash

  const responseHashMatch =
    currentResponseHash ===
    certificate.responseHash

  const roomCompleted =
    certificate.room.isCompleted

  const valid =
    documentHashMatch &&
    responseHashMatch &&
    roomCompleted

  return {
    certificate,
    valid,
    documentHashMatch,
    responseHashMatch,
    roomCompleted,
  }
}