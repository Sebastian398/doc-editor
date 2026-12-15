import { Server } from 'socket.io'

const io = new Server(4000, {
  cors: {
    origin: '*',
  },
})

io.on('connection', (socket) => {

  console.log(`Cliente conectado: ${socket.id}`)

  socket.on('dashboard-updated', () => {
    io.emit('dashboard-updated')
  })

  socket.on('join-room', (roomId) => {
    socket.join(roomId)

    console.log(
      `${socket.id} unido a sala ${roomId}`
    )
  })

  socket.on('room-updated', (payload) => {

    if (
      !payload ||
      typeof payload.roomId !== 'string'
    ) {
      return
    }

    io.to(payload.roomId).emit(
      'room-updated',
      {
        roomId: payload.roomId,
      }
    )

  })

  socket.on('field-updated', (data) => {

    socket.to(data.roomId).emit(
      'field-updated',
      data
    )

  })

  socket.on('flow-updated', () => {
    io.emit('flow-updated')
  })

  socket.on('disconnect', () => {
    console.log(
      `Cliente desconectado: ${socket.id}`
    )
  })

})