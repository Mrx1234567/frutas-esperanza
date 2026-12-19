'use client'

export function ConfirmModal({ abierto, titulo, mensaje, onConfirmar, onCancelar, destructivo = false }: {
  abierto: boolean
  titulo: string
  mensaje: string
  onConfirmar: () => void
  onCancelar: () => void
  destructivo?: boolean
}) {
  if (!abierto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-label={titulo} className="w-full max-w-sm space-y-4 rounded-xl bg-white p-6 shadow-lg">
        <h2 className="text-lg font-bold">{titulo}</h2>
        <p className="text-sm text-gray-600">{mensaje}</p>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onCancelar} className="rounded-lg bg-gray-100 px-4 py-2">Cancelar</button>
          <button type="button" onClick={onConfirmar} className={`rounded-lg px-4 py-2 font-bold text-white ${destructivo ? 'bg-red-700' : 'bg-green-700'}`}>Confirmar</button>
        </div>
      </div>
    </div>
  )
}
