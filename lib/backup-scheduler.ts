import cron from 'node-cron'
import { spawn } from 'child_process'
import path from 'path'

import { logSystemError } from '@/lib/error-logger'

declare global {
  var backupSchedulerStarted: boolean | undefined
}

let backupRunning = false

function executeBackup(): Promise<void> {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(
      process.cwd(),
      'scripts',
      'backup.ps1'
    )

    const backupProcess = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-File',
        scriptPath,
      ],
      {
        windowsHide: true,
      }
    )

    backupProcess.stdout.on('data', (data) => {
      console.log(
        '[BACKUP]',
        data.toString()
      )
    })

    backupProcess.stderr.on('data', (data) => {
      console.error(
        '[BACKUP ERROR]',
        data.toString()
      )
    })

    backupProcess.on('error', reject)

    backupProcess.on('close', (code) => {
      if (code === 0) {
        resolve()
      } else {
        reject(
          new Error(
            `El respaldo terminó con código ${code}`
          )
        )
      }
    })
  })
}

export function startBackupScheduler() {
  if (globalThis.backupSchedulerStarted) {
    return
  }

  cron.schedule(
    '0 2 * * 0',
    async () => {
      if (backupRunning) {
        console.warn(
          '[BACKUP] Ya existe un respaldo en ejecución.'
        )
        return
      }

      backupRunning = true

      try {
        console.log(
          '[BACKUP] Iniciando respaldo semanal.'
        )

        await executeBackup()

        console.log(
          '[BACKUP] Respaldo semanal completado.'
        )

      } catch (error) {
        console.error(
          '[BACKUP] Error ejecutando respaldo:',
          error
        )

        await logSystemError({
          module: 'BACKUP',
          operation: 'WEEKLY_BACKUP',
          message:
            'No fue posible completar el respaldo semanal.',
          severity: 'CRITICAL',
        })

      } finally {
        backupRunning = false
      }
    },
    {
      timezone: 'America/Bogota',
    }
  )

  globalThis.backupSchedulerStarted = true

  console.log(
    '[BACKUP] Programado los domingos a las 02:00.'
  )
}