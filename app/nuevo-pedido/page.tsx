'use client'
import { useAvisos } from '../Toast'

import { useEffect, useState, useMemo, Suspense } from 'react'
import { createClient } from '../../lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import ClientWrapper from '../ClientWrapper'

function NuevoPedidoForm() {
  const { mostrarToast, confirmar } = useAvisos()
  const router = useRouter()
  const searchParams = useSearchParams()
  const pedidoId = searchParams.get('pedidoId')
  const esEdicion = !!pedidoId

  const supabase = useMemo(() => createClient(), [])

  const [clientes, setClientes] = useState<any[]>([])
  const [productos, setProductos] = useState<any[]>([])
  const [loteId, setLoteId] = useState('')
  
  const [clienteId, setClienteId] = useState('')
  const [franjaEntrega, setFranjaEntrega] = useState('mañana')
  const [notas, setNotas] = useState('')
  
  // Estados para cantidades
  const [cantidades, setCantidades] = useState<{ [key: string]: number }>({})
  const [cantidadesSueltas, setCantidadesSueltas] = useState<{ [key: string]: number }>({})
  const [cantidadesOriginales, setCantidadesOriginales] = useState<{ [key: string]: number }>({})
  
  const [cargando, setCargando] = useState(false)
  const [cargandoPedido, setCargandoPedido] = useState(true)
  const [revisandoCliente, setRevisandoCliente] = useState(false)
  const [total, setTotal] = useState(0)

  useEffect(() => {
    setCargandoPedido(true)
    void cargarDatos().finally(() => setCargandoPedido(false))
  }, [pedidoId])

  async function buscarPedidoCliente(idCliente: string) {
    const { data, error } = await supabase.from('pedidos').select('id')
      .eq('lote_id', loteId).eq('cliente_id', idCliente).neq('estado', 'cancelado')
      .order('id', { ascending: false }).limit(2)
    if (error) throw new Error(error.message)
    return data || []
  }

  async function abrirPedidoExistente(idCliente: string) {
    const existentes = await buscarPedidoCliente(idCliente)
    if (!existentes.length) return false
    if (existentes.length > 1) mostrarToast('Hay varios pedidos previos. Se abrirá el más reciente.', 'warning')
    if (await confirmar('Este cliente ya tiene un pedido en este lote. ¿Quieres editarlo en lugar de crear uno nuevo?', false)) {
      setCargandoPedido(true)
      router.replace('/nuevo-pedido?pedidoId=' + existentes[0].id)
      mostrarToast('Abriendo el pedido existente.', 'info')
    } else {
      setClienteId('')
    }
    return true
  }

  async function seleccionarCliente(idCliente: string) {
    setClienteId(idCliente)
    if (!idCliente || !loteId || esEdicion) return
    setRevisandoCliente(true)
    try {
      await abrirPedidoExistente(idCliente)
    } catch (error) {
      setClienteId('')
      mostrarToast('No se pudo comprobar el pedido existente: ' + (error instanceof Error ? error.message : ''), 'error')
    } finally {
      setRevisandoCliente(false)
    }
  }

  async function cargarDatos() {
    // 1. Cargar clientes
    const { data: clientesData } = await supabase.from('clientes').select('*, zonas_entrega(nombre)').order('nombre')
    if (clientesData) setClientes(clientesData)

    // 2. Limitar los productos a los incluidos en el lote correspondiente.
    let loteProductosId: number | string | null = null
    if (!esEdicion) {
      const { data: loteActual } = await supabase.from('lotes').select('id').eq('estado', 'abierto').order('id', { ascending: false }).limit(1).maybeSingle()
      loteProductosId = loteActual?.id ?? null
      setLoteId(loteProductosId?.toString() || '')
    } else {
      const { data: pedidoActual } = await supabase.from('pedidos').select('lote_id').eq('id', pedidoId).maybeSingle()
      loteProductosId = pedidoActual?.lote_id ?? null
    }

    let productosData: any[] = []
    if (loteProductosId !== null) {
      const { data: loteItems } = await supabase.from('lote_items').select('producto_id').eq('lote_id', loteProductosId)
      const productoIds = [...new Set((loteItems || []).map(item => item.producto_id))]
      if (productoIds.length > 0) {
        const { data } = await supabase.from('productos').select('*').in('id', productoIds).order('id')
        productosData = data || []
      }
    }
    if (productosData) {
      setProductos(productosData)
      const inicial: { [key: string]: number } = {}
      const inicialSueltas: { [key: string]: number } = {}
      productosData.forEach(p => {
        inicial[p.id] = 0
        inicialSueltas[p.id] = 0
      })
      setCantidades(inicial)
      setCantidadesSueltas(inicialSueltas)
      setCantidadesOriginales(inicial)
    }

    // 3. Lógica de Lote y Edición
    if (esEdicion) {
      const { data: pedidoData } = await supabase
        .from('pedidos')
        .select(`*, pedido_items(producto_id, cantidad_promos)`)
        .eq('id', pedidoId)
        .single()

      if (pedidoData) {
        setClienteId(pedidoData.cliente_id.toString())
        setLoteId(pedidoData.lote_id.toString())
        setFranjaEntrega(pedidoData.franja_entrega || 'mañana')
        setNotas(pedidoData.notas || '')

        const cantTemp: { [key: string]: number } = {}
        const cantSueltasTemp: { [key: string]: number } = {}

        pedidoData.pedido_items.forEach((item: any) => {
          // La fracción representa unidades sueltas de la promoción.
          if (item.cantidad_promos % 1 !== 0) {
            const promosEnteras = Math.floor(item.cantidad_promos)
            const fraccion = item.cantidad_promos - promosEnteras
            const producto = productosData.find(p => p.id === item.producto_id)
            const sueltas = Math.round(fraccion * (producto?.unidades_por_promo || 1))
            
            cantTemp[item.producto_id] = promosEnteras
            cantSueltasTemp[item.producto_id] = sueltas
          } else {
            cantTemp[item.producto_id] = item.cantidad_promos
            cantSueltasTemp[item.producto_id] = 0
          }
        })

        setCantidades(prev => ({ ...prev, ...cantTemp }))
        setCantidadesSueltas(prev => ({ ...prev, ...cantSueltasTemp }))
        setCantidadesOriginales(cantTemp)
      }
    }
  }

  // Recalcular total considerando las sueltas
  useEffect(() => {
    let nuevoTotal = 0
    productos.forEach(prod => {
      const cantPromo = cantidades[prod.id] || 0
      const cantSuelta = cantidadesSueltas[prod.id] || 0
      
      nuevoTotal += cantPromo * prod.precio_promo
      if (prod.precio_unitario != null && cantSuelta > 0) {
        nuevoTotal += cantSuelta * Number(prod.precio_unitario)
      }
    })
    setTotal(nuevoTotal)
  }, [cantidades, cantidadesSueltas, productos])

  const cambiarCantidad = (prodId: string, delta: number, esSuelta: boolean = false) => {
    if (esSuelta) {
      setCantidadesSueltas(prev => {
        const nueva = (prev[prodId] || 0) + delta
        return { ...prev, [prodId]: nueva < 0 ? 0 : nueva }
      })
    } else {
      setCantidades(prev => {
        const nueva = (prev[prodId] || 0) + delta
        return { ...prev, [prodId]: nueva < 0 ? 0 : nueva }
      })
    }
  }

  async function guardarPedido(e: React.FormEvent) {
    e.preventDefault()
    if (!clienteId || !loteId) return mostrarToast('Selecciona un cliente y asegúrate de tener un lote abierto.', 'warning')
    
    setCargando(true)

    if (!esEdicion) {
      try {
        if (await abrirPedidoExistente(clienteId)) {
          setCargando(false)
          return
        }
      } catch (error) {
        mostrarToast('No se pudo comprobar el pedido existente: ' + (error instanceof Error ? error.message : ''), 'error')
        setCargando(false)
        return
      }
    }

    // Preparamos los items para insertar
    const itemsAInsertar: any[] = []
    
    productos.forEach(p => {
      const cantPromo = cantidades[p.id] || 0
      const cantSuelta = cantidadesSueltas[p.id] || 0
      
      if (cantPromo > 0 || cantSuelta > 0) {
        let cantidadTotal = cantPromo
        
        if (p.precio_unitario != null && cantSuelta > 0) {
          cantidadTotal += cantSuelta / (p.unidades_por_promo || 1)
        }

        itemsAInsertar.push({
          producto_id: p.id,
          cantidad_promos: cantidadTotal,
          precio_unitario: p.precio_promo,
          subtotal: (cantPromo * p.precio_promo) + (p.precio_unitario != null ? cantSuelta * Number(p.precio_unitario) : 0)
        })
      }
    })

    if (itemsAInsertar.length === 0) {
      mostrarToast('Selecciona al menos una fruta.', 'warning')
      setCargando(false)
      return
    }

    if (esEdicion) {
      // --- MODO EDICIÓN ---
      const { data: lineasAnteriores, error: lecturaError } = await supabase
        .from('pedido_items')
        .select('id, producto_id, cantidad_promos, precio_unitario, subtotal, embolsado')
        .eq('pedido_id', pedidoId)

      if (lecturaError) {
        mostrarToast('No se pudieron leer las líneas anteriores: ' + lecturaError.message, 'error')
        setCargando(false)
        return
      }

      const embolsadoAnterior = new Map((lineasAnteriores || []).map(item => [
        item.producto_id,
        { cantidad: Math.round(Number(item.cantidad_promos) * 100), embolsado: item.embolsado === true }
      ]))

      const { error: pedidoError } = await supabase
        .from('pedidos')
        .update({ franja_entrega: franjaEntrega, notas: notas })
        .eq('id', pedidoId)

      if (pedidoError) {
        mostrarToast('Error al actualizar pedido: ' + pedidoError.message, 'error')
        setCargando(false)
        return
      }

      const lineasNuevas = itemsAInsertar.map(item => {
          const anterior = embolsadoAnterior.get(item.producto_id)
          return {
            ...item,
            pedido_id: pedidoId,
            embolsado: !!anterior && anterior.cantidad === Math.round(Number(item.cantidad_promos) * 100) && anterior.embolsado
          }
      })

      // Actualizar las líneas existentes evita conflictos con un posible UNIQUE por pedido y producto.
      const actualizadas: NonNullable<typeof lineasAnteriores> = []
      const insertadas: number[] = []
      const restaurarLineas = async () => {
        const errores: string[] = []
        if (insertadas.length) {
          const { error } = await supabase.from('pedido_items').delete().in('id', insertadas)
          if (error) errores.push(error.message)
        }
        for (const anterior of actualizadas) {
          const { id, ...datos } = anterior
          const { error } = await supabase.from('pedido_items').update(datos).eq('id', id)
          if (error) errores.push(error.message)
        }
        return errores
      }
      try {
        for (const linea of lineasNuevas) {
          const anterior = lineasAnteriores?.find(item => item.producto_id === linea.producto_id)
          if (anterior) {
            const { error } = await supabase.from('pedido_items').update(linea).eq('id', anterior.id)
            if (error) throw new Error(error.message)
            actualizadas.push(anterior)
          } else {
            const { data, error } = await supabase.from('pedido_items').insert(linea).select('id').single()
            if (error || !data) throw new Error(error?.message || 'No se recibió el identificador de la línea')
            insertadas.push(data.id)
          }
        }
        const productosNuevos = new Set(lineasNuevas.map(item => item.producto_id))
        const eliminadas = (lineasAnteriores || []).filter(item => !productosNuevos.has(item.producto_id)).map(item => item.id)
        if (eliminadas.length) {
          const { error } = await supabase.from('pedido_items').delete().in('id', eliminadas)
          if (error) throw new Error(error.message)
        }
        mostrarToast('¡Pedido actualizado con éxito!', 'success')
        router.push(`/pedido/${pedidoId}`)
      } catch (error) {
        const erroresRestauracion = await restaurarLineas()
        mostrarToast(`No se pudo guardar el pedido. ${error instanceof Error ? error.message : ''} ${erroresRestauracion.length ? 'No se pudieron restaurar todas las líneas. Revisa el pedido: ' + erroresRestauracion.join(', ') : 'Se restauraron las líneas anteriores.'}`, 'error')
      }

    } else {
      // --- MODO NUEVO ---
      const { data: pedidoData, error: pedidoError } = await supabase
        .from('pedidos')
        .insert([{ 
          cliente_id: clienteId, 
          lote_id: loteId, 
          franja_entrega: franjaEntrega,
          notas: notas,
          estado: 'apartado'
        }])
        .select()
        .single()

      if (pedidoError) {
        mostrarToast('Error al crear pedido: ' + pedidoError.message, 'error')
        setCargando(false)
        return
      }

      const { error: itemsError } = await supabase.from('pedido_items').insert(
        itemsAInsertar.map(item => ({ ...item, pedido_id: pedidoData.id }))
      )
      
      if (itemsError) {
        mostrarToast('Error al guardar items: ' + itemsError.message, 'error')
      } else {
        mostrarToast('¡Pedido guardado con éxito!', 'success')
        router.push('/')
      }
    }
    setCargando(false)
  }

  return (
    <ClientWrapper>
      <div className="max-w-3xl mx-auto p-4">
        <h1 className="text-2xl font-bold text-gray-800 mb-6">
          {esEdicion ? 'Editar Pedido' : 'Nuevo Pedido'}
        </h1>

        <form onSubmit={guardarPedido} className="space-y-6">
          
          <div className="bg-white p-4 rounded-xl shadow-sm border space-y-4">
            <div className="flex flex-col">
              <label className="text-sm font-medium text-gray-700 mb-1">Cliente</label>
              <select 
                value={clienteId} 
                onChange={(e) => void seleccionarCliente(e.target.value)}
                className="border p-3 rounded-lg bg-white"
                required
                disabled={esEdicion || revisandoCliente || cargandoPedido}
              >
                <option value="">-- Seleccionar Cliente --</option>
                {clientes.map(c => (
                  <option key={c.id} value={c.id}>{c.nombre} {c.zonas_entrega ? `(${c.zonas_entrega.nombre})` : ''}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col">
              <label className="text-sm font-medium text-gray-700 mb-1">Franja de Entrega</label>
              <select 
                value={franjaEntrega} 
                onChange={(e) => setFranjaEntrega(e.target.value)}
                className="border p-3 rounded-lg bg-white"
              >
                <option value="mañana">Mañana (antes del trabajo)</option>
                <option value="tarde">Tarde (después de las 6pm)</option>
                <option value="esta semana">En el transcurso de la semana</option>
              </select>
            </div>
          </div>

          {/* Productos */}
          <div className="bg-white p-4 rounded-xl shadow-sm border">
            <h2 className="font-semibold text-gray-700 mb-3">Productos</h2>
            <div className="space-y-3">
              {productos.map(prod => {
                const cantActual = cantidades[prod.id] || 0
                const cantSueltaActual = cantidadesSueltas[prod.id] || 0
                const vendeSuelto = prod.precio_unitario != null

                return (
                  <div key={prod.id} className="p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <p className="font-medium text-gray-800">{prod.nombre}</p>
                        <p className="text-sm text-gray-500">
                          ${prod.precio_promo.toFixed(2)} {prod.unidades_por_promo > 1 ? `(Promo de ${prod.unidades_por_promo})` : '(Libra/Cajita)'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <button type="button" onClick={() => cambiarCantidad(prod.id, -1)} className="w-10 h-10 bg-white border rounded-lg text-xl font-bold text-gray-600 hover:bg-gray-100">-</button>
                        <span className="w-8 text-center font-bold text-lg">{cantActual}</span>
                        <button type="button" onClick={() => cambiarCantidad(prod.id, 1)} className="w-10 h-10 bg-green-100 border border-green-300 rounded-lg text-xl font-bold text-green-700 hover:bg-green-200">+</button>
                      </div>
                    </div>

                    {vendeSuelto && (
                      <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-200">
                        <p className="text-sm font-medium text-gray-600">Unidades sueltas (${Number(prod.precio_unitario).toFixed(2)} c/u)</p>
                        <div className="flex items-center gap-3">
                          <button type="button" onClick={() => cambiarCantidad(prod.id, -1, true)} className="w-8 h-8 bg-white border rounded-lg text-lg font-bold text-gray-600 hover:bg-gray-100">-</button>
                          <span className="w-6 text-center font-bold text-md">{cantSueltaActual}</span>
                          <button type="button" onClick={() => cambiarCantidad(prod.id, 1, true)} className="w-8 h-8 bg-blue-100 border border-blue-300 rounded-lg text-lg font-bold text-blue-700 hover:bg-blue-200">+</button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* Notas y Total */}
          <div className="bg-white p-4 rounded-xl shadow-sm border space-y-4">
            <div className="flex flex-col">
              <label className="text-sm font-medium text-gray-700 mb-1">Notas (opcional)</label>
              <textarea 
                value={notas} 
                onChange={(e) => setNotas(e.target.value)}
                className="border p-3 rounded-lg bg-white"
                rows={2}
                placeholder="Ej. Dejar en portería, avisar al llegar..."
              />
            </div>
            
            <div className="flex justify-between items-center bg-green-50 p-4 rounded-lg border border-green-200">
              <span className="text-lg font-semibold text-green-800">Total a Pagar:</span>
              <span className="text-2xl font-bold text-green-700">${total.toFixed(2)}</span>
            </div>

            <button 
              type="submit" 
              disabled={cargando || revisandoCliente || cargandoPedido}
              className="w-full bg-green-600 text-white py-4 rounded-lg font-bold text-lg hover:bg-green-700 transition disabled:opacity-50"
            >
              {cargando ? 'Guardando...' : esEdicion ? 'Actualizar Pedido' : 'Guardar Pedido'}
            </button>
          </div>
        </form>
      </div>
    </ClientWrapper>
  )
}

// Esto va al final de todo el archivo
export default function NuevoPedidoPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
          <p className="text-gray-500 font-medium">Cargando formulario...</p>
        </div>
      </div>
    }>
      <NuevoPedidoForm />
    </Suspense>
  )
}
