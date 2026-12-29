'use client'

import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts'

type ActivityDay = {
  day: number
  documents: number
  roomsCreated: number
  roomsCompleted: number
  flows: number
  documentsDeleted: number
  roomsDeleted: number
  total: number
}

type Props = {
  data: ActivityDay[]
}

export default function DocumentActivityChart({
  data,
}: Props) {
  return (
  <div className="w-full h-56 lg:h-full min-h-0">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{
            top: 10,
            right: 15,
            left: -20,
            bottom: 5,
          }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="#e5e7eb"
          />

          <XAxis
            dataKey="day"
            tick={{ fontSize: 11 }}
          />

          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11 }}
          />

          <Tooltip />

          <Legend />

          <Line
            type="monotone"
            dataKey="documents"
            name="Documentos"
            stroke="#2563eb"
            strokeWidth={2}
            dot={false}
          />

          <Line
            type="monotone"
            dataKey="roomsCreated"
            name="Salas creadas"
            stroke="#f59e0b"
            strokeWidth={2}
            dot={false}
          />

          <Line
            type="monotone"
            dataKey="roomsCompleted"
            name="Salas finalizadas"
            stroke="#16a34a"
            strokeWidth={2}
            dot={false}
          />

          <Line
            type="monotone"
            dataKey="flows"
            name="Flows"
            stroke="#9333ea"
            strokeWidth={2}
            dot={false}
          />

          <Line
            type="monotone"
            dataKey="documentsDeleted"
            name="Documentos eliminados"
            stroke="#ef4444"
            strokeWidth={2}
            dot={false}
          />

          <Line
            type="monotone"
            dataKey="roomsDeleted"
            name="Salas eliminadas"
            stroke="#ea580c"
            strokeWidth={2}
            dot={false}
          />

        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}