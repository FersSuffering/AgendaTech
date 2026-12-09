# ---- Imagen base: Node.js 22 sobre Debian "slim" (ligera y compatible con bcrypt) ----
FROM node:22-slim

# Carpeta de trabajo DENTRO del contenedor
WORKDIR /app

# Producción: sin herramientas de desarrollo
ENV NODE_ENV=production

# 1) Copiamos primero SOLO los package*.json y instalamos dependencias.
#    Así Docker reutiliza esta capa (caché) si no cambiaste dependencias,
#    y las reconstrucciones son mucho más rápidas.
COPY package*.json ./
RUN npm ci --omit=dev

# 2) Ahora copiamos el código (lo que está en .dockerignore se omite)
COPY . .

# Seguridad: no ejecutar como root; la imagen de Node trae el usuario "node"
USER node

# Puerto interno donde escucha Express (solo documentación; nginx lo usa por red interna)
EXPOSE 3000

CMD ["node", "server.js"]
