'use client'
import { useAvisos } from '../Toast'
import { useEffect, useState } from 'react'
import { createClient } from '../../lib/supabase/client'
import ClientWrapper from '../ClientWrapper'
import Link from 'next/link'

export default function InventarioPage() {
  const { mostrarToast, confirmar } = useAvisos()
  const [inventario, setInventario] = useState<any[]>([])
  const [loteActivo, setLoteActivo] = useState<any>(null)
  const [ventasPorProducto, setVentasPorProducto] = useState<{ [key: number]: number }>({})
  const [guardando, setGuardando] = useState(false)

  // Estados para el formulario de agregar fruta
  const [mostrarForm, setMostrarForm] = useState(false)
  const [nuevoProdNombre, setNuevoProdNombre] = useState('')
  const [tipoCaja, setTipoCaja] = useState('completa')
  const [cantidadCajas, setCantidadCajas] = useState('1')
  const [costoCaja, setCostoCaja] = useState('')
  const [cantidadTrae, setCantidadTrae] = useState('')
  const [tipoVenta, setTipoVenta] = useState('promocion')
  const [unidadesPorPromo, setUnidadesPorPromo] = useState('3')
  const [precioVenta, setPrecioVenta] = useState('')

  // Estados para edición
  const [editandoItem, setEditandoItem] = useState<any>(null)
  const [editCantidad, setEditCantidad] = useState('')
  const [editMermas, setEditMermas] = useState('')
  const [editCajas, setEditCajas] = useState('')
  const [editCostoCaja, setEditCostoCaja] = useState('')
  const [soloPrecio, setSoloPrecio] = useState(false)
  const [frutaPendiente, setFrutaPendiente] = useState<any>(null)
  const [pedidosAsociados, setPedidosAsociados] = useState<any[]>([])
  const [productoVenta, setProductoVenta] = useState<any>(null)
  const [modoVenta, setModoVenta] = useState('promocion')
  const [precioPromo, setPrecioPromo] = useState('')
  const [precioSuelto, setPrecioSuelto] = useState('')
  const [unidadesVenta, setUnidadesVenta] = useState('1')

  const supabase = createClient()

  useEffect(() => {
    cargarDatos()
  }, [])

  async function cargarDatos() {
    const { data: lotes } = await supabase
      .from('lotes').select('*').eq('estado', 'abierto').order('creado_en', { ascending: false }).limit(1)

    if (lotes && lotes.length > 0) {
      const lote = lotes[0]
      setLoteActivo(lote)

      const { data: items } = await supabase
        .from('lote_items')
        .select(`*, productos (*)`)
        .eq('lote_id', lote.id)
      
      if (items) setInventario(items)

      const { data: pedidos } = await supabase
        .from('pedidos')
        .select('estado, pedido_items(producto_id, cantidad_promos)')
        .eq('lote_id', lote.id)
        .neq('estado', 'cancelado')

      if (pedidos) {
        const ventasTemp: any = {}
        pedidos.forEach(pedido => {
          pedido.pedido_items.forEach((item: any) => {
            ventasTemp[item.producto_id] = (ventasTemp[item.producto_id] || 0) + item.cantidad_promos
          })
        })
        setVentasPorProducto(ventasTemp)
      }
    }
  }

  async function iniciarNuevoLote() {
    if (!(await confirmar('¿Seguro que quieres iniciar un nuevo lote? Asegúrate de haber cerrado el anterior.'))) return
    setGuardando(true)
    const { data, error } = await supabase.from('lotes').insert([{ estado: 'abierto', notas: 'Lote creado' }]).select().single()
    if (error) mostrarToast('Error: ' + error.message, 'error')
    else {
      setLoteActivo(data)
      setInventario([])
      setVentasPorProducto({})
      cargarDatos()
    }
    setGuardando(false)
  }

  async function agregarProducto(e: React.FormEvent) {
    e.preventDefault()
    if (!loteActivo) return mostrarToast('Primero debes iniciar un lote.', 'warning')
    setGuardando(true)

    // 1. Crear o buscar el producto
    let { data: prodData } = await supabase.from('productos').select('*').eq('nombre', nuevoProdNombre).single()
    
    if (!prodData) {
      const { data: newProd, error: errProd } = await supabase.from('productos').insert([{
        nombre: nuevoProdNombre,
        precio_promo: tipoVenta === 'promocion' ? Number(precioVenta) : Number(precioVenta),
        precio_unitario: tipoVenta === 'promocion' ? Number(precioVenta) / Number(unidadesPorPromo) : null,
        unidades_por_promo: tipoVenta === 'promocion' ? Number(unidadesPorPromo) : 1,
        tipo_venta: tipoVenta,
        unidades_por_caja: Number(cantidadTrae)
      }]).select().single()

      if (errProd) {
        mostrarToast('Error al crear producto: ' + errProd.message, 'error')
        setGuardando(false)
        return
      }
      prodData = newProd
    }

    // costo_caja = costo TOTAL de las cajas compradas de este producto en este lote
    // Si la fruta ya está en el lote, acumula cajas, unidades y costo en la fila existente.
    const cajasNuevas = (tipoCaja === 'completa' ? 1 : 0.5) * Number(cantidadCajas)
    const { data: itemExistente, error: buscarError } = await supabase.from('lote_items').select('*').eq('lote_id', loteActivo.id).eq('producto_id', prodData.id).maybeSingle()
    if (buscarError) {
      mostrarToast('Error al buscar fruta existente: ' + buscarError.message, 'error')
      setGuardando(false)
      return
    }

    const itemPayload = itemExistente ? {
      cajas: Number(itemExistente.cajas || 0) + cajasNuevas,
      unidades_reales: Number(itemExistente.unidades_reales || 0) + Number(cantidadTrae) * Number(cantidadCajas),
      costo_caja: Number(itemExistente.costo_caja || 0) + Number(costoCaja) * Number(cantidadCajas),
      tipo_caja: 'completa'
    } : {
      lote_id: loteActivo.id,
      producto_id: prodData.id,
      cajas: cajasNuevas,
      unidades_reales: Number(cantidadTrae) * Number(cantidadCajas),
      costo_caja: Number(costoCaja) * Number(cantidadCajas),
      tipo_caja: tipoCaja,
      mermas: 0
    }
    const { error: errItem } = itemExistente
      ? await supabase.from('lote_items').update(itemPayload).eq('id', itemExistente.id)
      : await supabase.from('lote_items').insert([itemPayload])

    if (errItem) mostrarToast('Error al guardar en lote: ' + errItem.message, 'error')
    else {
      mostrarToast('¡Fruta agregada al lote!', 'success')
      setMostrarForm(false)
      setNuevoProdNombre('')
      setCostoCaja('')
      setCantidadCajas('1')
      setCantidadTrae('')
      setPrecioVenta('')
      cargarDatos()
    }
    setGuardando(false)
  }

  // --- FUNCIÓN PARA EDITAR ---
  function abrirEdicion(item: any) {
    setSoloPrecio(false)
    setEditandoItem(item)
    setEditCantidad(item.unidades_reales ? item.unidades_reales.toString() : '')
    setEditMermas(item.mermas ? item.mermas.toString() : '0')
    setEditCajas(item.cajas?.toString() || '1')
    setEditCostoCaja(item.costo_caja?.toString() || '0')
  }

  function abrirPrecio(item: any) {
    abrirEdicion(item)
    setSoloPrecio(true)
  }

  function abrirPrecioVenta(item: any) {
    const producto = item.productos
    setProductoVenta(producto)
    setModoVenta(producto.tipo_venta || 'promocion')
    setPrecioPromo(String(producto.precio_promo ?? ''))
    setPrecioSuelto(String(producto.precio_unitario ?? ''))
    setUnidadesVenta(String(producto.unidades_por_promo || 1))
  }

  async function guardarPrecioVenta(e: React.FormEvent) {
    e.preventDefault()
    if (!productoVenta) return
    const unidades = Number(unidadesVenta)
    const precio = Number(modoVenta === 'unidad' ? precioSuelto : precioPromo)
    const suelto = precioSuelto.trim() === '' ? null : Number(precioSuelto)
    if (!Number.isFinite(precio) || precio <= 0 || !Number.isInteger(unidades) || unidades < 1 ||
      (suelto !== null && (!Number.isFinite(suelto) || suelto <= 0))) {
      mostrarToast('Los precios deben ser mayores que cero y las unidades un entero mayor o igual a 1.', 'warning')
      return
    }
    setGuardando(true)
    try {
      const { error } = await supabase.from('productos').update({
        tipo_venta: modoVenta,
        precio_promo: precio,
        unidades_por_promo: modoVenta === 'unidad' ? 1 : unidades,
        precio_unitario: suelto
      }).eq('id', productoVenta.id)
      if (error) {
        mostrarToast('No se pudo guardar el precio de venta: ' + error.message, 'error')
        return
      }
      setProductoVenta(null)
      await cargarDatos()
    } finally {
      setGuardando(false)
    }
  }

  async function guardarPrecio(e: React.FormEvent) {
    e.preventDefault()
    if (!editandoItem) return
    const nuevoValor = Number(editCostoCaja)
    if (!Number.isFinite(nuevoValor) || nuevoValor <= 0) {
      mostrarToast('Ingresa un costo total mayor que cero.', 'warning')
      return
    }
    setGuardando(true)
    try {
      const { error } = await supabase.from('lote_items').update({ costo_caja: nuevoValor }).eq('id', editandoItem.id)
      if (error) {
        mostrarToast('Error al actualizar el precio: ' + error.message, 'error')
        return
      }
      setEditandoItem(null)
      await cargarDatos()
    } finally {
      setGuardando(false)
    }
  }

  async function consultarPedidosAsociados(item: any) {
    const { data, error } = await supabase.from('pedidos')
      .select('id, clientes(nombre), pedido_items!inner(id, cantidad_promos, producto_id)')
      .eq('lote_id', item.lote_id)
      .neq('estado', 'cancelado')
      .eq('pedido_items.producto_id', item.producto_id)
    if (error) throw new Error(error.message)
    return data || []
  }

  async function finalizarEliminacion(item: any) {
    if (!(await confirmar(`¿Eliminar ${item.productos.nombre} del lote? Se quitará su entrada de inventario.`))) return
    const asociados = await consultarPedidosAsociados(item)
    if (asociados.length) {
      setFrutaPendiente(item)
      setPedidosAsociados(asociados)
      return
    }
    const { error } = await supabase.from('lote_items').delete().eq('id', item.id)
    if (error) throw new Error(error.message)
    setFrutaPendiente(null)
    setPedidosAsociados([])
    await cargarDatos()
  }

  async function eliminarItem(item: any) {
    setGuardando(true)
    try {
      const asociados = await consultarPedidosAsociados(item)
      if (asociados.length) {
        setFrutaPendiente(item)
        setPedidosAsociados(asociados)
      } else {
        await finalizarEliminacion(item)
      }
    } catch (error) {
      mostrarToast('No se pudo eliminar la fruta: ' + (error instanceof Error ? error.message : 'Error desconocido'), 'error')
    } finally {
      setGuardando(false)
    }
  }

  async function quitarProductoPedido(itemPedidoId: number) {
    if (!frutaPendiente || !(await confirmar('¿Quitar este producto del pedido? El total del pedido cambiará.'))) return
    setGuardando(true)
    try {
      const { error } = await supabase.from('pedido_items').delete().eq('id', itemPedidoId)
      if (error) throw new Error(error.message)
      const asociados = await consultarPedidosAsociados(frutaPendiente)
      setPedidosAsociados(asociados)
      await cargarDatos()
      if (!asociados.length) await finalizarEliminacion(frutaPendiente)
    } catch (error) {
      mostrarToast('No se pudo completar la operación: ' + (error instanceof Error ? error.message : 'Error desconocido'), 'error')
    } finally {
      setGuardando(false)
    }
  }

  async function guardarEdicion(e: React.FormEvent) {
    e.preventDefault()
    if (!editandoItem) return
    setGuardando(true)

    const { error } = await supabase.from('lote_items').update({
      cajas: Number(editCajas),
      unidades_reales: Number(editCantidad),
      mermas: Number(editMermas),
      costo_caja: Number(editCostoCaja),
      tipo_caja: Number(editCajas) === 0.5 ? 'media' : 'completa'
    }).eq('id', editandoItem.id)

    if (error) mostrarToast('Error al actualizar: ' + error.message, 'error')
    else {
      setEditandoItem(null)
      cargarDatos()
    }
    setGuardando(false)
  }

  async function cerrarLote() {
    if (!(await confirmar('¿Estás seguro de cerrar este lote? Ya no podrás agregar pedidos a este ciclo.'))) return
    setGuardando(true)
    const { error } = await supabase.from('lotes').update({ estado: 'cerrado' }).eq('id', loteActivo.id)
    
    if (error) mostrarToast('Error al cerrar: ' + error.message, 'error')
    else {
      mostrarToast('Lote cerrado con éxito.', 'success')
      window.location.reload()
    }
    setGuardando(false)
  }

  return (
    <ClientWrapper>
      <div className="space-y-6 max-w-4xl mx-auto p-4">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-800">Inventario y Sobrantes</h1>
          <Link href="/" className="text-green-600 font-medium hover:underline text-sm">Volver al inicio</Link>
        </div>

        {!loteActivo ? (
          <div className="bg-yellow-50 border border-yellow-200 p-6 rounded-lg text-center space-y-4">
            <p className="text-yellow-800 font-medium">No hay ningún lote abierto.</p>
            <button onClick={iniciarNuevoLote} disabled={guardando} className="bg-yellow-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-yellow-700">
              Iniciar Nuevo Lote
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-green-50 p-3 rounded text-green-800 text-sm font-medium flex justify-between items-center">
              <span>Lote Activo: {new Date(loteActivo.creado_en).toLocaleDateString()}</span>
              <button onClick={cerrarLote} className="bg-red-600 text-white px-3 py-1 rounded text-xs hover:bg-red-700 font-bold">
                Cerrar Lote
              </button>
            </div>

            {/* Formulario para agregar fruta */}
            <div className="bg-white p-4 rounded-xl shadow-sm border">
              <button 
                onClick={() => setMostrarForm(!mostrarForm)}
                className="w-full bg-green-600 text-white p-3 rounded-lg font-bold hover:bg-green-700 mb-4"
              >
                {mostrarForm ? 'Cancelar' : '+ Agregar Fruta al Lote'}
              </button>

              {mostrarForm && (
                <form onSubmit={agregarProducto} className="space-y-4 bg-gray-50 p-4 rounded-lg border">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Nombre de la fruta</label>
                      <input type="text" value={nuevoProdNombre} onChange={(e) => setNuevoProdNombre(e.target.value)} required className="border p-2 rounded w-full" placeholder="Ej. Manzana verde" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de Caja</label>
                      <select value={tipoCaja} onChange={(e) => setTipoCaja(e.target.value)} className="border p-2 rounded w-full bg-white">
                        <option value="completa">Caja Completa</option>
                        <option value="media">Media Caja</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Cantidad de cajas</label>
                      <input type="number" min="0.5" step="0.5" value={cantidadCajas} onChange={(e) => setCantidadCajas(e.target.value)} required className="border p-2 rounded w-full" placeholder="Ej. 2" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Costo de la caja ($)</label>
                      <input type="number" step="0.01" value={costoCaja} onChange={(e) => setCostoCaja(e.target.value)} required className="border p-2 rounded w-full" placeholder="Ej. 44.00" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">¿Cuánto trae? (Unidades/Libras/Cajitas)</label>
                      <input type="number" value={cantidadTrae} onChange={(e) => setCantidadTrae(e.target.value)} required className="border p-2 rounded w-full" placeholder="Ej. 84" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">¿Cómo se vende?</label>
                      <select value={tipoVenta} onChange={(e) => setTipoVenta(e.target.value)} className="border p-2 rounded w-full bg-white">
                        <option value="promocion">Por Promoción (ej. 3x1.25)</option>
                        <option value="unidad">Por Unidad (ej. 1x0.55)</option>
                        <option value="libras">Por Libras</option>
                        <option value="cajitas">Por Cajitas</option>
                      </select>
                    </div>
                    {tipoVenta === 'promocion' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Unidades por promo</label>
                        <input type="number" value={unidadesPorPromo} onChange={(e) => setUnidadesPorPromo(e.target.value)} required className="border p-2 rounded w-full" placeholder="Ej. 3" />
                      </div>
                    )}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Precio de Venta ($)</label>
                      <input type="number" step="0.01" value={precioVenta} onChange={(e) => setPrecioVenta(e.target.value)} required className="border p-2 rounded w-full" placeholder="Ej. 1.25" />
                    </div>
                  </div>
                  <button type="submit" disabled={guardando} className="w-full bg-green-600 text-white p-2 rounded font-bold hover:bg-green-700">Guardar Fruta</button>
                </form>
              )}
            </div>

            {/* Tabla de Inventario */}
            <div className="bg-white p-4 sm:p-6 rounded-lg shadow-sm border border-gray-200 space-y-4">
              <h2 className="text-lg font-semibold text-gray-700">Resumen del Lote</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left min-w-150">
                  <thead className="bg-gray-100 text-gray-600">
                    <tr>
                      <th className="p-2">Producto</th>
                      <th className="p-2 text-center">Entrada</th>
                      <th className="p-2 text-center">Mermas</th>
                      <th className="p-2 text-center">Vendido</th>
                      <th className="p-2 text-center">Sobrante</th>
                      <th className="p-2 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {inventario.map(item => {
                      const prod = item.productos
                      const vendido = ventasPorProducto[prod.id] || 0
                      
                      // Cálculo inteligente: si unidades_reales es 0, usamos las cajas * 18 (para uvas) o cajas * unidades
                      let unidadesBase = item.unidades_reales || 0
                      if (unidadesBase === 0 && item.cajas > 0) {
                        // Asumimos 18 si es uva o arándano, o la cantidad de la caja si está definida
                        unidadesBase = item.cajas * (prod.unidades_por_caja || 18) 
                      }

                      const totalDisponible = unidadesBase - (item.mermas || 0)
                      const promosDisponibles = totalDisponible / (prod.unidades_por_promo || 1)
                      const sobrante = promosDisponibles - vendido

                      return (
                        <tr key={item.id}>
                          <td className="p-2 font-medium text-gray-800">
                            {prod.nombre}
                            <span className="block text-xs text-gray-400 font-normal">
                            ({item.cajas} cajas · ${Number(item.costo_caja || 0).toFixed(2)} costo total)
                            </span>
                          </td>
                          <td className="p-2 text-center font-bold text-blue-600">
                            {unidadesBase} 
                            <span className="block text-xs text-gray-400 font-normal">
                              {prod.tipo_venta === 'libras' ? 'libras' : prod.tipo_venta === 'cajitas' ? 'cajitas' : 'unidades'}
                            </span>
                          </td>
                          <td className="p-2 text-center">{item.mermas || 0}</td>
                          <td className="p-2 text-center font-semibold text-blue-600">{vendido}</td>
                          <td className={`p-2 text-center font-bold ${sobrante < 0 ? 'text-red-600' : 'text-green-600'}`}>
                            {sobrante % 1 === 0 ? sobrante : sobrante.toFixed(2)}
                          </td>
                          <td className="p-2 text-center">
                            <div className="flex flex-wrap justify-center gap-3">
                              <button disabled={guardando} onClick={() => abrirEdicion(item)} className="text-blue-600 hover:underline text-sm font-medium">Editar</button>
                              <button disabled={guardando} onClick={() => abrirPrecio(item)} className="text-green-700 hover:underline text-sm font-medium">Editar precio</button>
                              <button disabled={guardando} onClick={() => abrirPrecioVenta(item)} className="text-green-700 hover:underline text-sm font-medium">Editar precio de venta</button>
                              <button disabled={guardando} onClick={() => eliminarItem(item)} className="text-red-600 hover:underline text-sm font-medium">Eliminar</button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {productoVenta && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div role="dialog" aria-modal="true" aria-label="Editar precio de venta" className="bg-white rounded-xl p-6 w-full max-w-md space-y-4">
              <h3 className="text-lg font-bold">Precio de venta · {productoVenta.nombre}</h3>
              <p className="text-sm text-gray-600">Los cambios se aplican a pedidos futuros. Los pedidos existentes conservan sus importes.</p>
              <form onSubmit={guardarPrecioVenta} noValidate className="space-y-4">
                <label className="block text-sm font-medium">¿Cómo se vende?
                  <select value={modoVenta} onChange={e => setModoVenta(e.target.value)} className="border p-2 rounded w-full mt-1">
                    <option value="promocion">Por promoción</option>
                    <option value="unidad">Unidad suelta</option>
                    {['libras', 'cajitas'].includes(productoVenta.tipo_venta) && <option value={productoVenta.tipo_venta}>{productoVenta.tipo_venta === 'libras' ? 'Por libras' : 'Por cajitas'}</option>}
                  </select>
                </label>
                {modoVenta !== 'unidad' && <>
                  <label className="block text-sm font-medium">Unidades por promoción
                    <input type="number" min="1" step="1" value={unidadesVenta} onChange={e => setUnidadesVenta(e.target.value)} className="border p-2 rounded w-full mt-1" />
                  </label>
                  <label className="block text-sm font-medium">Precio de venta ($)
                    <input type="number" min="0.01" step="0.01" value={precioPromo} onChange={e => setPrecioPromo(e.target.value)} className="border p-2 rounded w-full mt-1" />
                  </label>
                </>}
                <label className="block text-sm font-medium">Precio unitario ($){modoVenta !== 'unidad' && ' opcional'}
                  <input type="number" min="0.01" step="0.01" value={precioSuelto} onChange={e => setPrecioSuelto(e.target.value)} className="border p-2 rounded w-full mt-1" />
                </label>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setProductoVenta(null)} className="flex-1 bg-gray-100 p-2 rounded">Cancelar</button>
                  <button type="submit" disabled={guardando} className="flex-1 bg-green-700 text-white p-2 rounded font-bold">Guardar</button>
                </div>
              </form>
            </div>
          </div>
        )}

        {frutaPendiente && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div role="dialog" aria-modal="true" aria-label="Pedidos asociados" className="bg-white rounded-xl p-6 w-full max-w-lg max-h-[85vh] overflow-y-auto space-y-4">
              <h3 className="text-lg font-bold">Pedidos con {frutaPendiente.productos.nombre}</h3>
              <p className="text-sm text-gray-600">Quitar un producto modifica el total del pedido. Revisa cada pedido antes de continuar.</p>
              {pedidosAsociados.map(pedido => (
                <div key={pedido.id} className="border rounded-lg p-3 space-y-2">
                  <p className="font-semibold">{pedido.clientes?.nombre || 'Cliente'} · Pedido #{pedido.id}</p>
                  {pedido.pedido_items.map((linea: any) => (
                    <div key={linea.id} className="flex flex-wrap items-center justify-between gap-2">
                      <span>{linea.cantidad_promos} promos</span>
                      <button type="button" disabled={guardando} onClick={() => quitarProductoPedido(linea.id)} className="text-red-700 font-semibold">Quitar este producto</button>
                    </div>
                  ))}
                </div>
              ))}
              <button type="button" disabled={guardando} onClick={() => { setFrutaPendiente(null); setPedidosAsociados([]) }} className="bg-gray-100 px-4 py-2 rounded-lg">Cerrar</button>
            </div>
          </div>
        )}

        {/* MODAL DE EDICIÓN */}
        {editandoItem && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white p-6 rounded-xl shadow-lg w-full max-w-md">
              <h3 className="text-lg font-bold mb-4">{soloPrecio ? 'Editar precio' : 'Editar'}: {editandoItem.productos.nombre}</h3>
              {soloPrecio ? (
                <form onSubmit={guardarPrecio} noValidate className="space-y-4">
                  <label className="block text-sm font-medium text-gray-700">Costo total de compra ($)
                    <input type="number" min="0.01" step="0.01" value={editCostoCaja} onChange={e => setEditCostoCaja(e.target.value)} className="border p-2 rounded w-full mt-1" />
                  </label>
                  <div className="flex gap-2 pt-2">
                    <button type="button" onClick={() => setEditandoItem(null)} className="flex-1 bg-gray-200 text-gray-700 p-2 rounded font-bold">Cancelar</button>
                    <button type="submit" disabled={guardando} className="flex-1 bg-green-600 text-white p-2 rounded font-bold">Guardar precio</button>
                  </div>
                </form>
              ) : <form onSubmit={guardarEdicion} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Cantidad de cajas (acepta medias cajas)</label>
                  <input type="number" min="0.5" step="0.5" value={editCajas} onChange={(e) => setEditCajas(e.target.value)} required className="border p-2 rounded w-full" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Costo total de compra ($)</label>
                  <input type="number" min="0" step="0.01" value={editCostoCaja} onChange={(e) => setEditCostoCaja(e.target.value)} required className="border p-2 rounded w-full" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Cantidad de Entrada (Unidades/Libras)</label>
                  <input type="number" value={editCantidad} onChange={(e) => setEditCantidad(e.target.value)} required className="border p-2 rounded w-full" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mermas</label>
                  <input type="number" value={editMermas} onChange={(e) => setEditMermas(e.target.value)} required className="border p-2 rounded w-full" />
                </div>
                <div className="flex gap-2 pt-2">
                  <button type="button" onClick={() => setEditandoItem(null)} className="flex-1 bg-gray-200 text-gray-700 p-2 rounded font-bold">Cancelar</button>
                  <button type="submit" disabled={guardando} className="flex-1 bg-green-600 text-white p-2 rounded font-bold">Guardar</button>
                </div>
              </form>}
            </div>
          </div>
        )}
      </div>
    </ClientWrapper>
  )
}
