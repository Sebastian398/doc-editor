'use client'

import { useState } from 'react'

import {
  X,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  FileText,
  Users,
  ShieldCheck,
  Workflow,
  PenTool,
  Award,
  Trash2,
} from 'lucide-react'

type Role = 'ADMIN' | 'MANAGER' | 'USER'

type TutorialStep = {
  title: string
  description: string
  icon: React.ElementType
  color: string
}

const commonSteps: TutorialStep[] = [
  {
    title: 'Documentos',
    description:
      'Desde el Dashboard puedes consultar tus documentos, abrir el editor y crear salas para diligenciarlos.',
    icon: FileText,
    color: 'bg-blue-100 text-blue-700',
  },
  {
    title: 'Salas',
    description:
      'Cada sala permite diligenciar los campos de un documento y consultar su estado.',
    icon: PenTool,
    color: 'bg-purple-100 text-purple-700',
  },
  {
    title: 'Flows',
    description:
      'Los Flows permiten organizar varias salas dentro de un mismo proceso.',
    icon: Workflow,
    color: 'bg-cyan-100 text-cyan-700',
  },
  {
    title: 'Certificados',
    description:
      'Al finalizar una sala puedes consultar su certificado y verificar la integridad de la información.',
    icon: Award,
    color: 'bg-green-100 text-green-700',
  },
]

const adminSteps: TutorialStep[] = [
  {
    title: 'Administración de usuarios',
    description:
      'Desde Usuarios puedes gestionar las cuentas y asignar roles.',
    icon: Users,
    color: 'bg-indigo-100 text-indigo-700',
  },
  {
    title: 'Auditoría',
    description:
      'Consulta el historial de creación, finalización, restauración, eliminación y cambios de rol.',
    icon: ShieldCheck,
    color: 'bg-amber-100 text-amber-700',
  },
]

const managerSteps: TutorialStep[] = [
  {
    title: 'Papelera',
    description:
      'Puedes recuperar documentos y salas eliminados durante el periodo de conservación permitido.',
    icon: Trash2,
    color: 'bg-orange-100 text-orange-700',
  },
]

const userSteps: TutorialStep[] = [
  {
    title: 'Diligenciamiento',
    description:
      'Abre el enlace de una sala asignada, completa sus campos y revisa la información antes de finalizar.',
    icon: PenTool,
    color: 'bg-purple-100 text-purple-700',
  },
]

function getSteps(role: Role): TutorialStep[] {
  if (role === 'ADMIN') {
    return [...commonSteps, ...adminSteps]
  }

  if (role === 'MANAGER') {
    return [...commonSteps, ...managerSteps]
  }

  return userSteps
}

export default function RoleTutorial({
  role,
  onClose,
}: {
  role: Role
  onClose: () => void
}) {
  const [step, setStep] = useState(0)

  const steps = getSteps(role)
  const current = steps[step]
  const Icon = current.icon

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tutorial de Doc Editor"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">

        <div className="flex items-center justify-between px-6 py-5 border-b">

          <div className="flex items-center gap-3">
            <div className="bg-blue-100 text-blue-700 p-2 rounded-xl">
              <BookOpen size={22} />
            </div>

            <div>
              <h2 className="text-xl font-bold text-gray-800">
                Guía de Doc Editor
              </h2>

              <p className="text-xs text-gray-500">
                Paso {step + 1} de {steps.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar tutorial"
            className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"
          >
            <X size={20} />
          </button>

        </div>

        <div className="px-6 py-8 text-center">

          <div
            className={`
              w-20 h-20
              rounded-2xl
              flex items-center justify-center
              mx-auto mb-5
              ${current.color}
            `}
          >
            <Icon size={38} />
          </div>

          <h3 className="text-2xl font-bold text-gray-800 mb-3">
            {current.title}
          </h3>

          <p className="text-gray-600 leading-relaxed">
            {current.description}
          </p>

          <div className="flex justify-center gap-2 mt-7">
            {steps.map((_, index) => (
              <span
                key={index}
                className={`
                  h-2 rounded-full transition-all
                  ${index === step
                    ? 'w-8 bg-blue-500'
                    : 'w-2 bg-gray-200'}
                `}
              />
            ))}
          </div>

        </div>

        <div className="flex justify-between items-center px-6 py-5 border-t bg-gray-50">

          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep(s => s - 1)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-gray-600 hover:bg-gray-200 disabled:opacity-40"
          >
            <ChevronLeft size={18} />
            Anterior
          </button>

          {step === steps.length - 1 ? (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 font-semibold"
            >
              Finalizar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setStep(s => s + 1)}
              className="flex items-center gap-2 px-5 py-2 rounded-lg bg-blue-100 text-blue-700 hover:bg-blue-200 font-semibold"
            >
              Siguiente
              <ChevronRight size={18} />
            </button>
          )}

        </div>

      </div>
    </div>
  )
}