'use client'

import { useEffect, useState } from "react";
import { createBrowserClient } from '@supabase/ssr';
import Link from "next/link";
import { usePathname, useRouter } from 'next/navigation';
import BotonSalir from "./BotonSalir";

export default function ClientWrapper({ children }: { children: React.ReactNode }) {
  const [haySesion, setHaySesion] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setHaySesion(!!session);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setHaySesion(!!session);
      if (event === 'SIGNED_OUT') router.replace('/login');
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [router, supabase.auth]);

  // Evita mostrar desde el historial una pantalla protegida después de cerrar sesión.
  useEffect(() => {
    if (!haySesion || pathname === '/login') return;
    window.history.pushState({ protegida: true }, '', pathname);
    const alRegresar = () => {
      void (async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          setHaySesion(false);
          router.replace('/login');
          router.refresh();
          return;
        }
        window.history.pushState({ protegida: true }, '', pathname);
      })();
    };
    window.addEventListener('popstate', alRegresar);
    return () => window.removeEventListener('popstate', alRegresar);
  }, [haySesion, pathname, router, supabase.auth]);

  return (
    <>
      {/* Barra de Navegación: SOLO si hay sesión activa */}
      {haySesion && (
        <nav className="bg-green-700 text-white shadow-md">
          <div className="max-w-6xl mx-auto px-4">
            {/* Usamos flex-col en celular y flex-row en computadora */}
            <div className="flex flex-col sm:flex-row items-center justify-between py-3 sm:h-16 gap-3 sm:gap-0">
              
              {/* Logo - Siempre visible */}
              <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-start">
                <span className="text-2xl">🍎</span>
                <Link href="/" className="font-bold text-xl tracking-tight">
                  Frutas Esperanza
                </Link>
              </div>
              
              {/* Enlaces - Ahora son visibles en todos los dispositivos */}
              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 sm:gap-4 w-full sm:w-auto">
                <Link href="/" aria-current={pathname === '/' ? 'page' : undefined} className={`px-2 py-1 sm:px-3 sm:py-2 rounded-md font-medium text-sm sm:text-base transition ${pathname === '/' ? 'bg-white/15 text-white' : 'text-green-50'}`}>
                  Pedidos
                </Link>
                <Link href="/inventario" aria-current={pathname === '/inventario' ? 'page' : undefined} className={`px-2 py-1 sm:px-3 sm:py-2 rounded-md font-medium text-sm sm:text-base transition ${pathname === '/inventario' ? 'bg-white/15 text-white' : 'text-green-50'}`}>
                  Inventario
                </Link>
                <Link href="/clientes" aria-current={pathname === '/clientes' ? 'page' : undefined} className={`px-2 py-1 sm:px-3 sm:py-2 rounded-md font-medium text-sm sm:text-base transition ${pathname === '/clientes' ? 'bg-white/15 text-white' : 'text-green-50'}`}>
                  Clientes
                </Link>
                <Link href="/nuevo-pedido" aria-current={pathname === '/nuevo-pedido' ? 'page' : undefined} className="bg-white text-green-700 hover:bg-gray-100 px-3 py-1 sm:px-4 sm:py-2 rounded-md font-bold text-sm sm:text-base transition shadow-sm">
                  + Pedido
                </Link>
                <BotonSalir />
              </div>
            </div>
          </div>
        </nav>
      )}      

      {/* El contenido SIEMPRE se renderiza */}
      <main className={haySesion ? "max-w-6xl mx-auto p-4 md:p-6 pb-20" : ""}>
        {children}
      </main>
    </>
  );
}
