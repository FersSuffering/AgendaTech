#!/usr/bin/env bash
# Ejecuta las pruebas de la capa Model (Offline First) en Node.
# Requisitos: Node 22+ (usa node:sqlite) y TypeScript (npx tsc, ya está en el proyecto).
# Uso: desde la carpeta que contiene "frontend/", ejecutar:  bash pruebas/ejecutarPruebas.sh
set -u
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
FRONT="$RAIZ/frontend"
SALIDA="$(mktemp -d)"

# En Windows (Git Bash) las rutas tipo /c/Users o /tmp no las entiende tsc (programa de Windows):
# se convierten a formato C:/Users/... Si cygpath no existe (Linux/Mac), se dejan igual.
if command -v cygpath >/dev/null 2>&1; then
  RAIZ="$(cygpath -m "$RAIZ")"
  FRONT="$(cygpath -m "$FRONT")"
  SALIDA="$(cygpath -m "$SALIDA")"
fi

cat > "$SALIDA/tsconfig.json" <<JSON
{"compilerOptions":{"strict":true,"allowJs":true,"outDir":"$SALIDA/build","rootDir":"$FRONT",
"module":"commonjs","target":"es2022","skipLibCheck":true,"esModuleInterop":true,"types":[],
"paths":{"@/*":["$FRONT/*"]}},"include":["$FRONT/models/**/*","$FRONT/utils/**/*","$FRONT/constants/api.ts"]}
JSON

# Los errores de tipos por paquetes de Expo no instalados no impiden generar el JS.
(cd "$FRONT" && npx --no-install tsc -p "$SALIDA/tsconfig.json" >"$SALIDA/tsc.log" 2>&1) || true

if [ ! -f "$SALIDA/build/models/repositories/agendasRepository.js" ]; then
  echo "No se pudo compilar el codigo. Asegurate de haber ejecutado 'npm install' en frontend/."
  echo "Salida de tsc:"; head -30 "$SALIDA/tsc.log"
  exit 1
fi

node --no-warnings "$RAIZ/pruebas/pruebasOffline.js" "$SALIDA/build"
node --no-warnings "$RAIZ/pruebas/pruebasNotificaciones.js" "$SALIDA/build"