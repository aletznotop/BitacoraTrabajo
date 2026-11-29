import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bitácora — Diario Personal de Trabajo",
  description:
    "Organiza tus tareas pendientes, registra tu día a día, reuniones y llamadas express, y genera resúmenes semanales automáticos con Ollama local.",
  icons: {
    icon: "/favicon.svg",
  },
};

const themeScript = `
(function() {
  try {
    var saved = localStorage.getItem('bitacora-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
