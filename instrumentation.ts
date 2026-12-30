export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {

    // CRON DE PAPELERA
    const { startTrashScheduler } =
      await import('@/lib/trash-scheduler')

    startTrashScheduler()

    // CRON DE RESPALDOS
    const { startBackupScheduler } =
      await import('@/lib/backup-scheduler')

    startBackupScheduler()
  }
}