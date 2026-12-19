'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ConfirmModal } from './ConfirmModal'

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

type Confirmacion = { mensaje: string; titulo: string; destructivo: boolean; resolver: (valor: boolean) => void }
type Avisos = {
  mostrarToast: (mensaje: string, tipo?: TipoToast) => void
  confirmar: (mensaje: string, destructivo?: boolean) => Promise<boolean>
}
const AvisosContext = createContext<Avisos | null>(null)

export function useAvisos() {
  const avisos = useContext(AvisosContext)
  if (!avisos) throw new Error('Falta el proveedor de avisos')
  return avisos
}

export function AvisosProvider({ children }: { children: ReactNode }) {
  const { aviso, mostrarToast, cerrarToast } = useToast()
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null)
  const pendiente = useRef<Confirmacion | null>(null)
  const confirmar = useCallback((mensaje: string, destructivo = true) => new Promise<boolean>(resolver => {
    pendiente.current?.resolver(false)
    const nueva = { mensaje, titulo: 'Confirmar acción', destructivo, resolver }
    pendiente.current = nueva
    setConfirmacion(nueva)
  }), [])
  const resolver = useCallback((valor: boolean) => {
    pendiente.current?.resolver(valor)
    pendiente.current = null
    setConfirmacion(null)
  }, [])
  useEffect(() => () => { pendiente.current?.resolver(false) }, [])
  return (
    <AvisosContext.Provider value={{ mostrarToast, confirmar }}>
      {children}
      <Toast aviso={aviso} onCerrar={cerrarToast} />
      <ConfirmModal abierto={!!confirmacion} titulo={confirmacion?.titulo || ''} mensaje={confirmacion?.mensaje || ''}
        destructivo={confirmacion?.destructivo} onConfirmar={() => resolver(true)} onCancelar={() => resolver(false)} />
    </AvisosContext.Provider>
  )
}
