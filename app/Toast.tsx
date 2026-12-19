'use client'

import { useCallback, useEffect, useState } from 'react'

export type TipoToast = 'error' | 'success' | 'info' | 'warning'
type Aviso = { mensaje: string; tipo: TipoToast }
const estilos: Record<TipoToast, string> = {
  error: 'bg-red-700 text-white',
  success: 'bg-green-700 text-white',
  info: 'bg-blue-700 text-white',
  warning: 'bg-amber-100 text-amber-950',
}

export function useToast() {
  const [aviso, setAviso] = useState<Aviso | null>(null)
  const mostrarToast = useCallback((mensaje: string, tipo: TipoToast = 'info') => setAviso({ mensaje, tipo }), [])
  const cerrarToast = useCallback(() => setAviso(null), [])
  useEffect(() => {
    if (!aviso) return
    const timer = window.setTimeout(cerrarToast, 5000)
    return () => window.clearTimeout(timer)
  }, [aviso, cerrarToast])
  return { aviso, mostrarToast, cerrarToast }
}

export function Toast({ aviso, onCerrar }: { aviso: Aviso | null; onCerrar: () => void }) {
  if (!aviso) return null
  return (
    <div role={aviso.tipo === 'error' ? 'alert' : 'status'} className={`fixed bottom-4 right-4 z-50 flex max-w-sm items-center gap-4 rounded-xl px-4 py-3 shadow-lg ${estilos[aviso.tipo]}`}>
      <span>{aviso.mensaje}</span>
      <button type="button" onClick={onCerrar} aria-label="Cerrar aviso">×</button>
    </div>
  )
}
