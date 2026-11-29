# Bitácora Laboral Personal

Aplicación web moderna para gestionar tu **bitácora personal de trabajo**, construida con **Next.js (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **SQLite local (`node:sqlite`)**, **Cron Semanal (`node-cron`)** e integración directa con **Ollama local**.

## Características principales

- **Tareas pendientes**: Crea, edita y organiza tareas con **título**, **fecha límite**, **descripción**, prioridad (*Alta / Media / Baja*), estado (*Pendiente / En progreso / Completada*) y etiquetas. Incluye vista de **Lista agrupada** (Vencidas, Para hoy, Próximas, Completadas) y **Tablero Kanban**.
- **Bitácora diaria**: Captura rápida y detallada para:
  - **Día a día** (avances, entregas, notas de jornada)
  - **Reuniones** (participantes, duración, acuerdos / siguientes pasos)
  - **Llamadas express** (contacto, minutos, puntos rápidos)
  - **Ideas / Bloqueos**
  - Convierte cualquier anotación o reunión en una tarea pendiente con un clic.
- **Resúmenes semanales con Ollama local**:
  - Conexión configurable a tu Ollama local (`http://localhost:11434` por defecto) con detección automática de modelos instalados (`/api/tags`).
  - Genera reportes ejecutivos en Markdown indicando **avances de la semana**, **reuniones y decisiones clave**, **qué falta por realizar** y **prioridades sugeridas**.
  - Exportación en `.md` y copiado rápido al portapapeles.
- **Cron Semanal Automático**:
  - Programado por defecto **todos los Viernes a las 18:00** (configurable en *Ajustes & Cron*: día, hora, zona horaria, activar/pausar).
  - Se ejecuta en segundo plano desde `src/instrumentation.ts` y guarda el historial completo en SQLite.
- **Notificaciones y Bot interactivo de Telegram**:
  - Alertas diarias automáticas de tareas vencidas y próximas a caducar (con días de anticipación y hora configurables).
  - Envío automático de los resúmenes semanales de Ollama (y botón de envío manual en cada resumen).
  - Comandos interactivos privados por long-polling (sin abrir puertos públicos, restringidos solo a tu `Chat ID`): `/caducan`, `/pendientes`, `/resumen`, `/notas`, `/tarea <título>`, `/nota <texto>`.
- **100% privado y local**: Todos tus datos se guardan en `./data/bitacora.db` y los resúmenes de IA se procesan localmente en tu máquina.

## Requisitos

- **Node.js 22.5+ o 24/26 LTS** (incluye soporte nativo para `node:sqlite`)
- **Ollama** corriendo localmente (opcional para usar la bitácora, requerido para generar resúmenes con IA)

## Inicio rápido

```bash
# 1. Instalar dependencias
npm install

# 2. Iniciar en modo desarrollo
npm run dev
```

Abre [http://localhost:3010](http://localhost:3010) en tu navegador.

### Configurar Ollama local

Si aún no tienes un modelo descargado en Ollama:

```bash
ollama pull llama3.2
ollama serve
```

Luego entra a la pestaña **Ajustes & Cron** en la aplicación y pulsa **Probar y detectar modelos** para elegir el modelo que prefieras (por ejemplo `llama3.2`, `qwen2.5`, `mistral`, `gemma3`, etc.).

## Acceso privado por VPN con Tailscale

Para acceder a tu bitácora de forma **100% privada** desde tu celular, tablet u otra computadora dentro de tu Tailnet (sin abrir puertos en tu router ni exponer la app a Internet):

### Opción 1 (Recomendada): HTTPS privado con `tailscale serve`

La app escucha únicamente en `127.0.0.1:3010` y Tailscale Serve crea un túnel HTTPS privado accesible solo para tus dispositivos de la Tailnet:

```powershell
# Configura Tailscale Serve (persistente en segundo plano) e inicia la app
npm run start:tailscale
```

O manualmente:

```powershell
tailscale serve --bg http://127.0.0.1:3010
npm run start
```

Para ver tu URL privada HTTPS o desactivarla después:

```powershell
tailscale serve status
tailscale serve off
```

> Nota: `tailscale serve` es **estrictamente privado** a tu VPN Tailscale (a diferencia de `tailscale funnel`, que es público — **no** uses funnel para tu bitácora personal).

### Opción 2: Acceso directo por IP privada Tailscale

Si no tienes certificados HTTPS habilitados en tu consola de Tailscale, puedes ligar el servidor solo a tu IP de Tailscale (`100.x.y.z`):

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-tailscale.ps1 -DirectIp
```

## Ejecutar con Docker Compose

```bash
docker compose up -d --build
```

La base de datos SQLite se persistirá en `./data/bitacora.db` y la app se conectará a tu Ollama local mediante `http://host.docker.internal:11434`.

## Scripts disponibles

- `npm run dev` — Servidor de desarrollo
- `npm run build` — Compilación de producción
- `npm run start` — Inicia la app compilada (con Cron semanal activo)
- `npm run typecheck` — Verificación de tipos TypeScript
- `npm run test` — Pruebas automatizadas con Vitest
- Todos los derechos e Izquierdos bien puestos