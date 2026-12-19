import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AvisosProvider } from "./Toast";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Frutas Esperanza",
  description: "Sistema de pedidos",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body className={inter.className}>
        <AvisosProvider>{children}</AvisosProvider>
      </body>
    </html>
  );
}
