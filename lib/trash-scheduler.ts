import cron from 'node-cron'

declare global {
  var trashSchedulerStarted: boolean | undefined
}

export function startTrashScheduler() {
  if (globalThis.trashSchedulerStarted) {
    return
  }

  const secret = process.env.CRON_SECRET

  const baseUrl = process.env.NEXTAUTH_URL

  if (!secret || !baseUrl) {
    console.error(
      'CRON_SECRET o NEXTAUTH_URL no configurados.'
    )
    return
  }

  let running = false
  cron.schedule(
    '0 2 * * *',
    async () => {
  if (running) {
    console.log(
      '[TRASH CRON] Limpieza anterior en ejecución.'
    )
    return
  }

  running = true

  try {
    const response = await fetch(
      `${baseUrl}/api/cron/cleanup-trash`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
        },
      }
    )

    if (!response.ok) {
      throw new Error(
        `Error HTTP ${response.status}`
      )
    }

    const result = await response.json()

    if (result.success === false) {
        console.error(
            '[TRASH CRON] Limpieza con errores:',
            result
        )
    } else {
        console.log(
            '[TRASH CRON] Limpieza completada:',
            result
        )
    }

  } catch (error) {
    console.error(error)

  } finally {
    running = false
  }
},
    {
      timezone: 'America/Bogota',
    }
  )

  globalThis.trashSchedulerStarted = true

  console.log(
    '[TRASH CRON] Programado diariamente a las 02:00'
  )
}