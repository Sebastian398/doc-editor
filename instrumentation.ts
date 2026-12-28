export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startTrashScheduler } =
      await import('@/lib/trash-scheduler')

    startTrashScheduler()
  }
}