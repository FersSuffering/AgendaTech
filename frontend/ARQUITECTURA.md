# Arquitectura del frontend (VMMV)

La carpeta `app/` cumple el papel de **View** y a la vez es la carpeta de rutas de
Expo Router, por lo que no requiere configuración adicional.

```
app/            View        Pantallas y layouts. Solo JSX y estilos.
viewModels/     ViewModel   Hooks con el estado, validaciones y acciones de cada pantalla.
models/         Model       Tipos, reglas de negocio puras y servicios de acceso a la API.
components/     (apoyo)     Componentes de UI reutilizables y iconos.
constants/      (apoyo)     Tema, colores y mapeo personalizado de UI Kitten.
utils/          (apoyo)     Funciones puras auxiliares (validaciones, errores).
```

## Reglas de dependencia

- Una **View** solo llama a su ViewModel y renderiza; no contiene lógica ni llamadas a la API.
- Un **ViewModel** usa el Model y expone a la vista únicamente lo que necesita.
- El **Model** no conoce React ni la interfaz.

## Mapa pantalla → ViewModel

| View (`app/`)              | ViewModel (`viewModels/`)           |
| -------------------------- | ----------------------------------- |
| `(auth)/login.tsx`         | `auth/useLoginViewModel.ts`         |
| `(auth)/registrar.tsx`     | `auth/useRegistrarViewModel.ts`     |
| `(auth)/recuperar.tsx`     | `auth/useRecuperarViewModel.ts`     |
| `(auth)/restablecer.tsx`   | `auth/useRestablecerViewModel.ts`   |
| `(conf)/agendas.tsx`       | `agendas/useAgendasViewModel.ts`    |
| `(tabs)/index.tsx`         | `tabs/useInicioViewModel.ts`        |
| `(tabs)/configuracion.tsx` | `tabs/useConfiguracionViewModel.ts` |
| `(tabs)/agenda.tsx`, `horario.tsx` | (sin lógica por ahora)      |

La sesión global vive en `viewModels/auth/authContext.tsx` (`AuthProvider` / `useAuth`)
y la sincronización en `viewModels/sync/syncContext.tsx` (`SyncProvider` / `useSync`).

## Offline First (SQLite)

La app lee y escribe **siempre en SQLite** (`expo-sqlite`); el servidor se
sincroniza en segundo plano. Así todo funciona sin conexión y la interfaz
responde al instante.

```
models/database/        Conexión, migraciones (PRAGMA user_version) y esquema local.
models/repositories/    Acceso a SQLite: agendas, cola de sincronización y sesión.
models/services/        API REST (agendasService, authService) y motor de sincronización.
viewModels/sync/        SyncProvider: decide cuándo sincronizar (red, primer plano, cambios).
```

Flujo de un cambio (p. ej. crear una agenda):

1. El ViewModel llama al repositorio: se guarda en SQLite y se agrega una
   operación a la tabla `colaSincronizacion` (todo en una sola transacción).
2. La interfaz se actualiza de inmediato con los datos locales.
3. `SyncProvider` ejecuta `sincronizarAgendas`: **envía** la cola en orden a la
   API REST y, cuando queda vacía, **descarga** las agendas del servidor y
   alinea la base local (el servidor es la fuente de verdad).

Decisiones importantes:

- **Identificadores:** `agenda.idAgenda` es local y estable para la interfaz;
  `agenda.idServidor` guarda el id de MySQL (`NULL` hasta sincronizar).
- **Errores al enviar:** sin red o 5xx → se conserva la cola y se reintenta;
  401 → se avisa y se conserva la cola; otro 4xx (p. ej. 409) → el servidor
  rechazó el cambio, se descarta y se informa al usuario.
- **Sesión:** el perfil se guarda en la tabla `sesion` (sin contraseña). Sin
  conexión se reabre la app con ese perfil si existe un token guardado. Iniciar
  sesión, registrarse y recuperar la contraseña **sí requieren conexión**.
- **Cambios pendientes y cierre de sesión:** las agendas y la cola de cada
  usuario se conservan en el dispositivo; se envían cuando ese usuario vuelva a
  iniciar sesión. Los datos de un usuario nunca se muestran a otro.
- **Nuevas tablas:** se agregan con una versión nueva en
  `models/database/esquemaLocal.ts` (nunca se edita una versión ya publicada).

Pruebas de la lógica de sincronización: `pruebas/ejecutarPruebas.sh`
(Node 22+, base SQLite real y un servidor simulado con las reglas del backend).

## Convención de nombres

- **camelCase** para archivos, carpetas, variables, funciones y estilos.
- Excepciones obligatorias: archivos especiales de Expo Router (`_layout.tsx`,
  `index.tsx`), identificadores de componentes React (PascalCase, p. ej.
  `TarjetaAgenda`) y hooks (prefijo `use`).
- Nombres en español para el dominio; se conservan `password`, `Props`, `Provider`
  y `Context` por ser términos del contrato de la API o de React.
- Imports entre carpetas con el alias `@/` (p. ej. `@/components/tarjeta`);
  imports de la misma carpeta con `./`.
- Cada función lleva un comentario JSDoc en español.
