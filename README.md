<div align="center">

# 📓 Bitácora Laboral

### Tu diario personal de trabajo **100% local y privado**, potenciado por **Ollama**, **Cron Semanal**, **Telegram** y **Tailscale VPN**

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://nodejs.org/api/sqlite.html)
[![Ollama](https://img.shields.io/badge/Ollama-Local_AI-111111?style=for-the-badge&logo=ollama&logoColor=white)](https://ollama.com/)
[![Telegram](https://img.shields.io/badge/Telegram-Bot_%26_Alertas-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://core.telegram.org/bots)
[![Docker](https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![Tailscale](https://img.shields.io/badge/Tailscale-Private_VPN-242424?style=for-the-badge&logo=tailscale&logoColor=white)](https://tailscale.com/)

[Características](#-características-principales) · [Arquitectura](#-arquitectura) · [Inicio rápido](#-inicio-rápido) · [Docker](#-despliegue-con-docker-compose) · [Telegram](#-notificaciones-y-bot-interactivo-de-telegram) · [Tailscale VPN](#-acceso-privado-por-vpn-con-tailscale) · [API](#-endpoints-de-la-api)

</div>

---

## 💡 ¿Por qué Bitácora Laboral?

Cuando trabajas en múltiples proyectos, reuniones y llamadas imprevistas, es fácil perder el rastro de **en qué avanzaste** y **qué sigue pendiente** al final de la semana.

**Bitácora Laboral** centraliza tus tareas, anotaciones diarias, minutas de reuniones y llamadas express en una aplicación web moderna que corre **100% en tu propia máquina**:

- 🔒 **Privacidad absoluta:** base de datos SQLite local (`./data/bitacora.db`) e inteligencia artificial local con **Ollama** — tus notas de trabajo jamás salen a la nube.
- 🤖 **Resúmenes semanales automáticos:** un **Cron Semanal** analiza tus logros, reuniones y pendientes y genera un reporte ejecutivo en Markdown listo para revisar o compartir.
- 📱 **Siempre a la mano:** accede desde tu celular o laptop vía **Tailscale VPN (HTTPS privado)** y recibe alertas o consulta/crea tareas directo desde tu **Bot personal de Telegram**.

---

## ✨ Características principales

| Módulo | Qué puedes hacer |
| :--- | :--- |
| **📊 Panel de enfoque** | KPIs semanales (pendientes, en progreso, vencidas, completadas, reuniones y llamadas), captura rápida de tareas, vista previa del último resumen IA y estado del Cron en tiempo real. |
| **✅ Tareas pendientes** | CRUD completo con **título**, **fecha límite**, **descripción**, prioridad (*Alta / Media / Baja*), estado (*Pendiente / En progreso / Completada*) y etiquetas. Alterna entre **Lista agrupada** (*Vencidas / Hoy / Próximas / Completadas*) y **Tablero Kanban**. |
| **📝 Bitácora diaria** | Registro cronológico con compositor rápido y categorías: **Día a día**, **Reunión** (participantes, duración y acuerdos), **Llamada express** e **Idea / Bloqueo**. Convierte cualquier nota o reunión en una tarea pendiente con un clic. |
| **🧠 Resúmenes IA (Ollama)** | Detección automática de modelos instalados (`/api/tags`), *streaming* nativo, soporte optimizado para modelos *thinking* (`qwen3`, `deepseek-r1`), selector de periodo (*Esta semana / Semana pasada / Últimos 7 días / Personalizado*), exportación `.md` y copiado al portapapeles. |
| **⏰ Cron Semanal automático** | Programado por defecto **todos los Viernes a las 18:00** (`0 18 * * 5`), totalmente editable desde la interfaz (día, hora, zona horaria, activar/pausar) con recarga en caliente. |
| **✈️ Notificaciones y Bot Telegram** | Alertas diarias de tareas vencidas y próximas a caducar, envío automático de resúmenes semanales de Ollama y comandos interactivos por *long-polling* restringidos únicamente a tu `Chat ID`. |
| **🎨 Interfaz moderna** | Diseño responsivo con modo **Claro / Oscuro**, fuentes offline-first (cero dependencias externas en runtime) y notificaciones toast. |

---

## 🏗 Arquitectura

```mermaid
flowchart LR
    subgraph Cliente["Dispositivos Privados (Tailnet)"]
        Web["🌐 Navegador Web\n(PC / Laptop / Celular)"]
        TGApp["📱 App de Telegram\n(Alertas y Comandos)"]
    end

    TS["🔐 Tailscale Serve\nHTTPS Privado (tailnet only)"]

    subgraph Server["Docker / Node.js 24 — Bitácora Laboral"]
        Next["⚡ Next.js 15 App Router\nUI + REST API"]
        Cron["⏰ node-cron\nCron Semanal + Alerta Diaria"]
        Bot["🤖 Telegram Bot\nLong-Polling Autorizado"]
        DB[("🗄️ SQLite WAL\n./data/bitacora.db")]
    end

    Ollama["🦙 Ollama Local\n/api/tags · /api/chat (stream)"]
    TGApi["✈️ Telegram Bot API"]

    Web -->|HTTPS privado| TS
    TS -->|127.0.0.1:3010| Next
    Next <--> DB
    Cron <--> DB
    Bot <--> DB
    Next -->|Generar resumen| Ollama
    Cron -->|Resumen semanal| Ollama
    Cron -->|Alertas / Resúmenes| TGApi
    Bot <-->|getUpdates / sendMessage| TGApi
    TGApi <--> TGApp
```

---

## 🛠 Stack tecnológico

| Capa | Tecnología |
| :--- | :--- |
| **Framework & UI** | Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Lucide Icons, `react-markdown` |
| **Base de datos** | SQLite embebido con `node:sqlite` (`DatabaseSync`, modo WAL, migraciones automáticas, cero compilación nativa) |
| **Validación** | Zod |
| **Automatización** | `node-cron` ejecutado en `src/instrumentation.ts` |
| **IA Local** | Ollama REST API (`/api/tags`, `/api/chat` en *streaming*) |
| **Mensajería** | Telegram Bot API (push + *long-polling* sin webhooks públicos) |
| **Testing & Deploy** | Vitest, Docker multi-stage (`node:24-slim`), Docker Compose, Tailscale Serve |

---

## 🚀 Inicio rápido

### Requisitos previos

- **Node.js 22.5+ o 24 LTS** (incluye soporte nativo para `node:sqlite`) — *o **Docker Desktop***
- **Ollama** instalado para generar los resúmenes semanales con IA (opcional para usar tareas y bitácora)

### Opción A: Ejecución local con Node.js

```bash
# 1. Clonar el repositorio
git clone https://github.com/<TU_USUARIO>/BitacoraTrabajo.git
cd BitacoraTrabajo

# 2. Instalar dependencias
npm install

# 3. (Opcional) Copiar variables de entorno
cp .env.example .env

# 4. Iniciar en desarrollo o producción
npm run dev
# o para producción:
npm run build && npm run start
```

Abre **[http://127.0.0.1:3010](http://127.0.0.1:3010)** en tu navegador.

### 🦙 Configurar Ollama local

```bash
# Descarga un modelo recomendado (rápido y excelente en español)
ollama pull qwen3:4b
# o: ollama pull llama3.1:8b

# Inicia el servidor local de Ollama
ollama serve
```

Dentro de la app, entra a **Ajustes & Cron** y pulsa **Probar y detectar modelos**.

---

## 🐳 Despliegue con Docker Compose

La forma recomendada para dejar tu bitácora corriendo 24/7 con reinicio automático y `HEALTHCHECK`:

```bash
# Copia el archivo de ejemplo y ajusta tus variables si lo necesitas
cp .env.example .env

# Compila e inicia el contenedor en segundo plano
docker compose up -d --build
```

- La base de datos se persiste en `./data/bitacora.db`.
- El contenedor se expone **únicamente en `127.0.0.1:3010`** (nunca a tu red LAN pública).
- Se conecta automáticamente a tu Ollama local mediante `http://host.docker.internal:11434`.

> **¿Prefieres correr Ollama también dentro de Docker?** Usa el perfil incluido:
> ```bash
> docker compose --profile ollama up -d --build
> ```
> Y en **Ajustes & Cron** configura la URL de Ollama como `http://ollama:11434`.

---

## 🔐 Acceso privado por VPN con Tailscale

Accede a tu bitácora desde tu celular, tablet o laptop **sin abrir puertos en el router ni exponerla a Internet** usando **Tailscale Serve** (HTTPS privado solo para tu Tailnet):

```powershell
# Expone la app local (127.0.0.1:3010) solo dentro de tu VPN privada Tailscale
tailscale serve --bg http://127.0.0.1:3010

# Ver tu URL privada HTTPS (ej. https://tu-equipo.tailnet.ts.net)
tailscale serve status

# Desactivar cuando quieras
tailscale serve --https=443 off
```

O usa el script incluido (Windows):

```powershell
npm run start:tailscale
```

> ⚠️ **Seguridad:** utiliza siempre `tailscale serve` (*tailnet only*), **nunca** `tailscale funnel` (público en Internet).

---

## ✈️ Notificaciones y Bot interactivo de Telegram

Configúralo en 30 segundos desde **Ajustes & Cron → Notificaciones y Bot de Telegram**:

1. Crea un bot con [@BotFather](https://t.me/BotFather) y copia tu **Bot Token**.
2. Abre tu bot en Telegram y envíale `/start`.
3. Pega el token en la app, pulsa **Verificar y detectar Chat ID**, activa el interruptor y guarda.

### Comandos disponibles desde tu chat de Telegram

| Comando | Acción |
| :--- | :--- |
| `/caducan` | Muestra tareas vencidas, de hoy y próximas a caducar |
| `/pendientes` | Lista todas tus tareas activas (pendientes y en progreso) |
| `/resumen` | Envía el último resumen semanal generado con Ollama |
| `/notas` | Muestra las últimas 5 anotaciones de tu bitácora |
| `/tarea <título>` | Crea una tarea pendiente para hoy directamente desde Telegram |
| `/nota <texto>` | Guarda una anotación diaria rápida en tu bitácora |
| `/ayuda` | Muestra el menú de ayuda y enlace directo a tu Bitácora |

> 🔒 El bot ignora silenciosamente cualquier mensaje que no provenga de tu `Chat ID` autorizado.

---

## ⚙️ Variables de entorno

Consulta [`.env.example`](.env.example):

| Variable | Por defecto | Descripción |
| :--- | :--- | :--- |
| `BITACORA_DB_PATH` | `./data/bitacora.db` | Ruta del archivo SQLite local |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | URL de Ollama (`http://host.docker.internal:11434` en Docker) |
| `OLLAMA_DEFAULT_MODEL` | `llama3.2` | Modelo inicial de Ollama (editable desde la UI) |
| `TELEGRAM_APP_URL` | *(vacío)* | URL privada de tu Bitácora (ej. dominio Tailscale) para enlaces en Telegram |
| `TZ` | `America/Mexico_City` | Zona horaria para el Cron semanal y las alertas diarias |

---

## 🔌 Endpoints de la API

<details>
<summary>Ver todos los endpoints REST disponibles</summary>

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/api/overview` | Métricas del dashboard, próximas tareas, últimas notas y estado del Cron |
| `GET`, `POST` | `/api/tasks` | Listar (con filtros) y crear tareas pendientes |
| `PATCH`, `DELETE` | `/api/tasks/[id]` | Actualizar o eliminar una tarea |
| `GET`, `POST` | `/api/entries` | Listar y crear anotaciones (*daily*, *meeting*, *express_call*, *idea*) |
| `PATCH`, `DELETE` | `/api/entries/[id]` | Actualizar o eliminar una anotación |
| `GET` | `/api/summaries` | Historial de resúmenes semanales generados |
| `POST` | `/api/summaries/generate` | Generar un nuevo resumen semanal con Ollama |
| `DELETE` | `/api/summaries/[id]` | Eliminar un resumen del historial |
| `GET` | `/api/ollama/health` | Probar conexión con Ollama y listar modelos instalados |
| `GET`, `PATCH` | `/api/settings` | Leer y actualizar ajustes (sincroniza Cron y Bot de Telegram en vivo) |
| `POST` | `/api/telegram/detect-chat` | Verificar Bot Token y autodetectar `Chat ID` |
| `POST` | `/api/telegram/test` | Enviar mensaje de prueba a Telegram |
| `POST` | `/api/telegram/notify-expiring` | Enviar alerta inmediata de tareas vencidas y próximas a caducar |
| `POST` | `/api/telegram/send-summary` | Enviar un resumen semanal específico a Telegram |
| `POST` | `/api/seed` | Cargar datos de ejemplo para probar la app |

</details>

---

## 📁 Estructura del proyecto

```text
BitacoraTrabajo/
├── src/
│   ├── instrumentation.ts          # Arranque automático de Cron y Bot de Telegram
│   ├── app/
│   │   ├── page.tsx                # Entrada principal de la app
│   │   └── api/                    # Route Handlers REST (tasks, entries, summaries, ollama, telegram)
│   ├── components/                 # Vistas modulares (Dashboard, Tasks, Journal, Summaries, Settings)
│   └── lib/
│       ├── db.ts                   # SQLite (node:sqlite) + migraciones idempotentes
│       ├── repositories.ts         # Capa de acceso a datos y agregaciones semanales
│       ├── ollama.ts               # Cliente Ollama con streaming y soporte thinking models
│       ├── summary-service.ts      # Generador de prompts y reportes semanales Markdown
│       ├── cron.ts                 # Scheduler semanal IA y alerta diaria de vencimientos
│       ├── telegram.ts             # Cliente Telegram Bot API + formateadores HTML
│       ├── telegram-bot.ts         # Listener interactivo por long-polling autorizado
│       └── __tests__/              # Pruebas automatizadas con Vitest
├── scripts/
│   └── start-tailscale.ps1         # Script de arranque privado con Tailscale Serve
├── Dockerfile                      # Build multi-stage Node 24 + standalone + HEALTHCHECK
└── docker-compose.yml              # Orquestación local-only + perfil opcional Ollama
```

---

## 🧪 Scripts y pruebas

```bash
npm run dev          # Servidor de desarrollo en http://127.0.0.1:3010
npm run build        # Compilación de producción
npm run start        # Inicia la app compilada con Cron y Bot activos
npm run typecheck    # Verificación estricta de TypeScript (tsc --noEmit)
npm run test         # Suite de pruebas unitarias e integración (Vitest)
```

---

<div align="center">
  <sub>Construido para mantener foco, privacidad y control total sobre tu trabajo semanal.</sub>
</div>
